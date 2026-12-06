// Hacienda por código. El modelo de IA lee documentos y propone datos; las cuentas, los plazos y los avisos
// los pone este código (céntimos enteros). n8n/fuente/logica.mjs (VALIDAR_RECIBIDA) hace lo mismo y las evals lo comprueban.
import { nifValido } from './facturas';

// ---------------------------------------------------------------- utilidades
const c = (euros: number) => Math.round(euros * 100);
const e = (cent: number) => cent / 100;
export const fmtEuros = (cent: number) => `${(cent / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** «1.234,56 €», «1234.56» o 1234.56 → número; vacío o ilegible → null. */
export function aNumero(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  let s = v.replace(/[\s€]/g, '').replace(/eur$/i, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Quita espacios y guiones; «ESB12345674» → «B12345674» si el resto es un NIF español válido. */
export function normalizarNif(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const n = v.toUpperCase().replace(/[\s.\-/]/g, '');
  if (!n) return null;
  if (n.startsWith('ES') && nifValido(n.slice(2))) return n.slice(2);
  return n;
}

export const esFecha = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))
  && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export const hoyMadrid = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());

// ---------------------------------------------------------------- facturas recibidas
export const TIPOS_IVA = [0, 4, 10, 21] as const;

export type DatosRecibida = {
  proveedor?: unknown; proveedor_nif?: unknown; numero?: unknown; fecha?: unknown; concepto?: unknown;
  base?: unknown; iva_pct?: unknown; iva?: unknown; retencion?: unknown; total?: unknown;
};
export type Recibida = {
  proveedor: string | null; proveedor_nif: string | null; numero: string | null; fecha: string | null; concepto: string | null;
  base: number; iva_pct: number | null; iva: number; retencion: number; total: number;
};
export type Validacion = { datos: Recibida; avisos: string[]; completa: boolean };

const texto = (v: unknown, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** Completa lo que se pueda deducir con aritmética y señala lo que no cuadra. Nunca confirma: eso lo hace el owner. */
export function validarRecibida(d: DatosRecibida, hoy = hoyMadrid()): Validacion {
  const avisos: string[] = [];
  let base = aNumero(d.base), iva = aNumero(d.iva), total = aNumero(d.total), pct = aNumero(d.iva_pct);
  const ret = aNumero(d.retencion) ?? 0;
  const retC = c(ret);

  // Tipo de IVA a partir de base e IVA si no viene.
  if (pct == null && base != null && iva != null && base > 0) {
    const calc = (iva / base) * 100;
    const t = TIPOS_IVA.find((x) => Math.abs(x - calc) < 0.3);
    if (t != null) pct = t;
  }
  // Base desde el total y el tipo; IVA desde la base; total desde base, IVA y retención.
  if (base == null && total != null && pct != null) base = e(Math.round(((c(total) + retC) * 100) / (100 + pct)));
  if (iva == null && base != null && pct != null) iva = e(Math.round((c(base) * pct) / 100));
  if (base != null && iva == null && pct == null) iva = 0;
  if (total == null && base != null && iva != null) total = e(c(base) + c(iva) - retC);

  const datos: Recibida = {
    proveedor: texto(d.proveedor), proveedor_nif: normalizarNif(d.proveedor_nif), numero: texto(d.numero, 60),
    fecha: esFecha(d.fecha) ? d.fecha : null, concepto: texto(d.concepto, 300),
    base: base ?? 0, iva_pct: pct, iva: iva ?? 0, retencion: ret, total: total ?? 0,
  };

  if (!datos.proveedor) avisos.push('Falta el nombre del proveedor.');
  if (!datos.proveedor_nif) avisos.push('Falta el NIF del proveedor: sin él la factura no da derecho a deducir el IVA.');
  else if (!nifValido(datos.proveedor_nif)) {
    avisos.push(/^[A-Z]{2}[0-9A-Z]{2,13}$/.test(datos.proveedor_nif)
      ? `NIF extranjero (${datos.proveedor_nif}): revisa si es una adquisición intracomunitaria o con inversión del sujeto pasivo.`
      : 'El NIF del proveedor no es válido.');
  }
  if (!datos.numero) avisos.push('Falta el número de factura.');
  if (!datos.fecha) avisos.push('Falta la fecha de la factura.');
  else if (datos.fecha > hoy) avisos.push('La fecha de la factura es posterior a hoy.');
  if (!(c(datos.base) > 0) && !(c(datos.total) > 0)) avisos.push('Sin importes: rellena base, IVA y total.');
  if (pct != null && !(TIPOS_IVA as readonly number[]).includes(pct)) avisos.push(`Tipo de IVA del ${pct} %: poco habitual, compruébalo.`);
  if (pct != null && base != null && iva != null) {
    const esperado = Math.round((c(base) * pct) / 100);
    if (Math.abs(esperado - c(iva)) > 2) avisos.push(`El IVA no cuadra: ${fmtEuros(c(base))} al ${pct} % son ${fmtEuros(esperado)}, y la factura dice ${fmtEuros(c(iva))}.`);
  }
  if (base != null && iva != null && total != null) {
    const suma = c(base) + c(iva) - retC;
    if (Math.abs(suma - c(total)) > 2) avisos.push(`El total no cuadra: base ${fmtEuros(c(base))} + IVA ${fmtEuros(c(iva))}${retC ? ` − retención ${fmtEuros(retC)}` : ''} = ${fmtEuros(suma)}, y la factura dice ${fmtEuros(c(total))}.`);
  }
  return { datos, avisos, completa: avisos.length === 0 };
}

// ---------------------------------------------------------------- factura electrónica (Facturae y UBL): sin IA
const sinCdata = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
function seccion(xml: string | null, nombre: string): string | null {
  if (!xml) return null;
  const m = xml.match(new RegExp(`<(?:[\\w-]+:)?${nombre}\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${nombre}>`));
  return m ? m[1] : null;
}
const valor = (xml: string | null, nombre: string) => { const s = seccion(xml, nombre); return s == null ? null : sinCdata(s).replace(/<[^>]+>/g, '').trim() || null; };

/** Lee una factura electrónica Facturae (3.x, .xml/.xsig) o UBL 2.1. Devuelve null si no lo es. */
export function leerFacturaXml(xml: string): DatosRecibida | null {
  if (/<(?:[\w-]+:)?Facturae\b/.test(xml)) {
    const vendedor = seccion(xml, 'SellerParty');
    const fac = seccion(xml, 'Invoice');
    const serie = valor(fac, 'InvoiceSeriesCode');
    const numero = valor(fac, 'InvoiceNumber');
    const nombre = valor(vendedor, 'CorporateName') ?? [valor(vendedor, 'Name'), valor(vendedor, 'FirstSurname'), valor(vendedor, 'SecondSurname')].filter(Boolean).join(' ');
    return {
      proveedor: nombre || null, proveedor_nif: valor(vendedor, 'TaxIdentificationNumber'),
      numero: numero ? (serie ? `${serie}${numero}` : numero) : null, fecha: valor(fac, 'IssueDate'),
      concepto: valor(fac, 'ItemDescription'),
      base: valor(fac, 'TotalGrossAmountBeforeTaxes'), iva_pct: valor(seccion(fac, 'TaxesOutputs'), 'TaxRate'),
      iva: valor(fac, 'TotalTaxOutputs'), retencion: valor(fac, 'TotalTaxesWithheld') ?? '0', total: valor(fac, 'InvoiceTotal'),
    };
  }
  if (/<(?:[\w-]+:)?Invoice\b[^>]*xmlns(?::\w+)?="urn:oasis:names:specification:ubl/.test(xml)) {
    const proveedor = seccion(xml, 'AccountingSupplierParty');
    const cabecera = xml.split(/<(?:[\w-]+:)?AccountingSupplierParty\b/)[0];
    const importes = seccion(xml, 'LegalMonetaryTotal');
    const impuestos = seccion(xml, 'TaxTotal');
    return {
      proveedor: valor(proveedor, 'RegistrationName') ?? valor(proveedor, 'Name'),
      proveedor_nif: valor(seccion(proveedor, 'PartyTaxScheme'), 'CompanyID') ?? valor(proveedor, 'CompanyID') ?? valor(proveedor, 'EndpointID'),
      numero: valor(cabecera, 'ID'), fecha: valor(cabecera, 'IssueDate'), concepto: valor(seccion(xml, 'Item'), 'Name'),
      base: valor(importes, 'TaxExclusiveAmount'), iva_pct: valor(impuestos, 'Percent'), iva: valor(impuestos, 'TaxAmount'),
      retencion: '0', total: valor(importes, 'PayableAmount') ?? valor(importes, 'TaxInclusiveAmount'),
    };
  }
  return null;
}

// ---------------------------------------------------------------- periodos y plazos
export function trimestreDe(fecha: string): string {
  const [a, m] = fecha.split('-').map(Number);
  return `${a}-T${Math.floor((m - 1) / 3) + 1}`;
}
export function rangoTrimestre(periodo: string): { desde: string; hasta: string } {
  const m = periodo.match(/^(\d{4})-T([1-4])$/);
  if (!m) throw new Error(`Periodo no válido: ${periodo}`);
  const a = Number(m[1]), t = Number(m[2]);
  const finMes = t * 3;
  const ultimo = new Date(Date.UTC(a, finMes, 0)).getUTCDate();
  return { desde: `${a}-${String(finMes - 2).padStart(2, '0')}-01`, hasta: `${a}-${String(finMes).padStart(2, '0')}-${ultimo}` };
}
const sumarDias = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** Si el plazo acaba en sábado o domingo, pasa al lunes (los festivos no se cuentan). */
export function habil(iso: string): string {
  let d = iso;
  while ([0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) d = sumarDias(d, 1);
  return d;
}
export const diasHasta = (iso: string, hoy = hoyMadrid()) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86_400_000);

export type DatosFiscales = {
  constitucion?: string | null; alta_iva?: string | null; alta_is?: string | null;
  regimen_iva?: string | null; nueva_creacion?: boolean | null; unipersonal?: boolean | null;
};
export type Obligacion = {
  modelo: string; periodo: string; nombre: string; organismo: 'AEAT' | 'Registro Mercantil' | 'Sociedad';
  vence: string; condicion: string | null; fuente: string;
};

export const FUENTES = {
  '303': 'Reglamento del IVA, art. 71: del 1 al 20 de abril, julio y octubre; el 4.º trimestre, del 1 al 30 de enero (AEAT, manual práctico de IVA).',
  '390': 'Resumen anual del IVA: en el mismo plazo que el 303 del 4.º trimestre (instrucciones del modelo 303, AEAT).',
  '347': 'Operaciones con terceros: durante febrero (Orden HAC/1148/2018).',
  '200': 'LIS, art. 124: en los 25 días naturales siguientes a los 6 meses del cierre del ejercicio.',
  '202': 'LIS, art. 40: primeros 20 días naturales de abril, octubre y diciembre.',
  LIBROS: 'Ley 14/2013, art. 18: legalización telemática en el Registro Mercantil en los 4 meses siguientes al cierre.',
  CCAA: 'LSC, arts. 253, 164 y 279: formular en 3 meses, aprobar en junta en 6 y depositar en el mes siguiente a la aprobación.',
  HABIL: 'Modelos de la AEAT: si el último día cae en sábado o domingo, pasa al lunes (no se cuentan los festivos). Los plazos mercantiles (libros y cuentas) no se desplazan.',
} as const;

/** Calendario de la sociedad según su alta censal (036): IVA trimestral en régimen general, IS con cierre el 31 de diciembre. */
export function calendarioFiscal(d: DatosFiscales, hasta: string): Obligacion[] {
  const out: Obligacion[] = [];
  const add = (o: Obligacion) => { if (o.vence <= hasta) out.push(o); };
  const finAnio = Number(hasta.slice(0, 4));

  if (esFecha(d.alta_iva)) {
    let [a, t] = trimestreDe(d.alta_iva).split('-T').map(Number);
    while (a <= finAnio) {
      const vence = t < 4 ? habil(`${a}-${['04', '07', '10'][t - 1]}-20`) : habil(`${a + 1}-01-30`);
      if (vence > hasta) break;
      add({ modelo: '303', periodo: `${a}-T${t}`, nombre: `IVA · ${t}.º trimestre ${a}`, organismo: 'AEAT', vence, condicion: null, fuente: FUENTES['303'] });
      if (t === 4) {
        add({ modelo: '390', periodo: `${a}`, nombre: `IVA · resumen anual ${a}`, organismo: 'AEAT', vence, condicion: null, fuente: FUENTES['390'] });
        const finFeb = new Date(Date.UTC(a + 1, 2, 0)).getUTCDate();
        add({ modelo: '347', periodo: `${a}`, nombre: `Operaciones con terceros ${a}`, organismo: 'AEAT', vence: habil(`${a + 1}-02-${finFeb}`),
          condicion: 'Solo si con algún cliente o proveedor superas 3.005,06 € (IVA incluido) en el año.', fuente: FUENTES['347'] });
      }
      t += 1; if (t > 4) { t = 1; a += 1; }
    }
  }

  const inicioIs = esFecha(d.alta_is) ? d.alta_is : esFecha(d.constitucion) ? d.constitucion : null;
  if (inicioIs) {
    const primero = Number(inicioIs.slice(0, 4));
    for (let a = primero; a <= finAnio; a++) {
      add({ modelo: '200', periodo: `${a}`, nombre: `Impuesto sobre Sociedades ${a}`, organismo: 'AEAT', vence: habil(`${a + 1}-07-25`),
        condicion: a === primero && d.nueva_creacion ? 'Entidad de nueva creación: 15 % en el primer ejercicio con base positiva y el siguiente (LIS, art. 29.1).' : null, fuente: FUENTES['200'] });
      add({ modelo: 'CCAA-F', periodo: `${a}`, nombre: `Formular las cuentas anuales ${a}`, organismo: 'Sociedad', vence: `${a + 1}-03-31`, condicion: null, fuente: FUENTES.CCAA });
      add({ modelo: 'LIBROS', periodo: `${a}`, nombre: `Legalizar los libros ${a} (diario, inventarios y cuentas anuales, actas, registro de socios${d.unipersonal ? ' y contratos con el socio único' : ''})`, organismo: 'Registro Mercantil', vence: `${a + 1}-04-30`, condicion: null, fuente: FUENTES.LIBROS });
      add({ modelo: 'CCAA-D', periodo: `${a}`, nombre: `Aprobar y depositar las cuentas anuales ${a}`, organismo: 'Registro Mercantil', vence: `${a + 1}-07-30`,
        condicion: 'Fecha máxima si la junta las aprueba el 30 de junio: el depósito es dentro del mes siguiente a la aprobación.', fuente: FUENTES.CCAA });
    }
    // Pagos fraccionados: la base es la cuota del último 200 cuyo plazo ya venció (abril → ejercicio a-2; octubre y diciembre → a-1).
    for (let a = primero + 1; a <= finAnio + 1; a++) {
      for (const [p, mes, ref] of [['P1', '04', a - 2], ['P2', '10', a - 1], ['P3', '12', a - 1]] as const) {
        if (ref < primero) continue;
        add({ modelo: '202', periodo: `${a}-${p}`, nombre: `Pago fraccionado de Sociedades · ${p.slice(1)}.º ${a}`, organismo: 'AEAT', vence: habil(`${a}-${mes}-20`),
          condicion: `Solo si la cuota del Impuesto sobre Sociedades del ejercicio ${ref} (modelo 200) sale positiva.`, fuente: FUENTES['202'] });
      }
    }
  }
  return out.sort((x, y) => x.vence.localeCompare(y.vence) || x.modelo.localeCompare(y.modelo));
}

// ---------------------------------------------------------------- IVA del trimestre (borrador del 303)
export type LineaIva = { fecha: string | null; base: number | string; iva_pct: number | string | null; iva: number | string; deducible?: boolean };
export type ResumenIva = {
  periodo: string; desde: string; hasta: string;
  devengado: { tipo: number; base: number; cuota: number }[]; baseDevengada: number; cuotaDevengada: number;
  baseDeducible: number; cuotaDeducible: number; resultado: number; nEmitidas: number; nRecibidas: number;
};

/** Importes en céntimos. Emitidas: facturas expedidas (no proformas). Recibidas: solo confirmadas y deducibles. */
export function resumenIva(periodo: string, emitidas: LineaIva[], recibidas: LineaIva[]): ResumenIva {
  const { desde, hasta } = rangoTrimestre(periodo);
  const dentro = (l: LineaIva) => !!l.fecha && l.fecha >= desde && l.fecha <= hasta;
  const porTipo = new Map<number, { base: number; cuota: number }>();
  let nE = 0;
  for (const l of emitidas.filter(dentro)) {
    const t = aNumero(l.iva_pct) ?? 21;
    const x = porTipo.get(t) ?? { base: 0, cuota: 0 };
    x.base += c(aNumero(l.base) ?? 0); x.cuota += c(aNumero(l.iva) ?? 0);
    porTipo.set(t, x); nE++;
  }
  let bd = 0, cd = 0, nR = 0;
  for (const l of recibidas.filter((l) => dentro(l) && l.deducible !== false)) { bd += c(aNumero(l.base) ?? 0); cd += c(aNumero(l.iva) ?? 0); nR++; }
  const devengado = [...porTipo.entries()].sort((a, b) => b[0] - a[0]).map(([tipo, v]) => ({ tipo, ...v }));
  const cuotaDevengada = devengado.reduce((s, x) => s + x.cuota, 0);
  return {
    periodo, desde, hasta, devengado, baseDevengada: devengado.reduce((s, x) => s + x.base, 0), cuotaDevengada,
    baseDeducible: bd, cuotaDeducible: cd, resultado: cuotaDevengada - cd, nEmitidas: nE, nRecibidas: nR,
  };
}
export function lecturaResultado(r: ResumenIva): string {
  if (r.resultado > 0) return `A ingresar: ${fmtEuros(r.resultado)}.`;
  if (r.resultado === 0) return 'Sin cuota: resultado cero.';
  return r.periodo.endsWith('T4') ? `A compensar o devolver: ${fmtEuros(-r.resultado)}.` : `A compensar en el siguiente trimestre: ${fmtEuros(-r.resultado)}.`;
}

// ---------------------------------------------------------------- Impuesto sobre Sociedades (estimación)
export type EstimacionIS = { ingresos: number; gastos: number; base: number; tipo: number; cuota: number; nota: string };
/** Estimación orientativa en céntimos: ingresos y gastos registrados en la plataforma, sin amortizaciones ni ajustes. */
export function estimacionIS(ingresosCent: number, gastosCent: number, nuevaCreacion: boolean): EstimacionIS {
  const base = ingresosCent - gastosCent;
  const tipo = nuevaCreacion ? 15 : 25;
  const cuota = base > 0 ? Math.round((base * tipo) / 100) : 0;
  const nota = base <= 0
    ? 'Base negativa o cero: sin cuota; la pérdida se compensa en ejercicios siguientes.'
    : nuevaCreacion
      ? 'Tipo del 15 % para entidades de nueva creación en el primer ejercicio con base positiva y el siguiente (LIS, art. 29.1). Sin amortizaciones ni ajustes: confírmalo con la gestoría.'
      : 'Tipo general del 25 % (LIS, art. 29.1); las micro y pequeñas empresas pueden tener tipos menores. Confírmalo con la gestoría.';
  return { ingresos: ingresosCent, gastos: gastosCent, base, tipo, cuota, nota };
}

// ---------------------------------------------------------------- lo que el agente pide
export type Pendiente = { nivel: 'alta' | 'media' | 'baja'; texto: string; ancla?: string };
export function pendientesHacienda(p: {
  hoy: string;
  obligaciones: { nombre: string; periodo: string; vence: string; estado: string; condicion: string | null }[];
  recibidasRevisar: number; recibidasConAvisos: number;
  empresa: Record<string, unknown>; tiposDocumento: string[];
}): Pendiente[] {
  const out: Pendiente[] = [];
  const fecha = (iso: string) => iso.split('-').reverse().join('/');
  for (const o of p.obligaciones.filter((o) => o.estado === 'pendiente')) {
    const d = diasHasta(o.vence, p.hoy);
    if (d < 0) out.push({ nivel: 'alta', texto: `Vencida: ${o.nombre} (venció el ${fecha(o.vence)}). Si aplica, preséntala cuanto antes: el recargo crece con el retraso (LGT, art. 27). Si no aplica, márcala así.`, ancla: 'calendario' });
    else if (d <= 15) out.push({ nivel: 'media', texto: `${d === 0 ? 'Vence hoy' : `Vence en ${d} día${d === 1 ? '' : 's'}`}: ${o.nombre} (${fecha(o.vence)}).${o.condicion ? ` ${o.condicion}` : ''}`, ancla: 'calendario' });
  }
  if (p.recibidasRevisar) out.push({ nivel: 'media', texto: `${p.recibidasRevisar} factura${p.recibidasRevisar === 1 ? '' : 's'} recibida${p.recibidasRevisar === 1 ? '' : 's'} por revisar${p.recibidasConAvisos ? ` (${p.recibidasConAvisos} con avisos)` : ''}: confírmalas para que cuenten en el IVA.`, ancla: 'recibidas' });
  const faltan = [['nif', 'NIF'], ['domicilio_social', 'domicilio social'], ['registro', 'datos registrales'], ['alta_iva', 'alta en IVA']]
    .filter(([k]) => !p.empresa[k]).map(([, n]) => n);
  if (faltan.length) out.push({ nivel: 'baja', texto: `Completa los datos de la empresa: falta ${faltan.join(', ')}.`, ancla: 'empresa' });
  const docs = [['escritura', 'la escritura de constitución'], ['modelo_036', 'los modelos 036']].filter(([t]) => !p.tiposDocumento.includes(t)).map(([, n]) => n);
  if (docs.length) out.push({ nivel: 'baja', texto: `Sube al archivo ${docs.join(' y ')}.`, ancla: 'archivo' });
  const orden = { alta: 0, media: 1, baja: 2 };
  return out.sort((a, b) => orden[a.nivel] - orden[b.nivel]);
}
