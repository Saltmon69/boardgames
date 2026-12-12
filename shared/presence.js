// Tablée : présence « en ligne » visible seulement par ses amis.
// Utilisé par le hub (index.html) et par shared/tablee.js dans les jeux.
//
// Chaque joueur s'annonce sur son propre canal privé « tablee-u-<son id> » et écoute celui de
// chacun de ses amis. Les règles de supabase/schema.sql (table realtime.messages) n'autorisent
// à écouter un canal que son propriétaire et ses amis : un inconnu ne voit plus qui est en ligne.
// Sans ces règles (SQL pas encore relancé), personne n'apparaît en ligne, mais rien ne casse.
//
//   const p = TableePresence.start(sb, monId, { g:'butin' }, online => { ... });
//   p.setFriends([id1, id2]);   // à rappeler quand la liste d'amis change
//   p.stop();
// online est une Map : id d'un ami en ligne → jeu auquel il joue (ou null s'il est sur l'accueil).
(function(){
'use strict';

const topic = id => 'tablee-u-' + id;

function start(sb, uid, meta, onChange){
  const online = new Map(), watched = new Map();
  let stopped = false;
  const emit = () => { if(!stopped) onChange(new Map(online)); };

  // Son propre canal : on y annonce sa présence (et le jeu en cours).
  const own = sb.channel(topic(uid), { config:{ private:true, presence:{ key:uid } } });
  own.subscribe(s => { if(s === 'SUBSCRIBED') own.track(meta || {}).catch(() => {}); });

  function watch(id){
    const ch = sb.channel(topic(id), { config:{ private:true } });
    ch.on('presence', { event:'sync' }, () => {
      const metas = ch.presenceState()[id] || [];
      if(metas.length) online.set(id, metas.map(m => m && m.g).find(Boolean) || null);
      else online.delete(id);
      emit();
    }).subscribe();
    watched.set(id, ch);
  }

  return {
    setFriends(ids){
      if(stopped) return;
      const want = new Set((ids || []).filter(id => id && id !== uid));
      let changed = false;
      for(const [id, ch] of watched){
        if(!want.has(id)){ sb.removeChannel(ch); watched.delete(id); if(online.delete(id)) changed = true; }
      }
      want.forEach(id => { if(!watched.has(id)) watch(id); });
      if(changed) emit();
    },
    stop(){
      stopped = true;
      try{ own.untrack(); }catch(e){}
      sb.removeChannel(own);
      watched.forEach(ch => sb.removeChannel(ch));
      watched.clear(); online.clear();
    }
  };
}

window.TableePresence = { start };
})();
