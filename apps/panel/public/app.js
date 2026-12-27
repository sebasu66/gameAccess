const q = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
const span = (s) => (s < 3600 ? Math.max(1, Math.round(s / 60)) + ' min' : s < 172800 ? Math.round(s / 3600) + ' h' : Math.round(s / 86400) + ' días');
const ago = (at) => span(Date.now() / 1000 - at);
const rows = (box, list) => q(box).replaceChildren(...list.map(([name, value]) => { const r = el('div', null, 'row'); r.append(el('span', name), el('b', value)); return r; }));
const list = (box, items) => q(box).replaceChildren(...items.map(([text, cls]) => el('li', text, cls)));
const show = (id) => { for (const view of ['boot', 'login', 'panel']) q(view).hidden = view !== id; };
let pushKey = null;

// One glance: ✓ all well, ! something to look at (Render's limits, a serious problem), ✕ the server is down.
function drawServer(s) {
  const data = s?.data;
  const problems = data?.problems || [];
  const r = data?.resources;
  const over = [];
  if (r?.budget_bytes && r.bytes_out / r.budget_bytes >= 0.8) over.push('tráfico del mes al ' + Math.round((r.bytes_out / r.budget_bytes) * 100) + ' %');
  if (r?.cpu_limit_percent && r.cpu_percent >= r.cpu_limit_percent) over.push('CPU al ' + Math.round(r.cpu_percent) + ' %');
  const state = !s ? 'warn' : s.down ? 'bad' : !s.reachable || over.length || problems.some((p) => p.level === 'bad') ? 'warn' : 'ok';
  q('status').className = state;
  q('status-icon').textContent = { ok: '✓', warn: '!', bad: '✕' }[state];
  q('status-text').textContent = !s ? 'Todavía sin revisar' : s.down ? 'Servidor caído' : !s.reachable ? 'El servidor tardó en responder' : over.length ? 'Render excedido: ' + over.join(', ') : state === 'ok' ? 'Todo bien' : 'Hay un problema';
  q('status-note').textContent = !s ? 'El vigía corre una vez por minuto.' : `Revisado hace ${ago(s.at)}${s.reachable && !s.fresh ? ' · el servidor no entregó los números (revisar PANEL_TOKEN)' : ''}`;
  list('problems', problems.length ? problems.map((p) => [p.text, p.level]) : [[data ? 'Sin problemas a la vista' : 'Sin datos', data ? 'ok' : 'warn']]);
  const people = data?.people;
  rows('server-rows', [
    ...(data ? [['Encendido hace', span(data.uptime_seconds)]] : []),
    ...(r?.budget_bytes ? [['Tráfico del mes', Math.round((r.bytes_out / r.budget_bytes) * 100) + ' %'], ['CPU', Math.round(r.cpu_percent) + ' %']] : []),
    ...(people ? [['Cuentas en total', people.accounts_total], ['Cuentas nuevas hoy', people.accounts_today]] : []),
  ]);
}

let range = 'day';
async function loadCharts() {
  const reply = await fetch('/api/history?range=' + range, { cache: 'no-store' });
  if (reply.ok) drawCharts(q('charts'), q('readout'), await reply.json());
}
for (const button of document.querySelectorAll('[data-range]')) {
  button.onclick = () => {
    range = button.dataset.range;
    document.querySelectorAll('[data-range]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    loadCharts();
  };
}

function draw(d) {
  drawServer(d.server);
  const w = d.web;
  q('web-today').textContent = w.today.visitors;
  q('web-week').textContent = w.week.visitors;
  const top = Math.max(1, ...w.days.map((x) => x.views));
  q('web-bars').replaceChildren(...w.days.map((x) => { const i = el('i'); i.style.height = (x.views / top) * 100 + '%'; i.title = `${x.day}: ${x.views}`; return i; }));
  rows('web-rows', [
    ['Páginas vistas (hoy · 7 días)', `${w.today.view} · ${w.week.view}`],
    ['Clics en Descargar', `${w.today.download} · ${w.week.download}`],
    ['Clics a Patreon', `${w.today.patreon} · ${w.week.patreon}`],
    ...w.referrers.map((r) => ['Desde ' + r.host, r.views]),
  ]);
  const p = d.patreon;
  q('pat-today').textContent = p.newToday;
  q('pat-week').textContent = p.newWeek;
  rows('pat-rows', [['Suscripciones pagas (hoy · 7 días)', `${p.paidToday} · ${p.paidWeek}`], ['Bajas en 7 días', p.leftWeek]]);
  q('pat-note').textContent = !p.configured ? 'Falta cargar el secreto del webhook de Patreon.' : p.lastAt ? `Último aviso de Patreon hace ${ago(p.lastAt)}.` : 'Todavía no llegó ningún aviso de Patreon.';
  list('alerts', d.alerts.length ? d.alerts.map((a) => [`${a.title} · hace ${ago(a.at)}`, '']) : [['Ninguno todavía', '']]);
  pushKey = d.pushKey;
  drawPush();
}

// iPhone only offers notifications to the installed app (Share › Add to Home Screen).
async function drawPush() {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const on = supported && Notification.permission === 'granted' && (await (await navigator.serviceWorker.ready).pushManager.getSubscription());
  q('push').hidden = false;
  q('push-button').hidden = !supported || !pushKey;
  q('push-button').textContent = on ? 'Probar un aviso' : 'Activar avisos';
  q('push-button').dataset.on = on ? '1' : '';
  q('push-note').textContent = !supported ? 'Para recibir avisos, agregá el panel a la pantalla de inicio y abrilo desde ahí.' : !pushKey ? 'Faltan las claves de avisos en el servidor del panel.' : on ? 'Avisos activados en este teléfono.' : '';
}

const post = (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });

q('push-button').onclick = async () => {
  try {
    if (q('push-button').dataset.on) return void (await post('/api/test'), load());
    if ((await Notification.requestPermission()) !== 'granted') return void (q('push-note').textContent = 'El teléfono no dio permiso para los avisos.');
    const worker = await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob(pushKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const reply = await post('/api/subscribe', { endpoint: subscription.endpoint });
    if (!reply.ok) throw Error('HTTP ' + reply.status);
    drawPush();
  } catch (error) {
    q('push-note').textContent = 'No se pudieron activar: ' + error.message;
  }
};

async function load() {
  try {
    const reply = await fetch('/api/data', { cache: 'no-store' });
    if (reply.status === 401) return show('login');
    if (!reply.ok) throw Error('HTTP ' + reply.status);
    if (followNext()) return;
    show('panel');
    draw(await reply.json());
    await loadAgents();
    await loadCharts();
  } catch (error) {
    show('panel');
    q('status').className = 'bad';
    q('status-icon').textContent = '✕';
    q('status-text').textContent = 'Sin conexión con el panel';
    q('status-note').textContent = error.message;
  }
}

q('login-form').onsubmit = async (event) => {
  event.preventDefault();
  const reply = await post('/api/login', { password: q('password').value });
  q('login-error').textContent = reply.ok ? '' : (await reply.json()).error;
  if (reply.ok) { q('password').value = ''; load(); }
};

// Fingerprint or Windows Hello (passkeys). The password stays as the way in for a new device.
const PASSKEY = 'panel-passkey';
const encode = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const freshChallenge = async () => decode((await (await fetch('/api/challenge', { cache: 'no-store' })).json()).challenge);
const registered = () => localStorage.getItem(PASSKEY) === '1';

function drawPasskey() {
  const supported = Boolean(window.PublicKeyCredential);
  q('passkey').hidden = !supported || registered();
  q('passkey-login').hidden = !supported;
}

q('passkey-add').onclick = async () => {
  try {
    const credential = await navigator.credentials.create({ publicKey: {
      challenge: await freshChallenge(),
      rp: { name: 'Panel de Game Access' },
      user: { id: new TextEncoder().encode('owner'), name: 'panel', displayName: 'Panel de Game Access' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
    } });
    const reply = await post('/api/passkey/register', {
      id: credential.id, clientDataJSON: encode(credential.response.clientDataJSON), publicKey: encode(credential.response.getPublicKey()),
    });
    if (!reply.ok) throw Error((await reply.json()).error);
    localStorage.setItem(PASSKEY, '1');
    drawPasskey();
  } catch (error) {
    q('passkey-note').textContent = 'No se pudo registrar: ' + error.message;
  }
};

q('passkey-login').onclick = async () => {
  try {
    const credential = await navigator.credentials.get({ publicKey: { challenge: await freshChallenge(), userVerification: 'required' } });
    const r = credential.response;
    const reply = await post('/api/passkey/login', {
      id: credential.id, clientDataJSON: encode(r.clientDataJSON), authenticatorData: encode(r.authenticatorData), signature: encode(r.signature),
    });
    q('login-error').textContent = reply.ok ? '' : (await reply.json()).error;
    if (reply.ok) { localStorage.setItem(PASSKEY, '1'); drawPasskey(); load(); }
  } catch (error) {
    q('login-error').textContent = 'No se pudo entrar: ' + error.message;
  }
};

// Assistants that can read the panel (src/agents.js): connected with OAuth or with a key made here.
async function loadAgents() {
  const reply = await fetch('/api/agents', { cache: 'no-store' });
  if (!reply.ok) return;
  const { agents } = await reply.json();
  q('mcp-url').textContent = location.origin + '/mcp';
  q('agents').replaceChildren(...agents.map((a) => {
    const item = el('li', `${a.name} · ${a.isKey ? 'clave' : 'conectado'} hace ${ago(a.at)}`);
    const cut = el('button', 'Cortar');
    cut.onclick = async () => { if (confirm(`¿Cortar el acceso de ${a.name}?`)) { await post('/api/agents/remove', { id: a.id }); loadAgents(); } };
    item.append(cut);
    return item;
  }));
}

q('agent-key').onclick = async () => {
  const name = prompt('¿Para qué asistente es la clave?');
  if (!name) return;
  const reply = await post('/api/agents/key', { name });
  if (!reply.ok) return;
  q('agent-new').textContent = `Copiá la clave ahora, no se vuelve a mostrar: ${(await reply.json()).key}`;
  loadAgents();
};

// An assistant's permission page sends here to sign in first; go back to it afterwards.
function followNext() {
  const next = new URLSearchParams(location.search).get('next');
  if (next?.startsWith('/authorize?')) location.assign(next);
  return Boolean(next);
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
drawPasskey();
load();
setInterval(() => { if (!document.hidden) load(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
