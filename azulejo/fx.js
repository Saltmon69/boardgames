/* Azulejo : effets visuels (pions qui sautent de case en case, éclats d'émail, bannières,
   pluie de pétales et de carreaux, coupe du vainqueur).
   Tout se passe dans un calque au-dessus de la page, sans clic possible.
   Avec « réduire les animations » activé sur l'appareil, seuls des effets très courts restent. */
(function (root) {
  'use strict';
  const doc = root.document;
  const reduced = () => root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let layer = null;
  function L() {
    if (layer && layer.isConnected) return layer;
    layer = doc.createElement('div');
    layer.setAttribute('aria-hidden', 'true');
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;overflow:hidden';
    doc.body.appendChild(layer);
    return layer;
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  const center = r => [r.left + r.width / 2, r.top + r.height / 2];
  function el(html, css) {
    const d = doc.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;will-change:transform,opacity;' + (css || '');
    d.innerHTML = html || '';
    L().appendChild(d);
    return d;
  }
  function done(a, d) { a.onfinish = a.oncancel = () => d.remove(); return a; }
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // Coupe dorée de la fontaine (vainqueur, pluie de victoire).
  const CROWN = (s, c) => `<svg viewBox="0 0 40 40" width="${s}" height="${s}"><path d="M10 4h20v8c0 7-4 12-10 12S10 19 10 12z" fill="${c || '#f0c040'}" stroke="#6a4310" stroke-width="1.6"/><path d="M10 7H4c0 6 3 9 7 9M30 7h6c0 6-3 9-7 9" fill="none" stroke="${c || '#f0c040'}" stroke-width="2.4"/><path d="M17 24h6v6h-6zM12 31h16v5H12z" fill="${c || '#f0c040'}" stroke="#6a4310" stroke-width="1.4"/><path d="M14 8c0 6 2 10 5 12" fill="none" stroke="#fff6" stroke-width="2" stroke-linecap="round"/></svg>`;

  // Une carte (copie du HTML donné) vole d'un rectangle à un autre en tournant légèrement.
  function fly(html, from, to, o) {
    o = o || {};
    if (!from || !to) return Promise.resolve();
    const w = o.w || to.width || 70, h = o.h || to.height || 98;
    const d = el(html, `width:${w}px;height:${h}px;filter:drop-shadow(0 10px 18px #000a)`);
    const [x0, y0] = center(from), [x1, y1] = center(to);
    const rot = o.rot === undefined ? rnd(-14, 14) : o.rot;
    const s0 = o.s0 || Math.max(0.4, Math.min(1.2, from.width / w));
    const s1 = o.s1 || Math.max(0.3, Math.min(1.2, to.width / w));
    const lift = o.lift === undefined ? rnd(40, 90) : o.lift;
    const T = (x, y, r, s) => `translate(${x - w / 2}px,${y - h / 2}px) rotate(${r}deg) scale(${s})`;
    return new Promise(res => {
      const a = d.animate([
        { transform: T(x0, y0, 0, s0), opacity: o.fade ? 0 : 1 },
        { transform: T((x0 + x1) / 2, Math.min(y0, y1) - lift, rot, Math.max(s0, s1) * 1.12), opacity: 1, offset: 0.5 },
        { transform: T(x1, y1, 0, s1), opacity: 1 }
      ], { duration: reduced() ? 160 : (o.dur || 650), delay: o.delay || 0, easing: 'cubic-bezier(.35,.1,.3,1)', fill: 'both' });
      a.onfinish = a.oncancel = () => { d.remove(); res(); };
    });
  }

  function spark(x, y, color, o) {
    o = o || {};
    const s = o.size || rnd(3, 7);
    const t = el('', `width:${s}px;height:${s}px;border-radius:50%;background:${color};box-shadow:0 0 ${s * 2}px ${color},0 0 2px #fff`);
    const dx = o.dx === undefined ? rnd(-18, 18) : o.dx, dy = o.dy === undefined ? rnd(-30, 6) : o.dy;
    return done(t.animate([
      { transform: `translate(${x - s / 2}px,${y - s / 2}px) scale(1)`, opacity: 1 },
      { transform: `translate(${x - s / 2 + dx}px,${y - s / 2 + dy}px) scale(.1)`, opacity: 0 }
    ], { duration: o.dur || rnd(450, 900), delay: o.delay || 0, easing: 'ease-out', fill: 'both' }), t);
  }
  function sparkles(r, colors, n, o) {
    o = o || {};
    if (!r) return;
    colors = [].concat(colors);
    const [cx, cy] = center(r);
    const k = reduced() ? Math.min(4, n) : n;
    for (let i = 0; i < k; i++) {
      const a = rnd(0, Math.PI * 2), dist = rnd(20, o.radius || 70);
      spark(cx + rnd(-r.width / 3, r.width / 3), cy + rnd(-r.height / 3, r.height / 3), colors[i % colors.length],
        { dx: Math.cos(a) * dist, dy: Math.sin(a) * dist - 20, delay: (o.delay || 0) + rnd(0, 150), size: rnd(3, 8) });
    }
  }

  // Poussière de faïence.
  function dust(r, n, color) {
    if (!r) return;
    const k = reduced() ? 2 : (n || 10), c = color || '#cbb894';
    for (let i = 0; i < k; i++) {
      const s = rnd(24, 60);
      const x = r.left + rnd(0, r.width) - s / 2, y = r.top + rnd(0, r.height) - s / 2;
      const p = el('', `width:${s}px;height:${s}px;border-radius:50%;background:radial-gradient(circle,${c}cc 0,${c}44 45%,transparent 70%);filter:blur(3px)`);
      done(p.animate([
        { transform: `translate(${x}px,${y}px) scale(.3)`, opacity: 0 },
        { transform: `translate(${x + rnd(-20, 20)}px,${y - 10}px) scale(1)`, opacity: 0.8, offset: 0.2 },
        { transform: `translate(${x + rnd(-70, 70)}px,${y - rnd(30, 90)}px) scale(${rnd(1.6, 2.6)})`, opacity: 0 }
      ], { duration: reduced() ? 300 : rnd(900, 1500), delay: rnd(0, 200), easing: 'ease-out', fill: 'both' }), p);
    }
  }

  // Grand texte au centre de l'écran.
  function banner(text, color, o) {
    o = o || {};
    const d = el('', `left:50%;top:${o.top || 38}%;transform:translate(-50%,-50%);font:700 clamp(26px,6vw,56px)/1 'Yeseva One',Georgia,serif;color:${color};white-space:nowrap;letter-spacing:.04em;text-shadow:0 0 18px ${color}88,0 3px 0 #10244d,0 6px 14px #10244dcc`);
    d.textContent = text;
    return done(d.animate([
      { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0, letterSpacing: '.3em' },
      { transform: 'translate(-50%,-50%) scale(1.06)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.75 },
      { transform: 'translate(-50%,-62%) scale(1.02)', opacity: 0 }
    ], { duration: reduced() ? 900 : (o.dur || 1700), delay: o.delay || 0, easing: 'ease-out', fill: 'both' }), d);
  }

  // Pluie de pétales et de coupes (victoire), ou de poussière (défaite).
  function petals(n, o) {
    o = o || {};
    const W = root.innerWidth, H = root.innerHeight;
    const k = reduced() ? 8 : n;
    const cols = o.colors || ['#f2b632', '#2a5fc4', '#cf3b35', '#6f9a3f', '#ffffff', '#e77fa0'];
    for (let i = 0; i < k; i++) {
      const s = rnd(10, 22), crown = !o.ash && Math.random() < 0.15;
      const c = cols[i % cols.length];
      const p = el(crown ? CROWN(s * 1.4) : `<div style="width:${s}px;height:${s * 0.7}px;border-radius:${o.ash ? '50%' : '80% 0 80% 0'};background:${c};opacity:.9"></div>`,
        crown ? 'filter:drop-shadow(0 0 6px #ffd36a)' : '');
      const x = rnd(0, W);
      done(p.animate([
        { transform: `translate(${x}px,-40px) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${x + rnd(-80, 80)}px,${H * 0.5}px) rotate(${rnd(-270, 270)}deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${x + rnd(-120, 120)}px,${H + 30}px) rotate(${rnd(-540, 540)}deg)`, opacity: 0.8 }
      ], { duration: rnd(2600, 4200), delay: rnd(0, 1600), easing: 'linear', fill: 'both' }), p);
    }
  }

  // Une coupe dorée se pose au-dessus d'un élément.
  function crown(r) {
    if (!r) return;
    const s = 46, [x] = center(r), y = r.top;
    const d = el(CROWN(s), `filter:drop-shadow(0 0 10px #ffd36a)`);
    done(d.animate([
      { transform: `translate(${x - s / 2}px,${y - 140}px) rotate(-20deg)`, opacity: 0 },
      { transform: `translate(${x - s / 2}px,${y - 46}px) rotate(6deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x - s / 2}px,${y - 40}px) rotate(0deg)`, opacity: 1, offset: 0.85 },
      { transform: `translate(${x - s / 2}px,${y - 60}px) rotate(0deg)`, opacity: 0 }
    ], { duration: reduced() ? 500 : 1800, easing: 'ease-out', fill: 'both' }), d);
    sparkles(r, ['#ffd36a', '#fff'], 14, { radius: 70, delay: 500 });
  }

  function shake(node, amp) {
    if (!node || reduced()) return;
    const a = amp || 6;
    node.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-a}px) rotate(-.6deg)` }, { transform: `translateX(${a}px) rotate(.6deg)` },
      { transform: `translateX(${-a / 2}px)` }, { transform: 'translateX(0)' }], { duration: 420, easing: 'ease-out' });
  }
  function float(r, text, color) {
    if (!r) return;
    const [x, y] = center(r);
    const d = el('', `font:700 22px/1 'Yeseva One',Georgia,serif;color:${color};text-shadow:0 2px 0 #10244d,0 0 3px #10244d,0 0 10px ${color}88;white-space:nowrap`);
    d.textContent = text;
    return done(d.animate([
      { transform: `translate(${x - 20}px,${y - 10}px) scale(.6)`, opacity: 0 },
      { transform: `translate(${x - 20}px,${y - 30}px) scale(1.1)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${x - 20}px,${y - 70}px) scale(1)`, opacity: 0 }
    ], { duration: reduced() ? 500 : 1300, easing: 'ease-out', fill: 'both' }), d);
  }
  // Halo qui pulse autour d'un élément.
  function glow(node, color) {
    if (!node || reduced()) return;
    node.animate([{ boxShadow: `0 0 0 0 ${color}00` }, { boxShadow: `0 0 0 6px ${color}cc, 0 0 30px ${color}` }, { boxShadow: `0 0 0 0 ${color}00` }], { duration: 1200, easing: 'ease-out' });
  }


  // Un pion saute de case en case : pts = centres à l'écran, dans l'ordre (le premier = départ).
  function hop(html, pts, o) {
    o = o || {};
    if (!pts || pts.length < 2) return Promise.resolve();
    const s = o.size || 34, step = reduced() ? 40 : (o.step || 140), hgt = o.hgt === undefined ? 16 : o.hgt;
    const d = el(html, `width:${s}px;height:${s}px;filter:drop-shadow(0 6px 6px #000a)`);
    const kf = [];
    const T = (x, y, sc) => `translate(${x - s / 2}px,${y - s / 2}px) scale(${sc})`;
    pts.forEach((p, k) => {
      if (k) { const q = pts[k - 1]; kf.push({ transform: T((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - hgt, 1.12), offset: (k - 0.5) / (pts.length - 1) }); }
      kf.push({ transform: T(p[0], p[1], 1), offset: k / (pts.length - 1) });
    });
    return new Promise(res => {
      const a = d.animate(kf, { duration: step * (pts.length - 1), delay: o.delay || 0, easing: 'linear', fill: 'both' });
      a.onfinish = a.oncancel = () => { d.remove(); res(); };
      if (o.onStep) for (let k = 1; k < pts.length; k++) setTimeout(() => o.onStep(k), (o.delay || 0) + step * k - step * 0.15);
    });
  }

  root.AzulejoFX = { fly, spark, sparkles, dust, banner, petals, crown, shake, float, glow, hop, reduced, wait };
})(window);
