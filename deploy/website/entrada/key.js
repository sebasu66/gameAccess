// Quita en vivo el fondo magenta de un video grabado (chroma key con WebGL): el archivo se sirve tal cual, sin recomprimir.
// El video sigue en su lugar (transparente) y encima se dibuja cada cuadro en un <canvas class="key">.
// Solo se toca el borde que linda con el fondo (ahí se saca el halo rosa): los rosas de adentro de la aplicación quedan igual.
window.GAKey = (video) => {
  const canvas = document.createElement('canvas');
  canvas.className = 'key';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false });
  if (!gl) return; // sin WebGL se ve el video como es

  const VERTEX = 'attribute vec2 p; varying vec2 uv; void main() { uv = vec2(p.x, -p.y) * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
  const FRAGMENT = `precision mediump float;
    varying vec2 uv; uniform sampler2D frame; uniform vec3 key; uniform vec2 px;
    float spill(vec3 c) { return min(c.r, c.b) - c.g; }
    float isBg(vec2 at) { return step(distance(texture2D(frame, at).rgb, key), .11); }
    void main() {
      vec3 c = texture2D(frame, uv).rgb;
      if (distance(c, key) < .11) { gl_FragColor = vec4(0.); return; }
      float near = 0.;
      for (int r = 1; r <= 2; r++) {
        vec2 d = px * float(r) * 1.6;
        near += isBg(uv + vec2(d.x, 0.)) + isBg(uv - vec2(d.x, 0.)) + isBg(uv + vec2(0., d.y)) + isBg(uv - vec2(0., d.y));
        near += isBg(uv + d) + isBg(uv - d) + isBg(uv + vec2(d.x, -d.y)) + isBg(uv + vec2(-d.x, d.y));
      }
      if (near < .5) { gl_FragColor = vec4(c, 1.); return; }
      float a = 1. - clamp(spill(c) / spill(key), 0., 1.);
      if (a < .04) { gl_FragColor = vec4(0.); return; }
      vec3 fg = clamp((c - (1. - a) * key) / a, 0., 1.);
      fg.rb -= max(spill(fg), 0.);
      gl_FragColor = vec4(fg * a, a);
    }`;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [name, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
  const keyAt = gl.getUniformLocation(program, 'key'), pxAt = gl.getUniformLocation(program, 'px');
  gl.uniform3f(keyAt, 237 / 255, 72 / 255, 153 / 255);

  // El tono exacto del fondo depende de cómo decodifica cada navegador: se toma de una esquina del propio video.
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  const sample = () => {
    probe.drawImage(video, 6, 6, 4, 4, 0, 0, 1, 1);
    const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
    if (r > 180 && g < 130 && b > 100) gl.uniform3f(keyAt, r / 255, g / 255, b / 255);
  };

  const draw = () => {
    if (video.readyState < 2 || video.currentTime < Number(video.dataset.start || 0)) return; // lo recortado del principio no se dibuja
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(pxAt, 1 / canvas.width, 1 / canvas.height);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  video.addEventListener('loadeddata', () => { sample(); draw(); });
  video.addEventListener('seeked', draw);
  video.addEventListener('emptied', () => gl.clear(gl.COLOR_BUFFER_BIT));
  let frame = 0;
  const next = video.requestVideoFrameCallback ? (fn) => video.requestVideoFrameCallback(fn) : (fn) => requestAnimationFrame(fn);
  const cancel = video.cancelVideoFrameCallback ? (id) => video.cancelVideoFrameCallback(id) : cancelAnimationFrame;
  const tick = () => { draw(); frame = video.paused || video.ended ? 0 : next(tick); };
  video.addEventListener('play', () => { cancel(frame); frame = next(tick); });
  canvas.addEventListener('webglcontextlost', () => { video.classList.remove('is-keyed'); canvas.remove(); });

  video.classList.add('is-keyed');
  video.after(canvas);
};
