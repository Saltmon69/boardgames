// Configuration Supabase commune à Tablée (hub, comptes, amis).
// La clé « publishable » / « anon » est faite pour être publique : elle peut être commitée.
// Ne mettez jamais la clé secret / service_role ici.
window.TABLEE_CONFIG = {
  supabaseUrl: "https://tptqjunkkigviauqqtam.supabase.co",
  supabaseKey: "sb_publishable_KckOLI5PpxsYs6uZlh_ouQ_6hsxbJlK",
  // Adresse du serveur de jeu (dossier server/). Vide : les parties en ligne se jouent comme avant,
  // avec l'hôte dans le navigateur. Exemples : "ws://localhost:8787/ws" pour tester sur son PC,
  // "wss://votre-nom.duckdns.org/ws" une fois le serveur en ligne. Si le serveur ne répond pas,
  // les jeux reviennent tout seuls au mode navigateur.
  gameServer: "wss://tablee.duckdns.org/ws"
};
