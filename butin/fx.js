/* Butin : effets visuels (pièces d'or qui volent, éclaboussures, fumée de canon,
   tentacules du Kraken, bannières, pluie de doublons).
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

  const COIN = s => `<svg viewBox="0 0 20 20" width="${s}" height="${s}"><circle cx="10" cy="10" r="9" fill="#e8b04a" stroke="#8a5a14" stroke-width="1.4"/><circle cx="10" cy="10" r="6" fill="none" stroke="#fff3c4" stroke-width="1" opacity=".7"/><path d="M8 6.5h3.2a1.8 1.8 0 0 1 0 3.5H8.6a1.8 1.8 0 0 0 0 3.5H12M10 5v10" stroke="#8a5a14" stroke-width="1.2" fill="none"/></svg>`;

  // Une pièce file de (x0,y0) à (x1,y1) en arc, en tournant sur elle-même.
  function coinTo(x0, y0, x1, y1, o) {
    o = o || {};
    const s = o.size || rnd(14, 22);
    const d = el(COIN(s), `width:${s}px;height:${s}px;filter:drop-shadow(0 0 6px #ffd36a)`);
    const lift = o.lift === undefined ? rnd(40, 120) : o.lift;
    const dur = reduced() ? 150 : (o.dur || rnd(600, 900));
    const T = (x, y, sx) => `translate(${x - s / 2}px,${y - s / 2}px) scaleX(${sx})`;
    return new Promise(res => {
      const a = d.animate([
        { transform: T(x0, y0, 1), opacity: 0 },
        { transform: T((x0 + x1) / 2 + rnd(-30, 30), Math.min(y0, y1) - lift, -1), opacity: 1, offset: 0.5 },
        { transform: T(x1, y1, 1), opacity: 0.9 }
      ], { duration: dur, delay: o.delay || 0, easing: 'cubic-bezier(.4,.1,.4,1)', fill: 'both' });
      a.onfinish = a.oncancel = () => { d.remove(); res(); };
    });
  }
  // Une poignée de pièces d'un rectangle à un autre.
  function coins(from, to, n, o) {
    o = o || {};
    if (!from || !to) return wait(0);
    const k = reduced() ? Math.min(2, n) : n;
    const [x0, y0] = center(from), [x1, y1] = center(to);
    const ps = [];
    for (let i = 0; i < k; i++) ps.push(coinTo(x0 + rnd(-from.width / 3, from.width / 3), y0 + rnd(-10, 10), x1 + rnd(-6, 6), y1 + rnd(-4, 4), { delay: (o.delay || 0) + i * (o.gap || 45) }));
    return Promise.all(ps);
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

  // Fumée grise (canon, choc des dés).
  function smoke(r, o) {
    o = o || {};
    if (!r) return;
    const n = reduced() ? 2 : (o.n || 10);
    for (let i = 0; i < n; i++) {
      const s = rnd(30, 70) * (o.scale || 1), c = o.color || '#d8d0c4';
      const x = r.left + rnd(0, r.width) - s / 2, y = r.top + rnd(0, r.height) - s / 2;
      const p = el('', `width:${s}px;height:${s}px;border-radius:50%;background:radial-gradient(circle,${c}cc 0,${c}55 40%,transparent 70%);filter:blur(4px)`);
      done(p.animate([
        { transform: `translate(${x}px,${y}px) scale(.3)`, opacity: 0 },
        { transform: `translate(${x + rnd(-20, 20)}px,${y - 20}px) scale(1)`, opacity: 0.8, offset: 0.2 },
        { transform: `translate(${x + rnd(-60, 60)}px,${y - rnd(60, 140)}px) scale(${rnd(1.8, 2.8)})`, opacity: 0 }
      ], { duration: reduced() ? 300 : rnd(1100, 1800), delay: (o.delay || 0) + rnd(0, 200), easing: 'ease-out', fill: 'both' }), p);
    }
  }

  // Gouttes d'eau qui giclent (vague, Kraken).
  function splash(r, n, o) {
    o = o || {};
    if (!r || reduced()) return;
    const [cx, cy] = center(r);
    for (let i = 0; i < n; i++) {
      const s = rnd(4, 10), a = rnd(-Math.PI * 0.95, -Math.PI * 0.05), dist = rnd(50, o.radius || 160);
      const d = el('', `width:${s}px;height:${s * 1.3}px;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;background:radial-gradient(circle at 30% 30%,#e6fbff,#4fb8d8 60%,#1d6f8f)`);
      const x = cx + rnd(-r.width / 2, r.width / 2), y = cy + rnd(-10, r.height / 3);
      done(d.animate([
        { transform: `translate(${x}px,${y}px) scale(1)`, opacity: 1 },
        { transform: `translate(${x + Math.cos(a) * dist * 0.6}px,${y + Math.sin(a) * dist}px) scale(1)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${x + Math.cos(a) * dist}px,${y + Math.sin(a) * dist * 0.4 + 120}px) scale(.5)`, opacity: 0 }
      ], { duration: rnd(800, 1200), delay: (o.delay || 0) + rnd(0, 150), easing: 'cubic-bezier(.2,.6,.5,1)', fill: 'both' }), d);
    }
  }

  // Les tentacules du Kraken surgissent du bas de l'écran puis replongent.
  function kraken() {
    const W = root.innerWidth, H = root.innerHeight;
    if (reduced()) return banner('KRAKEN !', '#5fe0c8');
    const n = W < 600 ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const h = H * rnd(0.45, 0.7), w = h * 0.28, flip = i % 2 ? -1 : 1;
      const svg = `<svg viewBox="0 0 60 220" width="${w}" height="${h}" style="transform:scaleX(${flip})"><defs><linearGradient id="tk${i}" x1="0" x2="1"><stop offset="0" stop-color="#1f5d57"/><stop offset=".5" stop-color="#2f8f7f"/><stop offset="1" stop-color="#174a45"/></linearGradient></defs><path d="M22 220C10 170 4 130 18 92 30 60 50 52 46 30 43 14 30 10 26 18 22 26 34 30 36 22" fill="none" stroke="url(#tk${i})" stroke-width="18" stroke-linecap="round"/><g fill="#bfeee2">${[200, 176, 152, 128, 104, 82].map((y, j) => `<circle cx="${(16 + j * 2.2).toFixed(1)}" cy="${y}" r="${(4 - j * 0.45).toFixed(1)}"/>`).join('')}</g></svg>`;
      const x = (W / (n + 1)) * (i + 1) - w / 2 + rnd(-30, 30);
      const d = el(svg, `width:${w}px;height:${h}px;transform-origin:50% 100%;filter:drop-shadow(0 0 14px #2fe0c088)`);
      const sway = rnd(8, 16) * flip;
      done(d.animate([
        { transform: `translate(${x}px,${H}px) rotate(0deg)` },
        { transform: `translate(${x}px,${H - h * 0.95}px) rotate(${sway}deg)`, offset: 0.3 },
        { transform: `translate(${x}px,${H - h * 0.9}px) rotate(${-sway}deg)`, offset: 0.6 },
        { transform: `translate(${x}px,${H - h * 0.95}px) rotate(${sway / 2}deg)`, offset: 0.75 },
        { transform: `translate(${x}px,${H + 10}px) rotate(0deg)` }
      ], { duration: 2600, delay: i * 120, easing: 'ease-in-out', fill: 'both' }), d);
      setTimeout(() => splash({ left: x, top: H - 30, width: w, height: 30 }, 10), i * 120 + 200);
    }
    return banner('KRAKEN !', '#5fe0c8', { dur: 2200, top: 32 });
  }

  // Grand texte au centre de l'écran.
  function banner(text, color, o) {
    o = o || {};
    const d = el('', `left:50%;top:${o.top || 38}%;transform:translate(-50%,-50%);font:400 clamp(30px,7vw,64px)/1 'Pirata One',Georgia,serif;color:${color};white-space:nowrap;letter-spacing:.03em;text-shadow:0 0 18px ${color}88,0 3px 0 #2a1608,0 6px 14px #000c`);
    d.textContent = text;
    return done(d.animate([
      { transform: 'translate(-50%,-50%) scale(.4) rotate(-6deg)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1.1) rotate(2deg)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,-50%) scale(1) rotate(0deg)', opacity: 1, offset: 0.75 },
      { transform: 'translate(-50%,-62%) scale(1.04)', opacity: 0 }
    ], { duration: reduced() ? 900 : (o.dur || 1700), delay: o.delay || 0, easing: 'ease-out', fill: 'both' }), d);
  }

  // Pluie de doublons (victoire).
  function treasure(n) {
    const W = root.innerWidth, H = root.innerHeight;
    const k = reduced() ? 10 : n;
    for (let i = 0; i < k; i++) {
      const s = rnd(14, 28), gem = Math.random() < 0.18;
      const c = ['#ff5a6e', '#5ad0ff', '#7dff9a'][i % 3];
      const p = el(gem ? `<svg viewBox="0 0 20 20" width="${s}" height="${s}"><path d="M5 2h10l4 6-9 11L1 8z" fill="${c}" stroke="#fff8" stroke-width="1"/><path d="M1 8h18M5 2l5 17 5-17" stroke="#fff6" fill="none" stroke-width=".8"/></svg>` : COIN(s),
        `filter:drop-shadow(0 0 6px ${gem ? c : '#ffd36a'})`);
      const x = rnd(0, W), y1 = H + 30;
      done(p.animate([
        { transform: `translate(${x}px,-40px) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${x + rnd(-60, 60)}px,${y1}px) rotate(${rnd(-540, 540)}deg)`, opacity: 1 }
      ], { duration: rnd(1800, 3200), delay: rnd(0, 1400), easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'both' }), p);
    }
  }

  // Secousse d'un élément de la page.
  function shake(node, amp) {
    if (!node || reduced()) return;
    const a = amp || 6;
    node.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-a}px) rotate(-1deg)` }, { transform: `translateX(${a}px) rotate(1deg)` },
      { transform: `translateX(${-a / 2}px)` }, { transform: 'translateX(0)' }], { duration: 420, easing: 'ease-out' });
  }
  // Petit chiffre qui monte (+25) au-dessus d'un élément.
  function float(r, text, color) {
    if (!r) return;
    const [x, y] = center(r);
    const d = el('', `font:400 26px/1 'Pirata One',Georgia,serif;color:${color};text-shadow:0 2px 0 #2a1608,0 0 10px ${color}88;white-space:nowrap`);
    d.textContent = text;
    return done(d.animate([
      { transform: `translate(${x - 20}px,${y - 10}px) scale(.6)`, opacity: 0 },
      { transform: `translate(${x - 20}px,${y - 30}px) scale(1.1)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${x - 20}px,${y - 70}px) scale(1)`, opacity: 0 }
    ], { duration: reduced() ? 500 : 1300, easing: 'ease-out', fill: 'both' }), d);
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

  root.ButinFX = { coins, coinTo, spark, sparkles, smoke, splash, kraken, banner, treasure, shake, float, count, reduced, wait };
})(window);
