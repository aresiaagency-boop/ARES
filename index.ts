// Ejemplo oficial: Higgsfield SDK + Seedance 2.5 (texto a vídeo).
// Ejecuta:  npm run seedance
// Requiere HF_CREDENTIALS=key-id:key-secret en .env.local (créalo con `npm run env:local`).
// Cada ejecución es una generación facturable.
import { config as cargarEnv } from 'dotenv';
import {
  config,
  higgsfield,
  APIError,
  AuthenticationError,
  CredentialsMissedError,
  NotEnoughCreditsError,
  TimeoutError,
  ValidationError,
} from '@higgsfield/client/v2';

cargarEnv({ path: '.env.local', quiet: true });

const MODELO = 'bytedance/seedance-2.5/text-to-video';

async function main(): Promise<number> {
  if (!process.env.HF_CREDENTIALS) {
    console.error('Falta HF_CREDENTIALS en .env.local. Ejecuta `npm run env:local` y vuelve a intentarlo.');
    return 2;
  }

  config({
    credentials: process.env.HF_CREDENTIALS,
    pollInterval: 3000,
    maxPollTime: 15 * 60 * 1000, // un estado no terminal (p. ej. cancelado) acaba aquí, nunca como éxito
  });

  console.log(`Enviando a ${MODELO}…`);
  const resultado = await higgsfield.subscribe(MODELO, {
    input: {
      prompt: 'A cinematic scene at sunset',
      duration: 5,
      resolution: '720p',
      aspect_ratio: '16:9',
    },
    withPolling: true,
  });

  // El estado puede llegar como texto fuera del tipo declarado (p. ej. "canceled"): se compara como string.
  const estado = String(resultado.status);
  console.log(`Petición ${resultado.request_id}: ${estado}`);

  if (estado === 'completed' && resultado.video?.url) {
    console.log(`Vídeo: ${resultado.video.url}`);
    return 0;
  }
  if (estado === 'completed') {
    console.error('La petición terminó sin URL de vídeo. No se da por buena.');
    return 1;
  }
  if (estado === 'nsfw') {
    console.error('Moderada: Higgsfield rechazó el contenido. No hay vídeo.');
    return 1;
  }
  if (estado === 'failed') {
    console.error('Falló la generación. No hay vídeo.');
    return 1;
  }
  if (estado === 'canceled' || estado === 'cancelled') {
    console.error('La petición fue cancelada. No hay vídeo.');
    return 1;
  }
  console.error(`Estado no terminal o desconocido (${estado}). No se da por buena.`);
  return 1;
}

main()
  .then((codigo) => process.exit(codigo))
  .catch((error: unknown) => {
    if (error instanceof CredentialsMissedError || error instanceof AuthenticationError) {
      console.error('Credenciales no válidas o ausentes (revisa HF_CREDENTIALS).');
    } else if (error instanceof NotEnoughCreditsError) {
      console.error('Sin créditos suficientes en Higgsfield.');
    } else if (error instanceof ValidationError) {
      console.error('Parámetros rechazados por el modelo:', JSON.stringify(error.details ?? error.message));
    } else if (error instanceof TimeoutError) {
      console.error('Se agotó la espera sin estado final (posible cancelación). No hay vídeo.');
    } else if (error instanceof APIError) {
      console.error(`Error de la API (${error.statusCode ?? 's/c'}): ${error.message}`);
    } else if (error instanceof Error) {
      console.error(`Error: ${error.message}`);
    } else {
      console.error('Error desconocido.');
    }
    process.exit(1);
  });
