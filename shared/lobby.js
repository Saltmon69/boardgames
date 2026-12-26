// Tablée : salons publics et partie rapide (étape 2 de la feuille de route).
//
// À inclure après shared/util.js, shared/config.js et shared/net-server.js. Le module remplit tout seul,
// à chaque affichage, les emplacements suivants de la page :
//   <div data-tablee-public="senat"></div>   bouton « Partie rapide » + parties ouvertes de ce jeu
//   <div data-tablee-public=""></div>        sur l'accueil : tous les jeux (avec un choix du jeu)
//   <p data-tablee-wait></p>                 chez un invité sans hôte : ce qui bloque, si le serveur est injoignable
//   <div data-tablee-pubflag></div>          dans le salon d'attente : case « Salon public » du chef de salle
// Un bloc marqué data-tablee-panel (et caché au départ) est montré seulement si un serveur de jeu est configuré.
//
// Tout passe par le serveur de jeu (server/) : sans lui (adresse vide, serveur éteint, bloqueur de pub),
// les parties publiques ne sont pas disponibles et les jeux marchent comme avant, avec un code.
(function(){
'use strict';

const { esc, ls, ss } = window.TableeUtil;   // shared/util.js
const S = window.TableeServerNet;            // shared/net-server.js
const NAMES = { butin:'Butin', chaudron:'Chaudron', couronnes:'Couronnes', expedition:'Expédition',
                neocite:'Néocité', senat:'Sénat', jade:'Jade', delta:'Delta', odyssee:'Odyssée', safari:'Safari', 'groupe-b':'Groupe B', vapeur:'Vapeur', atout:'Atout', mascarade:'Mascarade', azulejo:'Azulejo' };
const POLL_MS = 8000;        // rafraîchissement de la liste
const ASK_MS = 5000;         // délai de réponse du serveur
const IDLE_MS = 20000;       // connexion de la liste fermée quand plus rien ne l'affiche

const CSS = `
.tl-pub{margin-top:14px}
.tl-pub .tl-quick{width:100%}
.tl-pub h4{margin:14px 0 6px;font:800 12px/1.2 Nunito,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.06em;opacity:.75}
.tl-pub ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.tl-pub li{display:flex;align-items:center;gap:8px;background:#0003;border:1px solid #ffffff1a;border-radius:10px;padding:6px 8px 6px 10px}
.tl-pub li .tl-who{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tl-pub li .tl-who small{display:block;opacity:.7;font-size:12px}
.tl-pub li .tl-n{flex:0 0 auto;font-weight:800;font-size:14px;opacity:.85}
.tl-pub li button{flex:0 0 auto}
.tl-pub .tl-note{margin:8px 0 0;font-size:13px;opacity:.75}
.tl-pub .tl-err{margin:8px 0 0;font-size:13px;color:#ff8a7a}
.tl-pub .tl-pick{display:flex;gap:8px;align-items:center}
.tl-pub .tl-pick select{flex:1 1 auto;min-width:0;font:inherit;padding:8px 10px;border-radius:10px;background:#0004;color:inherit;border:1px solid #ffffff33}
.tl-pub .tl-pick .tl-quick{width:auto;flex:0 0 auto}
label.tl-flag{display:flex!important;align-items:flex-start;gap:8px;margin:10px 0 4px;cursor:pointer;font-size:14px}
label.tl-flag input{width:auto;margin:3px 0 0;flex:0 0 auto}
`;

const L = { ws:null, wait:[], lists:new Map(), err:'', msg:'', busy:false, pick:'', idleT:null, pollT:null, polling:false };
const enabled = () => !!(S && S.enabled());

/* ===== Connexion au serveur (une seule, ouverte seulement quand la liste est affichée) ===== */
function sock(){
  if(L.ws && L.ws.readyState <= 1) return L.ws;
  const ws = new WebSocket(S.url());
  L.ws = ws;
  ws.onmessage = e => {
    let m; try{ m = JSON.parse(e.data); }catch(x){ return; }
    if(!m || typeof m.t!=='string') return;
    L.wait.slice().forEach(w => { if(w.f(m)){ L.wait.splice(L.wait.indexOf(w), 1); clearTimeout(w.t); w.ok(m); } });
  };
  ws.onclose = ws.onerror = () => {
    if(L.ws===ws) L.ws = null;
    L.wait.splice(0).forEach(w => { clearTimeout(w.t); w.ko(new Error('closed')); });
  };
  return ws;
}
// Envoie une demande et attend la réponse du même type.
function ask(obj){
  return new Promise((ok, ko) => {
    let ws;
    try{ ws = sock(); }catch(e){ return ko(e); }
    const w = { f:m => m.t===obj.t && (m.game || '')===(obj.game || ''), ok, ko, t:setTimeout(() => {
      L.wait.splice(L.wait.indexOf(w), 1); ko(new Error('timeout'));
    }, ASK_MS) };
    L.wait.push(w);
    const send = () => ws.send(JSON.stringify(obj));
    if(ws.readyState===1) send(); else ws.addEventListener('open', send, { once:true });
  });
}
function closeSock(){ if(L.ws){ const w = L.ws; L.ws = null; try{ w.close(1000); }catch(e){} } }

/* ===== Liens ===== */
// Page du jeu, depuis l'accueil ou depuis la page d'un autre jeu.
function gameHref(game, q){
  const here = window.Tablee && window.Tablee.game;
  if(here===game) return location.pathname + q;
  return new URL((here ? '../' : '') + game + '/' + q, location.href).href;
}
// Le pseudo tapé dans le menu du jeu est gardé avant de recharger la page.
function keepNick(){
  const k = window.Tablee && window.Tablee.nickKey;
  const i = document.getElementById('nick2') || document.getElementById('nick');
  const v = i && i.value.trim().slice(0, 20);
  if(k && v) ls(k, v);
}
function go(game, code, create){
  keepNick();
  if(create) ss('tablee.pub', game + '-' + code);   // lu par shared/net-server.js : le salon sera public
  location.href = gameHref(game, (create ? '?create=' : '?join=') + encodeURIComponent(code));
}

async function quick(game){
  if(L.busy || !NAMES[game]) return;
  L.busy = true; L.msg = ''; paint();
  try{
    const r = await ask({ t:'quick', game });
    if(!r.code){ L.msg = r.why==='busy' ? 'Le serveur est plein pour le moment, réessayez dans un instant.' : 'Partie rapide impossible.'; return; }
    return go(game, r.code, !!r.create);
  }catch(e){ L.msg = 'Le serveur de jeu ne répond pas : la partie rapide est indisponible.'; }
  finally{ L.busy = false; paint(); }
}

/* ===== Affichage ===== */
function listHTML(key, all){
  const list = L.lists.get(key);
  if(L.err) return `<p class="tl-err">${esc(L.err)}</p>`;
  if(!list) return '<p class="tl-note">Recherche des parties ouvertes…</p>';
  if(!list.length) return `<p class="tl-note">Aucune partie ouverte pour le moment. « Partie rapide » en ouvre une : les prochains joueurs vous y rejoindront.</p>`;
  return `<ul>${list.map(r => `<li>
      <span class="tl-who">${all ? `<b>${esc(NAMES[r.game] || r.game)}</b> · ` : ''}Partie de ${esc(r.nick || 'Joueur')}<small>Code ${esc(r.code)}${r.bots ? ` · ${r.bots} bot${r.bots > 1 ? 's' : ''} en renfort` : ''}</small></span>
      <span class="tl-n" title="Joueurs dans le salon">${r.n}/${r.max}</span>
      <button class="btn small" type="button" data-tl-join="${esc(r.code)}" data-tl-game="${esc(r.game)}">Rejoindre</button>
    </li>`).join('')}</ul>`;
}
function publicHTML(game){
  const all = !game;
  const pick = L.pick || Object.keys(NAMES)[0];
  const btn = g => `<button class="btn primary tl-quick" type="button" data-tl-quick="${esc(g)}"${L.busy ? ' disabled' : ''}>${L.busy ? 'Recherche…' : 'Partie rapide'}</button>`;
  const top = all
    ? `<div class="tl-pick"><select aria-label="Jeu de la partie rapide" data-tl-pick>${Object.keys(NAMES).map(g => `<option value="${g}"${g===pick ? ' selected' : ''}>${esc(NAMES[g])}</option>`).join('')}</select>${btn('*')}</div>`
    : btn(game);
  return `<div class="tl-pub">${top}
    <p class="tl-note">${all ? 'Choisissez un jeu : vous' : 'Vous'} rejoignez une partie publique qui attend des joueurs, ou vous en ouvrez une.</p>
    ${L.msg ? `<p class="tl-err">${esc(L.msg)}</p>` : ''}
    <h4>Parties ouvertes</h4><div data-tl-list>${listHTML(game, all)}</div></div>`;
}
function flagHTML(){
  const c = S.current();
  if(!c || !c.ok || !c.lead || !c.lobby) return '';
  return `<label class="tl-flag"><input type="checkbox" data-tl-pub${c.pub ? ' checked' : ''}>
    <span>Salon public : visible dans « Parties ouvertes », n'importe quel joueur peut le rejoindre (et la partie rapide y place des joueurs).</span></label>`;
}

// Ne réécrit un emplacement que si son contenu a changé. On compare au texte écrit la dernière fois,
// car le navigateur reformule innerHTML (« selected » devient « selected="" ») : comparé à lui, le menu
// de choix du jeu était recréé, donc refermé, à chaque rafraîchissement.
function fill(el, html){
  if(el._tl===html && el.firstChild) return;
  el._tl = html; el.innerHTML = html;
}
const spots = () => document.querySelectorAll('[data-tablee-public]');
function paint(only){
  if(!enabled()) return;
  spots().forEach(el => {
    if(only && el.firstChild) return;
    const game = el.getAttribute('data-tablee-public') || '';
    // Choix du jeu en cours : seule la liste des parties est rafraîchie, le menu reste ouvert.
    const a = document.activeElement, list = el.querySelector('[data-tl-list]');
    if(list && !L.busy && !L.msg && a && el.contains(a) && a.matches('[data-tl-pick]')){ list.innerHTML = listHTML(game, !game); el._tl = null; return; }
    fill(el, publicHTML(game));
  });
  document.querySelectorAll('[data-tablee-pubflag]').forEach(el => {
    if(only && el.firstChild) return;
    fill(el, flagHTML());
  });
  const w = S.waiting();
  if(w) document.querySelectorAll('[data-tablee-wait]').forEach(el => { if(el.textContent!==w) el.textContent = w; });
  document.querySelectorAll('[data-tablee-panel]').forEach(el => { el.hidden = false; });
}

/* ===== Rafraîchissement ===== */
async function poll(){
  if(L.polling) return;
  clearTimeout(L.pollT); L.pollT = null;
  const els = Array.from(spots());
  if(!els.length){
    // Plus rien n'affiche la liste (une partie a commencé) : on ferme la connexion un peu plus tard.
    if(L.ws && !L.idleT) L.idleT = setTimeout(() => { L.idleT = null; if(!spots().length) closeSock(); }, IDLE_MS);
    return;
  }
  clearTimeout(L.idleT); L.idleT = null;
  if(document.visibilityState!=='hidden'){
    L.polling = true;
    const keys = [...new Set(els.map(el => el.getAttribute('data-tablee-public') || ''))];
    try{
      for(const k of keys){ const r = await ask({ t:'rooms', game:k }); L.lists.set(k, Array.isArray(r.rooms) ? r.rooms : []); }
      L.err = '';
    }catch(e){
      L.err = 'Serveur de jeu injoignable : les parties publiques sont indisponibles pour le moment. Un bloqueur de publicité peut en être la cause. Les codes de partie marchent toujours.';
    }
    L.polling = false;
    paint();
  }
  L.pollT = setTimeout(poll, POLL_MS);
}

function start(){
  if(!enabled()) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  // Les jeux redessinent leur page à chaque changement : on remplit les emplacements neufs aussitôt.
  let queued = false;
  new MutationObserver(() => {
    if(queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      paint(true);
      // Liste de nouveau affichée (retour au menu) : rafraîchie tout de suite.
      if(spots().length && !L.pollT && !L.polling) poll();
    });
  }).observe(document.body, { childList:true, subtree:true });
  document.addEventListener('visibilitychange', () => { if(document.visibilityState==='visible' && spots().length && !L.polling) poll(); });
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-tl-quick],[data-tl-join]');
    if(!b) return;
    e.preventDefault(); e.stopPropagation();
    if(b.hasAttribute('data-tl-join')) return go(b.getAttribute('data-tl-game'), b.getAttribute('data-tl-join'), false);
    const g = b.getAttribute('data-tl-quick');
    quick(g==='*' ? (L.pick || Object.keys(NAMES)[0]) : g);
  }, true);
  document.addEventListener('change', e => {
    if(e.target.matches && e.target.matches('[data-tl-pick]')){ L.pick = e.target.value; return; }
    if(e.target.matches && e.target.matches('[data-tl-pub]')) S.setPublic(e.target.checked);
  });
  paint(true);
  poll();
}

if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', start);
else start();
})();
