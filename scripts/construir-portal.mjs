#!/usr/bin/env node
// Construye el portal público a partir del HTML base de A.R.E.S. (portal/base.html, intacto)
// + la integración con la plataforma (portal/integracion.*):
//   public/portal.html   → documento completo servido en / por la app (data-api = misma web)
//   docs/bloque-ghl.html → bloque para pegar en GoHighLevel (data-api = URL de la plataforma)
// Cada cambio exige encontrar su ancla exactamente una vez: si el base cambia, el script falla en vez de romper la página.
import { readFileSync, writeFileSync } from 'node:fs';

const base = readFileSync('portal/base.html', 'utf8').replace(/\r\n/g, '\n'); // el original llega con CRLF
const css = readFileSync('portal/integracion.css', 'utf8');
const piezas = readFileSync('portal/integracion.html', 'utf8');
const js = readFileSync('portal/integracion.js', 'utf8');
const trozo = (n) => { const m = piezas.match(new RegExp(`<!--${n}-->([\\s\\S]*?)<!--/${n}-->`)); if (!m) throw new Error(`Falta ${n}`); return m[1]; };

function cambiar(texto, ancla, nuevo, nombre) {
  const n = texto.split(ancla).length - 1;
  if (n !== 1) throw new Error(`Ancla «${nombre}» encontrada ${n} veces (se esperaba 1).`);
  return texto.replace(ancla, nuevo);
}

function construir(apiBase) {
  let h = base;
  // 1. Estilos de integración, al final del bloque <style> del portal.
  h = cambiar(h, '</style>\n<div class="ares" id="ares-portal">', `${css}</style>\n<div class="ares" id="ares-portal" data-api="${apiBase}">`, 'raíz');
  // 2. Veri*Factu: calendario legal vigente + aplazamiento anunciado (pendiente de BOE).
  h = cambiar(h, '(calendario vigente a sept. 2026)', '(calendario legal vigente; Hacienda anunció el 5-oct-2026 su aplazamiento a octubre de 2028, pendiente de publicarse en el BOE)', 'verifactu-flydish');
  h = cambiar(h, 'para el resto de obligados.</li>', 'para el resto de obligados (RDL 15/2025). Hacienda anunció el 5-oct-2026 su aplazamiento a octubre de 2028, alineado con la factura electrónica B2B; lo aplicaremos cuando se publique en el BOE.</li>', 'verifactu-legal');
  h = cambiar(h, '<span class="ar-nw">30-09-2026</span>', '<span class="ar-nw">01-12-2026</span>', 'revision');
  // 3. Formulario de contacto conectado al agente CRM, bajo los datos de contacto.
  h = cambiar(h, '<span>Atención en español, inglés y alemán</span></div>\n', `<span>Atención en español, inglés y alemán</span></div>\n${trozo('LEAD')}`, 'lead');
  // 4. Chat con ARES, dentro de la raíz .ares (antes del cierre del bloque).
  h = cambiar(h, '</footer>\n\n</div>\n<script>', `</footer>\n${trozo('CHAT')}\n</div>\n<script>`, 'chat');
  // 5. Acceso del equipo a la consola, en el pie.
  h = cambiar(h, '<span>© 2026 A.R.E.S. IA Agency · Palma de Mallorca</span>', `<span>© 2026 A.R.E.S. IA Agency · Palma de Mallorca</span>\n      <a class="ar-acceso-equipo" href="${apiBase}/consola">Acceso del equipo</a>`, 'acceso');
  // 6. Lógica de integración, dentro del IIFE principal (usa raiz).
  h = cambiar(h, '    mostrar(0, true);\n  }\n})();\n</script>', `    mostrar(0, true);\n  }\n\n${js}})();\n</script>`, 'js');
  return h;
}

const cabeza = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>A.R.E.S. · Aplicaciones vivas con IA · Palma de Mallorca</title>
<meta name="description" content="A.R.E.S. crea agentes de IA que atienden a tus clientes por WhatsApp, voz y web, entienden lo que necesitan y lo resuelven: reservas, visitas, presupuestos y trámites. Palma de Mallorca.">
<meta property="og:title" content="A.R.E.S. · Aplicaciones vivas">
<meta property="og:description" content="Software que conversa con tus clientes, entiende lo que necesitan y lo resuelve. Siempre avisa de que es una IA.">
<meta property="og:type" content="website">
<meta name="theme-color" content="#020805">
<link rel="icon" href="/favicon.png" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<style>html,body{margin:0;background:#020805}</style>
</head>
<body>
`;

writeFileSync('public/portal.html', `${cabeza}${construir('')}\n</body>\n</html>\n`);
const urlPlataforma = (process.env.APP_ORIGEN ?? 'https://aresiasystem.vercel.app').replace(/\/+$/, '');
writeFileSync('docs/bloque-ghl.html', construir(urlPlataforma));
console.log(`Portal construido: public/portal.html y docs/bloque-ghl.html (data-api=${urlPlataforma}).`);
