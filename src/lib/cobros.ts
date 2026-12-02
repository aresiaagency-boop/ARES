// Cobros con Stripe — la parte pura (sin red ni base): qué se cobra, cuánto y con qué parámetros.
// Los importes salen del catálogo o de lo ya aceptado, en céntimos y con importes.ts: ni el navegador ni un modelo
// deciden una cifra. Lo comprueban las evals (eval/cobros.jsonl).
import { totales } from './importes';

export type LineaCobro = { concepto: string; cantidad: number; precio: number; recurrente: boolean };
export type FilaCatalogo = { codigo: string; nombre: string; tipo: string; precio_mensual: string | number | null; alta_unica: string | number | null; precio_unidad: string | number | null; activo?: boolean };
export type Origen = 'producto' | 'presupuesto' | 'factura';

// Lo que no se cobra desde A.R.E.S.: BUROFAST cobra en su app (con revisión legal), BUROINSTANT es gratis mientras
// dure la beta (su precio solo entra en presupuestos) y las horas se presupuestan.
const NO_VENDIBLES = new Map([
  ['burofast', 'Este servicio se contrata en su propia aplicación.'],
  ['buroinstant', 'BUROINSTANT es gratis durante la beta: empieza directamente en su aplicación.'],
]);
const n = (v: string | number | null | undefined) => (v == null || v === '' ? null : Number(v));

/** Líneas de un producto del catálogo, o el motivo por el que no se vende en línea. */
export function lineasDeProducto(c: FilaCatalogo | undefined): { lineas: LineaCobro[] } | { error: string } {
  if (!c || c.activo === false) return { error: 'Ese producto no está en el catálogo.' };
  const motivo = NO_VENDIBLES.get(c.codigo);
  if (motivo) return { error: motivo };
  if (c.tipo === 'hora') return { error: 'Las horas se presupuestan: pide un presupuesto.' };
  const mensual = n(c.precio_mensual), alta = n(c.alta_unica), unidad = n(c.precio_unidad);
  if (mensual != null && mensual > 0) {
    return { lineas: [
      { concepto: `${c.nombre} — cuota mensual`, cantidad: 1, precio: mensual, recurrente: true },
      ...(alta != null && alta > 0 ? [{ concepto: `Alta única · ${c.nombre}`, cantidad: 1, precio: alta, recurrente: false }] : []),
    ] };
  }
  if (unidad != null && unidad > 0) return { lineas: [{ concepto: c.nombre, cantidad: 1, precio: unidad, recurrente: false }] };
  return { error: 'Este servicio se presupuesta a medida.' };
}

/**
 * Importes en céntimos. «ahora» es el primer cobro (todo lo único + el primer mes), calculado como la proforma:
 * un único redondeo de IVA sobre el total. «mensual» es la cuota recurrente con su IVA.
 */
export function importesCobro(lineas: LineaCobro[], ivaPct = 21) {
  const cent = (e: number) => Math.round(e * 100);
  const todo = totales(lineas.map((l) => ({ cantidad: l.cantidad, precio: l.precio })), ivaPct);
  const rec = totales(lineas.filter((l) => l.recurrente).map((l) => ({ cantidad: l.cantidad, precio: l.precio })), ivaPct);
  const ahora = cent(todo.totalUnico);
  const mensual = cent(rec.totalUnico);
  return { ahora, mensual, inicial: ahora - mensual, base: cent(todo.baseUnica), iva: cent(todo.ivaUnico) };
}

export type EntradaCheckout = {
  origen: Origen; referencia: string; titulo: string; lineas: LineaCobro[]; ivaPct?: number;
  email?: string | null; urlOk: string; urlCancelar: string; pagoId: number;
};

/** Parámetros de una sesión de Stripe Checkout (objeto plano: lo prueba la eval sin red). */
export function parametrosCheckout(e: EntradaCheckout) {
  const iva = e.ivaPct ?? 21;
  const { ahora, mensual, inicial } = importesCobro(e.lineas, iva);
  if (ahora <= 0) throw new Error('No hay nada que cobrar.');
  const metadata = { app: 'ares', origen: e.origen, referencia: e.referencia, pago_id: String(e.pagoId) };
  const nota = `IVA ${iva} % incluido`;
  const comunes = {
    client_reference_id: `${e.origen}:${e.referencia}`,
    metadata,
    locale: 'es' as const,
    billing_address_collection: 'required' as const,
    tax_id_collection: { enabled: true },
    phone_number_collection: { enabled: true },
    success_url: `${e.urlOk}?s={CHECKOUT_SESSION_ID}`,
    cancel_url: e.urlCancelar,
    custom_text: { submit: { message: 'Cobra A.R.E.S. con Stripe. La factura con Veri*Factu te la enviamos desde A.R.E.S. tras el pago.' } },
    ...(e.email ? { customer_email: e.email } : {}),
  };
  if (mensual > 0) {
    return {
      ...comunes,
      mode: 'subscription' as const,
      line_items: [
        { quantity: 1, price_data: { currency: 'eur', unit_amount: mensual, recurring: { interval: 'month' as const }, product_data: { name: `${e.titulo} — cuota mensual`, description: nota } } },
        ...(inicial > 0 ? [{ quantity: 1, price_data: { currency: 'eur', unit_amount: inicial, product_data: { name: `${e.titulo} — alta y pago inicial`, description: nota } } }] : []),
      ],
      subscription_data: { metadata, description: e.titulo },
    };
  }
  return {
    ...comunes,
    mode: 'payment' as const,
    customer_creation: 'always' as const,
    line_items: [{ quantity: 1, price_data: { currency: 'eur', unit_amount: ahora, product_data: { name: e.titulo, description: nota } } }],
    payment_intent_data: { metadata, description: e.titulo },
  };
}

type ConMetadata = { metadata?: Record<string, string> | null; parent?: { subscription_details?: { metadata?: Record<string, string> | null } | null } | null; subscription_details?: { metadata?: Record<string, string> | null } | null };

/** La cuenta de Stripe es compartida con otras apps del ecosistema (BUROFAST, FLYDISH): solo se procesa lo marcado app=ares. */
export function esDeAres(obj: ConMetadata | null | undefined): boolean {
  if (!obj) return false;
  const metas = [obj.metadata, obj.parent?.subscription_details?.metadata, obj.subscription_details?.metadata];
  return metas.some((m) => m?.app === 'ares');
}

/** Estado de Stripe a partir de la clave, sin leer ni mostrar su valor más allá del prefijo. */
export function modoClave(clave: string | undefined): 'live' | 'test' | null {
  if (!clave) return null;
  if (/^(sk|rk)_live_/.test(clave)) return 'live';
  if (/^(sk|rk)_test_/.test(clave)) return 'test';
  return null;
}
