// Teste le JavaScript de index.html tel quel (script extrait, exécuté avec un DOM minimal simulé).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(`${__dirname}/../index.html`, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const el = () => ({ addEventListener() {}, value: '', innerHTML: '' });
const front = vm.runInNewContext(`${script}; ({ okk, tile, fr, bggCard, liens, findBga, bgaBadge, auteur, retour, pile, panierHtml, semblables, lbcUrl, okkUrl, planPanier, conseilPanier, suivis, listes, basculerSuivi, majMax, donneesSauvegarde, fusionner, restaurer, histoHtml, suiviHtml })`, {
  document: { querySelector: el }, location: { search: '' }, history: {}, fetch: async () => { throw new Error('pas de réseau'); }, URLSearchParams,
});

const annonce = (date, over = {}) => ({ prix: 20, etat: 'correct', ville: 'Ivry', cp: '94200', date, bonneAffaire: false, extensions: false, envoi: false, ...over });
const okkazeo = annonces => ({ total: 14, min: 20, max: 190, url: 'https://www.okkazeo.com/jeux/1/x', annonces });
const year = new Date().getFullYear();

test('date d\'une annonce de cette année : jour/mois', () => {
  assert.ok(front.okk(okkazeo([annonce(`${year}-10-10`)]), '#').includes('>10/10<'));
});
test('date d\'une annonce d\'une année précédente : l\'année est affichée (sinon elle paraît récente)', () => {
  assert.ok(front.okk(okkazeo([annonce(`${year - 1}-12-07`)]), '#').includes(`>07/12/${year - 1}<`));
});
test('aucune annonce près de Paris mais 14 en France → lien vers les annonces France', () => {
  const h = front.okk(okkazeo([]), '#');
  assert.ok(h.includes('0 près de Paris') && h.includes('Voir les 14 annonces France'));
});
test('note absente → « pas encore d\'avis », source nulle → « indisponible »', () => {
  assert.ok(front.tile('Philibert', 'red', { note: null, titre: 'Clank!', url: 'u' }, 5, 'avis', 's').includes('pas encore d\'avis'));
  assert.ok(front.tile('BGG', 'blue', null, 10, 'votes', 's').includes('indisponible'));
});
test('tuile MyLudo : note sur 10 et nombre de notes', () => {
  const h = front.tile('MyLudo', 'purple', { note: 8.3, avis: 1500, titre: 'Clank!', url: 'u' }, 10, 'notes', 's');
  assert.ok(h.includes('8,3') && h.includes('/10') && h.includes('1500 notes') && h.includes('MyLudo'));
});
test('texte venant des sites échappé (pas d\'injection HTML)', () => {
  const h = front.okk(okkazeo([annonce(`${year}-01-02`, { ville: '<img src=x onerror=alert(1)>' })]), '#');
  assert.ok(!h.includes('<img src=x'));
});

const ml = over => ({ note: 8.3, avis: 1500, titre: 'Clank!', url: 'https://www.myludo.fr/#!/game/clank-19410', annee: 2017, joueurs: '2 — 4', duree: 60, complexite: 2.5, ...over });
const bggD = over => ({ query: 'abyss', myludo: { titre: 'Abyss' }, liens: { bgg: 'https://boardgamegeek.com/geeksearch.php?q=x' },
  bgg: { note: 7.3, votes: 17096, duree: '30–60', joueurs: '2–4', poids: 2.31, annee: 2014, titre: 'Abyss', url: 'https://boardgamegeek.com/boardgame/155987',
    mecaniques: ['Enchères', 'Gestion de main', 'Stop ou encore'], themes: ['Fantastique'] }, ...over });
test('grand encart BGG : note, votes, infos, style de jeu en français, lien vers la page BGG', () => {
  const h = front.bggCard(bggD(), null);
  for (const t of ['BoardGameGeek', '7,3', '/10', '17096 votes', '30–60 min', '👥 2–4', '2,31/5', 'Enchères', 'Stop ou encore', 'chip th">Fantastique', 'href="https://boardgamegeek.com/boardgame/155987"']) assert.ok(h.includes(t), t);
});
test('grand encart BGG : fiche absente → indisponible + recherche BGG ; style vide → « non renseigné » sans effacer la note', () => {
  const h = front.bggCard(bggD({ bgg: null, bggUrl: null, query: 'clank', myludo: { titre: 'Clank!' } }), null);
  assert.ok(h.includes('indisponible') && h.includes('Chercher sur BoardGameGeek'));
  const v = front.bggCard(bggD({ bgg: { ...bggD().bgg, mecaniques: [], themes: [] } }), null);
  assert.ok(v.includes('non renseigné') && v.includes('7,3'));
});
test('grand encart BGG : texte échappé', () => {
  assert.ok(!front.bggCard(bggD({ bgg: { ...bggD().bgg, mecaniques: ['<img src=x onerror=alert(1)>'] } }), null).includes('<img src=x'));
});
test('tuile MyLudo dans la page : note, notes, titre, difficulté MyLudo, sans durée', async () => {
  const els = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', addEventListener() {} });
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, URLSearchParams,
    fetch: async u => (String(u).includes('/webhook/') ? { ok: true, json: async () => ({ query: 'clank', myludo: ml(), bgg: null, liens: { bgg: '#' }, okkazeo: null }) } : { ok: false }) };
  const f = vm.runInNewContext(`${script}; ({ lancer })`, ctx);
  f.lancer('clank');
  await new Promise(r => setTimeout(r, 10));
  const tuiles = els['#out'].innerHTML.match(/<div class="tiles">[\s\S]*?<\/div><\/div><\/div>/)[0];
  for (const t of ['MyLudo', '8,3', '1500 notes', '« Clank! »']) assert.ok(tuiles.includes(t), t);
  assert.ok(!tuiles.includes('⏱'));
  assert.ok(tuiles.includes('⚖ 2,5/5'));
});
test('semblables : bouton 🔍 portant le titre (échappé) pour relancer la recherche', () => {
  const h = front.semblables({ similaires: [{ titre: "L'Île \"X\"", annee: 2019, url: 'u', note: 8 }] });
  assert.ok(h.includes('class="go"') && h.includes('data-q="L&#39;Île &quot;X&quot;"'), h);
});

const games = require('../lib/bga-games.json');
const lien = over => ({ query: 'abyss', myludo: { titre: 'Abyss' }, bggUrl: 'https://boardgamegeek.com/boardgame/361214/order-overload-cafe', liens: { bgg: 'https://boardgamegeek.com/geeksearch.php?q=x' }, ...over });
test('BGA : Abyss jouable, lien de la partie ; casse et accents ignorés', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(front.findBga(['abyss'], games))), { nom: 'Abyss', url: 'https://boardgamearena.com/gamepanel?game=abyss', bggId: 155987 });
  assert.ok(front.findBga(['7 Wonders DUEL'], games).url.endsWith('game=sevenwondersduel'));
  assert.ok(front.findBga(['Terraforming Mars'], games).url.endsWith('game=terraformingmars')); // pas la variante « dice game »
});
test('BGA : à une lettre près (« catane »), alias long, titre MyLudo en second recours', () => {
  assert.ok(front.findBga(['catane'], games).url.endsWith('game=catan'));
  assert.ok(front.findBga(['Les Colons de Catane'], games).url.endsWith('game=catan'));
  assert.ok(front.findBga(['clic', 'Abyss'], games).url.endsWith('game=abyss'));
});
test('BGA : Clank! absent, pas de correspondance « contient », alias court ignoré, liste absente → null', () => {
  assert.equal(front.findBga(['clank', 'Clank!'], games), null);
  assert.equal(front.findBga(['dune'], games), null);
  assert.equal(front.findBga(['TTR'], games), null);
  assert.equal(front.findBga(['abyss'], null), null);
  assert.equal(front.findBga([], games), null);
});
test('liens : page BGG directe', () => {
  const h = front.liens(lien(), games);
  assert.ok(h.includes('href="https://boardgamegeek.com/boardgame/361214/order-overload-cafe"') && h.includes('BoardGameGeek ↗'));
  assert.ok(!h.includes('Board Game Arena')); // la pastille BGA est à côté du nombre de joueurs, plus dans cette bande
});
test('liens : sans lien Okkazeo, repli par l’identifiant BGA ; sinon recherche BGG', () => {
  assert.ok(front.liens(lien({ bggUrl: null }), games).includes('href="https://boardgamegeek.com/boardgame/155987"'));
  const h = front.liens(lien({ bggUrl: null, query: 'clank', myludo: { titre: 'Clank!' } }), games);
  assert.ok(h.includes('geeksearch.php?q=x') && h.includes('Chercher sur BoardGameGeek'));
});
test('pastille BGA : jeu jouable → « BGA ✓ » cliquable vers la page du jeu sur BGA', () => {
  const h = front.bgaBadge(lien(), games);
  assert.ok(h.includes('<a class="bga oui"') && h.includes('href="https://boardgamearena.com/gamepanel?game=abyss"') && h.includes('BGA ✓'));
});
test('pastille BGA : jeu absent → coche barrée sans lien ; liste injoignable → rien', () => {
  const h = front.bgaBadge(lien({ query: 'clank', myludo: { titre: 'Clank!' } }), games);
  assert.ok(h.includes('bga non') && h.includes('<s>✓</s>') && !h.includes('href') && !h.includes('boardgamearena.com'));
  assert.equal(front.bgaBadge(lien(), null), '');
});
const jeuxAuteur = { nom: 'Paul Dennen', jeux: [{ titre: 'Dune Imperium', annee: 2021, url: 'https://www.myludo.fr/#!/game/dune-1' }, { titre: 'Eternal', annee: 2019, url: 'https://www.myludo.fr/#!/game/eternal-2' }] };
test('même auteur : encart à part, nom de l’auteur, jeux et bouton 🔍', () => {
  const h = front.auteur(ml({ memeAuteur: jeuxAuteur }));
  assert.ok(h.includes('class="aut"') && h.includes('Du même auteur · Paul Dennen') && h.includes('Dune Imperium') && h.includes('data-q="Eternal"'));
});
test('même auteur : absent ou vide → pas d’encart', () => {
  assert.equal(front.auteur(ml({ memeAuteur: null })), '');
  assert.equal(front.auteur(ml({ memeAuteur: { nom: 'X', jeux: [] } })), '');
  assert.equal(front.auteur(null), '');
});
test('bouton retour : absent sans historique, sinon « Retour à <jeu précédent> » (titre échappé)', () => {
  front.pile.length = 0;
  assert.equal(front.retour(), '');
  front.pile.push({ query: 'clank', myludo: { titre: '<b>Clank!</b>' } });
  const h = front.retour();
  assert.ok(h.includes('class="back"') && h.includes('Retour à &lt;b&gt;Clank!&lt;/b&gt;') && !h.includes('<b>Clank'));
  front.pile.length = 0;
  front.pile.push({ query: 'abyss', myludo: null });
  assert.ok(front.retour().includes('Retour à abyss'));
  front.pile.length = 0;
});

const panier = { jeux: [{ demande: '7 wonders duel', titre: '7 Wonders Duel', url: 'https://www.okkazeo.com/jeux/1/x', annonces: 22 }, { demande: 'zzz', titre: null, url: null, annonces: 0 }],
  vendeurs: [{ vendeur: 'gegeor', ville: 'Paris', cp: '75016', procheParis: true, envoi: false, nbJeux: 2, total: 38,
    annonces: [{ jeu: '7 Wonders Duel', prix: 18, etat: 'neuf', url: 'https://www.okkazeo.com/annonces/1/a' }, { jeu: 'Carcassonne', prix: 20, etat: 'neuf', url: 'https://www.okkazeo.com/annonces/2/b' }] }], erreurs: [] };
test('matchmaking : jeux trouvés ou non, vendeur avec ses annonces cliquables, près de Paris', () => {
  const h = front.panierHtml(panier);
  for (const x of ['7 Wonders Duel', '22 annonces', 'zzz : introuvable sur Okkazeo', 'gegeor', 'Paris', '(75016)', 'près de Paris', '2 jeux', '38 €', 'Carcassonne', 'href="https://www.okkazeo.com/annonces/2/b"']) assert.ok(h.includes(x), x);
});
test('matchmaking : aucun vendeur commun → message ; erreurs affichées ; texte échappé', () => {
  assert.ok(front.panierHtml({ ...panier, vendeurs: [] }).includes('Aucun vendeur ne propose au moins 2 de ces jeux'));
  const vs = panier.vendeurs[0];
  const hs = front.panierHtml({ ...panier, securises: { jeux: ['Clank!', 'Azul'], introuvables: [], vendeurs: [vs] } });
  assert.ok(hs.includes('Vendeurs qui ont tes jeux à sécuriser') && hs.includes('Clank! + Azul') && hs.includes('Autres vendeurs'));
  assert.ok(front.panierHtml({ ...panier, securises: { jeux: ['Clank!', 'Azul'], introuvables: [], vendeurs: [] } }).includes("Aucun vendeur n'a à la fois Clank! et Azul"));
  assert.ok(front.panierHtml({ ...panier, securises: { jeux: [], introuvables: ['Zzz'], vendeurs: [] } }).includes('Introuvable sur Okkazeo : Zzz'));
  assert.ok(front.panierHtml({ ...panier, erreurs: ['Zzz: page de recherche inattendue'], securises: { jeux: [], introuvables: ['Zzz'], vendeurs: [] } }).includes('Okkazeo ne répond pas pour Zzz'));
  assert.ok(!front.panierHtml(panier).includes('sécuriser'));
  assert.ok(front.panierHtml({ ...panier, erreurs: ['azul: HTTP 403'] }).includes('azul: HTTP 403'));
  assert.ok(!front.panierHtml({ ...panier, vendeurs: [{ ...panier.vendeurs[0], vendeur: '<img src=x>' }] }).includes('<img src=x>'));
});
test('cache : un jeu déjà chargé se réaffiche sans nouvel appel au webhook', async () => {
  let appels = 0;
  const out = { innerHTML: '', addEventListener() {} };
  const ctx = {
    document: { querySelector: s => (s === '#out' ? out : el()) }, location: { search: '' }, history: { replaceState() {} }, URLSearchParams,
    fetch: async u => { if (String(u).includes('/webhook/notes-jeux?')) { appels++; return { ok: true, json: async () => ({ query: 'abyss', myludo: null, liens: { bgg: '#' }, okkazeo: null }) }; } return { ok: false }; },
  };
  const f = vm.runInNewContext(`${script}; ({ search })`, ctx);
  await f.search('abyss');
  await f.search('Abyss ');
  assert.equal(appels, 1);
  assert.ok(out.innerHTML.includes('abyss'));
});

test('plusieurs jeux séparés par des virgules : un onglet par jeu, tous chargés en parallèle, navigation sans rechargement', async () => {
  const appels = [];
  const els = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', handlers: {}, addEventListener(t, h) { this.handlers[t] = h; } });
  const ctx = {
    document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, scrollTo() {}, URLSearchParams,
    fetch: async u => {
      const m = String(u).match(/webhook\/notes-jeux\?q=(.*)$/);
      if (!m) return { ok: false };
      const q = decodeURIComponent(m[1]);
      appels.push(q);
      return { ok: true, json: async () => ({ query: q, myludo: { titre: 'Titre ' + q }, liens: { bgg: '#' }, okkazeo: null }) };
    },
  };
  const f = vm.runInNewContext(`${script}; ({ lancer })`, ctx);
  f.lancer('abyss, Clank ; abyss, azul, a, b, c, d, e');
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(appels.sort(), ['Clank', 'a', 'abyss', 'azul', 'b', 'c', 'd', 'e'].sort()); // doublon retiré
  const out = els['#out'];
  assert.ok(out.innerHTML.includes('class="onglets"') && out.innerHTML.includes('Titre abyss') && out.innerHTML.includes('onglet-g on'));
  const clic = i => out.handlers.click({ target: { closest: s => (s === '.onglet' ? { dataset: { i: String(i) } } : null) } });
  clic(2);
  await new Promise(r => setTimeout(r, 5));
  assert.ok(out.innerHTML.includes('<h1>Titre azul</h1>'), 'onglet 3 affiché');
  assert.equal(appels.length, 8); // aucun nouvel appel en changeant d'onglet
});
test('un seul jeu : pas de barre d’onglets', async () => {
  const els = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', addEventListener() {} });
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, URLSearchParams,
    fetch: async u => (String(u).includes('/webhook/') ? { ok: true, json: async () => ({ query: 'abyss', myludo: null, liens: { bgg: '#' }, okkazeo: null }) } : { ok: false }) };
  const f = vm.runInNewContext(`${script}; ({ lancer })`, ctx);
  f.lancer('abyss');
  await new Promise(r => setTimeout(r, 10));
  assert.ok(!els['#out'].innerHTML.includes('class="onglets"'));
});

test('liens : la page BGG vient de la fiche BGG en priorité (token BGG), puis d’Okkazeo', () => {
  const h = front.liens(lien({ bgg: { url: 'https://boardgamegeek.com/boardgame/155987' }, bggUrl: 'https://boardgamegeek.com/boardgame/1/autre' }), games);
  assert.ok(h.includes('href="https://boardgamegeek.com/boardgame/155987"') && !h.includes('/autre'));
});

test('tuile BGG : durée et poids affichés sous la note', () => {
  const h = front.tile('BGG', 'blue', { note: 7.8, votes: 48292, duree: '30–60', poids: 2.23, titre: 'Clank!', url: 'u' }, 10, 'votes', 's');
  assert.ok(h.includes('7,8') && h.includes('48292 votes') && h.includes('⏱ 30–60 min') && h.includes('⚖ 2,23/5'));
  const sans = front.tile('Philibert', 'red', { note: 4.5, avis: 3, titre: 'X', url: 'u' }, 5, 'avis', 's');
  assert.ok(!sans.includes('⏱') && !sans.includes('⚖')); // les autres sources n'ont ni durée ni poids
});

test('encart « Les joueurs aiment aussi » : recommandations BGG avec note et bouton 🔍 ; rien si absentes', () => {
  const h = front.semblables({ similaires: [{ titre: 'Everdell', annee: 2018, url: 'https://boardgamegeek.com/boardgame/199792/everdell', note: 8 }] });
  assert.ok(h.includes('Les joueurs aiment aussi · recommandations BGG') && h.includes('Everdell') && h.includes('href="https://boardgamegeek.com/boardgame/199792/everdell"') && h.includes('data-q="Everdell"'));
  assert.equal(front.semblables({ similaires: null }), '');
  assert.equal(front.semblables({ similaires: [] }), '');
});

// ---- v2 : rang, idéal, extensions, mécaniques cliquables, bonne affaire, comparateur, onglets ajoutés par 🔍
const front2 = vm.runInNewContext(`${script}; ({ bggCard, okk, comparerHtml, dealTag, prixNeuf, neufHtml, tile })`, {
  document: { querySelector: el }, location: { search: '' }, history: {}, fetch: async () => { throw new Error('pas de réseau'); }, URLSearchParams,
});
const bggV2 = over => ({ query: 'abyss', myludo: { titre: 'Abyss' }, liens: { bgg: '#' }, bgg: { id: '155987', note: 7.3, votes: 17096, duree: '30–60', joueurs: '2–4', poids: 2.31, annee: 2014,
  titre: 'Abyss', url: 'https://boardgamegeek.com/boardgame/155987', rang: 453, rangCat: { rang: 341, nom: 'stratégie' }, ideal: '4', extensions: 7,
  mecaniques: [{ id: '2012', nom: 'Enchères' }, { id: '2661', nom: 'Stop ou encore' }], themes: ['Fantastique'], ...over } });
test('encart BGG v2 : rang général + catégorie, idéal à, pastille Extensions ✓ cliquable, mécaniques cliquables', () => {
  const h = front2.bggCard(bggV2(), null);
  for (const t of ['🏆 #453 · #341 stratégie', '👥 2–4 · idéal à 4', 'data-ext="155987"', 'Extensions ✓', 'data-meca="2661"', 'data-nom="Stop ou encore"', 'id="mecabox"', 'id="extbox"']) assert.ok(h.includes(t), t);
  const sans = front2.bggCard(bggV2({ extensions: 0, rang: null, ideal: null }), null);
  assert.ok(!sans.includes('Extensions ✓') && !sans.includes('🏆') && !sans.includes('idéal'));
});
test('bonne affaire : écart au neuf le moins cher (Esprit Jeu / Philibert), couleur selon l’écart', () => {
  assert.equal(front2.prixNeuf({ espritjeu: { prix: 54 }, philibert: { prix: 57.9 } }), 54);
  assert.equal(front2.prixNeuf({ espritjeu: null, philibert: { prix: null } }), null);
  assert.equal(front2.prixNeuf({ espritjeu: { prix: 54 }, philibert: { prix: 57.9 }, ludifolie: { prix: 48.6, prixBase: 54 } }), 48.6);
  const nh = front2.neufHtml({ espritjeu: { prix: 54 }, ludifolie: { prix: 48.6, prixBase: 54 } });
  assert.ok(nh.includes('Neuf dès 48,6 € · Ludifolie') && nh.includes('prix de base 54 €'), nh);
  assert.equal(front2.neufHtml({}), '');
  assert.ok(front2.dealTag(30, 54).includes('deal top') && front2.dealTag(30, 54).includes('−44 %'));
  assert.ok(front2.dealTag(45, 54).includes('deal moy'));
  assert.ok(front2.dealTag(60, 54).includes('deal bof') && front2.dealTag(60, 54).includes('+11 %'));
  assert.equal(front2.dealTag(30, null), '');
  const h = front2.okk(okkazeo([annonce(`${year}-01-02`, { prix: 20, cp: '75013' })]), '#', 54);
  assert.ok(h.includes('−63 %') && h.includes('neuf dès 54 €'));
});
test('tuile boutique : prix neuf affiché', () => {
  assert.ok(front2.tile('Philibert', 'red', { note: 4.7, avis: 3, titre: 'X', url: 'u', prix: 57.9 }, 5, 'avis', 's').includes('57,9 € neuf'));
});
test('comparateur : une colonne par jeu, meilleure note / plus petit prix en vert, valeur absente « – »', () => {
  const a = { query: 'a', myludo: { titre: 'Abyss', note: 7.4 }, bgg: { note: 7.3, rang: 453, poids: 2.3 }, espritjeu: { prix: 32 }, okkazeo: { min: 30 } };
  const c = { query: 'c', myludo: { titre: 'Clank!', note: 8.3 }, bgg: { note: 7.8, rang: 165 }, philibert: { prix: 45 }, okkazeo: { min: 20 } };
  const h = front2.comparerHtml([a, c, null]);
  assert.ok(h.includes('<th>Abyss</th>') && h.includes('<th>Clank!</th>'));
  assert.ok(h.includes('<td class="best">7,8/10</td>') && h.includes('<td class="best">#165</td>') && h.includes('<td class="best">32 €</td>') && h.includes('<td class="best">20 €</td>'));
  assert.ok(h.includes('<td>–</td>')); // poids de Clank absent
  assert.ok(front2.comparerHtml([a]).includes('au moins 2 jeux'));
});
test('🔍 ouvre le jeu ET l’ajoute en onglet (le jeu d’origine aussi), ✕ ferme, bouton 🛒 vers le matchmaking', async () => {
  const els = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', handlers: {}, addEventListener(t, h) { this.handlers[t] = h; }, scrollIntoView() {}, focus() {} });
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, scrollTo() {}, URLSearchParams,
    fetch: async u => { const m = String(u).match(/notes-jeux\?q=(.*)$/); return m ? { ok: true, json: async () => ({ query: decodeURIComponent(m[1]), myludo: { titre: 'T ' + decodeURIComponent(m[1]) }, liens: { bgg: '#' }, okkazeo: null }) } : { ok: false }; } };
  const f = vm.runInNewContext(`${script}; ({ lancer, onglets: () => onglets, actif: () => actif })`, ctx);
  f.lancer('abyss');
  await new Promise(r => setTimeout(r, 10));
  assert.equal(f.onglets().length, 0); // une seule recherche : pas d'onglets
  const out = els['#out'];
  const clic = cible => out.handlers.click({ target: { closest: s => cible(s) } });
  clic(s => (s === '.go' ? { dataset: { q: 'ra' } } : null));
  await new Promise(r => setTimeout(r, 10));
  assert.deepEqual([...f.onglets()], ['abyss', 'ra']);
  assert.equal(f.actif(), 1);
  assert.ok(out.innerHTML.includes('<h1>T ra</h1>') && out.innerHTML.includes('data-x="0"') && out.innerHTML.includes('⚖ Comparer'));
  assert.ok(out.innerHTML.includes('Retour à T abyss')); // le bouton Retour reste
  assert.ok(els['#vers'].innerHTML.includes('🛒 2 jeux → matchmaking'));
  els['#vers'].handlers.click({ target: { closest: s => (s === '#versPanier' ? {} : null) } });
  assert.equal(els['#pj'].value, 'T abyss\nT ra');
  clic(s => (s === '[data-x]' ? { dataset: { x: '1' } } : null));
  await new Promise(r => setTimeout(r, 10));
  assert.deepEqual([...f.onglets()], ['abyss']);
  assert.ok(out.innerHTML.includes('<h1>T abyss</h1>'));
});

// ---- extensions ouvertes dans l'appli, liens sans pop-up, listes
const front3 = vm.runInNewContext(`${script}; ({ extensionsHtml, bgaBadge, okk })`, {
  document: { querySelector: el }, location: { search: '' }, history: {}, fetch: async () => { throw new Error('pas de réseau'); }, URLSearchParams,
});
test('extension : son titre ouvre sa page de jeu dans l’appli (data-q), pas BoardGameGeek', () => {
  const h = front3.extensionsHtml([{ titre: 'Abyss: Kraken', annee: 2015, url: 'https://boardgamegeek.com/boardgame/1', note: 7.4 }]);
  assert.ok(h.includes('class="lien" data-q="Abyss: Kraken"') && !h.includes('href='), h);
});
test('liens Okkazeo en fenêtre indépendante (demandé), autres liens dans le même onglet ; pastille BGA suivie du + « À tester sur BGA »', () => {
  assert.ok(front3.okk(okkazeo([]), '#').includes('target="_blank" rel="noopener"'), 'Okkazeo : nouvelle fenêtre');
  const h = front3.bgaBadge(lien(), games);
  assert.ok(!h.includes('_blank') && h.includes('class="bga plus"') && h.includes('data-liste="À tester sur BGA"'));
  assert.ok(!front3.bgaBadge(lien({ query: 'clank', myludo: { titre: 'Clank!' } }), games).includes('plus'));
});
test('listes : ajout depuis le jeu, gardées dans localStorage, écran « Mes listes », création, retrait', async () => {
  const stock = {};
  const els = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', handlers: {}, addEventListener(t, h) { this.handlers[t] = h; }, querySelectorAll: () => [], scrollIntoView() {}, focus() {} });
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, scrollTo() {}, URLSearchParams,
    localStorage: { getItem: k => stock[k] ?? null, setItem: (k, v) => { stock[k] = v; } },
    fetch: async u => (String(u).includes('notes-jeux?q=') ? { ok: true, json: async () => ({ query: 'abyss', myludo: { titre: 'Abyss' }, liens: { bgg: '#' }, okkazeo: null }) } : { ok: false }) };
  const f = vm.runInNewContext(`${script}; ({ lancer, listes })`, ctx);
  assert.deepEqual([...f.listes.map(l => l.nom)], ['À essayer', 'À acheter', 'À tester sur BGA', 'Ma ludothèque']);
  f.lancer('abyss');
  await new Promise(r => setTimeout(r, 10));
  const out = els['#out'];
  assert.ok(out.innerHTML.includes('＋ Liste') && out.innerHTML.includes('data-liste="À acheter"'));
  const clic = cible => out.handlers.click({ target: { closest: s => cible(s) } });
  clic(s => (s === '[data-liste]' ? { dataset: { liste: 'À acheter' } } : null));
  assert.deepEqual(JSON.parse(stock['notesJeux.listes']).find(l => l.nom === 'À acheter').jeux, ['Abyss']);
  assert.ok(els['#vers'].innerHTML.includes('📋 Mes listes (1)'));
  els['#vers'].handlers.click({ target: { closest: s => (s === '#versListes' ? {} : null) } });
  assert.ok(out.innerHTML.includes('📋 Mes listes') && out.innerHTML.includes('data-q="Abyss"') && out.innerHTML.includes('Retour à Abyss'));
  clic(s => (s === '[data-nvl]' ? { closest: () => ({ querySelector: () => ({ value: ' Soirées ' }) }) } : null));
  assert.ok(out.innerHTML.includes('Soirées · 0') && out.innerHTML.includes('data-suppr="Soirées"'));
  assert.ok(!out.innerHTML.includes('data-suppr="À acheter"')); // listes fixes non supprimables
  clic(s => (s === '[data-retire]' ? { dataset: { retire: 'À acheter', titre: 'Abyss' } } : null));
  assert.ok(out.innerHTML.includes('À acheter · 0'));
  const f2 = vm.runInNewContext(`${script}; ({ listes })`, { ...ctx, document: { querySelector: el } });
  assert.ok(f2.listes.some(l => l.nom === 'Soirées')); // relue au chargement suivant
});

test('sauvegarde Drive : connexion (sauvegarde vide / existante / clé refusée), restauration, auto-sauvegarde seulement après synchro', async () => {
  const stock = {}, appels = [], timers = [];
  let serveur = { ok: true, vide: true }, confirmer = true;
  const els = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', textContent: '', handlers: {}, addEventListener(t, h) { this.handlers[t] = h; }, querySelectorAll: () => [], scrollIntoView() {}, focus() {} });
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, scrollTo() {}, URLSearchParams,
    localStorage: { getItem: k => stock[k] ?? null, setItem: (k, v) => { stock[k] = v; }, removeItem: k => { delete stock[k]; } },
    setTimeout: fn => { timers.push(fn); return timers.length; }, clearTimeout() {}, confirm: () => confirmer,
    fetch: async (u, o) => { const b = JSON.parse(o.body); appels.push(b); return b.cle === 'refusee' ? { ok: false, status: 403, json: async () => ({ ok: false, erreur: 'clé invalide' }) } : { ok: true, status: 200, json: async () => (b.op === 'load' ? serveur : { ok: true }) }; } };
  const f = vm.runInNewContext(`${script}; ({ listes, afficherListes, sauvAction, basculer })`, ctx);
  f.afficherListes();
  assert.ok(els['#out'].innerHTML.includes('data-sauv="cle"') && !els['#out'].innerHTML.includes('data-sauv="save"'));
  // pas de clé / pas synchronisé : aucune sauvegarde automatique
  f.basculer('À acheter', 'Azul');
  assert.equal(timers.length, 0);
  // clé refusée : elle n'est pas gardée
  els['#sauvcle'] = { value: 'refusee' };
  await f.sauvAction('cle');
  assert.ok(!stock['notesJeux.cle'] && els['#sauvetat'].textContent.includes('clé invalide'));
  // clé bonne, rien sur le serveur : les listes de l'appareil sont sauvegardées
  els['#sauvcle'] = { value: 'bonne-cle' };
  await f.sauvAction('cle');
  const sv = appels.filter(a => a.op === 'save').pop();
  assert.equal(stock['notesJeux.cle'], 'bonne-cle');
  assert.ok(stock['notesJeux.sync'] && sv.app === 'notes-jeux' && sv.data.listes.find(l => l.nom === 'À acheter').jeux.includes('Azul'));
  assert.ok(els['#out'].innerHTML.includes('data-sauv="save"') && els['#out'].innerHTML.includes('sauvegarde créée'));
  // synchronisé : une modification programme la sauvegarde automatique
  f.basculer('À acheter', 'Clank');
  assert.equal(timers.length, 1);
  await timers[0]();
  assert.ok(appels.filter(a => a.op === 'save').pop().data.listes.find(l => l.nom === 'À acheter').jeux.includes('Clank'));
  // restauration : remplace les listes, les listes fixes manquantes sont recréées
  serveur = { ok: true, data: { date: '2026-11-14T10:00:00Z', listes: [{ nom: 'Soirées', jeux: ['Dixit', 42] }] } };
  await f.sauvAction('load');
  assert.deepEqual([...f.listes.map(l => l.nom)], ['À essayer', 'À acheter', 'À tester sur BGA', 'Ma ludothèque', 'Soirées']);
  assert.deepEqual([...f.listes.find(l => l.nom === 'Soirées').jeux], ['Dixit']);
  assert.ok(JSON.parse(stock['notesJeux.listes']).some(l => l.nom === 'Soirées'));
  // restauration refusée par l'utilisateur : rien ne change
  confirmer = false;
  serveur = { ok: true, data: { listes: [{ nom: 'Autre', jeux: [] }] } };
  await f.sauvAction('load');
  assert.ok(!f.listes.some(l => l.nom === 'Autre'));
  // sauvegarde illisible : message d'erreur, listes intactes
  confirmer = true;
  serveur = { ok: true, data: { listes: 'x' } };
  await f.sauvAction('load');
  assert.ok(els['#sauvetat'].textContent.includes('illisible') && f.listes.some(l => l.nom === 'Soirées'));
  // oublier la clé
  await f.sauvAction('oubli');
  assert.ok(!stock['notesJeux.cle'] && !stock['notesJeux.sync']);
});

test('sauvegarde Drive entre appareils : récupération à l\'ouverture, ignorée si pas plus récente, fusion au lieu d\'écraser', async () => {
  const stock = { 'notesJeux.cle': 'k', 'notesJeux.sync': '2026-11-14T10:00:00.000Z' }, appels = [];
  let serveur = { ok: true, vide: true };
  const els = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', textContent: '', handlers: {}, addEventListener(t, h) { this.handlers[t] = h; }, querySelectorAll: () => [], scrollIntoView() {}, focus() {} });
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, scrollTo() {}, URLSearchParams,
    localStorage: { getItem: k => stock[k] ?? null, setItem: (k, v) => { stock[k] = v; }, removeItem: k => { delete stock[k]; } },
    setTimeout: () => 1, clearTimeout() {}, confirm: () => true,
    fetch: async (u, o) => { const b = JSON.parse(o.body); appels.push(b); return { ok: true, status: 200, json: async () => (b.op === 'load' ? serveur : { ok: true }) }; } };
  const f = vm.runInNewContext(`${script}; ({ listes, synchroniser, sauvegarder, afficherListes })`, ctx);
  const jeux = nom => [...f.listes.find(l => l.nom === nom).jeux];
  // sauvegarde du serveur identique ou plus ancienne : rien ne change
  serveur = { ok: true, data: { date: '2026-11-14T10:00:00.000Z', listes: [{ nom: 'À essayer', jeux: ['Ancien'] }] } };
  await f.synchroniser();
  assert.deepEqual(jeux('À essayer'), []);
  // plus récente (faite depuis le téléphone) : remplace les listes d'ici
  serveur = { ok: true, data: { date: '2026-11-14T18:00:00.000Z', listes: [{ nom: 'À tester sur BGA', jeux: ['Skyjo'] }] } };
  await f.synchroniser();
  assert.deepEqual(jeux('À tester sur BGA'), ['Skyjo']);
  assert.equal(stock['notesJeux.sync'], '2026-11-14T18:00:00.000Z');
  assert.ok(JSON.parse(stock['notesJeux.listes']).find(l => l.nom === 'À tester sur BGA').jeux.includes('Skyjo'));
  // l'écran Mes listes ouvert est réaffiché avec les nouvelles données
  f.afficherListes();
  serveur = { ok: true, data: { date: '2026-11-14T19:00:00.000Z', listes: [{ nom: 'À tester sur BGA', jeux: ['Skyjo', 'Azul'] }] } };
  await f.synchroniser();
  assert.ok(els['#out'].innerHTML.includes('data-q="Azul"'));
  // appareil non synchronisé : aucun appel réseau, aucune écrasement
  delete stock['notesJeux.sync'];
  appels.length = 0;
  await f.synchroniser();
  assert.equal(appels.length, 0);
  // sauvegarde alors qu'un autre appareil a sauvegardé entre-temps : fusion, rien n'est perdu
  stock['notesJeux.sync'] = '2026-11-14T19:00:00.000Z';
  serveur = { ok: true, data: { date: '2026-11-14T20:00:00.000Z', listes: [{ nom: 'À acheter', jeux: ['Wingspan'] }, { nom: 'Soirées', jeux: ['Dixit'] }] } };
  await f.sauvegarder();
  const sv = appels.filter(a => a.op === 'save').pop().data.listes;
  assert.deepEqual(sv.find(l => l.nom === 'À acheter').jeux, ['Wingspan']);
  assert.deepEqual(sv.find(l => l.nom === 'À tester sur BGA').jeux, ['Skyjo', 'Azul'], 'ses propres ajouts gardés');
  assert.deepEqual(sv.find(l => l.nom === 'Soirées').jeux, ['Dixit']);
});

test('encart « Pour toi » : mécaniques favorites, durée, poids, duel, verdict', () => {
  const f = vm.runInNewContext(`${script}; ({ pourToi })`, { document: { querySelector: el }, location: { search: '' }, history: {}, fetch: async () => { throw new Error('x'); }, URLSearchParams });
  const txt = bgg => f.pourToi({ query: 'x', bgg }).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const sk = txt({ mecaniques: [{ id: 1, nom: 'Gestion de main' }, { id: 2, nom: 'Plis' }], duree: '30', poids: 1.6, joueurs: '2–8' });
  assert.ok(sk.includes('Très ton style') && sk.includes('✓ plis') && sk.includes('✓ deck building') && !sk.includes('draft'), sk);
  const toy = txt({ mecaniques: [{ id: 1, nom: 'Majorité' }], duree: '15', poids: 1.5, joueurs: '2' });
  assert.ok(toy.includes('✓ contrôle de zones') && toy.includes('✓ duel') && toy.includes('Dans tes goûts'), toy);
  const si = txt({ mecaniques: [{ id: 1, nom: 'Coopératif' }, { id: 2, nom: 'Deck building' }], duree: '90–120', poids: 4.08, joueurs: '1–4' });
  assert.ok(si.includes('Plutôt loin') && si.includes('✗ coopératif') && si.includes('✗ long (120 min)') && si.includes('✗ lourd (4,08/5)'), si);
  const cn = txt({ mecaniques: [{ id: 1, nom: 'Déduction' }], duree: '15', poids: 1.3, joueurs: '2–8' });
  assert.ok(cn.includes('Aucune de tes mécaniques favorites'), cn);
  assert.equal(txt({ mecaniques: [{ id: 1, nom: 'Mémoire' }], duree: '50', poids: 2.8, joueurs: '3–5' }), '');
  assert.equal(f.pourToi({ query: 'x', bgg: null }), '');
});

test('Découvrir : onglets, Pour toi sans les jeux déjà possédés, voir plus, À essayer, retour depuis un jeu', async () => {
  const stock = {}, els = {}, appels = [];
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', handlers: {}, addEventListener(t, h) { this.handlers[t] = h; }, querySelectorAll: () => [], scrollIntoView() {}, focus() {} });
  const jeu = (id, titre, verdict, score) => ({ id, titre, verdict, score, oui: score ? ['combos et draft', 'partie courte'] : [], non: [], proche: id === 'a' ? { titre: 'Faraway' } : null,
    date: '20 nov 2026', futur: true, duree: '30', image: null, evolution: 2 });
  const jeux = [jeu('a', 'Ipso', 'Très ton style', 8), jeu('b', 'Flip 7', 'Très ton style', 8), ...Array.from({ length: 25 }, (_, i) => jeu('z' + i, 'Jeu ' + i, 'Peu de points communs', 0))];
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, scrollTo() {}, URLSearchParams,
    localStorage: { getItem: k => stock[k] ?? null, setItem: (k, v) => { stock[k] = v; } },
    fetch: async u => { appels.push(String(u));
      if (String(u).includes('op=decouvrir')) return { ok: true, json: async () => ({ op: 'decouvrir', onglet: 'tendances', jeux, pourToi: ['b', 'a'], maj: '2026-11-18T19:00:00Z' }) };
      if (String(u).includes('notes-jeux?q=')) return { ok: true, json: async () => ({ query: 'ipso', myludo: { titre: 'Ipso' }, liens: { bgg: '#' }, okkazeo: null }) };
      return { ok: false }; } };
  const f = vm.runInNewContext(`${script}; ({ afficherDecouvrir, listes })`, ctx);
  assert.ok(els['#vers'].innerHTML.includes('🔥 Découvrir'));
  els['#vers'].handlers.click({ target: { closest: s => (s === '#versDec' ? {} : null) } });
  const out = els['#out'];
  assert.ok(out.innerHTML.includes('data-dec="prochainement"') && out.innerHTML.includes('skel'), 'onglets + chargement');
  await new Promise(r => setTimeout(r, 10));
  const h = out.innerHTML;
  const toi = h.slice(h.indexOf('ml toi'), h.indexOf('class="aut"'));
  assert.ok(toi.includes('Ipso') && toi.includes('proche de Faraway') && toi.includes('✓ combos et draft'), 'Pour toi');
  assert.ok(!toi.includes('Flip 7'), 'Flip 7 est dans la ludothèque : retiré du Pour toi');
  assert.ok(h.includes('sort le 20 nov 2026') && h.includes('▲ 2') && h.includes('Voir plus (9)'), h.slice(0, 200));
  const clic = cible => out.handlers.click({ target: { closest: s => cible(s) } });
  clic(s => (s === '[data-decplus]' ? {} : null));
  await new Promise(r => setTimeout(r, 10));
  assert.ok(!out.innerHTML.includes('Voir plus') && out.innerHTML.includes('Jeu 24'));
  assert.equal(appels.filter(u => u.includes('op=decouvrir')).length, 1, 'réponse gardée le temps de la page');
  const bouton = { dataset: { essai: 'Ipso' }, classList: { toggle() {} }, textContent: '' };
  clic(s => (s === '[data-essai]' ? bouton : null));
  assert.ok(f.listes.find(l => l.nom === 'À essayer').jeux.includes('Ipso') && bouton.textContent === '✓ À essayer');
  clic(s => (s === '[data-q]' ? { dataset: { q: 'Ipso' } } : null));
  await new Promise(r => setTimeout(r, 10));
  assert.ok(out.innerHTML.includes('Retour à Découvrir'), 'retour vers Découvrir depuis le jeu');
  clic(s => (s === '.back' ? {} : null));
  await new Promise(r => setTimeout(r, 10));
  assert.ok(out.innerHTML.includes('🔥 Découvrir') && out.innerHTML.includes('Pour toi'));
  // « ＋ » : ouvre en onglet sans quitter Découvrir ; dès 2 jeux, bouton matchmaking
  assert.ok(out.innerHTML.includes('data-ouvrir="Jeu 3"'));
  const plusJeu = q => { const b = { dataset: { ouvrir: q }, classList: { add() {} }, textContent: '' }; clic(s => (s === '[data-ouvrir]' ? b : null)); return b; };
  assert.equal(plusJeu('Jeu 3').textContent, '✓ ouvert');
  plusJeu('Jeu 4');
  plusJeu('jeu 4'); // doublon ignoré
  assert.ok(out.innerHTML.includes('🔥 Découvrir'), 'on reste dans Découvrir');
  await new Promise(r => setTimeout(r, 10));
  const nav = els['#decOnglets'].innerHTML;
  // Ipso (ouvert plus haut) + Jeu 3 + Jeu 4
  assert.ok(nav.includes('data-i="2"') && !nav.includes('data-i="3"'), nav);
  assert.ok(els['#vers'].innerHTML.includes('🛒 3 jeux → matchmaking'));
  // clic sur un onglet : le jeu s'affiche, retour à Découvrir possible, même après être passé à l'autre onglet
  clic(s => (s === '.onglet' ? { dataset: { i: '1' } } : null));
  await new Promise(r => setTimeout(r, 10));
  assert.ok(out.innerHTML.includes('Retour à Découvrir'));
  clic(s => (s === '.onglet' ? { dataset: { i: '0' } } : null));
  await new Promise(r => setTimeout(r, 10));
  assert.ok(out.innerHTML.includes('Retour à Découvrir'), 'gardé en changeant d’onglet');
  clic(s => (s === '.back' ? {} : null));
  await new Promise(r => setTimeout(r, 10));
  // ✕ depuis Découvrir : on y reste, l'onglet disparaît
  clic(s => (s === '[data-x]' ? { dataset: { x: '0' } } : null));
  await new Promise(r => setTimeout(r, 10));
  assert.ok(out.innerHTML.includes('🔥 Découvrir') && out.innerHTML.includes('data-ouvrir="Jeu 3"'));
  assert.ok(els['#vers'].innerHTML.includes('🛒 2 jeux → matchmaking'), 'un onglet de moins');
});

test('homonymes : ligne « Plusieurs jeux nommés Loop », clic → recherche relancée avec ml et an, année affichée en gras', async () => {
  const els = {}, urls = [];
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', handlers: {}, addEventListener(t, h) { this.handlers[t] = h; }, querySelectorAll: () => [], scrollIntoView() {}, focus() {} });
  const homs = [{ id: '2', annee: 2025 }, { id: '1', annee: 2023 }];
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, scrollTo() {}, URLSearchParams,
    fetch: async u => { urls.push(String(u)); if (!String(u).includes('notes-jeux?q=')) return { ok: false };
      const m = /[?&]ml=([0-9]+)/.exec(String(u)); const id = m ? m[1] : "1";
      return { ok: true, json: async () => ({ query: 'Loop', myludo: { id, titre: 'Loop', annee: id === '2' ? 2025 : 2023, homonymes: homs }, liens: { bgg: '#' }, okkazeo: null }) }; } };
  const f = vm.runInNewContext(`${script}; ({ lancer })`, ctx);
  f.lancer('Loop');
  await new Promise(r => setTimeout(r, 10));
  const out = els['#out'];
  assert.ok(out.innerHTML.includes('Plusieurs jeux nommés « Loop »') && out.innerHTML.includes('<b>2023</b>') && out.innerHTML.includes('data-hom="2" data-an="2025"'));
  assert.ok(!out.innerHTML.includes('data-hom="1"'), 'le jeu affiché n’est pas cliquable');
  assert.ok(!urls[0].includes('&ml='), 'première recherche : choix automatique');
  out.handlers.click({ target: { closest: s => (s === '[data-hom]' ? { dataset: { hom: '2', an: '2025' } } : null) } });
  await new Promise(r => setTimeout(r, 10));
  const recherches = urls.filter(u => u.includes('notes-jeux?q='));
  assert.ok(recherches[recherches.length - 1].includes('q=Loop&ml=2&an=2025'), recherches.join(' | '));
  assert.ok(out.innerHTML.includes('<b>2025</b>') && out.innerHTML.includes('data-hom="1" data-an="2023"'));
  f.lancer('Loop'); // le choix est gardé pour cette recherche
  await new Promise(r => setTimeout(r, 10));
  assert.ok(out.innerHTML.includes('<b>2025</b>'), 'choix conservé quand on relance la même recherche');
});

test('liste collée (un jeu par ligne, puces, numéros, tableur) → titres séparés par des virgules, espaces gardés', () => {
  const f = vm.runInNewContext(`${script}; ({ listeCollee })`, { document: { querySelector: el }, location: { search: '' }, history: {}, fetch: async () => { throw new Error('x'); }, URLSearchParams });
  assert.equal(f.listeCollee('7 Wonders Duel\r\n- Abyss\n\n2. Skull King\tAzul\n'), '7 Wonders Duel, Abyss, Skull King, Azul');
});
test('jusqu’à 20 jeux dans la barre, tous chargés', async () => {
  const appels = [];
  const els = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', addEventListener() {} });
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, URLSearchParams,
    fetch: async u => { const m = String(u).match(/notes-jeux\?q=(.*)$/); if (!m) return { ok: false }; appels.push(m[1]); return { ok: true, json: async () => ({ query: m[1], myludo: null, liens: { bgg: '#' }, okkazeo: null }) }; } };
  const f = vm.runInNewContext(`${script}; ({ lancer, onglets: () => onglets })`, ctx);
  f.lancer(Array.from({ length: 25 }, (_, i) => 'jeu' + i).join(', '));
  await new Promise(r => setTimeout(r, 30));
  assert.equal(f.onglets().length, 20);
  assert.equal(appels.length, 20);
});
test('liste de jeux : 3 recherches à la fois, une toutes les 1,2 s au plus (BGG sature sinon)', async () => {
  const appels = [], attentes = [];
  const elx = (() => { const els = {}; return sel => (els[sel] = els[sel] || { innerHTML: '', value: '', addEventListener() {} }); })();
  const ctx = { window: {}, document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, URLSearchParams,
    setTimeout: (fn, ms) => { attentes.push(ms); return 1; },
    fetch: async u => { const m = String(u).match(/notes-jeux\?q=(.*)$/); if (!m) return { ok: false }; appels.push(m[1]); return { ok: true, json: async () => ({ query: m[1], liens: { bgg: '#' } }) }; } };
  const f = vm.runInNewContext(`${script}; ({ lancer })`, ctx);
  f.lancer('a, b, c, d, e');
  await new Promise(r => setTimeout(r, 20));
  assert.equal(appels.length, 1); // les autres attendent leur créneau
  const espaces = attentes.filter(ms => ms > 1000);
  assert.equal(espaces.length, 3, String(attentes)); // départs différés à ≈ 1,2 s, 2,4 s, 3,6 s
  assert.ok(espaces[0] >= 1150 && espaces[1] - espaces[0] >= 1150 && espaces[2] - espaces[1] >= 1150, String(espaces));
});
test('BGG saturé : résultat non gardé en mémoire, redemandé 20 s plus tard', async () => {
  let n = 0; const timers = [];
  const elx = (() => { const els = {}; return sel => (els[sel] = els[sel] || { innerHTML: '', value: '', addEventListener() {} }); })();
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, URLSearchParams,
    setTimeout: (fn, ms) => { timers.push([fn, ms]); return 1; },
    fetch: async u => { if (!/notes-jeux\?q=/.test(String(u))) return { ok: false }; n++; return { ok: true, json: async () => ({ query: 'stew', bgg: null, bggSature: n === 1, liens: { bgg: '#' } }) }; } };
  const f = vm.runInNewContext(`${script}; ({ charger, enCache })`, ctx);
  const d = await f.charger('stew');
  assert.equal(d.bggSature, true);
  assert.equal(f.enCache('stew'), null);
  assert.ok(timers.some(([, ms]) => ms === 20000));
  await f.charger('stew');
  assert.equal(n, 2);
  assert.ok(f.enCache('stew'));
});
test('pastille Duo : « Duo ! » si intégrable, « Duo » sinon, clic = page du duo dans l’appli ; rien sans duo', () => {
  const f = vm.runInNewContext(`${script}; ({ duoBadge })`, { document: { querySelector: el }, location: { search: '' }, history: {}, fetch: async () => { throw new Error('x'); }, URLSearchParams });
  const h = f.duoBadge({ duo: { titre: 'Res Arcana Duo', url: 'u', integrable: true } });
  assert.ok(h.includes('class="bga duo"') && h.includes('data-q="Res Arcana Duo"') && h.includes('>Duo !<'), h);
  assert.ok(f.duoBadge({ duo: { titre: 'X', url: 'u', integrable: false } }).includes('>Duo<'));
  assert.equal(f.duoBadge({ duo: null }), '');
});
test('jumeaux préchargés à l’affichage du jeu (sans attendre le clic)', async () => {
  const urls = [];
  const els = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', addEventListener() {} });
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, URLSearchParams,
    fetch: async u => { urls.push(String(u)); return String(u).includes('notes-jeux?q=') ? { ok: true, json: async () => ({ query: 'abyss', myludo: null, bgg: { id: '155987', note: 7.3 }, liens: { bgg: '#' }, okkazeo: null }) } : { ok: false }; } };
  const f = vm.runInNewContext(`${script}; ({ lancer })`, ctx);
  f.lancer('abyss');
  await new Promise(r => setTimeout(r, 10));
  assert.ok(urls.some(u => u.includes('notes-jeux-outils?op=jumeaux&id=155987')), urls.join('\n'));
});
test('vidéos des règles : cherchées à l’affichage (titre MyLudo puis BGG), encart sous Okkazeo ; rien sans vidéo', async () => {
  const urls = [];
  const els = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', addEventListener() {} });
  const vid = { id: 'np11lHh2nak', titre: 'LudoChrono - Res Arcana', duree: '5:16', url: 'https://www.youtube.com/watch?v=np11lHh2nak', image: 'https://i.ytimg.com/vi/np11lHh2nak/mqdefault.jpg' };
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, URLSearchParams,
    fetch: async u => { urls.push(String(u)); if (String(u).includes('op=videos')) return { ok: true, json: async () => ({ op: 'videos', ludochrono: vid, chalet: null }) };
      return String(u).includes('notes-jeux?q=') ? { ok: true, json: async () => ({ query: 'res arcana', myludo: { titre: 'Res Arcana' }, bgg: { id: '262712', titre: 'Res Arcana' }, liens: { bgg: '#' }, okkazeo: null }) } : { ok: false }; } };
  const f = vm.runInNewContext(`${script}; ({ lancer, videosHtml })`, ctx);
  f.lancer('res arcana');
  await new Promise(r => setTimeout(r, 20));
  assert.ok(urls.some(u => u.includes('op=videos&q=Res%20Arcana&q2=Res%20Arcana')), urls.join('\n'));
  assert.ok(els['#out'].innerHTML.indexOf('id="videos"') > els['#out'].innerHTML.indexOf('class="okk"'));
  assert.ok(els['#videos'].innerHTML.includes('▶ Vidéos des règles') && els['#videos'].innerHTML.includes('LudoChrono - Res Arcana') && els['#videos'].innerHTML.includes('5:16'));
  assert.ok(els['#videos'].innerHTML.includes('target="_blank" rel="noopener"')); // vidéo = nouvel onglet
  assert.equal(f.videosHtml({ ludochrono: null, chalet: null }), '');
});
test('lien Leboncoin : catégorie jeux, liste dans le hash, 300 jeux au plus ; favori et bouton présents', () => {
  const u = front.lbcUrl(['Azul', 'Clank']);
  assert.ok(u.startsWith('https://www.leboncoin.fr/recherche?category=41') && u.endsWith('#nj=Azul%7CClank'), u);
  assert.equal(decodeURIComponent(front.lbcUrl(Array.from({ length: 301 }, (_, i) => 'j' + i)).split('#nj=')[1]).split('|').length, 300);
  assert.ok(/href="javascript:[^"]*link9768\.github\.io\/notes-jeux\/lbc\.js/.test(html));
  assert.ok(html.includes('id="plbc"'));
});

test('favori Okkazeo : lien avec liste et jeux à sécuriser dans le hash, 300 au plus ; bouton, conseil et favori présents', () => {
  assert.equal(front.okkUrl(['Azul', 'Clank']), 'https://www.okkazeo.com/#nj=Azul%7CClank');
  assert.ok(front.okkUrl(['Azul', 'Clank'], ['Azul']).endsWith('&ns=Azul'));
  assert.equal(decodeURIComponent(front.okkUrl(Array.from({ length: 301 }, (_, i) => 'j' + i)).split('#nj=')[1]).split('|').length, 300);
  assert.ok(/href="javascript:[^"]*link9768\.github\.io\/notes-jeux\/okk\.js/.test(html));
  assert.ok(html.includes('id="pokk"') && html.includes('id="pconseil"'));
});
test('plan du matchmaking : paquets de 50 jusqu\'à 64 jeux, mode lent par paquets de 15 au-delà ; conseil du favori', () => {
  assert.deepEqual({ ...front.planPanier(10) }, { lent: false, paquet: 50, paliers: 1, estime: 5 });
  assert.deepEqual([64, 65].map(n => front.planPanier(n)).map(p => [p.lent, p.paquet, p.paliers]), [[false, 50, 2], [true, 15, 5]]);
  assert.deepEqual([front.planPanier(300).paliers, front.planPanier(300).estime], [20, 900]);
  assert.equal(front.conseilPanier(64), '');
  assert.ok(front.conseilPanier(65).includes('favori Okkazeo') && front.conseilPanier(65).includes('mode lent'));
});
test('matchmaking : Okkazeo bloque le serveur → message et favori ; jeu non vérifié ≠ introuvable', () => {
  const h = front.panierHtml({ bloque: true, jeux: [{ demande: 'zzz', titre: null, url: null, annonces: 0, nonVerifie: true }], vendeurs: [], erreurs: [] });
  assert.ok(h.includes('Okkazeo bloque le serveur') && h.includes('favori Okkazeo'));
  assert.ok(h.includes('zzz : non vérifié') && !h.includes('introuvable'));
});
test('matchmaking : 100 jeux → appels cumulés de 15, total=100, arrêt au 1er appel qui répond « bloque »', async () => {
  const els = {}, urls = [];
  const get = k => els[k] || (els[k] = { addEventListener(t, fn) { (this.h = this.h || {})[t] = fn; }, value: '', innerHTML: '' });
  const ctx = { document: { querySelector: get }, location: { search: '' }, history: {}, URLSearchParams, setInterval: () => 0, clearInterval() {},
    fetch: async u => { if (!String(u).includes('notes-jeux-panier')) return { ok: false }; urls.push(String(u)); return { ok: true, json: async () => (urls.length >= 2 ? { bloque: true, jeux: [{ demande: 'j1', titre: null, url: null, annonces: 0, nonVerifie: true }], vendeurs: [], erreurs: [] } : { jeux: [], vendeurs: [], erreurs: [] }) }; } };
  vm.runInNewContext(script, ctx);
  get('#pj').value = Array.from({ length: 100 }, (_, i) => 'j' + i).join('\n');
  await get('#pf').h.submit({ preventDefault() {} });
  assert.equal(urls.length, 2);
  const noms = u => decodeURIComponent(/jeux=([^&]*)/.exec(u)[1]).split('|').length;
  assert.deepEqual([noms(urls[0]), noms(urls[1])], [15, 30]);
  assert.ok(urls.every(u => u.includes('&total=100')));
  assert.ok(get('#pr').innerHTML.includes('Okkazeo bloque le serveur'));
});
test('rejouabilité dans l\'encart BGG : niveau, parties par propriétaire, cas escape game et jeu ancien', () => {
  const el = () => ({ innerHTML: '', value: '', addEventListener() {} });
  const f = vm.runInNewContext(`${script}; ({ rejouHtml })`, { document: { querySelector: el }, location: { search: '' }, history: {}, fetch: async () => { throw new Error('x'); }, URLSearchParams });
  assert.ok(f.rejouHtml({ niveau: 'forte', parties: 4.9, type: null, proprietaires: 191106, ancien: false }).includes('🔁 Rejouabilité forte · 4,9 parties/propriétaire'));
  assert.ok(f.rejouHtml({ niveau: 'unique', parties: 0.6, type: 'escape', proprietaires: 12888 }).includes('Usage unique (escape game)'));
  assert.ok(f.rejouHtml({ niveau: 'faible', parties: 1.8, type: null, proprietaires: 246777, ancien: true }).includes('jeu ancien'));
  assert.ok(f.rejouHtml({ niveau: 'moyenne', parties: 2.8, type: null, proprietaires: 504 }).includes('peu de données'));
  assert.equal(f.rejouHtml(null), '');
});

test('ma ludothèque : 38 jeux préremplis, bouton à côté de Mes listes, hors du compteur et de l\'écran Mes listes, ajout et retrait', async () => {
  const stock = {};
  const els = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', handlers: {}, addEventListener(t, h) { this.handlers[t] = h; }, querySelectorAll: () => [], scrollIntoView() {}, focus() {} });
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, scrollTo() {}, URLSearchParams,
    localStorage: { getItem: k => stock[k] ?? null, setItem: (k, v) => { stock[k] = v; } }, fetch: async () => ({ ok: false }) };
  const f = vm.runInNewContext(`${script}; ({ listes, afficherListes, majVers })`, ctx);
  const ludo = f.listes.find(l => l.nom === 'Ma ludothèque');
  assert.equal(ludo.jeux.length, 38);
  for (const j of ['Celestia', 'Skull King', '7 Wonders Duel', 'Schotten Totten', 'Service Compris']) assert.ok(ludo.jeux.includes(j), j);
  f.majVers();
  assert.ok(els['#vers'].innerHTML.includes('📚 Ma ludothèque (38)') && els['#vers'].innerHTML.includes('📋 Mes listes'));
  assert.ok(!els['#vers'].innerHTML.includes('Mes listes ('), 'la ludothèque ne compte pas dans Mes listes');
  f.afficherListes();
  assert.ok(!els['#out'].innerHTML.includes('Ma ludothèque'));
  f.afficherListes('ludo');
  const out = els['#out'];
  assert.ok(out.innerHTML.includes('Ma ludothèque · 38 jeux') && out.innerHTML.includes('data-q="Faraway"') && out.innerHTML.indexOf('Carcassonne') < out.innerHTML.indexOf('Zenith'), 'triée');
  const clic = cible => out.handlers.click({ target: { closest: s => cible(s) } });
  clic(s => (s === '[data-ajout]' ? { dataset: { ajout: 'Ma ludothèque' }, closest: () => ({ querySelector: () => ({ value: ' Azul ' }) }) } : null));
  assert.ok(out.innerHTML.includes('39 jeux') && out.innerHTML.includes('data-q="Azul"'));
  clic(s => (s === '[data-ajout]' ? { dataset: { ajout: 'Ma ludothèque' }, closest: () => ({ querySelector: () => ({ value: 'azul' }) }) } : null));
  assert.ok(out.innerHTML.includes('39 jeux'), 'doublon refusé');
  // Mes listes : chaque liste (même vide) a son champ « Ajouter un jeu »
  f.afficherListes();
  assert.ok(out.innerHTML.includes('data-ajout="À tester sur BGA"') && out.innerHTML.includes('data-ajout="À essayer"'));
  clic(s => (s === '[data-ajout]' ? { dataset: { ajout: 'À tester sur BGA' }, closest: () => ({ querySelector: () => ({ value: 'Wingspan' }) }) } : null));
  assert.ok(out.innerHTML.includes('À tester sur BGA · 1') && out.innerHTML.includes('data-q="Wingspan"') && out.innerHTML.includes('Mes listes'));
  f.afficherListes('ludo');
  clic(s => (s === '[data-retire]' ? { dataset: { retire: 'Ma ludothèque', titre: 'Azul' } } : null));
  assert.ok(out.innerHTML.includes('38 jeux') && out.innerHTML.includes('Ma ludothèque'), 'le retrait réaffiche la ludothèque');
  assert.equal(JSON.parse(stock['notesJeux.listes']).find(l => l.nom === 'Ma ludothèque').jeux.length, 38);
});

test('Mes listes : chaque liste est repliée en une barre, et reste ouverte après un ajout', () => {
  const els = {}, stock = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', handlers: {}, addEventListener(t, h) { this.handlers[t] = h; }, querySelectorAll: () => [], scrollIntoView() {}, focus() {} });
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, scrollTo() {}, URLSearchParams, localStorage: { getItem: k => stock[k] ?? null, setItem: (k, v) => { stock[k] = v; } }, fetch: async () => ({ ok: false }) };
  const f = vm.runInNewContext(`${script}; ({ afficherListes })`, ctx);
  f.afficherListes();
  const out = els['#out'];
  assert.equal(out.innerHTML.match(/<details class="aut pli">/g).length, 3, 'les 3 listes repliées');
  assert.ok(out.innerHTML.includes('<summary data-pli="À essayer"><h3>À essayer · 0</h3></summary>'));
  const clic = cible => out.handlers.click({ target: { closest: s => cible(s) } });
  clic(s => (s === '[data-pli]' ? { dataset: { pli: 'À essayer' } } : null));
  clic(s => (s === '[data-ajout]' ? { dataset: { ajout: 'À essayer' }, closest: () => ({ querySelector: () => ({ value: 'Azul' }) }) } : null));
  assert.ok(out.innerHTML.includes('<details class="aut pli" open><summary data-pli="À essayer">'), 'reste ouverte');
  assert.equal(out.innerHTML.match(/<details class="aut pli">/g).length, 2);
});

test('éditeur : affiché dans la ligne, transmis au clic (ed),et « Loop Yellow » → recherche Loop + éditeur Yellow', async () => {
  const els = {}, urls = [];
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', handlers: {}, addEventListener(t, h) { this.handlers[t] = h; }, querySelectorAll: () => [], scrollIntoView() {}, focus() {} });
  const homs = [{ id: '22', annee: 2026, editeurs: ['Yellow Mountain Editions'] }, { id: '11', annee: 2023, editeurs: ['Iello', 'Autre'] }];
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, scrollTo() {}, URLSearchParams,
    fetch: async u => { u = String(u); urls.push(u); if (!u.includes('notes-jeux?q=')) return { ok: false };
      const q = decodeURIComponent(/[?&]q=([^&]*)/.exec(u)[1]), ed = /[?&]ed=([^&]*)/.exec(u), ml = /[?&]ml=([0-9]+)/.exec(u);
      if (/^Loop [A-Za-z]+$/.test(q)) return { ok: true, json: async () => ({ query: q, myludo: null, bgg: null, philibert: null, espritjeu: null, liens: {} }) };
      const id = ml ? ml[1] : ed && /yellow/i.test(decodeURIComponent(ed[1])) ? '22' : '11';
      return { ok: true, json: async () => ({ query: q, ...(ed && /yellow/i.test(decodeURIComponent(ed[1])) ? { editeurOk: true } : {}), myludo: { id, titre: 'Loop', annee: id === '22' ? 2026 : 2023, homonymes: homs }, liens: { bgg: '#' }, okkazeo: null }) }; } };
  const f = vm.runInNewContext(`${script}; ({ lancer })`, ctx);
  f.lancer('Loop');
  await new Promise(r => setTimeout(r, 10));
  const out = els['#out'];
  assert.ok(out.innerHTML.includes('2026 (Yellow Mountain Editions)') && out.innerHTML.includes('<b>2023 (Iello)</b>'), 'éditeurs dans la ligne');
  assert.ok(out.innerHTML.includes('data-ed="Yellow Mountain Editions"') && out.innerHTML.includes('Astuce : tape le nom puis l\'éditeur'), 'astuce');
  out.handlers.click({ target: { closest: s => (s === '[data-hom]' ? { dataset: { hom: '22', an: '2026', ed: 'Yellow Mountain Editions' } } : null) } });
  await new Promise(r => setTimeout(r, 10));
  const rech = urls.filter(u => u.includes('notes-jeux?q='));
  assert.ok(rech[rech.length - 1].includes('q=Loop&ml=22&an=2026&ed=Yellow%20Mountain%20Editions'), rech[rech.length - 1]);
  // « Loop Yellow » : la 1re recherche ne trouve rien → découpée en nom + éditeur
  urls.length = 0;
  f.lancer('Loop Yellow');
  await new Promise(r => setTimeout(r, 20));
  const r2 = urls.filter(u => u.includes('notes-jeux?q='));
  assert.ok(r2[0].includes('q=Loop%20Yellow') && r2[1].includes('q=Loop&ed=Yellow'), r2.join(' | '));
  assert.ok(out.innerHTML.includes('<b>2026 (Yellow Mountain Editions)</b>'), 'le jeu de l\u2019éditeur tapé est affiché');
  // éditeur qui ne correspond à rien : on garde « rien trouvé » plutôt qu\u2019un jeu au hasard
  urls.length = 0;
  const f2 = vm.runInNewContext(`${script}; ({ lancer })`, { ...ctx, document: { querySelector: elx } });
  f2.lancer('Loop Zzz');
  await new Promise(r => setTimeout(r, 20));
  assert.ok(!els['#out'].innerHTML.includes('Plusieurs jeux nommés'), 'pas de jeu au hasard');
});

test('icône 🛒 à côté de Mes listes : tous les jeux de toutes les listes (ludothèque comprise), sans doublon', () => {
  const els = {}, stock = {};
  const elx = sel => (els[sel] = els[sel] || { innerHTML: '', value: '', handlers: {}, addEventListener(t, h) { this.handlers[t] = h; }, querySelectorAll: () => [], scrollIntoView() {}, focus() {} });
  stock['notesJeux.listes'] = JSON.stringify([{ nom: 'À essayer', jeux: ['Azul', 'Clank'] }, { nom: 'À acheter', jeux: ['azul ', 'Wingspan'] }, { nom: 'Soirées', jeux: ['Dixit'] }, { nom: 'Ma ludothèque', jeux: ['Faraway'] }]);
  const ctx = { document: { querySelector: elx }, location: { search: '' }, history: { replaceState() {} }, scrollTo() {}, URLSearchParams, localStorage: { getItem: k => stock[k] ?? null, setItem: (k, v) => { stock[k] = v; } }, fetch: async () => ({ ok: false }) };
  const f = vm.runInNewContext(`${script}; ({ majVers })`, ctx);
  f.majVers();
  assert.ok(els['#vers'].innerHTML.includes('id="versToutes"') && els['#vers'].innerHTML.includes('Envoyer les 5 jeux de toutes mes listes au matchmaking') && els['#vers'].innerHTML.includes('>🛒</button>'), els['#vers'].innerHTML);
  assert.ok(els['#vers'].innerHTML.indexOf('id="versListes"') < els['#vers'].innerHTML.indexOf('id="versToutes"'), 'juste à côté de Mes listes');
  els['#vers'].handlers.click({ target: { closest: s => (s === '#versToutes' ? {} : null) } });
  assert.equal(els['#pj'].value, ['Azul', 'Clank', 'Wingspan', 'Dixit', 'Faraway'].join(String.fromCharCode(10)), 'sans doublon (Azul), ludothèque comprise (Faraway)');
  // une seule liste remplie : la ludothèque (38 jeux de départ) compte aussi, l'icône reste là
  stock['notesJeux.listes'] = JSON.stringify([{ nom: 'À essayer', jeux: ['Azul'] }]);
  const f2 = vm.runInNewContext(`${script}; ({ majVers })`, { ...ctx, document: { querySelector: elx } });
  f2.majVers();
  assert.ok(els['#vers'].innerHTML.includes('Envoyer les 39 jeux de toutes mes listes'), els['#vers'].innerHTML.slice(0, 300));
});

test('matchmaking : jeux classés du plus d’annonces au moins, introuvables en dernier ; liens Okkazeo en fenêtre indépendante', () => {
  const j = (titre, annonces) => ({ demande: titre || 'inconnu', titre, url: titre ? 'https://www.okkazeo.com/jeux/' + annonces + '/x' : null, annonces });
  const h = front.panierHtml({ jeux: [j('Azul', 3), j(null, 0), j('Clank', 14), j('Dixit', 3), j('Catan', 22)], vendeurs: [{ vendeur: 'a', nbJeux: 2, total: 10, annonces: [{ jeu: 'Azul', prix: 5, etat: 'bon', url: 'https://www.okkazeo.com/annonces/1/a' }] }], erreurs: [] });
  const ordre = ['Catan', 'Clank', 'Azul', 'Dixit', 'inconnu'].map(x => h.indexOf(x));
  assert.deepEqual([...ordre].sort((a, b) => a - b), ordre, 'ordre : 22, 14, 3 (Azul avant Dixit, ordre de la liste), introuvable');
  assert.ok(h.includes('<a href="https://www.okkazeo.com/jeux/22/x" target="_blank" rel="noopener">Catan</a> · 22 annonces'));
  assert.ok(h.includes('<a href="https://www.okkazeo.com/annonces/1/a" target="_blank" rel="noopener">annonce ↗</a>'));
  const o = front.okk({ total: 5, min: 10, max: 30, url: 'https://www.okkazeo.com/jeux/9/clank', annonces: [] }, '#');
  assert.ok(o.includes('<a href="https://www.okkazeo.com/jeux/9/clank" target="_blank" rel="noopener">'), 'encart Okkazeo');
  assert.ok(front.okk(null, 'https://www.okkazeo.com/jeux/resultats?rech_nom=x').includes('target="_blank"'));
});

// Veille : médiane Okkazeo, jeux suivis, sauvegarde, historique des prix.
test('okk : médiane affichée, « bonne affaire » seulement à 75 % de la médiane ou moins ; sans médiane (moins de 3 annonces) rien', () => {
  const avec = (prix, mediane) => front.okk({ ...okkazeo([annonce(`${year}-10-10`, { prix })]), mediane }, '#');
  const bas = avec(18, 26);
  assert.ok(bas.includes('médiane 26 €') && bas.includes('bonne affaire'));
  const haut = avec(25, 26);
  assert.ok(haut.includes('médiane 26 €') && !haut.includes('bonne affaire'));
  const aucune = avec(18, null);
  assert.ok(!aucune.includes('médiane') && !aucune.includes('bonne affaire'));
  assert.ok(!front.okk(okkazeo([annonce(`${year}-10-10`)]), '#').includes('médiane')); // champ absent (ancienne réponse)
  assert.equal(front.okk({ ...okkazeo([annonce(`${year}-10-10`, { prix: 18, bonneAffaire: true })]), mediane: 26 }, '#').split('bonne affaire').length, 2); // une seule pastille
});
test('suivis : basculer ajoute puis retire ; prix max entier > 0 sinon null', () => {
  front.suivis.length = 0;
  assert.equal(front.basculerSuivi('Clank!'), true);
  assert.deepEqual(JSON.parse(JSON.stringify(front.suivis)), [{ titre: 'Clank!', max: null }]);
  front.majMax('clank!', '25');
  assert.equal(front.suivis[0].max, 25);
  front.majMax('Clank!', '');
  assert.equal(front.suivis[0].max, null);
  front.majMax('Clank!', '-3');
  assert.equal(front.suivis[0].max, null);
  front.basculerSuivi(' CLANK! ');
  assert.equal(front.suivis.length, 0);
  const h = front.suiviHtml({ query: 'abyss', myludo: { titre: 'Abyss' } });
  assert.ok(h.includes('suivi-w') && h.includes('🔔 Suivre') && h.includes('connecte ☁ Sauvegarde'));
  front.basculerSuivi('Abyss');
  front.majMax('Abyss', '20');
  assert.ok(front.suiviHtml({ query: 'abyss', myludo: { titre: 'Abyss' } }).includes('🔔 Suivi</button><input class="pmax"') );
  assert.ok(front.suiviHtml({ query: 'abyss', myludo: { titre: 'Abyss' } }).includes('value="20"'));
  front.suivis.length = 0;
  for (let i = 0; i < 55; i++) front.basculerSuivi('Jeu ' + i);
  assert.equal(front.suivis.length, 50);
  front.suivis.length = 0;
});
test('sauvegarde : les suivis partent avec les listes, se fusionnent, et une sauvegarde ancienne ne les efface pas', () => {
  front.suivis.length = 0;
  front.basculerSuivi('Clank!');
  const d = front.donneesSauvegarde('2026-11-28T07:00:00Z');
  assert.deepEqual(JSON.parse(JSON.stringify(d.suivis)), [{ titre: 'Clank!', max: null }]);
  assert.ok(Array.isArray(d.listes) && d.date === '2026-11-28T07:00:00Z');
  front.fusionner({ listes: [], suivis: [{ titre: 'Abyss', max: 30 }, { titre: 'clank!', max: 5 }] });
  assert.deepEqual(JSON.parse(JSON.stringify(front.suivis)), [{ titre: 'Clank!', max: null }, { titre: 'Abyss', max: 30 }]);
  front.restaurer({ listes: [], date: '2026-11-28T07:00:00Z' }); // sauvegarde sans suivis : on garde les locaux
  assert.equal(front.suivis.length, 2);
  front.restaurer({ listes: [], suivis: [{ titre: 'Azul', max: 12 }], date: '2026-11-28T07:00:00Z' });
  assert.deepEqual(JSON.parse(JSON.stringify(front.suivis)), [{ titre: 'Azul', max: 12 }]);
  front.suivis.length = 0;
});
test('histoHtml : médiane du jour, repère à 30 jours ou plus, premier relevé, introuvable', () => {
  const iso = n => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const ddmm = n => iso(n).slice(8, 10) + '/' + iso(n).slice(5, 7);
  const h = front.histoHtml({ okk: 'Clank!', pts: [[iso(35), 30, 20, 9], [iso(1), 28, 18, 11], [iso(0), 26, 15, 12]] });
  assert.ok(h.includes(`médiane 26 € le ${ddmm(0)}`) && h.includes('30 € il y a 35 j') && h.includes('min 15 €') && h.includes('12 annonces'), h);
  const un = front.histoHtml({ okk: 'Clank!', pts: [[iso(0), 26, 15, 12]] });
  assert.ok(un.includes('médiane 26 €') && !un.includes('il y a'), un);
  assert.ok(front.histoHtml({ okk: 'Clank!', pts: [] }).includes('premier relevé'));
  assert.ok(front.histoHtml({ pts: [] }).includes('premier relevé')); // jeu inconnu du serveur
  assert.ok(front.histoHtml({ okk: null, pts: [] }).includes('introuvable sur Okkazeo'));
  const deux = front.histoHtml({ okk: 'Clank!', pts: [[iso(10), 30, 20, 9], [iso(0), 26, 15, 12]] }); // moins de 30 j : le plus ancien
  assert.ok(deux.includes('30 € il y a 10 j'), deux);
});
