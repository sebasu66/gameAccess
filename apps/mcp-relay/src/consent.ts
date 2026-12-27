const esc = (text: string) => text.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/**
 * The page the player sees when an AI asks to connect (draft: the final look follows the app's style, GUI_DESIGN.md).
 * Normal way: «Open Game Access» (gameaccess://connect-ai), the player says yes in the app and this page, which asks every
 * second, follows by itself. Other device: type the code Game Access shows in Settings › AI control › Web.
 */
export const consentPage = (clientName: string, requestId: string, publicUrl: string, error?: string) => {
  const link = `gameaccess://connect-ai?request=${encodeURIComponent(requestId)}&relay=${encodeURIComponent(publicUrl)}`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Game Access</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d10;color:#e8eaed;font:16px/1.5 system-ui,sans-serif}main{width:min(92vw,440px);padding:32px;border:1px solid #2a2f36;border-radius:12px;background:#12161b}
h1{margin:0 0 8px;font-size:22px}p{margin:0 0 16px;color:#aab2bb}input{width:100%;box-sizing:border-box;padding:12px;font:600 22px/1 ui-monospace,monospace;letter-spacing:.2em;text-align:center;text-transform:uppercase;border:1px solid #2a2f36;border-radius:8px;background:#0b0d10;color:inherit}
.row{display:flex;gap:12px;margin-top:16px}button,a.ok{flex:1;padding:12px;font:600 16px system-ui;border:0;border-radius:8px;cursor:pointer;text-align:center;text-decoration:none;box-sizing:border-box}.ok{background:#ff6a00;color:#111}.no{background:#2a2f36;color:#e8eaed}.err{color:#ff7a7a}hr{border:0;border-top:1px solid #2a2f36;margin:24px 0}#wait{font-size:14px}</style>
<main><h1>Connect <b>${esc(clientName)}</b> to Game Access?</h1>
<p>It will be able to see your library and use the tools you allow in Game Access, on your PC. You can cut it off at any time from Settings › AI control.</p>
${error ? `<p class="err">${esc(error)}</p>` : ""}
<div class="row"><a class="ok" href="${esc(link)}">Open Game Access</a></div>
<p id="wait" style="margin-top:12px">Say yes in the Game Access window; this page continues by itself.</p>
<hr><form method="post" action="/authorize/code"><p>On another device? Type the code shown in Game Access (Settings › AI control › Web):</p>
<input type="hidden" name="request" value="${esc(requestId)}">
<input name="code" autocomplete="off" autocapitalize="characters" maxlength="8">
<div class="row"><button class="no" name="decision" value="deny" formnovalidate>Cancel</button><button class="ok" name="decision" value="allow">Connect</button></div></form></main>
<script>
const id=${JSON.stringify(requestId)};
const tick=async()=>{try{const r=await (await fetch("/authorize/status?request="+encodeURIComponent(id),{cache:"no-store"})).json();
if(r.status==="approved"||r.status==="denied"){location.href=r.redirect_to;return}
if(r.status==="gone"){document.getElementById("wait").textContent="This request expired. Start the connection again from your AI.";return}}catch{}
setTimeout(tick,1000)};tick();
</script></html>`;
};

/**
 * After the typed code: go back to the AI from a page, not with a 302. The consent page is served with `form-action 'self'`,
 * which the browser also applies to the redirects of the form post, so a 302 to the AI's address would be blocked.
 */
export const leavePage = (to: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Game Access</title>
<p><a href="${esc(to)}">Continue to your AI</a></p>
<script>location.replace(${JSON.stringify(to).replace(/</g, "\\u003c")})</script></html>`;
