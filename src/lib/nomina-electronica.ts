/**
 * Nómina electrónica (DSPNE) – software propio.
 * Cálculo del CUNE y construcción del XML NominaIndividual (TipoXML 102)
 * y de la nota de ajuste (TipoXML 103). Modo simulado.
 */

export interface CuneParams {
  numero: string;
  fechaGen: string; // YYYY-MM-DD
  horaGen: string; // HH:MM:SS
  devengado: number;
  deducido: number;
  total: number;
  nitEmpleador: string;
  documentoTrabajador: string;
  tipoXml: number; // 102 o 103
  pin: string;
  ambiente: number;
}

function sha384Hex(input: string): Promise<string> {
  return crypto.subtle.digest("SHA-384", new TextEncoder().encode(input)).then((buf) =>
    Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("")
  );
}

function amt(v: number): string {
  return v.toFixed(2);
}

/** CUNE = SHA-384 concatenación del anexo técnico de nómina electrónica. */
export async function computeCUNE(p: CuneParams): Promise<string> {
  const concat =
    p.numero +
    `${p.fechaGen}${p.horaGen}` +
    amt(p.devengado) +
    amt(p.deducido) +
    amt(p.total) +
    p.nitEmpleador +
    p.documentoTrabajador +
    String(p.tipoXml) +
    p.pin +
    String(p.ambiente);
  return sha384Hex(concat);
}

/** SoftwareSC = SHA-384(SoftwareID + PIN + número del documento). */
export async function computeNominaSoftwareSC(softwareId: string, pin: string, numero: string): Promise<string> {
  return sha384Hex(softwareId + pin + numero);
}

export interface NominaXmlInput {
  numero: string;
  cune: string;
  fechaGen: string;
  horaGen: string;
  ambiente: number;
  softwareId: string;
  softwareProviderName: string;
  softwareProviderNit: string;
  nitEmpleador: string;
  razonSocialEmpleador: string;
  trabajadorNombre: string;
  trabajadorDocumento: string;
  tipoTrabajador: string;
  subtipoTrabajador: string;
  periodoNomina: string;
  devengadoTotal: number;
  deduccionTotal: number;
  comprobanteTotal: number;
  lugarGeneracion: string;
  trm?: number;
}

/** Construye el XML NominaIndividual (TipoXML 102) en modo simulado. */
export function buildNominaIndividualXml(input: NominaXmlInput): string {
  const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<?xml version="1.0" encoding="UTF-8"?>
<NominaIndividual xmlns="http://www.dian.gov.co/contratos/facturaelectronica/NominaIndividual" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <Novedad/>
  <Periodo FechaGen="${input.fechaGen}"/>
  <NumeroSecuenciaXML Numero="${input.numero}" Conceito="NominaIndividual"/>
  <LugarGeneracionXML>${escape(input.lugarGeneracion)}</LugarGeneracionXML>
  <ProveedorXML RazonSocial="${escape(input.softwareProviderName)}" NIT="${input.softwareProviderNit}" SoftwareID="${input.softwareId}"/>
  <CodigoQR>${input.cune}</CodigoQR>
  <InformacionGeneral Version="1.0" Ambiente="${input.ambiente}" TipoXML="102" CUNE="${input.cune}" EncripCUNE="CUNE-SHA384" FechaGen="${input.fechaGen}" HoraGen="${input.horaGen}" PeriodoNomina="${escape(input.periodoNomina)}" TipoMoneda="COP" TRM="${input.trm ?? 1}"/>
  <Empleador RazonSocial="${escape(input.razonSocialEmpleador)}" NIT="${input.nitEmpleador}"/>
  <Trabajador NombreCompleto="${escape(input.trabajadorNombre)}" NumeroDocumento="${input.trabajadorDocumento}" TipoTrabajador="${input.tipoTrabajador}" SubTipoTrabajador="${input.subtipoTrabajador}"/>
  <Devengados Total="${amt(input.devengadoTotal)}"/>
  <Deducciones Total="${amt(input.deduccionTotal)}"/>
  <Redondeo>0.00</Redondeo>
  <DevengadosTotal>${amt(input.devengadoTotal)}</DevengadosTotal>
  <DeduccionesTotal>${amt(input.deduccionTotal)}</DeduccionesTotal>
  <ComprobanteTotal>${amt(input.comprobanteTotal)}</ComprobanteTotal>
</NominaIndividual>`;
}

export interface NotaAjusteInput extends NominaXmlInput {
  tipoNota: 1 | 2; // 1 = Reemplazar, 2 = Eliminar
  originCune: string;
  originNumero: string;
}

/** Construye el XML NominaIndividualDeAjuste (TipoXML 103). */
export function buildNotaAjusteXml(input: NotaAjusteInput): string {
  const base = buildNominaIndividualXml(input);
  return base
    .replace('TipoXML="102"', `TipoXML="103"`)
    .replace('<Novedad/>', `<Novedad TipoNota="${input.tipoNota}"><DocumentoReferencia CUNE="${input.originCune}" Numero="${input.originNumero}"/></Novedad>`);
}

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export function monthLabel(m: number): string {
  return MONTHS[m - 1] ?? String(m);
}

/** Días hábiles restantes en el mes para el plazo de los 10 primeros días hábiles. */
export function businessDaysRemaining(year: number, month: number, holidays: string[]): number {
  const next = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 };
  let count = 0;
  let remaining = 0;
  for (let day = 1; day <= 10; day++) {
    const d = new Date(next.y, next.m - 1, day);
    const dow = d.getDay();
    const iso = `${next.y}-${String(next.m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (dow !== 0 && dow !== 6 && !holidays.includes(iso)) {
      count++;
      const today = new Date();
      if (d > today) remaining++;
    }
  }
  return remaining;
}
