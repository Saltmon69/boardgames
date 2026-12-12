// Tablée : petits outils communs au hub, aux jeux et aux modules de shared/.
// À inclure en premier. Chaque page les récupère par :
//   const { esc, ls, ss, rid, newCode } = window.TableeUtil;
(function(){
'use strict';

// Alphabet des codes de partie : sans 0/O ni 1/I, pour éviter les confusions à la lecture.
const AL = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// Échappe un texte avant de l'insérer dans du HTML.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Lecture / écriture sans erreur du stockage du navigateur (navigation privée, quota plein…).
// ls(k) lit, ls(k, v) écrit, ls(k, null) efface. Pareil pour ss (stockage de l'onglet).
function store(area){
  return function(k, v){
    try{
      const s = window[area];
      if(v === undefined) return s.getItem(k);
      if(v === null) s.removeItem(k); else s.setItem(k, v);
    }catch(e){ return null; }
  };
}
const ls = store('localStorage'), ss = store('sessionStorage');

// Identifiant aléatoire court (joueurs, parties).
const rid = () => Math.random().toString(36).slice(2, 10);
// Code de partie à 4 caractères.
const newCode = () => Array.from({ length:4 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');

window.TableeUtil = { AL, esc, ls, ss, rid, newCode };
})();
