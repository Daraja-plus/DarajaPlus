/* Rendu 3D de l'espace Administrateur (relief, perspective, inclinaison des tuiles à la souris).
   Données simulées (aucun appel réel à Supabase). Vérifie :
   - le rendu 3D n'existe que pour l'Administrateur (classe « fx3d » sur <body>), jamais pour les autres rôles ni les pages publiques,
     et il disparaît quand l'Administrateur quitte son espace ;
   - le relief est bien appliqué (cartes, tuiles, boutons) et ne fait pas déborder la page, du petit téléphone à l'ordinateur ;
   - l'inclinaison des tuiles suit la souris, revient à plat, et ne bouge pas si la personne a demandé moins d'animations.
   Usage : python3 -m http.server 8765 (depuis le dossier DarajaPlus), puis  node tests/rendu_3d.js
   Variables facultatives : BASE, OUT (dossier des captures). Prérequis : Playwright avec Chromium. */

const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const OUT = process.env.OUT || '';
const SB = 'https://nfcfwvrllacpvlcsoycp.supabase.co';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
const STATS = { comptes_en_attente: 3, bg: 12, bb: 41, ba: 96, hotes_actifs: 2, agents_actifs: 9, partenaires_actifs: 4, partenaires_en_attente: 1,
  ponts_a_valider: 2, ponts_en_cours: 5, resultats_a_valider: 0, dossiers_prets: 7, messages_non_lus: 6, commissions_simulees_fc: 1250000, visibilites_a_payer: 2 };
const REPARTITION = { administrateur: 1, hotes: 2, agents: 9, bg: 12, bb: 41, ba: 96, attente: 8, partenaires: 5, autres: 0, total: 174 };
const ACCUEIL = { admin: '#/admin', beneficiary: '#/espace', partner: '#/partenaire', host: '#/hote', agent: '#/agent' };

let failures = 0;
function check(label, ok, extra) {
  if (!ok) failures++;
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (extra ? '  [' + extra + ']' : ''));
}

async function ouvrir(browser, role, largeur, hauteur, options) {
  const context = await browser.newContext(Object.assign({ viewport: { width: largeur, height: hauteur } }, options || {}));
  await context.addInitScript(`try { localStorage.setItem('daraja.session.v1', JSON.stringify({ access_token: 't', refresh_token: 'r',
    expires_at: 4102444800, user: { id: '${USER_ID}', email: 'test@test.local' } })); } catch (e) {}`);
  await context.route(SB + '/**', async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const reply = (body) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' });
    if (p === '/auth/v1/user') return reply({ id: USER_ID, email: 'test@test.local', aud: 'authenticated' });
    if (p === '/rest/v1/profiles') return reply([{ id: USER_ID, role, status: 'active', prenom: 'Test', nom: role, postnom: 'Essai', email: 'test@test.local',
      province: 'Kinshasa', localite_type: 'ville', localite_nom: 'Gombe', code: 'TST1', category: 'bb', requested_role: role,
      validated_at: '2026-11-10T10:00:00Z', created_at: '2026-11-10T10:00:00Z' }]);
    if (p.endsWith('/rpc/admin_stats')) return reply(STATS);
    if (p.endsWith('/rpc/admin_utilisateurs_par_categorie')) return reply(REPARTITION);
    if (p.indexOf('/rest/v1/rpc/') === 0) return reply({});
    return reply([]);
  });
  const page = await context.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  return { context, page, erreurs };
}

const corps = (page) => page.evaluate(() => ({ fx3d: document.body.classList.contains('fx3d'), role: document.body.getAttribute('data-role') }));

(async () => {
  const browser = await chromium.launch();

  /* 1. Administrateur : relief présent, pas de débordement, aucune erreur */
  for (const [nom, largeur, hauteur] of [['petit téléphone', 320, 700], ['téléphone', 390, 844], ['ordinateur', 1366, 800]]) {
    const { context, page, erreurs } = await ouvrir(browser, 'admin', largeur, hauteur);
    await page.goto(BASE + '#/admin');
    await page.waitForSelector('#view .kpis', { timeout: 15000 });
    await page.waitForTimeout(400);
    const tag = 'Administrateur, ' + nom + ' (' + largeur + ' px)';
    const b = await corps(page);
    check(tag + ' : rendu 3D activé', b.fx3d && b.role === 'admin', JSON.stringify(b));
    const m = await page.evaluate(() => {
      const ombre = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).boxShadow : 'absent'; };
      const nb = (s) => (s.match(/rgba?\(/g) || []).length;
      return {
        carte: nb(ombre('#view .card')), tuile: nb(ombre('#view .kpi')), repartition: nb(ombre('#view .rep li')),
        total: ombre('#view .rep-total').indexOf('inset') !== -1, bouton: nb(ombre('.btn-primary, .page-head .btn')),
        debordement: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    check(tag + ' : cartes en relief (tranche + ombre portée)', m.carte >= 4, m.carte + ' couche(s)');
    check(tag + ' : tuiles d’indicateurs en relief', m.tuile >= 3 && m.repartition >= 3, m.tuile + ' / ' + m.repartition + ' couche(s)');
    check(tag + ' : tuile « Total » brillante', m.total);
    check(tag + ' : pas de défilement horizontal', m.debordement <= 0, 'débordement ' + m.debordement + ' px');
    check(tag + ' : aucune erreur JavaScript', erreurs.length === 0, erreurs.join(' | '));
    if (OUT) await page.screenshot({ path: OUT + '/rendu-3d-' + largeur + '.png', fullPage: false });

    /* Page d'un autre écran de l'espace : le rendu reste, sans débordement */
    await page.goto(BASE + '#/admin/comptes');
    await page.waitForSelector('#view .page-head', { timeout: 15000 });
    await page.waitForTimeout(300);
    const m2 = await page.evaluate(() => ({ fx3d: document.body.classList.contains('fx3d'), debordement: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    check(tag + ' : « Comptes à valider » garde le rendu 3D sans débordement', m2.fx3d && m2.debordement <= 0, JSON.stringify(m2));

    /* Il disparaît dès que l'Administrateur est sur une page publique */
    await page.goto(BASE + '#/fonctionnement');
    await page.waitForSelector('#view', { timeout: 15000 });
    await page.waitForTimeout(300);
    const pub = await corps(page);
    check(tag + ' : page publique sans rendu 3D', !pub.fx3d && pub.role === null, JSON.stringify(pub));
    await context.close();
  }

  /* 2. Inclinaison des tuiles : souris seulement, à plat quand le pointeur part, immobile si « moins d'animations » */
  for (const [nom, options] of [['souris', {}], ['moins d’animations', { reducedMotion: 'reduce' }]]) {
    const { context, page, erreurs } = await ouvrir(browser, 'admin', 1366, 800, options);
    await page.goto(BASE + '#/admin');
    await page.waitForSelector('#view .kpis', { timeout: 15000 });
    await page.waitForTimeout(400);
    const box = await (await page.$('#view .kpi')).boundingBox();
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5);
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.2, { steps: 4 });
    await page.waitForTimeout(300);
    const incline = await page.evaluate(() => {
      const t = document.querySelector('.is-tilting');
      return t ? { ry: t.style.getPropertyValue('--ry'), rx: t.style.getPropertyValue('--rx'), transform: getComputedStyle(t).transform } : null;
    });
    if (nom === 'souris') {
      check('Inclinaison à la souris : la tuile s’incline', !!incline && /deg$/.test(incline.ry) && /deg$/.test(incline.rx) && incline.transform !== 'none', JSON.stringify(incline));
      check('Inclinaison à la souris : le côté du pointeur décide du sens', !!incline && parseFloat(incline.ry) > 0, incline && incline.ry);
      if (OUT) await page.screenshot({ path: OUT + '/rendu-3d-inclinaison.png', clip: { x: Math.max(0, box.x - 30), y: Math.max(0, box.y - 30), width: 700, height: 220 } });
      await page.mouse.move(5, 5);
      await page.waitForTimeout(300);
      const apres = await page.evaluate(() => ({ n: document.querySelectorAll('.is-tilting').length, reste: !!document.querySelector('[style*="--ry"]') }));
      check('Inclinaison à la souris : la tuile revient à plat quand le pointeur part', apres.n === 0 && !apres.reste, JSON.stringify(apres));
    } else {
      check('Moins d’animations : la tuile ne bouge pas', incline === null, JSON.stringify(incline));
    }
    check('Inclinaison (' + nom + ') : aucune erreur JavaScript', erreurs.length === 0, erreurs.join(' | '));
    await context.close();
  }

  /* 3. Les autres espaces ne reçoivent pas le rendu 3D (pour l'instant) */
  for (const role of ['beneficiary', 'partner', 'host', 'agent']) {
    const { context, page } = await ouvrir(browser, role, 390, 844);
    await page.goto(BASE + ACCUEIL[role]);
    await page.waitForSelector('#view', { timeout: 15000 });
    await page.waitForTimeout(400);
    const b = await corps(page);
    check('Espace « ' + role + ' » : pas de rendu 3D', !b.fx3d && b.role === role, JSON.stringify(b));
    await context.close();
  }
  const { context, page } = await ouvrir(browser, 'admin', 390, 844);
  await page.goto(BASE + '#/');
  await page.waitForSelector('#view', { timeout: 15000 });
  await page.waitForTimeout(300);
  const accueil = await corps(page);
  check('Accueil public : pas de rendu 3D', !accueil.fx3d && accueil.role === null, JSON.stringify(accueil));
  await context.close();

  await browser.close();
  console.log(failures ? failures + ' vérification(s) en échec.' : 'Toutes les vérifications du rendu 3D sont passées.');
  process.exit(failures ? 1 : 0);
})();
