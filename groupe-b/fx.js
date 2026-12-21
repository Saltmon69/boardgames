/* Groupe B : effets visuels (cartes qui volent, gerbes de graviers, fumée, bannières de course,
   pluie de confettis et de drapeaux à damier, coupe au-dessus du vainqueur).
   Tout se passe dans un calque au-dessus de la page, sans clic possible.
   Avec « réduire les animations » activé sur l'appareil, seuls des effets très courts restent.
   window.GroupeBFX.fly / gravel / smoke / banner / float / glow / shake / confetti / trophy */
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

  // Une carte (copie du HTML donné) vole d'un rectangle à un autre en tournoyant un peu.
  function fly(html, from, to, o) {
    o = o || {};
    if (!from || !to) return Promise.resolve();
    const w = o.w || to.width || 70, h = o.h || to.height || 98;
    const d = el(html, `width:${w}px;height:${h}px;filter:drop-shadow(0 10px 14px #000a)`);
    const [x0, y0] = center(from), [x1, y1] = center(to);
    const s0 = o.s0 || Math.max(0.35, Math.min(1.3, from.width / w));
    const s1 = o.s1 || 1;
    const lift = o.lift === undefined ? rnd(30, 80) : o.lift;
    const rot = o.rot === undefined ? rnd(-14, 14) : o.rot;
    const T = (x, y, r, s) => `translate(${x - w / 2}px,${y - h / 2}px) rotate(${r}deg) scale(${s})`;
    return new Promise(res => {
      const a = d.animate([
        { transform: T(x0, y0, 0, s0), opacity: o.fade ? 0 : 1 },
        { transform: T((x0 + x1) / 2, Math.min(y0, y1) - lift, rot, Math.max(s0, s1) * 1.12), opacity: 1, offset: 0.5 },
        { transform: T(x1, y1, 0, s1), opacity: 1 }
      ], { duration: reduced() ? 160 : (o.dur || 560), delay: o.delay || 0, easing: 'cubic-bezier(.35,.1,.3,1)', fill: 'both' });
      a.onfinish = a.oncancel = () => { d.remove(); res(); };
    });
  }

  function bit(x, y, color, o) {
    o = o || {};
    const s = o.size || rnd(3, 7);
    const t = el('', `width:${s}px;height:${s}px;border-radius:${o.round ? '50%' : '2px'};background:${color};${o.glow ? `box-shadow:0 0 ${s * 2}px ${color}` : ''}`);
    const dx = o.dx === undefined ? rnd(-18, 18) : o.dx, dy = o.dy === undefined ? rnd(-30, 6) : o.dy;
    return done(t.animate([
      { transform: `translate(${x - s / 2}px,${y - s / 2}px) rotate(0) scale(1)`, opacity: 1 },
      { transform: `translate(${x - s / 2 + dx}px,${y - s / 2 + dy}px) rotate(${rnd(-200, 200)}deg) scale(.3)`, opacity: 0 }
    ], { duration: o.dur || rnd(450, 900), delay: o.delay || 0, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'both' }), t);
  }
  // Gerbe de graviers (ou d'étincelles) qui part d'un rectangle, vers l'arrière (dir : -1 gauche, 1 droite, 0 partout).
  function gravel(r, colors, n, o) {
    o = o || {};
    if (!r) return;
    colors = [].concat(colors || ['#c9a27a', '#8a6a4a', '#e8d2b0']);
    const [cx, cy] = center(r);
    const k = reduced() ? Math.min(4, n) : n;
    const dir = o.dir || 0;
    for (let i = 0; i < k; i++) {
      const a = dir ? (dir < 0 ? Math.PI : 0) + rnd(-0.7, 0.7) - 0.4 : rnd(0, Math.PI * 2), dist = rnd(20, o.radius || 70);
      bit(cx + rnd(-r.width / 3, r.width / 3), cy + rnd(-r.height / 4, r.height / 3), colors[i % colors.length],
        { dx: Math.cos(a) * dist, dy: Math.sin(a) * dist - 10, delay: (o.delay || 0) + rnd(0, 160), size: rnd(2, 6), glow: o.glow, round: o.glow });
    }
  }
  // Bouffées de fumée.
  function smoke(r, o) {
    o = o || {};
    if (!r || reduced()) return;
    const [cx, cy] = center(r);
    const n = o.n || 6, color = o.color || '#cfc6bb';
    for (let i = 0; i < n; i++) {
      const s = rnd(18, 40);
      const d = el('', `width:${s}px;height:${s}px;border-radius:50%;background:radial-gradient(circle,${color}cc,${color}00 70%)`);
      const x = cx + rnd(-r.width / 3, r.width / 3), y = cy + rnd(-6, 10);
      done(d.animate([
        { transform: `translate(${x - s / 2}px,${y - s / 2}px) scale(.4)`, opacity: 0 },
        { transform: `translate(${x - s / 2 + rnd(-10, 10)}px,${y - s / 2 - 10}px) scale(1)`, opacity: 0.8, offset: 0.25 },
        { transform: `translate(${x - s / 2 + rnd(-40, 40)}px,${y - s / 2 - rnd(40, 80)}px) scale(2.2)`, opacity: 0 }
      ], { duration: rnd(900, 1600), delay: (o.delay || 0) + i * 60, easing: 'ease-out', fill: 'both' }), d);
    }
  }

  // Bannière de course qui file à travers l'écran (italique, bandes de couleur).
  function banner(text, color, o) {
    o = o || {};
    const c = color || '#ffd23f';
    const d = el(`<div style="font:italic 900 clamp(22px,5.4vw,46px)/1.05 'Saira Condensed','Arial Narrow',sans-serif;letter-spacing:.04em;text-transform:uppercase;color:${c};
      text-shadow:0 3px 0 #1a0f08,0 0 24px ${c}88;white-space:nowrap;padding:10px 34px;border-radius:6px;transform:skewX(-10deg);
      background:linear-gradient(90deg,#0000,#140d0ae0 14%,#140d0ae0 86%,#0000);border-top:4px solid ${c};border-bottom:4px solid #e63b2e">${text}</div>`,
      `left:50%;top:${o.top || 30}%`);
    done(d.animate([
      { transform: 'translate(-160%,0)', opacity: 0 },
      { transform: 'translate(-50%,0)', opacity: 1, offset: 0.16 },
      { transform: 'translate(-48%,0)', opacity: 1, offset: 0.82 },
      { transform: 'translate(80%,0)', opacity: 0 }
    ], { duration: reduced() ? 900 : (o.dur || 1600), easing: 'cubic-bezier(.3,.8,.4,1)', fill: 'both' }), d);
  }

  // Petit texte qui monte au-dessus d'un rectangle.
  function float(r, text, color) {
    if (!r) return;
    const [x, y] = center(r);
    const d = el(`<div style="font:italic 800 18px/1 'Saira Condensed','Arial Narrow',sans-serif;color:${color || '#ffd23f'};text-shadow:0 2px 4px #000;white-space:nowrap">${text}</div>`, '');
    done(d.animate([
      { transform: `translate(${x}px,${y}px) translate(-50%,0)`, opacity: 0 },
      { transform: `translate(${x}px,${y - 14}px) translate(-50%,0)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${x}px,${y - 54}px) translate(-50%,0)`, opacity: 0 }
    ], { duration: reduced() ? 700 : 1600, easing: 'ease-out', fill: 'both' }), d);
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
    node.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${-k}px,${k / 3}px)` }, { transform: `translate(${k}px,${-k / 3}px)` }, { transform: `translate(${-k / 2}px,0)` }, { transform: 'translate(0,0)' }],
      { duration: 380, easing: 'ease-out' });
  }

  // Pluie de confettis et de petits drapeaux à damier (victoire), ou de poussière (défaite).
  const FLAG = '<svg viewBox="0 0 20 16" width="100%" height="100%"><rect x="0" y="0" width="1.6" height="16" fill="#ddd"/><g><rect x="1.6" y="1" width="18" height="11" fill="#fff"/>'
    + [0, 1, 2, 3, 4, 5].map(c => [0, 1, 2].map(r => (c + r) % 2 ? '' : `<rect x="${1.6 + c * 3}" y="${1 + r * 3.67}" width="3" height="3.67" fill="#111"/>`).join('')).join('') + '</g></svg>';
  function confetti(n, o) {
    o = o || {};
    const k = reduced() ? Math.min(10, n) : n;
    const colors = o.colors || ['#ffd23f', '#e63b2e', '#2f7de1', '#ffffff', '#36c46b'];
    const W = root.innerWidth, H = root.innerHeight;
    for (let i = 0; i < k; i++) {
      const flag = !o.dust && i % 6 === 0;
      const s = o.dust ? rnd(3, 6) : flag ? rnd(20, 28) : rnd(6, 11);
      const d = el(flag ? FLAG : '', `width:${s}px;height:${flag ? s * 0.8 : o.dust ? s : s * 0.5}px;${flag ? '' : `border-radius:${o.dust ? '50%' : '1px'};background:${colors[i % colors.length]}`}`);
      const x = rnd(0, W), drift = rnd(-140, 140), r0 = rnd(0, 360);
      done(d.animate([
        { transform: `translate(${x}px,-30px) rotate(${r0}deg)`, opacity: 0 },
        { transform: `translate(${x + drift / 2}px,${H * 0.4}px) rotate(${r0 + 260}deg)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${x + drift}px,${H + 30}px) rotate(${r0 + 620}deg)`, opacity: 0.85 }
      ], { duration: rnd(2400, 4400), delay: rnd(0, 1300), easing: 'linear', fill: 'both' }), d);
    }
  }

  // Coupe dorée au-dessus du vainqueur.
  function trophy(r) {
    if (!r) return;
    const [x] = center(r);
    const y = r.top;
    const s = 84;
    const d = el(`<svg viewBox="0 0 60 60" width="${s}" height="${s}"><path d="M16 8h28v10a14 14 0 0 1-28 0z" fill="#ffd23f" stroke="#8a5a10" stroke-width="2"/><path d="M16 12H8a8 8 0 0 0 9 10M44 12h8a8 8 0 0 1-9 10" fill="none" stroke="#ffd23f" stroke-width="3"/><rect x="27" y="31" width="6" height="10" fill="#e0a92a"/><rect x="19" y="41" width="22" height="7" rx="2" fill="#2a1a10" stroke="#ffd23f" stroke-width="2"/><path d="M24 14l3 6 6 1-4 4 1 6-6-3" fill="#fff6" /></svg>`,
      'filter:drop-shadow(0 0 14px #ffd23f)');
    done(d.animate([
      { transform: `translate(${x - s / 2}px,${y - 10}px) scale(.4)`, opacity: 0 },
      { transform: `translate(${x - s / 2}px,${y - 84}px) scale(1)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${x - s / 2}px,${y - 88}px) scale(1)`, opacity: 1, offset: 0.85 },
      { transform: `translate(${x - s / 2}px,${y - 104}px) scale(1)`, opacity: 0 }
    ], { duration: reduced() ? 900 : 3200, easing: 'ease-out', fill: 'both' }), d);
  }

  root.GroupeBFX = { fly, gravel, smoke, banner, float, glow, shake, confetti, trophy };
})(window);
