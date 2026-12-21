/* Atout : effets visuels (cartes qui volent et se retournent, bannières de comptoir en lettres
   de néon, petits textes à la craie, pluie de confettis et de cartes à la victoire).
   Tout se passe dans un calque au-dessus de la page, sans clic possible.
   Avec « réduire les animations » activé sur l'appareil, seuls des effets très courts restent.
   window.AtoutFX.fly / flip / banner / float / glow / confetti */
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

  // Une carte (copie du HTML donné) glisse d'un rectangle à un autre, comme lancée sur le tapis.
  function fly(html, from, to, o) {
    o = o || {};
    if (!from || !to) return Promise.resolve();
    const w = o.w || to.width || 64, h = o.h || to.height || 90;
    const d = el(html, `width:${w}px;height:${h}px;--cw:${w}px;filter:drop-shadow(0 8px 12px #000a)`);
    const inner = d.firstElementChild;
    if (inner) { inner.style.width = '100%'; inner.style.height = '100%'; }
    const [x0, y0] = center(from), [x1, y1] = center(to);
    const s0 = o.s0 || Math.max(0.35, Math.min(1.3, from.width / w));
    const s1 = o.s1 || 1;
    const lift = o.lift === undefined ? rnd(14, 40) : o.lift;
    const rot = o.rot === undefined ? rnd(-18, 18) : o.rot;
    const T = (x, y, r, s) => `translate(${x - w / 2}px,${y - h / 2}px) rotate(${r}deg) scale(${s})`;
    return new Promise(res => {
      const a = d.animate([
        { transform: T(x0, y0, 0, s0), opacity: o.fade ? 0 : 1 },
        { transform: T((x0 + x1) / 2, (y0 + y1) / 2 - lift, rot, Math.max(s0, s1) * 1.06), opacity: 1, offset: 0.5 },
        { transform: T(x1, y1, rot / 4, s1), opacity: 1 }
      ], { duration: reduced() ? 160 : (o.dur || 520), delay: o.delay || 0, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'both' });
      a.onfinish = a.oncancel = () => { d.remove(); res(); };
    });
  }

  // La carte retournée se dévoile (demi-tour sur elle-même).
  function flip(node) {
    if (!node || !node.animate || reduced()) return;
    node.animate([{ transform: 'perspective(400px) rotateY(90deg)' }, { transform: 'perspective(400px) rotateY(0)' }], { duration: 420, easing: 'ease-out' });
  }

  // Bannière de comptoir : lettres de néon qui s'allument en clignotant.
  function banner(text, color, o) {
    o = o || {};
    const c = color || '#f0cf7a';
    const d = el(`<div style="font:italic 900 clamp(22px,5vw,44px)/1.1 'Playfair Display',Georgia,serif;color:${c};
      text-shadow:0 0 6px ${c},0 0 22px ${c}99,0 3px 0 #1a0f08;white-space:nowrap;padding:10px 30px;border-radius:12px;
      background:radial-gradient(ellipse at center,#1a0f08ee 0,#1a0f08cc 60%,#1a0f0800 100%)">${text}</div>`,
      `left:50%;top:${o.top || 30}%`);
    done(d.animate([
      { transform: 'translate(-50%,0) scale(.92)', opacity: 0 },
      { transform: 'translate(-50%,0) scale(1)', opacity: 1, offset: 0.08 },
      { opacity: 0.35, offset: 0.12 }, { opacity: 1, offset: 0.16 }, { opacity: 0.6, offset: 0.19 },
      { transform: 'translate(-50%,0) scale(1)', opacity: 1, offset: 0.24 },
      { transform: 'translate(-50%,0) scale(1.02)', opacity: 1, offset: 0.85 },
      { transform: 'translate(-50%,-10px) scale(1.02)', opacity: 0 }
    ], { duration: reduced() ? 900 : (o.dur || 1600), easing: 'ease-out', fill: 'both' }), d);
  }

  // Petit texte à la craie qui monte au-dessus d'un rectangle.
  function float(r, text, color) {
    if (!r) return;
    const [x, y] = center(r);
    const d = el(`<div style="font:700 26px/1 Caveat,cursive;color:${color || '#f0cf7a'};text-shadow:0 2px 4px #000,0 0 10px #000;white-space:nowrap">${text}</div>`, '');
    done(d.animate([
      { transform: `translate(${x}px,${y}px) translate(-50%,0)`, opacity: 0 },
      { transform: `translate(${x}px,${y - 14}px) translate(-50%,0)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${x}px,${y - 54}px) translate(-50%,0)`, opacity: 0 }
    ], { duration: reduced() ? 700 : 1700, easing: 'ease-out', fill: 'both' }), d);
  }

  // Halo bref sur un élément de la page.
  function glow(node, color) {
    if (!node || !node.animate) return;
    node.animate([{ filter: 'drop-shadow(0 0 0 transparent)' }, { filter: `drop-shadow(0 0 14px ${color})` }, { filter: 'drop-shadow(0 0 0 transparent)' }],
      { duration: reduced() ? 300 : 1000, easing: 'ease-out' });
  }

  // Pluie de confettis aux couleurs du café et de petites cartes (victoire).
  const MINI = c => `<svg viewBox="0 0 20 28" width="100%" height="100%"><rect x=".5" y=".5" width="19" height="27" rx="2" fill="#fbf5e6" stroke="#c9b99a"/><text x="10" y="19" text-anchor="middle" font-size="14" fill="${c}">${c === '#b3262e' ? '♥' : '♠'}</text></svg>`;
  function confetti(n, o) {
    o = o || {};
    const k = reduced() ? Math.min(10, n) : n;
    const colors = o.colors || ['#d1a54a', '#8c2433', '#fbf5e6', '#2a7a54', '#f0cf7a'];
    const W = root.innerWidth, H = root.innerHeight;
    for (let i = 0; i < k; i++) {
      const card = i % 7 === 0;
      const s = card ? rnd(18, 24) : rnd(6, 11);
      const d = el(card ? MINI(i % 2 ? '#b3262e' : '#1c1a1a') : '', `width:${s}px;height:${card ? s * 1.4 : s * 0.5}px;${card ? '' : `border-radius:1px;background:${colors[i % colors.length]}`}`);
      const x = rnd(0, W), drift = rnd(-140, 140), r0 = rnd(0, 360);
      done(d.animate([
        { transform: `translate(${x}px,-30px) rotate(${r0}deg)`, opacity: 0 },
        { transform: `translate(${x + drift / 2}px,${H * 0.4}px) rotate(${r0 + 260}deg)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${x + drift}px,${H + 30}px) rotate(${r0 + 620}deg)`, opacity: 0.85 }
      ], { duration: rnd(2400, 4400), delay: rnd(0, 1300), easing: 'linear', fill: 'both' }), d);
    }
  }

  root.AtoutFX = { fly, flip, banner, float, glow, confetti };
})(window);
