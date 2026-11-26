/* ───────── DEEP SCROLL · 재율 — scroll engine ───────── */
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;   // in-out cubic
const out3 = t => 1 - Math.pow(1 - t, 3);
const seg = (p, a, b) => clamp((p - a) / (b - a));
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LITE = matchMedia('(pointer: coarse)').matches || innerWidth < 760;   // phones & tablets: no animated blur, lighter canvases
const DPR = Math.min(LITE ? 1.5 : 2, devicePixelRatio || 1);
// 100svh in px: stays put while the mobile address bar slides in and out
const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100svh;visibility:hidden;pointer-events:none'; document.body.appendChild(probe);
const svh = () => probe.offsetHeight || innerHeight;
let W = innerWidth, H = svh();

/* ── keyframe track helper: [[p, value], ...] ── */
const track = (kf, p) => { if (p <= kf[0][0]) return kf[0][1]; for (let i = 1; i < kf.length; i++) if (p <= kf[i][0]) return lerp(kf[i - 1][1], kf[i][1], ease((p - kf[i - 1][0]) / (kf[i][0] - kf[i - 1][0]))); return kf[kf.length - 1][1]; };
const tc = sec => { const f = Math.floor(sec * 24) % 24, s = Math.floor(sec) % 60, m = Math.floor(sec / 60); return `00:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`; };

/* ═════════ sound: BGM file + synthesized cues ═════════ */
const snd = (() => {
  const bgm = new Audio('assets/bgm.mp3'); bgm.loop = true; bgm.preload = 'none'; bgm.volume = 0;
  const btn = $('#sound'), hint = $('#soundHint');
  let on = false, ctx = null, master = null, fadeId = 0;
  const fade = (to, ms) => { const id = ++fadeId, from = bgm.volume, t0 = performance.now();
    const st = () => { if (id !== fadeId) return; const k = clamp((performance.now() - t0) / ms); bgm.volume = clamp(lerp(from, to, k * k * (3 - 2 * k))); if (k < 1) setTimeout(st, 30); else if (!to) bgm.pause(); }; st(); };
  const paint = () => { btn.classList.toggle('on', on); btn.classList.toggle('off', !on); btn.querySelector('span').textContent = on ? '소리 끄기' : '소리 켜기'; btn.setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기'); };
  btn.addEventListener('click', () => {
    on = !on; hint.classList.add('hide');
    if (on) {
      if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = .5; master.connect(ctx.destination); }
      ctx.resume(); bgm.play().then(() => fade(.32, 2200)).catch(() => {});
    } else fade(0, 600);
    paint();
  });
  setTimeout(() => hint.classList.add('hide'), 9000);
  const env = (g, t, a, pk, d) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(pk, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
  const tone = (type, f0, f1, t, a, pk, d) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + a + d * .6); env(g, t, a, pk, d); o.connect(g).connect(master); o.start(t); o.stop(t + a + d + .05); };
  const S = {
    tick() { const t = ctx.currentTime; tone('sine', 1760, 0, t, .002, .07, .16); },
    boom() { const t = ctx.currentTime; tone('sine', 110, 55, t, .04, .32, 1.1); tone('triangle', 220, 0, t, .3, .03, 1.2); },
    stamp() { const t = ctx.currentTime; tone('sine', 150, 42, t, .002, .6, .3); },
    pop() { const t = ctx.currentTime, k = .9 + Math.random() * .3; tone('sine', 820 * k, 260 * k, t, .004, .26, .11); },
    sparkle() { const t = ctx.currentTime; for (let i = 0; i < 6; i++) tone('sine', 2200 + Math.random() * 2400, 0, t + i * .05, .002, .045, .4); },
    chime() { const t = ctx.currentTime; [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone('sine', f, 0, t + i * .09, .003, .12, 1.1)); },
  };
  let last = {};
  return { fx(n) { if (!on || !ctx || ctx.state !== 'running') return; const now = performance.now(); if (now - (last[n] || 0) < 90) return; last[n] = now; S[n](); } };
})();

/* ═════════ caption box with step dots ═════════ */
class Foot {
  constructor(el) { this.p = $('p', el); this.steps = JSON.parse(el.dataset.steps); this.cur = -1;
    const d = $('.dots', el); this.dots = this.steps.map(() => { const i = document.createElement('i'); d.appendChild(i); return i; }); this.set(0, true); }
  set(i, silent) {
    if (i === this.cur) return; this.cur = i;
    this.dots.forEach((d, k) => d.classList.toggle('on', k === i));
    if (silent) { this.p.textContent = this.steps[i]; return; }
    this.p.classList.add('swap'); clearTimeout(this.t);
    this.t = setTimeout(() => { this.p.textContent = this.steps[i]; this.p.classList.remove('swap'); }, 230);
    snd.fx('tick');
  }
}

/* ═════════ scroll scenes ═════════ */
const scenes = [];
function scene(el, update, opt = {}) { if (!el) return; scenes.push(Object.assign({ el, update, p: 0, sp: -1, top: 0, h: 0 }, opt)); }
function measure() {
  W = innerWidth; H = svh();
  scenes.forEach(s => { const r = s.el.getBoundingClientRect(); s.top = r.top + scrollY; s.h = s.el.offsetHeight; s.resize && s.resize(); });
}

/* fit an image like object-fit:cover, then zoom z around a focal point (fx,fy in 0..1) */
function coverZoom(img, nw, nh, fx, fy, z, cy = .5, hEff = H) {
  const s0 = Math.max(W / nw, hEff / nh), s = s0 * z;
  let tx = W / 2 - fx * nw * s, ty = hEff * cy - fy * nh * s;
  tx = clamp(tx, W - nw * s, 0); ty = clamp(ty, hEff - nh * s, 0);
  img.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${s})`;
}

/* centre a focal point (fx,fy in 0..1) inside an object-fit:cover image */
function focus(img, fx, fy) {
  const nw = img.naturalWidth, nh = img.naturalHeight, cw = img.clientWidth, ch = img.clientHeight;
  if (!nw || !cw) { img.addEventListener('load', () => focus(img, fx, fy), { once: true }); return; }
  const s = Math.max(cw / nw, ch / nh), iw = nw * s, ih = nh * s;
  const px = iw > cw + 1 ? clamp((fx * iw - cw / 2) / (iw - cw)) * 100 : 50, py = ih > ch + 1 ? clamp((fy * ih - ch / 2) / (ih - ch)) * 100 : 50;
  img.style.objectPosition = `${px.toFixed(1)}% ${py.toFixed(1)}%`;
}

/* ── cover ── */
(() => {
  const el = $('#cover'), img = $('.bgph img', el), inn = $('.in', el), cue = $('.cue', el);
  scene(el, p => {
    img.style.transform = `translate3d(0,${p * 7}%,0) scale(${1.05 + p * .1})`;
    inn.style.opacity = 1 - p * 1.5; inn.style.translate = `0 ${-p * 60}px`; cue.style.opacity = 1 - p * 3;
  }, { range: 'cover' });
  // floating dust motes caught in the light
  const cv = $('#motes'), g = cv.getContext('2d'); let parts = [], raf = 0, vis = true;
  const size = () => { cv.width = el.offsetWidth * DPR; cv.height = el.offsetHeight * DPR; parts = Array.from({ length: Math.round(W * H / 16000) }, () => ({ x: Math.random(), y: Math.random(), r: .6 + Math.random() * 2.2, v: .00005 + Math.random() * .00018, ph: Math.random() * 6.28 })); };
  const draw = t => {
    g.clearRect(0, 0, cv.width, cv.height);
    parts.forEach(q => { q.y -= q.v; if (q.y < -.02) q.y = 1.02; const x = (q.x + Math.sin(t / 3000 + q.ph) * .01) * cv.width, y = q.y * cv.height;
      const a = (.25 + .35 * Math.sin(t / 900 + q.ph * 3)) * (x / cv.width > .4 ? 1 : .35);
      g.fillStyle = `rgba(255,226,180,${clamp(a)})`; g.beginPath(); g.arc(x, y, q.r * DPR, 0, 6.283); g.fill(); });
    if (vis && !RM) raf = requestAnimationFrame(draw);
  };
  size(); addEventListener('resize', size);
  new IntersectionObserver(([e]) => { vis = e.isIntersecting; cancelAnimationFrame(raf); if (vis) raf = requestAnimationFrame(draw); }).observe(el);
})();

/* ── count: one mosaic cell per photo ── */
(() => {
  const el = $('#count'); if (!el) return;
  const TOTAL = 2684, cv = $('#mosaic'), g = cv.getContext('2d'), num = $('#cnum');
  const pics = ['grin','finger','laugh','bunny_wave','camp','dino','hello','gat','flower','beret','cover','hanbok_jar','bunny','blanket','bear','peek','crown','porch','dad_kiss','family','toss','doljabi','bunny_wide','family_smile'];
  const imgs = pics.map(n => { const i = new Image(); i.src = `assets/th/${n}.jpg`; return i; });
  let cell = 20, cols = 0, order = [], drawn = 0;
  const seedRand = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const size = () => {
    cv.width = W * DPR; cv.height = H * DPR; cell = Math.sqrt(W * H / TOTAL); cols = Math.ceil(W / cell);
    const r = seedRand(20261126); order = Array.from({ length: TOTAL }, (_, i) => i); for (let i = TOTAL - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    drawn = 0; g.clearRect(0, 0, cv.width, cv.height);
  };
  const paint = n => {
    while (drawn > n) { drawn--; const k = order[drawn]; g.clearRect((k % cols) * cell * DPR - 1, Math.floor(k / cols) * cell * DPR - 1, cell * DPR + 2, cell * DPR + 2); }
    for (; drawn < n; drawn++) {
      const k = order[drawn], cx = (k % cols) * cell, cy = Math.floor(k / cols) * cell, im = imgs[k % imgs.length];
      if (!im.complete || !im.naturalWidth) { g.fillStyle = '#3a2e25'; g.fillRect(cx * DPR, cy * DPR, (cell - 1) * DPR, (cell - 1) * DPR); continue; }
      const s = Math.min(im.naturalWidth, im.naturalHeight);
      g.drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, cx * DPR, cy * DPR, (cell - 1) * DPR, (cell - 1) * DPR);
    }
  };
  const bars = $$('.bar', el).map(b => ({ b, i: $('i', b), v: $('.v', b), n: +b.dataset.v }));
  scene(el, p => {
    const n = Math.round(out3(seg(p, .02, .5)) * TOTAL);
    paint(n); num.textContent = n.toLocaleString('ko-KR');
    bars.forEach((o, i) => { const e = out3(seg(p, .32 + i * .06, .56 + i * .06)); o.i.style.transform = `scaleX(${Math.max(o.n / 2108, .006) * e})`; o.v.textContent = Math.round(o.n * e).toLocaleString('ko-KR'); });
  }, { resize: size });
})();

/* ── question ── */
(() => { const el = $('#question'); const ps = $$('.qIn p', el), img = $('.bgph img', el);
  scene(el, p => { ps.forEach((q, i) => q.classList.toggle('on', p > [.1, .3, .48][i])); img.style.transform = `scale(${1.06 + p * .08})`; }); })();

/* ── act cards ── */
$$('.card').forEach(el => {
  const inn = $('.cardIn', el), rule = $('.rule', el); let was = false;
  scene(el, p => {
    const a = out3(seg(p, .05, .4)), b = seg(p, .72, .98);
    inn.style.opacity = a * (1 - b); inn.style.transform = `translateY(${(1 - a) * 30 - b * 30}px) scale(${1 + b * .04})`; if (!LITE) inn.style.filter = `blur(${b * 8}px)`;
    rule.style.transform = `scaleX(${a})`;
    const now = p > .15 && p < .9; if (now && !was) snd.fx('boom'); was = now;
  });
});

/* ── scene text ── */
$$('.sceneText').forEach(el => { const h = $('h2', el);
  scene(el, p => { const a = out3(seg(p, .08, .4)), b = seg(p, .72, .95); h.style.opacity = a * (1 - b); if (!LITE) h.style.filter = `blur(${(1 - a) * 10 + b * 10}px)`; h.style.transform = `scale(${.96 + a * .04})`; }); });

/* ── 1막: face measurement ── */
(() => {
  const el = $('#face'), img = $('.faceImg', el), foot = new Foot($('.foot', el)), tgt = $('#target'), lab = $('.lab', tgt), val = $('.val', tgt), ver = $('#verdict'), tcEl = $('#faceTc');
  const K = [
    { fx: .5, fy: .5, z: 1 },
    { fx: .513, fy: .43, z: 1.9, l: '측정 부위 01 · 이마', v: 96.8 },
    { fx: .51, fy: .565, z: 2.15, l: '측정 부위 02 · 눈', v: 98.1 },
    { fx: .44, fy: .672, z: 2.35, l: '측정 부위 03 · 볼', v: 99.7 },
    { fx: .525, fy: .68, z: 2.25, l: '측정 부위 04 · 코·입', v: 97.9 },
    { fx: .5, fy: .53, z: 1.12 },
  ];
  let stamped = false;
  scene(el, p => {
    const n = K.length, i = Math.min(n - 1, Math.floor(p * n)), t = p * n - i, e = i ? ease(clamp(t / .4)) : 1;
    const A = K[Math.max(0, i - 1)], B = K[i], zk = W < H ? .42 : 1, z = (1 + (lerp(A.z, B.z, e) - 1) * zk) * (1 + .03 * t);
    const portrait = W < H;
    coverZoom(img, 3000, 2000, lerp(A.fx, B.fx, e), lerp(A.fy, B.fy, e), z, portrait ? .5 : .46, portrait ? H * .72 : H);
    foot.set(i);
    const show = !!B.l && e > .7; tgt.classList.toggle('on', show);
    if (B.l) { lab.textContent = B.l; val.textContent = `일치율 ${(B.v * out3(seg(t, .3, .7))).toFixed(1)}%`; }
    const vs = i === n - 1 ? out3(seg(t, .25, .55)) : 0;
    ver.style.opacity = vs; ver.style.transform = `translate(-50%,-50%) rotate(-6deg) scale(${lerp(1.7, 1, vs)})`;
    if (vs > .9 && !stamped) { stamped = true; snd.fx('stamp'); } if (vs < .1) stamped = false;
    tcEl.textContent = tc(p * 41);
  });
})();

/* ── 2막: growth REC ── */
(() => {
  const el = $('#grow'), phs = $$('.ph', el), imgs = phs.map(p => $('img', p)), foot = new Foot($('.foot', el)), dEl = $('#growD'), wEl = $('#growW'), tcEl = $('#growTc');
  const refocus = () => phs.forEach(p => { const [fx, fy] = p.dataset.f.split(',').map(Number); focus($('img', p), fx, fy); });
  refocus(); addEventListener('resize', refocus);
  const D = [50, 100, 365], WL = ['생후 50일', '백일', '첫돌', 'THE PARTY'];
  scene(el, p => {
    const n = 4, i = Math.min(n - 1, Math.floor(p * n)), t = p * n - i, e = i ? ease(clamp(t / .3)) : 1;
    phs.forEach((ph, k) => { ph.style.opacity = k === i ? e : k === i - 1 ? 1 : 0; imgs[k].style.transform = `scale(${1.12 - .1 * clamp(p * n - k + .3, 0, 1.3) / 1.3})`; });
    if (i < 3) dEl.textContent = 'D+' + Math.round(i ? lerp(D[i - 1], D[i], e) : D[0]);
    else dEl.textContent = e > .5 ? '돌잔치' : 'D+365';
    wEl.textContent = WL[i]; foot.set(i); tcEl.textContent = tc(p * 58);
  });
})();

/* ── ruler: cuteness in centimetres ── */
(() => {
  const el = $('#ruler'), box = $('#rbox'), bar = $('#jyBar'), head = $('#jyHead'), rx = $('#ratioX'), foot = new Foot($('.foot', el)), marks = $$('.mk', box);
  let hb = 1;
  const resize = () => { hb = box.offsetHeight; marks.forEach(m => m.style.bottom = (+m.dataset.cm / 180 * hb) + 'px'); };
  scene(el, p => {
    const cm = track([[0, 1], [.16, 1], [.4, 64], [.62, 150], [.84, 240], [1, 330]], p);
    const px = Math.max(3, cm / 180 * hb);
    bar.style.height = px + 'px'; head.style.bottom = (px - 6) + 'px';
    rx.textContent = cm > 182 ? '측정 불가' : '×' + Math.round(cm);
    foot.set(cm < 30 ? 0 : cm < 100 ? 1 : cm < 176 ? 2 : 3);
  }, { resize });
})();

/* ── 3막: cheek zoom + cuteness particles ── */
(() => {
  const el = $('#zoom'), img = $('.zoomImg', el), foot = new Foot($('.foot', el)), xEl = $('#zoomX'), cv = $('#dust'), g = cv.getContext('2d');
  let P = 0, parts = [], raf = 0, vis = false, sparked = false;
  const resize = () => { cv.width = W * DPR; cv.height = H * DPR; parts = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 2 + Math.random() * 7, ph: Math.random() * 6.28, c: Math.random() < .5 ? '255,214,160' : Math.random() < .5 ? '255,160,140' : '255,255,255' })); };
  const draw = t => {
    g.clearRect(0, 0, cv.width, cv.height);
    const a = seg(P, .66, .9);
    if (a > 0) parts.forEach((q, k) => { if (k / parts.length > a) return;
      const x = (q.x + Math.sin(t / 2400 + q.ph) * .02) * cv.width, y = (q.y + Math.cos(t / 2900 + q.ph) * .02) * cv.height, r = q.r * DPR * (1 + .3 * Math.sin(t / 500 + q.ph));
      const gr = g.createRadialGradient(x, y, 0, x, y, r * 3); gr.addColorStop(0, `rgba(${q.c},${.75 * a})`); gr.addColorStop(1, `rgba(${q.c},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 3, 0, 6.283); g.fill(); });
    if (vis) raf = requestAnimationFrame(draw);
  };
  new IntersectionObserver(([e]) => { vis = e.isIntersecting; cancelAnimationFrame(raf); if (vis) raf = requestAnimationFrame(draw); }).observe(el);
  scene(el, p => {
    P = p; const e = ease(seg(p, .04, .86)), z = Math.pow(3.8, e);
    coverZoom(img, 2400, 1600, .329, .576, z, .5);
    const m = Math.pow(1000, e); xEl.textContent = '×' + (m < 10 ? m.toFixed(1).replace('.0', '') : Math.round(m).toLocaleString('ko-KR'));
    foot.set(p < .25 ? 0 : p < .5 ? 1 : p < .7 ? 2 : 3);
    if (p > .7 && !sparked) { sparked = true; snd.fx('sparkle'); } if (p < .6) sparked = false;
  }, { resize });
})();

/* ── faces: vertical scroll → horizontal track ── */
(() => {
  const el = $('#faces'), tr = $('#track'), cards = $$('.fcard', tr), bar = $('#fprog');
  let dist = 0; const resize = () => { dist = Math.max(0, tr.scrollWidth - W); };
  scene(el, p => {
    const e = seg(p, .06, .94); tr.style.transform = `translate3d(${-dist * e}px,0,0)`; bar.style.transform = `scaleX(${e})`;
    const c = W / 2; let best = 0, bd = 1e9; cards.forEach((k, i) => { const r = k.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - c); if (d < bd) { bd = d; best = i; } });
    cards.forEach((k, i) => k.classList.toggle('on', i === best));
  }, { resize });
})();

/* ── quote: characters light up ── */
(() => {
  const el = $('#quote'), q = $('#quoteBig'), spans = [];
  [...q.childNodes].forEach(n => { if (n.nodeType === 3) { const f = document.createDocumentFragment(); [...n.textContent].forEach(c => { const s = document.createElement('span'); s.textContent = c; spans.push(s); f.appendChild(s); }); n.replaceWith(f); } });
  scene(el, p => { const k = Math.round(seg(p, .1, .6) * spans.length); spans.forEach((s, i) => s.classList.toggle('on', i < k)); });
})();

/* ── 4막: smile radius ── */
(() => {
  const el = $('#spread'), phs = $$('.ph', el), foot = new Foot($('.foot', el)), rv = $('#radV'), cv = $('#rings'), g = cv.getContext('2d');
  let P = 0, raf = 0, vis = false;
  const resize = () => { cv.width = W * DPR; cv.height = H * DPR; phs.forEach(ph => { const [fx, fy] = ph.dataset.c.split(',').map(Number); focus($('img', ph), fx, fy); }); };
  const center = ph => { const [fx, fy] = ph.dataset.c.split(',').map(Number), im = $('img', ph), nw = im.naturalWidth || 1920, nh = im.naturalHeight || 1280;
    const s = Math.max(W / nw, H / nh), [ox, oy] = getComputedStyle(im).objectPosition.split(' ').map(v => parseFloat(v) / 100);
    return [(W - nw * s) * ox + fx * nw * s, (H - nh * s) * oy + fy * nh * s]; };
  const draw = t => {
    g.clearRect(0, 0, cv.width, cv.height);
    const ph = phs[P < .5 ? 0 : 1], [cx, cy] = center(ph), maxR = lerp(.12, 1.5, ease(clamp(P / .92))) * Math.hypot(W, H);
    for (let k = 0; k < 6; k++) { const f = ((t / 2600) + k / 6) % 1, r = f * maxR; const a = (1 - f) * .55;
      g.strokeStyle = `rgba(255,${190 + k * 8},${140 + k * 10},${a})`; g.lineWidth = (2.4 - f * 1.6) * DPR; g.beginPath(); g.arc(cx * DPR, cy * DPR, r * DPR, 0, 6.283); g.stroke(); }
    if (vis) raf = requestAnimationFrame(draw);
  };
  new IntersectionObserver(([e]) => { vis = e.isIntersecting; cancelAnimationFrame(raf); if (vis) raf = requestAnimationFrame(draw); }).observe(el);
  scene(el, p => {
    P = p; phs[0].style.opacity = 1; phs[1].style.opacity = ease(seg(p, .44, .58));
    $$('img', el).forEach((im, i) => im.style.transform = `scale(${1.1 - .08 * seg(p, i * .5, i * .5 + .6)})`);
    const i = p < .34 ? 0 : p < .67 ? 1 : 2; foot.set(i); rv.textContent = ['1m', '3m', '∞'][i];
  }, { resize });
})();

/* ── wardrobe picker ── */
(() => {
  const L = [
    ['dino', '아기 공룡', '50일', '초록 공룡 옷. 꼬리까지 완벽.', '30% 50%'],
    ['hello', '토끼', '50일', '토끼 모자에 손인사까지.', '46% 50%'],
    ['gat', '꼬마 선비', '50일', '갓을 쓰니 표정도 의젓하다.', '52% 40%'],
    ['flower', '꽃 화관', '50일', '화관이 얼굴보다 크다. 그래도 어울린다.', '50% 50%'],
    ['beret', '베레모 신사', '백일', '베레모에 조끼. 출근하는 신사.', '40% 40%'],
    ['crown_smile', '왕관 왕자', '첫돌', '왕관을 쓰고 활짝.', '40% 40%'],
    ['camp', '캠핑 대장', '첫돌', '모자 하나로 캠핑장 접수.', '45% 35%'],
    ['hanbok_jar', '복건 도령', '돌잔치', '복건에 색동 한복. 오늘의 주인공.', '42% 35%'],
  ];
  const chips = $('#chips'), frame = $('#frame'), cap = $('#frameCap'), empty = $('#frameEmpty'), cnt = $('#pickCnt'), all = $('#allFound');
  const found = new Set(), imgs = {}; let cur = null;
  L.forEach(([k, name, when, line, pos]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip';
    b.innerHTML = `<img src="assets/th/${k === 'crown_smile' ? 'cover' : k}.jpg" alt="" loading="lazy"><span><b>${name}</b><small>${when}</small></span>`;
    b.addEventListener('click', () => {
      if (!imgs[k]) { const im = new Image(); im.src = `assets/${k}.jpg`; im.alt = `${name} 차림의 재율`; im.style.objectPosition = pos; frame.insertBefore(im, cap); imgs[k] = im; }
      Object.values(imgs).forEach(im => im.classList.remove('on'));
      requestAnimationFrame(() => imgs[k].classList.add('on'));
      empty.style.opacity = 0; cap.textContent = `${name} — ${line}`; cap.classList.add('on');
      $$('.chip', chips).forEach(c => c.classList.remove('cur')); b.classList.add('cur', 'found');
      found.add(k); cnt.textContent = `${found.size} / ${L.length}`; snd.fx('pop');
      if (found.size === L.length && !all.classList.contains('on')) { all.classList.add('on'); setTimeout(() => snd.fx('chime'), 250); }
      cur = k;
    });
    chips.appendChild(b);
  });
})();

/* ── ending: 2.5D depth parallax scrubbed by scroll ── */
(() => {
  const el = $('#end'), cv = $('#endDepth'), lines = $$('#endIn > *'), D = window.DEPTH_DATA || {};
  let P = 0, ready = null, vis = false, raf = 0, chimed = false;
  const gl = cv.getContext('webgl', { premultipliedAlpha: false, antialias: false });
  const resize = () => { const d = LITE ? 1 : DPR; cv.width = Math.round(W * d); cv.height = Math.round(H * d); };
  if (gl && D['porch.jpg']) {
    const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; });
    Promise.all([load(D['porch.jpg']), load(D['porch_depth.png'])]).then(([im, dp]) => {
      const vs = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;v.y=1.-v.y;gl_Position=vec4(p,0.,1.);}';
      const fs = `precision highp float;varying vec2 v;uniform sampler2D im,dp;uniform vec2 off;uniform float zoom,ca,ia,fx;
        void main(){vec2 uv=v-.5; if(ia>ca) uv.x*=ca/ia; else uv.y*=ia/ca; uv=uv/zoom+vec2(fx,.5);
          vec2 q=uv; for(int i=0;i<8;i++){float d=texture2D(dp,q).r; q=uv+off*(d-.62);} gl_FragColor=vec4(texture2D(im,q).rgb,1.);}`;
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      [im, dp].forEach((src, u) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t);
        [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(w => gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); });
      gl.uniform1i(gl.getUniformLocation(pr, 'im'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'dp'), 1);
      const U = n => gl.getUniformLocation(pr, n), uO = U('off'), uZ = U('zoom'), uC = U('ca'), uI = U('ia'), uF = U('fx');
      gl.uniform1f(uI, im.width / im.height);
      ready = t => {
        const sway = RM ? 0 : Math.sin(t / 2300) * .006, ar = W / H;
        gl.viewport(0, 0, cv.width, cv.height); gl.uniform1f(uC, ar);
        gl.uniform2f(uO, lerp(-.022, .022, P) + sway, Math.cos(t / 3100) * .004);
        gl.uniform1f(uZ, 1.06 + .1 * P); gl.uniform1f(uF, ar < 1 ? .6 : .5);   // portrait screens: keep the baby in frame
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
    });
  }
  const loop = t => { ready && ready(t); if (vis) raf = requestAnimationFrame(loop); };
  new IntersectionObserver(([e]) => { vis = e.isIntersecting; cancelAnimationFrame(raf); if (vis) raf = requestAnimationFrame(loop); }).observe(el);
  scene(el, p => { P = p; lines.forEach((l, i) => l.classList.toggle('on', p > [.06, .2, .36, .52][i])); if (p > .38 && !chimed) { chimed = true; snd.fx('chime'); } if (p < .3) chimed = false; }, { resize });
})();

/* ── footer ── */
$('#toTop').addEventListener('click', () => scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }));

/* ═════════ bottom scroll hint: shows after a short pause, hides while scrolling ═════════ */
const hint = $('#scrollHint'); let lastY = -1, still = 0;
function hintTick(y, now) {
  if (y !== lastY) { lastY = y; still = now; }
  const end = document.documentElement.scrollHeight - innerHeight, pick = $('#pick').getBoundingClientRect();
  const blocked = y > end - innerHeight * 1.2 || (pick.top < innerHeight * .6 && pick.bottom > innerHeight * .4) || y < innerHeight * .3;
  hint.classList.toggle('on', !blocked && now - still > 1600);
}

/* ═════════ main loop ═════════ */
const trail = $('#trail');
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(64, now - lastT) / 16.67; lastT = now;
  const y = scrollY, k = 1 - Math.pow(1 - .12, dt);
  hintTick(y, now);
  trail.style.transform = `scaleX(${clamp(y / (document.documentElement.scrollHeight - H))})`;
  for (const s of scenes) {
    const raw = s.range === 'cover' ? clamp(y / H) : clamp((y - s.top) / Math.max(1, s.h - H));
    const near = !(y + H < s.top - H * .5 || y > s.top + s.h + H * .5);
    if (!near || s.sp < 0) s.sp = raw;          // off-screen: jump straight to where the scroll is (pacing stays on even with reduce-motion: the user drives it)
    else {
      // follow the scroll smoothly, but never faster than ~2.2 screens of story per second,
      // so a hard flick (up or down) still plays the scene instead of snapping through it
      const cap = 2.2 * H / Math.max(H, s.h - H) * dt / 60;
      s.sp += clamp((raw - s.sp) * k, -cap, cap);
      if (Math.abs(raw - s.sp) < .0005) s.sp = raw;
    }
    if (s.sp !== s.last) { s.last = s.sp; s.update(s.sp); }
  }
  requestAnimationFrame(frame);
}
let rt, lastW = innerWidth, lastH = svh();
addEventListener('resize', () => { if (innerWidth === lastW && svh() === lastH) return; lastW = innerWidth; lastH = svh(); clearTimeout(rt); rt = setTimeout(measure, 120); });
addEventListener('load', measure);
document.fonts && document.fonts.ready.then(measure);
let ro; new ResizeObserver(() => { clearTimeout(ro); ro = setTimeout(measure, 150); }).observe(document.body);
measure(); requestAnimationFrame(frame);
window.storyDebug = { snap() { scenes.forEach(s => s.sp = -1); const y = scrollY; for (const s of scenes) { const raw = s.range === 'cover' ? clamp(y / H) : clamp((y - s.top) / Math.max(1, s.h - H)); s.sp = s.last = raw; s.update(raw); } return scenes.map(s => (s.el.id || s.el.className) + ':' + s.sp.toFixed(2)).join(' '); }, top: id => scenes.find(s => s.el.id === id) };
})();
