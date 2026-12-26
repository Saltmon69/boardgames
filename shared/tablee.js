// Tablée : le compte du joueur dans les jeux.
// À inclure après shared/util.js, shared/config.js, shared/vendor/supabase.js et shared/presence.js, puis :
//   Tablee.init({ game:'butin', nickKey:'butin.nick' });
// et placer <span data-tablee-bar></span> là où la pastille du compte doit apparaître.
//
// Ce que fait ce module :
// - lit la session du hub (même stockage que l'accueil), sans jamais en ouvrir une nouvelle ;
// - reprend le pseudo du profil comme pseudo de jeu ;
// - affiche une pastille : pseudo, amis en ligne (et à quoi ils jouent), lien vers l'accueil ;
// - signale le joueur « en ligne, joue à … » à ses amis ;
// - affiche une bannière quand un ami vous invite, même en pleine partie ;
// - fait marcher les boutons « Partager le lien » des salons : <button data-tablee-share="https://…"> ;
// - remplit <div data-tablee-invite="CODE"> (inviter ses amis dans ce salon) et <div data-tablee-notif>
//   (case « me prévenir quand c'est à moi ») dans le salon d'attente ;
// - avec Tablee.sync({ on, play, mine }), appelé par chaque jeu à chaque affichage : prévient le joueur quand
//   c'est à lui et que l'onglet est caché, et demande une confirmation avant de quitter une partie en ligne.
//   Garde aussi l'écran du téléphone allumé pendant une partie, solo comprise (on).
// Les jeux restent jouables sans compte : sans session, la pastille propose simplement de se connecter.
(function(){
'use strict';

const GAME_NAMES = {
  'echo-stellaire':'Écho stellaire', 'expedition':'Expédition', 'neocite':'Néocité',
  'chaudron':'Chaudron', 'butin':'Butin', 'couronnes':'Couronnes', 'senat':'Sénat', 'jade':'Jade', 'delta':'Delta', 'odyssee':'Odyssée', 'safari':'Safari', 'groupe-b':'Groupe B', 'vapeur':'Vapeur', 'atout':'Atout', 'mascarade':'Mascarade', 'azulejo':'Azulejo'
};
const gameName = id => GAME_NAMES[id] || id;
const { esc, ls } = window.TableeUtil;   // shared/util.js
const hub = () => new URL('../', location.href).href;
const gameUrl = (id, code) => new URL('../' + id + '/?join=' + encodeURIComponent(code), location.href).href;

const CSS = `
.tb-chip{position:relative;display:inline-block;font:700 14px/1.2 Nunito,system-ui,sans-serif;color:var(--ink,#f3eee6)}
.tb-chip summary{list-style:none;display:flex;align-items:center;gap:8px;cursor:pointer;padding:4px 10px 4px 4px;border-radius:99px;
  background:#0006;border:1px solid #ffffff22;font:inherit;white-space:nowrap}
.tb-chip summary::-webkit-details-marker{display:none}
.tb-chip summary:hover,.tb-chip[open] summary{border-color:#ffffff55}
.tb-chip summary:focus-visible{outline:2px solid #ffb454;outline-offset:2px}
.tb-av{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-weight:900;font-size:13px;color:#1a1208;flex:0 0 auto}
.tb-on{color:#7be0a8;font-weight:800}
.tb-on::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#7be0a8;margin-right:5px;vertical-align:1px}
.tb-pop{position:absolute;right:0;top:calc(100% + 6px);z-index:60;min-width:230px;max-width:300px;background:#1b1728;border:1px solid #ffffff2a;
  border-radius:14px;padding:10px 12px;box-shadow:0 12px 30px #000a;font-weight:600}
.tb-pop h4{margin:2px 0 6px;font:800 12px/1.2 Nunito,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.06em;color:#b3abc6}
.tb-pop ul{list-style:none;margin:0 0 8px;padding:0;display:flex;flex-direction:column;gap:5px}
.tb-pop li{display:flex;gap:6px;align-items:baseline}
.tb-pop li small{color:#b3abc6;font-weight:600}
.tb-pop p{margin:0 0 8px;color:#b3abc6;font-size:13px}
.tb-pop a{color:#ffb454;font-weight:800;text-decoration:none}
.tb-links{display:flex;flex-direction:column;gap:6px}
.tb-pop a:hover{text-decoration:underline}
a.tb-login{display:inline-block;font:800 14px/1.2 Nunito,system-ui,sans-serif;color:var(--ink,#f3eee6);text-decoration:none;padding:6px 12px;
  border-radius:99px;background:#0006;border:1px solid #ffffff22;white-space:nowrap}
a.tb-login:hover{border-color:#ffffff55}
.tb-toasts{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;display:flex;flex-direction:column;gap:8px;
  width:min(420px,calc(100vw - 24px));pointer-events:none}
.tb-toast{pointer-events:auto;display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:#1b1728;color:#f3eee6;border:1px solid #ffb45488;
  border-radius:14px;padding:10px 12px;box-shadow:0 12px 30px #000c;font:600 15px/1.35 Nunito,system-ui,sans-serif;animation:tb-in .25s ease-out}
.tb-toast p{margin:0;flex:1 1 180px}
.tb-toast button{font:800 14px Nunito,system-ui,sans-serif;border-radius:10px;padding:6px 12px;cursor:pointer;border:1px solid #ffffff33;background:#2a2340;color:#f3eee6}
.tb-toast button.tb-go{background:#ffb454;border-color:#ffb454;color:#2a1a05}
/* Dans le salon d'attente : couleurs héritées du jeu, qui peut être clair ou sombre. */
.tb-inv{margin:12px 0}
.tb-inv h4{margin:0 0 6px;font:800 12px/1.2 Nunito,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.06em;opacity:.75}
.tb-inv ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;max-height:210px;overflow:auto}
.tb-inv li{display:flex;align-items:center;gap:8px;margin:0;padding:5px 8px 5px 10px;border:1px solid #8886;border-radius:10px;background:none}
.tb-inv li i{flex:0 0 auto;width:9px;height:9px;border-radius:50%;background:#8888}
.tb-inv li.on i{background:#3fbf78}
.tb-inv li span{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}
.tb-inv li small{opacity:.7;font-weight:600}
.tb-inv li button{flex:0 0 auto!important}
label.tb-notif{display:flex!important;align-items:flex-start;gap:8px;margin:12px 0 0;cursor:pointer;font-size:14px}
label.tb-notif input{width:auto;margin:3px 0 0;flex:0 0 auto}
.tb-sure{background:#b3362b!important;border-color:#b3362b!important;color:#fff!important}
@keyframes tb-in{from{opacity:0;transform:translateY(10px)}}
@media (prefers-reduced-motion:reduce){.tb-toast{animation:none}}
@media (max-width:560px){.tb-chip .tb-name{display:none}}
`;

// Couleur d'avatar stable, tirée du pseudo.
function hue(name){ let h = 0; for(const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; }

const T = {
  game:null, nickKey:null, sb:null, session:null, me:null,
  friends:[], names:{}, online:new Map(), live:[], presence:null, seenInvites:new Set(),
  listeners:[],
  on:false, actAt:0, lock:null, locking:false, play:false, mine:false, title:'', sureT:null, invited:new Map()
};

function client(){
  if(T.sb) return T.sb;
  const cfg = window.TABLEE_CONFIG;
  if(!cfg || !cfg.supabaseUrl || !cfg.supabaseKey || !window.supabase) return null;
  // Même stockage que le hub : la session ouverte sur l'accueil est reprise ici.
  // detectSessionInUrl:false car les jeux ont leurs propres paramètres d'URL (?join=CODE).
  return window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth:{ detectSessionInUrl:false } });
}

/* ===== Pastille ===== */
function bars(){ return Array.from(document.querySelectorAll('[data-tablee-bar]')); }

function renderBar(){
  const html = barHTML();
  bars().forEach(el => {
    const wasOpen = !!el.querySelector('details[open]');
    el.innerHTML = html;
    if(wasOpen){ const d = el.querySelector('details'); if(d) d.open = true; }
  });
  fillSalon();
}

function barHTML(){
  if(!T.sb) return '';
  if(!T.session) return `<a class="tb-login" href="${esc(hub())}" title="Créez un compte ou connectez-vous pour retrouver vos amis">Se connecter</a>`;
  if(!T.me) return `<a class="tb-login" href="${esc(hub())}" title="Choisissez votre pseudo sur l'accueil">Choisir un pseudo</a>`;
  const on = T.friends.filter(id => T.online.has(id))
    .sort((a, b) => (T.names[a] || '').localeCompare(T.names[b] || ''));
  const name = T.me.username;
  const list = on.length
    ? `<ul>${on.map(id => { const g = T.online.get(id); return `<li><span class="tb-on"></span><span>${esc(T.names[id] || '…')}</span>${g ? `<small>joue à ${esc(gameName(g))}</small>` : '<small>sur l\'accueil</small>'}</li>`; }).join('')}</ul>`
    : `<p>${T.friends.length ? 'Aucun ami en ligne pour le moment.' : 'Pas encore d\'amis : ajoutez-en depuis l\'accueil.'}</p>`;
  return `<details class="tb-chip">
    <summary title="Votre compte Tablée"><span class="tb-av" style="background:hsl(${hue(name)} 75% 68%)">${esc(name[0].toUpperCase())}</span><span class="tb-name">${esc(name)}</span>${on.length ? `<span class="tb-on">${on.length}</span>` : ''}</summary>
    <div class="tb-pop"><h4>Amis en ligne</h4>${list}<div class="tb-links"><a href="${esc(hub() + 'profil/')}">Mon profil et mes succès →</a><a href="${esc(hub())}">Amis et invitations sur l'accueil →</a></div></div>
  </details>`;
}

/* ===== Bannières d'invitation ===== */
function toastBox(){
  let box = document.querySelector('.tb-toasts');
  if(!box){ box = document.createElement('div'); box.className = 'tb-toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
  return box;
}

async function showInvite(inv){
  if(T.seenInvites.has(inv.id)) return;
  T.seenInvites.add(inv.id);
  if(!T.names[inv.sender]){
    const { data } = await T.sb.from('profiles').select('id,username').eq('id', inv.sender).maybeSingle();
    if(data) T.names[data.id] = data.username;
  }
  const el = document.createElement('div');
  el.className = 'tb-toast';
  el.innerHTML = `<p><b>${esc(T.names[inv.sender] || 'Un ami')}</b> vous invite à ${esc(gameName(inv.game))}.</p>
    <button class="tb-go" type="button">Rejoindre</button><button type="button">Plus tard</button>`;
  const [go, later] = el.querySelectorAll('button');
  go.addEventListener('click', async () => {
    go.disabled = true;
    await T.sb.from('invites').delete().eq('id', inv.id);
    location.href = gameUrl(inv.game, inv.code);
  });
  // « Plus tard » garde l'invitation : elle reste visible sur l'accueil.
  later.addEventListener('click', () => el.remove());
  toastBox().appendChild(el);
}

/* ===== Partage du lien d'un salon ===== */
// Au doigt : le menu de partage du téléphone. À la souris : copie du lien.
async function share(url){
  if(navigator.share && window.matchMedia && matchMedia('(pointer:coarse)').matches){
    try{ await navigator.share({ title:gameName(T.game) + ' · Tablée', text:'Rejoins ma partie de ' + gameName(T.game) + ' :', url }); return; }
    catch(e){ if(e && e.name === 'AbortError') return; }   // menu refermé par le joueur
  }
  let ok = false;
  try{ await navigator.clipboard.writeText(url); ok = true; }catch(e){}
  note(ok ? 'Lien copié : collez-le à vos amis.' : 'Copie impossible ici : sélectionnez le lien ou donnez le code.');
}
function note(text){
  const el = document.createElement('div');
  el.className = 'tb-toast';
  el.innerHTML = `<p>${esc(text)}</p>`;
  toastBox().appendChild(el);
  setTimeout(() => el.remove(), 3000);
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-tablee-share]');
  if(!b) return;
  e.preventDefault(); e.stopPropagation();
  share(b.getAttribute('data-tablee-share'));
}, true);

/* ===== Salon d'attente : inviter ses amis, être prévenu ===== */
const AGAIN_MS = 30000;   // une invitation peut être renvoyée après ce délai
const inviteKey = (code, id) => code + ':' + id;
function inviteHTML(code){
  if(!T.sb || !T.me || !T.friends.length || !/^[A-Z0-9]{4}$/.test(code)) return '';
  const list = T.friends.slice().sort((a, b) => (T.online.has(b) - T.online.has(a)) || (T.names[a] || '').localeCompare(T.names[b] || ''));
  return `<div class="tb-inv"><h4>Inviter un ami</h4><ul>${list.map(id => {
    const on = T.online.has(id), g = T.online.get(id), sent = Date.now() - (T.invited.get(inviteKey(code, id)) || 0) < AGAIN_MS;
    return `<li class="${on ? 'on' : ''}"><i title="${on ? 'En ligne' : 'Hors ligne'}"></i><span>${esc(T.names[id] || '…')}${on && g ? ` <small>joue à ${esc(gameName(g))}</small>` : ''}</span>
      <button class="btn small" type="button" data-tb-invite="${esc(id)}" data-tb-code="${esc(code)}"${sent ? ' disabled' : ''}>${sent ? 'Invité ✓' : 'Inviter'}</button></li>`;
  }).join('')}</ul></div>`;
}
// Notifications du système : sur ordinateur seulement (sur téléphone, une simple page web n'y a pas droit).
const canNotify = () => 'Notification' in window && Notification.permission !== 'denied' && !(window.matchMedia && matchMedia('(pointer:coarse)').matches);
const notifyOn = () => canNotify() && Notification.permission === 'granted' && ls('tablee.notif') === 'on';
function notifHTML(){
  return canNotify() ? `<label class="tb-notif"><input type="checkbox" data-tb-notif${notifyOn() ? ' checked' : ''}> <span>Me prévenir par une notification quand c'est à moi et que je suis sur une autre page</span></label>` : '';
}
// Les jeux redessinent leur page : on ne réécrit un emplacement que s'il est neuf ou si son contenu change.
function fillSalon(){
  const put = (el, html) => { if(el._tb === html && (el.firstChild || !html)) return; el._tb = html; el.innerHTML = html; };
  document.querySelectorAll('[data-tablee-invite]').forEach(el => {
    const ul = el.querySelector('ul'), y = ul ? ul.scrollTop : 0;
    put(el, inviteHTML(el.getAttribute('data-tablee-invite')));
    if(y && el.querySelector('ul')) el.querySelector('ul').scrollTop = y;
  });
  document.querySelectorAll('[data-tablee-notif]').forEach(el => put(el, notifHTML()));
}
async function invite(id, code){
  const k = inviteKey(code, id);
  T.invited.set(k, Date.now()); fillSalon();
  let error = null;
  try{ ({ error } = await T.sb.from('invites').insert({ recipient:id, game:T.game, code })); }catch(e){ error = e; }
  if(error){ T.invited.delete(k); fillSalon(); return note('Invitation impossible pour l\'instant. Réessayez, ou envoyez le lien.'); }
  setTimeout(fillSalon, AGAIN_MS + 200);
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-tb-invite]');
  if(!b || b.disabled) return;
  e.preventDefault(); e.stopPropagation();
  invite(b.getAttribute('data-tb-invite'), b.getAttribute('data-tb-code'));
}, true);
document.addEventListener('change', async e => {
  const i = e.target;
  if(!i.matches || !i.matches('[data-tb-notif]')) return;
  if(!i.checked) ls('tablee.notif', 'off');
  else {
    let p = Notification.permission;
    try{ if(p === 'default') p = await Notification.requestPermission(); }catch(x){}
    ls('tablee.notif', p === 'granted' ? 'on' : 'off');
    if(p !== 'granted') note('Le navigateur n\'a pas autorisé les notifications.');
  }
  document.querySelectorAll('[data-tablee-notif]').forEach(el => { el._tb = null; });
  fillSalon();
});

/* ===== « À vous de jouer » quand l'onglet est caché ===== */
function paintTitle(){
  if(!T.title) return;
  const t = T.mine && document.hidden ? '● À vous de jouer · ' + gameName(T.game) : T.title;
  if(document.title !== t) document.title = t;
}
document.addEventListener('visibilitychange', paintTitle);
function sync(o){
  const was = T.mine;
  T.on = !!(o && o.on); T.actAt = Date.now(); awake();
  T.play = !!(o && o.play); T.mine = !!(o && o.mine);
  if(!T.play) calm(); else if(T.sureT) paintQuit(true);
  paintTitle();
  if(T.mine && !was && document.hidden && notifyOn()){
    try{
      const n = new Notification(gameName(T.game), { body:'C\'est à vous de jouer.', tag:'tablee-' + T.game });
      n.onclick = () => { window.focus(); n.close(); };
    }catch(e){}
  }
}

/* ===== Écran allumé pendant une partie ===== */
// Relâché quand la partie est finie, ou après 10 minutes sans geste ni coup joué (batterie).
const IDLE_MS = 10 * 60e3;
async function awake(){
  if(!('wakeLock' in navigator)) return;
  const want = T.on && !document.hidden && Date.now() - T.actAt < IDLE_MS;
  if(!want){ if(T.lock){ const l = T.lock; T.lock = null; l.release().catch(() => {}); } return; }
  if(T.lock || T.locking) return;
  T.locking = true;
  try{
    const l = await navigator.wakeLock.request('screen');
    l.addEventListener('release', () => { if(T.lock === l) T.lock = null; });   // le navigateur le retire quand l'onglet est caché
    T.lock = l;
  }catch(e){}   // refusé (batterie faible, réglage du téléphone) : l'écran s'éteint comme d'habitude
  T.locking = false;
  if(T.lock && !T.on) awake();
}
document.addEventListener('visibilitychange', awake);
document.addEventListener('pointerdown', () => { T.actAt = Date.now(); if(T.on && !T.lock) awake(); }, { capture:true, passive:true });
setInterval(() => { if(T.lock) awake(); }, 60e3);

/* ===== Quitter une partie en ligne : un second clic confirme (la place est perdue) ===== */
const QUIT = '#quit,[data-act="leave"]';
function paintQuit(on){
  document.querySelectorAll(QUIT).forEach(b => { b.classList.toggle('tb-sure', on); if(on) b.textContent = 'Confirmer ?'; else if(b.textContent === 'Confirmer ?') b.textContent = 'Quitter'; });
}
function calm(){ if(!T.sureT) return; clearTimeout(T.sureT); T.sureT = null; paintQuit(false); }
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest(QUIT);
  if(!b || !T.play) return;
  if(T.sureT) return calm();   // second clic : le jeu fait le reste
  e.preventDefault(); e.stopPropagation();
  T.sureT = setTimeout(calm, 4000);
  paintQuit(true);
  note('Vous perdrez votre place dans la partie. Touchez encore « Confirmer ? » pour quitter.');
}, true);

/* ===== Données ===== */
async function loadFriends(){
  const uid = T.me.id;
  const { data } = await T.sb.from('friendships').select('requester,addressee,status').eq('status', 'accepted');
  T.friends = (data || []).map(l => l.requester === uid ? l.addressee : l.requester);
  const missing = T.friends.filter(id => !T.names[id]);
  if(missing.length){
    const r = await T.sb.from('profiles').select('id,username').in('id', missing);
    (r.data || []).forEach(p => T.names[p.id] = p.username);
  }
  if(T.presence) T.presence.setFriends(T.friends);
}

function stopLive(){
  T.live.forEach(c => T.sb.removeChannel(c)); T.live = [];
  if(T.presence){ T.presence.stop(); T.presence = null; }
  T.online = new Map();
}

function startLive(){
  stopLive();
  const uid = T.me.id;
  // Invitations reçues et changements d'amitié, en direct.
  const db = T.sb.channel('tablee-game-' + uid + '-' + Math.random().toString(36).slice(2, 8))
    .on('postgres_changes', { event:'INSERT', schema:'public', table:'invites', filter:'recipient=eq.' + uid }, ({ new:inv }) => { if(inv) showInvite(inv); })
    .on('postgres_changes', { event:'*', schema:'public', table:'friendships' }, async () => { await loadFriends(); renderBar(); })
    .subscribe();
  // Présence « en ligne, joue à … », visible seulement par ses amis (shared/presence.js).
  if(window.TableePresence){
    T.presence = window.TableePresence.start(T.sb, uid, { g:T.game }, online => { T.online = online; renderBar(); });
    T.presence.setFriends(T.friends);
  }
  T.live = [db];
}

async function onSession(session){
  const prev = T.session && T.session.user.id;
  T.session = session;
  if(!session){ T.me = null; T.friends = []; stopLive(); renderBar(); emit(); return; }
  if(prev === session.user.id && T.me) return;
  const { data } = await T.sb.from('profiles').select('id,username').eq('id', session.user.id).maybeSingle();
  T.me = data || null;
  if(T.me){
    T.names[T.me.id] = T.me.username;
    if(T.nickKey){ try{ localStorage.setItem(T.nickKey, T.me.username); }catch(e){} }
    // Pré-remplit les champs « Pseudo » encore vides.
    document.querySelectorAll('input#nick, input#nick2').forEach(i => { if(!i.value.trim()) i.value = T.me.username; });
    await loadFriends();
    startLive();
    // Invitations arrivées pendant le chargement de la page (moins de 10 minutes).
    const r = await T.sb.from('invites').select('id,sender,recipient,game,code,created_at')
      .eq('recipient', T.me.id).gte('created_at', new Date(Date.now() - 10 * 60e3).toISOString());
    (r.data || []).forEach(inv => { if(!(inv.game === T.game && new URLSearchParams(location.search).get('join') === inv.code)) showInvite(inv); });
  } else stopLive();
  renderBar(); emit();
}

function emit(){ const p = T.me ? { id:T.me.id, username:T.me.username } : null; T.listeners.forEach(f => { try{ f(p); }catch(e){} }); }

/* ===== API ===== */
window.Tablee = {
  init(opts){
    T.game = opts && opts.game || null;
    T.nickKey = opts && opts.nickKey || null;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    T.title = document.title;
    // Pour l'accueil : derniers jeux ouverts, et lien « Reprendre » qui rouvre la partie solo sauvegardée.
    if(T.game){
      let l; try{ l = JSON.parse(ls('tablee.recent') || '[]'); }catch(e){ l = []; }
      ls('tablee.recent', JSON.stringify([T.game].concat(Array.isArray(l) ? l.filter(x => x !== T.game) : []).slice(0, 8)));
      if(new URLSearchParams(location.search).has('resume')){
        history.replaceState(null, '', location.pathname);
        const b = document.querySelector('[data-act="resume"]'); if(b) b.click();
      }
    }
    paintTitle();
    // Les emplacements du salon sont remplis dès que le jeu redessine sa page.
    let queued = false;
    new MutationObserver(() => {
      if(queued) return;
      queued = true;
      queueMicrotask(() => { queued = false; fillSalon(); });
    }).observe(document.body, { childList:true, subtree:true });
    fillSalon();
    T.sb = client();
    if(!T.sb){ renderBar(); return; }
    if(T.started) return;
    T.started = true;
    T.sb.auth.onAuthStateChange((event, session) => { setTimeout(() => onSession(session), 0); });
  },
  // Appelé avec { id, username } quand le profil est connu, ou null sans compte.
  onProfile(fn){ T.listeners.push(fn); if(T.me) fn({ id:T.me.id, username:T.me.username }); },
  // Client Supabase unique de la page : le multijoueur (shared/net.js) passe aussi par lui,
  // pour n'ouvrir qu'une connexion temps réel par joueur.
  client(){ T.sb = client(); return T.sb; },
  get profile(){ return T.me ? { id:T.me.id, username:T.me.username } : null; },
  // Appelé par le jeu à chaque affichage : on = partie en cours (solo ou en ligne), play = partie en ligne en cours, mine = c'est à ce joueur.
  sync,
  // Jeu de la page et clé de son pseudo (utilisés par shared/lobby.js).
  get game(){ return T.game; },
  get nickKey(){ return T.nickKey; }
};
})();
