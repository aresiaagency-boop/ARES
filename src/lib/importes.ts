// Importes en céntimos enteros: el modelo de IA propone líneas, pero las cuentas las hace este código.

export type LineaImporte = { cantidad: number; precio: number; recurrente?: boolean };
export type Totales = {
  baseUnica: number; baseMensual: number; ivaUnico: number; ivaMensual: number; totalUnico: number; totalMensual: number;
};

const cent = (euros: number) => Math.round(euros * 100);
const eur = (c: number) => c / 100;

export function importeLinea(l: LineaImporte): number {
  if (!(l.cantidad > 0)) throw new Error('La cantidad debe ser mayor que cero.');
  if (!(l.precio >= 0)) throw new Error('El precio no puede ser negativo.');
  return eur(Math.round(l.cantidad * cent(l.precio)));
}

/** Importe de una línea para mostrarla: el mismo redondeo que los totales (nunca cantidad × precio en coma flotante). */
export const importeMostrado = (cantidad: number, precio: number) => (cantidad > 0 && precio >= 0 ? importeLinea({ cantidad, precio }) : 0);

export function totales(lineas: LineaImporte[], ivaPct = 21): Totales {
  if (!(ivaPct >= 0 && ivaPct <= 100)) throw new Error('Tipo de IVA no válido.');
  let unica = 0;
  let mensual = 0;
  for (const l of lineas) {
    const c = Math.round(l.cantidad * cent(l.precio));
    if (l.recurrente) mensual += c; else unica += c;
  }
  const ivaU = Math.round((unica * ivaPct) / 100);
  const ivaM = Math.round((mensual * ivaPct) / 100);
  return {
    baseUnica: eur(unica), baseMensual: eur(mensual), ivaUnico: eur(ivaU), ivaMensual: eur(ivaM),
    totalUnico: eur(unica + ivaU), totalMensual: eur(mensual + ivaM),
  };
}

export const euros = (n: number | string | null | undefined) =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(Number(n ?? 0));
