/* Sénat : effets visuels (cartes qui volent vers le Sénat ou les domaines, coup de dague du
   sicaire, poussière de marbre, bannières, pluie de pétales et de feuilles de laurier, couronne de laurier).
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

  const COIN = s => `<svg viewBox="0 0 20 20" width="${s}" height="${s}"><circle cx="10" cy="10" r="9" fill="#e9b949" stroke="#7a5212" stroke-width="1.4"/><circle cx="10" cy="10" r="6" fill="none" stroke="#fff2c0" stroke-width="1" opacity=".7"/><path d="M6 12l1.2-5 2.8 2.6L12.8 7 14 12z" fill="#7a5212"/></svg>`;
  const CROWN = (s, c) => `<svg viewBox="0 0 40 30" width="${s}" height="${s * 0.75}"><g fill="${c || '#e9b949'}" stroke="#5a3d0a" stroke-width=".8">${[0, 1, 2, 3, 4, 5].map(i => `<ellipse cx="${8 - i * 0.6}" cy="${24 - i * 4}" rx="2.2" ry="4.4" transform="rotate(${-60 + i * 14} ${8 - i * 0.6} ${24 - i * 4})"/><ellipse cx="${32 + i * 0.6}" cy="${24 - i * 4}" rx="2.2" ry="4.4" transform="rotate(${60 - i * 14} ${32 + i * 0.6} ${24 - i * 4})"/>`).join('')}</g><path d="M14 27q6 3 12 0" stroke="#b0233a" stroke-width="2" fill="none"/></svg>`;

  // Une carte (copie du HTML donné) vole d'un rectangle à un autre en tournant légèrement.
  function fly(html, from, to, o) {
    o = o || {};
    if (!from || !to) return Promise.resolve();
    const w = o.w || to.width || 70, h = o.h || to.height || 98;
    const d = el(html, `width:${w}px;height:${h}px;filter:drop-shadow(0 10px 18px #000a)`);
    const [x0, y0] = center(from), [x1, y1] = center(to);
    const rot = o.rot === undefined ? rnd(-14, 14) : o.rot;
    const s0 = o.s0 || Math.max(0.4, Math.min(1.2, from.width / w));
    const s1 = o.s1 || Math.max(0.3, Math.min(1.2, to.width / w));
    const lift = o.lift === undefined ? rnd(40, 90) : o.lift;
    const T = (x, y, r, s) => `translate(${x - w / 2}px,${y - h / 2}px) rotate(${r}deg) scale(${s})`;
    return new Promise(res => {
      const a = d.animate([
        { transform: T(x0, y0, 0, s0), opacity: o.fade ? 0 : 1 },
        { transform: T((x0 + x1) / 2, Math.min(y0, y1) - lift, rot, Math.max(s0, s1) * 1.12), opacity: 1, offset: 0.5 },
        { transform: T(x1, y1, 0, s1), opacity: 1 }
      ], { duration: reduced() ? 160 : (o.dur || 650), delay: o.delay || 0, easing: 'cubic-bezier(.35,.1,.3,1)', fill: 'both' });
      a.onfinish = a.oncancel = () => { d.remove(); res(); };
    });
  }

  // Écus qui filent d'un rectangle à un autre.
  function coins(from, to, n, o) {
    o = o || {};
    if (!from || !to) return Promise.resolve();
    const k = reduced() ? 1 : n;
    const ps = [];
    for (let i = 0; i < k; i++) {
      const s = rnd(14, 22);
      const d = el(COIN(s), `width:${s}px;height:${s}px;filter:drop-shadow(0 0 6px #ffd36a)`);
      const x0 = from.left + rnd(0.2, 0.8) * from.width, y0 = from.top + rnd(0.2, 0.8) * from.height;
      const x1 = to.left + rnd(0.3, 0.7) * to.width, y1 = to.top + rnd(0.3, 0.7) * to.height;
      const T = (x, y, sx) => `translate(${x - s / 2}px,${y - s / 2}px) scaleX(${sx})`;
      ps.push(new Promise(res => {
        const a = d.animate([
          { transform: T(x0, y0, 1), opacity: 0 },
          { transform: T((x0 + x1) / 2 + rnd(-30, 30), Math.min(y0, y1) - rnd(30, 100), -1), opacity: 1, offset: 0.5 },
          { transform: T(x1, y1, 1), opacity: 0.9 }
        ], { duration: reduced() ? 150 : rnd(550, 850), delay: (o.delay || 0) + i * (o.gap || 45), easing: 'cubic-bezier(.4,.1,.4,1)', fill: 'both' });
        a.onfinish = a.oncancel = () => { d.remove(); res(); };
      }));
    }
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

  // Sceau qui s'abat (une faction bascule au Sénat).
  function seal(r, color, text) {
    if (!r) return;
    const [x, y] = center(r);
    const s = Math.max(70, Math.min(130, r.width * 0.8));
    const c = color || '#b0233a';
    const d = el(`<svg viewBox="0 0 100 100" width="${s}" height="${s}"><path d="M50 4c8 0 10 6 17 8s13-1 17 6-2 12 0 19 9 10 6 17-10 7-13 13 1 14-6 18-12-1-19 2-9 10-17 9-9-7-16-9-14 2-18-5 1-12-1-19-9-9-7-17 9-8 11-14-2-13 4-18 12 2 18-2 9-9 17-9z" fill="${c}" stroke="#0004" stroke-width="2"/><circle cx="50" cy="50" r="27" fill="none" stroke="#fff5" stroke-width="2.5"/><g transform="translate(50 52)" fill="none" stroke="#fff8" stroke-width="3"><path d="M-14 12a18 18 0 0 1-2-26M14 12a18 18 0 0 0 2-26"/></g></svg>${text ? `<div style="position:absolute;left:50%;top:100%;transform:translateX(-50%);white-space:nowrap;font:700 18px/1 Cinzel,Georgia,serif;color:#fff;text-shadow:0 2px 4px #000">${text}</div>` : ''}`,
      `width:${s}px;height:${s}px;filter:drop-shadow(0 6px 10px #000a)`);
    const T = (sc, r2) => `translate(${x - s / 2}px,${y - s / 2}px) scale(${sc}) rotate(${r2}deg)`;
    done(d.animate([
      { transform: T(2.4, -20), opacity: 0 },
      { transform: T(0.92, 4), opacity: 1, offset: 0.22 },
      { transform: T(1, 0), opacity: 1, offset: 0.3 },
      { transform: T(1, 0), opacity: 1, offset: 0.8 },
      { transform: T(1.1, 0), opacity: 0 }
    ], { duration: reduced() ? 600 : 1500, easing: 'ease-out', fill: 'both' }), d);
    if (!reduced()) setTimeout(() => dust({ left: x - s / 2, top: y, width: s, height: 10 }, 6, '#e0c9a6'), 300);
  }

  // Poussière (siège, sceau).
  function dust(r, n, color) {
    if (!r) return;
    const k = reduced() ? 2 : (n || 10), c = color || '#cbb894';
    for (let i = 0; i < k; i++) {
      const s = rnd(24, 60);
      const x = r.left + rnd(0, r.width) - s / 2, y = r.top + rnd(0, r.height) - s / 2;
      const p = el('', `width:${s}px;height:${s}px;border-radius:50%;background:radial-gradient(circle,${c}cc 0,${c}44 45%,transparent 70%);filter:blur(3px)`);
      done(p.animate([
        { transform: `translate(${x}px,${y}px) scale(.3)`, opacity: 0 },
        { transform: `translate(${x + rnd(-20, 20)}px,${y - 10}px) scale(1)`, opacity: 0.8, offset: 0.2 },
        { transform: `translate(${x + rnd(-70, 70)}px,${y - rnd(30, 90)}px) scale(${rnd(1.6, 2.6)})`, opacity: 0 }
      ], { duration: reduced() ? 300 : rnd(900, 1500), delay: rnd(0, 200), easing: 'ease-out', fill: 'both' }), p);
    }
  }

  // Grand texte au centre de l'écran.
  function banner(text, color, o) {
    o = o || {};
    const d = el('', `left:50%;top:${o.top || 38}%;transform:translate(-50%,-50%);font:700 clamp(26px,6vw,56px)/1 Cinzel,Georgia,serif;color:${color};white-space:nowrap;letter-spacing:.04em;text-shadow:0 0 18px ${color}88,0 3px 0 #2a1608,0 6px 14px #000c`);
    d.textContent = text;
    return done(d.animate([
      { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0, letterSpacing: '.3em' },
      { transform: 'translate(-50%,-50%) scale(1.06)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.75 },
      { transform: 'translate(-50%,-62%) scale(1.02)', opacity: 0 }
    ], { duration: reduced() ? 900 : (o.dur || 1700), delay: o.delay || 0, easing: 'ease-out', fill: 'both' }), d);
  }

  // Pluie de pétales et de couronnes (victoire), ou de cendres (défaite).
  function petals(n, o) {
    o = o || {};
    const W = root.innerWidth, H = root.innerHeight;
    const k = reduced() ? 8 : n;
    const cols = o.colors || ['#c0392b', '#e8577a', '#f4a3b8', '#4f9a5a', '#e9b949'];
    for (let i = 0; i < k; i++) {
      const s = rnd(10, 22), crown = !o.ash && Math.random() < 0.15;
      const c = cols[i % cols.length];
      const p = el(crown ? CROWN(s * 1.4) : `<div style="width:${s}px;height:${s * 0.7}px;border-radius:${o.ash ? '50%' : '80% 0 80% 0'};background:${c};opacity:.9"></div>`,
        crown ? 'filter:drop-shadow(0 0 6px #ffd36a)' : '');
      const x = rnd(0, W);
      done(p.animate([
        { transform: `translate(${x}px,-40px) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${x + rnd(-80, 80)}px,${H * 0.5}px) rotate(${rnd(-270, 270)}deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${x + rnd(-120, 120)}px,${H + 30}px) rotate(${rnd(-540, 540)}deg)`, opacity: 0.8 }
      ], { duration: rnd(2600, 4200), delay: rnd(0, 1600), easing: 'linear', fill: 'both' }), p);
    }
  }

  // Une couronne de laurier se pose au-dessus d'un élément.
  function crown(r) {
    if (!r) return;
    const s = 46, [x] = center(r), y = r.top;
    const d = el(CROWN(s), `filter:drop-shadow(0 0 10px #ffd36a)`);
    done(d.animate([
      { transform: `translate(${x - s / 2}px,${y - 140}px) rotate(-20deg)`, opacity: 0 },
      { transform: `translate(${x - s / 2}px,${y - 46}px) rotate(6deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x - s / 2}px,${y - 40}px) rotate(0deg)`, opacity: 1, offset: 0.85 },
      { transform: `translate(${x - s / 2}px,${y - 60}px) rotate(0deg)`, opacity: 0 }
    ], { duration: reduced() ? 500 : 1800, easing: 'ease-out', fill: 'both' }), d);
    sparkles(r, ['#ffd36a', '#fff'], 14, { radius: 70, delay: 500 });
  }

  function shake(node, amp) {
    if (!node || reduced()) return;
    const a = amp || 6;
    node.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-a}px) rotate(-.6deg)` }, { transform: `translateX(${a}px) rotate(.6deg)` },
      { transform: `translateX(${-a / 2}px)` }, { transform: 'translateX(0)' }], { duration: 420, easing: 'ease-out' });
  }
  function float(r, text, color) {
    if (!r) return;
    const [x, y] = center(r);
    const d = el('', `font:700 22px/1 Cinzel,Georgia,serif;color:${color};text-shadow:0 2px 0 #2a1608,0 0 10px ${color}88;white-space:nowrap`);
    d.textContent = text;
    return done(d.animate([
      { transform: `translate(${x - 20}px,${y - 10}px) scale(.6)`, opacity: 0 },
      { transform: `translate(${x - 20}px,${y - 30}px) scale(1.1)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${x - 20}px,${y - 70}px) scale(1)`, opacity: 0 }
    ], { duration: reduced() ? 500 : 1300, easing: 'ease-out', fill: 'both' }), d);
  }
  // Halo qui pulse autour d'un élément (domaine achevé).
  function glow(node, color) {
    if (!node || reduced()) return;
    node.animate([{ boxShadow: `0 0 0 0 ${color}00` }, { boxShadow: `0 0 0 6px ${color}cc, 0 0 30px ${color}` }, { boxShadow: `0 0 0 0 ${color}00` }], { duration: 1200, easing: 'ease-out' });
  }


  // Coup de dague : une entaille rouge en travers d'un élément, puis quelques gouttes.
  function slash(r, color) {
    if (!r) return;
    const c = color || '#e0303a';
    const w = Math.max(60, r.width * 1.3), [x, y] = center(r);
    const d = el(`<svg viewBox="0 0 100 20" width="${w}" height="${w * 0.2}"><path d="M2 14 Q50 2 98 6" stroke="${c}" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M2 14 Q50 2 98 6" stroke="#fff" stroke-width="1.5" stroke-linecap="round" fill="none" opacity=".8"/></svg>`,
      `filter:drop-shadow(0 0 8px ${c})`);
    const T = sx => `translate(${x - w / 2}px,${y - w * 0.1}px) rotate(-18deg) scaleX(${sx})`;
    done(d.animate([
      { transform: T(0), opacity: 1 }, { transform: T(1), opacity: 1, offset: 0.25 }, { transform: T(1), opacity: 0 }
    ], { duration: reduced() ? 300 : 800, easing: 'ease-out', fill: 'both' }), d);
    if (!reduced()) for (let i = 0; i < 8; i++) spark(x + rnd(-w / 3, w / 3), y + rnd(-6, 6), c, { dx: rnd(-10, 10), dy: rnd(20, 60), delay: 150 + rnd(0, 150), size: rnd(3, 6) });
  }

  root.SenatFX = { fly, coins, spark, sparkles, seal, dust, banner, petals, crown, shake, float, glow, slash, reduced, wait };
})(window);
