import { q, num } from '@/lib/db';
import { PESOS, pruebaPrevia } from '@/lib/estudio';
import BotonAccion from '@/components/BotonAccion';

type Seg = { codigo: string; nombre: string; producto_ares: string; dolor: string; hashtags: string[]; ganchos: string[]; horario_publicacion: string; cta: string; prioridad: number; evidencia: string; canales: string[] };
type Sen = { id: number; fuente: string; plataforma: string; termino: string; metrica: Record<string, number>; url: string | null; segmento_codigo: string | null; multiplicador: string };
type Op = { id: number; titulo: string; segmento_codigo: string; angulo: string; formato: string; puntuacion: string; desglose: Record<string, number | string>; estado: string };
type Pz = { id: number; titulo: string; gancho: string; guion: { t: string; plano: string; voz: string; texto: string }[]; prompt_video: string; parametros: { duration?: number; resolution?: string; aspect_ratio?: string }; descripcion: string; hashtags: string[]; cta: string; plataformas: string[]; etiqueta_ia: boolean; estado: string; media_url: string | null; motivo_fallo: string | null; segmento_codigo: string | null; modelo: string };

const n1 = (x: number) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 }).format(x);
const metricaTexto = (m: Record<string, number>) => [
  m.busquedas_mes != null && `${new Intl.NumberFormat('es-ES').format(m.busquedas_mes)} búsq./mes`,
  m.crecimiento_pct != null && `${m.crecimiento_pct > 0 ? '+' : ''}${n1(m.crecimiento_pct)} %`,
  m.vistas != null && `${new Intl.NumberFormat('es-ES', { notation: 'compact' }).format(m.vistas)} vistas`,
  m.outlier_x != null && `${n1(m.outlier_x)}× su mediana`,
  m.cuota_pct != null && `${n1(m.cuota_pct)} %`,
  m.cuota_es_pct != null && `España ${n1(m.cuota_es_pct)} %`,
].filter(Boolean).join(' · ');

export default async function SeccionEstudio() {
  const [segs, senales, ops, piezas, pubs, mets] = await Promise.all([
    q<Seg>('SELECT * FROM segmentos ORDER BY prioridad DESC'),
    q<Sen>('SELECT * FROM senales ORDER BY multiplicador DESC, id'),
    q<Op>('SELECT * FROM oportunidades ORDER BY puntuacion DESC'),
    q<Pz>('SELECT * FROM piezas ORDER BY id'),
    q<{ n: number }>('SELECT count(*)::int AS n FROM publicaciones'),
    q<{ n: number }>('SELECT count(*)::int AS n FROM metricas'),
  ]);
  const maxLog = Math.log10(Math.max(...senales.map((s) => num(s.multiplicador)), 10));
  const nombreSeg = (c: string | null) => segs.find((s) => s.codigo === c)?.nombre ?? 'Transversal';
  const cuenta = (...e: string[]) => piezas.filter((p) => e.includes(p.estado)).length;
  const fases: [string, string, number, boolean?][] = [
    ['F1', 'Radar', senales.length], ['F2', 'Segmentos', segs.length], ['F3', 'Ranking', ops.length],
    ['F4', 'Guion', piezas.length], ['F5', 'Prueba previa', piezas.filter((p) => pruebaPrevia({ ...p, parametros: p.parametros, local: p.segmento_codigo === 'rest-palma' || p.segmento_codigo === 'inmo-baleares' }).aprobada).length],
    ['F6', 'Producción', cuenta('en_produccion', 'pendiente_aprobacion', 'aprobada', 'publicada')], ['F7', 'Tu aprobación', cuenta('pendiente_produccion', 'pendiente_aprobacion'), true],
    ['F8', 'Publicación', pubs[0]?.n ?? 0], ['F9', 'Aprendizaje', mets[0]?.n ?? 0],
  ];

  return (
    <>
      <section className="fases" aria-label="Fases del circuito">
        {fases.map(([f, t, v, humana]) => <div key={f} className={`fase${humana ? ' humana' : ''}`}><small>{f}</small><b>{v}</b><span>{t}</span></div>)}
      </section>

      <section className="vidrio panel">
        <header><h2>Segmentos del estudio de mercado</h2><span className="rotulo">1-dic-2026 · vidIQ · Higgsfield · fuentes oficiales</span></header>
        <div className="rejilla r3">
          {segs.map((s) => (
            <article key={s.codigo} className="vidrio panel" style={{ background: 'rgba(2,12,7,.5)' }}>
              <header><h3>{s.nombre}</h3><span className="chip oro">P{s.prioridad}</span></header>
              <p style={{ fontSize: 13.5 }}><b>Vendemos:</b> {s.producto_ares}</p>
              <p className="tenue" style={{ fontSize: 13.5 }}><b>Dolor:</b> {s.dolor}</p>
              <div className="etiquetas">{s.hashtags.map((h) => <span key={h} className="chip tag">{h}</span>)}</div>
              <ul className="viñetas" style={{ fontSize: 13 }}>{s.ganchos.map((g) => <li key={g}>{g.startsWith('«') ? g : `«${g}»`}</li>)}</ul>
              <p style={{ fontSize: 13 }}><b>CTA:</b> {s.cta}</p>
              <p className="tenue" style={{ fontSize: 12 }}><b>Cuándo:</b> {s.horario_publicacion}</p>
              <p className="tenue" style={{ fontSize: 12 }}><b>Evidencia:</b> {s.evidencia}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="rejilla r2">
        <div className="vidrio panel">
          <header><h2>Radar</h2><span className="rotulo">F1 · señales</span></header>
          <table className="tabla">
            <thead><tr><th>Señal</th><th>Métrica</th><th className="num">×</th></tr></thead>
            <tbody>{senales.map((s) => (
              <tr key={s.id}>
                <td>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.termino}</a> : s.termino}<div className="tenue mono" style={{ fontSize: 11 }}>{s.fuente} · {s.plataforma} · {nombreSeg(s.segmento_codigo)}</div></td>
                <td style={{ fontSize: 12.5 }}>{metricaTexto(s.metrica)}<div className="barra" style={{ marginTop: 4 }}><i style={{ width: `${Math.max(4, Math.round((Math.log10(Math.max(num(s.multiplicador), 1)) / maxLog) * 100))}%` }} /></div></td>
                <td className="num">{n1(num(s.multiplicador))}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="vidrio panel">
          <header><h2>Ranking de oportunidades</h2><span className="rotulo">F3 · puntuación explicada</span></header>
          <p className="tenue mono" style={{ fontSize: 11.5 }}>{Object.entries(PESOS).map(([k, v]) => `${k} ${Math.round(v * 100)} %`).join(' · ')}</p>
          <ol className="lista">{ops.map((o) => (
            <li key={o.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><b>{o.titulo}</b><span className="chip ok">{num(o.puntuacion).toFixed(1)}</span></div>
              <small>{nombreSeg(o.segmento_codigo)} · {o.formato}</small>
              <span style={{ fontSize: 13 }}>{o.angulo}</span>
              <div className="rejilla r6" style={{ gap: 6 }}>{Object.keys(PESOS).map((k) => (
                <div key={k} title={`${k}: ${o.desglose[k]}`}><small>{k}</small><div className="barra"><i style={{ width: `${Math.round(num(o.desglose[k]) * 100)}%` }} /></div></div>
              ))}</div>
              <small>{String(o.desglose.base ?? '')}</small>
              <div className="acciones">
                <span className={`chip ${o.estado === 'producir' ? 'oro' : o.estado === 'producida' ? 'ok' : ''}`}>{o.estado}</span>
                {o.estado === 'propuesta' && <BotonAccion accion="oportunidad.guion" id={o.id} texto="Escribir guion (Opus 5.5)" />}
                {o.estado === 'propuesta' && <BotonAccion accion="oportunidad.descartar" id={o.id} texto="Descartar" variante="peligro" />}
              </div>
            </li>
          ))}</ol>
        </div>
      </section>

      <section className="rejilla r3-auto" aria-label="Piezas">
        {piezas.map((p) => {
          const prueba = pruebaPrevia({ ...p, local: p.segmento_codigo === 'rest-palma' || p.segmento_codigo === 'inmo-baleares' });
          return (
            <article key={p.id} className="vidrio panel">
              <header><h3>{p.titulo}</h3><span className={`chip ${p.estado === 'publicada' ? 'ok' : p.estado.startsWith('pendiente') ? 'oro' : p.estado === 'fallida' || p.estado === 'rechazada' ? 'mal' : ''}`}>{p.estado.replace('_', ' ')}</span></header>
              <p className="rotulo">Gancho 0–3 s</p>
              <p style={{ fontFamily: 'var(--display)', fontSize: 18, lineHeight: 1.2 }}>{p.gancho.startsWith('«') ? p.gancho : `«${p.gancho}»`}</p>
              {p.media_url && <video src={p.media_url} controls playsInline preload="metadata" />}
              {p.motivo_fallo && <p className="aviso">{p.motivo_fallo}</p>}
              <div className="guion">{p.guion.map((g) => <div key={g.t}><span>{g.t}</span><span><b>{g.texto}</b><br />{g.plano}<br /><i className="tenue">«{g.voz}»</i></span></div>)}</div>
              <p className="rotulo">Prompt · {p.modelo} · {p.parametros.duration}s · {p.parametros.resolution} · {p.parametros.aspect_ratio}</p>
              <div className="prompt">{p.prompt_video}</div>
              <p className="rotulo">Descripción</p>
              <p style={{ fontSize: 13.5 }}>{p.descripcion}</p>
              <div className="etiquetas">{p.hashtags.map((h) => <span key={h} className="chip tag">{h}</span>)}{p.etiqueta_ia && <span className="chip oro">Generado con IA</span>}</div>
              <p className="rotulo">Prueba previa {prueba.aprobada ? '✓' : '✗'}</p>
              <ul className="viñetas" style={{ fontSize: 12.5 }}>{prueba.criterios.map((c) => <li key={c.id} style={{ color: c.ok ? undefined : 'var(--rojo)' }}>{c.ok ? '✓' : '✗'} {c.nota}</li>)}</ul>
              <div className="acciones">
                {p.estado === 'pendiente_produccion' && <BotonAccion accion="pieza.producir" id={p.id} texto="Producir con Seedance 2.5" variante="plasma" confirmar="Gasta créditos de Higgsfield (generación facturable)." />}
                {p.estado === 'pendiente_aprobacion' && <BotonAccion accion="pieza.aprobar" id={p.id} texto="Aprobar vídeo" variante="plasma" />}
                {['pendiente_aprobacion', 'pendiente_produccion', 'guion'].includes(p.estado) && <BotonAccion accion="pieza.rechazar" id={p.id} texto="Rechazar" variante="peligro" />}
                {p.estado === 'aprobada' && <BotonAccion accion="pieza.publicar" id={p.id} texto="Publicar" variante="plasma" confirmar="Sin cuentas conectadas, la publicación queda simulada." />}
              </div>
            </article>
          );
        })}
      </section>
    </>
  );
}
