# Couronnes

Jeu de cartes de royaumes médiévaux pour Tablée : posez vos fiefs, remplissez votre trésor, levez l'impôt, tramez des intrigues et assiégez vos rivaux. Le premier à réunir trois domaines complets est couronné. Seul contre 1 à 4 bots, ou en ligne de 2 à 5 joueurs.

## Règles en bref

- 108 cartes : 20 écus, 28 fiefs sur 10 terres, 13 fiefs frontaliers (dont 2 Terres libres), 34 actions, 13 impôts.
- À son tour : piocher 2 cartes (5 si la main est vide), jouer jusqu'à 3 cartes, garder 7 cartes au plus en fin de tour.
- Jouer une carte : poser un fief, mettre une carte au trésor (écus, ou action jouée pour sa valeur), ou jouer une action. Déplacer un fief frontalier posé est gratuit pendant son tour.
- Payer : avec son trésor, ses fiefs posés ou ses bâtiments, jamais avec sa main. Pas de monnaie rendue ; si l'on n'a pas assez, on donne tout.
- Actions : Récolte (piocher 2), Siège (prendre un domaine complet), Veto royal (annuler une action qui vous vise, contrable par un autre Veto), Intrigue (voler un fief hors domaine complet), Mariage (échanger un fief), Rançon (un joueur paie 5), Couronnement (chacun paie 2), Édit (double un impôt), Rempart (+3) et Donjon (+4) sur un domaine complet.
- Impôts : à deux terres (tous les joueurs paient) ou Gabelle (toute terre, un seul joueur).
- Si un domaine perd un fief, ses bâtiments retournent au trésor de son propriétaire.

## Fichiers

- `engine.js` : moteur pur, sans dépendance (règles, paquet, vues par joueur, bots à 3 niveaux). `window.CouronnesEngine` dans le navigateur, `require` dans Node : il peut tourner tel quel sur un serveur de jeu. Les noms affichés sont regroupés dans `NAMES`, les règles ne manipulent que des identifiants (`t0`…`t9`, `steal`, `seize`…).
- `index.html` : interface (royaumes, main, trésor, choix des cibles, paiement), solo, salon en ligne.
- `sound.js` : sons Web Audio synthétisés (cartes, écus, sceau, fanfares, bélier du siège, cloches du mariage) et une estampie au luth en option.
- `fx.js` : effets visuels (cartes qui volent, écus, sceau de cire, poussière du siège, bannières, pluie de pétales, couronne du vainqueur).
- `test/sim.js` : tests du moteur et parties simulées entre bots (aucune carte perdue ni dupliquée).

## En ligne

Comme les autres jeux, avec `shared/net.js` : canal Realtime `couronnes-CODE`, l'hôte garde l'état et fait jouer les bots, chaque joueur ne reçoit que sa vue chiffrée (sa main, le nombre de cartes des autres). Les réponses (Veto, paiement) viennent du joueur visé, même hors de son tour. Le hub peut inviter un ami avec `?create=CODE` / `?join=CODE`.

## Vérifier le moteur

```
node couronnes/test/sim.js 200
```
