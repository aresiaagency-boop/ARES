import { createHash } from 'node:crypto';

// Facturación de A.R.E.S. — numeración correlativa por serie y huella encadenada SHA-256
// con el formato de registro de alta del Reglamento de sistemas de facturación (RD 1007/2023).
// La remisión a la AEAT está desactivada: se activará con NIF, certificado y validación previa.

export const codigoFactura = (serie: string, anio: number, numero: number) => `${serie}-${anio}-${String(numero).padStart(4, '0')}`;
export const codigoPresupuesto = (anio: number, numero: number) => `P-${anio}-${String(numero).padStart(4, '0')}`;

/** dd-mm-aaaa, como pide el registro de facturación. */
export function fechaRegistro(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) throw new Error(`Fecha no válida: ${iso}`);
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** Fecha y hora con huso de Europa/Madrid, p. ej. 2026-12-01T22:10:05+01:00. */
export function fechaHoraHuso(d: Date): string {
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZoneName: 'longOffset',
  }).formatToParts(d);
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? '';
  const huso = v('timeZoneName').replace('GMT', '') || '+00:00';
  return `${v('year')}-${v('month')}-${v('day')}T${v('hour')}:${v('minute')}:${v('second')}${huso}`;
}

export type DatosHuella = {
  nifEmisor: string; numSerie: string; fechaExpedicion: string; tipo: string; cuotaTotal: number; importeTotal: number;
  huellaAnterior: string; fechaHoraHusoGenRegistro: string;
};

export function cadenaHuella(d: DatosHuella): string {
  return [
    `IDEmisorFactura=${d.nifEmisor.trim()}`,
    `NumSerieFactura=${d.numSerie.trim()}`,
    `FechaExpedicionFactura=${fechaRegistro(d.fechaExpedicion)}`,
    `TipoFactura=${d.tipo}`,
    `CuotaTotal=${d.cuotaTotal.toFixed(2)}`,
    `ImporteTotal=${d.importeTotal.toFixed(2)}`,
    `Huella=${d.huellaAnterior}`,
    `FechaHoraHusoGenRegistro=${d.fechaHoraHusoGenRegistro}`,
  ].join('&');
}

export const huella = (d: DatosHuella) => createHash('sha256').update(cadenaHuella(d), 'utf8').digest('hex').toUpperCase();

/** NIF/CIF/NIE con formato válido (no comprueba que exista). */
export function nifValido(nif: string): boolean {
  const n = nif.toUpperCase().replace(/[\s-]/g, '');
  const letras = 'TRWAGMYFPDXBNJZSQVHLCKE';
  if (/^\d{8}[A-Z]$/.test(n)) return letras[Number(n.slice(0, 8)) % 23] === n[8];
  if (/^[XYZ]\d{7}[A-Z]$/.test(n)) return letras[Number('XYZ'.indexOf(n[0]) + n.slice(1, 8)) % 23] === n[8];
  if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(n)) {
    const d = n.slice(1, 8).split('').map(Number);
    let suma = 0;
    d.forEach((x, i) => { if (i % 2 === 0) { const y = x * 2; suma += Math.floor(y / 10) + (y % 10); } else suma += x; });
    const control = (10 - (suma % 10)) % 10;
    return n[8] === String(control) || n[8] === 'JABCDEFGHI'[control];
  }
  return false;
}

export type BloqueoEmision = { puede: boolean; motivos: string[] };

export function puedeEmitir(f: { receptorNif?: string | null; lineas: number; total: number }, nifEmisor = process.env.ARES_NIF ?? ''): BloqueoEmision {
  const motivos: string[] = [];
  if (!nifEmisor) motivos.push('A.R.E.S. aún no tiene NIF configurado (ARES_NIF): solo proformas.');
  else if (!nifValido(nifEmisor)) motivos.push('ARES_NIF no tiene un formato válido.');
  if (!f.receptorNif) motivos.push('Falta el NIF del cliente.');
  else if (!nifValido(f.receptorNif)) motivos.push('El NIF del cliente no tiene un formato válido.');
  if (f.lineas < 1) motivos.push('La factura no tiene líneas.');
  if (!(f.total > 0)) motivos.push('El total debe ser mayor que cero.');
  return { puede: motivos.length === 0, motivos };
}
