// The page a script plugin runs in (script_plugins.rs). It has no network of its own and no way into the app:
// everything goes through `ga`, sent to Game Access as navigations that it cancels and reads.
(() => {
  if (window.__gaReply || location.href !== "about:blank") return;
  const policy = document.createElement("meta");
  policy.httpEquiv = "Content-Security-Policy";
  policy.content = "default-src 'none'; script-src 'unsafe-eval'; base-uri 'none'; form-action 'none'";
  (document.head || document.documentElement).appendChild(policy);
  delete window.RTCPeerConnection;
  delete window.webkitRTCPeerConnection;

  const CHUNK = 500000;
  const waiting = new Map();
  const outbox = [];
  let sequence = 0, busy = false;

  // One navigation at a time: a second one started before the first is read would replace it.
  const pump = () => {
    if (busy || !outbox.length) return;
    busy = true;
    const { id, index, total, data } = outbox.shift();
    location.href = "gaplugin://message/?s=" + id + "&i=" + index + "&n=" + total + "&d=" + data;
  };
  const call = (type, payload) => new Promise((resolve, reject) => {
    const id = ++sequence;
    waiting.set(id, { resolve, reject });
    const data = encodeURIComponent(JSON.stringify({ type, ...payload }));
    const total = Math.max(1, Math.ceil(data.length / CHUNK));
    for (let index = 0; index < total; index++) outbox.push({ id, index, total, data: data.slice(index * CHUNK, (index + 1) * CHUNK) });
    pump();
  });

  window.__gaAck = () => { busy = false; pump(); };
  window.__gaReply = (id, ok, value) => {
    const pending = waiting.get(id);
    if (!pending) return;
    waiting.delete(id);
    if (ok) pending.resolve(value); else pending.reject(new Error(value));
  };

  let settings = {};
  globalThis.ga = Object.freeze({
    settings: () => Promise.resolve(settings),
    fetchText: (url, options) => call("fetch", { url: String(url), options: options || {} }),
    readPage: url => call("page", { url: String(url) }),
    capturePageDownload: (url, options) => call("capture", { url: String(url), script: String((options && options.script) || "") }),
    sha256: text => call("sha256", { text: String(text) }),
    emit: batch => call("emit", { batch }),
    log: (level, text) => call("log", { level: String(level), text: String(text) }),
  });
  window.__gaRun = async job => {
    settings = job.settings;
    try {
      if (job.resolve) {
        const provider = globalThis.gaProvider;
        // A provider that does not resolve leaves every page link to the player's browser.
        const result = provider.resolve ? await provider.resolve(job.resolve) : { schema: 1, kind: "resolved", url: job.resolve.url, mode: "browser" };
        await call("resolved", { result });
      } else {
        const summary = await globalThis.gaProvider.update({ revisions: job.revisions });
        await call("done", { summary });
      }
    } catch (error) {
      await call("fail", { error: String((error && error.message) || error) });
    }
  };
  call("ready", {});
})();
