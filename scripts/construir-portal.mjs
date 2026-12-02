#!/usr/bin/env node
// Construye el portal público a partir del HTML base de A.R.E.S. (portal/base.html, intacto)
// + la integración con la plataforma (portal/integracion.*):
//   public/portal.html   → documento completo servido en / por la app (data-api = misma web)
//   docs/bloque-ghl.html → bloque para pegar en GoHighLevel (data-api = URL de la plataforma)
// Cada cambio exige encontrar su ancla exactamente una vez: si el base cambia, el script falla en vez de romper la página.
import { readFileSync, writeFileSync } from 'node:fs';

// Emblema de A.R.E.S. en oro (scripts/logo-oro.py): incrustado para que el bloque de GoHighLevel no dependa de esta web.
const datos = (ruta, tipo) => `data:${tipo};base64,${readFileSync(ruta).toString('base64')}`;
const ORO = {
  cabecera: datos('marca/cabecera-112.webp', 'image/webp'),
  icono32: datos('public/favicon.png', 'image/png'),
  icono192: datos('marca/favicon-192.webp', 'image/webp'),
  apple: datos('public/apple-touch-icon.png', 'image/png'),
};

const base = readFileSync('portal/base.html', 'utf8').replace(/\r\n/g, '\n'); // el original llega con CRLF
const css = readFileSync('portal/integracion.css', 'utf8');
const piezas = readFileSync('portal/integracion.html', 'utf8');
const js = readFileSync('portal/integracion.js', 'utf8');
// Precios calculados (npm run precios → portal/precios.json, desde src/lib/precios.ts).
const PRECIOS = JSON.parse(readFileSync('portal/precios.json', 'utf8'));
const mil = (n) => Number(n).toLocaleString('es-ES');
function rellenar(t) {
  return t.replaceAll('{{LOGO_ORO}}', ORO.cabecera).replace(/\{\{TARIFA:([a-z0-9-]+):([a-z0-9-]+)\}\}/g, (_, codigo, clave) => {
    const e = PRECIOS[codigo]?.tarifas?.[clave];
    if (e == null) throw new Error(`Sin tarifa «${clave}» de «${codigo}» en portal/precios.json`);
    return mil(e);
  }).replace(/\{\{(PRECIO|ALTA|PORQUE):([a-z0-9-]+)\}\}/g, (_, campo, codigo) => {
    const p = PRECIOS[codigo];
    if (!p) throw new Error(`Sin precio calculado para «${codigo}»`);
    return campo === 'PRECIO' ? mil(p.precio) : campo === 'ALTA' ? mil(p.alta) : p.porque;
  });
}
const trozo = (n) => { const m = piezas.match(new RegExp(`<!--${n}-->([\\s\\S]*?)<!--/${n}-->`)); if (!m) throw new Error(`Falta ${n}`); return rellenar(m[1]); };

function cambiar(texto, ancla, nuevo, nombre) {
  const n = texto.split(ancla).length - 1;
  if (n !== 1) throw new Error(`Ancla «${nombre}» encontrada ${n} veces (se esperaba 1).`);
  return texto.replace(ancla, nuevo);
}

// Cambia el contenido de un atributo src/data URI que empieza justo después de un ancla única.
function cambiarDatos(texto, ancla, nuevo, nombre) {
  const n = texto.split(ancla).length - 1;
  if (n !== 1) throw new Error(`Ancla «${nombre}» encontrada ${n} veces (se esperaba 1).`);
  const i = texto.indexOf(ancla) + ancla.length;
  const fin = texto.indexOf('"', i);
  if (!texto.slice(i, i + 11).startsWith('data:image/')) throw new Error(`«${nombre}» no apunta a una imagen incrustada.`);
  return texto.slice(0, i) + nuevo + texto.slice(fin);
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
  // 6. Productos del ecosistema: BUROFAST, ÁGORA HISPANA y la plataforma R4.
  h = cambiar(h, '<span>3 agentes en producción</span>', '<span>6 aplicaciones vivas</span>', 'contador');
  h = cambiar(h, '<h2>Tres aplicaciones vivas que ya funcionan</h2>', '<h2>Seis aplicaciones vivas que ya funcionan</h2>', 'titulo-agentes');
  h = cambiar(h, 'Cada una resuelve el trabajo de un sector concreto y se adapta a tu negocio.</p>', 'Cada una resuelve el trabajo de un sector concreto y se adapta a tu negocio: restauración, inmobiliaria, creación de empresas, extranjería, comunidades y construcción.</p>', 'intro-agentes');
  h = cambiar(h, '<p class="ar-letra">No sustituye a la notaría ni a tu asesor: hace que llegues a ellos con todo reunido.</p>\n        </div>\n      </article>\n',
    `<p class="ar-letra">No sustituye a la notaría ni a tu asesor: hace que llegues a ellos con todo reunido.</p>\n        </div>\n      </article>\n\n${trozo('PRODUCTOS').trim()}\n`, 'productos');
  h = cambiar(h, '<button class="ar-pestana" role="tab" aria-selected="false" data-escena="2">BUROINSTANT</button>\n',
    '<button class="ar-pestana" role="tab" aria-selected="false" data-escena="2">BUROINSTANT</button>\n        <button class="ar-pestana" role="tab" aria-selected="false" data-escena="3">BUROFAST</button>\n        <button class="ar-pestana" role="tab" aria-selected="false" data-escena="4">ÁGORA</button>\n        <button class="ar-pestana" role="tab" aria-selected="false" data-escena="5">R4</button>\n', 'pestanas');
  h = cambiar(h, 'resuelto: "Siguiente paso marcado · enlace a la sede del RMC · recordatorio en 3 días"\n    }\n  ];',
    `resuelto: "Siguiente paso marcado · enlace a la sede del RMC · recordatorio en 3 días"\n    }${trozo('ESCENAS').replace(/^\n|\n$/g, '')}\n  ];`, 'escenas');
  h = cambiar(h, 'Cada servicio se conecta a FLYDISH, HEFESTO, BUROINSTANT o a tu propio agente.', 'Cada servicio se conecta a FLYDISH, HEFESTO, BUROINSTANT, BUROFAST, ÁGORA HISPANA, la plataforma R4 o a tu propio agente.', 'servicios');
  h = cambiar(h, '<p>Los nombres FLYDISH, HEFESTO, BUROINSTANT, HERMES, ATHENA, APOLO, ZEUS, CRONOS y AR€S identifican productos del ecosistema A.R.E.S.</p>',
    '<p>Los nombres FLYDISH, HEFESTO, BUROINSTANT, BUROFAST, HESTIA, ÁGORA HISPANA, PEPE, ATLAS, HERMES, ATHENA, APOLO, ZEUS, CRONOS y AR€S identifican productos del ecosistema A.R.E.S. R4 Rehabilitación de Estructuras es una marca de su titular.</p>', 'marcas');
  h = cambiar(h, '{ "@type": "Offer", "name": "BUROINSTANT", "price": "0", "priceCurrency": "EUR", "url": "https://buroinstant.vercel.app/app" },',
    `{ "@type": "Offer", "name": "BUROINSTANT", "price": "0", "priceCurrency": "EUR", "url": "https://buroinstant.vercel.app/app" },\n    { "@type": "Offer", "name": "BUROFAST", "price": "${PRECIOS.burofast.precio}", "priceCurrency": "EUR", "url": "https://burofast.vercel.app/es" },\n    { "@type": "Offer", "name": "ÁGORA HISPANA", "price": "${PRECIOS.agora.precio}", "priceCurrency": "EUR", "url": "https://agorahispanapp.vercel.app/" },\n    { "@type": "Offer", "name": "Plataforma R4", "price": "${PRECIOS.r4.precio}", "priceCurrency": "EUR", "url": "https://r4-eight-rosy.vercel.app/" },`, 'jsonld');
  // 7. Precios calculados y su porqué, dentro de cada aplicación y de los planes.
  const pr = (c) => PRECIOS[c];
  for (const [codigo, nombre] of [['flydish', 'FLYDISH Maître'], ['hefesto', 'HEFESTO Immobilien']]) {
    h = cambiar(h, `<div class="ar-precio"><strong>101 €</strong><span>/mes + IVA</span></div>
          <div class="ar-acciones">
            <a class="ar-btn ar-btn--plasma" data-compra="${codigo}" data-nombre="${nombre}" data-precio="101 €/mes + IVA"`,
      `<div class="ar-precio"><strong>${mil(pr(codigo).precio)} €</strong><span>/mes + IVA · alta ${mil(pr(codigo).alta)} €</span></div>
          ${pr(codigo).porque}
          <div class="ar-acciones">
            <a class="ar-btn ar-btn--plasma" data-compra="${codigo}" data-nombre="${nombre}" data-precio="${mil(pr(codigo).precio)} €/mes + ${mil(pr(codigo).alta)} € de alta, IVA aparte"`, `precio-${codigo}`);
    h = cambiar(h, `{ "@type": "Offer", "name": "${nombre}", "price": "101",`, `{ "@type": "Offer", "name": "${nombre}", "price": "${pr(codigo).precio}",`, `jsonld-${codigo}`);
  }
  h = cambiar(h, '<div class="ar-precio ar-precio--beta"><strong>Gratis</strong><span>durante la beta</span></div>',
    `<div class="ar-precio ar-precio--beta"><strong>Gratis</strong><span>durante la beta · después ${mil(pr('buroinstant').precio)} € + IVA por empresa</span></div>\n          ${pr('buroinstant').porque}`, 'precio-buroinstant');
  const planes = { essential: ['297', '290', '48–72 h · hasta 200 conversaciones al mes'], growth: ['597', '490', '7–14 días · hasta 800 conversaciones al mes'], enterprise: ['897', '990', '21–30 días · conversaciones ilimitadas'] };
  for (const [codigo, [mes, alta, resto]] of Object.entries(planes)) {
    const nuevoResto = codigo === 'enterprise' ? '21–30 días · hasta 2.000 conversaciones al mes' : resto;
    h = cambiar(h, `<p class="ar-cifra">${mes} € <small>/mes + IVA</small></p>
        <p class="ar-alta">Alta única ${alta} € · activación en ${resto}</p>`,
      `<p class="ar-cifra">${mil(pr(codigo).precio)} € <small>/mes + IVA</small></p>
        <p class="ar-alta">Alta única ${mil(pr(codigo).alta)} € · activación en ${nuevoResto}</p>`, `plan-${codigo}`);
    h = cambiar(h, `data-compra="${codigo}" data-nombre="el plan ${codigo[0].toUpperCase() + codigo.slice(1)}" data-precio="${mes} €/mes + ${alta} € de alta, IVA aparte"`,
      `data-compra="${codigo}" data-nombre="el plan ${codigo[0].toUpperCase() + codigo.slice(1)}" data-precio="${mil(pr(codigo).precio)} €/mes + ${mil(pr(codigo).alta)} € de alta, IVA aparte"`, `boton-${codigo}`);
  }
  h = cambiar(h, '    </div>\n    <p class="ar-letra">Pago mensual y sin permanencia. Pago anual con un 15 % de descuento',
    `    </div>\n    ${PRECIOS.planes.porque}\n    <p class="ar-letra">Pago mensual y sin permanencia. Pago anual con un 15 % de descuento`, 'porque-planes');
  // BUROFAST ya es un producto en marcha: HERMES deja de anunciarse como despacho de extranjería y pasa a ser el agente de correo.
  h = cambiar(h, '<span class="ar-estado ar-estado--pedido">Bajo pedido</span><h3>HERMES</h3><p>Despacho virtual de extranjería: diagnostica el caso y lo pasa a un profesional colegiado.</p>',
    '<span class="ar-estado ar-estado--pedido">En la consola</span><h3>HERMES</h3><p>Tu correo de Gmail: lee, clasifica y redacta cada respuesta. Tú apruebas cada envío.</p>', 'hermes-correo');
  // 8. Emblema en oro: logo de cabecera y pie, y los favicon que el bloque pone en la página que lo aloja.
  h = cambiarDatos(h, '<a class="ar-brand" href="#inicio" aria-label="A.R.E.S., inicio">\n      <img src="', ORO.cabecera, 'logo-cabecera');
  h = cambiarDatos(h, '<div class="ar-pie-fila">\n      <a class="ar-brand" href="#inicio"><img src="', ORO.cabecera, 'logo-pie');
  h = cambiarDatos(h, '["icon", "image/png", "32x32", "', ORO.icono32, 'favicon-32');
  h = cambiarDatos(h, '["icon", "image/webp", "192x192", "', ORO.icono192, 'favicon-192');
  h = cambiarDatos(h, '["apple-touch-icon", "image/png", "180x180", "', ORO.apple, 'apple-touch');
  // 9. Lógica de integración, dentro del IIFE principal (usa raiz).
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
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<style>html,body{margin:0;background:#020805}</style>
</head>
<body>
`;

writeFileSync('public/portal.html', `${cabeza}${construir('')}\n</body>\n</html>\n`);
const urlPlataforma = (process.env.APP_ORIGEN ?? 'https://aresiasystem.vercel.app').replace(/\/+$/, '');
writeFileSync('docs/bloque-ghl.html', construir(urlPlataforma));
console.log(`Portal construido: public/portal.html y docs/bloque-ghl.html (data-api=${urlPlataforma}).`);
