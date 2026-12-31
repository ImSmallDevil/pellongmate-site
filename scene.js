// 첫 화면의 3D 그림. 외부 라이브러리 없이 WebGL2로 그립니다.
// WebGL2를 쓸 수 없으면 아무것도 하지 않고, index.html의 평면 SVG 그림이 그대로 보입니다.
{
  const scene = document.getElementById('scene');
  const svg = scene.querySelector('svg');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });

  const start = () => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { sin, cos, PI, min, max, hypot, abs } = Math;
    const rgb = hex => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
    const INK = rgb('#0b2a50'), PALE = rgb('#eef4fb'), GLASS = rgb('#c4e0fd'), VIOLET = rgb('#7c4dff'), WHITE = [1, 1, 1];
    // 웹페이지, 윈도우 앱, 모바일 앱의 색: [진한 색, 화면 안에서 쓰는 옅은 색]
    const THEME = [['#ff6b4a', '#ffd3c7'], ['#ffb81f', '#ffe7ae'], ['#12bf8f', '#b5efdc']];
    const [CORAL, YELLOW, MINT] = THEME.map(([c]) => rgb(c));

    // 행렬(열 우선)
    const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
    const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
    const scale = (x, y = x, z = x) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
    const rotX = a => new Float32Array([1, 0, 0, 0, 0, cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1]);
    const rotY = a => new Float32Array([cos(a), 0, -sin(a), 0, 0, 1, 0, 0, sin(a), 0, cos(a), 0, 0, 0, 0, 1]);
    const all = (...m) => m.reduce(mul);
    const sub = (a, b) => a.map((v, i) => v - b[i]);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unit = a => { const l = hypot(...a) || 1; return a.map(v => v / l); };
    const mixv = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    const smooth = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const look = (eye, at) => {
      const z = unit(sub(eye, at)), x = unit(cross([0, 1, 0], z)), y = cross(z, x);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
    };
    const persp = (half, n, f) => new Float32Array([1 / half, 0, 0, 0, 0, 1 / half, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
    const ortho = (s, n, f) => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]);

    // 셰이더
    const program = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + src);
        gl.compileShader(s);
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader');
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
      return { p, u };
    };
    const main = program(`
      layout(location=0) in vec3 pos; layout(location=1) in vec3 nor; layout(location=2) in vec2 uv;
      uniform mat4 M, VP, L; out vec3 P, N; out vec4 S; out vec2 T;
      void main(){ vec4 w = M*vec4(pos,1.); P = w.xyz; N = mat3(M)*nor; S = L*w; T = uv; gl_Position = VP*w; }`, `
      precision highp sampler2DShadow;
      in vec3 P, N; in vec4 S; in vec2 T; out vec4 o;
      uniform vec3 eye, sun, color; uniform int mode; uniform float glow;
      uniform sampler2D tex; uniform sampler2DShadow shade;
      float lit(){
        vec3 s = S.xyz*.5+.5; float a = 0.;
        for(int i=0;i<16;i++){ float r = sqrt((float(i)+.5)/16.)*.011, t = float(i)*2.4; a += texture(shade, vec3(s.xy+r*vec2(cos(t),sin(t)), s.z-.004)); }
        return a/16.;
      }
      void main(){
        vec3 n = normalize(N), v = normalize(eye-P);
        if(mode==4){ float a = (1.-lit())*.42*smoothstep(3.9,2.4,length(P.xz*vec2(1.,1.3))); o = vec4(vec3(.027,.125,.247)*a, a); return; }
        if(!gl_FrontFacing) n = -n;
        vec3 h = normalize(sun+v);
        float d = max(dot(n,sun),0.), f = pow(1.-max(dot(n,v),0.),3.), sp = pow(max(dot(n,h),0.),70.);
        if(mode==2){ float a = .93; vec3 c = pow(color*(.92-.1*n.y+.08*d), vec3(.4545)); o = vec4(min(c,1.)*a, a); return; }
        if(mode==3){ // 유리처럼 비치는 구름 앞면
          float a = clamp(.1 + .75*f + .22*max(n.y,0.)*d, 0., .95);
          vec3 rim = mix(vec3(1.,.55,.62), vec3(.45,1.,.82), smoothstep(-.8,.8,n.x)); rim = mix(rim, vec3(1.,.93,.7), max(n.y,0.)*.7);
          vec3 c = pow(mix(color, rim, .25*max(n.y,0.)+.7*f), vec3(.4545));
          float hi = sp*.8; o = vec4(c*a+hi, min(1.,a+hi)); return;
        }
        if(mode==1){ // 켜졌다 꺼지는 화면
          vec3 c = mix(vec3(.045,.16,.31), texture(tex,T).rgb, glow);
          float sheen = smoothstep(.0,.9,T.x*.6+T.y)*.05; o = vec4(c*(.93+.07*lit())+sheen*(1.-glow*.6), 1.); return;
        }
        float s = lit()*step(0.,dot(n,sun));
        vec3 sky = mix(vec3(.30,.40,.55), vec3(.62,.72,.85), n.y*.5+.5);
        vec3 c = color*(sky + d*s*.75) + sp*s*.5 + f*vec3(.35,.6,.95)*.35;
        c = mix(c, vec3(1.), glow);
        o = vec4(pow(min(c,1.), vec3(.4545)), 1.);
      }`);
    const depth = program('layout(location=0) in vec3 pos; uniform mat4 M, L; void main(){ gl_Position = L*M*vec4(pos,1.); }', 'void main(){}');

    // 도형
    const mesh = (v, idx) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
      [[3, 0], [3, 12], [2, 24]].forEach(([n, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, off); });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { vao, n: idx.length };
    };
    const grid = (nu, nv, at) => { // at(u, v) → [위치, 법선]
      const v = [], idx = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, n] = at(i / nu, j / nv); v.push(...p, ...n, i / nu, j / nv); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      return mesh(v, idx);
    };
    const onSphere = (u, v) => { const a = u * 2 * PI, b = (v - .5) * PI; return [cos(b) * sin(a), sin(b), cos(b) * cos(a)]; };
    const ball = grid(32, 20, (u, v) => { const n = onSphere(u, v); return [n, n]; });
    const rod = grid(12, 1, (u, v) => { const a = u * 2 * PI, n = [sin(a), 0, cos(a)]; return [[n[0], v, n[2]], n]; });
    const outline = (w, h, r) => {
      const pts = [];
      [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], q) => {
        for (let i = 0; i <= 10; i++) { const a = (q + i / 10) * PI / 2; pts.push([sx * (w / 2 - r), sy * (h / 2 - r), cos(a), sin(a)]); }
      });
      return pts;
    };
    const slab = (w, h, d, r, b) => { // 모서리를 둥글린 판
      const pts = outline(w, h, r), v = [], idx = [], rings = [];
      for (const s of [1, -1]) for (let i = 0; i <= 5; i++) { const a = (s > 0 ? 1 - i / 5 : -i / 5) * PI / 2; rings.push([r - b + b * cos(a), s * (d / 2 - b) + b * sin(a), cos(a), sin(a)]); }
      for (const [off, z, k, nz] of rings) for (const [x, y, nx, ny] of pts) v.push(x + nx * off, y + ny * off, z, nx * k, ny * k, nz, 0, 0);
      const n = pts.length;
      for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b2 = j * n + (i + 1) % n; idx.push(a, a + n, b2, b2, a + n, b2 + n); }
      for (let i = 1; i < n - 1; i++) { const l = (rings.length - 1) * n; idx.push(0, i, i + 1, l, l + i + 1, l + i); }
      return mesh(v, idx);
    };
    const sheet = (w, h, r) => {
      const v = [], idx = [], pts = outline(w, h, r);
      for (const [x, y, nx, ny] of pts) { const px = x + nx * r, py = y + ny * r; v.push(px, py, 0, 0, 0, 1, px / w + .5, .5 - py / h); }
      for (let i = 1; i < pts.length - 1; i++) idx.push(0, i, i + 1);
      return mesh(v, idx);
    };
    const bend = (pts, r) => { // 꺾이는 곳을 둥글린 선
      const out = [pts[0]];
      for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i], a = sub(pts[i - 1], p), b = sub(pts[i + 1], p), k = min(r, hypot(...a) / 2, hypot(...b) / 2);
        const s = mixv(p, sub(p, unit(a).map(x => -x)), k), e = mixv(p, sub(p, unit(b).map(x => -x)), k);
        for (let t = 0; t <= 8; t++) out.push(mixv(mixv(s, p, t / 8), mixv(p, e, t / 8), t / 8));
      }
      return [...out, pts[pts.length - 1]];
    };
    const pipe = (pts, r) => grid(16, pts.length - 1, (u, v) => {
      const i = Math.round(v * (pts.length - 1)), t = unit(sub(pts[min(i + 1, pts.length - 1)], pts[max(i - 1, 0)]));
      const side = [t[1], -t[0], 0], a = u * 2 * PI, n = [side[0] * cos(a), side[1] * cos(a), -sin(a)];
      return [pts[i].map((x, k) => x + n[k] * r), n];
    });
    const spark = (() => {
      const v = [], idx = [], at = i => { const a = i * PI / 4, r = i % 2 ? .24 : 1; return [r * sin(a), r * cos(a), 0]; };
      for (let i = 0; i < 8; i++) for (const z of [.26, -.26]) {
        const c = [0, 0, z], [a, b] = z > 0 ? [at(i + 1), at(i)] : [at(i), at(i + 1)], n = unit(cross(sub(a, c), sub(b, c)));
        for (const p of [c, a, b]) { idx.push(idx.length); v.push(...p, ...n, 0, 0); }
      }
      return mesh(v, idx);
    })();

    // 구름: 공 여러 개를 매끄럽게 이어 붙인 덩어리
    const puffs = [[-1.7, .78, 0, .9], [-.75, 1.3, -.1, .88], [.14, 1.6, 0, 1.36], [1.05, 1.25, .1, .9], [1.75, .8, 0, .92], [0, .7, .15, 1.0], [-.9, .6, .2, .8], [.95, .6, .2, .8]];
    const cloudAt = p => {
      let d = 9;
      for (const [x, y, z, r] of puffs) {
        const e = hypot(p[0] - x, p[1] - y, (p[2] - z) * 1.25) - r, h = max(.16 - abs(d - e), 0) / .16;
        d = min(d, e) - h * h * .04;
      }
      const floor = -.12 - p[1], h = max(.3 - abs(d - floor), 0) / .3;
      return max(d, floor) + h * h * .075;
    };
    const cloud = grid(150, 96, (u, v) => {
      const dir = onSphere(u, v), c = [0, .75, 0];
      let t = 4.5;
      for (let i = 0; i < 90; i++) t -= cloudAt(c.map((x, k) => x + dir[k] * t)) * .6;
      const p = c.map((x, k) => x + dir[k] * t), e = .012;
      return [p, unit([0, 1, 2].map(k => cloudAt(p.map((x, i) => x + (i === k ? e : 0))) - cloudAt(p.map((x, i) => x - (i === k ? e : 0)))))];
    });

    // 신경망: 각 점이 제자리 둘레에서 상하좌우로 조금씩 움직이고 연결선이 따라간다
    const nodes = [
      [-.62, 2.28, .1], [.14, 2.5, -.15], [.92, 2.28, .1],
      [-1.55, 1.3, .1], [-.42, 1.5, .4], [.7, 1.5, .4], [1.72, 1.3, .1],
      [-.66, .5, .1], [.22, .5, .1], [1.1, .5, .1],
    ].map((p, i) => ({ p, c: [CORAL, VIOLET, MINT, YELLOW, MINT, CORAL, VIOLET, CORAL, YELLOW, MINT][i], r: i > 6 ? .19 : .125, a: i > 6 ? .04 : .13, s: i * 2.4 }));
    const nodeAt = (n, t) => [n.p[0] + n.a * (sin(t * 1.05 + n.s) + .45 * sin(t * 1.9 + n.s * 2.1)), n.p[1] + n.a * (cos(t * .85 + n.s * 1.7) + .45 * sin(t * 1.6 + n.s)), n.p[2]];
    const links = [];
    for (let i = 0; i < 3; i++) for (let j = 3; j < 7; j++) links.push([i, j]);
    for (let i = 3; i < 7; i++) for (let j = 7; j < 10; j++) links.push([i, j]);

    const FLOOR = -2.72;
    const wires = [
      [[-.66, .5, .1], [-.66, -.3, .1], [-.96, -.62, .1], [-2.15, -.62, .1], [-2.15, -1.2, .1]],
      [[.22, .5, .1], [.22, -.8, .1]],
      [[1.1, .5, .1], [1.1, -.22, .1], [1.36, -.48, .1], [2.42, -.48, .1], [2.42, -.79, .1]],
    ].map(p => bend(p, .16));
    const routes = [[0, 3, 7], [1, 4, 8], [2, 6, 9]];

    // 화면 그림은 평면 SVG에서 해당 부분만 잘라 쓴다
    const screenTex = (id, [x, y, w, h], done) => {
      const [accent, tint] = THEME[id];
      const art = svg.querySelector(`.device.d${id + 1}`).innerHTML.replaceAll('#2d8ff1', accent).replaceAll('#7dbcf7', tint).replaceAll('#bcdcfb', tint);
      const tex = gl.createTexture(), img = new Image();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([220, 235, 251, 255]));
      const W = 768, H = Math.round(W * h / w);
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        c.getContext('2d').drawImage(img, 0, 0, W, H);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        done();
      };
      img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${x} ${y} ${w} ${h}">${art}</svg>`);
      return tex;
    };
    const redraw = () => { if (still) draw(5); };
    const web = screenTex(0, [29, 431, 162, 108], () => redraw());
    const win = screenTex(1, [241, 413, 208, 132], () => redraw());
    const app = screenTex(2, [511, 412, 90, 179], () => redraw());

    // 물건 배치: { 도형, 자리, 색 } 또는 화면이면 { tex, id }
    const solid = [];
    const put = (m, at, color, extra) => solid.push({ m, at, color, ...extra });
    const laptop = mul(move(-2.15, FLOOR, .32), rotY(.2)), lid = all(laptop, move(0, .1, 0), rotX(-.2));
    put(slab(2.16, 1.34, .1, .1, .045), all(laptop, move(0, .055, .68), rotX(-PI / 2)), PALE);
    const key = slab(.135, .1, .03, .025, .012);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 11; c++) put(key, all(laptop, move((c - 5) * .168, .112, .2 + r * .135), rotX(-PI / 2)), CORAL);
    put(slab(.62, .34, .015, .04, .006), all(laptop, move(0, .108, 1.03), rotX(-PI / 2)), rgb(THEME[0][1]));
    put(slab(2.12, 1.45, .09, .1, .04), mul(lid, move(0, .73, 0)), CORAL);
    put(sheet(1.98, 1.32, .04), mul(lid, move(0, .73, .047)), WHITE, { tex: web, id: 0 });
    const monitor = move(.22, 0, .05);
    put(slab(2.42, 1.62, .17, .11, .06), mul(monitor, move(0, -1.55, 0)), YELLOW);
    put(sheet(2.27, 1.44, .04), mul(monitor, move(0, -1.55, .087)), WHITE, { tex: win, id: 1 });
    put(slab(.42, .7, .1, .06, .04), mul(monitor, move(0, -2.36, -.12)), YELLOW);
    put(slab(1.15, .72, .08, .3, .035), all(monitor, move(0, FLOOR + .045, 0), rotX(-PI / 2)), PALE);
    const phone = all(move(2.42, FLOOR + .97, .1), rotY(-.24));
    put(slab(1.05, 1.94, .15, .2, .06), phone, MINT);
    put(sheet(.93, 1.82, .14), mul(phone, move(0, 0, .077)), WHITE, { tex: app, id: 2 });
    wires.forEach((w, i) => put(pipe(w, .085), move(0, 0, 0), [CORAL, YELLOW, MINT][i]));
    const stars = [[2.55, 2.55, .1, .34], [-2.35, 2.35, 0, .19], [2.98, 1.35, .3, .13]];
    const ground = sheet(9, 9, .1), groundAt = mul(move(0, FLOOR, 0), rotX(-PI / 2));

    // 그림자
    const SH = 1024, sun = unit([-.45, 1, .85]), sunVP = mul(ortho(4.6, 1, 20), look(sun.map(x => x * 10), [0, 0, 0]));
    const map = gl.createTexture(), fb = gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SH, SH);
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.viewport(0, 0, SH, SH);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth.p);
    gl.uniformMatrix4fv(depth.u.L, false, sunVP);
    // 물건은 움직이지 않으므로 그림자는 한 번만 만든다
    for (const { m, at } of solid) { gl.uniformMatrix4fv(depth.u.M, false, at); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.useProgram(main.p);
    gl.uniformMatrix4fv(main.u.L, false, sunVP);
    gl.uniform3fv(main.u.sun, sun);
    gl.uniform1i(main.u.tex, 0);
    gl.uniform1i(main.u.shade, 1);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const render = (m, at, color, mode = 0, glow = 0) => {
      gl.uniformMatrix4fv(main.u.M, false, at);
      gl.uniform3fv(main.u.color, color);
      gl.uniform1i(main.u.mode, mode);
      gl.uniform1f(main.u.glow, glow);
      gl.bindVertexArray(m.vao);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
    };
    const between = (a, b, r) => {
      const d = sub(b, a), y = unit(d), x = unit(cross(y, [0, 0, 1])), z = cross(x, y);
      return new Float32Array([...x.map(v => v * r), 0, ...d, 0, ...z.map(v => v * r), 0, ...a, 1]);
    };
    const along = (pts, s) => {
      for (let i = 1; i < pts.length; i++) { const l = hypot(...sub(pts[i], pts[i - 1])); if (s <= l) return mixv(pts[i - 1], pts[i], s / l); s -= l; }
      return null;
    };
    const length = pts => pts.reduce((s, p, i) => i ? s + hypot(...sub(p, pts[i - 1])) : 0, 0);

    const labels = ['웹페이지', '윈도우 앱', '모바일 앱'].map((text, i) => {
      const el = document.createElement('span');
      el.textContent = text;
      el.setAttribute('aria-hidden', 'true');
      el.at = [[-2.15, FLOOR, .75], [.22, FLOOR, .2], [2.42, FLOOR, .2]][i];
      return el;
    });

    const LOOP = 7, RUN = 1.7, aim = [0, 0], tilt = [0, 0];
    const draw = t => {
      const px = Math.round(canvas.clientWidth * min(devicePixelRatio || 1, 2));
      if (!px) return;
      if (canvas.width !== px) canvas.width = canvas.height = px;
      gl.viewport(0, 0, px, px);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const yaw = .15 + .1 * sin(t * .45) + tilt[0] * .13, pitch = .17 + .025 * sin(t * .6) + tilt[1] * .1, at = [.02, -.08, 0], D = 15;
      const eye = [at[0] + D * sin(yaw) * cos(pitch), at[1] + D * sin(pitch), D * cos(yaw) * cos(pitch)], vp = mul(persp(.243, 5, 30), look(eye, at));
      gl.uniformMatrix4fv(main.u.VP, false, vp);
      gl.uniform3fv(main.u.eye, eye);

      const now = nodes.map(n => nodeAt(n, t)), flash = nodes.map(() => 0), dots = [], lit = [];
      routes.forEach((route, i) => {
        const local = (t - i * .95 + LOOP * 4) % LOOP, pts = [...route.map(n => now[n]), ...wires[i].filter(p => p[1] < .3)], len = length(pts);
        lit[i] = local < RUN ? 1 - smooth(0, .4, local) : smooth(RUN, RUN + .35, local);
        const head = local / RUN * (len + .5);
        for (let k = 0; k < 9; k++) { const s = head - k * .06, p = s > 0 && along(pts, s); if (p) dots.push([p, .125 * (1 - k / 11)]); }
        let s = 0;
        route.forEach((n, k) => { if (k) s += hypot(...sub(now[n], now[route[k - 1]])); flash[n] = max(flash[n], head < len + .5 ? max(0, 1 - abs(head - s) / .5) : 0); });
      });

      gl.disable(gl.BLEND);
      for (const o of solid) {
        if (o.tex) { gl.bindTexture(gl.TEXTURE_2D, o.tex); render(o.m, o.at, o.color, 1, still ? 1 : lit[o.id]); }
        else render(o.m, o.at, o.color);
      }
      stars.forEach(([x, y, z, s], i) => render(spark, all(move(x, y + .06 * sin(t * 1.1 + i * 2), z), rotY(sin(t * .7 + i * 2) * .7), scale(s)), [YELLOW, WHITE, rgb('#ff9ab0')][i], 0, .15));
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      render(ground, groundAt, INK, 4);
      gl.cullFace(gl.FRONT);
      render(cloud, move(0, 0, 0), GLASS, 2);
      gl.cullFace(gl.BACK);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      // 구름 뒷벽을 그린 뒤 안쪽의 신경망을 그린다
      wires.forEach((w, i) => render(solid[solid.length - 3 + i].m, move(0, 0, 0), [CORAL, YELLOW, MINT][i]));
      for (const [a, b] of links) render(rod, between(now[a], now[b], .02), nodes[a].c);
      nodes.forEach((n, i) => render(ball, mul(move(...now[i]), scale(n.r * (1 + .35 * flash[i]))), n.c, 0, flash[i]));
      if (!still) for (const [p, r] of dots) render(ball, mul(move(...p), scale(r)), WHITE, 0, 1);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      render(cloud, move(0, 0, 0), GLASS, 3);
      gl.depthMask(true);

      for (const el of labels) {
        const [x, y, z] = el.at, w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
        el.style.left = `${50 + 50 * (vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w}%`;
      }
    };

    canvas.addEventListener('webglcontextlost', () => { scene.classList.remove('three'); gone = true; });
    let gone = false, seen = true, time = 3.5, last = 0;
    svg.after(canvas, ...labels);
    scene.classList.add('three');
    draw(time);
    if (gl.getError()) throw new Error('webgl');
    if (still) { draw(5); new ResizeObserver(redraw).observe(canvas); return; }

    new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(canvas);
    if (matchMedia('(hover: hover)').matches) {
      scene.closest('.hero').addEventListener('pointermove', e => { const b = canvas.getBoundingClientRect(); aim[0] = -max(-1, min(1, (e.clientX - b.left) / b.width * 2 - 1)); aim[1] = max(-1, min(1, (e.clientY - b.top) / b.height * 2 - 1)); });
    }
    const frame = ms => {
      if (gone) return;
      requestAnimationFrame(frame);
      const dt = min(.05, (ms - last) / 1000);
      last = ms;
      const resized = canvas.width !== Math.round(canvas.clientWidth * min(devicePixelRatio || 1, 2));
      if (!seen || (scene.classList.contains('paused') && !resized)) return;
      if (!scene.classList.contains('paused')) time += dt;
      tilt.forEach((v, i) => { tilt[i] += (aim[i] - v) * min(1, dt * 3); });
      draw(time);
    };
    requestAnimationFrame(frame);
  };

  if (gl) try { start(); } catch (e) { console.warn('3D 그림을 쓸 수 없어 평면 그림을 보여 줍니다.', e); scene.classList.remove('three'); }
}
