// Tablée : les parties finies comptent dans le profil du joueur (statistiques et succès).
// À inclure après shared/tablee.js, shared/results.js et shared/achievements.js.
//
// - Partie solo : la page appelle TableeStats.solo(G) à chaque sauvegarde ; quand la partie est
//   finie, le résultat est envoyé une fois (fonction record_solo de supabase/schema.sql).
// - Partie en ligne : c'est le serveur de jeu qui enregistre (server/stats.js) ;
//   shared/net-server.js appelle TableeStats.online(gid) pour afficher les succès débloqués.
// Sans compte, rien n'est envoyé (et la partie ne sera pas comptée plus tard).
(function(){
'use strict';

const { ls, esc } = window.TableeUtil;   // shared/util.js
const DONE_KEY = 'tablee.recorded';
const done = () => { try{ return JSON.parse(ls(DONE_KEY) || '[]'); }catch(e){ return []; } };
const markDone = gid => { const l = done().filter(x => x!==gid); l.push(gid); ls(DONE_KEY, JSON.stringify(l.slice(-60))); };
const seenOnline = new Set();

function toast(html){
  let box = document.querySelector('.tb-toasts');
  if(!box){ box = document.createElement('div'); box.className = 'tb-toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
  const el = document.createElement('div');
  el.className = 'tb-toast';
  el.innerHTML = html + '<button type="button">OK</button>';
  el.querySelector('button').addEventListener('click', () => el.remove());
  box.appendChild(el);
  setTimeout(() => el.remove(), 9000);
}

// Compare les succès avec ceux déjà vus sur ce navigateur et annonce les nouveaux.
async function announce(){
  const me = window.Tablee && Tablee.profile, sb = me && Tablee.client();
  if(!sb || !window.TableeAchievements) return;
  const { data, error } = await sb.from('matches').select('game,mode,won,rank,players,humans,level,played_at')
    .eq('user_id', me.id).order('played_at', { ascending:false }).limit(2000);
  if(error || !data) return;
  const key = 'tablee.badges.' + me.id;
  let known; try{ known = new Set(JSON.parse(ls(key) || '[]')); }catch(e){ known = new Set(); }
  const got = TableeAchievements.compute(data).filter(a => a.got);
  const fresh = got.filter(a => !known.has(a.id));
  ls(key, JSON.stringify(got.map(a => a.id)));
  if(!fresh.length) return;
  const prof = new URL('../profil/', location.href).href;
  const names = fresh.slice(0, 3).map(a => `${a.icon} <b>${esc(a.name)}</b>`).join(', ') + (fresh.length > 3 ? ` et ${fresh.length - 3} autre(s)` : '');
  toast(`<p>${fresh.length > 1 ? 'Succès débloqués' : 'Succès débloqué'} : ${names}. <a href="${esc(prof)}" style="color:#ffb454;font-weight:800">Voir mon profil</a></p>`);
}

window.TableeStats = {
  solo(G){
    if(!G || G.phase!=='over' || !G.gid || !Array.isArray(G.players) || !window.TableeResults) return;
    const gid = 's-' + G.gid;
    if(done().includes(gid)) return;
    markDone(gid);
    const me = window.Tablee && Tablee.profile, sb = me && Tablee.client();
    const i = G.players.findIndex(p => !p.bot);
    if(!sb || i < 0 || !Tablee.game) return;
    const r = TableeResults.of(G, i);
    sb.rpc('record_solo', { p_game:Tablee.game, p_gid:gid, p_rank:r.rank, p_players:r.players, p_level:r.level })
      .then(({ data, error }) => {
        if(error) return console.warn('Tablée : partie non comptée dans le profil', error.message);
        if(data==='ok') announce();
      });
  },
  online(gid){
    if(!gid || seenOnline.has(gid) || !(window.Tablee && Tablee.profile)) return;
    seenOnline.add(gid);
    // Le serveur enregistre la partie dès qu'elle finit : on lui laisse quelques secondes.
    setTimeout(announce, 4000);
  }
};
})();
