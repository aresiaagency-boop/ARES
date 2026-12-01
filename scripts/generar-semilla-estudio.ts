// Genera db/migrations/003_estudio_mercado.sql desde src/lib/estudio-datos.ts.
// Uso: npx tsx scripts/generar-semilla-estudio.ts
import { writeFileSync } from 'node:fs';
import { SEGMENTOS, SENALES, OPORTUNIDADES, PIEZAS, puntuacionDe } from '../src/lib/estudio-datos';
import { pruebaPrevia } from '../src/lib/estudio';

const t = (s: string | undefined | null) => (s == null ? 'NULL' : `'${s.replace(/'/g, "''")}'`);
const arr = (a: string[]) => `ARRAY[${a.map(t).join(',')}]::text[]`;
const js = (o: unknown) => `${t(JSON.stringify(o))}::jsonb`;

const l: string[] = [
  '-- GENERADO por scripts/generar-semilla-estudio.ts desde src/lib/estudio-datos.ts. No editar a mano.',
  '-- Estudio de mercado A.R.E.S. (1-dic-2026): segmentos, señales del radar, oportunidades puntuadas y primeras piezas.',
  '',
];

for (const s of SEGMENTOS) {
  l.push(`INSERT INTO segmentos (codigo, nombre, descripcion, sector, region, idioma, dolor, deseo, objeciones, producto_ares, canales, horario_publicacion, hashtags, ganchos, cta, prioridad, evidencia) VALUES (${[
    t(s.codigo), t(s.nombre), t(s.descripcion), t(s.sector), t(s.region), t(s.idioma), t(s.dolor), t(s.deseo), t(s.objeciones),
    t(s.producto_ares), arr(s.canales), t(s.horario_publicacion), arr(s.hashtags), arr(s.ganchos), t(s.cta), String(s.prioridad), t(s.evidencia),
  ].join(', ')}) ON CONFLICT (codigo) DO UPDATE SET nombre=EXCLUDED.nombre, descripcion=EXCLUDED.descripcion, dolor=EXCLUDED.dolor, deseo=EXCLUDED.deseo, objeciones=EXCLUDED.objeciones, producto_ares=EXCLUDED.producto_ares, canales=EXCLUDED.canales, horario_publicacion=EXCLUDED.horario_publicacion, hashtags=EXCLUDED.hashtags, ganchos=EXCLUDED.ganchos, cta=EXCLUDED.cta, prioridad=EXCLUDED.prioridad, evidencia=EXCLUDED.evidencia;`);
}
l.push('');

for (const s of SENALES) {
  l.push(`INSERT INTO senales (fuente, plataforma, termino, metrica, url, segmento_codigo, multiplicador, detectada) SELECT ${[
    t(s.fuente), t(s.plataforma), t(s.termino), js(s.metrica), t(s.url), t(s.segmento), String(s.multiplicador), `'2026-12-01T21:00:00Z'`,
  ].join(', ')} WHERE NOT EXISTS (SELECT 1 FROM senales WHERE termino = ${t(s.termino)} AND plataforma = ${t(s.plataforma)});`);
}
l.push('');

for (const o of OPORTUNIDADES) {
  const desglose = { ...Object.fromEntries(Object.entries(o.factores).map(([k, v]) => [k, Math.round(v * 1000) / 1000])), base: o.base };
  l.push(`INSERT INTO oportunidades (clave, titulo, segmento_codigo, angulo, formato, puntuacion, desglose, estado) VALUES (${[
    t(o.clave), t(o.titulo), t(o.segmento), t(o.angulo), t(o.formato), String(puntuacionDe(o)), js(desglose), `'propuesta'`,
  ].join(', ')}) ON CONFLICT (clave) DO UPDATE SET titulo=EXCLUDED.titulo, angulo=EXCLUDED.angulo, formato=EXCLUDED.formato, puntuacion=EXCLUDED.puntuacion, desglose=EXCLUDED.desglose;`);
}
l.push('');

for (const p of PIEZAS) {
  const prueba = pruebaPrevia({ ...p, etiqueta_ia: true });
  if (!prueba.aprobada) throw new Error(`La pieza «${p.titulo}» no pasa la prueba previa: ${prueba.criterios.filter((c) => !c.ok).map((c) => c.nota).join(' | ')}`);
  l.push(`INSERT INTO piezas (clave, oportunidad_id, segmento_codigo, titulo, gancho, guion, prompt_video, parametros, descripcion, hashtags, cta, plataformas, etiqueta_ia, prueba, estado) VALUES (${[
    t(`semilla:${p.oportunidad}`), `(SELECT id FROM oportunidades WHERE clave = ${t(p.oportunidad)})`, t(p.segmento), t(p.titulo), t(p.gancho),
    js(p.guion), t(p.prompt_video), js(p.parametros), t(p.descripcion), arr(p.hashtags), t(p.cta), arr(p.plataformas), 'true', js(prueba), `'pendiente_produccion'`,
  ].join(', ')}) ON CONFLICT (clave) DO NOTHING;`);
  l.push(`UPDATE oportunidades SET estado = 'producir' WHERE clave = ${t(p.oportunidad)} AND estado = 'propuesta';`);
}

writeFileSync('db/migrations/003_estudio_mercado.sql', l.join('\n') + '\n');
console.log(`003_estudio_mercado.sql: ${SEGMENTOS.length} segmentos, ${SENALES.length} señales, ${OPORTUNIDADES.length} oportunidades, ${PIEZAS.length} piezas.`);
for (const o of [...OPORTUNIDADES].sort((a, b) => puntuacionDe(b) - puntuacionDe(a))) console.log(`  ${puntuacionDe(o).toFixed(1).padStart(5)}  ${o.titulo}`);
