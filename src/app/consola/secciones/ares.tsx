import { q } from '@/lib/db';
import BotonAccion from '@/components/BotonAccion';

type Conv = { id: number; canal: string; externo_id: string; estado: string; ultima: string; nombre: string | null; empresa: string | null };
type Msj = { conversacion_id: number; rol: string; texto: string; intencion: string | null; creado: string };

export default async function SeccionAres() {
  const convs = await q<Conv>(`SELECT c.id, c.canal, c.externo_id, c.estado, c.ultima, k.nombre, k.empresa
    FROM conversaciones c LEFT JOIN contactos k ON k.id = c.contacto_id ORDER BY c.ultima DESC LIMIT 12`);
  const mensajes = convs.length
    ? await q<Msj>('SELECT conversacion_id, rol, texto, intencion, creado FROM mensajes WHERE conversacion_id = ANY($1::bigint[]) ORDER BY creado', [convs.map((c) => c.id)])
    : [];
  const intenciones = await q<{ intencion: string; n: number }>(`SELECT coalesce(intencion,'sin clasificar') AS intencion, count(*)::int AS n FROM mensajes WHERE rol = 'cliente' GROUP BY 1 ORDER BY 2 DESC`);
  const total = intenciones.reduce((a, x) => a + x.n, 0) || 1;

  return (
    <section className="rejilla r3">
      <div className="vidrio panel col2">
        <header><h2>Conversaciones</h2><span className="rotulo">WhatsApp · Web</span></header>
        {convs.length === 0 ? <p className="vacio">Aún no hay conversaciones. Conecta Evolution API al webhook de 00_ARES_ORQUESTADOR o prueba el chat del portal.</p> : convs.map((c) => (
          <article key={c.id} className="vidrio panel" style={{ background: 'rgba(2,12,7,.5)' }}>
            <header>
              <div><b>{c.nombre ?? c.externo_id}</b> <span className="tenue">{c.empresa ? `· ${c.empresa}` : ''}</span></div>
              <div className="acciones">
                <span className="chip">{c.canal}</span>
                <span className={`chip ${c.estado === 'humano' ? 'oro' : 'ok'}`}>{c.estado === 'ia' ? 'IA atendiendo' : c.estado}</span>
                {c.estado === 'ia' && <BotonAccion accion="conversacion.humano" id={c.id} texto="Pasar a humano" />}
                {c.estado === 'humano' && <BotonAccion accion="conversacion.ia" id={c.id} texto="Devolver a ARES" />}
              </div>
            </header>
            <div className="hilo">
              {mensajes.filter((m) => m.conversacion_id === c.id).slice(-6).map((m, i) => (
                <div key={i} className={`msj ${m.rol === 'cliente' ? 'cliente' : 'agente'}`}>
                  {m.rol !== 'cliente' && <small>{m.rol === 'agente' ? 'ARES · IA' : m.rol}{m.intencion ? ` · ${m.intencion}` : ''}</small>}
                  {m.texto}
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
      <div className="vidrio panel">
        <header><h2>Intenciones</h2><span className="rotulo">Enrutado</span></header>
        {intenciones.length === 0 ? <p className="vacio">Sin mensajes clasificados.</p> : intenciones.map((x) => (
          <div key={x.intencion} style={{ display: 'grid', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}><span>{x.intencion}</span><span className="mono tenue">{x.n}</span></div>
            <div className="barra"><i style={{ width: `${Math.round((x.n / total) * 100)}%` }} /></div>
          </div>
        ))}
        <p className="tenue" style={{ fontSize: 13 }}>Reglas fijas antes del modelo: la baja se respeta al instante, la petición de hablar con una persona se atiende siempre, y ARES se presenta como IA en el primer mensaje.</p>
      </div>
    </section>
  );
}
