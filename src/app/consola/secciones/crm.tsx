import { q } from '@/lib/db';
import { ETAPAS, ETIQUETA_ETAPA } from '@/lib/crm';
import BotonAccion from '@/components/BotonAccion';

type Contacto = { id: number; nombre: string | null; empresa: string | null; email: string | null; telefono: string | null; sector: string | null; origen: string; etapa: string; temperatura: string; puntuacion: number; interes: string | null; proxima_accion: string | null; proxima_fecha: string | null; baja: string | null };

const siguiente = (etapa: string) => {
  const i = ETAPAS.indexOf(etapa as (typeof ETAPAS)[number]);
  return i >= 0 && i < 4 ? ETAPAS[i + 1] : null;
};

export default async function SeccionCrm() {
  const contactos = await q<Contacto>(`SELECT id, nombre, empresa, email, telefono, sector, origen, etapa, temperatura, puntuacion, interes, proxima_accion, proxima_fecha, baja
    FROM contactos ORDER BY puntuacion DESC, actualizado DESC LIMIT 200`);
  const sinAccion = contactos.filter((c) => !c.baja && c.temperatura === 'caliente' && !c.proxima_accion).length;

  return (
    <>
      <section className="vidrio panel">
        <header><h2>Embudo</h2><span className="rotulo">{contactos.length} contactos · {sinAccion} calientes sin siguiente acción</span></header>
        <div className="embudo">
          {ETAPAS.map((e) => {
            const col = contactos.filter((c) => c.etapa === e && !c.baja);
            return (
              <div key={e} className="columna">
                <h3>{ETIQUETA_ETAPA[e]}<span>{col.length}</span></h3>
                {col.map((c) => {
                  const sig = siguiente(c.etapa);
                  return (
                    <div key={c.id} className="ficha">
                      <b>{c.nombre ?? c.email ?? c.telefono}</b>
                      <small>{[c.empresa, c.interes].filter(Boolean).join(' · ')}</small>
                      <div className="acciones"><span className={`chip ${c.temperatura}`}>{c.temperatura} · {c.puntuacion}</span>{c.origen === 'demo' && <span className="chip">demo</span>}</div>
                      {c.proxima_accion && <small>→ {c.proxima_accion}{c.proxima_fecha ? ` · ${new Date(c.proxima_fecha).toLocaleDateString('es-ES')}` : ''}</small>}
                      {sig && <BotonAccion accion="contacto.etapa" id={c.id} datos={{ etapa: sig }} texto={`A ${ETIQUETA_ETAPA[sig]}`} />}
                      {c.etapa === 'negociacion' && (
                        <div className="acciones">
                          <BotonAccion accion="contacto.etapa" id={c.id} datos={{ etapa: 'ganado' }} texto="Ganado" variante="plasma" confirmar="Lo marcas como cliente." />
                          <BotonAccion accion="contacto.etapa" id={c.id} datos={{ etapa: 'perdido' }} texto="Perdido" variante="peligro" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </section>
      <section className="vidrio panel">
        <header><h2>Contactos</h2><span className="rotulo">Ordenados por puntuación</span></header>
        {contactos.length === 0 ? <p className="vacio">Sin contactos todavía.</p> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tabla">
              <thead><tr><th>Nombre</th><th>Empresa</th><th>Sector</th><th>Origen</th><th>Etapa</th><th className="num">Puntos</th><th>Contacto</th></tr></thead>
              <tbody>{contactos.map((c) => (
                <tr key={c.id}>
                  <td>{c.nombre ?? '—'}{c.baja && <span className="chip mal" style={{ marginLeft: 6 }}>baja</span>}</td>
                  <td>{c.empresa ?? '—'}</td><td>{c.sector ?? '—'}</td><td>{c.origen}</td><td>{ETIQUETA_ETAPA[c.etapa]}</td>
                  <td className="num"><span className={`chip ${c.temperatura}`}>{c.puntuacion}</span></td>
                  <td className="mono" style={{ fontSize: 12.5 }}>{[c.email, c.telefono].filter(Boolean).join(' · ')}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        <p className="tenue" style={{ fontSize: 13 }}>Puntuación determinista (src/lib/crm.ts): teléfono, interés, demo, presupuesto, urgencia, sector y conversación activa. Frío &lt; 40 ≤ templado &lt; 70 ≤ caliente. Ganado y perdido los marcas tú.</p>
      </section>
    </>
  );
}
