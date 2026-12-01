import 'server-only';

// La app habla con n8n solo por webhooks con cabecera x-ares-key (credencial Header Auth en n8n).

export function n8nListo() {
  return Boolean(process.env.N8N_BASE_URL && process.env.N8N_WEBHOOK_KEY);
}

export type RespuestaN8n = { ok: boolean; status: number; datos: unknown; error?: string; ms: number };

export async function llamarN8n(ruta: string, cuerpo: unknown, timeoutMs = 25_000): Promise<RespuestaN8n> {
  const inicio = Date.now();
  if (!n8nListo()) return { ok: false, status: 0, datos: null, error: 'n8n no está configurado (N8N_BASE_URL / N8N_WEBHOOK_KEY).', ms: 0 };
  const base = process.env.N8N_BASE_URL!.replace(/\/+$/, '');
  try {
    const r = await fetch(`${base}/webhook/${ruta}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ares-key': process.env.N8N_WEBHOOK_KEY! },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });
    const texto = await r.text();
    let datos: unknown = texto;
    try { datos = JSON.parse(texto); } catch {}
    return { ok: r.ok, status: r.status, datos, error: r.ok ? undefined : `n8n respondió ${r.status}`, ms: Date.now() - inicio };
  } catch (e) {
    return { ok: false, status: 0, datos: null, error: e instanceof Error ? e.message : 'sin respuesta', ms: Date.now() - inicio };
  }
}

export async function n8nVivo(): Promise<boolean | null> {
  if (!process.env.N8N_BASE_URL) return null;
  try {
    const r = await fetch(`${process.env.N8N_BASE_URL.replace(/\/+$/, '')}/healthz`, { signal: AbortSignal.timeout(4000), cache: 'no-store' });
    return r.ok;
  } catch { return false; }
}
