/* Tableaux de bord des Hôtes, Agents, Bénéficiaires et Partenaires : cartes compactes et cliquables.
   Données simulées (jeu d'essai de tests/smoke.js, aucun appel réel à Supabase). Vérifie, du petit téléphone à l'ordinateur :
   les chiffres affichés, les cartes-liens, la mise en avant des éléments à traiter, l'absence de défilement horizontal,
   des cartes peu hautes et l'absence d'erreur JavaScript.
   Usage : python3 -m http.server 8765 (depuis le dossier DarajaPlus), puis  node tests/tableaux_roles.js
   Variables facultatives : BASE, OUT (dossier des captures). Prérequis : Playwright avec Chromium. */

const { chromium } = require('playwright');
const M = require('./smoke.js');

const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const OUT = process.env.OUT || '';
const TAILLES = [['petit téléphone', 320, 700], ['téléphone', 390, 844], ['tablette', 768, 1024], ['ordinateur', 1366, 800]];

/* Valeurs attendues avec le jeu d'essai (libellé de la carte -> chiffre affiché), et cartes à traiter (jaunes). */
const ESPACES = [
  { role: 'host', nom: 'Hôte', hash: '#/hote', kpis: 10, titres: ['À suivre', 'Ma zone', 'Accès rapides'],
    valeurs: { 'À vérifier': '1', 'Dossiers prêts': '1', 'Ponts en cours': '1', 'Agents': '1', 'Bénéficiaires': '3', 'Actifs': '1', 'Carrefours': '1' },
    jaunes: ['À vérifier'], liens: { 'À vérifier': '#/hote/beneficiaires?statut=to_verify', 'Agents': '#/hote/agents', 'Ponts en cours': '#/hote/ponts' } },
  { role: 'agent', nom: 'Agent', hash: '#/agent', kpis: 11, titres: ['Mes bénéficiaires', 'Accès rapides'],
    valeurs: { 'Bénéficiaires Bg': '1', 'Bénéficiaires Bb': '2', 'Bénéficiaires Ba': '3', 'Total rattachés': '6', 'Publications gratuites': '1' },
    jaunes: [], liens: { 'Bénéficiaires Bb': '#/agent/beneficiaires?categorie=bb', 'Enregistrer un bénéficiaire': '#/agent/beneficiaires/nouveau' } },
  { role: 'beneficiary', nom: 'Bénéficiaire', hash: '#/espace', kpis: 10, titres: ['Mon activité', 'Accès rapides'],
    valeurs: { 'Projets et besoins': '1', 'Dossiers suivis': '2', 'Pièces déposées': '1', 'Carrefours': '0' },
    jaunes: ['Dossiers suivis'], liens: { 'Dossiers suivis': '#/espace/dossiers', 'Ma catégorie': '#/espace/categorie' } },
  { role: 'partner', nom: 'Partenaire', hash: '#/partenaire', kpis: 9, titres: ['Mon activité', 'Accès rapides'],
    valeurs: { 'Offres publiées': '1', 'Demandes envoyées': '2', 'Dossiers reçus': '1', 'Dossiers acceptés': '0', 'Résultats déclarés': '1' },
    jaunes: [], liens: { 'Offres publiées': '#/partenaire/offres', 'Projets disponibles': '#/partenaire/recherche' } }
];

let failures = 0;
function check(label, ok, extra) {
  if (!ok) failures++;
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (extra ? '  [' + extra + ']' : ''));
}

(async () => {
  const browser = await chromium.launch();
  for (const e of ESPACES) {
    for (const [taille, largeur, hauteur] of TAILLES) {
      const tag = e.nom + ' ' + taille;
      const me = M.PROFILES[e.role];
      const context = await browser.newContext({ viewport: { width: largeur, height: hauteur } });
      await context.addInitScript((s) => { try { localStorage.setItem('daraja.session.v1', JSON.stringify(s)); } catch (x) { /* ignoré */ } },
        { access_token: 't', refresh_token: 'r', expires_at: 4102444800, user: { id: me.id, email: me.email } });
      await context.route(M.SB + '/**', (route) => {
        const body = M.fakeResponse(route.request(), e.role, true);
        if (body && body.status === 204) return route.fulfill({ status: 204, headers: M.CORS, body: '' });
        return route.fulfill({ status: 200, headers: M.CORS, contentType: 'application/json', body: JSON.stringify(body) });
      });
      const page = await context.newPage();
      const erreurs = [];
      page.on('pageerror', (x) => erreurs.push(x.message));
      await page.goto(BASE + e.hash, { waitUntil: 'load' });
      await page.waitForSelector('#view .kpi', { timeout: 8000 }).catch(() => {});
      await page.waitForFunction(() => !document.querySelector('#view .loading'), null, { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(400);

      const bilan = await page.evaluate(() => {
        const cartes = Array.from(document.querySelectorAll('#view .kpi')).map((k) => {
          const val = k.querySelector('.kpi-val');
          return {
            label: (k.querySelector('.kpi-lbl') || {}).textContent || '',
            valeur: val ? (val.childNodes[0] || {}).textContent.trim() : null,
            jaune: k.classList.contains('kpi-warn'),
            lien: k.tagName === 'A' ? k.getAttribute('href') : null,
            hauteur: Math.round(k.getBoundingClientRect().height),
            image: !!k.querySelector('img.kpi-img, .kpi-chip svg')
          };
        });
        return {
          cartes,
          titres: Array.from(document.querySelectorAll('#view .dash-title')).map((t) => t.textContent.trim()),
          largeurPage: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          hauteurPage: document.documentElement.scrollHeight
        };
      });

      check(tag + ' : ' + e.kpis + ' cartes', bilan.cartes.length === e.kpis, String(bilan.cartes.length));
      check(tag + ' : groupes ' + e.titres.join(' / '), JSON.stringify(bilan.titres) === JSON.stringify(e.titres), bilan.titres.join(' / '));
      const lib = {};
      bilan.cartes.forEach((c) => { lib[c.label.trim()] = c; });
      Object.keys(e.valeurs).forEach((nom) => {
        check(tag + ' : « ' + nom + ' » = ' + e.valeurs[nom], lib[nom] && lib[nom].valeur === e.valeurs[nom], lib[nom] ? lib[nom].valeur : 'absente');
      });
      const jaunes = bilan.cartes.filter((c) => c.jaune).map((c) => c.label.trim());
      check(tag + ' : éléments à traiter en jaune = ' + (e.jaunes.join(', ') || 'aucun'), JSON.stringify(jaunes) === JSON.stringify(e.jaunes), jaunes.join(', '));
      check(tag + ' : toutes les cartes sont des liens', bilan.cartes.every((c) => c.lien && c.lien.indexOf('#/') === 0));
      Object.keys(e.liens).forEach((nom) => {
        check(tag + ' : « ' + nom + ' » ouvre ' + e.liens[nom], lib[nom] && lib[nom].lien === e.liens[nom], lib[nom] ? lib[nom].lien : 'absente');
      });
      check(tag + ' : une icône par carte', bilan.cartes.every((c) => c.image));
      const maxH = Math.max.apply(null, bilan.cartes.map((c) => c.hauteur));
      const limite = largeur <= 400 ? 130 : 110;
      check(tag + ' : cartes peu hautes (≤ ' + limite + ' px)', maxH <= limite, 'max ' + maxH + ' px');
      check(tag + ' : pas de défilement horizontal', bilan.largeurPage <= 1, bilan.largeurPage + ' px');
      check(tag + ' : aucune erreur JavaScript', erreurs.length === 0, erreurs.join(' | '));
      if (OUT) await page.screenshot({ path: OUT + '/' + e.role + '-' + largeur + '.png', fullPage: true });
      await context.close();
    }
  }

  /* Page « Catégories à proposer » de l'Agent : les trois catégories en cartes (la jauge de places s'affiche dès que le quota est connu) */
  for (const [taille, largeur, hauteur] of TAILLES) {
    const tag = 'Catégories à proposer ' + taille;
    const me = M.PROFILES.agent;
    const context = await browser.newContext({ viewport: { width: largeur, height: hauteur } });
    await context.addInitScript((s) => { try { localStorage.setItem('daraja.session.v1', JSON.stringify(s)); } catch (x) { /* ignoré */ } },
      { access_token: 't', refresh_token: 'r', expires_at: 4102444800, user: { id: me.id, email: me.email } });
    await context.route(M.SB + '/**', (route) => {
      const body = M.fakeResponse(route.request(), 'agent', true);
      if (body && body.status === 204) return route.fulfill({ status: 204, headers: M.CORS, body: '' });
      return route.fulfill({ status: 200, headers: M.CORS, contentType: 'application/json', body: JSON.stringify(body) });
    });
    const page = await context.newPage();
    const erreurs = [];
    page.on('pageerror', (x) => erreurs.push(x.message));
    await page.goto(BASE + '#/agent/categories', { waitUntil: 'load' });
    await page.waitForSelector('#view .kpi', { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(400);
    const bilan = await page.evaluate(() => ({
      n: document.querySelectorAll('#view .kpi').length,
      images: document.querySelectorAll('#view .kpi img.kpi-img').length,
      largeurPage: document.documentElement.scrollWidth - document.documentElement.clientWidth
    }));
    check(tag + ' : 3 cartes avec l’icône de chaque catégorie', bilan.n === 3 && bilan.images === 3, JSON.stringify(bilan));
    check(tag + ' : pas de défilement horizontal', bilan.largeurPage <= 1, bilan.largeurPage + ' px');
    check(tag + ' : aucune erreur JavaScript', erreurs.length === 0, erreurs.join(' | '));
    await context.close();
  }

  await browser.close();
  console.log(failures ? '\n' + failures + ' vérification(s) en échec.' : '\nToutes les vérifications des tableaux de bord sont passées.');
  process.exitCode = failures ? 1 : 0;
})().catch((x) => { console.error(x); process.exit(2); });
