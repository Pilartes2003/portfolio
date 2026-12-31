// ---------------------------------------------------------------
// Retrato em partículas (topo da página).
// Lê os píxeis de img/tommy-particulas.webp e desenha um ponto por
// cada zona da foto, com a cor original. Tudo o que mexe é calculado
// na placa gráfica (WebGL), para não pesar no telemóvel.
// Sem WebGL, fica a fotografia recortada normal.
// ---------------------------------------------------------------
(() => {
  const box = document.getElementById('heroPortrait');
  if (!box) return;
  const img = box.querySelector('img');
  const canvas = box.querySelector('canvas');

  // Valores para afinar o efeito
  const ACROSS = 190;       // partículas na largura do retrato: mais = mais detalhe
  const DOT = 1.22;         // tamanho do ponto em relação ao espaçamento
  const RADIUS = 78;        // alcance do rato (px)
  const PUSH = 46;          // força com que as partículas fogem (px)
  const DURATION = 1900;    // tempo até o retrato se formar (ms)
  const HOLD = 300;         // pausa com o retrato grande antes do zoom (ms)
  const BIG = .84;          // altura do retrato na abertura (parte do ecrã)

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  let intro = root.classList.contains('intro'), scale = 1, settleTimer = 0;
  const fallback = () => { box.classList.add('show-photo'); box.style.transform = ''; root.classList.remove('intro'); intro = false; };

  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) { fallback(); return; }

  const VERTEX = `
    attribute vec2 aPos; attribute vec3 aColor; attribute vec4 aRnd;
    uniform vec2 uCanvas, uPad, uSize, uPointer, uTilt;
    uniform float uTime, uForce, uScatter, uDot, uDpr, uRadius, uPush;
    varying vec4 vColor;
    void main() {
      vec2 home = uPad + aPos * uSize;
      // Entrada: cada partícula tem o seu atraso, de cima para baixo
      float delay = aRnd.x * .3 + aPos.y * .25;
      float t = clamp((uTime - delay) / .45, 0., 1.);
      t = 1. - pow(1. - t, 4.);
      float angle = aRnd.y * 6.2831;
      vec2 dir = vec2(cos(angle), sin(angle));
      vec2 p = home + dir * (40. + 200. * aRnd.z) * (1. - t);
      // Saída: ao fazer scroll o retrato desfaz-se para cima e para o lado
      float away = smoothstep(aRnd.x * .5, 1., uScatter);
      p += (dir * 70. + vec2(90., -130.) * aRnd.z) * away;
      // Profundidade: as zonas claras mexem um pouco mais do que as escuras
      float depth = dot(aColor, vec3(.33)) - .4;
      p += uTilt * depth * 12.;
      // Rato: as partículas afastam-se e voltam ao lugar
      vec2 d = p - uPointer;
      float len = max(length(d), .001);
      float f = 1. - smoothstep(0., uRadius, len);
      p += (d / len + dir * .35) * f * uForce * uPush * (.45 + aRnd.w);
      gl_Position = vec4(p.x / uCanvas.x * 2. - 1., 1. - p.y / uCanvas.y * 2., 0., 1.);
      gl_PointSize = uDot * uDpr * (.78 + .4 * aRnd.w);
      vColor = vec4(aColor, t * (1. - away));
    }`;
  const FRAGMENT = `
    precision mediump float; varying vec4 vColor;
    void main() {
      float a = (1. - smoothstep(.36, .5, length(gl_PointCoord - .5))) * vColor.a;
      gl_FragColor = vec4(vColor.rgb * a, a);
    }`;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { fallback(); return; }
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  [['aPos', 2, 0], ['aColor', 3, 8], ['aRnd', 4, 20]].forEach(([name, size, offset]) => {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 36, offset);
  });
  const uniforms = {};
  ['uCanvas', 'uPad', 'uSize', 'uPointer', 'uTilt', 'uTime', 'uForce', 'uScatter', 'uDot', 'uDpr', 'uRadius', 'uPush']
    .forEach(name => { uniforms[name] = gl.getUniformLocation(program, name); });

  let pixels, count = 0, width = 0;
  let visible = false, frame = 0, last = 0, elapsed = 0;
  const pointer = { x: -999, y: -999, tx: -999, ty: -999, force: 0, target: 0 };
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };

  function readPixels() {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    pixels = ctx.getImageData(0, 0, c.width, c.height);
  }

  // Abertura: põe o retrato grande e ao centro do ecrã
  function center() {
    box.style.transform = '';
    const r = box.getBoundingClientRect(), vw = root.clientWidth, vh = window.innerHeight;
    scale = Math.max(1, Math.min(vh * BIG / r.height, vw * .92 / r.width));
    const x = vw / 2 - (r.left + r.width / 2), y = vh / 2 - (r.top + r.height / 2);
    box.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }
  // Fim da abertura: o retrato vai para o lugar e o texto aparece
  function settle() {
    if (!intro) return;
    intro = false;
    clearTimeout(settleTimer);
    root.classList.add('intro-out');
    root.classList.remove('intro');
    box.style.transform = '';
    setTimeout(() => { root.classList.remove('intro-out'); scale = 1; resize(); wake(); }, 1500);
  }

  // Ajusta a resolução do canvas (maior enquanto o retrato está ampliado)
  function resize() {
    const dpr = Math.min((window.devicePixelRatio || 1) * scale, 3);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(uniforms.uDpr, dpr);
    if (count) render();
  }

  // Cria as partículas para o tamanho atual do retrato
  function build() {
    const w = box.clientWidth, h = box.clientHeight;
    width = w;
    const data = [];
    const spacing = Math.max(w / ACROSS, 1.6);
    const cols = Math.round(w / spacing), rows = Math.round(h / spacing);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        let x = (col + (row % 2 ? .75 : .25)) / cols, y = (row + .5) / rows;
        const i = (Math.floor(y * pixels.height) * pixels.width + Math.min(pixels.width - 1, Math.floor(x * pixels.width))) * 4;
        if (pixels.data[i + 3] < 128) continue;
        // Em baixo e dos lados da T-shirt o retrato vai-se desfazendo
        const fade = Math.min(1, (1 - y) / .22, .15 + Math.min(x, 1 - x) / .13);
        if (Math.random() > fade) continue;
        // Pequeno desvio, para não se notarem as linhas da grelha
        x += (Math.random() - .5) * .35 / cols; y += (Math.random() - .5) * .35 / rows;
        // Algumas partículas soltas à volta do contorno
        if (Math.random() < .035 + (1 - fade) * .2) {
          const a = Math.random() * 6.2831, r = Math.pow(Math.random(), 3) * 46;
          x += Math.cos(a) * r / w; y += Math.sin(a) * r / h;
        }
        data.push(x, y, pixels.data[i] / 255, pixels.data[i + 1] / 255, pixels.data[i + 2] / 255,
          Math.random(), Math.random(), Math.random(), Math.random());
      }
    }
    count = data.length / 9;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.uniform2f(uniforms.uCanvas, canvas.clientWidth, canvas.clientHeight);
    gl.uniform2f(uniforms.uPad, -canvas.offsetLeft, -canvas.offsetTop);
    gl.uniform2f(uniforms.uSize, w, h);
    gl.uniform1f(uniforms.uDot, spacing * DOT);
    gl.uniform1f(uniforms.uRadius, RADIUS);
    gl.uniform1f(uniforms.uPush, PUSH);
    resize();
  }

  function render() {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, count);
  }

  function draw(now) {
    frame = 0;
    const dt = Math.min(now - last, 100); last = now;
    let scatter = 0;
    if (still.matches) {
      elapsed = DURATION; pointer.force = pointer.target = 0; tilt.x = tilt.y = tilt.tx = tilt.ty = 0;
    } else {
      elapsed = Math.min(elapsed + dt, DURATION);
      const follow = 1 - Math.exp(-dt / 70), settle = 1 - Math.exp(-dt / 190);
      pointer.x += (pointer.tx - pointer.x) * follow;
      pointer.y += (pointer.ty - pointer.y) * follow;
      pointer.force += (pointer.target - pointer.force) * settle;
      tilt.x += (tilt.tx - tilt.x) * settle;
      tilt.y += (tilt.ty - tilt.y) * settle;
      const rect = box.getBoundingClientRect();
      if (!root.classList.contains('intro') && !root.classList.contains('intro-out')) scatter = Math.min(1, Math.max(0, (60 - rect.top) / rect.height));
    }
    gl.uniform1f(uniforms.uTime, elapsed / DURATION);
    gl.uniform2f(uniforms.uPointer, pointer.x, pointer.y);
    gl.uniform1f(uniforms.uForce, pointer.force);
    gl.uniform2f(uniforms.uTilt, tilt.x, tilt.y);
    gl.uniform1f(uniforms.uScatter, scatter);
    render();
    if (intro && !settleTimer && elapsed >= DURATION) settleTimer = setTimeout(settle, HOLD);
    // Só continua a desenhar enquanto houver alguma coisa a mexer
    const moving = elapsed < DURATION
      || Math.abs(pointer.target - pointer.force) > .004
      || Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) > .2
      || Math.abs(tilt.tx - tilt.x) + Math.abs(tilt.ty - tilt.y) > .004;
    if (moving) wake();
  }
  function wake() {
    if (frame || !visible || !count) return;
    if (performance.now() - last > 100) last = performance.now();
    frame = requestAnimationFrame(draw);
  }

  function onPointer(e) {
    if (!visible || still.matches) return;
    const rect = canvas.getBoundingClientRect();
    // Durante a abertura o canvas está ampliado: converte para o tamanho real
    const k = canvas.clientWidth / rect.width;
    const x = (e.clientX - rect.left) * k, y = (e.clientY - rect.top) * k;
    const inside = x > 0 && y > 0 && x < canvas.clientWidth && y < canvas.clientHeight;
    if (inside && pointer.force < .02) { pointer.x = x; pointer.y = y; }
    if (inside) { pointer.tx = x; pointer.ty = y; }
    pointer.target = inside ? 1 : 0;
    if (e.pointerType === 'mouse') {
      tilt.tx = e.clientX / window.innerWidth * 2 - 1;
      tilt.ty = e.clientY / window.innerHeight * 2 - 1;
    }
    wake();
  }
  const release = () => { pointer.target = 0; wake(); };

  function start() {
    intro = intro && root.classList.contains('intro') && window.scrollY < 10;
    if (!intro) root.classList.remove('intro');
    window.heroIntro = true;
    if (intro) {
      center();
      // Quem não quiser esperar: qualquer toque, tecla ou scroll salta a abertura
      ['wheel', 'touchstart', 'keydown', 'pointerdown', 'scroll'].forEach(type => window.addEventListener(type, settle, { passive: true, once: true }));
      window.addEventListener('resize', () => { if (intro) center(); });
    }
    try { readPixels(); build(); } catch { fallback(); return; }
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
    }, { threshold: 0 }).observe(box);
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    window.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') release(); });
    window.addEventListener('pointercancel', release);
    document.documentElement.addEventListener('pointerleave', release);
    window.addEventListener('scroll', wake, { passive: true });
    still.addEventListener('change', wake);
    new ResizeObserver(() => { if (box.clientWidth && box.clientWidth !== width) { build(); wake(); } }).observe(box);
    canvas.addEventListener('webglcontextlost', () => { visible = false; count = 0; canvas.hidden = true; fallback(); });
  }
  if (img.complete && img.naturalWidth) start();
  else { img.addEventListener('load', start, { once: true }); img.addEventListener('error', fallback, { once: true }); }
})();
