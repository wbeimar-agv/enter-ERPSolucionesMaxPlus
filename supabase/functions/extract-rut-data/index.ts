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
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunks: string[] = [];
  const chunkSize = 0x8000; // 32 KiB
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode(...chunk));
  }
  return btoa(chunks.join(""));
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
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch the document and convert to base64
    const docResponse = await fetch(documentUrl);
    if (!docResponse.ok) {
      throw new Error(`Failed to fetch document: ${docResponse.status}`);
    }
    const contentType = docResponse.headers.get("content-type") || "application/octet-stream";
    const arrayBuffer = await docResponse.arrayBuffer();
    const base64Data = arrayBufferToBase64(arrayBuffer);

    // Build Gemini request
    const body = {
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: contentType,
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

    const geminiResponse = await fetch(
      `https://api.enter.pro/code/api/ai/v1beta/models/google/gemini-3.6-flash:streamGenerateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": AI_API_TOKEN,
          "Content-Type": "application/json",
          "X-Enter-Project-ID": "487d256dcf704d819753d3c0f91faa47",
        },
        body: JSON.stringify(body),
      }
    );

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();
      let errorMessage = "AI service error";
      try {
        const errorData = JSON.parse(errorText);
        errorMessage = errorData.error?.message || errorMessage;
      } catch {
        // try SSE format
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

    // Collect all text from streaming response
    const reader = geminiResponse.body?.getReader();
    const decoder = new TextDecoder();
    let fullText = "";
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      
      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const jsonStr = line.slice(6).trim();
          if (!jsonStr || jsonStr === "[DONE]") continue;
          try {
            const chunk = JSON.parse(jsonStr);
            const parts = chunk.candidates?.[0]?.content?.parts;
            if (parts) {
              for (const part of parts) {
                if (part.text) fullText += part.text;
              }
            }
          } catch { /* skip non-JSON lines */ }
        }
      }
    }

    // Parse the collected JSON text
    let extractedData;
    try {
      extractedData = JSON.parse(fullText);
    } catch {
      // Try to find JSON in the text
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
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
