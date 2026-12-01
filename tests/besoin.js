/* Test de la carte « Besoins de financement » (accueil de l'espace bénéficiaire) avec des réponses simulées
   (aucun appel réel à Supabase) :
   1) un établissement avec un besoin en cours : objet, montant et statut affichés ;
   2) l'ajout envoie besoin_ajouter avec le code, l'objet (espaces retirés), le montant et l'échéance ;
   3) le changement de statut envoie besoin_changer_statut ; la suppression envoie besoin_supprimer ;
   4) un besoin « satisfait » est en lecture seule (pas de liste de statut, pas de suppression) ;
   5) fonction absente (migration pas encore appliquée) ou aucun établissement : pas de carte, pas d'erreur JavaScript ;
   6) un refus du serveur est affiché à l'utilisateur ;
   7) aucune page ne montre « undefined », « null » ou « NaN ».
   Usage :
     1) servir le dossier :  python3 -m http.server 8765   (depuis le dossier DarajaPlus)
     2) lancer le test   :  node tests/besoin.js           (variable BASE pour une autre adresse)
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

/* state : { etabs, besoins, besoinsStatus, besoinErr } */
const TAILLE = process.env.VIEWPORT === 'telephone' ? { width: 390, height: 844 } : { width: 1280, height: 900 };

async function openContext(browser, state) {
  const context = await browser.newContext({ viewport: TAILLE });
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
    if (p === '/rest/v1/rpc/mes_etablissements') return send(200, state.etabs || []);
    if (p === '/rest/v1/rpc/mes_besoins') {
      if (state.besoinsStatus) return send(state.besoinsStatus, { message: 'Could not find the function' });
      return send(200, state.besoins || []);
    }
    if (p.indexOf('/rest/v1/rpc/besoin_') === 0) {
      context.__calls.push({ fn: p.slice('/rest/v1/rpc/'.length), args: JSON.parse(req.postData() || '{}') });
      if (state.besoinErr) return send(400, { message: state.besoinErr });
      return send(200, 99);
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
  page.on('dialog', (d) => d.accept());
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
const ETAB = { code: CODE, zone_id: 1, quartier_rang: 1, rue: 1, categorie: 'bg', place: 1, ordre: 1, nom: 'Atelier Test' };
const BESOIN = { id: 7, etablissement_code: CODE, objet: 'Machine à coudre', montant: 1400, devise: 'USD', echeance: '2027-06-30', statut: 'en_cours' };
const BESOIN_FINI = { id: 8, etablissement_code: CODE, objet: 'Stock de tissu', montant: 300, devise: 'USD', echeance: null, statut: 'satisfait' };

(async () => {
  const browser = await chromium.launch();
  try {
    /* 1) Besoin en cours : affichage */
    let ctx = await openContext(browser, { profile: PROFILE, ben: BEN, etabs: [ETAB], besoins: [BESOIN] });
    let r = await visit(ctx, '#/espace');
    check('besoin : carte « Besoins de financement » affichée', r.text.indexOf('Besoins de financement') !== -1);
    check('besoin : objet et montant affichés', r.text.indexOf('Machine à coudre') !== -1 && r.text.indexOf('1400 USD') !== -1, r.text.replace(/\s+/g, ' ').slice(0, 160));
    check('besoin : échéance affichée', r.text.indexOf('2027-06-30') !== -1);
    check('besoin : statut modifiable (liste « En cours »)', (await r.page.locator('select[data-besoin-statut="7"]').count()) === 1);
    check('besoin : aucune erreur JavaScript', r.errors.length === 0, r.errors.join(' | '));
    check('besoin : aucun « undefined », « null » ou « NaN »', !BAD.test(r.text), (r.text.match(BAD) || [''])[0]);
    const debordement = await r.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check('besoin : pas de défilement horizontal (' + TAILLE.width + ' px)', debordement <= 0, 'débordement : ' + debordement + ' px');

    /* 2) Ajout : espaces retirés, montant et échéance envoyés */
    await r.page.fill('#bes-obj-' + CODE, '  Tables de travail  ');
    await r.page.fill('#bes-mt-' + CODE, '250');
    await r.page.fill('#bes-ech-' + CODE, '2027-03-31');
    await r.page.click('form[data-besoin-form="' + CODE + '"] button[type="submit"]');
    await r.page.waitForTimeout(600);
    const ajout = ctx.__calls.find((c) => c.fn === 'besoin_ajouter') || { args: {} };
    check('ajout : besoin_ajouter appelé une fois', ctx.__calls.filter((c) => c.fn === 'besoin_ajouter').length === 1);
    check('ajout : code, objet (espaces retirés), montant et échéance envoyés',
      ajout.args.p_code === CODE && ajout.args.p_objet === 'Tables de travail' && ajout.args.p_montant === 250 && ajout.args.p_echeance === '2027-03-31',
      JSON.stringify(ajout.args));
    await ctx.close();

    /* 3) Ajout sans échéance : échéance envoyée à null */
    ctx = await openContext(browser, { profile: PROFILE, ben: BEN, etabs: [ETAB], besoins: [] });
    r = await visit(ctx, '#/espace');
    check('vide : message « Aucun besoin » affiché', r.text.indexOf('Aucun besoin pour cet établissement') !== -1);
    await r.page.fill('#bes-obj-' + CODE, 'Fonds de roulement');
    await r.page.fill('#bes-mt-' + CODE, '80');
    await r.page.click('form[data-besoin-form="' + CODE + '"] button[type="submit"]');
    await r.page.waitForTimeout(600);
    const sansEch = ctx.__calls.find((c) => c.fn === 'besoin_ajouter') || { args: {} };
    check('ajout sans échéance : p_echeance = null', sansEch.args.p_echeance === null, JSON.stringify(sansEch.args));
    await ctx.close();

    /* 4) Changement de statut et suppression */
    ctx = await openContext(browser, { profile: PROFILE, ben: BEN, etabs: [ETAB], besoins: [BESOIN] });
    r = await visit(ctx, '#/espace');
    await r.page.selectOption('select[data-besoin-statut="7"]', 'en_attente_appui');
    await r.page.waitForTimeout(600);
    const statut = ctx.__calls.find((c) => c.fn === 'besoin_changer_statut') || { args: {} };
    check('statut : besoin_changer_statut(7, en_attente_appui)', statut.args.p_id === 7 && statut.args.p_statut === 'en_attente_appui', JSON.stringify(statut.args));
    await r.page.click('button[data-besoin-del="7"]');
    await r.page.waitForTimeout(600);
    const suppr = ctx.__calls.find((c) => c.fn === 'besoin_supprimer') || { args: {} };
    check('suppression : besoin_supprimer(7)', suppr.args.p_id === 7, JSON.stringify(suppr.args));
    await ctx.close();

    /* 5) Besoin satisfait : lecture seule */
    ctx = await openContext(browser, { profile: PROFILE, ben: BEN, etabs: [ETAB], besoins: [BESOIN_FINI] });
    r = await visit(ctx, '#/espace');
    check('satisfait : libellé « Satisfait » affiché', r.text.indexOf('Satisfait') !== -1);
    check('satisfait : pas de liste de statut', (await r.page.locator('select[data-besoin-statut="8"]').count()) === 0);
    check('satisfait : pas de bouton Supprimer', (await r.page.locator('button[data-besoin-del="8"]').count()) === 0);
    await ctx.close();

    /* 6) Fonction absente, ou aucun établissement : pas de carte, accueil normal */
    ctx = await openContext(browser, { profile: PROFILE, ben: BEN, etabs: [ETAB], besoinsStatus: 404 });
    r = await visit(ctx, '#/espace');
    check('fonction absente : pas de carte « Besoins »', r.text.indexOf('Besoins de financement') === -1);
    check('fonction absente : la carte « Mon établissement » reste affichée', r.text.indexOf('Mon établissement') !== -1);
    check('fonction absente : aucune erreur JavaScript', r.errors.length === 0, r.errors.join(' | '));
    await ctx.close();

    ctx = await openContext(browser, { profile: PROFILE, ben: BEN, etabs: [], besoins: [BESOIN] });
    r = await visit(ctx, '#/espace');
    check('sans établissement : pas de carte « Besoins »', r.text.indexOf('Besoins de financement') === -1);
    check('sans établissement : aucune erreur JavaScript', r.errors.length === 0, r.errors.join(' | '));
    await ctx.close();

    /* 7) Refus du serveur affiché */
    const refus = 'Le total des besoins de cet établissement ne peut pas dépasser 5000 USD (il reste 0 USD)';
    ctx = await openContext(browser, { profile: PROFILE, ben: BEN, etabs: [ETAB], besoins: [BESOIN], besoinErr: refus });
    r = await visit(ctx, '#/espace');
    await r.page.fill('#bes-obj-' + CODE, 'Trop cher');
    await r.page.fill('#bes-mt-' + CODE, '99999');
    await r.page.click('form[data-besoin-form="' + CODE + '"] button[type="submit"]');
    await r.page.waitForTimeout(800);
    const body = await r.page.locator('body').innerText().catch(() => '');
    check('refus : message du serveur affiché', body.indexOf('ne peut pas dépasser 5000 USD') !== -1, body.replace(/\s+/g, ' ').slice(0, 100));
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
