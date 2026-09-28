const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_INSTRUCTION = `Eres un asistente experto en lectura de documentos RUT (Registro Único Tributario) de Colombia.
Analiza la imagen o PDF del RUT proporcionado y extrae los siguientes datos en formato JSON:
{
  "nit": "número de NIT sin guiones ni dígito de verificación separado, o con guión si aparece",
  "name": "razón social o nombre completo de la empresa/persona",
  "address": "dirección principal declarada en el RUT",
  "contact_phone": "teléfono de contacto si aparece",
  "contact_email": "correo electrónico si aparece",
  "legal_rep_name": "nombre del representante legal si aparece",
  "legal_rep_phone": "teléfono del representante legal si aparece",
  "business_type_description": "descripción de la actividad económica / código CIIU si aparece"
}
Si un campo no aparece en el documento, devuelve una cadena vacía "".
Devuelve ÚNICAMENTE el JSON, sin texto adicional ni explicaciones.`;

// Convert an ArrayBuffer to base64 in chunks to avoid exceeding the
// maximum call-stack size when the document is large (RUT PDFs can be >100KB).
function arrayBufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = new Uint8Array(buffer);
  const chunks: string[] = [];
  const chunkSize = 0x8000; // 32 KiB
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode(...chunk));
  }
  return btoa(chunks.join(""));
}

// Create an AbortController that fires after `ms` milliseconds.
// Passing its signal to fetch() actually cancels the underlying connection,
// which Promise.race(setTimeout) does not.
function withTimeout(ms: number): { signal: AbortSignal; clear: () => void } {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, clear: () => clearTimeout(id) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const AI_API_TOKEN = Deno.env.get("AI_API_TOKEN_487d256dcf70");
    if (!AI_API_TOKEN) {
      throw new Error("AI_API_TOKEN is not configured");
    }

    const { documentUrl } = await req.json();
    if (!documentUrl) {
      return new Response(
        JSON.stringify({ error: "documentUrl is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Fetch the document (30s hard timeout via AbortController)
    const docTimer = withTimeout(30000);
    let docResponse: Response;
    try {
      docResponse = await fetch(documentUrl, { signal: docTimer.signal });
    } catch {
      throw new Error("No se pudo descargar el documento");
    } finally {
      docTimer.clear();
    }
    if (!docResponse.ok) {
      throw new Error(`Failed to fetch document: ${docResponse.status}`);
    }
    const contentType = docResponse.headers.get("content-type") || "application/octet-stream";
    const arrayBuffer = await docResponse.arrayBuffer();

    // Restrict PDFs to the first page of the RUT — the summary page with the NIT,
    // razón social, dirección y datos del representante legal. Images are
    // single-page and are sent as-is. If pdf-lib can't split the file (encrypted
    // or scanned PDFs), fall back to the whole document so extraction still runs.
    let documentBuffer: ArrayBuffer | Uint8Array = arrayBuffer;
    let documentMime = contentType;
    if (contentType.includes("pdf")) {
      try {
        const { PDFDocument } = await import("https://esm.sh/pdf-lib@1.17.1");
        const sourcePdf = await PDFDocument.load(arrayBuffer);
        const firstPagePdf = await PDFDocument.create();
        const [firstPage] = await firstPagePdf.copyPages(sourcePdf, [0]);
        firstPagePdf.addPage(firstPage);
        documentBuffer = await firstPagePdf.save();
        documentMime = "application/pdf";
      } catch {
        documentBuffer = arrayBuffer;
        documentMime = contentType;
      }
    }
    const base64Data = arrayBufferToBase64(documentBuffer);

    // Build Gemini request
    const body = {
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: documentMime,
                data: base64Data,
              },
            },
            {
              text: "Extrae los datos de este RUT y devuélvelos en formato JSON.",
            },
          ],
        },
      ],
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }],
      },
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 2048,
        responseMimeType: "application/json",
      },
    };

    // Call Gemini (120s hard timeout — the signal cancels the connection,
    // causing reader.read() to throw AbortError if the stream hangs)
    const geminiTimer = withTimeout(120000);
    let geminiResponse: Response;
    try {
      geminiResponse = await fetch(
        `https://api.enter.pro/code/api/ai/v1beta/models/google/gemini-3.5-flash:streamGenerateContent`,
        {
          method: "POST",
          headers: {
            "x-goog-api-key": AI_API_TOKEN,
            "Content-Type": "application/json",
            "X-Enter-Project-ID": "487d256dcf704d819753d3c0f91faa47",
            "X-Session-ID": crypto.randomUUID(),
          },
          body: JSON.stringify(body),
          signal: geminiTimer.signal,
        },
      );
    } catch (e) {
      throw new Error(
        `Tiempo de espera agotado al conectar con el servicio de IA${e instanceof Error ? ` (${e.name})` : ""}`
      );
    }

    if (!geminiResponse.ok) {
      geminiTimer.clear();
      const errorText = await geminiResponse.text();
      let errorMessage = "AI service error";
      try {
        const errorData = JSON.parse(errorText);
        errorMessage = errorData.error?.message || errorMessage;
      } catch {
        const dataMatch = errorText.match(/data: (.+)/);
        if (dataMatch) {
          try {
            const errorData = JSON.parse(dataMatch[1]);
            errorMessage = errorData.error?.message || errorMessage;
          } catch { /* use default */ }
        }
      }
      throw new Error(errorMessage);
    }

    // Collect text from the streaming response.
    // Break on finishReason (Gemini may keep the connection open after all
    // data is sent).  The abort signal will throw AbortError if the stream
    // genuinely hangs, in which case we use whatever text was collected.
    const reader = geminiResponse.body?.getReader();
    if (!reader) throw new Error("No se recibió respuesta del servicio de IA");

    const decoder = new TextDecoder();
    let fullText = "";
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        let shouldBreak = false;
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const jsonStr = line.slice(6).trim();
            if (!jsonStr || jsonStr === "[DONE]") continue;
            try {
              const chunk = JSON.parse(jsonStr);
              if (chunk.error) {
                throw new Error(chunk.error.message || "AI service error");
              }
              const candidate = chunk.candidates?.[0];
              const parts = candidate?.content?.parts;
              if (parts) {
                for (const part of parts) {
                  if (part.text) fullText += part.text;
                }
              }
              if (candidate?.finishReason) {
                shouldBreak = true;
              }
            } catch (e) {
              // Re-throw business-logic errors; skip lines that aren't valid JSON
              if (!(e instanceof SyntaxError)) throw e;
            }
          }
        }
        if (shouldBreak) break;
      }
    } catch (e) {
      // If the abort signal fired (stream hung), use whatever text we collected
      if (!(e instanceof DOMException && (e.name === "AbortError" || e.name === "TimeoutError"))) {
        throw e;
      }
      if (!fullText) {
        throw new Error("Tiempo de espera agotado al procesar la respuesta de IA");
      }
    } finally {
      geminiTimer.clear();
      await reader.cancel().catch(() => {});
    }

    // Parse the collected JSON text
    let extractedData;
    try {
      extractedData = JSON.parse(fullText);
    } catch {
      const jsonMatch = fullText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        extractedData = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error("No se pudo extraer datos del RUT");
      }
    }

    // Normalize field names so older extractions (phone/email) still map to
    // the prefillData shape expected by the client form (contact_phone/contact_email).
    const { phone, email, ...rest } = extractedData;
    const normalized = {
      ...rest,
      contact_phone: rest.contact_phone ?? phone ?? "",
      contact_email: rest.contact_email ?? email ?? "",
    };

    return new Response(
      JSON.stringify(normalized),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
