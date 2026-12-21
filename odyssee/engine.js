/* Odyssée : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.OdysseeEngine) comme dans Node (require). Aucune dépendance : il tourne tel quel
   sur le serveur de jeu.

   Jeu de parcours de vie d'artiste, de 2 à 6 joueurs.
   - Chacun avance sur un même chemin, de l'atelier de jeunesse à la Rétrospective, en lançant
     une roue de 1 à 10. Avant de lancer, on peut jouer une carte Opportunité (une par tour).
   - Quatre carrefours donnent de vrais choix :
       Beaux-Arts (25 k€ de frais, plus long, discipline mieux payée, œuvres meilleures) ou Autodidacte ;
       Famille (♥ bonheur) ou Tournée (★ renommée, coûteuse) ;
       Valeur sûre ou Chef-d'œuvre (court, et la roue décide) ;
       Transmission (élèves, ♥) ou Coup d'éclat (duel, Grand Prix, Destin).
     Et une Crise de milieu de carrière : persévérer, se réinventer (nouvelle discipline) ou partir en année sabbatique.
   - Rebondissements : cartes Destin (scandales, krachs, plagiats, coups de chance…), duels artistiques
     contre un rival choisi, rivalités (on lui prend une ★), Doute (on recule) et Inspiration (on avance),
     cartes Opportunité qui visent un rival (Rumeur, Croche-pied).
   - Œuvres : sur une case Création, la roue donne la qualité (1 à 10) d'une œuvre. On la garde
     (elle vaut ★ à la fin) ou on la vend aux enchères (la roue fixe le prix).
   - Les cases Cachet paient en passant comme en s'arrêtant. Les cases Rencontre, Atelier,
     Diplôme, Crise et Rétrospective arrêtent le mouvement.
   - Sans argent, on prend automatiquement des prêts de 20 k€ ; chaque prêt coûte 25 k€ à la fin.
   - La partie s'arrête quand tout le monde est à la Rétrospective. Score :
       argent − 25 par prêt + 10 par ★ (œuvres comprises) + 10 par ♥
       + 5 × le plus petit des deux (équilibre) + 5 par carte Opportunité gardée.

   Le plateau est un graphe de cases (SPACES) : chaque case a un type (k), ses suivantes (next),
   et une place sur le dessin (u : rang le long du chemin, lane : -1, 0 ou 1 pour les deux routes
   d'un carrefour). Les textes affichés sont dans NAMES, EVENTS, FATE, CAREERS… : les règles ne
   manipulent que des identifiants. */
(function (root) {
  'use strict';

  const MAXP = 6, START_MONEY = 10, LOAN = 20, LOAN_COST = 25, HAND = 3, SCHOOL_FEE = 25;
  const ROW = 13, ROWS = 6;   // cases par rangée sur le dessin, et nombre de rangées
  const BACK = 3, LEAP = 3, DUEL_GAIN = 5, REINVENT = 10;

  const NAMES = {
    game: 'Odyssée',
    fame: 'renommée', joy: 'bonheur',
    kinds: {
      start: { n: 'Atelier de jeunesse', d: 'Le départ : choisissez votre voie.' },
      pay: { n: 'Cachet', d: 'Vous touchez votre cachet, en passant comme en vous arrêtant.' },
      ev: { n: 'Imprévu', d: 'Piochez une carte Imprévu.' },
      fate: { n: 'Coup du destin', d: 'Piochez une carte Destin : de grands bonheurs, et de vraies catastrophes.' },
      opp: { n: 'Opportunité', d: 'Piochez une carte Opportunité (3 en main au plus, sinon +5 k€).' },
      expo: { n: 'Exposition', d: '+1 ★ renommée.' },
      home: { n: 'Moment à soi', d: '+1 ♥ bonheur.' },
      create: { n: 'Création', d: 'Vous créez une œuvre : la roue donne sa qualité (+1 si vous sortez des Beaux-Arts). Gardée, elle vaut des ★ à la fin ; vendue aux enchères, de l\'argent.' },
      sale: { n: 'Enchères', d: 'Vous pouvez vendre une de vos œuvres : la roue fixe le prix (qualité × (roue + 3) ÷ 2 k€).' },
      duel: { n: 'Défi artistique', d: 'Défiez un rival : chacun lance la roue. Le gagnant prend +2 ★ et 5 k€ au perdant.' },
      rival: { n: 'Rivalité', d: 'Prenez 1 ★ au rival de votre choix.' },
      back: { n: 'Doute', d: 'Tout remettre en question : reculez de 3 cases.' },
      leap: { n: 'Inspiration', d: 'L\'idée de génie : avancez encore de 3 cases.' },
      love: { n: 'Rencontre', d: 'Arrêt obligatoire. Coup de foudre : +2 ♥, et chaque autre artiste vous offre 2 k€.' },
      baby: { n: 'Enfant', d: 'Un enfant : +2 ♥, −3 k€.' },
      atelier: { n: 'Atelier', d: 'Arrêt obligatoire. Achetez un atelier (revendu à la fin), ou restez locataire.' },
      fork: { n: 'Carrefour', d: 'Choisissez votre route.' },
      grad: { n: 'Diplôme', d: 'Arrêt obligatoire. Choisissez votre discipline parmi trois.' },
      crisis: { n: 'Crise de milieu de carrière', d: 'Arrêt obligatoire. Persévérer, vous réinventer (nouvelle discipline) ou partir en année sabbatique.' },
      tour: { n: 'Tournée', d: 'Concerts et expositions à l\'étranger : −6 k€, +2 ★.' },
      risk: { n: 'Pari artistique', d: 'La roue décide : 5 ou plus, +2 ★ et +10 k€ ; sinon −10 k€.' },
      prize: { n: 'Grand Prix', d: 'La roue décide : 10, +4 ★ et +30 k€ ; de 7 à 9, +2 ★ et +10 k€ ; sinon rien.' },
      retro: { n: 'Rétrospective', d: 'L\'arrivée : renommée selon l\'ordre d\'arrivée (+4, +3, +2, puis +1), et revente de l\'atelier.' }
    },
    forks: {
      f1: { n: 'Quelle formation ?', arts: 'Beaux-Arts', self: 'Autodidacte' },
      f2: { n: 'Quelle vie ?', famille: 'Famille', tournee: 'Tournée' },
      f3: { n: 'Quelle fin de carrière ?', sure: 'Valeur sûre', oeuvre: 'Chef-d\'œuvre' },
      f4: { n: 'Quelle dernière ligne droite ?', legs: 'Transmission', gloire: 'Coup d\'éclat' }
    },
    branches: {
      arts: 'Cinq ans d\'études : 25 k€ de frais (en prêts si besoin) et une route plus longue, puis une discipline mieux payée au choix parmi trois, et des œuvres de meilleure qualité (+1) toute la partie.',
      self: 'Vous choisissez tout de suite une discipline parmi deux, moins payée, et les cachets arrivent plus tôt.',
      famille: 'Enfants et moments à soi : beaucoup de ♥ bonheur et des cachets réguliers.',
      tournee: 'Plus courte et coûteuse, mais pleine de ★ renommée.',
      sure: 'Des cachets et une route tranquille.',
      oeuvre: 'Plus courte : des paris artistiques et le Grand Prix, la roue décide de votre gloire.',
      legs: 'Vous ouvrez un atelier pour les jeunes : cachets et ♥ bonheur.',
      gloire: 'Plus courte : un dernier défi, le Grand Prix, un coup du destin et des enchères.'
    },
    crisis: [
      { l: 'Persévérer', d: '+1 ★ et +5 k€ : vous tenez bon.' },
      { l: 'Se réinventer', d: 'Nouvelle discipline au choix parmi trois (toutes confondues), pour 10 k€.' },
      { l: 'Année sabbatique', d: '+3 ♥ bonheur, −6 k€.' }
    ]
  };

  /* ===== Le plateau : 6 rangées de 13 places ===== */
  const ROUTE = [
    { main: ['start'] },
    { fork: 'f1', a: ['arts', ['ev', 'create', 'opp', 'expo', 'ev', 'pay', 'create', 'fate', 'grad']],
      b: ['self', ['pay', 'ev', 'create', 'pay', 'rival', 'opp', 'pay']] },
    { main: ['pay', 'ev', 'duel', 'love', 'create', 'pay', 'fate', 'expo', 'opp', 'pay', 'atelier', 'back', 'ev', 'pay', 'rival', 'fork'] },
    { fork: 'f2', a: ['famille', ['baby', 'ev', 'pay', 'home', 'baby', 'fate', 'pay', 'home']],
      b: ['tournee', ['tour', 'create', 'pay', 'tour', 'fate', 'tour']] },
    { main: ['pay', 'ev', 'create', 'pay', 'crisis'] },
    { main: ['ev', 'pay', 'duel', 'create', 'leap', 'fate', 'pay', 'opp', 'sale', 'ev', 'pay', 'rival', 'fork'] },
    { fork: 'f3', a: ['sure', ['pay', 'ev', 'home', 'pay', 'create', 'opp']],
      b: ['oeuvre', ['risk', 'create', 'prize', 'risk']] },
    { main: ['pay', 'fate', 'sale', 'back', 'pay', 'ev', 'fork'] },
    { fork: 'f4', a: ['legs', ['pay', 'home', 'ev', 'pay', 'home', 'create']],
      b: ['gloire', ['duel', 'prize', 'fate', 'sale']] },
    { main: ['pay', 'ev', 'sale', 'expo', 'pay', 'home', 'retro'] }
  ];
  const SPACES = [];
  (function build() {
    let u = 0, prevs = [];
    const add = (k, uu, lane, br) => {
      const id = SPACES.length;
      SPACES.push({ id, k, u: uu, lane, br: br || null, next: [], fork: null, opts: null });
      return id;
    };
    for (const seg of ROUTE) {
      if (seg.main) {
        for (const k of seg.main) {
          const id = add(k, u++, 0);
          prevs.forEach(p => SPACES[p].next.push(id));
          prevs = [id];
        }
      } else {
        const node = SPACES[prevs[0]], m = Math.max(seg.a[1].length, seg.b[1].length);
        node.fork = seg.fork; node.opts = [];
        const ends = [];
        [[seg.a, -1], [seg.b, 1]].forEach(([[br, ks], lane]) => {
          let last = node.id;
          ks.forEach((k, j) => {
            const id = add(k, u + (j + 0.5) * m / ks.length - 0.5, lane, br);
            SPACES[last].next.push(id);
            if (last === node.id) node.opts.push({ br, to: id });
            last = id;
          });
          ends.push(last);
        });
        prevs = ends;
        u += m;
      }
    }
  })();
  const UNITS = Math.ceil(SPACES[SPACES.length - 1].u + 1);
  const STOP = new Set(['love', 'atelier', 'grad', 'crisis', 'retro']);
  const isFork = at => SPACES[at].next.length > 1;

  /* ===== Disciplines (le métier de l'artiste) =====
     pay : cachet ; deg : il faut les Beaux-Arts ; perk : bonus quand on s'ARRÊTE sur un Cachet
     (fame +1 ★, joy +1 ♥, opp une carte Opportunité), ou atelier (−10 k€ à l'achat, +10 à la revente),
     ou work (+1 à la qualité de chaque œuvre). */
  const CAREERS = [
    { id: 0, n: 'Artiste de rue', pay: 4, deg: false, perk: 'joy' },
    { id: 1, n: 'Musique de bar', pay: 5, deg: false, perk: 'work' },
    { id: 2, n: 'Tatouage', pay: 7, deg: false, perk: null },
    { id: 3, n: 'Illustration', pay: 6, deg: false, perk: null },
    { id: 4, n: 'Photographie', pay: 5, deg: false, perk: 'opp' },
    { id: 5, n: 'Graffiti', pay: 4, deg: false, perk: 'fame' },
    { id: 6, n: 'Peinture', pay: 9, deg: true, perk: 'fame' },
    { id: 7, n: 'Architecture', pay: 12, deg: true, perk: null },
    { id: 8, n: 'Design', pay: 11, deg: true, perk: null },
    { id: 9, n: 'Cinéma', pay: 10, deg: true, perk: 'opp' },
    { id: 10, n: 'Chant lyrique', pay: 9, deg: true, perk: 'joy' },
    { id: 11, n: 'Sculpture', pay: 9, deg: true, perk: 'work' }
  ];
  const PERKS = {
    fame: 'Arrêt sur un Cachet : +1 ★.', joy: 'Arrêt sur un Cachet : +1 ♥.',
    opp: 'Arrêt sur un Cachet : une carte Opportunité.', atelier: 'Atelier : −10 k€ à l\'achat, +10 k€ à la revente.',
    work: 'Œuvres : +1 à la qualité de chaque création.'
  };

  /* ===== Ateliers : prix, revente basse ou haute (la roue décide à la Rétrospective), ★ et ♥ ===== */
  const ATELIERS = [
    { id: 0, n: 'Chambre de bonne', price: 15, lo: 10, hi: 30, f: 0, j: 1 },
    { id: 1, n: 'Atelier sous les toits', price: 30, lo: 20, hi: 50, f: 1, j: 1 },
    { id: 2, n: 'Péniche-atelier', price: 35, lo: 25, hi: 60, f: 0, j: 2 },
    { id: 3, n: 'Loft industriel', price: 50, lo: 35, hi: 80, f: 2, j: 0 },
    { id: 4, n: 'Maison de campagne', price: 55, lo: 40, hi: 85, f: 0, j: 3 },
    { id: 5, n: 'Galerie avec logement', price: 70, lo: 50, hi: 110, f: 3, j: 0 },
    { id: 6, n: 'Villa sur la côte', price: 90, lo: 60, hi: 140, f: 2, j: 2 },
    { id: 7, n: 'Moulin restauré', price: 45, lo: 30, hi: 75, f: 1, j: 2 }
  ];

  /* ===== Cartes Opportunité : jouées avant de lancer la roue (une par tour) =====
     target : la carte vise un rival (v = sa place à la table). */
  const OPP_KINDS = {
    elan: { n: 'Élan', d: '+3 à votre prochain lancer.', count: 4 },
    double: { n: 'Deux essais', d: 'La roue tourne deux fois, vous gardez le meilleur.', count: 4 },
    pas: { n: 'Pas mesuré', d: 'Au lieu de lancer la roue, avancez de 1, 2 ou 3 cases.', count: 4 },
    cachet: { n: 'Commande', d: 'Touchez votre cachet tout de suite.', count: 3 },
    promo: { n: 'Agent', d: 'Votre cachet augmente de 2 k€ pour toute la partie.', count: 2 },
    muse: { n: 'Muse', d: '+1 ♥ bonheur.', count: 2 },
    presse: { n: 'Article de presse', d: '+1 ★ renommée.', count: 2 },
    rumeur: { n: 'Rumeur', d: 'Un rival de votre choix perd 1 ★.', count: 3, target: true },
    croche: { n: 'Croche-pied', d: 'Un rival de votre choix recule de 3 cases.', count: 3, target: true },
    mecene: { n: 'Mécène', d: 'Se joue tout seul : annule votre prochaine perte d\'argent imposée (Imprévu, Destin, Pari).', count: 3 }
  };
  const OPP = [];
  Object.keys(OPP_KINDS).forEach(k => { for (let c = 0; c < OPP_KINDS[k].count; c++) OPP.push({ id: OPP.length, k }); });

  /* ===== Cartes Imprévu =====
     fx : effet direct { m (k€), f (★), j (♥), raise (cachet) }.
     opts : choix ; une option peut tenter sa chance : g = { min, m, f } (roue ≥ min → gain). */
  const EVENTS = [
    { n: 'Une critique élogieuse', d: 'Un grand journal adore votre travail.', fx: { f: 2 } },
    { n: 'Un collectionneur', d: 'Il achète une œuvre au prix fort.', fx: { m: 10 } },
    { n: 'Fuite d\'eau', d: 'Le plafond de l\'atelier lâche sur vos toiles.', fx: { m: -8 } },
    { n: 'Soirée entre artistes', d: 'Une nuit à refaire le monde.', fx: { j: 1 } },
    { n: 'Résidence à la montagne', d: 'Un mois pour créer face aux sommets.', fx: { f: 1, j: 1 } },
    { n: 'Affichage sauvage', d: 'Une amende pour vos affiches dans la rue.', fx: { m: -3 } },
    { n: 'Héritage', d: 'Une grand-tante oubliée vous lègue ses économies.', fx: { m: 15 } },
    { n: 'Matériel volé', d: 'On a vidé votre camionnette.', fx: { m: -6 } },
    { n: 'Road-trip', d: 'Un ami propose de partir sur les routes.', opts: [{ l: 'Partir (−6 k€, +2 ♥)', m: -6, j: 2 }, { l: 'Rester travailler (+3 k€)', m: 3 }] },
    { n: 'Café-galerie', d: 'Un ami veut ouvrir un café-galerie avec vous.', opts: [{ l: 'Investir 10 k€ (roue 6+ : +25 k€ et +1 ★)', m: -10, g: { min: 6, m: 25, f: 1 } }, { l: 'Décliner' }] },
    { n: 'Chat d\'atelier', d: 'Un chaton miaule devant votre porte.', opts: [{ l: 'L\'adopter (−2 k€, +2 ♥)', m: -2, j: 2 }, { l: 'Pas maintenant' }] },
    { n: 'Masterclass', d: 'Une star de votre art donne des cours.', opts: [{ l: 'S\'inscrire (−6 k€, cachet +2 k€)', m: -6, raise: 2 }, { l: 'Non merci' }] },
    { n: 'Concours international', d: 'Le jury est prestigieux.', opts: [{ l: 'Participer (−2 k€, roue 8+ : +20 k€ et +2 ★)', m: -2, g: { min: 8, m: 20, f: 2 } }, { l: 'Passer' }] },
    { n: 'Atelier pour enfants', d: 'Vous animez un atelier dans le quartier.', fx: { j: 2 } },
    { n: 'Prix du public', d: 'Les visiteurs vous ont choisi.', fx: { m: 5, f: 1 } },
    { n: 'Contrôle fiscal', d: 'Il manquait des factures.', fx: { m: -5 } },
    { n: 'Ami d\'enfance', d: 'Des retrouvailles pleines de rires.', fx: { j: 1 } },
    { n: 'Vide-atelier', d: 'Vous vendez vos vieilles esquisses.', fx: { m: 4 } },
    { n: 'Œuvre numérique', d: 'Tout le monde en parle.', opts: [{ l: 'Miser 8 k€ (roue 7+ : +24 k€)', m: -8, g: { min: 7, m: 24 } }, { l: 'Ignorer la mode' }] },
    { n: 'Clip vidéo', d: 'Un groupe connu vous confie son clip.', fx: { m: 3, f: 1 } },
    { n: 'Fête surprise', d: 'Vos amis fêtent vos 30 ans.', fx: { m: -2, j: 1 } },
    { n: 'Fresque', d: 'La mairie commande une fresque.', fx: { m: 8 } },
    { n: 'Cambriolage', d: 'L\'atelier a été visité cette nuit.', fx: { m: -10 } },
    { n: 'Mémoires', d: 'Un éditeur aimerait vos souvenirs.', opts: [{ l: 'Écrire (−3 k€, +1 ★, +1 ♥)', m: -3, f: 1, j: 1 }, { l: 'Plus tard' }] },
    { n: 'Page blanche', d: 'Plus rien ne vient pendant des semaines.', fx: { j: -1 } },
    { n: 'Galerie fermée', d: 'Votre galerie fait faillite.', fx: { m: -4, f: -1 } },
    { n: 'Nuit blanche créative', d: 'Une idée vous tient éveillé jusqu\'à l\'aube.', opts: [{ l: 'Créer une œuvre (−1 ♥)', j: -1, sp: 'work' }, { l: 'Dormir (+1 ♥)', j: 1 }] },
    { n: 'Commande privée', d: 'Un riche amateur veut un portrait.', opts: [{ l: 'Accepter (+12 k€, −1 ♥)', m: 12, j: -1 }, { l: 'Refuser, par principe (+1 ★)', f: 1 }] }
  ];

  /* ===== Cartes Destin : les grands rebondissements =====
     fx / opts comme les Imprévus, et sp pour un effet spécial :
       krach (tout le monde −8 k€), boom (vos œuvres +2), fire (incendie), steal (prendre 2 ★ à un rival),
       leap (avancer de 5), back (reculer de 4), twins, fete (♥ pour tous, ★ au moins renommé), museum. */
  const FATE = [
    { n: 'Scandale', d: 'Une photo compromettante fait la une.', opts: [{ l: 'Étouffer l\'affaire (−15 k€)', m: -15 }, { l: 'Assumer (−3 ★)', f: -3 }] },
    { n: 'Œuvre redécouverte', d: 'Une toile de jeunesse oubliée enflamme les critiques.', fx: { f: 4 } },
    { n: 'Krach du marché de l\'art', d: 'Les prix s\'effondrent : chaque artiste perd 8 k€.', fx: { sp: 'krach' } },
    { n: 'Boom du marché', d: 'Tout le monde s\'arrache vos œuvres : chacune gagne +2 de qualité (ou vous en créez une).', fx: { sp: 'boom' } },
    { n: 'Incendie', d: 'Le feu ravage votre atelier. L\'assurance rembourse la moitié du prix ; sans atelier, vous perdez 5 k€ de matériel.', fx: { sp: 'fire' } },
    { n: 'Mécène excentrique', d: 'Un milliardaire tombe amoureux de votre travail.', fx: { m: 25 } },
    { n: 'Plagiat', d: 'Vous démasquez un plagiaire : prenez 2 ★ au rival de votre choix.', fx: { sp: 'steal' } },
    { n: 'Rencontre décisive', d: 'Une grande artiste vous prend sous son aile : avancez de 5 cases.', fx: { sp: 'leap' } },
    { n: 'Mauvais pas', d: 'Un projet raté vous fait douter : reculez de 4 cases.', fx: { sp: 'back' } },
    { n: 'Médaille des arts', d: 'L\'État vous décore.', fx: { f: 2, j: 2 } },
    { n: 'Des jumeaux !', d: 'La famille s\'agrandit d\'un coup : +4 ♥, −6 k€.', fx: { sp: 'twins' } },
    { n: 'Fête des arts', d: 'Toute la ville danse : chaque artiste gagne 1 ♥, le moins renommé gagne 2 ★.', fx: { sp: 'fete' } },
    { n: 'Le musée appelle', d: 'Un grand musée veut votre meilleure œuvre : +3 ★ (+1 si vous n\'avez pas d\'œuvre).', fx: { sp: 'museum' } },
    { n: 'Faux en série', d: 'Des faussaires copient votre style.', opts: [{ l: 'Porter plainte (−6 k€, +2 ★)', m: -6, f: 2 }, { l: 'Laisser faire (−2 ★)', f: -2 }] },
    { n: 'Coup de poker', d: 'Un marchand vous propose de tout miser sur une seule exposition.', opts: [{ l: 'Tout miser (−10 k€, roue 6+ : +3 ★ et +30 k€)', m: -10, g: { min: 6, m: 30, f: 3 } }, { l: 'Rester prudent' }] },
    { n: 'Burn-out', d: 'Le corps dit stop.', opts: [{ l: 'Se reposer (−2 ★, +2 ♥)', f: -2, j: 2 }, { l: 'Continuer coûte que coûte (−3 ♥, +8 k€)', j: -3, m: 8 }] }
  ];

  function rngDefault() { return Math.random(); }
  function shuffle(a, rng) {
    rng = rng || rngDefault;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  const spinWheel = rng => 1 + Math.floor((rng || rngDefault)() * 10);
  const range = n => Array.from({ length: n }, (_, i) => i);
  const DECK_SIZE = { ev: EVENTS.length, fate: FATE.length, opp: OPP.length };

  /* ===== Score ===== */
  const salary = p => (p.career == null ? 2 : CAREERS[p.career].pay) + (p.raise || 0);
  const workFame = q => Math.ceil(q / 2);               // une œuvre gardée : 1 à 5 ★ à la fin
  const workPrice = (q, r) => Math.round(q * (r + 3) / 2); // vendue aux enchères
  function score(p) {
    const works = (p.works || []).reduce((s, q) => s + workFame(q), 0);
    const fame = p.fame + works, bal = Math.min(fame, p.joy), cards = (p.hand ? p.hand.length : p.handN) || 0;
    return { money: p.money, loans: p.loans, fame, base: p.fame, works, joy: p.joy, bal, cards,
      total: p.money - LOAN_COST * p.loans + 10 * fame + 10 * p.joy + 5 * bal + 5 * cards };
  }

  /* ===== Événements (l'interface les rejoue en animations) ===== */
  function emit(st, e) {
    st.seq = (st.seq || 0) + 1; e.n = st.seq;
    st.last = e;
    (st.ev || (st.ev = [])).push(e);
    if (st.ev.length > 48) st.ev.splice(0, st.ev.length - 48);
  }
  function log(st, s) { st.log.push(s); if (st.log.length > 40) st.log.splice(0, st.log.length - 40); }

  // Argent : une dépense qui fait passer sous zéro prend des prêts de 20 k€.
  function spend(st, i, m) {
    const p = st.players[i];
    p.money -= m;
    let n = 0;
    while (p.money < 0) { p.money += LOAN; p.loans++; n++; }
    if (n) { emit(st, { t: 'loan', who: i, n }); log(st, p.name + ' prend ' + (n > 1 ? n + ' prêts' : 'un prêt') + '.'); }
  }
  // Une perte imposée : le Mécène peut l'annuler. Renvoie le montant vraiment perdu.
  function lose(st, i, m) {
    const p = st.players[i];
    const k = p.hand.findIndex(c => OPP[c].k === 'mecene');
    if (k >= 0) {
      st.disc.opp.push(p.hand.splice(k, 1)[0]);
      emit(st, { t: 'mecene', who: i, m });
      log(st, p.name + ' : le Mécène couvre la perte de ' + m + ' k€.');
      return 0;
    }
    spend(st, i, m);
    return m;
  }
  // Effet d'une carte ou d'une case. forced : une perte imposée (le Mécène peut l'annuler).
  function effect(st, i, fx, forced) {
    const p = st.players[i];
    const m = fx.m || 0;
    if (m > 0) p.money += m;
    else if (m < 0) { if (forced) lose(st, i, -m); else spend(st, i, -m); }
    if (fx.f) p.fame = Math.max(0, p.fame + fx.f);
    if (fx.j) p.joy = Math.max(0, p.joy + fx.j);
    if (fx.raise) p.raise += fx.raise;
  }
  function draw(st, name) {
    if (!st.decks[name].length) {
      st.decks[name] = shuffle(st.disc[name].splice(0));
      if (!st.decks[name].length) st.decks[name] = shuffle(range(DECK_SIZE[name]));
    }
    return st.decks[name].pop();
  }
  function drawOpp(st, i) {
    const p = st.players[i];
    if (p.hand.length >= HAND) { p.money += 5; emit(st, { t: 'oppfull', who: i }); log(st, p.name + ' a déjà 3 cartes : +5 k€.'); return; }
    const c = draw(st, 'opp');
    p.hand.push(c);
    emit(st, { t: 'opp', who: i, card: c });
    log(st, p.name + ' pioche une carte Opportunité.');
  }
  // Tirage de cartes au choix (disciplines, ateliers) : n différentes, au hasard.
  const sample = (ids, n) => shuffle(ids.slice()).slice(0, n);
  // Rivaux qu'on peut viser : les autres artistes encore en route (ok : filtre en plus).
  const rivals = (st, i, ok) => st.players.map((q, k) => k).filter(k => k !== i && !st.players[k].retired && (!ok || ok(st.players[k])));

  /* ===== Partie ===== */
  function newGame(players, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    const ps = players.slice(0, MAXP);
    const st = {
      ver: 0, phase: 'play', turn: 0, turns: 0, step: 'spin', pend: null, mark: 0,
      players: ps.map(p => ({ name: String(p.name || 'Joueur').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false,
        at: 0, go: null, route: {}, trail: [0], money: START_MONEY, loans: 0, fame: 0, joy: 0, career: null, school: false, raise: 0,
        atelier: null, kids: 0, partner: false, works: [], hand: [], played: false, mod: null, modv: 0, retired: false, rank: 0, sale: null })),
      decks: { ev: shuffle(range(EVENTS.length), R), fate: shuffle(range(FATE.length), R), opp: shuffle(range(OPP.length), R) },
      disc: { ev: [], fate: [], opp: [] },
      winner: null, results: null, ranking: null, retired: 0,
      last: { t: 'start' }, ev: [], seq: 0, log: []
    };
    // Une carte Opportunité pour commencer.
    st.players.forEach(p => { p.hand.push(st.decks.opp.pop()); });
    st.turn = Math.floor(R() * st.players.length);
    log(st, st.players[st.turn].name + ' commence.');
    startTurn(st);
    return st;
  }

  function startTurn(st) {
    const p = st.players[st.turn];
    st.turns++;
    st.step = 'spin'; st.pend = null;
    p.played = false; p.mod = null; p.modv = 0;
    emit(st, { t: 'turn', who: st.turn });
    if (isFork(p.at) && p.go == null && !p.route[SPACES[p.at].fork]) askFork(st, st.turn, 'spin', 0);
  }
  function nextTurn(st) {
    if (st.players.every(p => p.retired)) return finish(st);
    let k = st.turn;
    do { k = (k + 1) % st.players.length; } while (st.players[k].retired);
    st.turn = k;
    startTurn(st);
  }
  function endTurn(st) { st.pend = null; nextTurn(st); }

  function ask(st, pend) { st.pend = pend; st.step = 'choose'; }
  function askFork(st, i, then, rem) {
    const sp = SPACES[st.players[i].at];
    ask(st, { kind: 'fork', who: i, fork: sp.fork, opts: sp.opts.map(o => ({ br: o.br, to: o.to })), then, rem });
  }
  function askCareer(st, i, deg, then, rem) {
    const p = st.players[i];
    const ids = CAREERS.filter(c => deg === 'any' ? c.id !== p.career : c.deg === deg).map(c => c.id);
    ask(st, { kind: 'career', who: i, opts: sample(ids, deg === false ? 2 : 3), then, rem });
  }
  // Viser un rival (why : duel, rival, steal). Sans rival possible, rien ne se passe.
  function askTarget(st, i, why, ok) {
    const opts = rivals(st, i, ok);
    if (!opts.length) { log(st, st.players[i].name + ' n\'a aucun rival à viser.'); return false; }
    ask(st, { kind: 'target', who: i, why, opts, then: 'end', rem: 0 });
    return true;
  }

  // Avance de n cases ; s'interrompt à un carrefour (choix), s'arrête net sur une case d'arrêt.
  function move(st, i, n) {
    const p = st.players[i], path = [], pays = [];
    let steps = n;
    while (steps > 0) {
      const sp = SPACES[p.at];
      if (!sp.next.length) break;
      let nx;
      if (sp.next.length > 1) {
        // Route déjà choisie (on y revient après avoir reculé) : on la reprend.
        if (p.go == null && p.route[sp.fork]) p.go = sp.opts.find(o => o.br === p.route[sp.fork]).to;
        if (p.go == null) {
          if (path.length) emit(st, { t: 'move', who: i, path, pays });
          return askFork(st, i, 'move', steps);
        }
        nx = p.go; p.go = null;
      } else nx = sp.next[0];
      p.at = nx; steps--; path.push(nx);
      p.trail.push(nx); if (p.trail.length > 24) p.trail.splice(0, p.trail.length - 24);
      const k = SPACES[nx].k;
      if (STOP.has(k)) steps = 0;
      else if (k === 'pay' && steps > 0) { const m = salary(p); p.money += m; pays.push({ at: nx, m }); }
    }
    if (path.length) emit(st, { t: 'move', who: i, path, pays });
    land(st, i);
  }
  // Recule de n cases sur son propre chemin (sans effet à l'arrivée).
  function goBack(st, j, n) {
    const p = st.players[j];
    const keep = Math.max(1, p.trail.length - n);
    const path = p.trail.slice(keep - 1, -1).reverse();
    if (!path.length) return;
    p.trail.length = keep;
    p.at = p.trail[keep - 1]; p.go = null;
    emit(st, { t: 'move', who: j, path, pays: [], back: true });
  }

  function createWork(st, i) {
    const p = st.players[i], r = spinWheel();
    const bonus = (p.school ? 1 : 0) + (p.career != null && CAREERS[p.career].perk === 'work' ? 1 : 0);
    const q = Math.min(10, r + bonus);
    p.works.push(q);
    emit(st, { t: 'wheel', who: i, r, why: 'create', win: q >= 7 });
    emit(st, { t: 'work', who: i, q });
    log(st, p.name + ' crée une œuvre de qualité ' + q + '/10.');
  }

  // La case où l'on s'arrête.
  function land(st, i) {
    const p = st.players[i], sp = SPACES[p.at], k = sp.k;
    const E = (o) => emit(st, Object.assign({ t: 'space', who: i, at: p.at, k }, o));
    switch (k) {
      case 'pay': {
        const m = salary(p); p.money += m;
        const perk = p.career != null ? CAREERS[p.career].perk : null;
        if (perk === 'fame') p.fame++;
        if (perk === 'joy') p.joy++;
        E({ m, perk });
        log(st, p.name + ' touche son cachet : ' + m + ' k€.');
        if (perk === 'opp') drawOpp(st, i);
        break;
      }
      case 'ev': case 'fate': {
        const deck = k, c = draw(st, deck), card = (deck === 'ev' ? EVENTS : FATE)[c];
        st.disc[deck].push(c);
        emit(st, { t: deck === 'ev' ? 'event' : 'fate', who: i, card: c });
        log(st, p.name + ' : « ' + card.n + ' ».');
        if (card.opts) return ask(st, { kind: 'event', deck, who: i, card: c, opts: card.opts.map((_, j) => j), then: 'end', rem: 0 });
        if (card.fx.sp) { if (special(st, i, card.fx.sp)) return; break; }
        effect(st, i, card.fx, true);
        break;
      }
      case 'opp': drawOpp(st, i); break;
      case 'expo': effect(st, i, { f: 1 }); E({ f: 1 }); log(st, p.name + ' expose : +1 ★.'); break;
      case 'home': effect(st, i, { j: 1 }); E({ j: 1 }); log(st, p.name + ' prend du temps pour soi : +1 ♥.'); break;
      case 'baby': p.kids++; effect(st, i, { j: 2, m: -3 }); E({ j: 2, m: -3 }); log(st, p.name + ' accueille un enfant : +2 ♥.'); break;
      case 'tour': effect(st, i, { m: -6, f: 2 }); E({ f: 2, m: -6 }); log(st, p.name + ' part en tournée : +2 ★.'); break;
      case 'create': E({}); createWork(st, i); break;
      case 'sale':
        E({});
        if (!p.works.length) { log(st, p.name + ' n\'a pas d\'œuvre à vendre.'); break; }
        return ask(st, { kind: 'sale', who: i, opts: p.works.map((_, j) => j).concat([-1]), then: 'end', rem: 0 });
      case 'duel':
        E({});
        if (askTarget(st, i, 'duel')) return;
        break;
      case 'rival':
        E({});
        if (askTarget(st, i, 'rival', q => q.fame > 0)) return;
        effect(st, i, { f: 1 }); log(st, p.name + ' n\'a pas de rival renommé : +1 ★.');
        break;
      case 'back': E({}); log(st, p.name + ' doute et recule de ' + BACK + ' cases.'); goBack(st, i, BACK); break;
      case 'leap': E({}); log(st, p.name + ' est inspiré et avance de ' + LEAP + ' cases.'); return move(st, i, LEAP);
      case 'love': {
        p.partner = true;
        effect(st, i, { j: 2 });
        let gift = 0;
        st.players.forEach((q, k2) => { if (k2 !== i && !q.retired) { spend(st, k2, 2); gift += 2; } });
        p.money += gift;
        E({ j: 2, m: gift });
        log(st, p.name + ' rencontre l\'amour : +2 ♥' + (gift ? ', et ' + gift + ' k€ de cadeaux' : '') + '.');
        break;
      }
      case 'risk': {
        const r = spinWheel();
        const win = r >= 5;
        emit(st, { t: 'wheel', who: i, r, why: 'risk', win });
        if (win) effect(st, i, { m: 10, f: 2 }); else effect(st, i, { m: -10 }, true);
        log(st, p.name + ' tente un pari (' + r + ') : ' + (win ? '+2 ★ et +10 k€ !' : 'raté, −10 k€.'));
        break;
      }
      case 'prize': {
        const r = spinWheel();
        const fx = r === 10 ? { m: 30, f: 4 } : r >= 7 ? { m: 10, f: 2 } : {};
        emit(st, { t: 'wheel', who: i, r, why: 'prize', win: r >= 7 });
        effect(st, i, fx);
        log(st, p.name + ' au Grand Prix (' + r + ') : ' + (r === 10 ? 'premier prix ! +4 ★ et +30 k€' : r >= 7 ? 'mention, +2 ★ et +10 k€' : 'pas cette fois') + '.');
        break;
      }
      case 'grad':
        E({});
        log(st, p.name + ' sort diplômé des Beaux-Arts.');
        return askCareer(st, i, true, 'end', 0);
      case 'crisis':
        E({});
        log(st, p.name + ' traverse une crise de milieu de carrière.');
        return ask(st, { kind: 'crisis', who: i, opts: [0, 1, 2], then: 'end', rem: 0 });
      case 'atelier':
        E({});
        if (p.atelier != null) break;
        return ask(st, { kind: 'atelier', who: i, opts: sample(range(ATELIERS.length), 2).concat([-1]), then: 'end', rem: 0 });
      case 'fork':
        if (p.go == null && !p.route[sp.fork]) return askFork(st, i, 'end', 0);
        break;
      case 'retro': return retire(st, i);
    }
    endTurn(st);
  }

  // Effets spéciaux des cartes Destin. Renvoie true si un choix est demandé (le tour continue).
  function special(st, i, sp) {
    const p = st.players[i];
    const S = o => emit(st, Object.assign({ t: 'special', who: i, sp }, o));
    switch (sp) {
      case 'krach': {
        const hit = st.players.map((q, k) => q.retired ? 0 : lose(st, k, 8));
        S({ hit });
        log(st, 'Krach : chaque artiste perd 8 k€.');
        return false;
      }
      case 'boom':
        if (p.works.length) { p.works = p.works.map(q => Math.min(10, q + 2)); S({ works: p.works.slice() }); log(st, 'Les œuvres de ' + p.name + ' prennent de la valeur.'); }
        else { p.works.push(5); S({ works: [5] }); log(st, p.name + ' crée une œuvre de qualité 5.'); }
        return false;
      case 'fire':
        if (p.atelier != null) {
          const back = Math.floor(ATELIERS[p.atelier].price / 2);
          const lost = ATELIERS[p.atelier].n;
          p.atelier = null; p.money += back;
          S({ lost, back });
          log(st, 'L\'atelier de ' + p.name + ' brûle : l\'assurance rembourse ' + back + ' k€.');
        } else { const m = lose(st, i, 5); S({ m }); log(st, p.name + ' perd son matériel dans un incendie.'); }
        return false;
      case 'steal':
        if (askTarget(st, i, 'steal', q => q.fame > 0)) return true;
        effect(st, i, { f: 1 }); log(st, p.name + ' n\'a pas de rival renommé : +1 ★.');
        return false;
      case 'leap': S({}); move(st, i, 5); return true;      // move() finit le tour lui-même
      case 'back': S({}); goBack(st, i, 4); return false;
      case 'twins': p.kids += 2; effect(st, i, { j: 4, m: -6 }); S({}); return false;
      case 'fete': {
        const live = st.players.filter(q => !q.retired);
        live.forEach(q => { q.joy++; });
        const lo = Math.min(...live.map(q => q.fame));
        const low = st.players.map((q, k) => k).filter(k => !st.players[k].retired && st.players[k].fame === lo);
        const k = low[0];
        st.players[k].fame += 2;
        S({ low: k });
        log(st, 'Fête des arts : +1 ♥ pour tous, +2 ★ pour ' + st.players[k].name + '.');
        return false;
      }
      case 'museum': {
        const f = p.works.length ? 3 : 1;
        p.fame += f; S({ f });
        return false;
      }
    }
    return false;
  }

  function retire(st, i) {
    const p = st.players[i];
    p.retired = true;
    p.rank = ++st.retired;
    const bonus = [4, 3, 2][p.rank - 1] || 1;
    p.fame += bonus;
    let sale = null;
    if (p.atelier != null) {
      const a = ATELIERS[p.atelier], r = spinWheel();
      const v = (r >= 6 ? a.hi : a.lo) + (p.career != null && CAREERS[p.career].perk === 'atelier' ? 10 : 0);
      emit(st, { t: 'wheel', who: i, r, why: 'sale', win: r >= 6 });
      p.money += v;
      sale = { r, v };
    }
    p.sale = sale;
    emit(st, { t: 'retire', who: i, rank: p.rank, bonus, sale });
    log(st, p.name + ' arrive à sa Rétrospective (' + p.rank + (p.rank === 1 ? 'er' : 'e') + ') : +' + bonus + ' ★' + (sale ? ', atelier revendu ' + sale.v + ' k€' : '') + '.');
    endTurn(st);
  }

  function finish(st) {
    st.phase = 'over'; st.step = 'over'; st.pend = null;
    st.results = st.players.map(score);
    const order = st.players.map((_, k) => k).sort((a, b) => {
      const A = st.results[a], B = st.results[b];
      return B.total - A.total || (B.fame + B.joy) - (A.fame + A.joy) || st.players[a].rank - st.players[b].rank;
    });
    st.ranking = order;   // classement complet (lu par shared/results.js pour les profils)
    st.winner = order[0];
    emit(st, { t: 'over', winner: st.winner });
    log(st, st.players[st.winner].name + ' signe la plus belle odyssée !');
  }

  /* ===== Actions =====
     {t:'card', k, v}  jouer la carte Opportunité n° k de sa main (v : 1 à 3 pour « Pas mesuré »,
                       la place du rival visé pour « Rumeur » et « Croche-pied »)
     {t:'spin'}        lancer la roue et avancer
     {t:'choose', k}   répondre au choix en cours (carrefour, discipline, atelier, Imprévu, Destin,
                       rival visé, œuvre à vendre, crise) */
  function apply(st, i, a) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (st.phase !== 'play') return 'La partie est finie.';
    if (st.turn !== i) return 'Ce n\'est pas votre tour.';
    const mark = st.seq;
    if (a.t === 'choose') {
      const P = st.pend;
      if (!P || P.who !== i) return 'Rien à choisir.';
      if (!Number.isInteger(a.k) || a.k < 0 || a.k >= P.opts.length) return 'Choix invalide.';
      st.mark = mark;
      choose(st, i, P, a.k);
    } else if (a.t === 'card') {
      if (st.pend || st.step !== 'spin') return 'Pas maintenant.';
      if (p.played) return 'Une seule carte par tour.';
      if (!Number.isInteger(a.k) || a.k < 0 || a.k >= p.hand.length) return 'Carte inconnue.';
      const c = p.hand[a.k], kind = OPP[c].k;
      if (kind === 'mecene') return 'Le Mécène se joue tout seul, au moment d\'une perte.';
      if (kind === 'pas' && ![1, 2, 3].includes(a.v)) return 'Choisissez 1, 2 ou 3 cases.';
      if (OPP_KINDS[kind].target && !rivals(st, i).includes(a.v)) return 'Choisissez un rival encore en route.';
      st.mark = mark;
      p.hand.splice(a.k, 1); st.disc.opp.push(c); p.played = true;
      if (kind === 'elan' || kind === 'double') p.mod = kind;
      else if (kind === 'pas') { p.mod = 'pas'; p.modv = a.v; }
      else if (kind === 'cachet') p.money += salary(p);
      else if (kind === 'promo') p.raise += 2;
      else if (kind === 'muse') p.joy++;
      else if (kind === 'presse') p.fame++;
      emit(st, { t: 'card', who: i, card: c, v: kind === 'pas' || OPP_KINDS[kind].target ? a.v : undefined });
      log(st, p.name + ' joue « ' + OPP_KINDS[kind].n + ' »' + (OPP_KINDS[kind].target ? ' contre ' + st.players[a.v].name : '') + '.');
      if (kind === 'rumeur') { const q = st.players[a.v]; const f = q.fame > 0 ? 1 : 0; q.fame -= f; emit(st, { t: 'steal', who: i, vs: a.v, f, take: false }); }
      if (kind === 'croche') goBack(st, a.v, BACK);
    } else if (a.t === 'spin') {
      if (st.pend || st.step !== 'spin') return 'Pas maintenant.';
      st.mark = mark;
      let r = null, r2 = null, mv;
      if (p.mod === 'pas') mv = p.modv;
      else {
        r = spinWheel();
        if (p.mod === 'double') { r2 = spinWheel(); }
        mv = Math.max(r, r2 || 0) + (p.mod === 'elan' ? 3 : 0);
      }
      emit(st, { t: 'spin', who: i, r, r2, mv, mod: p.mod });
      log(st, p.name + (r == null ? ' avance de ' + mv + '.' : ' lance la roue : ' + (r2 ? r + ' et ' + r2 : r) + (p.mod === 'elan' ? ' + 3' : '') + '.'));
      p.mod = null;
      move(st, i, mv);
    } else return 'Action inconnue.';
    st.ver++;
    return null;
  }

  function choose(st, i, P, k) {
    const p = st.players[i];
    st.pend = null; st.step = 'spin';
    if (P.kind === 'fork') {
      const o = P.opts[k];
      p.go = o.to; p.route[P.fork] = o.br;
      emit(st, { t: 'choose', who: i, kind: 'fork', fork: P.fork, br: o.br });
      log(st, p.name + ' choisit : ' + NAMES.forks[P.fork][o.br] + '.');
      if (o.br === 'arts') { p.school = true; spend(st, i, SCHOOL_FEE); }
      if (o.br === 'self') return askCareer(st, i, false, P.then, P.rem);
    } else if (P.kind === 'career') {
      p.career = P.opts[k];
      emit(st, { t: 'choose', who: i, kind: 'career', id: p.career });
      log(st, p.name + ' se lance : ' + CAREERS[p.career].n + ' (' + CAREERS[p.career].pay + ' k€).');
    } else if (P.kind === 'atelier') {
      const id = P.opts[k];
      if (id >= 0) {
        const a = ATELIERS[id];
        const price = atelierPrice(p, id);
        spend(st, i, price);
        p.atelier = id;
        effect(st, i, { f: a.f, j: a.j });
        emit(st, { t: 'choose', who: i, kind: 'atelier', id, price });
        log(st, p.name + ' achète : ' + a.n + ' (' + price + ' k€).');
      } else {
        emit(st, { t: 'choose', who: i, kind: 'atelier', id: -1 });
        log(st, p.name + ' reste locataire.');
      }
    } else if (P.kind === 'event') {
      const o = (P.deck === 'fate' ? FATE : EVENTS)[P.card].opts[k];
      emit(st, { t: 'choose', who: i, kind: 'event', deck: P.deck, card: P.card, k });
      effect(st, i, o);
      if (o.sp === 'work') createWork(st, i);
      if (o.g) {
        const r = spinWheel(), win = r >= o.g.min;
        emit(st, { t: 'wheel', who: i, r, why: 'gamble', win });
        if (win) effect(st, i, { m: o.g.m, f: o.g.f || 0 });
        log(st, p.name + ' tente sa chance (' + r + ') : ' + (win ? 'gagné !' : 'perdu.'));
      }
    } else if (P.kind === 'target') {
      const j = P.opts[k], q = st.players[j];
      emit(st, { t: 'choose', who: i, kind: 'target', why: P.why, vs: j });
      if (P.why === 'duel') {
        const r1 = spinWheel(), r2 = spinWheel();
        const w = r1 > r2 ? i : r2 > r1 ? j : -1;
        if (w >= 0) {
          const l = w === i ? j : i;
          st.players[w].fame += 2;
          spend(st, l, DUEL_GAIN); st.players[w].money += DUEL_GAIN;
        }
        emit(st, { t: 'duel', who: i, vs: j, r1, r2, w });
        log(st, 'Défi : ' + p.name + ' (' + r1 + ') contre ' + q.name + ' (' + r2 + ') : ' + (w < 0 ? 'égalité.' : st.players[w].name + ' gagne +2 ★ et 5 k€.'));
      } else {
        const n = P.why === 'steal' ? 2 : 1, f = Math.min(n, q.fame);
        q.fame -= f; p.fame += f;
        emit(st, { t: 'steal', who: i, vs: j, f, take: true });
        log(st, p.name + ' prend ' + f + ' ★ à ' + q.name + '.');
      }
    } else if (P.kind === 'sale') {
      const j = P.opts[k];
      if (j >= 0) {
        const q = p.works[j], r = spinWheel(), price = workPrice(q, r);
        p.works.splice(j, 1); p.money += price;
        emit(st, { t: 'wheel', who: i, r, why: 'auction', win: r >= 6 });
        emit(st, { t: 'sold', who: i, q, price });
        log(st, p.name + ' vend une œuvre (' + q + '/10) : ' + price + ' k€.');
      } else {
        emit(st, { t: 'choose', who: i, kind: 'sale', id: -1 });
        log(st, p.name + ' garde ses œuvres.');
      }
    } else if (P.kind === 'crisis') {
      emit(st, { t: 'choose', who: i, kind: 'crisis', k });
      log(st, p.name + ' : ' + NAMES.crisis[k].l + '.');
      if (k === 0) effect(st, i, { f: 1, m: 5 });
      else if (k === 2) effect(st, i, { j: 3, m: -6 });
      else { spend(st, i, REINVENT); return askCareer(st, i, 'any', 'end', 0); }
    }
    then(st, i, P.then, P.rem);
  }
  function then(st, i, t, rem) {
    if (t === 'move') return move(st, i, rem);
    if (t === 'spin') { st.step = 'spin'; return; }
    endTurn(st);
  }
  const atelierPrice = (p, id) => Math.max(0, ATELIERS[id].price - (p.career != null && CAREERS[p.career].perk === 'atelier' ? 10 : 0));

  /* ===== Vue d'un joueur : tout est public, sauf les cartes Opportunité des autres et les pioches ===== */
  function view(st, me) {
    const over = st.phase === 'over';
    return {
      ver: st.ver, phase: st.phase, me, turn: st.turn, turns: st.turns, step: st.step, winner: st.winner, mark: st.mark,
      pend: st.pend ? JSON.parse(JSON.stringify(st.pend)) : null,
      players: st.players.map((p, k) => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub,
        at: p.at, go: p.go, route: Object.assign({}, p.route), trail: p.trail.slice(-6), money: p.money, loans: p.loans, fame: p.fame, joy: p.joy,
        career: p.career, school: p.school, raise: p.raise, atelier: p.atelier, kids: p.kids, partner: p.partner, works: p.works.slice(),
        played: p.played, mod: p.mod, modv: p.modv, retired: p.retired, rank: p.rank, sale: p.sale,
        handN: p.hand.length, hand: k === me || over ? p.hand.slice() : null })),
      results: st.results ? JSON.parse(JSON.stringify(st.results)) : null,
      last: st.last,
      ev: (st.ev || []).map(e => e.t === 'opp' && e.who !== me && !over ? Object.assign({}, e, { card: null }) : e),
      log: st.log.slice(-8)
    };
  }

  // Temps que l'interface met à rejouer les événements du dernier coup (le bot attend autant).
  function pace(st) {
    const evs = (st.ev || []).filter(e => e.n > (st.mark || 0));
    let ms = 0;
    for (const e of evs) {
      if (e.t === 'spin') ms += e.r == null ? 300 : 2000;
      else if (e.t === 'wheel') ms += 1900;
      else if (e.t === 'duel') ms += 3000;
      else if (e.t === 'move') ms += 240 * e.path.length + 250;
      else if (e.t === 'event') ms += 1500;
      else if (e.t === 'fate') ms += 1900;
      else if (e.t === 'retire') ms += 1500;
      else if (e.t === 'space' || e.t === 'special' || e.t === 'steal' || e.t === 'work' || e.t === 'sold') ms += 600;
      else if (e.t === 'card' || e.t === 'opp' || e.t === 'choose') ms += 600;
      else if (e.t === 'turn') ms += 150;
    }
    return Math.max(800, Math.min(12000, ms + 400));
  }

  /* ===== Bots =====
     Ils ne voient que leur propre vue. Trois niveaux (opts.level 0, 1, 2) :
     0 : choisit au hasard et ne joue presque jamais ses cartes ;
     1 : prend les choix qui rapportent le plus en moyenne et joue les cartes utiles ;
     2 : vise en plus l'équilibre ★/♥, prend des risques quand il est en retard, s'en prend au premier
         et place ses « Pas mesuré ». */
  const VAL = { pay: 7, expo: 10, home: 10, opp: 6, ev: 1, fate: 3, baby: 15, tour: 12, love: 22, atelier: 8, grad: 4, crisis: 6,
    risk: 6, prize: 12, retro: 25, fork: 0, start: 0, create: 18, sale: 4, duel: 8, rival: 10, back: -12, leap: 9 };
  function evOpt(o, p) {
    let v = (o.m || 0) + 10 * (o.f || 0) + 10 * (o.j || 0) + 6 * (o.raise || 0) + (o.sp === 'work' ? 20 : 0);
    if (o.g) { const pr = (11 - o.g.min) / 10; v += pr * ((o.g.m || 0) + 10 * (o.g.f || 0)); }
    if ((o.m || 0) < 0 && p.money + (o.m || 0) < 0) v -= 5;   // un prêt coûte 5 de plus
    return v;
  }
  // Case atteinte en n pas (aux carrefours non choisis : première route).
  function peek(p, n) {
    let at = p.at, go = p.go;
    for (let s = 0; s < n; s++) {
      const sp = SPACES[at];
      if (!sp.next.length) break;
      if (sp.next.length > 1) { const br = p.route[sp.fork]; at = go != null ? go : br ? sp.opts.find(o => o.br === br).to : sp.next[0]; }
      else at = sp.next[0];
      go = null;
      if (STOP.has(SPACES[at].k)) break;
    }
    return at;
  }
  const totalOf = q => score(Object.assign({}, q, { hand: null })).total;
  function leader(v, opts) {
    let b = opts[0];
    opts.forEach(k => { if (totalOf(v.players[k]) > totalOf(v.players[b])) b = k; });
    return b;
  }
  function ahead(v, opts) {
    let b = opts[0];
    opts.forEach(k => { if (SPACES[v.players[k].at].u > SPACES[v.players[b].at].u) b = k; });
    return b;
  }
  function botAction(st, i, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    const v = view(st, i);
    if (v.phase !== 'play' || v.turn !== i) return null;
    const level = opts.level == null ? 1 : opts.level;
    const p = v.players[i], P = v.pend;
    if (P && P.who === i) return { t: 'choose', k: botChoose(v, i, P, level, R) };
    if (v.step !== 'spin') return null;
    if (!p.played && p.hand && p.hand.length && level > 0) {
      const kinds = p.hand.map(c => OPP[c].k);
      const pick = kk => kinds.indexOf(kk);
      for (const kk of ['promo', 'cachet', 'presse', 'muse']) {
        const k = pick(kk);
        if (k >= 0 && (kk !== 'cachet' || p.career != null)) return { t: 'card', k };
      }
      const rv = v.players.map((q, k) => k).filter(k => k !== i && !v.players[k].retired);
      const kr = pick('rumeur'), kc = pick('croche');
      if (rv.length && kr >= 0 && R() < (level >= 2 ? 0.7 : 0.4)) {
        const famed = rv.filter(k => v.players[k].fame > 0);
        if (famed.length) return { t: 'card', k: kr, v: level >= 2 ? leader(v, famed) : famed[Math.floor(R() * famed.length)] };
      }
      if (rv.length && kc >= 0 && R() < (level >= 2 ? 0.6 : 0.35)) return { t: 'card', k: kc, v: level >= 2 ? ahead(v, rv) : rv[Math.floor(R() * rv.length)] };
      const kp = pick('pas');
      if (kp >= 0 && level >= 2) {
        let best = 0, bv = 2;
        for (let n = 1; n <= 3; n++) { const val = VAL[SPACES[peek(p, n)].k] || 0; if (val > bv) { bv = val; best = n; } }
        if (best) return { t: 'card', k: kp, v: best };
      }
      const kd = pick('double') >= 0 ? pick('double') : pick('elan');
      if (kd >= 0 && R() < (level >= 2 ? 0.45 : 0.25)) return { t: 'card', k: kd };
      if (p.hand.length >= HAND && kp >= 0) return { t: 'card', k: kp, v: 3 };
    }
    return { t: 'spin' };
  }
  function botChoose(v, i, P, level, R) {
    const p = v.players[i];
    const rnd = n => Math.floor(R() * n);
    if (level === 0) return rnd(P.opts.length);
    const best = val => { let b = 0; P.opts.forEach((o, k) => { if (val(o) > val(P.opts[b])) b = k; }); return b; };
    if (P.kind === 'fork') {
      const idx = br => P.opts.findIndex(o => o.br === br);
      if (P.fork === 'f1') return idx(R() < (level >= 2 ? 0.65 : 0.5) ? 'arts' : 'self');
      const fame = score(Object.assign({}, p, { hand: null })).fame;
      if (P.fork === 'f2') {
        if (level >= 2) return idx(fame < p.joy ? 'tournee' : p.joy < fame ? 'famille' : (R() < 0.5 ? 'famille' : 'tournee'));
        return rnd(2);
      }
      if (P.fork === 'f3' || P.fork === 'f4') {
        const bold = P.fork === 'f3' ? 'oeuvre' : 'gloire', safe = P.fork === 'f3' ? 'sure' : 'legs';
        if (level >= 2) {
          const mine = totalOf(p);
          const top = Math.max(...v.players.map((q, k) => k === i ? -1e9 : totalOf(q)));
          return idx(mine < top ? bold : safe);
        }
        return idx(R() < 0.4 ? bold : safe);
      }
      return 0;
    }
    if (P.kind === 'career') {
      return best(id => { const c = CAREERS[id]; return c.pay * 8 + (c.perk === 'fame' || c.perk === 'joy' ? 25 : c.perk === 'opp' ? 15 : c.perk === 'work' ? 18 : c.perk === 'atelier' ? 12 : 0)
        + (level >= 2 && c.perk === 'fame' && p.fame < p.joy ? 8 : 0) + (level >= 2 && c.perk === 'joy' && p.joy < p.fame ? 8 : 0); });
    }
    if (P.kind === 'atelier') {
      return best(id => {
        if (id < 0) return 0;
        const a = ATELIERS[id], price = atelierPrice(p, id);
        const perk = p.career != null && CAREERS[p.career].perk === 'atelier' ? 10 : 0;
        const loans = Math.max(0, Math.ceil((price - p.money) / LOAN));
        return (a.lo + a.hi) / 2 + perk - price + 10 * (a.f + a.j) - 5 * loans;
      });
    }
    if (P.kind === 'event') {
      const os = (P.deck === 'fate' ? FATE : EVENTS)[P.card].opts;
      return best(j => evOpt(os[j], p));
    }
    if (P.kind === 'target') {
      if (P.why === 'duel') return P.opts.indexOf(level >= 2 ? leader(v, P.opts) : P.opts[rnd(P.opts.length)]);
      let b = 0; P.opts.forEach((k, j) => { if (v.players[k].fame > v.players[P.opts[b]].fame) b = j; });
      return level >= 2 ? P.opts.indexOf(leader(v, P.opts.filter(k => v.players[k].fame > 0).length ? P.opts.filter(k => v.players[k].fame > 0) : P.opts)) : b;
    }
    if (P.kind === 'sale') {
      // Vendre quand l'argent manque, ou une œuvre faible ; garder les belles pièces.
      const ws = p.works;
      let lo = 0, hi = 0;
      ws.forEach((q, j) => { if (q < ws[lo]) lo = j; if (q > ws[hi]) hi = j; });
      if (p.money < 12 || p.loans) return hi;
      if (ws[lo] <= 2) return lo;
      return P.opts.length - 1;
    }
    if (P.kind === 'crisis') {
      const c = p.career != null ? CAREERS[p.career] : null;
      if (c && c.pay <= 6 && p.money >= REINVENT && level >= 1) return 1;
      const fame = score(Object.assign({}, p, { hand: null })).fame;
      return p.joy + 2 < fame ? 2 : 0;
    }
    return 0;
  }
  // Coup de secours (jamais refusé) : choisir la première option, ou lancer la roue.
  function fallback(st, i) {
    if (st.pend && st.pend.who === i) return { t: 'choose', k: 0 };
    return { t: 'spin' };
  }
  // Joueur qui doit agir maintenant.
  const actor = st => st.phase !== 'play' ? -1 : st.turn;

  const api = { MAXP, START_MONEY, LOAN, LOAN_COST, HAND, SCHOOL_FEE, ROW, ROWS, UNITS, BACK, LEAP, DUEL_GAIN, REINVENT,
    NAMES, SPACES, STOP, CAREERS, PERKS, ATELIERS, OPP, OPP_KINDS, EVENTS, FATE,
    salary, score, workFame, workPrice, atelierPrice, isFork, newGame, apply, view, pace, botAction, fallback, actor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OdysseeEngine = api;
})(typeof window !== 'undefined' ? window : this);
