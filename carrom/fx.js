/* Néon Arcade : effets visuels. Les particules vivent dans le repère du plateau (mm) et sont
   dessinées par la boucle d'affichage du jeu, par-dessus les pièces, en mode « lumière » (additif).
   window.CarromFX : spark, ring, burst, firework, shake, update, draw, banner, pop, clear */
(function (root) {
  'use strict';
  const reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let parts = [], rings = [], shakeAmp = 0;

  function spark(x, y, color, n, speed, life) {
    n = reduce ? Math.ceil(n / 3) : n;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.9);
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: (life || 0.45) * (0.6 + Math.random() * 0.6), age: 0, color, size: 2 + Math.random() * 3, g: 0 });
    }
  }
  function ring(x, y, color, max, life) { rings.push({ x, y, color, max: max || 60, life: life || 0.5, age: 0 }); }
  // Pion avalé par une poche : anneau, gerbe d'étincelles.
  function burst(x, y, color) {
    ring(x, y, color, 70, 0.6); ring(x, y, '#ffffff', 40, 0.35);
    spark(x, y, color, 26, 420, 0.7);
  }
  // Feux d'artifice néon (fin de plateau).
  function firework(x, y, color) {
    spark(x, y, color, 60, 520, 1.3);
    parts.slice(-60).forEach(p => { p.g = 260; });
    ring(x, y, color, 120, 0.9);
  }
  function shake(a) { if (!reduce) shakeAmp = Math.min(14, shakeAmp + a); }
  function update(dt) {
    parts = parts.filter(p => (p.age += dt) < p.life);
    parts.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 2.5 * dt; p.vy = p.vy * (1 - 2.5 * dt) + p.g * dt; });
    rings = rings.filter(r => (r.age += dt) < r.life);
    shakeAmp *= Math.pow(0.002, dt);
    if (shakeAmp < 0.2) shakeAmp = 0;
  }
  function offset() { return shakeAmp ? [(Math.random() - 0.5) * shakeAmp, (Math.random() - 0.5) * shakeAmp] : [0, 0]; }
  function draw(c) {
    if (!parts.length && !rings.length) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    rings.forEach(r => {
      const k = r.age / r.life;
      c.globalAlpha = (1 - k) * 0.9;
      c.strokeStyle = r.color; c.lineWidth = 4 * (1 - k) + 1;
      c.shadowColor = r.color; c.shadowBlur = 18;
      c.beginPath(); c.arc(r.x, r.y, 8 + r.max * k, 0, Math.PI * 2); c.stroke();
    });
    c.shadowBlur = 0;
    parts.forEach(p => {
      const k = p.age / p.life;
      c.globalAlpha = 1 - k;
      c.fillStyle = p.color;
      c.beginPath(); c.arc(p.x, p.y, p.size * (1 - k * 0.6), 0, Math.PI * 2); c.fill();
    });
    c.restore();
  }
  const busy = () => parts.length > 0 || rings.length > 0 || shakeAmp > 0;
  function clear() { parts = []; rings = []; shakeAmp = 0; }

  // Grand texte qui traverse la scène (« REINE COUVERTE ! »).
  function banner(host, text, cls) {
    if (!host) return;
    const b = document.createElement('div');
    b.className = 'banner ' + (cls || '');
    b.textContent = text;
    host.appendChild(b);
    setTimeout(() => b.remove(), 2100);
  }
  // Petit texte qui s'élève depuis un point de la scène (« +1 »).
  function pop(host, text, x, y, color) {
    if (!host) return;
    const p = document.createElement('div');
    p.className = 'pop';
    p.textContent = text;
    p.style.left = x + 'px'; p.style.top = y + 'px';
    if (color) p.style.color = color;
    host.appendChild(p);
    setTimeout(() => p.remove(), 1300);
  }

  root.CarromFX = { spark, ring, burst, firework, shake, update, offset, draw, busy, clear, banner, pop };
})(window);
