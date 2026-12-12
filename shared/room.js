// Tablée : salon temps réel générique (présence + messages) sur la connexion unique du joueur.
//
// Brique de base du multijoueur, sans règle de jeu :
// - shared/net.js (Expédition, Néocité, Chaudron, Butin : l'hôte garde l'état et l'envoie à chacun)
//   s'en sert pour obtenir la connexion ;
// - Écho stellaire (chaque joueur publie son propre état dans la présence et répond lui-même
//   aux questions sur son secteur caché) s'en sert directement.
// Un futur jeu peut choisir l'un ou l'autre modèle sans rouvrir de connexion.
//
//   const room = await TableeRoom.join('monjeu-abcd');
//   room.peers()            → [{ peer, isMe, sameTab, presence }]
//   room.presence({ ... })  → publie (fusionne) son état dans la présence
//   room.onPeers(fn)        → fn({ peers }) à chaque changement ; renvoie de quoi se désabonner
//   room.send(evt, data) / room.on(evt, fn) → messages « broadcast »
//   room.leave()
(function(){
'use strict';

const rid = () => Math.random().toString(36).slice(2, 10);

// Le client Supabase de la page : celui de shared/tablee.js (une seule connexion temps réel
// par joueur, avec son compte s'il est connecté), sinon un client anonyme propre au salon.
function client(){
  if(window.Tablee && window.Tablee.client){
    const c = window.Tablee.client();
    if(c) return { sb:c, shared:true };
  }
  const C = window.TABLEE_CONFIG;
  if(!C || !C.supabaseUrl || !C.supabaseKey || !window.supabase) return null;
  const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey,
    { auth:{ persistSession:false, autoRefreshToken:false, detectSessionInUrl:false, storageKey:'tablee-rt-' + rid() } });
  return { sb, shared:false };
}

function join(name, opts){
  opts = opts || {};
  const c = client();
  if(!c) return Promise.reject(new Error('Supabase non configuré'));
  const me = opts.key || rid() + rid();
  return new Promise((res, rej) => {
    const ch = c.sb.channel(name, { config:{ presence:{ key:me }, broadcast:{ self:false } } });
    let cur = [], subs = [], mine = {}, done = false;
    const rebuild = () => {
      cur = Object.entries(ch.presenceState()).map(([k, a]) => {
        const last = a[a.length - 1] || {};
        return { peer:k, isMe:k === me, sameTab:k === me, presence:(last.p && typeof last.p === 'object') ? last.p : {} };
      });
      subs.forEach(f => { try{ f({ peers:cur }); }catch(e){ console.warn(e); } });
    };
    ch.on('presence', { event:'sync' }, rebuild);
    const room = {
      name, key:me,
      peers:() => cur,
      connected:() => true,
      presence:async p => { mine = Object.assign({}, mine, p); await ch.track({ p:mine }); },
      onPeers:f => { subs.push(f); return () => { subs = subs.filter(x => x !== f); }; },
      send:(event, payload) => ch.send({ type:'broadcast', event, payload }).catch(() => {}),
      on:(event, f) => { ch.on('broadcast', { event }, ({ payload }) => f(payload)); return room; },
      leave:async () => {
        try{ await ch.untrack(); }catch(e){}
        await c.sb.removeChannel(ch);
        // La connexion partagée sert encore au compte (amis, invitations) : on ne la coupe pas.
        if(!c.shared){ try{ c.sb.realtime.disconnect(); }catch(e){} }
      }
    };
    ch.subscribe(st => {
      if(st === 'SUBSCRIBED'){
        // Après une reconnexion, on republie sa présence.
        if(done){ ch.track({ p:mine }).catch(() => {}); return; }
        done = true; res(room);
      }
      else if((st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') && !done){ done = true; rej(new Error(st)); }
    });
  });
}

window.TableeRoom = { client, join };
})();
