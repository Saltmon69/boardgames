/* Arcanes : effets visuels (cartes qui volent, étincelles des autels, cercles de runes,
   fumée des malédictions, éclair du « Contresort ! », pluie d'étoiles du vainqueur).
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

  // Une carte (copie du HTML donné) vole d'un rectangle à un autre.
  function fly(html, from, to, o) {
    o = o || {};
    if (!from || !to) return Promise.resolve();
    const w = to.width || 70, h = to.height || 98;
    const d = el(html, `width:${w}px;height:${h}px;filter:drop-shadow(0 10px 18px #000a)`);
    const [x0, y0] = center(from), [x1, y1] = center(to);
    const rot = o.rot === undefined ? rnd(-10, 10) : o.rot;
    const lift = o.lift === undefined ? rnd(20, 60) : o.lift;
    const T = (x, y, r, s) => `translate(${x - w / 2}px,${y - h / 2}px) rotate(${r}deg) scale(${s})`;
    return new Promise(res => {
      const a = d.animate([
        { transform: T(x0, y0, 0, Math.max(0.4, from.width / w)) },
        { transform: T((x0 + x1) / 2, Math.min(y0, y1) - lift, rot, 1.12), offset: 0.5 },
        { transform: T(x1, y1, 0, 1) }
      ], { duration: reduced() ? 140 : (o.dur || 480), delay: o.delay || 0, easing: 'cubic-bezier(.35,.1,.3,1)', fill: 'both' });
      a.onfinish = a.oncancel = () => { d.remove(); res(); };
    });
  }

  // Étincelles qui jaillissent d'un rectangle.
  function sparks(r, color, n) {
    if (!r) return;
    const [x, y] = center(r), k = reduced() ? 4 : (n || 18);
    for (let i = 0; i < k; i++) {
      const s = rnd(3, 7), ang = rnd(0, Math.PI * 2), dist = rnd(30, 90);
      const d = el('', `width:${s}px;height:${s}px;border-radius:50%;background:${color};box-shadow:0 0 ${s * 2}px ${color}`);
      done(d.animate([
        { transform: `translate(${x}px,${y}px) scale(1)`, opacity: 1 },
        { transform: `translate(${x + Math.cos(ang) * dist}px,${y + Math.sin(ang) * dist + 20}px) scale(.2)`, opacity: 0 }
      ], { duration: rnd(500, 900), easing: 'cubic-bezier(.1,.6,.3,1)', fill: 'both' }), d);
    }
  }

  // Cercle de runes qui tourne et s'efface.
  const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
  function rune(r, color, size) {
    if (!r) return;
    const [x, y] = center(r), S = size || Math.max(r.width, r.height) * 1.6;
    const glyphs = Array.from({ length: 12 }, (_, i) => {
      const a = i / 12 * Math.PI * 2;
      return `<text x="${50 + Math.cos(a) * 40}" y="${50 + Math.sin(a) * 40 + 3}" text-anchor="middle" font-size="9" fill="${color}">${RUNES[Math.floor(Math.random() * RUNES.length)]}</text>`;
    }).join('');
    const d = el(`<svg viewBox="0 0 100 100" width="${S}" height="${S}"><circle cx="50" cy="50" r="46" fill="none" stroke="${color}" stroke-width="1.4"/><circle cx="50" cy="50" r="33" fill="none" stroke="${color}" stroke-width=".8" stroke-dasharray="3 4"/>${glyphs}</svg>`,
      `width:${S}px;height:${S}px;filter:drop-shadow(0 0 6px ${color})`);
    done(d.animate([
      { transform: `translate(${x - S / 2}px,${y - S / 2}px) rotate(0) scale(.4)`, opacity: 0 },
      { transform: `translate(${x - S / 2}px,${y - S / 2}px) rotate(60deg) scale(1)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${x - S / 2}px,${y - S / 2}px) rotate(140deg) scale(1.15)`, opacity: 0 }
    ], { duration: reduced() ? 300 : 1300, easing: 'ease-out', fill: 'both' }), d);
  }

  // Malédiction : une traînée de fumée violette, puis un œil qui s'ouvre sur la pile visée.
  function curse(from, to) {
    if (!to) return;
    const [x1, y1] = center(to);
    if (from && !reduced()) {
      const [x0, y0] = center(from);
      for (let i = 0; i < 10; i++) {
        const t = i / 9, s = rnd(14, 26);
        const d = el('', `width:${s}px;height:${s}px;border-radius:50%;background:radial-gradient(circle,#b46bff88,#3a0f5a00 70%)`);
        const x = x0 + (x1 - x0) * t + rnd(-8, 8), y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 40;
        done(d.animate([
          { transform: `translate(${x}px,${y}px) scale(.3)`, opacity: 0 },
          { transform: `translate(${x}px,${y - 10}px) scale(1.2)`, opacity: 0.9, offset: 0.3 },
          { transform: `translate(${x + rnd(-10, 10)}px,${y - 30}px) scale(1.8)`, opacity: 0 }
        ], { duration: 900, delay: i * 35, easing: 'ease-out', fill: 'both' }), d);
      }
    }
    const S = 64;
    const eye = el(`<svg viewBox="0 0 64 40" width="${S}" height="${S * 0.62}"><path d="M2 20Q32-8 62 20Q32 48 2 20z" fill="#1a0726" stroke="#c88bff" stroke-width="2.5"/><circle cx="32" cy="20" r="10" fill="#b46bff"/><ellipse cx="32" cy="20" rx="3" ry="9" fill="#0a0210"/></svg>`,
      `filter:drop-shadow(0 0 12px #b46bff)`);
    done(eye.animate([
      { transform: `translate(${x1 - S / 2}px,${y1 - S * 0.31}px) scaleY(0)`, opacity: 0 },
      { transform: `translate(${x1 - S / 2}px,${y1 - S * 0.31}px) scaleY(1)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${x1 - S / 2}px,${y1 - S * 0.31 - 14}px) scaleY(1)`, opacity: 0 }
    ], { duration: reduced() ? 300 : 1200, delay: reduced() ? 0 : 280, easing: 'ease-out', fill: 'both' }), eye);
  }

  // Grand titre au milieu de l'écran (« Contresort ! », « Victoire »…).
  function banner(text, color, sub) {
    const d = el(`<div style="font:800 clamp(38px,8vw,84px)/1 Cinzel,Georgia,serif;color:${color};letter-spacing:.06em;text-shadow:0 0 24px ${color},0 4px 0 #0008;white-space:nowrap">${text}</div>${sub ? `<div style="margin-top:10px;font:600 20px 'Crimson Pro',Georgia,serif;color:#f1e8ff;text-shadow:0 2px 6px #000">${sub}</div>` : ''}`,
      'left:50%;top:42%;text-align:center');
    done(d.animate([
      { transform: 'translate(-50%,-50%) scale(2.4)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(.95)', opacity: 1, offset: 0.15 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.8 },
      { transform: 'translate(-50%,-50%) scale(1.06)', opacity: 0 }
    ], { duration: reduced() ? 900 : 1900, easing: 'ease-out', fill: 'both' }), d);
  }

  // « Contresort ! » : éclair blanc, onde de choc, secousse de la table.
  function call(r, color, shakeEl) {
    const flash = el('', `inset:0;width:100%;height:100%;background:radial-gradient(circle at 50% 45%,${color}66,#fff0 70%)`);
    done(flash.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 0 }], { duration: 600, fill: 'both' }), flash);
    if (r) {
      const [x, y] = center(r);
      [0, 120].forEach(dl => {
        const S = 40;
        const ring = el('', `width:${S}px;height:${S}px;border-radius:50%;border:3px solid ${color};box-shadow:0 0 20px ${color}`);
        done(ring.animate([
          { transform: `translate(${x - S / 2}px,${y - S / 2}px) scale(.3)`, opacity: 1 },
          { transform: `translate(${x - S / 2}px,${y - S / 2}px) scale(9)`, opacity: 0 }
        ], { duration: reduced() ? 300 : 800, delay: dl, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'both' }), ring);
      });
      sparks(r, color, 30);
    }
    if (shakeEl && !reduced()) shakeEl.animate([
      { transform: 'translate(0,0)' }, { transform: 'translate(-9px,4px)' }, { transform: 'translate(8px,-5px)' },
      { transform: 'translate(-6px,-3px)' }, { transform: 'translate(4px,3px)' }, { transform: 'translate(0,0)' }
    ], { duration: 420, easing: 'ease-out' });
  }

  // Fumée grise : sort raté.
  function fizzle(r) {
    if (!r) return;
    const [x, y] = center(r);
    for (let i = 0; i < (reduced() ? 2 : 8); i++) {
      const s = rnd(16, 30);
      const d = el('', `width:${s}px;height:${s}px;border-radius:50%;background:radial-gradient(circle,#9a93a888,#0000 70%)`);
      done(d.animate([
        { transform: `translate(${x + rnd(-20, 20)}px,${y}px) scale(.4)`, opacity: 0.9 },
        { transform: `translate(${x + rnd(-40, 40)}px,${y - rnd(40, 80)}px) scale(1.6)`, opacity: 0 }
      ], { duration: rnd(700, 1100), easing: 'ease-out', fill: 'both' }), d);
    }
  }

  // Pluie d'étoiles et de runes pour le vainqueur.
  function stars(colors) {
    const W = root.innerWidth, H = root.innerHeight, n = reduced() ? 8 : 70;
    for (let i = 0; i < n; i++) {
      const c = colors[i % colors.length], s = rnd(10, 22), x = rnd(0, W);
      const star = i % 4 === 3
        ? `<span style="font:700 ${s}px serif;color:${c};text-shadow:0 0 8px ${c}">${RUNES[i % RUNES.length]}</span>`
        : `<svg viewBox="0 0 20 20" width="${s}" height="${s}"><path d="M10 0l2.6 7.4L20 10l-7.4 2.6L10 20l-2.6-7.4L0 10l7.4-2.6z" fill="${c}"/></svg>`;
      const d = el(star, `filter:drop-shadow(0 0 6px ${c})`);
      done(d.animate([
        { transform: `translate(${x}px,-30px) rotate(0)`, opacity: 0 },
        { transform: `translate(${x + rnd(-30, 30)}px,${H * 0.3}px) rotate(${rnd(-180, 180)}deg)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${x + rnd(-80, 80)}px,${H + 30}px) rotate(${rnd(-360, 360)}deg)`, opacity: 0.3 }
      ], { duration: rnd(2200, 3800), delay: rnd(0, 1400), easing: 'cubic-bezier(.3,.2,.6,1)', fill: 'both' }), d);
    }
  }

  root.ArcanesFX = { fly, sparks, rune, curse, banner, call, fizzle, stars, reduced };
})(window);
