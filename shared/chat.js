// Tablée : le chat des parties en ligne (étape 3 de la feuille de route).
//
// À inclure dans la page d'un jeu, avec les autres modules de shared/ (avant le script du jeu).
// Rien d'autre à faire dans le jeu : shared/net.js branche le chat sur le salon ouvert.
// Une bulle 💬 apparaît en bas à droite dès que le joueur est dans un salon en ligne
// (salon d'attente et partie), et disparaît quand il le quitte.
//
// Les messages passent par le serveur de jeu (historique des 40 derniers, anti-spam côté serveur),
// ou, en mode navigateur, par le canal du salon (seulement entre joueurs connectés à ce moment).
// Les textes sont toujours affichés comme du texte (textContent), jamais comme du HTML.
(function(){
'use strict';

const { ls } = window.TableeUtil;   // shared/util.js
const MAX = 200;                    // caractères par message (le serveur coupe aussi à 200)
const KEEP = 80;                    // messages gardés à l'écran
const RATE = 5, WIN = 10000;        // au plus 5 messages par 10 s (comme le serveur)
const QUICK = ['👍', '😂', '😮', '😅', '😡', '🎉', 'Bien joué !', 'Bravo !', 'Oups…', 'À toi !', 'Merci !', 'Bonne partie !'];

// Même nettoyage que le serveur (server/rooms.js) : sans caractères de contrôle ni d'inversion du sens d'écriture.
const clean = t => typeof t!=='string' ? ''
  : Array.from(t.replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, MAX).join('');

const CSS = `
.tc-btn{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:calc(12px + env(safe-area-inset-bottom));z-index:9000;width:48px;height:48px;border-radius:50%;border:1px solid #ffffff33;background:#14161ee6;color:#fff;font-size:22px;line-height:1;cursor:pointer;box-shadow:0 6px 18px #0008;display:flex;align-items:center;justify-content:center;padding:0;-webkit-tap-highlight-color:transparent}
.tc-btn:hover{background:#1e2130f0}
.tc-btn .tc-badge{position:absolute;top:-4px;right:-4px;min-width:20px;height:20px;border-radius:10px;background:#e5484d;color:#fff;font:800 12px/20px system-ui,sans-serif;text-align:center;padding:0 5px}
.tc-peek{position:fixed;right:max(68px,calc(env(safe-area-inset-right) + 56px));bottom:calc(16px + env(safe-area-inset-bottom));z-index:9000;max-width:min(280px,calc(100vw - 90px));background:#14161ef0;color:#fff;border:1px solid #ffffff26;border-radius:12px 12px 4px 12px;padding:7px 11px;font:14px/1.35 system-ui,sans-serif;box-shadow:0 6px 18px #0008;cursor:pointer;animation:tcIn .2s ease-out;overflow-wrap:anywhere}
.tc-peek b{font-weight:800;margin-right:4px}
.tc-panel{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:calc(70px + env(safe-area-inset-bottom));z-index:9001;width:340px;max-width:calc(100vw - 24px);height:min(460px,calc(100vh - 100px));display:flex;flex-direction:column;background:#101219f5;color:#eef0f6;border:1px solid #ffffff26;border-radius:16px;box-shadow:0 14px 40px #000a;font:14px/1.4 system-ui,sans-serif;overflow:hidden;animation:tcIn .18s ease-out}
.tc-head{display:flex;align-items:center;gap:6px;padding:9px 10px 9px 14px;border-bottom:1px solid #ffffff1a}
.tc-head h3{flex:1 1 auto;margin:0;font:800 15px/1.2 system-ui,sans-serif}
.tc-head h3 small{font-weight:600;opacity:.6;font-size:12px;margin-left:6px}
.tc-head button{background:none;border:0;color:inherit;font-size:18px;cursor:pointer;padding:4px 6px;border-radius:8px;opacity:.85}
.tc-head button:hover{background:#ffffff14;opacity:1}
.tc-head .tc-unmute{font:700 12px system-ui,sans-serif;background:#ffffff14}
.tc-list{flex:1 1 auto;overflow-y:auto;padding:10px 12px;display:flex;flex-direction:column;gap:6px;overscroll-behavior:contain}
.tc-empty{margin:auto;opacity:.55;text-align:center;font-size:13px;padding:0 16px}
.tc-msg{max-width:85%;align-self:flex-start;background:#ffffff12;border-radius:12px 12px 12px 4px;padding:5px 10px;overflow-wrap:anywhere}
.tc-msg.me{align-self:flex-end;background:#3b5bdb;border-radius:12px 12px 4px 12px}
.tc-msg .tc-who{display:block;background:none;border:0;padding:0;color:#9ec5ff;font:800 12px/1.3 system-ui,sans-serif;cursor:pointer;text-align:left}
.tc-msg .tc-who:hover{text-decoration:underline}
.tc-msg.big .tc-txt{font-size:26px;line-height:1.15}
.tc-note{align-self:center;font-size:12px;opacity:.6;text-align:center}
.tc-quick{display:flex;gap:6px;overflow-x:auto;padding:8px 10px 2px;scrollbar-width:none}
.tc-quick::-webkit-scrollbar{display:none}
.tc-quick button{flex:0 0 auto;background:#ffffff14;border:1px solid #ffffff1f;color:inherit;border-radius:16px;padding:5px 10px;font:600 13px system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.tc-quick button:hover{background:#ffffff24}
.tc-form{display:flex;gap:6px;padding:8px 10px 10px}
.tc-form input{flex:1 1 auto;min-width:0;background:#0006;border:1px solid #ffffff2e;border-radius:10px;color:inherit;padding:9px 11px;font:16px system-ui,sans-serif}
.tc-form input:focus{outline:2px solid #4c6ef5;outline-offset:-1px}
.tc-form button{flex:0 0 auto;background:#4c6ef5;border:0;color:#fff;border-radius:10px;padding:0 14px;font:800 14px system-ui,sans-serif;cursor:pointer}
.tc-form button:disabled{opacity:.5;cursor:default}
.tc-warn{padding:0 12px 6px;font-size:12px;color:#ffb3a7;min-height:0}
@keyframes tcIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (max-width:600px){
  .tc-panel{left:8px;right:8px;width:auto;max-width:none;bottom:calc(66px + env(safe-area-inset-bottom));height:min(62vh,440px)}
}
`;

const C = { ctx:null, key:'', msgs:[], ids:new Set(), open:false, unread:0, mute:new Set(), sent:[], warn:'', warnT:null, peekT:null, el:null };

/* ===== Petits outils d'affichage (tout en textContent) ===== */
function h(tag, cls, text){
  const e = document.createElement(tag);
  if(cls) e.className = cls;
  if(text!=null) e.textContent = text;
  return e;
}
const emojiOnly = t => t.length <= 8 && /^(\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f|\s)+$/u.test(t) && !/^[\d#*\s]+$/.test(t);
const quiet = () => ls('tablee.chatQuiet')==='1';   // bulles d'aperçu coupées

function css(){
  if(document.getElementById('tc-css')) return;
  const s = document.createElement('style'); s.id = 'tc-css'; s.textContent = CSS;
  document.head.appendChild(s);
}

/* ===== Salon suivi ===== */
function room(){
  const s = C.ctx && C.ctx.get();
  const N = s && s.NET;
  if(!N || N.gone || N.full || N.status!=='ok' || !N.code) return null;
  if(s.MODE!=='lobby' && s.MODE!=='multi') return null;
  return N;
}
function tick(){
  const N = room();
  const key = N ? C.ctx.game + ':' + N.code + ':' + (N.srv ? 's' : 'n') : '';
  if(key!==C.key){
    // Autre salon (ou plus de salon) : on repart d'une discussion vide.
    C.key = key; C.msgs = []; C.ids.clear(); C.unread = 0; C.mute.clear(); C.warn = '';
    if(!key) C.open = false;
    draw();
  } else if(N && C.el && !C.el.btn.isConnected) draw();   // la page a été redessinée par-dessus
}

/* ===== Réception ===== */
function add(m, fromLog){
  if(!C.key || !m || typeof m.text!=='string') return false;
  const id = String(m.id);
  if(C.ids.has(id)) return false;
  const text = clean(m.text);
  if(!text) return false;
  C.ids.add(id);
  C.msgs.push({ id, pid:String(m.pid || ''), nick:String(m.nick || 'Joueur').slice(0, 20), text, at:+m.at || Date.now() });
  if(C.msgs.length > KEEP){ const x = C.msgs.shift(); C.ids.delete(x.id); }
  const N = room(), mine = N && m.pid===N.pid;
  if(!fromLog && !mine && !C.mute.has(m.pid)){
    if(!C.open){ C.unread++; peek(m.nick, text); }
  }
  return true;
}
function receive(m){ tick(); if(add(m, false)) draw(); }
function receiveLog(list){
  tick();
  if(!C.key) return;
  // Historique du serveur (à l'arrivée ou après une reconnexion) : il remplace ce qu'on avait.
  C.msgs = []; C.ids.clear();
  list.slice(-KEEP).forEach(m => add(m, true));
  draw();
}
function slow(){ say('Doucement : pas plus de 5 messages en 10 secondes.'); }
function say(t){
  C.warn = t; clearTimeout(C.warnT);
  C.warnT = setTimeout(() => { C.warn = ''; draw(); }, 4000);
  draw();
}

/* ===== Envoi ===== */
function post(text){
  const t = clean(text);
  if(!t || !room()) return false;
  const now = Date.now();
  C.sent = C.sent.filter(x => now - x < WIN);
  if(C.sent.length >= RATE){ slow(); return false; }
  C.sent.push(now);
  C.ctx.send(t);
  return true;
}

/* ===== Affichage ===== */
function peek(nick, text){
  if(quiet() || !C.el) return;
  const old = document.querySelector('.tc-peek');
  if(old) old.remove();
  const p = h('div', 'tc-peek');
  p.appendChild(h('b', '', nick + ' :'));
  p.appendChild(document.createTextNode(text.length > 90 ? text.slice(0, 88) + '…' : text));
  p.addEventListener('click', () => { p.remove(); toggle(true); });
  document.body.appendChild(p);
  clearTimeout(C.peekT);
  C.peekT = setTimeout(() => p.remove(), 4500);
}

function toggle(open){
  C.open = open;
  if(open){ C.unread = 0; const p = document.querySelector('.tc-peek'); if(p) p.remove(); }
  draw();
  if(open && C.el && C.el.input && !matchMedia('(pointer:coarse)').matches) C.el.input.focus();
}

function build(){
  css();
  const btn = h('button', 'tc-btn');
  btn.type = 'button'; btn.title = 'Discussion du salon'; btn.setAttribute('aria-label', 'Discussion du salon');
  btn.appendChild(h('span', '', '💬'));
  const badge = h('span', 'tc-badge'); btn.appendChild(badge);
  btn.addEventListener('click', () => toggle(!C.open));

  const panel = h('div', 'tc-panel');
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Discussion du salon');
  const head = h('div', 'tc-head');
  const title = h('h3', '', 'Discussion'); const sub = h('small'); title.appendChild(sub);
  const unmute = h('button', 'tc-unmute'); unmute.type = 'button';
  unmute.addEventListener('click', () => { C.mute.clear(); draw(); });
  const bell = h('button'); bell.type = 'button';
  bell.addEventListener('click', () => { ls('tablee.chatQuiet', quiet() ? null : '1'); draw(); });
  const close = h('button', '', '✕'); close.type = 'button'; close.title = 'Fermer'; close.setAttribute('aria-label', 'Fermer la discussion');
  close.addEventListener('click', () => toggle(false));
  head.append(title, unmute, bell, close);

  const list = h('div', 'tc-list');
  list.setAttribute('aria-live', 'polite');
  const quick = h('div', 'tc-quick');
  QUICK.forEach(q => {
    const b = h('button', '', q); b.type = 'button';
    b.addEventListener('click', () => post(q));
    quick.appendChild(b);
  });
  const warn = h('div', 'tc-warn');
  const form = h('form', 'tc-form');
  const input = h('input');
  input.type = 'text'; input.maxLength = MAX; input.placeholder = 'Écrire un message…'; input.autocomplete = 'off';
  input.setAttribute('enterkeyhint', 'send'); input.setAttribute('aria-label', 'Message');
  const go = h('button', '', 'Envoyer'); go.type = 'submit';
  form.append(input, go);
  form.addEventListener('submit', e => { e.preventDefault(); if(post(input.value)) input.value = ''; });
  // Les raccourcis clavier des jeux ne doivent pas réagir pendant qu'on écrit.
  ['keydown', 'keyup', 'keypress'].forEach(t => input.addEventListener(t, e => {
    e.stopPropagation();
    if(e.type==='keydown' && e.key==='Escape') toggle(false);
  }));
  // Toucher dans le panneau ne doit pas déclencher les gestes du plateau (glisser une carte…).
  ['pointerdown', 'touchstart', 'mousedown', 'click'].forEach(t => panel.addEventListener(t, e => e.stopPropagation()));
  panel.append(head, list, quick, warn, form);
  C.el = { btn, badge, panel, sub, unmute, bell, list, warn, input };
}

function draw(){
  const show = !!C.key;
  if(!show){
    if(C.el){ C.el.btn.remove(); C.el.panel.remove(); }
    const p = document.querySelector('.tc-peek'); if(p) p.remove();
    return;
  }
  if(!C.el) build();
  const E = C.el, N = room();
  if(!E.btn.isConnected) document.body.appendChild(E.btn);
  E.badge.textContent = C.unread > 9 ? '9+' : String(C.unread);
  E.badge.style.display = C.unread && !C.open ? '' : 'none';
  if(!C.open){ E.panel.remove(); return; }
  if(!E.panel.isConnected) document.body.appendChild(E.panel);
  E.sub.textContent = N ? 'salon ' + N.code : '';
  E.unmute.textContent = 'Masqués (' + C.mute.size + ') ✕';
  E.unmute.title = 'Réafficher les joueurs masqués';
  E.unmute.style.display = C.mute.size ? '' : 'none';
  E.bell.textContent = quiet() ? '🔕' : '🔔';
  E.bell.title = quiet() ? 'Aperçus des messages coupés (toucher pour les remettre)' : 'Couper les aperçus des messages';
  E.warn.textContent = C.warn;
  E.warn.style.padding = C.warn ? '' : '0';

  const L = E.list, atEnd = L.scrollHeight - L.scrollTop - L.clientHeight < 40;
  L.textContent = '';
  const vis = C.msgs.filter(m => !C.mute.has(m.pid));
  if(!vis.length){
    L.appendChild(h('p', 'tc-empty', N && !N.srv
      ? 'Dites bonjour ! Sans serveur de jeu, seuls les joueurs déjà connectés voient les messages.'
      : 'Dites bonjour ! Les messages sont visibles par tous les joueurs du salon.'));
  }
  let prev = null;
  vis.forEach(m => {
    const mine = N && m.pid===N.pid;
    const d = h('div', 'tc-msg' + (mine ? ' me' : '') + (emojiOnly(m.text) ? ' big' : ''));
    if(!mine && (!prev || prev.pid!==m.pid)){
      const who = h('button', 'tc-who', m.nick); who.type = 'button';
      who.title = 'Masquer les messages de ' + m.nick;
      who.addEventListener('click', () => { C.mute.add(m.pid); draw(); });
      d.appendChild(who);
    }
    d.appendChild(h('span', 'tc-txt', m.text));
    d.title = new Date(m.at).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
    L.appendChild(d);
    prev = m;
  });
  if(C.mute.size) L.appendChild(h('p', 'tc-note', 'Toucher le nom d\'un joueur masque ses messages.'));
  if(atEnd || !L.dataset.ready){ L.scrollTop = L.scrollHeight; L.dataset.ready = '1'; }
}

setInterval(tick, 500);

window.TableeChat = {
  // Appelé par shared/net.js : ctx = { game, get() → { NET, MODE }, send(texte) }.
  attach(ctx){ C.ctx = ctx; tick(); },
  receive, receiveLog, slow, clean
};
})();
