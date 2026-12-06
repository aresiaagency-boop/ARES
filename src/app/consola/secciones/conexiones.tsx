import { estadoConexiones } from '@/lib/conexiones';
import { AGENTES } from '@/lib/agentes';
import { MODO } from '@/lib/db';
import InfoPunto from '@/components/InfoPunto';

export default async function SeccionConexiones() {
  const { conexiones } = await estadoConexiones();
  return (
    <>
      <div className="cabecera">
        <div>
          <p className="rotulo">Canales y credenciales</p>
          <h1>Conexiones</h1>
          <p>Estado real de cada pieza: la base de datos, n8n, el acceso con Google y los canales que usan los agentes. Las claves viven en Vercel y en las credenciales de n8n; aquí nunca se muestran.</p>
        </div>
        <div className="acciones">{MODO === 'demo' && <span className="banda-modo">MODO DEMO</span>}<InfoPunto texto="Cada fila dice si la conexión está lista, pendiente o con error, y qué falta. n8n actualiza la tabla conexiones cuando un canal cambia de estado." /></div>
      </div>
      <section className="vidrio panel">
        <table className="tabla">
          <thead><tr><th>Canal</th><th>Vía</th><th>Estado</th><th>Detalle</th></tr></thead>
          <tbody>{conexiones.map((c) => (
            <tr key={c.canal}><td><b>{c.nombre}</b></td><td className="mono" style={{ fontSize: 12.5 }}>{c.via}</td>
              <td><span className={`chip ${c.estado === 'conectado' ? 'ok' : c.estado === 'error' ? 'mal' : 'pend'}`}>{c.estado}</span></td><td style={{ fontSize: 13.5 }}>{c.detalle}</td></tr>
          ))}</tbody>
        </table>
      </section>
      <section className="vidrio panel">
        <h2>Flujos de n8n</h2>
        <table className="tabla">
          <thead><tr><th>Agente</th><th>Archivo</th><th>Webhook</th><th>Modelos</th></tr></thead>
          <tbody>{AGENTES.map((a) => (
            <tr key={a.id}><td><b>{a.nombre}</b></td><td className="mono partible">n8n/{a.flujo}</td><td className="mono partible">/webhook/{a.webhook}</td><td style={{ fontSize: 13 }}>{a.modelo}</td></tr>
          ))}</tbody>
        </table>
        <p className="tenue" style={{ fontSize: 13 }}>Importa en orden (00 → 06), crea las credenciales que lista n8n/README.md y activa cada flujo. El webhook de Evolution API apunta a /webhook/ares-whatsapp.</p>
      </section>
    </>
  );
}
