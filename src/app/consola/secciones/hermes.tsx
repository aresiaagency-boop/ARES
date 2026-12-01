import { q } from '@/lib/db';
import BotonAccion from '@/components/BotonAccion';

type Correo = { id: number; de: string; asunto: string | null; resumen: string | null; categoria: string; prioridad: string; estado: string; borrador_respuesta: string | null; recibido: string };

export default async function SeccionHermes() {
  const correos = await q<Correo>(`SELECT id, de, asunto, resumen, categoria, prioridad, estado, borrador_respuesta, recibido FROM correos
    WHERE estado NOT IN ('archivado','descartado') ORDER BY (prioridad = 'alta') DESC, recibido DESC LIMIT 30`);
  const porCategoria = await q<{ categoria: string; n: number }>(`SELECT categoria, count(*)::int AS n FROM correos WHERE recibido > now() - interval '7 days' GROUP BY 1 ORDER BY 2 DESC`);

  return (
    <section className="rejilla r3">
      <div className="vidrio panel col2">
        <header><h2>Bandeja clasificada</h2><span className="rotulo">Gmail · aresiaagency</span></header>
        {correos.length === 0 ? <p className="vacio">Sin correos. Activa 01_HERMES_GMAIL en n8n con la credencial OAuth de Gmail.</p> : correos.map((c) => (
          <article key={c.id} className="vidrio panel" style={{ background: 'rgba(2,12,7,.5)' }}>
            <header>
              <div><b>{c.asunto ?? '(sin asunto)'}</b><div className="tenue" style={{ fontSize: 13 }}>{c.de}</div></div>
              <div className="acciones">
                <span className="chip">{c.categoria}</span>
                <span className={`chip ${c.prioridad === 'alta' ? 'caliente' : c.prioridad === 'media' ? 'templado' : 'frio'}`}>{c.prioridad}</span>
                <span className={`chip ${c.estado === 'borrador_listo' ? 'oro' : c.estado === 'enviado' ? 'ok' : ''}`}>{c.estado.replace('_', ' ')}</span>
              </div>
            </header>
            {c.resumen && <p style={{ fontSize: 14 }}>{c.resumen}</p>}
            {c.borrador_respuesta && (
              <>
                <p className="rotulo">Borrador de HERMES</p>
                <div className="respuesta">{c.borrador_respuesta}</div>
              </>
            )}
            <div className="acciones">
              {c.estado === 'borrador_listo' && <BotonAccion accion="correo.aprobar" id={c.id} texto="Aprobar y enviar" variante="plasma" confirmar="Se enviará desde aresiaagency@gmail.com." />}
              {c.estado === 'nuevo' && <BotonAccion accion="correo.redactar" id={c.id} texto="Pedir borrador" />}
              <BotonAccion accion="correo.archivar" id={c.id} texto="Archivar" />
            </div>
          </article>
        ))}
      </div>
      <div className="vidrio panel">
        <header><h2>Últimos 7 días</h2><span className="rotulo">Categorías</span></header>
        {porCategoria.length === 0 ? <p className="vacio">Sin datos.</p> : (
          <table className="tabla"><tbody>{porCategoria.map((x) => <tr key={x.categoria}><td>{x.categoria}</td><td className="num">{x.n}</td></tr>)}</tbody></table>
        )}
        <p className="tenue" style={{ fontSize: 13 }}>HERMES no envía nada solo. Los leads que llegan por correo pasan al CRM con su puntuación; las facturas de proveedores, al back-office.</p>
      </div>
    </section>
  );
}
