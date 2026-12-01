import 'server-only';
import { createHiggsfieldClient, type V2Response } from '@higgsfield/client/v2';

// Generación de vídeo para el Estudio Viral con el SDK oficial. Solo servidor:
// HF_CREDENTIALS nunca llega al navegador ni se registra.
export const MODELO_SEEDANCE = 'bytedance/seedance-2.5/text-to-video';

export type EntradaSeedance = {
  prompt: string;
  duration?: number; // 4–30 s
  resolution?: '480p' | '720p';
  aspect_ratio?: '16:9' | '4:3' | '1:1' | '3:4' | '9:16' | '21:9';
  generate_audio?: boolean;
};

export type ResultadoVideo =
  | { ok: true; requestId: string; url: string }
  | { ok: false; requestId?: string; estado: string; motivo: string };

export function higgsfieldListo() {
  return /^[^:\s]+:[^:\s]+$/.test(process.env.HF_CREDENTIALS ?? '');
}

export function validarEntrada(e: EntradaSeedance): string | null {
  if (!e.prompt?.trim()) return 'El prompt está vacío.';
  if (e.duration !== undefined && (!Number.isInteger(e.duration) || e.duration < 4 || e.duration > 30)) return 'La duración debe ser un entero entre 4 y 30 s.';
  return null;
}

export function interpretar(r: Pick<V2Response, 'status' | 'request_id' | 'video'>): ResultadoVideo {
  const estado = String(r.status);
  if (estado === 'completed' && r.video?.url) return { ok: true, requestId: r.request_id, url: r.video.url };
  const motivos: Record<string, string> = {
    completed: 'Terminó sin URL de vídeo.',
    nsfw: 'Contenido moderado por Higgsfield.',
    failed: 'La generación falló.',
    canceled: 'La petición fue cancelada.',
    cancelled: 'La petición fue cancelada.',
  };
  return { ok: false, requestId: r.request_id, estado, motivo: motivos[estado] ?? `Estado no terminal: ${estado}.` };
}

/** Envía y espera. webhookUrl: si se da, Higgsfield avisa a n8n y no se espera aquí. */
export async function generarVideo(entrada: EntradaSeedance, webhookUrl?: string): Promise<ResultadoVideo> {
  const error = validarEntrada(entrada);
  if (error) return { ok: false, estado: 'invalida', motivo: error };
  if (!higgsfieldListo()) return { ok: false, estado: 'sin_credenciales', motivo: 'Falta HF_CREDENTIALS en el servidor.' };

  const cliente = createHiggsfieldClient({ credentials: process.env.HF_CREDENTIALS, pollInterval: 3000, maxPollTime: 10 * 60 * 1000 });
  try {
    const r = await cliente.subscribe(MODELO_SEEDANCE, {
      input: { duration: 5, resolution: '720p', aspect_ratio: '9:16', ...entrada },
      withPolling: !webhookUrl,
      ...(webhookUrl ? { webhook: { url: webhookUrl, secret: process.env.N8N_WEBHOOK_KEY ?? '' } } : {}),
    });
    if (webhookUrl) return { ok: false, requestId: r.request_id, estado: String(r.status), motivo: 'En cola: el resultado llegará por webhook.' };
    return interpretar(r);
  } catch (e) {
    const nombre = e instanceof Error ? e.constructor.name : 'Error';
    return { ok: false, estado: 'error', motivo: `${nombre}: ${e instanceof Error ? e.message : 'desconocido'}` };
  }
}
