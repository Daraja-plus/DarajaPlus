/* Tableau de bord de l'Administrateur : cartes compactes et lisibles.
   Données simulées (aucun appel réel à Supabase). Vérifie, du petit téléphone à l'ordinateur :
   les chiffres affichés, le total des utilisateurs, la mise en avant des éléments à traiter,
   l'absence de défilement horizontal, des cartes d'indicateurs peu hautes et une page courte.
   Usage : python3 -m http.server 8765 (depuis le dossier DarajaPlus), puis  node tests/tableau_admin.js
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
const TAILLES = [['petit téléphone', 320, 700], ['téléphone', 390, 844], ['tablette', 768, 1024], ['ordinateur', 1366, 800]];

let failures = 0;
function check(label, ok, extra) {
  if (!ok) failures++;
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (extra ? '  [' + extra + ']' : ''));
}

(async () => {
  const browser = await chromium.launch();
  for (const [nom, largeur, hauteur] of TAILLES) {
    const context = await browser.newContext({ viewport: { width: largeur, height: hauteur } });
    await context.addInitScript(`try { localStorage.setItem('daraja.session.v1', JSON.stringify({ access_token: 't', refresh_token: 'r',
      expires_at: 4102444800, user: { id: '${USER_ID}', email: 'test@test.local' } })); } catch (e) {}`);
    await context.route(SB + '/**', async (route) => {
      const req = route.request();
      const p = new URL(req.url()).pathname;
      const reply = (body) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' });
      if (p === '/auth/v1/user') return reply({ id: USER_ID, email: 'test@test.local', aud: 'authenticated' });
      if (p === '/rest/v1/profiles') return reply([{ id: USER_ID, role: 'admin', status: 'active', prenom: 'Test', nom: 'admin', postnom: 'Essai', email: 'test@test.local',
        province: 'Kinshasa', localite_type: 'ville', localite_nom: 'Gombe', code: 'TST1', category: 'bb', requested_role: 'admin',
        validated_at: '2026-11-10T10:00:00Z', created_at: '2026-11-10T10:00:00Z' }]);
      if (p.endsWith('/rpc/admin_stats')) return reply(STATS);
      if (p.endsWith('/rpc/admin_utilisateurs_par_categorie')) return reply(REPARTITION);
      if (p.indexOf('/rest/v1/rpc/') === 0) return reply({});
      return reply([]);
    });
    const page = await context.newPage();
    const erreurs = [];
    page.on('pageerror', (e) => erreurs.push(e.message));
    await page.goto(BASE + '#/admin');
    await page.waitForSelector('#view .kpis', { timeout: 15000 });
    await page.waitForTimeout(500);
    const tag = nom + ' (' + largeur + ' px)';

    const m = await page.evaluate(() => {
      const hauteurs = Array.from(document.querySelectorAll('#view .kpi')).map((e) => Math.round(e.getBoundingClientRect().height));
      const texte = (s) => Array.from(document.querySelectorAll(s)).map((e) => e.textContent.replace(/\s+/g, ' ').trim());
      return {
        cartes: hauteurs.length, hmax: Math.max.apply(null, hauteurs),
        cases: document.querySelectorAll('#view .rep li').length,
        total: texte('#view .rep-total')[0] || '',
        titres: texte('#view .dash-title'),
        avertis: texte('#view .kpi-warn .kpi-lbl'),
        liens: Array.from(document.querySelectorAll('#view a.kpi')).map((a) => a.getAttribute('href')),
        images: Array.from(document.querySelectorAll('#view .kpi img, #view .rep img')).every((i) => i.complete && i.naturalWidth > 0),
        debordement: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        hautPage: document.documentElement.scrollHeight
      };
    });

    check(tag + ' : 16 cartes d’indicateurs', m.cartes === 16, m.cartes + ' carte(s)');
    check(tag + ' : 3 groupes titrés', m.titres.join('|') === 'Actions à traiter|Réseau|Activité', m.titres.join('|'));
    check(tag + ' : 9 cases de répartition, total 174', m.cases === 9 && /174/.test(m.total) && /Total/.test(m.total), m.cases + ' case(s) ; ' + m.total);
    check(tag + ' : seuls les éléments non nuls sont mis en avant', m.avertis.join('|') === 'Comptes à valider|Ponts à valider|Messages non lus|Visibilités à confirmer', m.avertis.join('|'));
    check(tag + ' : les cartes à traiter mènent à leur page', ['#/admin/comptes', '#/admin/ponts', '#/admin/resultats', '#/admin/messages', '#/admin/finances', '#/admin/contacts', '#/cite']
      .every((h) => m.liens.indexOf(h) !== -1), m.liens.join(' '));
    check(tag + ' : icônes chargées', m.images);
    check(tag + ' : pas de défilement horizontal', m.debordement <= 0, 'débordement ' + m.debordement + ' px');
    check(tag + ' : cartes peu hautes', m.hmax <= (largeur < 400 ? 130 : 110), 'plus haute : ' + m.hmax + ' px');
    if (largeur <= 400) check(tag + ' : page courte (ancienne version : 3 129 px)', m.hautPage <= 2300, m.hautPage + ' px');
    check(tag + ' : aucune erreur JavaScript', erreurs.length === 0, erreurs.join(' | '));
    if (OUT) await page.screenshot({ path: OUT + '/tableau-admin-' + largeur + '.png', fullPage: true });
    await context.close();
  }
  await browser.close();
  console.log(failures ? failures + ' vérification(s) en échec.' : 'Toutes les vérifications du tableau de bord sont passées.');
  process.exit(failures ? 1 : 0);
})();
