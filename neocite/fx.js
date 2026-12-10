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
    // Traînée lumineuse : quelques pixels laissés derrière le pion à chaque case.
    for (let i = 1; i <= n; i++) setTimeout(() => {
      if (o.onStep) o.onStep(i);
      const [x, y] = center(rects[i - 1]);
      for (let j = 0; j < 3; j++) {
        const s = rnd(3, 6), t = el('', `width:${s}px;height:${s}px;border-radius:50%;background:${color};box-shadow:0 0 8px ${color}`);
        done(t.animate([
          { transform: `translate(${x + rnd(-6, 6)}px,${y + rnd(-6, 6)}px) scale(1)`, opacity: 0.9 },
          { transform: `translate(${x + rnd(-10, 10)}px,${y + rnd(-4, 14)}px) scale(.2)`, opacity: 0 }
        ], { duration: rnd(400, 700), easing: 'ease-out' }), t);
      }
    }, (o.delay || 0) + i * step);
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

  // Pièces de crédit qui volent d'un point à un autre en arc.
  function coins(from, to, color, o) {
    if (!from || !to) return;
    o = o || {};
    const n = reduced() ? 1 : Math.max(3, Math.min(o.n || 8, 14));
    const [x0, y0] = center(from), [x1, y1] = center(to);
    for (let i = 0; i < n; i++) {
      const s = 14;
      const d = el(`<svg width="${s}" height="${s}" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.5" fill="#ffe03d" stroke="#b8860b" stroke-width="1.5"/><path d="M12.6 7.2a3.6 3.6 0 1 0 0 5.6M7 9h4.5M7 11h4.5" fill="none" stroke="#7a4b00" stroke-width="1.6"/></svg>`, `filter:drop-shadow(0 0 6px ${color || '#ffe03d'})`);
      const mx = (x0 + x1) / 2 + rnd(-60, 60), my = Math.min(y0, y1) - rnd(40, 110);
      const T = (x, y, r, sc) => `translate(${x - s / 2}px,${y - s / 2}px) rotate(${r}deg) scale(${sc})`;
      done(d.animate([
        { transform: T(x0 + rnd(-8, 8), y0 + rnd(-8, 8), 0, 0.5), opacity: 0 },
        { transform: T(x0, y0, 30, 1), opacity: 1, offset: 0.1 },
        { transform: T(mx, my, 200, 1.2), opacity: 1, offset: 0.5 },
        { transform: T(x1 + rnd(-6, 6), y1 + rnd(-6, 6), 360, 0.8), opacity: 0.9 }
      ], { duration: reduced() ? 300 : rnd(650, 900), delay: (o.delay || 0) + i * 55, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'backwards' }), d);
    }
  }

  // Bannière néon qui traverse une zone (« QUARTIER COMPLET », « À VOUS »).
  function banner(rect, text, color, o) {
    if (!rect) return;
    o = o || {};
    const [cx, cy] = center(rect);
    const fs = o.size || Math.max(18, Math.min(42, rect.width / 12));
    const d = el(`<div style="font:900 ${fs}px/1 Orbitron,sans-serif;letter-spacing:.14em;color:#fff;text-shadow:0 0 8px ${color},0 0 22px ${color},0 0 44px ${color};white-space:nowrap;padding:${fs * 0.35}px ${fs}px;background:linear-gradient(90deg,transparent,#0b0614dd 18%,#0b0614dd 82%,transparent);border-top:2px solid ${color};border-bottom:2px solid ${color};box-shadow:0 0 24px ${color}66">${text}</div>`);
    const w = d.offsetWidth, h = d.offsetHeight;
    const x = cx - w / 2, y = cy - h / 2 + (o.dy || 0);
    if (reduced()) return done(d.animate([{ transform: `translate(${x}px,${y}px)`, opacity: 1 }, { transform: `translate(${x}px,${y}px)`, opacity: 0 }], { duration: 1200, delay: o.delay || 0, fill: 'backwards' }), d);
    return done(d.animate([
      { transform: `translate(${x - 120}px,${y}px) skewX(-20deg) scaleX(.6)`, opacity: 0 },
      { transform: `translate(${x}px,${y}px) skewX(-8deg) scaleX(1.05)`, opacity: 1, offset: 0.15 },
      { transform: `translate(${x + 10}px,${y}px) skewX(0) scaleX(1)`, opacity: 1, offset: 0.75 },
      { transform: `translate(${x + 140}px,${y}px) skewX(20deg) scaleX(.6)`, opacity: 0 }
    ], { duration: o.dur || 1500, delay: o.delay || 0, easing: 'ease-in-out', fill: 'backwards' }), d);
  }

  // Faisceau vertical qui jaillit d'une case (tour construite).
  function beam(rect, color, o) {
    if (!rect || reduced()) return;
    o = o || {};
    const [cx] = center(rect), w = Math.max(10, rect.width * 0.35);
    const d = el('', `width:${w}px;height:${rect.top + rect.height / 2}px;background:linear-gradient(to top,${color},${color}00);filter:blur(2px);transform-origin:bottom`);
    done(d.animate([
      { transform: `translate(${cx - w / 2}px,0) scaleY(0)`, opacity: 0.9 },
      { transform: `translate(${cx - w / 2}px,0) scaleY(1)`, opacity: 0.9, offset: 0.3 },
      { transform: `translate(${cx - w / 2}px,0) scaleY(1)`, opacity: 0 }
    ], { duration: 1300, delay: o.delay || 0, easing: 'ease-out', fill: 'backwards' }), d);
  }

  // Barreaux laser qui se referment sur une case (Isolement).
  function bars(rect, o) {
    if (!rect) return;
    o = o || {};
    const n = 5, gap = rect.width / (n + 1);
    for (let i = 1; i <= n; i++) {
      const d = el('', `width:3px;height:${rect.height}px;background:#ff3b3b;box-shadow:0 0 10px #ff3b3b,0 0 3px #fff`);
      done(d.animate([
        { transform: `translate(${rect.left + gap * i}px,${rect.top - rect.height}px)`, opacity: 0 },
        { transform: `translate(${rect.left + gap * i}px,${rect.top}px)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${rect.left + gap * i}px,${rect.top}px)`, opacity: 1, offset: 0.8 },
        { transform: `translate(${rect.left + gap * i}px,${rect.top}px)`, opacity: 0 }
      ], { duration: reduced() ? 500 : 1400, delay: (o.delay || 0) + i * 40, easing: 'cubic-bezier(.5,1.6,.5,1)', fill: 'backwards' }), d);
    }
  }

  // Une lumière fait le tour du plateau (passage par l'Uplink).
  function sweep(rect, color, o) {
    if (!rect || reduced()) return;
    o = o || {};
    const s = 26, { left: l, top: t, width: w, height: h } = rect;
    const d = el('', `width:${s}px;height:${s}px;border-radius:50%;background:radial-gradient(circle,#fff,${color} 40%,${color}00 70%)`);
    const P = (x, y) => `translate(${x - s / 2}px,${y - s / 2}px)`;
    done(d.animate([
      { transform: P(l + w, t + h), offset: 0 }, { transform: P(l, t + h), offset: 0.25 }, { transform: P(l, t), offset: 0.5 },
      { transform: P(l + w, t), offset: 0.75 }, { transform: P(l + w, t + h), offset: 1 }
    ], { duration: o.dur || 1100, delay: o.delay || 0, easing: 'linear', fill: 'backwards' }), d);
  }

  // Fait clignoter une liste d'éléments (cases d'un quartier, cases perdues à la faillite).
  function flicker(els, color, o) {
    o = o || {};
    els.forEach((e, i) => {
      if (!e) return;
      e.animate(reduced() ? [{ filter: 'brightness(1.6)' }, { filter: 'none' }] : [
        { filter: 'none', boxShadow: 'none' },
        { filter: 'brightness(1.8)', boxShadow: `0 0 0 2px ${color},0 0 20px ${color}`, offset: 0.2 },
        { filter: 'brightness(.6)', offset: 0.35 },
        { filter: 'brightness(1.8)', boxShadow: `0 0 0 2px ${color},0 0 20px ${color}`, offset: 0.5 },
        { filter: 'none', boxShadow: 'none' }
      ], { duration: o.dur || 1100, delay: (o.delay || 0) + i * (o.stagger || 90), easing: 'ease-out', fill: 'backwards' });
    });
  }

  // Compteur qui défile d'une valeur à l'autre.
  function count(node, from, to, o) {
    if (!node || from === to) return;
    o = o || {};
    const dur = reduced() ? 1 : (o.dur || 700), t0 = performance.now() + (o.delay || 0), fmt = o.fmt || (n => String(n));
    node.textContent = fmt(from);
    node.style.color = to > from ? '#7dff9a' : '#ff6b6b';
    const tick = now => {
      const k = Math.max(0, Math.min(1, (now - t0) / dur));
      node.textContent = fmt(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(tick); else node.style.color = '';
    };
    requestAnimationFrame(tick);
  }

  root.NeociteFX = { walk, warp, float, burst, ring, glitch, shake, pop, rain, coins, banner, beam, bars, sweep, flicker, count, reduced };
})(window);
