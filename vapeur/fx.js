/* Vapeur : effets visuels (ressources qui filent des tuiles vers les compagnies, jets de vapeur,
   étincelles de forge, bannières, pluie d'engrenages et de billets, haut-de-forme du vainqueur).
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
  const FONT = "'Playfair Display SC',Georgia,serif";

  const GEAR = (s, c) => {
    const teeth = Array.from({ length: 8 }, (_, i) => `<rect x="-2.6" y="-11.5" width="5.2" height="5" rx="1" transform="rotate(${i * 45})"/>`).join('');
    return `<svg viewBox="-12 -12 24 24" width="${s}" height="${s}"><g fill="${c}">${teeth}<circle r="8"/></g><circle r="3" fill="#1a1410"/></svg>`;
  };
  const HAT = s => `<svg viewBox="0 0 40 34" width="${s}" height="${s * 0.85}"><path d="M10 4h20v22H10z" fill="#1d1712" stroke="#c8963e" stroke-width="1.6"/><path d="M10 20h20v4H10z" fill="#b8673a"/><path d="M2 27q18 6 36 0v3q-18 6-36 0z" fill="#1d1712" stroke="#c8963e" stroke-width="1.6"/></svg>`;

  // Un élément (copie du HTML donné) vole d'un rectangle à un autre.
  function fly(html, from, to, o) {
    o = o || {};
    if (!from || !to) return Promise.resolve();
    const w = o.w || 30, h = o.h || w;
    const d = el(html, `width:${w}px;height:${h}px;filter:drop-shadow(0 6px 10px #000a)`);
    const x0 = from.left + from.width * (o.fx === undefined ? 0.5 : o.fx), y0 = from.top + from.height * (o.fy === undefined ? 0.5 : o.fy);
    const x1 = to.left + to.width * rnd(0.35, 0.65), y1 = to.top + to.height * rnd(0.35, 0.65);
    const lift = o.lift === undefined ? rnd(30, 80) : o.lift;
    const T = (x, y, s) => `translate(${x - w / 2}px,${y - h / 2}px) scale(${s})`;
    return new Promise(res => {
      const a = d.animate([
        { transform: T(x0, y0, o.s0 || 0.6), opacity: 0 },
        { transform: T((x0 + x1) / 2 + rnd(-20, 20), Math.min(y0, y1) - lift, 1.15), opacity: 1, offset: 0.45 },
        { transform: T(x1, y1, o.s1 || 0.8), opacity: 0.9 }
      ], { duration: reduced() ? 160 : (o.dur || 750), delay: o.delay || 0, easing: 'cubic-bezier(.35,.1,.3,1)', fill: 'both' });
      a.onfinish = a.oncancel = () => { d.remove(); res(); };
    });
  }

  function spark(x, y, color, o) {
    o = o || {};
    const s = o.size || rnd(2, 5);
    const t = el('', `width:${s}px;height:${s}px;border-radius:50%;background:${color};box-shadow:0 0 ${s * 2}px ${color},0 0 2px #fff`);
    const dx = o.dx === undefined ? rnd(-18, 18) : o.dx, dy = o.dy === undefined ? rnd(-30, 6) : o.dy;
    return done(t.animate([
      { transform: `translate(${x - s / 2}px,${y - s / 2}px) scale(1)`, opacity: 1 },
      { transform: `translate(${x - s / 2 + dx}px,${y - s / 2 + dy + 30}px) scale(.1)`, opacity: 0 }
    ], { duration: o.dur || rnd(450, 900), delay: o.delay || 0, easing: 'cubic-bezier(.2,.6,.6,1)', fill: 'both' }), t);
  }
  // Étincelles de forge (construction).
  function sparkles(r, colors, n, o) {
    o = o || {};
    if (!r) return;
    colors = [].concat(colors || ['#ffb347', '#ffe08a', '#fff']);
    const [cx, cy] = center(r);
    const k = reduced() ? Math.min(4, n) : n;
    for (let i = 0; i < k; i++) {
      const a = rnd(-Math.PI, 0), dist = rnd(20, o.radius || 60);
      spark(cx, cy, colors[i % colors.length], { dx: Math.cos(a) * dist, dy: Math.sin(a) * dist, delay: (o.delay || 0) + rnd(0, 120) });
    }
  }
  // Jet de vapeur ou fumée.
  function steam(r, n, color) {
    if (!r) return;
    const k = reduced() ? 2 : (n || 10), c = color || '#e9e2d4';
    for (let i = 0; i < k; i++) {
      const s = rnd(22, 56);
      const x = r.left + rnd(0.2, 0.8) * r.width - s / 2, y = r.top + rnd(0.2, 0.8) * r.height - s / 2;
      const p = el('', `width:${s}px;height:${s}px;border-radius:50%;background:radial-gradient(circle,${c}cc 0,${c}55 45%,transparent 70%);filter:blur(3px)`);
      done(p.animate([
        { transform: `translate(${x}px,${y}px) scale(.3)`, opacity: 0 },
        { transform: `translate(${x + rnd(-10, 10)}px,${y - 14}px) scale(1)`, opacity: 0.85, offset: 0.2 },
        { transform: `translate(${x + rnd(-60, 60)}px,${y - rnd(50, 120)}px) scale(${rnd(1.8, 3)})`, opacity: 0 }
      ], { duration: reduced() ? 300 : rnd(1000, 1700), delay: rnd(0, 250), easing: 'ease-out', fill: 'both' }), p);
    }
  }

  // Grand texte au centre de l'écran, façon affiche.
  function banner(text, color, o) {
    o = o || {};
    const d = el('', `left:50%;top:${o.top || 38}%;transform:translate(-50%,-50%);font:700 clamp(24px,5.6vw,52px)/1 ${FONT};color:${color};white-space:nowrap;letter-spacing:.05em;text-shadow:0 0 16px ${color}77,0 3px 0 #1a1008,0 6px 14px #000c`);
    d.textContent = text;
    return done(d.animate([
      { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0, letterSpacing: '.3em' },
      { transform: 'translate(-50%,-50%) scale(1.06)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.75 },
      { transform: 'translate(-50%,-62%) scale(1.02)', opacity: 0 }
    ], { duration: reduced() ? 900 : (o.dur || 1700), delay: o.delay || 0, easing: 'ease-out', fill: 'both' }), d);
  }

  // Pluie d'engrenages et de billets (victoire), ou de suie (défaite).
  function rain(n, o) {
    o = o || {};
    const W = root.innerWidth, H = root.innerHeight;
    const k = reduced() ? 8 : n;
    const cols = o.colors || ['#c8963e', '#b8673a', '#e9d8b0', '#7a8a6a', '#d9b45a'];
    for (let i = 0; i < k; i++) {
      const s = rnd(12, 26), c = cols[i % cols.length];
      const gear = !o.ash && Math.random() < 0.45;
      const p = el(gear ? GEAR(s, c) : o.ash ? `<div style="width:${s * 0.6}px;height:${s * 0.6}px;border-radius:50%;background:${c};opacity:.8;filter:blur(1px)"></div>`
        : `<div style="width:${s * 1.5}px;height:${s * 0.75}px;border-radius:2px;background:#d8e3c4;border:1px solid #5d7a4a;box-shadow:inset 0 0 0 2px #fff6"></div>`);
      const x = rnd(0, W);
      done(p.animate([
        { transform: `translate(${x}px,-40px) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${x + rnd(-80, 80)}px,${H * 0.5}px) rotate(${rnd(-300, 300)}deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${x + rnd(-120, 120)}px,${H + 30}px) rotate(${rnd(-600, 600)}deg)`, opacity: 0.8 }
      ], { duration: rnd(2600, 4200), delay: rnd(0, 1600), easing: 'linear', fill: 'both' }), p);
    }
  }

  // Un haut-de-forme se pose au-dessus d'un élément (vainqueur, titres).
  function hat(r) {
    if (!r) return;
    const s = 48, [x] = center(r), y = r.top;
    const d = el(HAT(s), 'filter:drop-shadow(0 0 10px #c8963e)');
    done(d.animate([
      { transform: `translate(${x - s / 2}px,${y - 140}px) rotate(-20deg)`, opacity: 0 },
      { transform: `translate(${x - s / 2}px,${y - 46}px) rotate(6deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x - s / 2}px,${y - 40}px) rotate(0deg)`, opacity: 1, offset: 0.85 },
      { transform: `translate(${x - s / 2}px,${y - 60}px) rotate(0deg)`, opacity: 0 }
    ], { duration: reduced() ? 500 : 1800, easing: 'ease-out', fill: 'both' }), d);
    sparkles(r, ['#ffd36a', '#fff'], 14, { radius: 60, delay: 500 });
  }

  function shake(node, amp) {
    if (!node || reduced()) return;
    const a = amp || 6;
    node.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-a}px) rotate(-.5deg)` }, { transform: `translateX(${a}px) rotate(.5deg)` },
      { transform: `translateX(${-a / 2}px)` }, { transform: 'translateX(0)' }], { duration: 420, easing: 'ease-out' });
  }
  function float(r, text, color) {
    if (!r) return;
    const [x, y] = center(r);
    const d = el('', `font:700 20px/1 ${FONT};color:${color};text-shadow:0 2px 0 #1a1008,0 0 10px ${color}88;white-space:nowrap`);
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
  // Dés qui roulent : on fait tourner les faces affichées avant de montrer le résultat.
  function dice(node) {
    if (!node || reduced()) return;
    node.querySelectorAll('.die').forEach((d, i) => d.animate([
      { transform: 'translateY(-26px) rotate(-200deg) scale(.7)', opacity: 0.2 },
      { transform: 'translateY(4px) rotate(20deg) scale(1.08)', opacity: 1, offset: 0.7 },
      { transform: 'translateY(0) rotate(0) scale(1)' }
    ], { duration: 600 + i * 120, easing: 'cubic-bezier(.3,.7,.4,1)' }));
  }

  root.VapeurFX = { fly, spark, sparkles, steam, banner, rain, hat, shake, float, glow, dice, reduced, wait };
})(window);
