import 'server-only';
import { MODO, baseViva, q } from './db';
import { n8nListo, n8nVivo } from './n8n';
import { googleListo } from './auth';
import { higgsfieldListo } from './higgsfield';
import { modoStripe, stripeListo, webhookListo } from './stripe';

export type EstadoCanal = 'conectado' | 'pendiente' | 'error' | 'apagado';
export type Conexion = { canal: string; nombre: string; via: string; estado: EstadoCanal; detalle: string };

const NOMBRES: Record<string, [string, string]> = {
  whatsapp: ['WhatsApp', 'Evolution API → ARES'],
  gmail: ['Gmail', 'OAuth en n8n → HERMES'],
  anthropic: ['Anthropic', 'Opus 5.5 · Sonnet 5.5 · Haiku 5.5 · Fable 5.2'],
  openai: ['OpenAI', 'Respaldo de disponibilidad'],
  higgsfield: ['Higgsfield', 'Seedance 2.5 · API'],
  vidiq: ['vidIQ', 'Radar del Estudio Viral'],
  instagram: ['Instagram', 'Publicación'],
  tiktok: ['TikTok', 'Publicación'],
};

export async function estadoConexiones(): Promise<{ conexiones: Conexion[]; n8n: boolean | null }> {
  const [viva, n8n] = await Promise.all([baseViva(), n8nVivo()]);
  const filas = viva ? await q<{ canal: string; estado: EstadoCanal; detalle: string | null }>('SELECT canal, estado, detalle FROM conexiones') : [];
  const conexiones: Conexion[] = [
    {
      canal: 'postgres', nombre: 'PostgreSQL', via: MODO === 'postgres' ? 'EasyPanel · proyecto ares' : 'PGlite en memoria',
      estado: !viva ? 'error' : MODO === 'postgres' ? 'conectado' : 'pendiente',
      detalle: !viva ? 'La base no responde.' : MODO === 'postgres' ? 'Persistente.' : 'Modo demo: falta DATABASE_URL; los datos no persisten.',
    },
    {
      canal: 'n8n', nombre: 'n8n', via: process.env.N8N_BASE_URL ?? 'sin URL',
      estado: !n8nListo() ? 'pendiente' : n8n ? 'conectado' : 'error',
      detalle: !n8nListo() ? 'Faltan N8N_BASE_URL o N8N_WEBHOOK_KEY: los agentes usan el respaldo local.' : n8n ? 'n8n responde.' : 'n8n no responde: ARES usa el respaldo local.',
    },
    {
      canal: 'google', nombre: 'Acceso Google', via: 'OAuth · proyecto aresiasystems',
      estado: googleListo() ? 'conectado' : 'pendiente', detalle: googleListo() ? 'Cliente OAuth configurado.' : 'Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET.',
    },
    {
      canal: 'stripe', nombre: 'Stripe', via: 'Pasarela de pago → liquidación en CaixaBank',
      estado: stripeListo() && webhookListo() ? 'conectado' : 'pendiente',
      detalle: !stripeListo() ? 'Falta STRIPE_SECRET_KEY: la venta en línea sigue cerrada.' : !webhookListo() ? 'Falta STRIPE_WEBHOOK_SECRET: sin webhook no se registra ningún cobro.'
        : `Clave ${modoStripe() === 'live' ? 'real' : 'de prueba'} y webhook firmado.${process.env.ARES_NIF ? '' : ' Falta ARES_NIF para abrir la venta.'}`,
    },
    ...Object.entries(NOMBRES).map(([canal, [nombre, via]]) => {
      const f = filas.find((x) => x.canal === canal);
      let estado: EstadoCanal = f?.estado ?? 'pendiente';
      let detalle = f?.detalle ?? 'Sin datos todavía.';
      if (canal === 'higgsfield' && higgsfieldListo()) { estado = 'conectado'; detalle = 'HF_CREDENTIALS presente en el servidor.'; }
      return { canal, nombre, via, estado, detalle };
    }),
  ];
  return { conexiones, n8n };
}
