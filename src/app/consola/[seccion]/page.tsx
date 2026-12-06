import { notFound } from 'next/navigation';
import { agente } from '@/lib/agentes';
import { MODO } from '@/lib/db';
import InfoPunto from '@/components/InfoPunto';
import MandoAgente from '@/components/MandoAgente';
import SeccionAres from '../secciones/ares';
import SeccionHermes from '../secciones/hermes';
import SeccionCrm from '../secciones/crm';
import SeccionPresupuestos from '../secciones/presupuestos';
import SeccionFacturas from '../secciones/facturas';
import SeccionEstudio from '../secciones/estudio-viral';
import SeccionConexiones from '../secciones/conexiones';
import SeccionCobros from '../secciones/cobros';
import SeccionHacienda from '../secciones/hacienda';

export const dynamic = 'force-dynamic';

type Buscar = Record<string, string | string[] | undefined>;
const SECCIONES: Record<string, (p: { buscar: Buscar }) => Promise<React.ReactElement>> = {
  ares: SeccionAres, hermes: SeccionHermes, crm: SeccionCrm, presupuestos: SeccionPresupuestos,
  facturas: SeccionFacturas, hacienda: SeccionHacienda, 'estudio-viral': SeccionEstudio,
};

export async function generateMetadata({ params }: { params: Promise<{ seccion: string }> }) {
  const { seccion } = await params;
  return { title: agente(seccion)?.nombre ?? (seccion === 'conexiones' ? 'Conexiones' : seccion === 'cobros' ? 'Cobros' : 'Consola') };
}

export default async function Seccion({ params, searchParams }: { params: Promise<{ seccion: string }>; searchParams: Promise<Buscar> }) {
  const { seccion } = await params;
  const buscar = await searchParams;
  if (seccion === 'conexiones') return <SeccionConexiones />;
  if (seccion === 'cobros') return <SeccionCobros />;
  const a = agente(seccion);
  const Cuerpo = SECCIONES[seccion];
  if (!a || !Cuerpo) notFound();

  return (
    <>
      <div className="cabecera">
        <div>
          <p className="rotulo">{a.rol}</p>
          <h1>{a.nombre}</h1>
          <p>{a.info}</p>
        </div>
        <div className="acciones">
          {MODO === 'demo' && <span className="banda-modo">MODO DEMO</span>}
          <span className="chip">{a.modelo}</span>
          <InfoPunto texto={`${a.info} Flujo n8n: ${a.flujo} · webhook /webhook/${a.webhook}. Siempre pasa por ti: ${a.aprueba.join('; ')}.`} />
        </div>
      </div>
      <section className="rejilla r3">
        <div className="vidrio panel">
          <h2>Qué hace</h2>
          <ul className="viñetas">{a.hace.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
        <div className="vidrio panel">
          <h2>Qué apruebas tú</h2>
          <ul className="viñetas">{a.aprueba.map((x) => <li key={x}>{x}</li>)}</ul>
          <p className="tenue mono" style={{ fontSize: 12 }}>n8n/{a.flujo}</p>
        </div>
        <MandoAgente agente={a.id} nombre={a.nombre} ejemplos={a.ejemplos} />
      </section>
      <Cuerpo buscar={buscar} />
    </>
  );
}
