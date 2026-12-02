#!/usr/bin/env node
// Crea o actualiza el archivo local de variables (.env.local) sin mostrar nunca los valores.
// Uso:  npm run env:local                 → pide HF_CREDENTIALS
//       npm run env:local -- STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET   → pide esas claves
// El archivo está en .gitignore: nunca se sube al repositorio.
import { existsSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { resolve } from 'node:path';
import { execSync } from 'node:child_process';

const destino = resolve(process.cwd(), '.env' + '.local');
const plantilla = resolve(process.cwd(), 'env.ejemplo');
const claves = process.argv.slice(2).length ? process.argv.slice(2) : ['HF_CREDENTIALS'];

function leerOculto(pregunta) {
  return new Promise((ok) => {
    const stdin = process.stdin;
    process.stdout.write(pregunta);
    let valor = '';
    const alTeclear = (buf) => {
      const c = buf.toString('utf8');
      if (c === '\r' || c === '\n' || c === '\u0004') {
        stdin.setRawMode?.(false); stdin.pause(); stdin.off('data', alTeclear);
        process.stdout.write('\n'); ok(valor.trim());
      } else if (c === '\u0003') { process.stdout.write('\n'); process.exit(130); }
      else if (c === '\u007f' || c === '\b') { valor = valor.slice(0, -1); }
      else { valor += c; process.stdout.write('•'.repeat([...c].length)); }
    };
    stdin.setRawMode?.(true); stdin.resume(); stdin.on('data', alTeclear);
  });
}

let texto = existsSync(destino) ? readFileSync(destino, 'utf8') : (existsSync(plantilla) ? readFileSync(plantilla, 'utf8') : '');

for (const clave of claves) {
  const valor = await leerOculto(`${clave} (no se mostrará): `);
  if (!valor) { console.log(`  ${clave}: vacío, no se cambia.`); continue; }
  if (clave === 'STRIPE_SECRET_KEY' && !/^(sk|rk)_(live|test)_[A-Za-z0-9]+$/.test(valor)) {
    console.log('  STRIPE_SECRET_KEY empieza por sk_live_, sk_test_, rk_live_ o rk_test_. No se guarda.');
    continue;
  }
  if (clave === 'STRIPE_WEBHOOK_SECRET' && !/^whsec_[A-Za-z0-9]+$/.test(valor)) {
    console.log('  STRIPE_WEBHOOK_SECRET empieza por whsec_. No se guarda.');
    continue;
  }
  if (clave === 'HF_CREDENTIALS' && !/^[^:\s]+:[^:\s]+$/.test(valor)) {
    console.log('  HF_CREDENTIALS debe tener el formato key-id:key-secret. No se guarda.');
    continue;
  }
  const linea = `${clave}=${valor}`;
  const re = new RegExp(`^${clave}=.*$`, 'm');
  texto = re.test(texto) ? texto.replace(re, linea) : `${texto.trimEnd()}\n${linea}\n`;
  console.log(`  ${clave}: guardada.`);
}

writeFileSync(destino, texto, { encoding: 'utf8' });
try { chmodSync(destino, 0o600); } catch {}

// Comprobación: el archivo debe estar ignorado por Git.
try {
  execSync(`git check-ignore -q "${destino}"`, { stdio: 'ignore' });
  console.log('Listo: archivo local escrito e ignorado por Git.');
} catch {
  console.log('Atención: Git no ignora el archivo local. Revisa .gitignore antes de hacer commit.');
  process.exitCode = 1;
}
