/* Expédition : effets visuels (cartes qui volent, particules, éclair, feuilles).
   Rien ne bloque le jeu : tout se passe dans un calque au-dessus de la page, sans clic possible.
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
  function done(a, d) { a.onfinish = a.oncancel = () => d.remove(); }

  // Une carte (html) vole d'un rectangle à un autre, avec un petit arc.
  function fly(from, to, html, o) {
    if (!from || !to || reduced()) return;
    o = o || {};
    const w = o.w || 60, h = w * 1.42;
    const d = el(html, `width:${w}px;height:${h}px;--cw:${w}px`);
    const card = d.firstElementChild; if (card) { card.style.margin = '0'; card.style.boxShadow = '0 10px 24px #000a'; }
    const [x0, y0] = center(from), [x1, y1] = center(to);
    const s0 = Math.min(1.2, from.width / w) || 1, s1 = Math.min(1.2, to.width / w) || 1;
    const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 60;
    const rot = o.rot === undefined ? rnd(-14, 14) : o.rot;
    const T = (x, y, s, r) => `translate(${x - w / 2}px,${y - h / 2}px) scale(${s}) rotate(${r}deg)`;
    const a = d.animate([
      { transform: T(x0, y0, s0, 0), opacity: o.fadeIn ? 0 : 1 },
      { transform: T(mx, my, (s0 + s1) / 2 * 1.1, rot), opacity: 1, offset: 0.5 },
      { transform: T(x1, y1, s1, 0), opacity: 1 }
    ], { duration: o.dur || 420, easing: 'cubic-bezier(.3,.7,.3,1)', delay: o.delay || 0, fill: 'backwards' });
    done(a, d);
    return a;
  }

  // Gerbe de particules (feuilles, étincelles) autour d'un point.
  const LEAF = c => `<svg width="14" height="14" viewBox="0 0 20 20"><path d="M2.5 17.5C2.5 8 8.5 2.5 17.5 2.5 17.5 11.5 12 17.5 2.5 17.5z" fill="${c}"/></svg>`;
  const DOT = c => `<div style="width:8px;height:8px;border-radius:50%;background:${c};box-shadow:0 0 8px ${c}"></div>`;
  function burst(rect, o) {
    if (!rect) return;
    o = o || {};
    const n = reduced() ? 0 : (o.n || 16), colors = o.colors || ['#f2b84b', '#7be0a8', '#23864d', '#ffd98a'];
    const [cx, cy] = center(rect);
    for (let i = 0; i < n; i++) {
      const c = colors[i % colors.length], leaf = o.leaves !== false && i % 2 === 0;
      const d = el(leaf ? LEAF(c) : DOT(c));
      const ang = rnd(0, Math.PI * 2), dist = rnd(40, o.spread || 110);
      const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist - 30;
      const a = d.animate([
        { transform: `translate(${cx}px,${cy}px) scale(.4) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${cx + dx}px,${cy + dy}px) scale(1) rotate(${rnd(-200, 200)}deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${cx + dx * 1.1}px,${cy + dy + 50}px) scale(.8) rotate(${rnd(-300, 300)}deg)`, opacity: 0 }
      ], { duration: rnd(700, 1100), easing: 'cubic-bezier(.2,.8,.4,1)', delay: (o.delay || 0) + rnd(0, 80) });
      done(a, d);
    }
  }

  // Anneau lumineux qui s'élargit (ajout à un groupe, début de tour).
  function ring(rect, color, o) {
    if (!rect) return;
    o = o || {};
    const d = el('', `width:${rect.width}px;height:${rect.height}px;border-radius:14px;border:3px solid ${color};box-shadow:0 0 18px ${color}`);
    const a = d.animate([
      { transform: `translate(${rect.left}px,${rect.top}px) scale(1)`, opacity: 0.95 },
      { transform: `translate(${rect.left}px,${rect.top}px) scale(${reduced() ? 1 : 1.08})`, opacity: 0 }
    ], { duration: o.dur || 650, easing: 'ease-out', delay: o.delay || 0, fill: 'backwards' });
    done(a, d);
  }

  // Orage : éclair sur tout l'écran, gouttes de pluie, secousse de la cible.
  function storm(target) {
    const f = el('', 'inset:0;width:100%;height:100%;background:radial-gradient(circle at 50% 20%,#fff 0,#d6cdea 40%,#5c4a8a 100%);mix-blend-mode:screen');
    done(f.animate([{ opacity: 0 }, { opacity: 0.7, offset: 0.08 }, { opacity: 0.1, offset: 0.2 }, { opacity: 0.55, offset: 0.3 }, { opacity: 0 }], { duration: reduced() ? 250 : 700 }), f);
    if (reduced()) return;
    const bolt = el('<svg width="90" height="220" viewBox="0 0 90 220"><path d="M55 0 20 105h26L18 220 78 88H50L72 0z" fill="#fff8d6" stroke="#f2b84b" stroke-width="3"/></svg>', 'filter:drop-shadow(0 0 16px #fff)');
    const tr = target ? target.getBoundingClientRect() : { left: innerWidth / 2 - 45, top: 80, width: 90, height: 0 };
    const bx = tr.left + tr.width / 2 - 45, by = Math.max(0, tr.top - 170);
    done(bolt.animate([{ transform: `translate(${bx}px,${by}px) scaleY(.2)`, opacity: 0 }, { transform: `translate(${bx}px,${by}px) scaleY(1)`, opacity: 1, offset: 0.15 }, { transform: `translate(${bx}px,${by}px) scaleY(1)`, opacity: 0 }], { duration: 650, easing: 'ease-out' }), bolt);
    for (let i = 0; i < 40; i++) {
      const x = rnd(0, innerWidth), len = rnd(14, 26);
      const d = el('', `width:2px;height:${len}px;background:linear-gradient(#b9d4ff00,#b9d4ffcc);border-radius:2px`);
      done(d.animate([{ transform: `translate(${x}px,-30px) rotate(12deg)`, opacity: 0.9 }, { transform: `translate(${x - 120}px,${innerHeight + 30}px) rotate(12deg)`, opacity: 0.5 }], { duration: rnd(600, 1000), delay: rnd(0, 500), easing: 'linear', fill: 'backwards' }), d);
    }
    if (target) target.animate([
      { transform: 'translate(0,0)' }, { transform: 'translate(-8px,2px) rotate(-.6deg)' }, { transform: 'translate(7px,-2px) rotate(.5deg)' },
      { transform: 'translate(-5px,1px)' }, { transform: 'translate(3px,0)' }, { transform: 'translate(0,0)' }
    ], { duration: 520, delay: 80, easing: 'ease-out' });
  }

  // Pluie de feuilles (fin de manche) ou de feuilles et d'or (victoire).
  function leaves(n, colors) {
    if (reduced()) return;
    colors = colors || ['#23864d', '#2e9a5a', '#7be0a8', '#1e5a30'];
    for (let i = 0; i < n; i++) {
      const x = rnd(-40, innerWidth), c = colors[i % colors.length], s = rnd(0.8, 1.8);
      const d = el(i % 5 === 4 ? DOT(c) : LEAF(c));
      done(d.animate([
        { transform: `translate(${x}px,-30px) rotate(0deg) scale(${s})`, opacity: 0 },
        { transform: `translate(${x + rnd(-60, 60)}px,${innerHeight * 0.45}px) rotate(${rnd(-180, 180)}deg) scale(${s})`, opacity: 1, offset: 0.45 },
        { transform: `translate(${x + rnd(-120, 120)}px,${innerHeight + 30}px) rotate(${rnd(-360, 360)}deg) scale(${s})`, opacity: 0.6 }
      ], { duration: rnd(1800, 3200), delay: rnd(0, 900), easing: 'ease-in-out', fill: 'backwards' }), d);
    }
  }

  // Petit rebond d'un élément déjà affiché.
  function pop(target, delay) {
    if (!target || reduced()) return;
    target.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.06)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)' }], { duration: 420, delay: delay || 0, easing: 'ease-out', fill: 'backwards' });
  }

  root.ExpeditionFX = { fly, burst, ring, storm, leaves, pop, reduced };
})(window);
