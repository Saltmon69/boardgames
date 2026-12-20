/* Jade : effets visuels (tuiles qui glissent vers la table, poussière d'or, bannières,
   pluie de fleurs de prunier, médaillon du dragon au-dessus du vainqueur).
   Tout se passe dans un calque au-dessus de la page, sans clic possible.
   Avec « réduire les animations » activé sur l'appareil, seuls des effets très courts restent.
   window.JadeFX.fly / sparkles / banner / float / glow / shake / petals / sun */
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

  // Une tuile (copie du HTML donné) glisse d'un rectangle à un autre, en se soulevant un peu.
  function fly(html, from, to, o) {
    o = o || {};
    if (!from || !to) return Promise.resolve();
    const w = o.w || to.width || 44, h = o.h || to.height || 58;
    const d = el(html, `width:${w}px;height:${h}px;filter:drop-shadow(0 10px 14px #000a)`);
    const [x0, y0] = center(from), [x1, y1] = center(to);
    const s0 = o.s0 || Math.max(0.4, Math.min(1.3, from.width / w));
    const s1 = o.s1 || 1;
    const lift = o.lift === undefined ? rnd(30, 70) : o.lift;
    const rot = o.rot === undefined ? rnd(-10, 10) : o.rot;
    const T = (x, y, r, s) => `translate(${x - w / 2}px,${y - h / 2}px) rotate(${r}deg) scale(${s})`;
    return new Promise(res => {
      const a = d.animate([
        { transform: T(x0, y0, 0, s0), opacity: o.fade ? 0 : 1 },
        { transform: T((x0 + x1) / 2, Math.min(y0, y1) - lift, rot, Math.max(s0, s1) * 1.12), opacity: 1, offset: 0.5 },
        { transform: T(x1, y1, 0, s1), opacity: 1 }
      ], { duration: reduced() ? 160 : (o.dur || 600), delay: o.delay || 0, easing: 'cubic-bezier(.35,.1,.3,1)', fill: 'both' });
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
  // Poussière d'or autour d'un rectangle.
  function sparkles(r, colors, n, o) {
    o = o || {};
    if (!r) return;
    colors = [].concat(colors);
    const [cx, cy] = center(r);
    const k = reduced() ? Math.min(4, n) : n;
    for (let i = 0; i < k; i++) {
      const a = rnd(0, Math.PI * 2), dist = rnd(16, o.radius || 60);
      spark(cx + rnd(-r.width / 3, r.width / 3), cy + rnd(-r.height / 3, r.height / 3), colors[i % colors.length],
        { dx: Math.cos(a) * dist, dy: Math.sin(a) * dist - 16, delay: (o.delay || 0) + rnd(0, 150), size: rnd(3, 7) });
    }
  }

  // Bannière qui traverse le haut de l'écran.
  function banner(text, color, o) {
    o = o || {};
    const d = el(`<div style="font:700 clamp(22px,5vw,40px)/1.1 Marcellus,Georgia,serif;letter-spacing:.06em;color:${color || '#f2c14e'};
      text-shadow:0 2px 0 #3b2208,0 0 24px ${color || '#f2c14e'}88;white-space:nowrap;padding:10px 26px;border-radius:14px;
      background:linear-gradient(90deg,#0000,#1a120acc 20%,#1a120acc 80%,#0000)">${text}</div>`,
      `left:50%;top:${o.top || 30}%;transform:translateX(-50%)`);
    done(d.animate([
      { transform: 'translate(-50%,10px) scale(.9)', opacity: 0 },
      { transform: 'translate(-50%,0) scale(1)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,0) scale(1)', opacity: 1, offset: 0.8 },
      { transform: 'translate(-50%,-10px) scale(1.02)', opacity: 0 }
    ], { duration: reduced() ? 900 : (o.dur || 1500), easing: 'ease-out', fill: 'both' }), d);
  }

  // Petit texte qui monte au-dessus d'un rectangle.
  function float(r, text, color) {
    if (!r) return;
    const [x, y] = center(r);
    const d = el(`<div style="font:700 17px/1 Marcellus,Georgia,serif;color:${color || '#f2c14e'};text-shadow:0 2px 4px #000;white-space:nowrap">${text}</div>`, '');
    done(d.animate([
      { transform: `translate(${x}px,${y}px) translate(-50%,0)`, opacity: 0 },
      { transform: `translate(${x}px,${y - 14}px) translate(-50%,0)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${x}px,${y - 50}px) translate(-50%,0)`, opacity: 0 }
    ], { duration: reduced() ? 700 : 1500, easing: 'ease-out', fill: 'both' }), d);
  }

  // Halo bref sur un élément de la page.
  function glow(node, color) {
    if (!node || !node.animate) return;
    node.animate([{ boxShadow: `0 0 0 0 ${color}00` }, { boxShadow: `0 0 0 3px ${color},0 0 26px ${color}` }, { boxShadow: `0 0 0 0 ${color}00` }],
      { duration: reduced() ? 300 : 1100, easing: 'ease-out' });
  }
  function shake(node, px) {
    if (!node || !node.animate || reduced()) return;
    const k = px || 6;
    node.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-k}px)` }, { transform: `translateX(${k}px)` }, { transform: `translateX(${-k / 2}px)` }, { transform: 'translateX(0)' }],
      { duration: 360, easing: 'ease-out' });
  }

  // Pluie de pétales de prunier (victoire) ou de cendres (défaite).
  const PETAL = c => `<svg viewBox="0 0 20 20" width="100%" height="100%"><g fill="${c}">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="10" cy="5.2" rx="3.6" ry="4.6" transform="rotate(${a} 10 10)"/>`).join('')}</g><circle cx="10" cy="10" r="2" fill="#f2c14e"/></svg>`;
  function petals(n, o) {
    o = o || {};
    const k = reduced() ? Math.min(10, n) : n;
    const colors = o.colors || ['#f5b8c8', '#ffffff', '#f2c14e', '#e98fa8', '#d8344a'];
    const W = root.innerWidth, H = root.innerHeight;
    for (let i = 0; i < k; i++) {
      const s = o.sand ? rnd(3, 6) : rnd(12, 22);
      const d = el(o.sand ? '' : PETAL(colors[i % colors.length]),
        `width:${s}px;height:${s}px;${o.sand ? `border-radius:50%;background:${colors[i % colors.length]}` : ''}`);
      const x = rnd(0, W), drift = rnd(-120, 120), r0 = rnd(0, 360);
      done(d.animate([
        { transform: `translate(${x}px,-30px) rotate(${r0}deg)`, opacity: 0 },
        { transform: `translate(${x + drift / 2}px,${H * 0.4}px) rotate(${r0 + 180}deg)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${x + drift}px,${H + 30}px) rotate(${r0 + 420}deg)`, opacity: 0.8 }
      ], { duration: rnd(2600, 4600), delay: rnd(0, 1400), easing: 'linear', fill: 'both' }), d);
    }
  }

  // Médaillon de jade ceint d'or au-dessus du vainqueur (disque « bi » et nuages).
  function sun(r) {
    if (!r) return;
    const [x] = center(r);
    const y = r.top;
    const s = 120;
    const d = el(`<svg viewBox="0 0 120 50" width="${s}" height="${s * 50 / 120}"><g fill="none" stroke="#f2c14e" stroke-width="3" stroke-linecap="round"><path d="M40 30c-6 0-10-4-8-8s8-3 9 1M80 30c6 0 10-4 8-8s-8-3-9 1M28 34c-8 0-12-5-9-9M92 34c8 0 12-5 9-9"/></g><circle cx="60" cy="25" r="19" fill="#3fae84" stroke="#f2c14e" stroke-width="3"/><circle cx="60" cy="25" r="6" fill="#0d1f19" stroke="#f2c14e" stroke-width="2"/></svg>`,
      'filter:drop-shadow(0 0 14px #f2c14e)');
    done(d.animate([
      { transform: `translate(${x - s / 2}px,${y - 10}px) scale(.4)`, opacity: 0 },
      { transform: `translate(${x - s / 2}px,${y - 60}px) scale(1)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${x - s / 2}px,${y - 64}px) scale(1)`, opacity: 1, offset: 0.85 },
      { transform: `translate(${x - s / 2}px,${y - 80}px) scale(1)`, opacity: 0 }
    ], { duration: reduced() ? 900 : 3200, easing: 'ease-out', fill: 'both' }), d);
  }

  root.JadeFX = { fly, sparkles, banner, float, glow, shake, petals, sun };
})(window);
