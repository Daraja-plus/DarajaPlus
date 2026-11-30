/* Test de la visibilité à 3 000 FC par mois, avec des réponses simulées (aucun appel réel à Supabase) :
   1) bénéficiaire : tarif mensuel et équivalent en dollars affichés ; durée en mois ; montant estimé qui suit la durée ;
      commande envoyée à request_visibility_months (et jamais à l'ancienne fonction en jours) ; anciennes commandes lisibles ;
   2) Agent : mêmes contrôles ;
   3) administrateur : un seul tarif mensuel, enregistré dans le réglage visibility_rate_fc_per_month ;
      tableau des commandes avec durée en mois ou en jours ;
   4) aucune page ne montre « undefined », « null » ou « NaN », et aucune erreur JavaScript.
   Usage :
     1) servir le dossier :  python3 -m http.server 8765   (depuis le dossier DarajaPlus)
     2) lancer le test   :  node tests/visibilite.js       (variable BASE pour une autre adresse)
   Prérequis : Playwright avec Chromium installé. */

const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const SB = 'https://nfcfwvrllacpvlcsoycp.supabase.co';
const BEN_ID = '22222222-2222-4222-8222-222222222222';
const AGENT_ID = '33333333-3333-4333-8333-333333333333';
const ADMIN_ID = '44444444-4444-4444-8444-444444444444';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
const BAD = /\b(undefined|null|NaN)\b/;

let failures = 0;
function check(label, ok, extra) {
  if (!ok) failures++;
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (extra ? '  [' + extra + ']' : ''));
}
const flat = (t) => String(t).replace(/\s+/g, ' ');

const SETTINGS = [
  { key: 'visibility_rate_fc_per_month', value: 3000 },
  { key: 'exchange_rate_fc_per_usd', value: 2300 },
  { key: 'payments_enabled', value: false }
];

function profile(role, id) {
  return { id: id, role: role, status: 'active', province: 'Kinshasa', localite_type: 'ville', localite_nom: 'Gombe',
    identifiant: 'DP-000001', prenom: 'Test', nom: role, email: role + '@test.local', phone: null, photo_path: null,
    created_at: '2026-11-12T08:00:00Z', zone_id: 1, host_id: null, agent_id: null, quartier_id: 1 };
}

function order(over) {
  return Object.assign({ id: 'o-1', owner_id: BEN_ID, beneficiary_id: 'b-1', category: 'bb', days: 60, rate_fc: 100, amount_fc: 6000,
    starts_on: '2026-11-29', ends_on: '2027-01-27', status: 'pending_payment', created_at: '2026-11-29T10:00:00Z', activated_at: null }, over || {});
}

/* state : { profile, ben, orders, rpc: [], writes: [] } */
async function openContext(browser, state, userId) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript((s) => {
    try { localStorage.setItem('daraja.session.v1', JSON.stringify(s)); } catch (e) { /* ignoré */ }
  }, { access_token: 'test-token', refresh_token: 'test-refresh', expires_at: 4102444800, user: { id: userId, email: 'test@test.local' } });

  await context.route(SB + '/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const reply = (body) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' });
    if (p === '/auth/v1/user') return reply({ id: userId, email: 'test@test.local', aud: 'authenticated' });
    if (p === '/rest/v1/profiles') return reply([state.profile]);
    if (p === '/rest/v1/beneficiaries') return reply(state.ben ? [state.ben] : []);
    if (p === '/rest/v1/visibility_orders') return reply(state.orders || []);
    if (p === '/rest/v1/payments') return reply([]);
    if (p === '/rest/v1/settings') {
      const key = (url.searchParams.get('key') || '').replace('eq.', '');
      if (req.method() !== 'GET') { state.writes.push({ method: req.method(), key: key, body: req.postData() }); return reply([]); }
      return reply(key ? SETTINGS.filter((s) => s.key === key) : SETTINGS);
    }
    if (p === '/rest/v1/notifications') return reply([]);
    if (p === '/rest/v1/rpc/request_visibility_months' || p === '/rest/v1/rpc/request_visibility') {
      state.rpc.push({ name: p.split('/').pop(), body: req.postData() });
      return reply({ order_id: 'o-2', amount_fc: 6000, months: 2, days: 60, category: 'bb' });
    }
    if (p.indexOf('/rest/v1/rpc/') === 0) return reply({});
    return reply([]);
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
  await page.waitForTimeout(300);
  const text = await page.locator('#view').innerText().catch(() => '');
  return { page, errors, text };
}

async function toastText(page) {
  await page.waitForSelector('#toasts > *', { timeout: 4000 }).catch(() => {});
  return flat(await page.locator('#toasts').innerText().catch(() => ''));
}

async function commandeEnMois(label, browser, state, userId, hash) {
  const ctx = await openContext(browser, state, userId);
  const r = await visit(ctx, hash);
  const t = flat(r.text);
  check(label + ' : tarif de 3 000 FC par mois', t.indexOf('3 000 FC par mois') !== -1, t.slice(0, 160));
  check(label + ' : équivalent indicatif en dollars (1,30 USD)', t.indexOf('1,30 USD') !== -1);
  check(label + ' : plus de tarif « par jour »', t.indexOf('par jour') === -1);
  check(label + ' : champ « Durée en mois », entre 1 et 12', (await r.page.locator('input[name=months]').count()) === 1
    && (await r.page.locator('input[name=months]').getAttribute('max')) === '12'
    && (await r.page.locator('input[name=months]').getAttribute('min')) === '1');
  check(label + ' : plus de champ en jours', (await r.page.locator('input[name=days]').count()) === 0);
  check(label + ' : montant de départ = 1 mois = 3 000 FC', flat(await r.page.locator('#vis-amount').innerText()) === '3 000 FC');
  await r.page.locator('input[name=months]').fill('2');
  check(label + ' : 2 mois = 6 000 FC', flat(await r.page.locator('#vis-amount').innerText()) === '6 000 FC');
  check(label + ' : ancienne commande de 30 jours lue « 1 mois »', t.indexOf('1 mois') !== -1);
  check(label + ' : ancienne commande de 45 jours lue « 45 jours »', t.indexOf('45 jours') !== -1);
  await r.page.locator('#f-vis [type=submit]').click();
  const msg = await toastText(r.page);
  check(label + ' : commande envoyée à request_visibility_months, une seule fois',
    state.rpc.length === 1 && state.rpc[0].name === 'request_visibility_months' && /"p_months":\s*2\b/.test(state.rpc[0].body), JSON.stringify(state.rpc));
  check(label + ' : message de confirmation avec le montant', msg.indexOf('6 000 FC') !== -1, msg);
  check(label + ' : aucune erreur JavaScript', r.errors.length === 0, r.errors.join(' | '));
  check(label + ' : aucun « undefined », « null » ou « NaN »', !BAD.test(r.text), (r.text.match(BAD) || [''])[0]);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    const orders = [order({ days: 30, amount_fc: 3000 }), order({ id: 'o-3', days: 45, rate_fc: 150, amount_fc: 6750 })];

    /* 1) Bénéficiaire */
    const ben = { id: 'b-1', user_id: BEN_ID, nom: 'Test', postnom: 'Demo', prenom: 'Bénéf', status: 'active', category: 'bb', code: 'AH1A1Bb1', agent_id: AGENT_ID };
    await commandeEnMois('bénéficiaire', browser, { profile: profile('beneficiary', BEN_ID), ben: ben, orders: orders, rpc: [], writes: [] }, BEN_ID, '#/espace/visibilite');

    /* 2) Agent */
    await commandeEnMois('Agent', browser, { profile: profile('agent', AGENT_ID), orders: orders.map((o) => Object.assign({}, o, { owner_id: AGENT_ID, beneficiary_id: null, category: 'agent' })), rpc: [], writes: [] }, AGENT_ID, '#/agent/visibilite');

    /* 3) Administrateur : configuration */
    const sa = { profile: profile('admin', ADMIN_ID), orders: [order({ days: 60 }), order({ id: 'o-3', days: 45, amount_fc: 6750 })], rpc: [], writes: [] };
    let ctx = await openContext(browser, sa, ADMIN_ID);
    let r = await visit(ctx, '#/admin/configuration');
    let t = flat(r.text);
    check('admin : carte « Tarif de visibilité (FC par mois) »', t.indexOf('Tarif de visibilité (FC par mois)') !== -1);
    check('admin : un seul champ de tarif, valeur actuelle 3 000', (await r.page.locator('#f-vis input').count()) === 1 && (await r.page.locator('#f-vis input[name=month]').inputValue()) === '3000');
    check('admin : plus de tarifs par catégorie ni « par jour »', t.indexOf('par jour') === -1 && (await r.page.locator('#f-vis input[name=ba]').count()) === 0);
    await r.page.locator('#f-vis input[name=month]').fill('3500');
    await r.page.locator('#f-vis [type=submit]').click();
    const msg = await toastText(r.page);
    const w = sa.writes.filter((x) => x.method === 'PATCH');
    check('admin : tarif enregistré dans visibility_rate_fc_per_month, une seule fois', w.length === 1 && w[0].key === 'visibility_rate_fc_per_month' && /"value":\s*3500\b/.test(w[0].body), JSON.stringify(sa.writes));
    check('admin : l’ancien réglage par jour n’est plus touché', sa.writes.every((x) => x.key !== 'visibility_rate_fc_per_day'));
    check('admin : message « Tarif enregistré. »', msg.indexOf('Tarif enregistré') !== -1, msg);
    check('admin configuration : aucune erreur JavaScript', r.errors.length === 0, r.errors.join(' | '));
    check('admin configuration : aucun « undefined », « null » ou « NaN »', !BAD.test(r.text), (r.text.match(BAD) || [''])[0]);
    await ctx.close();

    /* 4) Administrateur : commandes */
    ctx = await openContext(browser, sa, ADMIN_ID);
    r = await visit(ctx, '#/admin/finances');
    t = flat(r.text);
    check('admin finances : commande de 60 jours lue « 2 mois »', t.indexOf('2 mois') !== -1, t.slice(0, 200));
    check('admin finances : commande de 45 jours lue « 45 jours »', t.indexOf('45 jours') !== -1);
    check('admin finances : aucune erreur JavaScript', r.errors.length === 0, r.errors.join(' | '));
    check('admin finances : aucun « undefined », « null » ou « NaN »', !BAD.test(r.text), (r.text.match(BAD) || [''])[0]);
    await ctx.close();
  } finally {
    await browser.close();
  }
  console.log('\n' + (failures ? failures + ' contrôle(s) en échec' : 'Tous les contrôles sont réussis'));
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
