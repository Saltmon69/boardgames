/* Néocité : effets visuels (pion qui avance case par case, crédits qui s'envolent, étincelles, glitch).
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
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:20;overflow:hidden';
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

  // Un pion avance de case en case (rects = rectangles des cases traversées, dans l'ordre).
  function walk(rects, color, o) {
    o = o || {};
    if (!rects || rects.length < 2) return null;
    const size = o.size || 18;
    const d = el('', `width:${size}px;height:${size}px;border-radius:50%;background:${color};box-shadow:0 0 0 2px #0b0614,0 0 14px ${color},0 0 4px #fff inset`);
    const pos = r => { const [x, y] = center(r); return [x - size / 2, y - size / 2]; };
    if (reduced()) {
      const [x, y] = pos(rects[rects.length - 1]);
      return done(d.animate([{ transform: `translate(${x}px,${y}px)`, opacity: 0 }, { transform: `translate(${x}px,${y}px)`, opacity: 1 }], { duration: 120 }), d);
    }
    const kf = [], n = rects.length - 1;
    rects.forEach((r, i) => {
      const [x, y] = pos(r);
      kf.push({ transform: `translate(${x}px,${y}px) scale(1)`, offset: i / n });
      if (i < n) {
        const [x2, y2] = pos(rects[i + 1]);
        kf.push({ transform: `translate(${(x + x2) / 2}px,${(y + y2) / 2 - 16}px) scale(1.25)`, offset: (i + 0.5) / n });
      }
    });
    const step = o.step || 120;
    const a = d.animate(kf, { duration: n * step, delay: o.delay || 0, easing: 'linear', fill: 'both' });
    if (o.onStep) for (let i = 1; i <= n; i++) setTimeout(() => o.onStep(i), (o.delay || 0) + i * step);
    return done(a, d);
  }

  // Téléportation (Isolement, recul) : le pion disparaît en glitch et réapparaît.
  function warp(from, to, color, o) {
    o = o || {};
    if (!from || !to) return null;
    const size = 18;
    const d = el('', `width:${size}px;height:${size}px;border-radius:50%;background:${color};box-shadow:0 0 14px ${color}`);
    const [x0, y0] = center(from), [x1, y1] = center(to);
    const T = (x, y, sx, sy) => `translate(${x - size / 2}px,${y - size / 2}px) scale(${sx},${sy})`;
    return done(d.animate([
      { transform: T(x0, y0, 1, 1), opacity: 1 },
      { transform: T(x0, y0, 2.4, 0.1), opacity: 0.8, offset: 0.3 },
      { transform: T(x1, y1, 0.1, 2.4), opacity: 0.8, offset: 0.6 },
      { transform: T(x1, y1, 1, 1), opacity: 1 }
    ], { duration: reduced() ? 150 : 600, delay: o.delay || 0, easing: 'ease-in-out', fill: 'both' }), d);
  }

  // Texte qui s'envole (« +200 ₵ », « −50 ₵ »).
  function float(rect, text, color, o) {
    if (!rect) return;
    o = o || {};
    const [cx, cy] = center(rect);
    const d = el(text, `font:900 ${o.size || 18}px/1 Orbitron,Rajdhani,system-ui,sans-serif;color:${color};text-shadow:0 0 10px ${color},0 2px 0 #000;white-space:nowrap`);
    const w = d.offsetWidth;
    done(d.animate([
      { transform: `translate(${cx - w / 2}px,${cy}px) scale(.6)`, opacity: 0 },
      { transform: `translate(${cx - w / 2}px,${cy - 18}px) scale(1.1)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${cx - w / 2}px,${cy - 60}px) scale(1)`, opacity: 0 }
    ], { duration: reduced() ? 600 : 1500, delay: o.delay || 0, easing: 'ease-out', fill: 'backwards' }), d);
  }

  // Gerbe de pixels lumineux.
  function burst(rect, o) {
    if (!rect) return;
    o = o || {};
    const n = reduced() ? 0 : (o.n || 18), colors = o.colors || ['#ff3df2', '#3df2ff', '#ffe03d'];
    const [cx, cy] = center(rect);
    for (let i = 0; i < n; i++) {
      const c = colors[i % colors.length], s = rnd(3, 7);
      const d = el('', `width:${s}px;height:${s}px;background:${c};box-shadow:0 0 8px ${c}`);
      const ang = rnd(0, Math.PI * 2), dist = rnd(30, o.spread || 90);
      const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist;
      done(d.animate([
        { transform: `translate(${cx}px,${cy}px)`, opacity: 1 },
        { transform: `translate(${cx + dx}px,${cy + dy}px)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${cx + dx * 1.15}px,${cy + dy * 1.15 + 20}px)`, opacity: 0 }
      ], { duration: rnd(600, 1000), easing: 'cubic-bezier(.2,.8,.4,1)', delay: (o.delay || 0) + rnd(0, 60) }), d);
    }
  }

  // Anneau néon qui s'élargit.
  function ring(rect, color, o) {
    if (!rect) return;
    o = o || {};
    const d = el('', `width:${rect.width}px;height:${rect.height}px;border-radius:${o.radius || 10}px;border:2px solid ${color};box-shadow:0 0 16px ${color},inset 0 0 12px ${color}`);
    done(d.animate([
      { transform: `translate(${rect.left}px,${rect.top}px) scale(1)`, opacity: 1 },
      { transform: `translate(${rect.left}px,${rect.top}px) scale(${reduced() ? 1 : 1.12})`, opacity: 0 }
    ], { duration: o.dur || 700, easing: 'ease-out', delay: o.delay || 0, fill: 'backwards' }), d);
  }

  // Glitch plein écran : bandes décalées et flash coloré.
  function glitch(o) {
    o = o || {};
    const f = el('', 'inset:0;width:100%;height:100%;background:linear-gradient(90deg,#ff3df222,#3df2ff22);mix-blend-mode:screen');
    done(f.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 0.2, offset: 0.3 }, { opacity: 0.8, offset: 0.45 }, { opacity: 0 }], { duration: reduced() ? 200 : 500, delay: o.delay || 0 }), f);
    if (reduced()) return;
    for (let i = 0; i < 8; i++) {
      const y = rnd(0, innerHeight), h = rnd(4, 26), c = i % 2 ? '#ff3df2' : '#3df2ff';
      const d = el('', `width:100%;height:${h}px;background:${c};opacity:.0;mix-blend-mode:screen`);
      done(d.animate([
        { transform: `translate(${rnd(-80, 80)}px,${y}px)`, opacity: 0 },
        { transform: `translate(${rnd(-80, 80)}px,${y}px)`, opacity: 0.35, offset: 0.3 },
        { transform: `translate(${rnd(-80, 80)}px,${y}px)`, opacity: 0 }
      ], { duration: rnd(180, 380), delay: (o.delay || 0) + rnd(0, 250) }), d);
    }
  }

  // Secousse d'un élément (faillite, Isolement).
  function shake(target, delay) {
    if (!target || reduced()) return;
    target.animate([
      { transform: 'translate(0,0)' }, { transform: 'translate(-7px,1px)' }, { transform: 'translate(6px,-2px)' },
      { transform: 'translate(-4px,1px)' }, { transform: 'translate(2px,0)' }, { transform: 'translate(0,0)' }
    ], { duration: 480, delay: delay || 0, easing: 'ease-out' });
  }

  // Petit rebond d'un élément déjà affiché.
  function pop(target, delay) {
    if (!target || reduced()) return;
    target.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.25)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)' }], { duration: 450, delay: delay || 0, easing: 'ease-out', fill: 'backwards' });
  }

  // Pluie de pixels néon (victoire).
  function rain(n, colors) {
    if (reduced()) return;
    colors = colors || ['#ff3df2', '#3df2ff', '#ffe03d', '#7dff3d'];
    for (let i = 0; i < n; i++) {
      const x = rnd(0, innerWidth), c = colors[i % colors.length], s = rnd(3, 8), len = rnd(10, 40);
      const d = el('', `width:${s}px;height:${len}px;background:linear-gradient(${c}00,${c});box-shadow:0 0 10px ${c}`);
      done(d.animate([
        { transform: `translate(${x}px,-60px)`, opacity: 0 },
        { transform: `translate(${x}px,${innerHeight * 0.4}px)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${x}px,${innerHeight + 60}px)`, opacity: 0.4 }
      ], { duration: rnd(1400, 2600), delay: rnd(0, 1200), easing: 'ease-in', fill: 'backwards' }), d);
    }
  }

  root.NeociteFX = { walk, warp, float, burst, ring, glitch, shake, pop, rain, reduced };
})(window);
