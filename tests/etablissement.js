/* Test de la carte « Mon établissement » (accueil de l'espace bénéficiaire) avec des réponses simulées
   (aucun appel réel à Supabase) :
   1) un établissement attribué : code, rue, catégorie et champ de nom affichés ;
   2) l'envoi du champ appelle etablissement_nommer avec le code et le nom (espaces retirés) ;
   3) aucun établissement, ou fonction absente (migration pas encore appliquée) : pas de carte, pas d'erreur JavaScript ;
   4) un refus du serveur est affiché à l'utilisateur ;
   5) aucune page ne montre « undefined », « null » ou « NaN ».
   Usage :
     1) servir le dossier :  python3 -m http.server 8765   (depuis le dossier DarajaPlus)
     2) lancer le test   :  node tests/etablissement.js     (variable BASE pour une autre adresse)
   Prérequis : Playwright avec Chromium installé. */

const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const SB = 'https://nfcfwvrllacpvlcsoycp.supabase.co';
const BEN_ID = '22222222-2222-4222-8222-222222222222';
const AGENT_ID = '33333333-3333-4333-8333-333333333333';
const CODE = 'DP-C1-Z1Q1R1P1-H1A1Bg1';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
const BAD = /\b(undefined|null|NaN)\b/;

let failures = 0;
function check(label, ok, extra) {
  if (!ok) failures++;
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (extra ? '  [' + extra + ']' : ''));
}

/* state : { etabs, etabStatus, nommerErr } */
async function openContext(browser, state) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript((s) => {
    try { localStorage.setItem('daraja.session.v1', JSON.stringify(s)); } catch (e) { /* ignoré */ }
  }, { access_token: 'test-token', refresh_token: 'test-refresh', expires_at: 4102444800, user: { id: BEN_ID, email: 'test@test.local' } });

  context.__calls = [];
  await context.route(SB + '/**', async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const send = (status, body) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' });
    if (p === '/auth/v1/user') return send(200, { id: BEN_ID, email: 'test@test.local', aud: 'authenticated' });
    if (p === '/rest/v1/profiles') return send(200, [state.profile]);
    if (p === '/rest/v1/beneficiaries') return send(200, [state.ben]);
    if (p === '/rest/v1/notifications') return send(200, []);
    if (p === '/rest/v1/rpc/mes_etablissements') {
      if (state.etabStatus) return send(state.etabStatus, { message: 'Could not find the function' });
      return send(200, state.etabs || []);
    }
    if (p === '/rest/v1/rpc/etablissement_nommer') {
      context.__calls.push(JSON.parse(req.postData() || '{}'));
      if (state.nommerErr) return send(400, { message: state.nommerErr });
      return send(200, null);
    }
    if (p.indexOf('/rest/v1/rpc/') === 0) return send(200, {});
    return send(200, []);
  });
  return context;
}

async function visit(context, hash) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.message || e)));
  await page.goto(BASE + hash, { waitUntil: 'load' });
  await page.waitForFunction(() => {
    const v = document.querySelector('#view');
    return v && v.innerText.trim().length > 60;
  }, null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(400);
  const text = await page.locator('#view').innerText().catch(() => '');
  return { page, errors, text };
}

const BEN = {
  id: 'b-1', user_id: BEN_ID, nom: 'Test', postnom: 'Demo', prenom: 'Bénéf', phone: '+243800000000', email: 'ben@test.local',
  status: 'active', category: 'bg', code: 'AH1A1Bg1', agent_id: AGENT_ID, host_id: null, sponsor_id: null, agent_seq: 1,
  quartier_id: null, created_at: '2026-11-12T08:00:00Z'
};
const PROFILE = { id: BEN_ID, role: 'beneficiary', status: 'active', province: 'Kinshasa', localite_type: 'ville', localite_nom: 'Gombe',
  prenom: 'Bénéf', nom: 'Test', identifiant: 'DP-000001', photo_path: null, validated_at: '2026-11-12T08:30:00Z' };
const ETAB = { code: CODE, zone_id: 1, quartier_rang: 1, rue: 1, categorie: 'bg', place: 1, ordre: 1, nom: null };

(async () => {
  const browser = await chromium.launch();
  try {
    /* 1) Établissement attribué, sans nom */
    let ctx = await openContext(browser, { profile: PROFILE, ben: BEN, etabs: [ETAB] });
    let r = await visit(ctx, '#/espace');
    check('attribué : carte « Mon établissement » affichée', r.text.indexOf('Mon établissement') !== -1, r.text.replace(/\s+/g, ' ').slice(0, 120));
    check('attribué : code affiché', r.text.indexOf(CODE) !== -1);
    check('attribué : rue et place affichées', r.text.indexOf('R1') !== -1 && r.text.indexOf('place 1') !== -1);
    check('attribué : champ de nom vide avant saisie', (await r.page.inputValue('#etab-' + CODE)) === '');
    check('attribué : aucune erreur JavaScript', r.errors.length === 0, r.errors.join(' | '));
    check('attribué : aucun « undefined », « null » ou « NaN »', !BAD.test(r.text), (r.text.match(BAD) || [''])[0]);

    /* 2) Envoi du nom : espaces retirés, appel de etablissement_nommer */
    await r.page.fill('#etab-' + CODE, '  Boutique Test  ');
    await r.page.click('form[data-etab-form] button[type="submit"]');
    await r.page.waitForTimeout(600);
    const call = ctx.__calls[0] || {};
    check('nom : etablissement_nommer appelé une fois', ctx.__calls.length === 1, 'appels : ' + ctx.__calls.length);
    check('nom : code et nom envoyés (espaces retirés)', call.p_code === CODE && call.p_nom === 'Boutique Test', JSON.stringify(call));
    await ctx.close();

    /* 3a) Aucun établissement : pas de carte */
    ctx = await openContext(browser, { profile: PROFILE, ben: BEN, etabs: [] });
    r = await visit(ctx, '#/espace');
    check('sans établissement : pas de carte', r.text.indexOf('Mon établissement') === -1);
    check('sans établissement : aucune erreur JavaScript', r.errors.length === 0, r.errors.join(' | '));
    await ctx.close();

    /* 3b) Fonction absente (migration pas encore appliquée) : pas de carte, accueil normal */
    ctx = await openContext(browser, { profile: PROFILE, ben: BEN, etabStatus: 404 });
    r = await visit(ctx, '#/espace');
    check('fonction absente : pas de carte', r.text.indexOf('Mon établissement') === -1);
    check('fonction absente : l’accueil reste affiché', r.text.indexOf('Bonjour') !== -1, r.text.replace(/\s+/g, ' ').slice(0, 80));
    check('fonction absente : aucune erreur JavaScript', r.errors.length === 0, r.errors.join(' | '));
    await ctx.close();

    /* 4) Refus du serveur affiché */
    const refus = 'Établissement introuvable ou non attribué à votre compte';
    ctx = await openContext(browser, { profile: PROFILE, ben: BEN, etabs: [ETAB], nommerErr: refus });
    r = await visit(ctx, '#/espace');
    await r.page.fill('#etab-' + CODE, 'Autre nom');
    await r.page.click('form[data-etab-form] button[type="submit"]');
    await r.page.waitForTimeout(800);
    const body = await r.page.locator('body').innerText().catch(() => '');
    check('refus : message du serveur affiché', body.indexOf('non attribué à votre compte') !== -1, body.replace(/\s+/g, ' ').slice(0, 80));
    check('refus : aucune erreur JavaScript', r.errors.length === 0, r.errors.join(' | '));
    await ctx.close();
  } catch (e) {
    failures++;
    console.log('FAIL exception : ' + (e && e.message || e));
  } finally {
    await browser.close();
  }
  console.log(failures === 0 ? '\nTous les contrôles sont passés.' : '\n' + failures + ' contrôle(s) en échec.');
  process.exit(failures === 0 ? 0 : 1);
})();
