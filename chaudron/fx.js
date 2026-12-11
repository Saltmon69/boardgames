/* Chaudron : effets visuels (cartes qui volent, fumée colorée, étincelles, cercles magiques, bannières).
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

  /* Une carte vole de from à to (rectangles), en arc, en tournant un peu.
     html : contenu de la carte ; o.back : face de dos à montrer au départ (retournement en vol). */
  function fly(from, to, html, o) {
    o = o || {};
    if (!from || !to) return wait(0);
    const w = to.width, h = to.height;
    const d = el('', `width:${w}px;height:${h}px;perspective:600px;z-index:2`);
    d.style.setProperty('--cw', w + 'px');
    const inner = doc.createElement('div');
    inner.style.cssText = 'position:absolute;inset:0;transform-style:preserve-3d';
    const face = doc.createElement('div'); face.className = 'fxface'; face.innerHTML = html;
    face.style.cssText = 'position:absolute;inset:0;backface-visibility:hidden';
    inner.appendChild(face);
    if (o.back) {
      const bk = doc.createElement('div'); bk.innerHTML = o.back;
      bk.style.cssText = 'position:absolute;inset:0;backface-visibility:hidden;transform:rotateY(180deg)';
      inner.appendChild(bk);
    }
    d.appendChild(inner);
    const [x0, y0] = center(from), [x1, y1] = center(to);
    const s0 = from.width / w;
    const lift = o.lift === undefined ? Math.min(140, 40 + Math.hypot(x1 - x0, y1 - y0) * 0.25) : o.lift;
    const rot = o.rot === undefined ? rnd(-14, 14) : o.rot;
    const T = (x, y, s, r) => `translate(${x - w / 2}px,${y - h / 2}px) scale(${s}) rotate(${r}deg)`;
    const dur = reduced() ? 120 : (o.dur || 520);
    const a = d.animate([
      { transform: T(x0, y0, s0, 0), offset: 0 },
      { transform: T((x0 + x1) / 2, Math.min(y0, y1) - lift, (s0 + 1) / 2 * 1.15, rot), offset: 0.5 },
      { transform: T(x1, y1, 1, 0), offset: 1 }
    ], { duration: dur, delay: o.delay || 0, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'both' });
    if (o.back) inner.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(180deg)', offset: 0.25 }, { transform: 'rotateY(0deg)' }],
      { duration: dur, delay: o.delay || 0, easing: 'ease-in-out', fill: 'both' });
    if (o.glow) d.animate([{ filter: 'drop-shadow(0 0 0 transparent)' }, { filter: `drop-shadow(0 0 16px ${o.glow})` }, { filter: 'drop-shadow(0 0 0 transparent)' }],
      { duration: dur, delay: o.delay || 0, fill: 'both' });
    // Traînée d'étincelles le long du trajet.
    if (!reduced() && o.trail) {
      const n = 8;
      for (let i = 1; i < n; i++) setTimeout(() => {
        const p = i / n, x = x0 + (x1 - x0) * p, y = y0 + (y1 - y0) * p - lift * 4 * p * (1 - p);
        spark(x, y, o.trail);
      }, (o.delay || 0) + dur * i / n);
    }
    return new Promise(res => { a.onfinish = a.oncancel = () => { d.remove(); res(); }; });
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

  // Gerbe d'étincelles autour d'un rectangle.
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

  // Volutes de fumée colorée qui montent d'un rectangle (colonne distillée, chaudron).
  function smoke(r, colors, o) {
    o = o || {};
    if (!r) return;
    colors = [].concat(colors);
    const n = reduced() ? 3 : (o.n || 16);
    for (let i = 0; i < n; i++) {
      const s = rnd(26, 60) * (o.scale || 1), c = colors[i % colors.length];
      const x = r.left + rnd(0, r.width) - s / 2, y = r.top + rnd(r.height * 0.3, r.height) - s / 2;
      const p = el('', `width:${s}px;height:${s}px;border-radius:50%;background:radial-gradient(circle,${c} 0,${c}88 35%,transparent 70%);filter:blur(3px);mix-blend-mode:screen`);
      const rise = rnd(80, 190) * (o.rise || 1);
      done(p.animate([
        { transform: `translate(${x}px,${y}px) scale(.4)`, opacity: 0 },
        { transform: `translate(${x + rnd(-15, 15)}px,${y - rise * 0.3}px) scale(1)`, opacity: 0.9, offset: 0.25 },
        { transform: `translate(${x + rnd(-40, 40)}px,${y - rise}px) scale(${rnd(1.6, 2.6)})`, opacity: 0 }
      ], { duration: reduced() ? 300 : rnd(1100, 1900), delay: (o.delay || 0) + rnd(0, 350), easing: 'ease-out', fill: 'both' }), p);
    }
  }

  // Bulles qui montent (depuis le chaudron).
  function bubbles(r, color, n, o) {
    o = o || {};
    if (!r || reduced()) return;
    for (let i = 0; i < n; i++) {
      const s = rnd(5, 13);
      const x = r.left + rnd(r.width * 0.2, r.width * 0.8), y = r.top + r.height * rnd(0.3, 0.6);
      const b = el('', `width:${s}px;height:${s}px;border-radius:50%;border:1.5px solid ${color};background:radial-gradient(circle at 30% 30%,#ffffffaa 0,transparent 40%),${color}33`);
      done(b.animate([
        { transform: `translate(${x}px,${y}px) scale(.3)`, opacity: 0 },
        { transform: `translate(${x + rnd(-8, 8)}px,${y - 20}px) scale(1)`, opacity: 1, offset: 0.2 },
        { transform: `translate(${x + rnd(-20, 20)}px,${y - rnd(50, 110)}px) scale(1.2)`, opacity: 0 }
      ], { duration: rnd(700, 1300), delay: (o.delay || 0) + rnd(0, 500), easing: 'ease-out', fill: 'both' }), b);
    }
  }

  // Cercle magique runique qui s'étend autour d'un élément.
  function ring(r, color, o) {
    o = o || {};
    if (!r) return;
    const [cx, cy] = center(r);
    const s = Math.max(r.width, r.height) * (o.k || 0.9);
    const d = el(`<svg viewBox="0 0 100 100" width="100%" height="100%"><circle cx="50" cy="50" r="46" fill="none" stroke="${color}" stroke-width="1.6"/><circle cx="50" cy="50" r="38" fill="none" stroke="${color}" stroke-width=".8" stroke-dasharray="3 5"/><g fill="${color}">${Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return `<circle cx="${50 + 42 * Math.cos(a)}" cy="${50 + 42 * Math.sin(a)}" r="1.6"/>`; }).join('')}</g></svg>`,
      `width:${s}px;height:${s}px;filter:drop-shadow(0 0 6px ${color})`);
    return done(d.animate([
      { transform: `translate(${cx - s / 2}px,${cy - s / 2}px) scale(.6) rotate(0deg)`, opacity: 0 },
      { transform: `translate(${cx - s / 2}px,${cy - s / 2}px) scale(1) rotate(60deg)`, opacity: 0.9, offset: 0.35 },
      { transform: `translate(${cx - s / 2}px,${cy - s / 2}px) scale(1.25) rotate(120deg)`, opacity: 0 }
    ], { duration: reduced() ? 200 : (o.dur || 1100), delay: o.delay || 0, easing: 'ease-out', fill: 'both' }), d);
  }

  // Grand texte au centre de l'écran.
  function banner(text, color, o) {
    o = o || {};
    const d = el('', `left:50%;top:${o.top || 38}%;transform:translate(-50%,-50%);font:800 clamp(28px,6vw,56px)/1 Cinzel,Georgia,serif;color:${color};white-space:nowrap;letter-spacing:.04em;text-shadow:0 0 18px ${color},0 0 2px #000,0 4px 0 #0008`);
    d.textContent = text;
    return done(d.animate([
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0, filter: 'blur(8px)' },
      { transform: 'translate(-50%,-50%) scale(1.08)', opacity: 1, filter: 'blur(0)', offset: 0.18 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.75 },
      { transform: 'translate(-50%,-60%) scale(1.04)', opacity: 0, filter: 'blur(4px)' }
    ], { duration: reduced() ? 900 : (o.dur || 1700), delay: o.delay || 0, easing: 'ease-out', fill: 'both' }), d);
  }

  // Pluie d'étoiles et de bulles (victoire).
  function celebrate(n, colors) {
    const W = root.innerWidth, H = root.innerHeight;
    const k = reduced() ? 12 : n;
    for (let i = 0; i < k; i++) {
      const c = colors[i % colors.length], s = rnd(6, 16), star = Math.random() < 0.6;
      const p = el(star ? `<svg viewBox="0 0 20 20" width="${s}" height="${s}"><path d="M10 0l2.4 7.6L20 10l-7.6 2.4L10 20l-2.4-7.6L0 10l7.6-2.4z" fill="${c}"/></svg>` : '',
        star ? `filter:drop-shadow(0 0 6px ${c})` : `width:${s}px;height:${s}px;border-radius:50%;border:2px solid ${c};box-shadow:0 0 10px ${c}`);
      const x = rnd(0, W), y0 = H + 20, y1 = rnd(-40, H * 0.4);
      done(p.animate([
        { transform: `translate(${x}px,${y0}px) rotate(0deg)`, opacity: 0 },
        { transform: `translate(${x + rnd(-40, 40)}px,${(y0 + y1) / 2}px) rotate(${rnd(-180, 180)}deg)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${x + rnd(-80, 80)}px,${y1}px) rotate(${rnd(-360, 360)}deg)`, opacity: 0 }
      ], { duration: rnd(1600, 3200), delay: rnd(0, 900), easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'both' }), p);
    }
  }

  // Secousse d'un élément de la page.
  function shake(node, amp) {
    if (!node || reduced()) return;
    const a = amp || 6;
    node.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-a}px) rotate(-1deg)` }, { transform: `translateX(${a}px) rotate(1deg)` },
      { transform: `translateX(${-a / 2}px)` }, { transform: 'translateX(0)' }], { duration: 420, easing: 'ease-out' });
  }

  // Compteur qui défile de a à b dans un élément.
  function count(node, a, b, ms, onTick) {
    if (!node) return;
    if (reduced() || a === b) { node.textContent = b; return; }
    const t0 = performance.now();
    let lastV = a;
    const step = now => {
      const p = Math.min(1, (now - t0) / ms), v = Math.round(a + (b - a) * (1 - Math.pow(1 - p, 3)));
      if (v !== lastV) { lastV = v; node.textContent = v; if (onTick) onTick(v); }
      if (p < 1) requestAnimationFrame(step);
    };
    node.textContent = a;
    requestAnimationFrame(step);
  }

  root.ChaudronFX = { fly, spark, sparkles, smoke, bubbles, ring, banner, celebrate, shake, count, reduced, wait };
})(window);
