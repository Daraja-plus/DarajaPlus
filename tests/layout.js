/* Mise en page des espaces privés : affichage téléphone (barre du bas, panneau Menu) et affichage
   ordinateur (menu latéral fixe). Données simulées : aucun appel réel à Supabase.
   Pour chaque rôle, vérifie : éléments affichés ou cachés selon la largeur, absence de défilement
   horizontal, panneau Menu complet, contenu centré et grille des accès rapides sur ordinateur.
   Enregistre des captures d'écran dans le dossier OUT (par défaut : le dossier de travail temporaire).
   Usage :
     1) servir le dossier :  python3 -m http.server 8765   (depuis le dossier DarajaPlus)
     2) lancer le test   :  node tests/layout.js            (variables BASE et OUT facultatives)
   Prérequis : Playwright avec Chromium installé. */

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/f217c725-45a5-57c1-8fb7-ddacafe13645/scratchpad/captures-mise-en-page';
const SB = 'https://nfcfwvrllacpvlcsoycp.supabase.co';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1366, height: 800 };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
const ROLES = [
  { role: 'admin', home: '#/admin' },
  { role: 'host', home: '#/hote' },
  { role: 'agent', home: '#/agent' },
  { role: 'beneficiary', home: '#/espace' },
  { role: 'partner', home: '#/partenaire' }
];

let failures = 0;
function check(label, ok, extra) {
  if (!ok) failures++;
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (extra ? '  [' + extra + ']' : ''));
}

function profileRow(role) {
  return { id: USER_ID, role: role, status: 'active', prenom: 'Test', nom: role, postnom: 'Essai', email: 'test@test.local',
    province: 'Kinshasa', localite_type: 'ville', localite_nom: 'Gombe',
    code: 'TST1', category: 'bb', requested_role: role, validated_at: '2026-11-10T10:00:00Z', created_at: '2026-11-10T10:00:00Z',
    phone: null, zone_id: null, host_id: null, agent_id: null, quartier_id: null, rejection_reason: null };
}

/* Session simulée et réponses vides de la base (la structure des pages est ce qui est vérifié ici). */
async function openContext(browser, role, viewport) {
  const context = await browser.newContext({ viewport: viewport });
  await context.addInitScript(`try { localStorage.setItem('daraja.session.v1', JSON.stringify({ access_token: 't', refresh_token: 'r',
    expires_at: 4102444800, user: { id: '${USER_ID}', email: 'test@test.local' } })); } catch (e) {}`);
  await context.route(SB + '/**', async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const reply = (body) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' });
    if (p === '/auth/v1/user') return reply({ id: USER_ID, email: 'test@test.local', aud: 'authenticated' });
    if (p === '/rest/v1/profiles') return reply([profileRow(role)]);
    if (p.indexOf('/rest/v1/rpc/') === 0) return reply({});
    return reply([]);
  });
  return context;
}

async function openPage(context, hash) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + hash);
  await page.waitForSelector('#view .page-head, #view .card, #view .empty, #view .alert, #view .home-hero', { timeout: 15000 });
  await page.waitForTimeout(300);
  return { page: page, errors: errors };
}

/* Un élément est « affiché » s'il existe, n'est pas masqué par le style et a une taille non nulle. */
function visible(page, selector) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return false;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
  }, selector);
}

function horizontalOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function scenarioPhone(browser, r) {
  const context = await openContext(browser, r.role, PHONE);
  const { page, errors } = await openPage(context, r.home);
  const tag = r.role + ' téléphone';
  check(tag + ' : barre du bas affichée', await visible(page, '.tabbar'));
  const bar = await page.evaluate(() => {
    const t = document.querySelector('.tabbar').getBoundingClientRect();
    return { top: t.top, bottom: t.bottom, fixed: getComputedStyle(document.querySelector('.tabbar')).position === 'fixed', vh: window.innerHeight };
  });
  check(tag + ' : barre fixée au bas de l’écran', bar.fixed && Math.abs(bar.bottom - bar.vh) <= 1 && bar.top > bar.vh / 2,
    'bas ' + Math.round(bar.bottom) + ' px sur ' + bar.vh + ' px');
  await page.evaluate(() => window.scrollTo(0, 400));
  await page.waitForTimeout(100);
  const scrolled = await page.evaluate(() => ({ y: window.scrollY, bottom: document.querySelector('.tabbar').getBoundingClientRect().bottom, vh: window.innerHeight }));
  check(tag + ' : la barre reste visible en défilant', Math.abs(scrolled.bottom - scrolled.vh) <= 1, 'défilement ' + Math.round(scrolled.y) + ' px');
  await page.evaluate(() => window.scrollTo(0, 0));
  check(tag + ' : menu latéral caché', !(await visible(page, '.sidebar')));
  const tabCount = await page.locator('.tabbar > *').count();
  check(tag + ' : 4 boutons dans la barre du bas', tabCount === 4, tabCount + ' bouton(s)');
  const overflow = await horizontalOverflow(page);
  check(tag + ' : pas de défilement horizontal', overflow <= 1, 'débordement ' + overflow + ' px');

  await page.click('[data-menu-open]');
  check(tag + ' : panneau Menu ouvert', await visible(page, '#menu-sheet'));
  const sheetLinks = await page.$$eval('#menu-sheet .sheet-nav a', function (as) { return as.map(function (a) { return a.getAttribute('href'); }); });
  const sideLinks = await page.$$eval('.side-nav a', function (as) { return as.map(function (a) { return a.getAttribute('href'); }); });
  check(tag + ' : le panneau Menu reprend tous les liens du rôle', sheetLinks.length > 0 && sheetLinks.join() === sideLinks.join(),
    sheetLinks.length + ' lien(s)');
  await page.waitForTimeout(300);
  const navIco = await page.$$eval('#menu-sheet .nav-ico', function (imgs) { return imgs.map(function (i) { return i.complete && i.naturalWidth > 0; }); });
  check(tag + ' : icônes des liens de menu affichées', navIco.length > 0 && navIco.every(Boolean), navIco.length + ' icône(s)');
  await page.keyboard.press('Escape');
  check(tag + ' : Échap ferme le panneau', !(await visible(page, '#menu-sheet')));
  const lastTab = (await page.locator('.tabbar > *').last().innerText()).trim();
  check(tag + ' : le dernier bouton de la barre s’appelle « Mon compte »', lastTab === 'Mon compte', lastTab);

  await page.screenshot({ path: path.join(OUT, r.role + '-telephone.png'), fullPage: true });
  check(tag + ' : aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
  await context.close();
}

async function scenarioDesktop(browser, r) {
  const context = await openContext(browser, r.role, DESKTOP);
  const { page, errors } = await openPage(context, r.home);
  const tag = r.role + ' ordinateur';
  check(tag + ' : menu latéral affiché', await visible(page, '.sidebar'));
  check(tag + ' : barre du bas cachée', !(await visible(page, '.tabbar')));
  const viewWidth = await page.evaluate(() => document.querySelector('.shell > .view').getBoundingClientRect().width);
  check(tag + ' : contenu limité à 1120 px', viewWidth <= 1121, Math.round(viewWidth) + ' px');
  const overflow = await horizontalOverflow(page);
  check(tag + ' : pas de défilement horizontal', overflow <= 1, 'débordement ' + overflow + ' px');
  /* Cartes d'indicateurs et d'accès rapides (.kpis) : 3 ou 4 colonnes sur ordinateur */
  if (await page.locator('.kpis').count()) {
    const cols = await page.$$eval('.kpis', function (els) { return els.map(function (el) { return getComputedStyle(el).gridTemplateColumns.split(' ').length; }); });
    check(tag + ' : cartes d’indicateurs sur 3 ou 4 colonnes', cols.every(function (c) { return c === 3 || c === 4; }), cols.join('/') + ' colonne(s)');
  } else {
    console.log('note ' + tag + ' : pas de cartes d’indicateurs affichées sur cette page (données vides simulées)');
  }
  await page.screenshot({ path: path.join(OUT, r.role + '-ordinateur.png'), fullPage: true });
  check(tag + ' : aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
  await context.close();
}

/* Pages publiques : l’accueil reprend la maquette (bandeau vert, recherche, 3 services, barre du bas à 4 boutons). */
async function scenarioPublicPhone(browser) {
  const context = await browser.newContext({ viewport: PHONE });
  await context.route(SB + '/**', (route) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: '[]' }));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '#/');
  await page.waitForSelector('#view .home-hero', { timeout: 15000 });
  await page.waitForTimeout(300);
  const tag = 'accueil public téléphone';
  check(tag + ' : barre du bas à 4 boutons', (await page.locator('.tabbar > *').count()) === 4);
  check(tag + ' : barre fixée en bas', await page.evaluate(() => { const t = document.querySelector('.tabbar').getBoundingClientRect(); return t.bottom <= window.innerHeight + 1 && t.bottom >= window.innerHeight - 1; }));
  check(tag + ' : le bouton du menu s’appelle « En savoir plus »', (await page.locator('.tabbar [data-menu-open] .lbl').innerText()).trim() === 'En savoir plus');
  await page.click('.tabbar [data-menu-open]');
  check(tag + ' : titre du panneau « En savoir plus »', (await page.locator('#menu-title').innerText()).trim() === 'En savoir plus');
  check(tag + ' : plus aucun « Paramètres » côté visiteur', !/Param[eè]tres/.test(await page.locator('body').innerText()));
  await page.keyboard.press('Escape');
  check(tag + ' : 3 cartes de services', (await page.locator('.svc-grid .svc').count()) === 3);
  check(tag + ' : pas de « Ma progression » pour un visiteur', (await page.locator('.prog-card').count()) === 0);
  check(tag + ' : bouton d’inscription', (await page.locator('.cta-pill[href="#/inscription"]').count()) === 1);
  check(tag + ' : pas de défilement horizontal', (await horizontalOverflow(page)) <= 1, 'débordement ' + (await horizontalOverflow(page)) + ' px');
  /* Recherche : sans accent, tous les mots doivent correspondre. */
  await page.fill('#home-q', 'financement');
  check(tag + ' : la recherche « financement » propose la page Financements', (await page.locator('.search-results a[href="#/financements"]').count()) === 1);
  await page.fill('#home-q', 'beneficiaires');
  check(tag + ' : la recherche ignore les accents', (await page.locator('.search-results a[href="#/beneficiaires"]').count()) === 1);
  await page.fill('#home-q', 'zzzzqq');
  check(tag + ' : message si aucun résultat', (await page.locator('.search-none').count()) === 1);
  await page.fill('#home-q', '');
  check(tag + ' : effacer la recherche vide les résultats', (await page.locator('#search-out').innerText()).trim() === '');
  await page.screenshot({ path: path.join(OUT, 'accueil-public-telephone.png'), fullPage: true });
  check(tag + ' : aucune erreur JavaScript', errors.length === 0, errors.join(' | '));

  /* Pages « Financements » et « Réseau » : bandeau vert avec retour à l’accueil. */
  for (const r of [['#/financements', 'Accéder aux financements'], ['#/reseau', 'Rejoindre notre réseau']]) {
    await page.goto(BASE + r[0]);
    await page.waitForSelector('#view .page-head', { timeout: 15000 });
    check(r[0] + ' : titre', (await page.locator('#view h1').innerText()).trim() === r[1]);
    check(r[0] + ' : bouton retour vers l’accueil', (await page.locator('#view .back-btn[href="#/"]').count()) === 1);
    check(r[0] + ' : barre du bas présente', (await page.locator('.tabbar > *').count()) === 4);
    check(r[0] + ' : pas de défilement horizontal', (await horizontalOverflow(page)) <= 1);
  }
  /* Icônes de DarajaPlus : chaque image se charge (largeur > 0) et chaque page en affiche le nombre attendu. */
  const ICONES = [['#/reseau', 2, 0], ['#/fonctionnement', 3, 13], ['#/beneficiaires', 4, 0], ['#/partenaires', 1, 0], ['#/carrefours', 1, 0]];
  for (const r of ICONES) {
    await page.goto(BASE + r[0]);
    await page.waitForSelector('#view .page-head', { timeout: 15000 });
    await page.evaluate(() => { document.querySelectorAll('img.dp-tile').forEach((i) => { i.loading = 'eager'; }); });
    await page.waitForTimeout(500);
    const res = await page.evaluate(() => ({
      ico: document.querySelectorAll('#view img.dp-ico').length,
      tile: document.querySelectorAll('#view img.dp-tile').length,
      cassees: Array.from(document.querySelectorAll('#view img.dp-ico, #view img.dp-tile')).filter((i) => !(i.complete && i.naturalWidth > 0)).length
    }));
    check(r[0] + ' : ' + r[1] + ' icônes compactes et ' + r[2] + ' tuiles', res.ico >= r[1] && res.tile === r[2], JSON.stringify(res));
    check(r[0] + ' : aucune icône cassée', res.cassees === 0, res.cassees + ' image(s) non chargée(s)');
    check(r[0] + ' : pas de défilement horizontal avec les icônes', (await horizontalOverflow(page)) <= 1);
  }
  /* Confidentialité : aucun pourcentage de commission (parts de DarajaPlus, de l'Hôte, de l'Agent) sur les pages publiques. */
  for (const h of ['#/tarifs', '#/faq', '#/fonctionnement', '#/partenaires', '#/beneficiaires', '#/carrefours', '#/a-propos']) {
    await page.goto(BASE + h);
    await page.waitForSelector('#view .page-head', { timeout: 15000 });
    await page.waitForTimeout(150);
    const txt = await page.locator('#view').innerText();
    check(h + ' : aucun pourcentage de commission affiché', !/\d\s*%/.test(txt) && !/Hôte responsable/.test(txt), (txt.match(/.{0,30}\d\s*%.{0,20}/) || [''])[0]);
  }
  await page.goto(BASE + '#/reseau');
  await page.waitForSelector('#view .who-card', { timeout: 15000 });
  check('#/reseau : inscription bénéficiaire et partenaire',
    (await page.locator('.who-card[href="#/inscription?role=beneficiary"]').count()) === 1 && (await page.locator('.who-card[href="#/inscription?role=partner"]').count()) === 1);
  check('#/reseau : adresse de contact en lien mailto', (await page.locator('.contact-card a[href^="mailto:"]').count()) === 1);
  await context.close();
}

/* Visiteur connecté : l’accueil affiche « Ma progression » et le bouton vers son espace. */
async function scenarioHomeLoggedIn(browser) {
  const context = await openContext(browser, 'beneficiary', PHONE);
  const { page, errors } = await openPage(context, '#/');
  await page.waitForSelector('#view .home-hero', { timeout: 15000 });
  const tag = 'accueil connecté';
  check(tag + ' : « Ma progression » affichée', (await page.locator('.prog-card').count()) === 1);
  const pct = await page.locator('.prog-card .progress').getAttribute('aria-valuenow');
  check(tag + ' : pourcentage entre 0 et 100', Number(pct) >= 0 && Number(pct) <= 100, pct + ' %');
  check(tag + ' : bouton vers l’espace du rôle', (await page.locator('.cta-pill[href="#/espace"]').count()) === 1);
  check(tag + ' : aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
  await context.close();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const r of ROLES) {
      await scenarioPhone(browser, r);
      await scenarioDesktop(browser, r);
    }
    await scenarioPublicPhone(browser);
    await scenarioHomeLoggedIn(browser);
  } finally {
    await browser.close();
  }
  console.log('Captures : ' + OUT);
  console.log(failures ? failures + ' vérification(s) en échec' : 'Toutes les vérifications de mise en page sont passées.');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
