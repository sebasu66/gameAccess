// Loads the published panel's secrets. The owner runs it, once, from apps/panel:  node scripts/secretos.mjs
// Running it again replaces them: update GAMEACCESS_PANEL_TOKEN and the mail script, and turn alerts on again on the phone.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const local = [process.env.WRANGLER, `${root}node_modules/wrangler/bin/wrangler.js`, `${root}../mcp-relay/node_modules/wrangler/bin/wrangler.js`].find((p) => p && existsSync(p));

// What is typed is never shown.
const rl = createInterface({ input: process.stdin, output: new Writable({ write: (_chunk, _encoding, done) => done() }), terminal: Boolean(process.stdin.isTTY) });
const lines = rl[Symbol.asyncIterator]();
const ask = async (label) => {
  process.stdout.write(label);
  const { value } = await lines.next();
  process.stdout.write('\n');
  return (value || '').trim();
};

const password = await ask('Contraseña para entrar al panel (12 caracteres o más): ');
if (password.length < 12) { console.error('Muy corta. No se cambió nada.'); process.exit(1); }
if ((await ask('Repetila: ')) !== password) { console.error('No coinciden. No se cambió nada.'); process.exit(1); }
const patreonSecret = await ask('Secreto del webhook de Patreon (Enter para saltearlo): ');
const patreonToken = await ask('Token de creador de Patreon (Enter para saltearlo): ');
rl.close();

const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const token = () => randomBytes(32).toString('base64url');
const secrets = {
  PANEL_PASSWORD: password,
  PANEL_TOKEN: token(),
  MAIL_TOKEN: token(),
  VAPID_PUBLIC: Buffer.from(await crypto.subtle.exportKey('raw', publicKey)).toString('base64url'),
  VAPID_PRIVATE: (await crypto.subtle.exportKey('jwk', privateKey)).d,
  ...(patreonSecret && { PATREON_SECRET: patreonSecret }),
  ...(patreonToken && { PATREON_TOKEN: patreonToken }),
};

// Through standard input: nothing is written to disk or left in the command history.
const options = { cwd: root, input: JSON.stringify(secrets), stdio: ['pipe', 'inherit', 'inherit'] };
const done = local
  ? spawnSync(process.execPath, [local, 'secret', 'bulk'], options)
  : spawnSync('npx --yes wrangler@4.171.0 secret bulk', { ...options, shell: true });
if (done.status !== 0) { console.error('No se pudieron cargar. Probá con `npx wrangler login` y repetí.'); process.exit(1); }

console.log(`
Listo. Copiá estos dos valores donde van (no se vuelven a mostrar):

  En Render, variable GAMEACCESS_PANEL_TOKEN:
    ${secrets.PANEL_TOKEN}

  En el script de correo (script.google.com), propiedad TOKEN:
    ${secrets.MAIL_TOKEN}
`);
