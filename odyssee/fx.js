/* Odyssée : effets visuels (cartes qui volent, gouttes de peinture, bannières de papier,
   textes qui montent, éclaboussures, pluie de confettis de peinture, couronne de laurier au-dessus du vainqueur).
   Tout se passe dans un calque au-dessus de la page, sans clic possible.
   Avec « réduire les animations » activé sur l'appareil, seuls des effets très courts restent.
   window.OdysseeFX.fly / sparkles / banner / float / glow / shake / splash / confetti / laurel */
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
  const PAINT = ['#3557c4', '#e2552f', '#e0a42b', '#2f8f6f', '#d9578c', '#7a4bb0'];
  function el(html, css) {
    const d = doc.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;will-change:transform,opacity;' + (css || '');
    d.innerHTML = html || '';
    L().appendChild(d);
    return d;
  }
  function done(a, d) { a.onfinish = a.oncancel = () => d.remove(); return a; }

  // Un élément (copie du HTML donné) vole d'un rectangle à un autre, en se soulevant un peu.
  function fly(html, from, to, o) {
    o = o || {};
    if (!from || !to) return Promise.resolve();
    const w = o.w || to.width || 60, h = o.h || to.height || 80;
    const d = el(html, `width:${w}px;height:${h}px;filter:drop-shadow(0 10px 14px #0005)`);
    const [x0, y0] = center(from), [x1, y1] = center(to);
    const s0 = o.s0 || Math.max(0.3, Math.min(1.3, from.width / w));
    const s1 = o.s1 || 1;
    const lift = o.lift === undefined ? rnd(30, 70) : o.lift;
    const rot = o.rot === undefined ? rnd(-12, 12) : o.rot;
    const T = (x, y, r, s) => `translate(${x - w / 2}px,${y - h / 2}px) rotate(${r}deg) scale(${s})`;
    return new Promise(res => {
      const a = d.animate([
        { transform: T(x0, y0, 0, s0), opacity: o.fade ? 0 : 1 },
        { transform: T((x0 + x1) / 2, Math.min(y0, y1) - lift, rot, Math.max(s0, s1) * 1.1), opacity: 1, offset: 0.5 },
        { transform: T(x1, y1, 0, s1), opacity: o.out ? 0 : 1 }
      ], { duration: reduced() ? 160 : (o.dur || 600), delay: o.delay || 0, easing: 'cubic-bezier(.35,.1,.3,1)', fill: 'both' });
      a.onfinish = a.oncancel = () => { d.remove(); res(); };
    });
  }

  function drop(x, y, color, o) {
    o = o || {};
    const s = o.size || rnd(4, 9);
    const t = el('', `width:${s}px;height:${s}px;border-radius:50% 50% 50% 0;background:${color}`);
    const dx = o.dx === undefined ? rnd(-18, 18) : o.dx, dy = o.dy === undefined ? rnd(-30, 6) : o.dy;
    return done(t.animate([
      { transform: `translate(${x - s / 2}px,${y - s / 2}px) rotate(0) scale(1)`, opacity: 1 },
      { transform: `translate(${x - s / 2 + dx}px,${y - s / 2 + dy}px) rotate(${rnd(-200, 200)}deg) scale(.2)`, opacity: 0 }
    ], { duration: o.dur || rnd(500, 950), delay: o.delay || 0, easing: 'ease-out', fill: 'both' }), t);
  }
  // Gouttes de peinture qui jaillissent d'un rectangle.
  function sparkles(r, colors, n, o) {
    o = o || {};
    if (!r) return;
    colors = [].concat(colors || PAINT);
    const [cx, cy] = center(r);
    const k = reduced() ? Math.min(4, n) : n;
    for (let i = 0; i < k; i++) {
      const a = rnd(0, Math.PI * 2), dist = rnd(16, o.radius || 60);
      drop(cx + rnd(-r.width / 3, r.width / 3), cy + rnd(-r.height / 3, r.height / 3), colors[i % colors.length],
        { dx: Math.cos(a) * dist, dy: Math.sin(a) * dist - 14, delay: (o.delay || 0) + rnd(0, 150) });
    }
  }

  // Éclaboussure de peinture : une tache qui s'étale puis s'efface (sur une case du plateau).
  function splash(r, color) {
    if (!r) return;
    const [x, y] = center(r), s = Math.max(40, r.width * 1.8);
    const blob = `<svg viewBox="0 0 40 40" width="${s}" height="${s}"><path fill="${color}" d="M20 4c4 0 5 4 8 4s6-2 7 2-3 5-1 8 5 4 3 8-6 1-8 4-1 7-6 7-4-4-7-5-7 2-8-2 3-5 2-8-5-4-3-8 6-1 8-4 1-6 5-6z"/></svg>`;
    const d = el(blob, `width:${s}px;height:${s}px;opacity:.55;mix-blend-mode:multiply`);
    const rot = rnd(0, 360);
    done(d.animate([
      { transform: `translate(${x - s / 2}px,${y - s / 2}px) rotate(${rot}deg) scale(.2)`, opacity: 0.7 },
      { transform: `translate(${x - s / 2}px,${y - s / 2}px) rotate(${rot + 20}deg) scale(1)`, opacity: 0.5, offset: 0.3 },
      { transform: `translate(${x - s / 2}px,${y - s / 2}px) rotate(${rot + 30}deg) scale(1.1)`, opacity: 0 }
    ], { duration: reduced() ? 400 : 1300, easing: 'ease-out', fill: 'both' }), d);
  }

  // Bannière de papier qui passe en haut de l'écran.
  function banner(text, color, o) {
    o = o || {};
    const d = el(`<div style="font:700 clamp(22px,5vw,40px)/1.1 Fraunces,Georgia,serif;color:${color || '#2b2530'};white-space:nowrap;
      padding:10px 28px;border-radius:6px;background:#fbf6ec;box-shadow:0 10px 30px #0004,inset 0 0 0 2px ${color || '#2b2530'}33;transform:rotate(-2deg)">${text}</div>`,
      `left:50%;top:${o.top || 30}%`);
    done(d.animate([
      { transform: 'translate(-50%,14px) rotate(-6deg) scale(.85)', opacity: 0 },
      { transform: 'translate(-50%,0) rotate(-2deg) scale(1)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,0) rotate(-2deg) scale(1)', opacity: 1, offset: 0.8 },
      { transform: 'translate(-50%,-12px) rotate(0) scale(1.02)', opacity: 0 }
    ], { duration: reduced() ? 900 : (o.dur || 1500), easing: 'ease-out', fill: 'both' }), d);
  }

  // Petit texte qui monte au-dessus d'un rectangle.
  function float(r, text, color, o) {
    if (!r) return;
    o = o || {};
    const [x, y] = center(r);
    const d = el(`<div style="font:800 17px/1 Nunito,system-ui,sans-serif;color:${color || '#2b2530'};background:#fbf6ecee;padding:4px 9px;border-radius:99px;box-shadow:0 3px 10px #0003;white-space:nowrap">${text}</div>`, '');
    done(d.animate([
      { transform: `translate(${x}px,${y}px) translate(-50%,0) scale(.8)`, opacity: 0 },
      { transform: `translate(${x}px,${y - 16}px) translate(-50%,0) scale(1)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${x}px,${y - 30}px) translate(-50%,0) scale(1)`, opacity: 1, offset: 0.7 },
      { transform: `translate(${x}px,${y - 52}px) translate(-50%,0)`, opacity: 0 }
    ], { duration: reduced() ? 700 : 1700, delay: o.delay || 0, easing: 'ease-out', fill: 'both' }), d);
  }

  // Halo bref sur un élément de la page.
  function glow(node, color) {
    if (!node || !node.animate) return;
    node.animate([{ boxShadow: `0 0 0 0 ${color}00` }, { boxShadow: `0 0 0 4px ${color},0 0 24px ${color}` }, { boxShadow: `0 0 0 0 ${color}00` }],
      { duration: reduced() ? 300 : 1100, easing: 'ease-out' });
  }
  function shake(node, px) {
    if (!node || !node.animate || reduced()) return;
    const k = px || 6;
    node.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-k}px)` }, { transform: `translateX(${k}px)` }, { transform: `translateX(${-k / 2}px)` }, { transform: 'translateX(0)' }],
      { duration: 360, easing: 'ease-out' });
  }

  // Pluie de confettis de peinture et d'étoiles (victoire), ou de feuilles grises (défaite).
  const STAR = c => `<svg viewBox="0 0 20 20" width="100%" height="100%"><path fill="${c}" d="M10 1l2.6 5.6 6.1.7-4.5 4.2 1.2 6L10 14.6 4.6 17.5l1.2-6L1.3 7.3l6.1-.7z"/></svg>`;
  function confetti(n, o) {
    o = o || {};
    const k = reduced() ? Math.min(10, n) : n;
    const colors = o.colors || PAINT;
    const W = root.innerWidth, H = root.innerHeight;
    for (let i = 0; i < k; i++) {
      const star = !o.dull && i % 4 === 0;
      const s = star ? rnd(14, 22) : rnd(7, 14);
      const c = colors[i % colors.length];
      const d = el(star ? STAR(c) : '', `width:${s}px;height:${star ? s : s * 0.6}px;${star ? '' : `border-radius:${o.dull ? '50%' : '2px'};background:${c}`}`);
      const x = rnd(0, W), drift = rnd(-120, 120), r0 = rnd(0, 360);
      done(d.animate([
        { transform: `translate(${x}px,-30px) rotate(${r0}deg)`, opacity: 0 },
        { transform: `translate(${x + drift / 2}px,${H * 0.4}px) rotate(${r0 + 200}deg)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${x + drift}px,${H + 30}px) rotate(${r0 + 520}deg)`, opacity: 0.8 }
      ], { duration: rnd(2400, 4400), delay: rnd(0, 1400), easing: 'linear', fill: 'both' }), d);
    }
  }

  // Couronne de laurier au-dessus du vainqueur.
  function laurel(r) {
    if (!r) return;
    const [x] = center(r);
    const y = r.top, s = 110;
    const leaves = side => Array.from({ length: 6 }, (_, k) => {
      const a = (side ? 1 : -1) * (20 + k * 22), cx = 55 + Math.sin(a * Math.PI / 180) * 34, cy = 46 - Math.cos(a * Math.PI / 180) * 30;
      return `<ellipse cx="${cx}" cy="${cy}" rx="4" ry="9" transform="rotate(${a + (side ? 60 : -60)} ${cx} ${cy})"/>`;
    }).join('');
    const d = el(`<svg viewBox="0 0 110 70" width="${s}" height="${s * 70 / 110}"><g fill="#2f8f6f">${leaves(0)}${leaves(1)}</g><path d="M46 62l9-6 9 6" stroke="#e0a42b" stroke-width="4" fill="none" stroke-linecap="round"/>${STAR('#e0a42b').replace('<svg viewBox="0 0 20 20" width="100%" height="100%">', '<svg x="43" y="14" width="24" height="24" viewBox="0 0 20 20">')}</svg>`,
      'filter:drop-shadow(0 4px 10px #0004)');
    done(d.animate([
      { transform: `translate(${x - s / 2}px,${y - 10}px) scale(.4)`, opacity: 0 },
      { transform: `translate(${x - s / 2}px,${y - 70}px) scale(1)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${x - s / 2}px,${y - 74}px) scale(1)`, opacity: 1, offset: 0.85 },
      { transform: `translate(${x - s / 2}px,${y - 90}px) scale(1)`, opacity: 0 }
    ], { duration: reduced() ? 900 : 3200, easing: 'ease-out', fill: 'both' }), d);
  }

  root.OdysseeFX = { fly, sparkles, banner, float, glow, shake, splash, confetti, laurel, PAINT };
})(window);
