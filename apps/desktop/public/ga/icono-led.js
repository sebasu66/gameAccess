/* <icono-led src="iconos/mando.svg" alt="Gameplay" density="48" color="#79ffba"></icono-led>
   density: LEDs on the shorter side (12–160). mask: auto | alpha | dark | light.
   color-mode="source" samples the artwork. saturation and brightness use 0–2 (default 1).
   text="Explorar juegos" scrolls a caption. element.text updates it live.
   Set CSS width and height to choose the panel dimensions.
   color-transition-ms controls transitions on color changes (default 400, 0 = instant).
   pulse() sends a bright crest and dim trough across active LEDs. Bind it to a button click.
   reveal-ms: duration of the initial LED reveal (0 = instant). replay() restarts it.
   reveal-mode: gradual (default), slide, or scatter. Add reverse to reassemble a scatter.
   Cross-origin images must permit CORS. Events: load, error. */
(() => {
  if (customElements.get('icono-led')) return;
  const STEPS = 32;
  const SCALE = 4;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  // Game Access: el latido tiene que salir con el clic. Con los tiempos originales (onda de 1,6 s y una subida de
  // 240 ms) el LED del borde arrancaba casi medio segundo después del toque y se sentía trabado (Seba, 2026-11-20).
  const WAVE_TRAVEL_MS = 260;
  const WAVE_RESPONSE_MS = 400;
  function waveResponse(age) {
    if (age <= 0 || age >= WAVE_RESPONSE_MS) return 0;
    const ease = t => (1 - Math.cos(Math.PI * t)) / 2;
    if (age < 100) return ease(age / 100);
    if (age < 240) return 1 - 1.8 * ease((age - 100) / 140);
    return -.8 * (1 - ease((age - 240) / (WAVE_RESPONSE_MS - 240)));
  }

  function canvasOf(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function readMask(image, cols, rows, mode, sourceColor, saturation, brightness) {
    const canvas = canvasOf(cols * SCALE, rows * SCALE);
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    const ratio = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight) * 0.83;
    const w = Math.max(1, Math.round(image.naturalWidth * ratio));
    const h = Math.max(1, Math.round(image.naturalHeight * ratio));
    const x = Math.floor((canvas.width - w) / 2);
    const y = Math.floor((canvas.height - h) / 2);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, x, y, w, h);
    const data = ctx.getImageData(x, y, w, h).data;
    const corners = [0, w - 1, (h - 1) * w, w * h - 1].map(i => i * 4);
    const mean = channel => corners.reduce((sum, i) => sum + data[i + channel], 0) / 4;
    const hasAlpha = corners.filter(i => data[i + 3] < 235).length >= 2;
    const background = [mean(0), mean(1), mean(2)];
    const levels = new Float32Array(cols * rows);
    const sums = sourceColor ? new Float32Array(levels.length * 3) : null;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const i = 4 * (py * w + px);
        const alpha = data[i + 3] / 255;
        let level = alpha;
        if (mode === 'dark' || mode === 'light') {
          const light = (0.2126 * data[i] + 0.7152 * data[i+1] + 0.0722 * data[i+2]) / 255;
          level *= mode === 'light' ? light : 1 - light;
        } else if (mode === 'auto' && !hasAlpha && !sourceColor) {
          const distance = Math.max(...background.map((bg, c) => Math.abs(data[i+c] - bg)));
          level *= Math.min(1, distance / 170);
        }
        const cell = Math.floor((py + y) / SCALE) * cols + Math.floor((px + x) / SCALE);
        levels[cell] += level / (SCALE * SCALE);
        if (sums) for (let c = 0; c < 3; c++) sums[cell*3+c] += data[i+c] * level / (SCALE*SCALE);
      }
    }
    const colors = sourceColor ? new Uint32Array(levels.length) : null;
    if (colors) for (let i=0; i<levels.length; i++) {
      if (!levels[i]) continue;
      const rgb = [0,1,2].map(c=>sums[i*3+c]/levels[i]);
      const gray = .2126*rgb[0] + .7152*rgb[1] + .0722*rgb[2];
      const channels = rgb.map(c=>Math.round(clamp((gray + (c-gray)*saturation)*brightness,0,255)));
      colors[i] = (channels[0]<<16) | (channels[1]<<8) | channels[2];
      if (!colors[i]) levels[i] = 0;
    }
    // Game Access: con un color fijo (sin color-mode="source"), `brightness` no se aplicaba a nada. Un ícono de
    // trazo fino deja cada celda a media luz y la matriz se ve apagada, así que acá sube el nivel de los LEDs.
    if (!colors && brightness !== 1) for (let i=0; i<levels.length; i++) levels[i] = clamp(levels[i]*brightness, 0, 1);
    return {levels, colors};
  }

  function paintLens(ctx, left, top, size, color, step) {
    const r = size / 2;
      const k = step / STEPS;
      const x = left+r, y=top+r;
      const glow = ctx.createRadialGradient(x - r * .06, y - r * .09, 0, x, y, r);
      const peak = Math.max(...color)/255;
      const lit = (base, intensity, opacity = 1, reflection = 0) => {
        const channels = color.map((c, n) => Math.round(clamp(base[n] + k * intensity(c) + (1 - k) * reflection, 0, 255)));
        return 'rgba(' + channels.join(',') + ',' + opacity + ')';
      };
      // An unpowered lens reflects ambient light inside its rim, with no halo.
      glow.addColorStop(0, lit([17,31,35], c => c * .86 + 80*peak, 1, 17));
      glow.addColorStop(.28, lit([13,25,28], c => c * 1.03 + 22*peak, 1, 15));
      glow.addColorStop(.48, lit([8,18,22], c => c * .97, 1, 12));
      glow.addColorStop(.56, lit([5,13,16], c => c * .63, 1, 9));
      glow.addColorStop(.61, lit([1,4,5], c => c * .53, .29 * k));
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(left, top, size, size);
  }

  function lensPainter(ctx, pitch, w, h, cols, rows) {
    const size = clamp(Math.ceil(pitch * 1.4), 12, 160);
    const span = pitch * 1.4;
    const slots = new Map(), pages = [];
    return (x,y,step,color) => {
      const key = step ? color * 64 + step : 0;
      let slot = slots.get(key);
      if (slot === undefined) {
        slot = slots.size;
        slots.set(key,slot);
        if (slot % 64 === 0) pages.push(canvasOf(size*8,size*8));
        const rgb = [(color>>>16)&255,(color>>>8)&255,color&255];
        paintLens(pages[slot>>>6].getContext('2d'),slot%8*size,((slot>>>3)%8)*size,size,rgb,step);
      }
      ctx.drawImage(pages[slot>>>6],slot%8*size,((slot>>>3)%8)*size,size,size,
        (x+.5)*w/cols-span/2,(y+.5)*h/rows-span/2,span,span);
    };
  }

  // Sample the travelling mask at fixed LED addresses on each column tick.
  function lateralDisplay(mask, cols, rows, travelMs) {
    let lastOffset;
    return (elapsed, reset, paint) => {
      const offset = cols - Math.min(cols, Math.floor(elapsed / travelMs * cols));
      if (offset === lastOffset) return;
      lastOffset = offset;
      reset();
      for (let y = 0; y < rows; y++) {
        for (let x = offset; x < cols; x++) {
          const step = Math.round(mask[y * cols + x - offset] * STEPS);
          if (step) paint(x, y, step, y * cols + x - offset);
        }
      }
    };
  }

  function scatterDisplay(cells, cols, rows) {
    const particles = cells.map(({x, y, step, order}) => {
      // Seed each path from its starting LED so replay and reverse match.
      let seed = order;
      const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      const dx = (x + .5) / cols - .5;
      const dy = (y + .5) / rows - .5;
      const angle = Math.atan2(dy, dx) + (random() - .5) * 1.65;
      const vx = Math.cos(angle), vy = Math.sin(angle);
      const travel = 1.15 / Math.max(Math.abs(vx), Math.abs(vy));
      const start = .09 + .28 * random() + .12 * Math.max(0, 1 - 2 * Math.hypot(dx, dy));
      const end = .78 + .22 * random();
      return {x, y, step, source: y * cols + x, vx: vx * travel * cols, vy: vy * travel * rows,
        bend: (random() - .5) * .26, start, end};
    });
    const grid = new Uint8Array(cols * rows);
    const sources = new Uint32Array(grid.length);
    return (progress, paint) => {
      grid.fill(0);
      for (const p of particles) {
        const t = clamp((progress - p.start) / (p.end - p.start), 0, 1);
        const distance = t * (.4 + .6 * t);
        const arc = p.bend * t * (1 - t);
        const x = Math.round(p.x + distance * p.vx - arc * p.vy * cols / rows);
        const y = Math.round(p.y + distance * p.vy + arc * p.vx * rows / cols);
        if (x < 0 || x >= cols || y < 0 || y >= rows) continue;
        const i = y * cols + x;
        if (p.step > grid[i]) {
          grid[i] = p.step;
          sources[i] = p.source;
        }
      }
      for (let i = 0; i < grid.length; i++) {
        if (grid[i]) paint(i % cols, Math.floor(i / cols), grid[i], sources[i]);
      }
    };
  }

  class IconoLed extends HTMLElement {
    static observedAttributes = ['src', 'alt', 'text', 'density', 'color', 'color-mode', 'saturation', 'brightness', 'mask', 'reveal-ms', 'reveal-mode', 'reverse'];
    #captionTimer = 0;
    #captionStart = null;
    #tintFrom = 0x6effae;
    #tintTo = 0x6effae;
    #tintStart = 0;
    #tintDuration = 0;
    #tintFrame = 0;
    #readTint() {
      const hex=this.getAttribute('color');
      return /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1),16) : 0x6effae;
    }
    #currentTint(now) {
      const t=this.#tintDuration ? clamp((now-this.#tintStart)/this.#tintDuration,0,1) : 1;
      if(t===1)return this.#tintTo;
      let rgb=0;
      for (const shift of [16,8,0]){
        const a=(this.#tintFrom>>>shift)&255, b=(this.#tintTo>>>shift)&255;
        rgb|=Math.round(a+(b-a)*t)<<shift;
      }
      return rgb;
    }
    #changeTint() {
      const now=performance.now();
      this.#tintFrom=this.#currentTint(now);
      this.#tintTo=this.#readTint();
      this.#tintStart=now;
      const duration=Number(this.getAttribute('color-transition-ms') ?? 400);
      this.#tintDuration=Number.isFinite(duration) ? Math.max(0,duration) : 400;
      cancelAnimationFrame(this.#tintFrame);
      const tick=time=>{
        this.#surface?.retint(this.#currentTint(time));
        if(time-this.#tintStart<this.#tintDuration)this.#tintFrame=requestAnimationFrame(tick);
      };
      tick(now);
    }
    get text() { return this.getAttribute('text') || ''; }
    set text(value) { this.setAttribute('text', value ?? ''); }
    #marquee(message, cols, rows, startRow, paint, clear) {
      const band = rows-startRow;
      const raster = canvasOf(cols,band);
      const ctx = raster.getContext('2d',{willReadFrequently:true});
      ctx.font = 'bold ' + Math.max(1,Math.floor(band*.79)) + 'px Arial, sans-serif';
      ctx.fillStyle='white';
      const metrics=ctx.measureText(message);
      const width=Math.ceil(metrics.width);
      const baseline=(band + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent)/2;
      const center=Math.floor((cols-width)/2);
      const speed=Math.max(8,cols*.22);
      const hold=width<=cols ? speed*.95 : 0;
      const period=cols+width+hold+speed*.3;
      this.#captionStart ??= performance.now();
      let lastX;
      const tick=()=>{
        const pos=((performance.now()-this.#captionStart)*speed/1000)%period;
        const travel=pos-Math.min(hold,Math.max(0,pos-(cols-center)));
        const x=cols-Math.floor(travel);
        if(x!==lastX){
          lastX=x;
          clear();
          ctx.clearRect(0,0,cols,band);
          ctx.fillText(message,x,baseline);
          const rgba=ctx.getImageData(0,0,cols,band).data;
          for(let i=0;i<cols*band;i++){
            const step=Math.round(rgba[i*4+3]*STEPS/255);
            if(step) paint(i%cols,startRow+Math.floor(i/cols),step);
          }
        }
        this.#captionTimer=setTimeout(tick,Math.max(16,1000/speed));
      };
      tick();
    }
    #overlay;
    #pulseFrame = 0;
    #surface;
    pulse() {
      if (!this.#surface || !this.isConnected) return;
      cancelAnimationFrame(this.#pulseFrame);
      const start = performance.now();
      const overlay = this.#overlay.getContext('2d');
      const crest = canvasOf(64,64);
      const brush = crest.getContext('2d');
      const glow = brush.createRadialGradient(32,32,0,32,32,32);
      glow.addColorStop(0,'rgba(255,255,255,1)');
      glow.addColorStop(.42,'rgba(255,255,255,.94)');
      glow.addColorStop(.62,'rgba(255,255,255,.55)');
      glow.addColorStop(.82,'rgba(255,255,255,.13)');
      glow.addColorStop(1,'rgba(255,255,255,0)');
      brush.fillStyle=glow;
      brush.fillRect(0,0,64,64);
      const draw = now => {
        const {off, active, arrival, cols, rows} = this.#surface;
        const w=off.width, h=off.height;
        const elapsed=now-start;
        overlay.clearRect(0,0,w,h);
        if (elapsed >= WAVE_TRAVEL_MS + WAVE_RESPONSE_MS) return;
        for (let i=0; i<active.length; i++) {
          if (!active[i]) continue;
          const wave=waveResponse(elapsed-arrival[i]);
          if (wave===0) continue;
          const x=i%cols, y=Math.floor(i/cols);
          const l=Math.round(x*w/cols), t=Math.round(y*h/rows);
          const cw=Math.round((x+1)*w/cols)-l, ch=Math.round((y+1)*h/rows)-t;
          if (wave>0) {
            overlay.globalAlpha=wave*active[i]/STEPS;
            overlay.drawImage(crest,l,t,cw,ch);
          } else {
            overlay.globalAlpha=-wave;
            overlay.drawImage(off,l,t,cw,ch,l,t,cw,ch);
          }
        }
        overlay.globalAlpha=1;
        this.#pulseFrame=requestAnimationFrame(draw);
      };
      this.#pulseFrame=requestAnimationFrame(draw);
    }
    #animation = 0;
    #started = null;
    #complete = false;
    #visible = false;
    #visibility = new IntersectionObserver(entries => {
      const visible = entries[entries.length - 1].isIntersecting;
      if (this.#visible !== visible) {
        this.#visible = visible;
        // Game Access: si el dibujo no llegó a cargarse (arranque con la ventana atrás), se vuelve a pedir al
        // aparecer en pantalla, en vez de quedarse con la matriz apagada.
        if (visible && !this.#image && this.getAttribute('src')) this.#load();
        else this.#queue();
      }
    });
    replay() {
      this.#started = null;
      this.#complete = false;
      cancelAnimationFrame(this.#animation);
      this.#queue();
    }
    #image;
    #ticket = 0;
    #frame = 0;
    #observer;
    #canvas;
    #ctx;
    #pixelRatioQuery;
    #queue = () => {
      if (this.isConnected && !this.#frame) this.#frame = requestAnimationFrame(() => {
        this.#frame = 0;
        this.#draw();
      });
    };
    #watchDpr = () => {
      this.#pixelRatioQuery?.removeEventListener('change', this.#watchDpr);
      this.#pixelRatioQuery = matchMedia('(resolution: ' + devicePixelRatio + 'dppx)');
      this.#pixelRatioQuery.addEventListener('change', this.#watchDpr);
      this.#queue();
    };
    constructor() {
      super();
      const root = this.attachShadow({mode:'open'});
      const style = document.createElement('style');
      style.textContent = ':host{position:relative;display:inline-block;width:12rem;aspect-ratio:1;vertical-align:middle}canvas{display:block;width:100%;height:100%}canvas+canvas{position:absolute;inset:0;pointer-events:none}';
      this.#canvas = canvasOf(1, 1);
      this.#canvas.setAttribute('aria-hidden','true');
      this.#overlay=canvasOf(1,1);
      this.#overlay.setAttribute('aria-hidden','true');
      root.append(style, this.#canvas, this.#overlay);
      this.#ctx = this.#canvas.getContext('2d', {alpha:false});
      this.#observer = new ResizeObserver(this.#queue);
    }
    connectedCallback() {
      this.#tintTo=this.#readTint();
      this.#tintDuration=0;
      this.#visibility.observe(this);
      this.#observer.observe(this);
      this.#watchDpr();
      this.#updateAlt();
      this.#load();
    }
    disconnectedCallback() {
      cancelAnimationFrame(this.#tintFrame);
      clearTimeout(this.#captionTimer);
      cancelAnimationFrame(this.#pulseFrame);
      this.#visibility.disconnect();
      this.#visible = false;
      cancelAnimationFrame(this.#animation);
      this.#ticket++;
      cancelAnimationFrame(this.#frame);
      this.#frame = 0;
      this.#observer.disconnect();
      this.#pixelRatioQuery?.removeEventListener('change', this.#watchDpr);
    }
    attributeChangedCallback(name, oldValue, newValue) {
      if (!this.isConnected || oldValue === newValue) return;
      if (name === 'src') this.#load();
      else if (name === 'color') this.#changeTint();
      else if (name === 'text') {
        this.#captionStart=null;
        this.#updateAlt();
        this.#queue();
      }
      else if (name === 'alt') this.#updateAlt();
      else if (['reveal-ms','reveal-mode','reverse'].includes(name)) this.replay();
      else this.#queue();
    }
    #updateAlt() {
      const alt = [this.getAttribute('alt'),this.text].filter(Boolean).join(' · ');
      this.setAttribute('role', alt ? 'img' : 'presentation');
      if (alt) this.setAttribute('aria-label', alt);
      else this.removeAttribute('aria-label');
    }
    async #load() {
      const ticket = ++this.#ticket;
      const src = this.getAttribute('src');
      this.#image = null;
      this.replay();
      if (!src) return;
      try {
        const url = new URL(src, document.baseURI);
        const img = new Image();
        if (/^https?:$/.test(url.protocol) && url.origin !== location.origin) img.crossOrigin = 'anonymous';
        img.src = url.href;
        // Game Access: con la ventana todavía sin mostrar, `decode()` se queda colgado y el botón se dibujaba con
        // todos los LED apagados para siempre. Si falla o tarda, alcanza con que la imagen haya cargado.
        await img.decode().catch(() => new Promise((done, fail) => {
          if (img.complete && img.naturalWidth) done();
          else { img.addEventListener('load', () => done(), {once:true}); img.addEventListener('error', fail, {once:true}); }
        }));
        if (!img.naturalWidth) throw new Error('icono-led: ' + url.href + ' sin tamaño');
        if (ticket !== this.#ticket) return;
        this.#image = img;
        this.#draw(true);
      } catch (error) {
        if (ticket === this.#ticket) this.#fail(error);
      }
    }
    #fail(error) {
      this.#image = null;
      this.#queue();
      this.dispatchEvent(new CustomEvent('error', {detail:error}));
    }
    #draw(loaded = false) {
      clearTimeout(this.#captionTimer);
      cancelAnimationFrame(this.#animation);
      const rect = this.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        if (loaded) this.dispatchEvent(new Event('load'));
        return;
      }
      const dpr = Math.min(devicePixelRatio || 1, 3, 4096 / Math.max(rect.width, rect.height));
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      const density = clamp(Math.round(Number(this.getAttribute('density')) || 48), 12, 160);
      const pitch = Math.max(Math.min(w,h) / density, Math.max(w,h) / 400);
      const cols = Math.max(1, Math.round(w / pitch));
      const rows = Math.max(1, Math.round(h / pitch));
      const caption=this.text.trim();
      const band=caption ? (this.getAttribute('src') ? Math.min(rows,Math.max(8,Math.round(rows*.26))) : rows) : 0;
      const artRows=rows-band;
      const ctx = this.#ctx;
      this.#canvas.width = w;
      this.#canvas.height = h;
      ctx.fillStyle = '#03090c';
      ctx.fillRect(0,0,w,h);
      let levels, colors;
      const adjustment = name => {
        const value=Number(this.getAttribute(name) ?? 1);
        return Number.isFinite(value) ? clamp(value,0,2) : 1;
      };
      if (this.#image && artRows) {
        try { ({levels,colors}=readMask(this.#image, cols, artRows, this.getAttribute('mask') || 'auto',
          this.getAttribute('color-mode')==='source', adjustment('saturation'), adjustment('brightness'))); }
        catch (error) { this.#fail(error); return; }
      }
      let mono=this.#currentTint(performance.now());
      const paint = lensPainter(ctx,pitch,w,h,cols,rows);
      const size=clamp(Math.ceil(pitch*1.4),12,160), span=pitch*1.4;
      const tintAtlas=canvasOf(size*(STEPS+1),size);
      const tintCtx=tintAtlas.getContext('2d');
      const updateAtlas=color=>{
        const rgb=[color>>>16,(color>>>8)&255,color&255];
        tintCtx.clearRect(0,0,tintAtlas.width,size);
        for(let s=1;s<=STEPS;s++)paintLens(tintCtx,s*size,0,size,rgb,s);
      };
      const paintTint=(x,y,step)=>ctx.drawImage(tintAtlas,step*size,0,size,size,
        (x+.5)*w/cols-span/2,(y+.5)*h/rows-span/2,span,span);
      updateAtlas(mono);
      const active = new Uint8Array(cols*rows);
      this.#overlay.width=w;
      this.#overlay.height=h;
      const duration = Number(this.getAttribute('reveal-ms'));
      const reveal = levels && Number.isFinite(duration) && duration > 0 && !this.#complete;
      const cells = [];
      const slide = this.getAttribute('reveal-mode') === 'slide';
      const scatter = this.getAttribute('reveal-mode') === 'scatter';
      const reverse = this.hasAttribute('reverse');
      const endsBlank = scatter && !reverse;
      const drawDot = (x, y, step, source = y * cols + x) => {
        active[y*cols+x]=step;
        if(colors) paint(x,y,step,colors[source]);
        else paintTint(x,y,step);
      };
      for (let y=0; y<rows; y++) for (let x=0; x<cols; x++) paint(x,y,0,0);
      const off=canvasOf(w,h);
      off.getContext('2d').drawImage(this.#canvas,0,0);
      const arrival=new Float32Array(cols*rows);
      const radius=Math.hypot(w,h)/2;
      for (let i=0;i<arrival.length;i++) {
        const dx=((i%cols+.5)/cols-.5)*w;
        const dy=((Math.floor(i/cols)+.5)/rows-.5)*h;
        arrival[i]=Math.hypot(dx,dy)/radius*WAVE_TRAVEL_MS;
      }
      const split=Math.round(artRows*h/rows);
      const retint=color=>{
        if(color===mono)return;
        mono=color;
        const top=colors ? split : 0;
        if(top>=h)return;
        updateAtlas(color);
        ctx.drawImage(off,0,top,w,h-top,0,top,w,h-top);
        for(let i=colors ? artRows*cols : 0;i<active.length;i++){
          if(active[i])paintTint(i%cols,Math.floor(i/cols),active[i]);
        }
      };
      this.#surface={off,active,arrival,rows,cols,retint};
      const reset=()=>{
        ctx.drawImage(off,0,0,w,split,0,0,w,split);
        active.fill(0,0,artRows*cols);
      };
      for (let y = 0; y < artRows; y++) for (let x = 0; x < cols; x++) {
        const step = Math.round(clamp(levels?.[y*cols+x] || 0, 0, 1) * STEPS);
        if (!reveal && !endsBlank && step) drawDot(x,y,step);
        if (reveal && step && !slide) {
          // Stable spatial hash keeps the same activation order across resizes.
          let hash = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663);
          hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
          cells.push({x, y, step, order: (hash ^ (hash >>> 16)) >>> 0});
        }
      }
      if (reveal && this.#visible) {
        let paintSlide, paintScatter;
        if (slide || scatter) {
          if (scatter) paintScatter = scatterDisplay(cells, cols, artRows);
          else paintSlide = lateralDisplay(levels, cols, artRows, duration);
        } else {
          cells.sort((a,b) => a.order - b.order);
        }
        let next = 0;
        this.#started ??= performance.now();
        const advance = now => {
          const elapsed = Math.max(0, now - this.#started);
          const progress = clamp(elapsed / duration, 0, 1);
          if (scatter) {
            reset();
            paintScatter(reverse ? 1 - progress : progress, drawDot);
          } else if (slide) {
            paintSlide(elapsed, reset, drawDot);
          } else {
            const limit = Math.floor(progress * cells.length);
            while (next < limit) {
              const {x, y, step} = cells[next++];
              drawDot(x, y, step);
            }
          }
          if (elapsed < duration) this.#animation = requestAnimationFrame(advance);
          else {
            this.#complete = true;
            this.#queue();
          }
        };
        advance(performance.now());
      }
      if (band && this.#visible) this.#marquee(caption,cols,rows,artRows,(x,y,step)=>{
        active[y*cols+x]=step;
        paintTint(x,y,step);
      },()=>{
        ctx.drawImage(off,0,split,w,h-split,0,split,w,h-split);
        active.fill(0,artRows*cols);
      });
      if (loaded) this.dispatchEvent(new Event('load'));
    }
  }
  customElements.define('icono-led', IconoLed);
})();
