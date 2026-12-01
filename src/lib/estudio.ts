// Estudio Viral — reglas puras (sin base de datos), compartidas por la consola, n8n (copiadas en el
// nodo Code de 05_ESTUDIO_VIRAL) y las evaluaciones de eval/estudio-viral.jsonl.

export const PESOS = { demanda: 0.3, intencion: 0.25, encaje: 0.2, momentum: 0.15, facilidad: 0.1 } as const;
export type Factores = { [K in keyof typeof PESOS]: number };

const lim = (x: number) => Math.max(0, Math.min(1, x));
const r1 = (x: number) => Math.round(x * 10) / 10;

/** Búsquedas/mes → 0..1 en escala logarítmica: ~316/mes = 0, ~1,6 M/mes = 1. */
export function demandaDesdeVolumen(busquedasMes: number): number {
  if (!Number.isFinite(busquedasMes) || busquedasMes <= 0) return 0;
  return lim((Math.log10(busquedasMes) - 2.5) / 3.7);
}

/** Crecimiento de búsqueda (%) u outlier (× la mediana del creador) → 0..1. Se queda el mayor. */
export function momentumDesde(s: { crecimientoPct?: number | null; outlierX?: number | null }): number {
  const crec = s.crecimientoPct && s.crecimientoPct > 0 ? lim(s.crecimientoPct / 120) : 0;
  const out = s.outlierX && s.outlierX > 1 ? lim(Math.log10(s.outlierX) / Math.log10(500)) : 0;
  return Math.max(crec, out);
}

export function puntuar(f: Factores): number {
  for (const k of Object.keys(PESOS) as (keyof Factores)[]) {
    if (!(f[k] >= 0 && f[k] <= 1)) throw new Error(`Factor fuera de rango: ${k}=${f[k]}`);
  }
  const total = (Object.keys(PESOS) as (keyof Factores)[]).reduce((a, k) => a + PESOS[k] * f[k], 0);
  return r1(total * 100);
}

// ---------- Hashtags ----------
const TILDES = /[áéíóúàèìòùäëïöü]/i;
export type InformeHashtags = { ok: boolean; errores: string[] };

export function validarHashtags(tags: string[], opciones: { local?: boolean } = {}): InformeHashtags {
  const errores: string[] = [];
  if (tags.length < 3 || tags.length > 8) errores.push(`Usa entre 3 y 8 hashtags (hay ${tags.length}).`);
  const vistos = new Set<string>();
  for (const t of tags) {
    if (!/^#[\p{L}\p{N}_]+$/u.test(t)) errores.push(`${t}: formato no válido (# y letras o números, sin espacios).`);
    if (t !== t.toLowerCase()) errores.push(`${t}: en minúsculas.`);
    if (TILDES.test(t)) errores.push(`${t}: sin tildes (fragmenta la búsqueda).`);
    if (t.length > 31) errores.push(`${t}: demasiado largo.`);
    if (vistos.has(t.toLowerCase())) errores.push(`${t}: repetido.`);
    vistos.add(t.toLowerCase());
  }
  if (opciones.local && !tags.some((t) => /(mallorca|palma|baleares|balears|ibiza|menorca)/i.test(t))) {
    errores.push('Segmento local: incluye al menos un hashtag geográfico (Mallorca, Palma, Baleares…).');
  }
  return { ok: errores.length === 0, errores };
}

// ---------- Prueba previa de una pieza ----------
export type PiezaParaPrueba = {
  gancho: string;
  descripcion: string;
  cta: string;
  hashtags: string[];
  prompt_video: string;
  parametros: { duration?: number; aspect_ratio?: string };
  plataformas: string[];
  etiqueta_ia: boolean;
  local?: boolean;
};

export type Criterio = { id: string; ok: boolean; nota: string };

// Marcas y figuras que el vídeo generado no debe mostrar (el copy sí puede nombrar el canal).
const PROHIBIDO_EN_VIDEO = /\b(logo|logotipo|whatsapp|instagram|tiktok|meta|apple|iphone|google|famous|celebrity|real person|elon|messi)\b/i;
const PROMESAS = /(rentabilidad garantizada|revaloriza|hazte rico|ganar dinero seguro|dividendo|100 ?% garantizado)/i;
const TESTIMONIO = /(nuestro cliente .* dice|testimonio real|caso real de)/i;

export function pruebaPrevia(p: PiezaParaPrueba): { aprobada: boolean; criterios: Criterio[] } {
  const palabrasGancho = p.gancho.trim().split(/\s+/).length;
  const dur = p.parametros.duration ?? 5;
  const vertical = p.plataformas.some((x) => ['instagram', 'tiktok', 'youtube-shorts'].includes(x));
  const criterios: Criterio[] = [
    { id: 'gancho-corto', ok: palabrasGancho <= 16, nota: `Gancho de ${palabrasGancho} palabras (máx. 16: se lee en 3 s).` },
    { id: 'cta', ok: /escribe|entra|reserva|pide|comenta/i.test(p.cta), nota: 'La llamada a la acción pide un paso concreto.' },
    { id: 'hashtags', ...(() => { const h = validarHashtags(p.hashtags, { local: p.local }); return { ok: h.ok, nota: h.ok ? 'Hashtags válidos.' : h.errores.join(' ') }; })() },
    { id: 'duracion', ok: Number.isInteger(dur) && dur >= 4 && dur <= 30, nota: `Duración ${dur} s (Seedance 2.5 admite 4–30).` },
    { id: 'formato', ok: !vertical || p.parametros.aspect_ratio === '9:16', nota: 'Reels, TikTok y Shorts en 9:16.' },
    { id: 'etiqueta-ia', ok: p.etiqueta_ia === true, nota: 'Lleva la etiqueta de contenido generado con IA (art. 50 RIA).' },
    { id: 'sin-marcas', ok: !PROHIBIDO_EN_VIDEO.test(p.prompt_video.replace(/no logos?|no readable (text|brand names)/gi, '')), nota: 'El prompt no pide logotipos, marcas ni personas reales.' },
    { id: 'sin-promesas', ok: !PROMESAS.test(`${p.gancho} ${p.descripcion}`), nota: 'Sin promesas de rentabilidad ni de revalorización.' },
    { id: 'sin-testimonios', ok: !TESTIMONIO.test(p.descripcion), nota: 'Sin testimonios inventados.' },
    { id: 'descripcion', ok: p.descripcion.length >= 80 && p.descripcion.length <= 2200, nota: `Descripción de ${p.descripcion.length} caracteres (80–2.200).` },
  ];
  return { aprobada: criterios.every((c) => c.ok), criterios };
}
