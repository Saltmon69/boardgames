// Sauvegarde des salons sur le disque du serveur.
//
// Un fichier JSON par salon dans le dossier de données (DATA_DIR). Au redémarrage du serveur
// (mise à jour, panne, redémarrage de la VM), les parties en cours sont rechargées et les
// joueurs se reconnectent tout seuls. L'écriture passe par un fichier temporaire puis un
// renommage : un fichier n'est jamais à moitié écrit, même si le serveur s'arrête net.
'use strict';
const fs = require('fs');
const path = require('path');

const SAVE_MS = 1000;   // au plus une écriture par salon et par seconde

function create(dir){
  if(!dir) return { save(){}, remove(){}, loadAll:() => [], flush(){} };
  fs.mkdirSync(dir, { recursive:true });
  const file = id => path.join(dir, id.replace(/[^a-z0-9-]/gi, '_') + '.json');
  const timers = new Map(), pending = new Map();

  function write(id){
    timers.delete(id);
    const get = pending.get(id);
    pending.delete(id);
    if(!get) return;
    const f = file(id), tmp = f + '.tmp';
    try{
      fs.writeFileSync(tmp, JSON.stringify(get()));
      fs.renameSync(tmp, f);
    }catch(e){ console.error('[store] écriture impossible', id, e.message); }
  }

  return {
    // get() est appelé au moment d'écrire : on sauve toujours l'état le plus récent.
    save(id, get){
      pending.set(id, get);
      if(!timers.has(id)) timers.set(id, setTimeout(() => write(id), SAVE_MS));
    },
    remove(id){
      clearTimeout(timers.get(id)); timers.delete(id); pending.delete(id);
      fs.rm(file(id), { force:true }, () => {});
    },
    loadAll(){
      const out = [];
      for(const name of fs.readdirSync(dir)){
        if(!name.endsWith('.json')) continue;
        try{ out.push(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))); }
        catch(e){ console.warn('[store] fichier illisible ignoré :', name); }
      }
      return out;
    },
    // À l'arrêt du serveur : écrit tout de suite ce qui attendait.
    flush(){ for(const id of [...timers.keys()]){ clearTimeout(timers.get(id)); write(id); } }
  };
}

module.exports = { create };
