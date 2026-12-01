// Puntuación de contactos (frío / templado / caliente). Determinista y evaluable: el agente CRM de n8n
// la reproduce en su nodo Code; el modelo solo extrae los datos del mensaje, no inventa la nota.

export type DatosLead = {
  tieneEmail?: boolean;
  tieneTelefono?: boolean;
  interes?: string | null;          // flydish, hefesto, buroinstant, burofast, agora, r4, essential, growth, enterprise, estudio-4k…
  pideDemo?: boolean;
  pidePresupuesto?: boolean;
  urgencia?: boolean;               // «esta semana», «cuanto antes», temporada que empieza
  sector?: string | null;
  canal?: 'whatsapp' | 'web' | 'gmail' | 'manual' | 'demo' | 'estudio-viral';
  respondio?: boolean;              // ha contestado a un mensaje nuestro
  esCompetencia?: boolean;
  baja?: boolean;
};

const SECTORES_PRIORITARIOS = new Set(['restauracion', 'inmobiliaria', 'clinica', 'servicios', 'construccion']);
const PLANES_ALTOS = new Set(['growth', 'enterprise', 'agora', 'r4']); // ÁGORA va sobre Growth y R4 sobre Enterprise

export function puntuarLead(d: DatosLead): { puntuacion: number; temperatura: 'frio' | 'templado' | 'caliente'; motivos: string[] } {
  if (d.baja) return { puntuacion: 0, temperatura: 'frio', motivos: ['Pidió la baja: no se le escribe.'] };
  if (d.esCompetencia) return { puntuacion: 5, temperatura: 'frio', motivos: ['Parece competencia o proveedor.'] };
  let p = 0;
  const m: string[] = [];
  const suma = (n: number, motivo: string) => { p += n; m.push(`+${n} ${motivo}`); };
  if (d.tieneTelefono) suma(10, 'teléfono');
  if (d.tieneEmail) suma(5, 'email');
  if (d.interes) suma(PLANES_ALTOS.has(d.interes) ? 20 : 15, `interés en ${d.interes}`);
  if (d.pideDemo) suma(20, 'pide demo');
  if (d.pidePresupuesto) suma(25, 'pide presupuesto');
  if (d.urgencia) suma(15, 'urgencia');
  if (d.sector && SECTORES_PRIORITARIOS.has(d.sector)) suma(10, `sector ${d.sector}`);
  if (d.respondio) suma(10, 'conversación activa');
  if (d.canal === 'whatsapp') suma(5, 'llegó por WhatsApp');
  const puntuacion = Math.min(100, p);
  const temperatura = puntuacion >= 70 ? 'caliente' : puntuacion >= 40 ? 'templado' : 'frio';
  return { puntuacion, temperatura, motivos: m };
}

export const ETAPAS = ['nuevo', 'contactado', 'diagnostico', 'propuesta', 'negociacion', 'ganado', 'perdido'] as const;
export const ETIQUETA_ETAPA: Record<string, string> = {
  nuevo: 'Nuevo', contactado: 'Contactado', diagnostico: 'Diagnóstico', propuesta: 'Propuesta', negociacion: 'Negociación', ganado: 'Ganado', perdido: 'Perdido',
};
