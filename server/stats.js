// Statistiques des comptes : à la fin d'une partie en ligne, le serveur enregistre le résultat
// de chaque joueur connecté à son compte Tablée (table matches de supabase/schema.sql).
//
// C'est le serveur qui écrit, pas les navigateurs : il a vu toute la partie, personne ne peut
// donc s'inventer des victoires en ligne. Il lui faut pour ça la clé secrète du projet Supabase,
// dans la variable d'environnement SUPABASE_SECRET_KEY (sur le serveur seulement, jamais dans le
// dépôt ; voir server/deploy/INSTALL.md). Sans elle, les parties se jouent normalement mais ne
// comptent pas dans les profils.
'use strict';
const Results = require('../shared/results');

function create({ supabaseUrl, secretKey }){
  const url = supabaseUrl ? supabaseUrl.replace(/\/+$/, '') + '/rest/v1/rpc/record_online' : '';
  if(!url || !secretKey){
    console.log('[stats] SUPABASE_SECRET_KEY absente : les parties en ligne ne sont pas comptées dans les profils.');
    return { record(){} };
  }
  // Nouvelle clé « sb_secret_… » : en-tête apikey seulement. Ancienne clé service_role (un JWT) : aussi en Bearer.
  const headers = { 'content-type':'application/json', apikey:secretKey };
  if(secretKey.startsWith('eyJ')) headers.authorization = 'Bearer ' + secretKey;

  async function send(rows, tries){
    try{
      const res = await fetch(url, { method:'POST', headers, body:JSON.stringify({ p_rows:rows }), signal:AbortSignal.timeout(10000) });
      if(!res.ok) throw new Error('HTTP ' + res.status + ' ' + (await res.text()).slice(0, 200));
      console.log('[stats]', rows[0].game, rows[0].gid, ':', rows.length, 'résultat(s) enregistré(s)');
    }catch(e){
      if(tries > 1) return void setTimeout(() => send(rows, tries - 1), 15000);
      console.warn('[stats] enregistrement impossible :', e.message);
    }
  }

  return {
    // game : identifiant du jeu ; G : partie finie ; uidOf(pid) : compte du joueur, ou null (invité).
    record(game, G, uidOf){
      if(!G || !Array.isArray(G.players) || !G.gid) return;
      const rows = [];
      G.players.forEach((p, i) => {
        if(p.bot && !p.sub) return;           // vrai bot
        const uid = p.pid && uidOf(p.pid);
        if(!uid) return;                       // invité sans compte
        const r = Results.of(G, i);
        rows.push({ user_id:uid, game, gid:String(G.gid).slice(0, 40), rank:r.rank, players:r.players, humans:r.humans, level:r.level });
      });
      if(rows.length) send(rows, 3);
    }
  };
}

module.exports = { create };
