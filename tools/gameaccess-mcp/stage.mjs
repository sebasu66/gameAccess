/**
 * El escenario de las grabaciones: lo que se dibuja DENTRO de la ventana de Game Access mientras se graba, para que el
 * video salga ya con la cámara, la marca del clic y el subtítulo puestos (la web solo reproduce un video).
 *
 * Playwright manda el código de cada función a la página: no pueden usar nada de este archivo.
 */

/** Instala el escenario una vez por página (si se recarga, se vuelve a instalar). */
export function installStage() {
  if (window.__stage) return true;
  // La app tiene una política de seguridad (CSP) que bloquea los <style> inyectados: se usa una hoja construida por código (adoptedStyleSheets), que sí se permite.
  const css = `
    #ga-stage-ripple { position: fixed; z-index: 2147483000; width: 0; height: 0; pointer-events: none; }
    #ga-stage-ripple i { position: absolute; left: -60px; top: -60px; width: 120px; height: 120px; border-radius: 50%; border: 7px solid #fff; box-shadow: 0 0 28px 8px #ffa733cc, inset 0 0 22px 4px #ffa73388; background: #ffa73330; opacity: 0; }
    #ga-stage-ripple.is-on i { animation: ga-stage-ripple 1.1s cubic-bezier(.15,.6,.3,1) both; }
    #ga-stage-ripple.is-on i:nth-child(2) { animation-delay: .16s; }
    #ga-stage-ripple.is-on i:nth-child(3) { animation-delay: .32s; }
    @keyframes ga-stage-ripple { 0% { transform: scale(.2); opacity: 1; } 70% { opacity: .85; } 100% { transform: scale(3.2); opacity: 0; border-width: 2px; } }
    #ga-stage-cursor { position: fixed; z-index: 2147483001; left: 0; top: 0; width: 46px; height: 66px; margin: -4px 0 0 -4px; pointer-events: none; opacity: 0; transform-origin: 4px 4px;
      filter: drop-shadow(0 4px 6px #000a); transition: left .7s cubic-bezier(.45,0,.2,1), top .7s cubic-bezier(.45,0,.2,1), opacity .25s, transform .12s; }
    #ga-stage-cursor.is-on { opacity: 1; }
    #ga-stage-cursor.is-down { transform: scale(.82); }
    #ga-stage-caption { position: fixed; z-index: 2147483000; left: 50%; bottom: 5.5%; translate: -50% 0; max-width: 72%; padding: 18px 36px; border-radius: 18px; text-align: center;
      font: 600 44px/1.35 "Manrope", "Segoe UI", system-ui, sans-serif; color: #fff; background: #05070bd9; border: 1px solid #ffffff2e; box-shadow: 0 8px 32px #000a; pointer-events: none; opacity: 0; transition: opacity .25s; }
    #ga-stage-caption.is-on { opacity: 1; }
    #ga-stage-phone { position: fixed; z-index: 2147483002; right: 3%; top: 50%; width: 540px; height: 1040px; translate: 0 -50%; border-radius: 84px; padding: 16px; background: linear-gradient(145deg, #3a3f4a, #12141a 40%, #2b2f38); box-shadow: 0 30px 90px #000c, 0 0 0 2px #5b6270 inset; pointer-events: none; opacity: 0; transform: translateX(120%); transition: transform .8s cubic-bezier(.2,.8,.2,1), opacity .5s; }
    #ga-stage-phone.is-on { opacity: 1; transform: none; }
    #ga-stage-phone .scr { position: relative; width: 100%; height: 100%; border-radius: 70px; overflow: hidden; background: #0e1117; display: flex; flex-direction: column; font-family: "Manrope", "Segoe UI", system-ui, sans-serif; }
    #ga-stage-phone .notch { position: absolute; left: 50%; top: 16px; width: 150px; height: 38px; margin-left: -75px; border-radius: 20px; background: #000; z-index: 2; }
    #ga-stage-phone .top { padding: 74px 28px 16px; display: flex; align-items: center; gap: 16px; border-bottom: 1px solid #ffffff1c; background: #151922; }
    #ga-stage-phone .av { width: 54px; height: 54px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #ffb866, #d9731a); display: grid; place-items: center; color: #1a1005; font-weight: 800; font-size: 28px; }
    #ga-stage-phone .nm { color: #fff; font-weight: 700; font-size: 30px; line-height: 1.1; } #ga-stage-phone .nm small { display: block; color: #8fd68f; font-size: 20px; font-weight: 500; }
    #ga-stage-phone .msgs { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; gap: 16px; padding: 24px 22px 34px; overflow: hidden; }
    #ga-stage-phone .b { max-width: 86%; padding: 16px 22px; border-radius: 28px; font-size: 29px; line-height: 1.32; color: #fff; opacity: 0; transform: translateY(18px); transition: opacity .3s, transform .3s; }
    #ga-stage-phone .b.is-on { opacity: 1; transform: none; }
    #ga-stage-phone .b.me { align-self: flex-end; background: #d9731a; color: #1a1005; border-bottom-right-radius: 8px; font-weight: 600; }
    #ga-stage-phone .b.ia { align-self: flex-start; background: #232834; border-bottom-left-radius: 8px; }
    #ga-stage-phone .b.typing { color: #8b93a1; letter-spacing: 6px; }
    html { cursor: none !important; } * { cursor: none !important; }
  `;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  const ripple = document.createElement("div");
  ripple.id = "ga-stage-ripple";
  ripple.innerHTML = "<i></i><i></i><i></i>";
  const dot = document.createElement("div");
  dot.id = "ga-stage-cursor";
  dot.innerHTML = '<svg viewBox="0 0 46 66" width="46" height="66"><path d="M4 4 L4 54 L16 43 L25 62 L33 58 L24 40 L40 40 Z" fill="#fff" stroke="#111" stroke-width="3.5" stroke-linejoin="round"/></svg>';
  const caption = document.createElement("div");
  caption.id = "ga-stage-caption";
  const phone = document.createElement("div");
  phone.id = "ga-stage-phone";
  phone.innerHTML = '<div class="scr"><div class="notch"></div><div class="top"><div class="av">C</div><div class="nm">Tu IA<small>● conectada a Game Access</small></div></div><div class="msgs"></div></div>';
  const msgs = phone.querySelector(".msgs");
  document.documentElement.append(ripple, dot, caption, phone);

  // La cámara es óptica: no se toca la app. Aquí solo se recuerda dónde apunta, para colocar el subtítulo dentro del encuadre.
  const cam = { x: .5, y: .5, zoom: 1 };
  const place = () => {
    const W = innerWidth, H = innerHeight, z = cam.zoom;
    const cx = Math.min(W - W / z / 2, Math.max(W / z / 2, cam.x * W)), cy = Math.min(H - H / z / 2, Math.max(H / z / 2, cam.y * H));
    caption.style.left = `${cx}px`;
    caption.style.top = `${cy + H / z / 2 - H * .055 / z}px`;
    caption.style.bottom = "auto";
    caption.style.translate = "-50% -100%";
    caption.style.scale = String(1 / z);
    caption.style.transformOrigin = "50% 100%";
  };
  window.__stage = {
    /** Apunta la cámara virtual (fracciones de la ventana). El zoom real lo aplica ga_rec_stop sobre el video. */
    camera({ x = .5, y = .5, zoom = 1 }) { Object.assign(cam, { x, y, zoom }); place(); },
    /** La marca del clic: aparece solo cuando se toca, en el punto de la pantalla (ya con la cámara aplicada). */
    /** El cursor se desliza hasta el punto (se ve por dónde se mueve el mouse). La primera vez aparece ahí mismo. */
    aim(px, py) {
      if (!dot.classList.contains("is-on")) { dot.style.transition = "none"; dot.style.left = `${px - 260}px`; dot.style.top = `${py + 140}px`; void dot.offsetWidth; dot.style.transition = ""; }
      dot.classList.add("is-on"); dot.style.left = `${px}px`; dot.style.top = `${py}px`;
    },
    tap(px, py) {
      dot.classList.add("is-down"); setTimeout(() => dot.classList.remove("is-down"), 160);
      ripple.classList.remove("is-on");
      ripple.style.left = `${px}px`; ripple.style.top = `${py}px`;
      void ripple.offsetWidth;
      ripple.classList.add("is-on");
    },
    /** El teléfono con el chat entre la persona y la IA (conectada por MCP). */
    phone(on) { phone.classList.toggle("is-on", !!on); if (!on) msgs.textContent = ""; },
    /** Un mensaje: la persona aparece escrito de golpe; la IA «escribe» (puntitos) y después el texto va saliendo. Devuelve cuando terminó. */
    async chat(who, text) {
      const wait = ms => new Promise(done => setTimeout(done, ms));
      const bubble = document.createElement("div");
      bubble.className = `b ${who === "me" ? "me" : "ia"}`;
      msgs.append(bubble);
      while (msgs.children.length > 6) msgs.firstElementChild.remove();
      if (who === "me") { bubble.textContent = text; await wait(30); bubble.classList.add("is-on"); await wait(500); return; }
      bubble.classList.add("typing"); bubble.textContent = "• • •"; await wait(30); bubble.classList.add("is-on"); await wait(900);
      bubble.classList.remove("typing"); bubble.textContent = "";
      for (let i = 1; i <= text.length; i++) { bubble.textContent = text.slice(0, i); await wait(22); }
    },
    /** Un subtítulo por vez: el nuevo reemplaza al anterior; con texto vacío se apaga. */
    caption(text) {
      if (!text) { caption.classList.remove("is-on"); return; }
      caption.textContent = text;
      place();
      caption.classList.add("is-on");
    },
  };
  return true;
}
