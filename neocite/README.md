# Néocité

Jeu de plateau original de commerce immobilier, pour Tablée, dans une mégapole cyberpunk. On lance les dés, on achète les secteurs de la ville, on réunit des quartiers entiers pour y installer des antennes puis une tour, et on encaisse les loyers des autres.

- **Solo** : contre 1 à 5 bots. La partie en cours est gardée dans le navigateur.
- **En ligne** : 2 à 6 joueurs, avec des bots en renfort si on veut. On crée une partie et on donne le code (ou on invite un ami depuis le hub Tablée).
- **Durée** : courte (15 tours), normale (30 tours) ou sans limite. À la fin du temps, le plus riche gagne (crédits + secteurs + constructions).

## Règles en bref

- Plateau de 32 cases : 19 secteurs en 7 quartiers, 4 stations de monorail, 3 cases Glitch (cartes), 2 taxes et 4 coins (Uplink, Isolement, Marché noir, Traçage).
- 1 500 ₵ au départ, 200 ₵ à chaque passage par l'Uplink.
- Case libre : on l'achète ou on la laisse. Case d'un autre : on paie le loyer. Quartier complet : loyer doublé, puis antennes (jusqu'à 4, réparties de façon égale) et tour.
- Un double fait rejouer ; trois doubles de suite envoient à l'Isolement. Pour en sortir : un double, 50 ₵ ou un passe-droit ; au 3e échec on paie et on avance.
- Hypothèque : moitié du prix, levée à 55 %. Démonter une construction rend la moitié de son prix.
- Échanges de secteurs et de crédits entre joueurs pendant son tour (sauf dans un quartier construit).
- Faillite : les biens vont au créancier, ou retournent en vente si la dette est due à la banque.

## Extensions (« DLC »)

À cocher avant la partie (menu solo ou salon en ligne, choisies par l'hôte). Toutes sont originales :

- **Enchères** : un secteur que le joueur n'achète pas part aux enchères entre tous les joueurs.
- **Cagnotte du Marché noir** : taxes, amendes et cartes à payer remplissent une cagnotte, raflée par qui s'arrête sur le Marché noir.
- **Dé Overclock** : un 3e dé (1, 2, 3, Drone ×2, Surcharge). Drone : on file au prochain secteur à vendre. Surcharge : on rejoue une fois.
- **Arcologies** : un 6e niveau de construction après la tour (coût doublé, loyer énorme).
- **Événements de ville** : à chaque tour de table, un événement (black-out, boom, grève du monorail, prime d'Uplink, soldes, couvre-feu, contrôle fiscal, nuit calme).

Les loyers sont calculés depuis le prix de chaque secteur (`MULT` dans `engine.js`).

## Organisation du code

- `engine.js` : moteur pur (`window.NeociteEngine`, aussi chargeable dans Node). État JSON, actions JSON (`roll`, `buy`, `pass`, `build`, `sell`, `mort`, `unmort`, `offer`, `accept`, `refuse`, `cancel`, `payjail`, `usefree`, `pay`, `bankrupt`, `end`), bots (`botAction`), joueur qui doit agir (`actor`), vue (`view`, qui cache seulement l'ordre des cartes Glitch). Chaque action laisse la liste de ses événements dans `ev` (lancer, déplacement, loyer, achat…), que l'affichage rejoue en sons et en animations.
- `index.html` : l'affichage et le réseau.
- `sound.js` : sons synthétisés (Web Audio), sans fichier audio, et musique synthwave générée en direct (bouton « Musique », désactivée par défaut).
- `fx.js` : animations (pion qui avance case par case avec sa traînée, pièces qui volent entre joueurs, compteurs de crédits, bannières « Quartier complet » / « À vous », faisceau des tours, barreaux de l'Isolement, glitch, pluie néon). Avec « réduire les animations » activé sur l'appareil, seuls des effets courts restent.
- `test/sim.js` : parties simulées entre bots (`node neocite/test/sim.js 200`).

## En ligne

Aucune table Supabase : seulement un canal Realtime `neocite-CODE` (présence + messages), comme Expédition.

- L'hôte garde l'état complet dans son navigateur et fait jouer les bots. Il envoie la vue de la partie à chaque joueur ; les invités envoient leurs actions, que l'hôte vérifie avec le moteur.
- Une offre d'échange met la partie en attente de la réponse du joueur visé.
- Si un joueur se déconnecte, l'hôte peut faire jouer un bot à sa place ; il reprend sa place en revenant.
- Limite connue : si l'hôte ferme son onglet pour de bon, la partie s'arrête.

Le hub lance le jeu avec `?create=CODE` (hôte) ou `?join=CODE` (invité).
