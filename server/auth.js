// Vérification du compte Tablée (Supabase Auth) d'un joueur qui se connecte au serveur.
//
// Le navigateur envoie le jeton de session Supabase du joueur (s'il est connecté). Le serveur
// vérifie sa signature avec les clés publiques du projet Supabase (JWKS) : personne ne peut
// donc se faire passer pour un autre compte. Sans jeton (ou jeton invalide), le joueur joue
// en invité, comme aujourd'hui.
//
// Si le projet Supabase signe encore ses jetons avec l'ancien secret partagé (HS256), mettez
// ce secret dans la variable d'environnement SUPABASE_JWT_SECRET (sur le serveur seulement,
// jamais dans le dépôt).
'use strict';

let jose = null;
async function lib(){ return jose || (jose = await import('jose')); }

function create({ supabaseUrl, jwtSecret }){
  if(!supabaseUrl) return { verify:async () => null };
  const issuer = supabaseUrl.replace(/\/+$/, '') + '/auth/v1';
  let jwks = null, warned = false;
  return {
    // Renvoie { uid } si le jeton est valide, sinon null (le joueur reste invité).
    async verify(token){
      if(typeof token!=='string' || token.length > 4096) return null;
      const J = await lib();
      try{
        let r;
        if(jwtSecret) r = await J.jwtVerify(token, new TextEncoder().encode(jwtSecret), { issuer, audience:'authenticated' });
        else {
          jwks = jwks || J.createRemoteJWKSet(new URL(issuer + '/.well-known/jwks.json'), { timeoutDuration:2500 });
          r = await J.jwtVerify(token, jwks, { issuer, audience:'authenticated' });
        }
        return typeof r.payload.sub==='string' ? { uid:r.payload.sub } : null;
      }catch(e){
        if(!warned){ warned = true; console.warn('[auth] jeton refusé (le joueur passe en invité) :', e.code || e.message); }
        return null;
      }
    }
  };
}

module.exports = { create };
