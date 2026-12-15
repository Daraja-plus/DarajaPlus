/* Espace Administrateur général : comptes, Hôtes, Agents, bénéficiaires, partenaires, ponts, résultats,
   offres, Carrefours, annonces, finances, messages, contacts, territoires, audit et configuration.
   Principe : le serveur (RPC et règles d’accès) contrôle chaque action ; cette interface la présente et la déclenche. */
(function () {
  var DP = window.DP;
  var esc = DP.ui.esc;
  var ui = DP.ui;
  var ROLE = ['admin'];

  var CAT = [['ba', 'Ba — Alpha'], ['bb', 'Bb — Bêta'], ['bg', 'Bg — Gamma']];
  var STATUS_BEN = [['draft', 'Brouillon'], ['incomplete', 'Incomplet'], ['to_verify', 'À vérifier'], ['active', 'Actif'], ['suspended', 'Suspendu'], ['archived', 'Archivé']];
  var STATUS_PROJ = [['draft', 'Brouillon'], ['incomplete', 'Incomplet'], ['to_verify', 'À vérifier'], ['ready', 'Prêt à présenter'], ['in_progress', 'En cours'], ['closed', 'Clôturé']];
  var STATUS_OFFER = [['draft', 'Brouillon'], ['pending_payment', 'En attente de paiement'], ['published', 'Publiée'], ['hidden', 'Masquée'], ['expired', 'Expirée']];
  var STATUS_CARREFOUR = [['draft', 'Brouillon'], ['open', 'Ouvert'], ['full', 'Complet'], ['running', 'En cours'], ['suspended', 'Suspendu'], ['closed', 'Clôturé']];
  var STATUS_VIS = { pending_payment: 'En attente de paiement', paid: 'Payée', active: 'Active', expired: 'Expirée', cancelled: 'Annulée' };
  var OFFER_TYPES = [
    ['programme_accompagnement', 'Programme d’accompagnement'], ['appel_projets', 'Appel à projets'],
    ['offre_financement', 'Offre de financement'], ['opportunite_investissement', 'Opportunité d’investissement']
  ];
  var OFFER_TYPE_LABEL = {};
  OFFER_TYPES.forEach(function (t) { OFFER_TYPE_LABEL[t[0]] = t[1]; });
  var RESULT_LABEL = { financement_accorde: 'Financement accordé', accompagnement_accepte: 'Accompagnement accepté' };
  var CONN_ACTIVE = ['approved_admin', 'consent_given', 'transmitted', 'under_study', 'complement_requested'];

  /* ---------- Outils ---------- */
  function act(root, sel, fn) {
    root.querySelectorAll(sel).forEach(function (b) {
      b.addEventListener('click', async function () {
        try { await fn(b); } catch (e) { ui.toast(ui.errMsg(e), 'bad'); }
      });
    });
  }
  function unique(a) { return Array.from(new Set((a || []).filter(Boolean))); }
  function inq(ids) { ids = unique(ids); return ids.length ? 'in.(' + ids.join(',') + ')' : null; }
  function byId(rows) { var m = {}; (rows || []).forEach(function (r) { m[r.id] = r; }); return m; }
  function pname(p) { return p ? DP.app.displayName(p) : '—'; }
  function bname(b) { return b ? ([b.prenom, b.nom].filter(Boolean).join(' ') || b.code || '—') : '—'; }
  /* Code d’un bénéficiaire : vide tant que le dossier est en brouillon (pas de catégorie validée). */
  function bcode(b) { return b && b.code ? b.code : '—'; }
  /* Nom d’un bénéficiaire ; à défaut, nom du compte lié (cas d’un brouillon sans nom saisi). */
  function benName(b, users) { var n = bname(b); return n !== '—' ? n : pname(users ? users[b.user_id] : null); }
  /* Statut d’un dossier : un brouillon attend la catégorie choisie par le bénéficiaire. */
  function benStatus(b) { return b.status === 'draft' ? '<span class="badge badge-warn">En attente de catégorie</span>' : ui.badge(b.status); }
  var BEN_STATUS_FILTER = STATUS_BEN.map(function (s) { return s[0] === 'draft' ? ['draft', 'En attente de catégorie'] : s; });
  function options(list, value, placeholder) {
    return (placeholder !== undefined ? '<option value="">' + esc(placeholder) + '</option>' : '') + list.map(function (o) {
      return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(value === null || value === undefined ? '' : value) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
    }).join('');
  }
  function pct(r) { return Math.round(Number(r || 0) * 100) + ' %'; }
  function refresh() { return DP.navigate(); }
  function short(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; }

  function filterBar(route, fields) {
    return '<form class="filters" data-route="' + esc(route) + '">' + fields.map(function (f) {
      return '<div class="field"><label for="flt-' + esc(f.name) + '">' + esc(f.label) + '</label>' +
        '<select class="input" id="flt-' + esc(f.name) + '" name="' + esc(f.name) + '">' + options(f.options, f.value) + '</select></div>';
    }).join('') + '<div class="field"><button class="btn btn-outline" type="submit">Filtrer</button></div></form>';
  }
  function bindFilters(el) {
    var f = el.querySelector('form.filters');
    if (!f) return;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var usp = new URLSearchParams();
      Array.prototype.forEach.call(f.elements, function (x) { if (x.name && x.value) usp.append(x.name, x.value); });
      var q = usp.toString();
      location.hash = f.dataset.route + (q ? '?' + q : '');
    });
  }

  function statusModal(title, current, list, save) {
    var m = ui.modal(title, '<form class="form" id="sm"><div class="field field-full"><label for="sm-s">Nouveau statut</label>' +
      '<select class="input" id="sm-s" name="status" required>' + options(list, current) + '</select></div>' +
      '<div class="form-actions"><button class="btn btn-primary" type="submit">Enregistrer</button></div></form>');
    ui.bindForm(m.el.querySelector('#sm'), async function (d) {
      await save(d.status);
      m.close();
      refresh();
      return 'Statut mis à jour.';
    }, null);
  }

  function reasonModal(title, label, okLabel, save) {
    var m = ui.modal(title, '<form class="form" id="rm">' +
      ui.field({ name: 'reason', label: label, type: 'textarea', rows: 3, required: true, full: true }) +
      '<div class="form-actions"><button class="btn btn-primary" type="submit">' + esc(okLabel) + '</button></div></form>');
    ui.bindForm(m.el.querySelector('#rm'), async function (d) {
      if (!d.reason) throw new Error('Le motif est obligatoire.');
      await save(d.reason);
      m.close();
      refresh();
      return 'Décision enregistrée.';
    }, null);
  }

  /* Données de référence : zones, quartiers, Hôtes, Agents actifs. */
  async function lookups() {
    var r = await Promise.all([
      DP.api.get('zones', { select: '*', order: 'id.asc' }),
      DP.api.get('quartiers', { select: '*', order: 'zone_id.asc,id.asc' }),
      DP.api.get('profiles', { select: 'id,role,status,zone_id,host_id,code,prenom,nom,email', role: 'eq.host', order: 'zone_id.asc' }),
      DP.api.get('profiles', { select: 'id,role,status,zone_id,host_id,code,prenom,nom,email,quartier_id', role: 'eq.agent', status: 'eq.active', order: 'code.asc' })
    ]);
    return { zones: r[0], quartiers: r[1], hosts: r[2], agents: r[3] };
  }


  /* Noms des profils liés à une liste d’identifiants (sans jointure PostgREST). */
  async function profilesFor(ids) {
    var q = inq(ids);
    return q ? byId(await DP.api.get('profiles', { select: 'id,role,status,code,prenom,nom,email,host_id,zone_id,quartier_id,identifiant', id: q })) : {};
  }
  async function beneficiariesFor(ids) {
    var q = inq(ids);
    return q ? byId(await DP.api.get('beneficiaries', { select: 'id,code,category,status,prenom,nom,agent_id,host_id', id: q })) : {};
  }

  /* ---------- Vue générale ---------- */
  /* Total des utilisateurs par catégorie : tous les comptes, sans exception ; chaque compte n’est compté qu’une fois.
     Grille compacte : une petite case par catégorie (icône, nombre, nom), le total en dernier. */
  function repartitionUtilisateurs(u) {
    var n = function (k) { return Number(u && u[k]) || 0; };
    var cases = [
      { label: 'Administrateur', value: n('administrateur'), ico: 'administrateur' },
      { label: 'Hôtes', value: n('hotes'), ico: 'hote' },
      { label: 'Agents', value: n('agents'), ico: 'agent' },
      { label: 'Bg (Gamma)', value: n('bg'), ico: 'bg' },
      { label: 'Bb (Bêta)', value: n('bb'), ico: 'bb' },
      { label: 'Ba (Alpha)', value: n('ba'), ico: 'ba' },
      { label: 'En attente d’affectation (à un agent ou parrain)', value: n('attente'), svg: 'user', wide: true },
      { label: 'Partenaires', value: n('partenaires'), ico: 'partenaire' }
    ];
    if (n('autres')) cases.push({ label: 'Autres (rôle non reconnu)', value: n('autres'), svg: 'info' });
    cases.push({ label: 'Total', value: n('total'), svg: 'people', total: true, wide: !!n('autres') });
    return '<ul class="rep">' + cases.map(function (c) {
      var image = c.ico ? ui.ico(c.ico, 28, '', 'rep-img') : '<span class="rep-chip">' + DP.icon(c.svg, 18) + '</span>';
      return '<li class="' + (c.total ? 'rep-total' : '') + (c.wide ? ' rep-wide' : '') + '">' + image +
        '<span class="rep-txt"><span class="rep-n">' + c.value + '</span><span class="rep-l">' + esc(c.label) + '</span></span></li>';
    }).join('') + '</ul>' +
      '<p class="small muted rep-note">Les comptes en attente de validation et les bénéficiaires pas encore affectés sont inclus.</p>';
  }

  async function renderOverview(el) {
    var r = await Promise.all([
      DP.api.rpc('admin_stats', {}),
      DP.api.rpc('admin_utilisateurs_par_categorie', {}).catch(function () { return null; })
    ]);
    var s = r[0];
    var repartition = r[1]
      ? repartitionUtilisateurs(r[1])
      : ui.alert('warn', 'Le total des utilisateurs par catégorie n’a pas pu être chargé. Rechargez la page dans un instant.');
    var avertir = function (v) { return v ? 'warn' : ''; };
    el.innerHTML = ui.header('Vue générale', 'Situation de la plateforme et actions à traiter.') +
      ui.card('Total utilisateurs par catégorie', repartition) +
      ui.kpiGroup('Actions à traiter', [
        { label: 'Comptes à valider', value: s.comptes_en_attente, hint: 'Inscriptions en attente', tone: avertir(s.comptes_en_attente), svg: 'user', href: '#/admin/comptes' },
        { label: 'Ponts à valider', value: s.ponts_a_valider, hint: 'Demandes de mise en relation', tone: avertir(s.ponts_a_valider), svg: 'deal', href: '#/admin/ponts' },
        { label: 'Résultats à valider', value: s.resultats_a_valider, hint: 'Déclarations de partenaires', tone: avertir(s.resultats_a_valider), svg: 'check', href: '#/admin/resultats' },
        { label: 'Messages non lus', value: s.messages_non_lus, hint: 'Messages des utilisateurs', tone: avertir(s.messages_non_lus), svg: 'mail', href: '#/admin/messages' },
        { label: 'Visibilités à confirmer', value: s.visibilites_a_payer, hint: 'En attente de paiement', tone: avertir(s.visibilites_a_payer), svg: 'eye', href: '#/admin/finances' },
        { label: 'Contacts', svg: 'people', href: '#/admin/contacts' }
      ], 3) +
      '<p class="small muted dash-note">Chaque notification de la plateforme arrive dans « Notifications ».</p>' +
      ui.kpiGroup('Réseau', [
        { label: 'Bénéficiaires Bg', value: s.bg, max: 500, hint: 'Gamma', ico: 'bg' },
        { label: 'Bénéficiaires Bb', value: s.bb, max: 1500, hint: 'Bêta', ico: 'bb' },
        { label: 'Bénéficiaires Ba', value: s.ba, max: 3000, hint: 'Alpha', ico: 'ba' },
        { label: 'Hôtes actifs', value: s.hotes_actifs, max: 5, ico: 'hote' },
        { label: 'Agents actifs', value: s.agents_actifs, max: 50, ico: 'agent' },
        { label: 'Partenaires actifs', value: s.partenaires_actifs, hint: s.partenaires_en_attente + ' en attente', ico: 'partenaire' }
      ], 3) +
      ui.kpiGroup('Activité', [
        { label: 'Ponts en cours', value: s.ponts_en_cours, hint: 'En traitement', svg: 'deal', href: '#/admin/ponts' },
        { label: 'Dossiers prêts', value: s.dossiers_prets, hint: 'Prêts à présenter', svg: 'folder', href: '#/admin/projets' },
        { label: 'Commissions simulées', value: ui.money(s.commissions_simulees_fc, 'FC'), hint: 'Simulation : aucune créance exigible', svg: 'coin', href: '#/admin/finances', wide: true },
        { label: 'Visiter la Cité 1 DarajaPlus', ico: 'cite', href: '#/cite', wide: true }
      ], 4);
    await DP.feed.mount(el);
  }

  /* ---------- Comptes ---------- */
  /* Confirmation après validation : la date et l’heure exactes sont relues en base. */
  async function confirmValidated(p) {
    var when = '', ident = '';
    try {
      var r = await DP.api.get('profiles', { select: 'validated_at,identifiant', id: 'eq.' + p.id });
      if (r[0] && r[0].validated_at) when = ' le ' + ui.dateTime(r[0].validated_at);
      if (r[0] && r[0].identifiant) ident = ' Identifiant : ' + r[0].identifiant + '.';
    } catch (e) { /* l’heure et l’identifiant restent facultatifs dans la confirmation */ }
    ui.toast('Compte de ' + pname(p) + ' validé' + when + '.' + ident + ' La personne est prévenue sur son compte.', 'ok');
  }

  /* Bouton « Message » : ouvre le fil de messages privés avec cette personne. */
  /* Remplacement du titulaire : proposé seulement si le compte occupe un poste (zone, quartier ou code). */
  function peutRemplacer(p) {
    if (p.status !== 'active' && p.status !== 'suspended') return false;
    if (p.role === 'host') return !!p.zone_id;
    if (p.role === 'agent') return !!p.quartier_id;
    if (p.role === 'beneficiary') return !!p.code;
    return false;
  }
  function libelleRemplacer(p) {
    return p.role === 'host' ? 'l’Hôte ' + pname(p) : p.role === 'agent' ? 'l’Agent ' + pname(p) : 'le bénéficiaire ' + pname(p);
  }
  function actionsForAccount(p) {
    var remplacer = peutRemplacer(p) ? ' <button class="btn btn-sm btn-outline" type="button" data-remplacer-compte="' + esc(p.id) + '">Remplacer</button>' : '';
    return actionsStatut(p) + remplacer + ' <a class="btn btn-sm btn-outline" href="#/admin/messages/' + esc(p.id) + '" aria-label="Envoyer un message privé à ' + esc(pname(p)) + '">Message</a>';
  }

  function actionsStatut(p) {
    if (p.status === 'pending' || p.status === 'rejected') {
      return '<button class="btn btn-sm btn-outline" type="button" data-review="' + esc(p.id) + '">Examiner</button> ' +
        '<button class="btn btn-sm btn-primary" type="button" data-quick-approve="' + esc(p.id) + '">Valider</button>';
    }
    if (p.status === 'active') {
      return '<button class="btn btn-sm btn-danger" type="button" data-revoke="' + esc(p.id) + '">Révoquer</button> ' +
        '<button class="btn btn-sm btn-orange" type="button" data-suspend="' + esc(p.id) + '">Suspendre</button>';
    }
    if (p.status === 'suspended') return '<button class="btn btn-sm btn-outline" type="button" data-reactivate="' + esc(p.id) + '">Réactiver</button>';
    return '—';
  }

  /* Message écrit à tous les comptes actifs : il arrive dans leurs notifications (et sur leur téléphone si l’alerte est activée). */
  function openMessageActifs() {
    var m = ui.modal('Écrire aux comptes actifs',
      '<form class="form" id="ma">' +
      ui.field({ name: 'title', label: 'Titre', required: true, full: true, hint: '120 caractères au maximum.' }) +
      ui.field({ name: 'body', label: 'Message', type: 'textarea', rows: 5, required: true, full: true, hint: '1000 caractères au maximum.' }) +
      '<p class="small muted">Destinataires : tous les comptes actifs (bénéficiaires, Agents, Hôtes, partenaires). Votre compte n’est pas inclus.</p>' +
      '<div class="form-actions"><button class="btn btn-primary" type="submit">Envoyer</button></div></form>');
    ui.bindForm(m.el.querySelector('#ma'), async function (d) {
      var titre = String(d.title || '').trim();
      var texte = String(d.body || '').trim();
      if (!titre || !texte) throw new Error('Le titre et le message sont obligatoires.');
      if (!(await ui.confirm('Envoyer ce message à tous les comptes actifs ? Il arrive dans leurs notifications, et sur leur téléphone si l’alerte est activée. L’envoi ne peut pas être annulé.', 'Envoyer'))) return false;
      var n = await DP.api.rpc('admin_ecrire_aux_actifs', { p_title: titre, p_body: texte });
      m.close();
      ui.toast('Message envoyé à ' + n + ' compte' + (n > 1 ? 's' : '') + ' actif' + (n > 1 ? 's' : '') + '.', 'ok');
      return false;
    });
  }

  /* Présence : une personne est « en ligne » si son application a signalé une activité il y a moins de 5 minutes. */
  var SEUIL_EN_LIGNE_MS = 5 * 60 * 1000;
  function depuisTexte(ms) {
    var min = Math.floor(ms / 60000);
    if (min < 60) return 'il y a ' + Math.max(min, 1) + ' min';
    var h = Math.floor(min / 60);
    if (h < 24) return 'il y a ' + h + ' h';
    return 'il y a ' + Math.floor(h / 24) + ' j';
  }
  function presenceHtml(pr) {
    if (!pr || !pr.last_seen_at) return '<span class="small muted">Jamais connecté</span>';
    var ecart = Date.now() - new Date(pr.last_seen_at).getTime();
    if (ecart < SEUIL_EN_LIGNE_MS) return '<span class="badge badge-ok">En ligne</span>';
    return '<span class="small muted">Hors ligne · vu ' + esc(depuisTexte(ecart)) + '</span>';
  }
  /* Les identifiants sont envoyés par lots de 100 : des adresses trop longues sont refusées. */
  async function parLots(ids, lire) {
    var resultat = [];
    for (var i = 0; i < ids.length; i += 100) {
      resultat = resultat.concat(await lire(ids.slice(i, i + 100)));
    }
    return resultat;
  }
  /* Comptes actifs (hors administrateur) dont la présence date de moins de 5 minutes. */
  async function comptesEnLigne() {
    var seuil = new Date(Date.now() - SEUIL_EN_LIGNE_MS).toISOString();
    var pres = await DP.api.get('presences', { select: 'profile_id', last_seen_at: 'gte.' + seuil, limit: 1000 });
    var ids = pres.map(function (x) { return x.profile_id; });
    if (!ids.length) return [];
    var comptes = await parLots(ids, function (lot) {
      return DP.api.get('profiles', { select: '*', id: 'in.(' + lot.join(',') + ')', status: 'eq.active', role: 'neq.admin', limit: 1000 });
    });
    return comptes.sort(function (a, b) { return String(a.prenom || '').localeCompare(String(b.prenom || ''), 'fr'); });
  }
  /* Dernière activité de chaque compte affiché, indexée par identifiant. */
  async function presencesPour(ids) {
    var map = {};
    var pres = await parLots(ids, function (lot) {
      return DP.api.get('presences', { select: 'profile_id,last_seen_at', profile_id: 'in.(' + lot.join(',') + ')', limit: 1000 });
    });
    pres.forEach(function (x) { map[x.profile_id] = x; });
    return map;
  }

  /* Recherche d’un utilisateur : nom, identifiant, code, e-mail ou téléphone, tous statuts confondus.
     Chaque mot doit correspondre à l’un de ces champs ; les caractères spéciaux sont retirés. */
  function termesRecherche(q) {
    return String(q || '').replace(/[,()*"\\%_]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 3).map(function (t) { return t.slice(0, 40); });
  }
  function rechercherComptes(termes) {
    var groupes = termes.map(function (t) {
      return 'or(prenom.ilike.*' + t + '*,nom.ilike.*' + t + '*,identifiant.ilike.*' + t + '*,code.ilike.*' + t + '*,email.ilike.*' + t + '*,phone.ilike.*' + t + '*)';
    });
    return DP.api.get('profiles', { select: '*', role: 'neq.admin', and: '(' + groupes.join(',') + ')', order: 'created_at.desc', limit: 100 });
  }

  async function renderAccounts(el, ctx) {
    var filter = (ctx.query && ctx.query.get('statut')) || 'pending';
    var q = String((ctx.query && ctx.query.get('q')) || '').trim();
    var termes = termesRecherche(q);
    var enLigne = await comptesEnLigne();
    var tabs = [['pending', 'En attente'], ['active', 'Actifs'], ['online', 'En ligne (' + enLigne.length + ')'], ['suspended', 'Suspendus'], ['rejected', 'Refusés']];
    var rows = termes.length ? await rechercherComptes(termes) : filter === 'online' ? enLigne : await DP.api.get('profiles', { select: '*', status: 'eq.' + filter, role: 'neq.admin', order: 'created_at.desc', limit: 500 });
    var presences = await presencesPour(rows.map(function (p) { return p.id; }));
    var map = byId(rows);
    var lk = await lookups();
    var recherche = ui.card(null, '<form class="form" id="recherche-comptes" role="search">' +
      '<div class="field field-full"><label for="q-comptes">Rechercher un utilisateur</label>' +
      '<input id="q-comptes" name="q" class="input" type="search" value="' + esc(q) + '" autocomplete="off" placeholder="Nom, identifiant (DP-000010), code (AH1A1Bg1), e-mail ou téléphone"></div>' +
      '<div class="form-actions"><button class="btn btn-primary" type="submit">Rechercher</button>' +
      (q ? ' <a class="btn btn-outline" href="#/admin/comptes">Effacer</a>' : '') + '</div></form>');
    el.innerHTML = ui.header('Comptes à valider', 'Chaque inscription est validée ou refusée par l’Administrateur général. Un refus exige un motif, visible par la personne.') +
      recherche +
      (termes.length ? ui.alert('info', '<strong>' + rows.length + ' compte(s)</strong> trouvé(s) pour « ' + esc(q) + ' », tous statuts confondus.' +
        (rows.length >= 100 ? ' Seuls les 100 premiers sont affichés : précisez la recherche.' : '')) :
      '<div class="tabs" role="tablist">' + tabs.map(function (t) {
        return '<a class="tab' + (t[0] === filter ? ' active' : '') + '" href="#/admin/comptes?statut=' + t[0] + '">' + esc(t[1]) + '</a>';
      }).join('') + '</div>') +
      (!termes.length && filter === 'active' ? ui.card(null, '<div class="btn-row"><button class="btn btn-primary" type="button" data-ecrire-actifs>Écrire aux comptes actifs</button></div>' +
        '<p class="small muted">Le message arrive dans les notifications de chaque compte actif, avec une alerte sur téléphone si elle est activée. Votre compte n’est pas inclus.</p>') : '') +
      ui.card(null, ui.table([
        { label: 'Nom', render: function (p) { return '<strong>' + esc(pname(p)) + '</strong>' + (p.identifiant ? ' <span class="small muted">' + esc(p.identifiant) + '</span>' : '') + (p.code ? '<div class="small muted">' + esc(p.code) + '</div>' : ''); } },
        { label: 'Rôle', render: function (p) { return '<span class="cell-ico">' + ui.roleChip(p.role, p.category, 22) + '</span>'; } },
        { label: 'E-mail', render: function (p) { return esc(p.email || '—'); } },
        { label: 'Téléphone', render: function (p) { return esc(p.phone || '—'); } },
        { label: 'Inscrit le', render: function (p) { return ui.date(p.created_at); } },
        { label: 'Statut', render: function (p) { return p.status === 'active' ? '<span class="badge badge-ok">Validé</span>' : ui.badge(p.status); } },
        { label: 'Présence', render: function (p) { return presenceHtml(presences[p.id]); } },
        { label: 'Validé le', render: function (p) { return p.validated_at ? ui.dateTime(p.validated_at) : '—'; } },
        { label: 'Motif de refus', render: function (p) { return esc(short(p.rejection_reason, 80) || '—'); } },
        { label: 'Action', cls: 'actions', render: actionsForAccount }
      ], rows, termes.length ? 'Aucun compte ne correspond à cette recherche.' : filter === 'online' ? 'Personne n’est en ligne pour le moment.' : 'Aucun compte dans cette catégorie.'));

    act(el, '[data-review]', function (b) { return openReview(map[b.dataset.review], lk); });
    act(el, '[data-remplacer-compte]', function (b) {
      var p = map[b.dataset.remplacerCompte];
      return openRemplacer(p.role, p.id, libelleRemplacer(p));
    });
    var formRecherche = el.querySelector('#recherche-comptes');
    if (formRecherche) formRecherche.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = String(formRecherche.querySelector('input[name=q]').value || '').trim();
      location.hash = '#/admin/comptes' + (v ? '?q=' + encodeURIComponent(v) : '');
    });
    act(el, '[data-ecrire-actifs]', function () { openMessageActifs(); });
    act(el, '[data-quick-approve]', async function (b) {
      var p = map[b.dataset.quickApprove];
      /* Hôte et Agent : l'affectation (zone, Hôte) doit être choisie avant validation, la fenêtre s'ouvre.
         Bénéficiaire (Agent facultatif) et partenaire : validation directe au clic. */
      if (p.role === 'host' || p.role === 'agent') {
        ui.toast('Choisissez l’affectation de cette personne dans la fenêtre qui s’ouvre, puis cliquez sur « Valider le compte ».', 'ok');
        return openReview(p, lk);
      }
      await DP.api.rpc('admin_review_account', { p_profile: p.id, p_decision: 'approve', p_reason: null, p_zone: null, p_host: null, p_agent: null, p_category: null, p_sponsor: null, p_quartier: null });
      await confirmValidated(p);
      location.hash = '#/admin/comptes?statut=active';
      refresh();
    });
    act(el, '[data-suspend]', async function (b) {
      var p = map[b.dataset.suspend];
      if (!(await ui.confirm('Suspendre le compte de ' + pname(p) + ' ? La personne ne pourra plus accéder à la plateforme jusqu’à réactivation.', 'Suspendre'))) return;
      await DP.api.rpc('admin_review_account', { p_profile: p.id, p_decision: 'suspend', p_reason: null });
      ui.toast('Compte suspendu.', 'ok');
      refresh();
    });
    act(el, '[data-reactivate]', async function (b) {
      await DP.api.rpc('admin_review_account', { p_profile: b.dataset.reactivate, p_decision: 'reactivate', p_reason: null });
      ui.toast('Compte réactivé.', 'ok');
      refresh();
    });
    /* Révoquer un compte validé : il passe dans « Refusés », avec un motif visible par la personne. */
    act(el, '[data-revoke]', function (b) {
      var p = map[b.dataset.revoke];
      return reasonModal('Révoquer le compte de ' + pname(p), 'Motif de la révocation (obligatoire, visible par la personne)', 'Révoquer', function (reason) {
        return DP.api.rpc('admin_review_account', { p_profile: p.id, p_decision: 'reject', p_reason: reason });
      });
    });
  }

  /* Fenêtre de validation : les champs dépendent du rôle demandé. */
  async function openReview(p, lk) {
    if (!p) return;
    var partner = null;
    if (p.role === 'partner') partner = (await DP.api.get('partners', { select: '*', profile_id: 'eq.' + p.id }))[0] || null;
    var zmap = byId(lk.zones);
    function zoneName(id) { return zmap[id] ? zmap[id].name : '—'; }

    var info = '<dl class="kv"><dt>Nom</dt><dd>' + esc(pname(p)) + '</dd>' +
      '<dt>Rôle demandé</dt><dd>' + esc(DP.labels.role[p.role]) + '</dd>' +
      '<dt>E-mail</dt><dd>' + esc(p.email || '—') + '</dd>' +
      '<dt>Téléphone</dt><dd>' + esc(p.phone || '—') + '</dd>' +
      (p.role === 'beneficiary' ? '<dt>Identifiant</dt><dd>' + esc(p.identifiant || 'Attribué à la validation') + '</dd>' +
        '<dt>Catégorie souhaitée</dt><dd>' + esc(p.wish_category ? DP.labels.category[p.wish_category] : 'Non indiquée') + '</dd>' : '') +
      (partner ? '<dt>Organisation</dt><dd>' + esc(partner.legal_name) + '</dd>' +
        '<dt>Catégorie</dt><dd>' + esc(DP.labels.partnerCategory[partner.category] || partner.category) + '</dd>' +
        '<dt>Zones</dt><dd>' + esc(partner.geography || '—') + '</dd>' +
        '<dt>Secteurs</dt><dd>' + esc(partner.sectors || '—') + '</dd>' +
        '<dt>Présentation</dt><dd>' + esc(partner.description || '—') + '</dd>' +
        '<dt>Tickets indicatifs</dt><dd>' + esc(partner.ticket_min ? ui.money(partner.ticket_min, 'USD') : '—') + ' à ' + esc(partner.ticket_max ? ui.money(partner.ticket_max, 'USD') : '—') + '</dd>' : '') +
      '</dl>';

    var body = '';
    if (p.role === 'host') {
      var taken = lk.hosts.filter(function (h) { return h.zone_id && (h.status === 'active' || h.status === 'suspended'); }).map(function (h) { return h.zone_id; });
      var free = lk.zones.filter(function (z) { return taken.indexOf(z.id) === -1; }).map(function (z) { return [z.id, z.name]; });
      body = ui.field({ name: 'zone', label: 'Zone attribuée', type: 'select', options: free, placeholder: 'Choisir une zone', required: true, dataType: 'nullable',
        hint: free.length ? 'Une seule Hôte par zone. Seules les zones libres sont proposées.' : 'Toutes les zones ont déjà un Hôte.' });
    } else if (p.role === 'agent') {
      var hosts = lk.hosts.filter(function (h) { return h.status === 'active'; }).map(function (h) {
        return [h.id, zoneName(h.zone_id) + ' — ' + pname(h) + ' (' + (h.code || '') + ')'];
      });
      body = ui.field({ name: 'host', label: 'Hôte encadrant', type: 'select', options: hosts, placeholder: 'Choisir un Hôte actif', required: true, dataType: 'nullable',
        hint: 'Un Hôte encadre au maximum 10 Agents. Le quartier de l’Agent est attribué automatiquement dans la zone de l’Hôte.' });
    } else if (p.role === 'beneficiary') {
      /* Pas de catégorie ni de parrain ici : le bénéficiaire choisit sa catégorie dans son espace après validation. */
      body = ui.alert('info', '<strong>Après validation</strong>, le bénéficiaire reçoit son identifiant et choisit lui-même sa catégorie dans son espace. ' +
        'Vous pouvez aussi lui affecter un Agent maintenant ou plus tard.') +
        ui.field({ name: 'agent', label: 'Agent (facultatif : l’affectation peut se faire plus tard)', type: 'select', options: lk.agents.map(function (a) {
          return [a.id, pname(a) + ' (' + (a.code || '') + ') — ' + zoneName(a.zone_id)];
        }), placeholder: 'Aucun Agent pour le moment', dataType: 'nullable',
          hint: 'Le quartier suit automatiquement l’Agent choisi.' });
    } else {
      body = '<p class="small muted">Compte partenaire : vérifiez l’organisation puis validez. La décision de financement reste au partenaire.</p>';
    }

    /* Sans Hôte actif, un Agent ne peut pas être rattaché : on le dit clairement. */
    if (p.role === 'agent' && !lk.hosts.some(function (h) { return h.status === 'active'; })) {
      body = ui.alert('warn', '<strong>Aucun Hôte actif pour le moment.</strong> Un Agent est rattaché à un Hôte : validez d’abord l’Hôte de sa zone.') + body;
    }

    var reason = ui.field({ name: 'reason', label: 'Motif (obligatoire en cas de refus)', type: 'textarea', rows: 3, full: true });
    var m = ui.modal('Examiner le compte', info + '<form class="form" id="rv">' + body + reason + '</form>',
      '<button type="button" class="btn btn-outline" data-decision="reject">Refuser</button> ' +
      '<button type="button" class="btn btn-primary" data-decision="approve">Valider le compte</button>');
    var form = m.el.querySelector('#rv');
    var F = form.elements;

    act(m.el, '[data-decision]', async function (btn) {
      var d = ui.formData(form);
      if (btn.dataset.decision === 'reject') {
        if (!d.reason) throw new Error('Un motif de refus est obligatoire.');
        if (!(await ui.confirm('Refuser ce compte ? Le motif sera visible par la personne.', 'Refuser'))) return;
        await DP.api.rpc('admin_review_account', { p_profile: p.id, p_decision: 'reject', p_reason: d.reason });
        m.close();
        ui.toast('Compte refusé.', 'ok');
        refresh();
        return;
      }
      var payload = { p_profile: p.id, p_decision: 'approve', p_reason: null, p_zone: null, p_host: null, p_agent: null, p_category: null, p_sponsor: null };
      if (p.role === 'host') {
        if (!d.zone) throw new Error('Choisissez la zone de cet Hôte.');
        payload.p_zone = Number(d.zone);
      } else if (p.role === 'agent') {
        if (!d.host) throw new Error('Choisissez l’Hôte encadrant.');
        payload.p_host = d.host;
      } else if (p.role === 'beneficiary') {
        /* Agent facultatif ; catégorie et parrain toujours null (choisis par le bénéficiaire après validation). */
        payload.p_agent = d.agent || null;
      }
      await DP.api.rpc('admin_review_account', payload);
      m.close();
      await confirmValidated(p);
      location.hash = '#/admin/comptes?statut=active';
      refresh();
    });
  }

  /* ---------- Hôtes et zones ---------- */
  async function renderHosts(el) {
    var r = await Promise.all([
      DP.api.get('zones', { select: '*', order: 'id.asc' }),
      DP.api.get('profiles', { select: '*', role: 'eq.host', order: 'zone_id.asc' }),
      DP.api.get('profiles', { select: 'id,host_id,status', role: 'eq.agent' })
    ]);
    var zones = r[0], hosts = r[1], agents = r[2];
    var hmap = byId(hosts);
    var rows = zones.map(function (z) {
      var h = hosts.find(function (x) { return x.zone_id === z.id && x.status !== 'rejected'; }) || null;
      var n = h ? agents.filter(function (a) { return a.host_id === h.id; }).length : 0;
      return { zone: z, host: h, agents: n };
    });
    el.innerHTML = ui.header('Hôtes et zones', 'Cinq zones, un Hôte par zone, jusqu’à 10 Agents par Hôte. La répartition des 26 provinces entre les cinq Hôtes reste à finaliser.') +
      ui.alert('warn', '<strong>Décision en attente :</strong> le partage des 26 provinces entre les cinq Hôtes n’est pas encore arrêté. Les zones ci-dessous sont celles de la Cité d’entreprise.') +
      ui.card(null, ui.table([
        { label: 'Zone', render: function (r) { return '<strong>' + esc(r.zone.name) + '</strong><div class="small muted">Zone ' + r.zone.id + '</div>'; } },
        { label: 'Hôte', render: function (r) { return r.host ? esc(pname(r.host)) + '<div class="small muted">' + esc(r.host.code || '') + '</div>' : '<span class="muted">Aucun Hôte</span>'; } },
        { label: 'Statut', render: function (r) { return r.host ? ui.badge(r.host.status) : '—'; } },
        { label: 'Agents', cls: 'num', render: function (r) { return r.agents + ' / 10'; } },
        { label: 'Action', cls: 'actions', render: function (r) {
          if (!r.host) return '<a class="btn btn-sm btn-outline" href="#/admin/comptes">Voir les comptes</a>';
          return (r.host.status === 'active'
            ? '<button class="btn btn-sm btn-outline" type="button" data-suspend="' + esc(r.host.id) + '">Suspendre</button>'
            : (r.host.status === 'suspended' ? '<button class="btn btn-sm btn-outline" type="button" data-reactivate="' + esc(r.host.id) + '">Réactiver</button>' : '—'));
        } }
      ], rows, 'Aucune zone.'));
    act(el, '[data-suspend]', async function (b) {
      var h = hmap[b.dataset.suspend];
      if (!(await ui.confirm('Suspendre l’Hôte ' + pname(h) + ' ?', 'Suspendre'))) return;
      await DP.api.rpc('admin_review_account', { p_profile: h.id, p_decision: 'suspend', p_reason: null });
      ui.toast('Hôte suspendu.', 'ok');
      refresh();
    });
    act(el, '[data-reactivate]', async function (b) {
      await DP.api.rpc('admin_review_account', { p_profile: b.dataset.reactivate, p_decision: 'reactivate', p_reason: null });
      ui.toast('Hôte réactivé.', 'ok');
      refresh();
    });
  }

  /* ---------- Agents ---------- */
  async function renderAgents(el) {
    var r = await Promise.all([
      DP.api.get('profiles', { select: '*', role: 'eq.agent', order: 'code.asc' }),
      DP.api.get('profiles', { select: 'id,role,code,prenom,nom,status', role: 'eq.host' }),
      DP.api.get('zones', { select: '*' }),
      DP.api.get('quartiers', { select: '*' }),
      DP.api.get('beneficiaries', { select: 'agent_id,category', status: 'neq.archived' })
    ]);
    var agents = r[0], hosts = byId(r[1]), zones = byId(r[2]), quart = byId(r[3]), bens = r[4];
    var counts = {};
    bens.forEach(function (b) {
      /* Un brouillon (sans Agent ou sans catégorie) n’est compté nulle part. */
      if (!b.agent_id || !b.category) return;
      var c = counts[b.agent_id] || (counts[b.agent_id] = { bg: 0, bb: 0, ba: 0 });
      if (c[b.category] !== undefined) c[b.category]++;
    });
    var map = byId(agents);
    el.innerHTML = ui.header('Agents', 'Un Agent gère au maximum 100 bénéficiaires : 10 Bg, 30 Bb et 60 Ba.') +
      ui.card(null, ui.table([
        { label: 'Agent', render: function (a) { return '<strong>' + esc(pname(a)) + '</strong><div class="small muted">' + esc(a.code || '') + ' · ' + esc(a.email || '') + '</div>'; } },
        { label: 'Hôte', render: function (a) { return esc(hosts[a.host_id] ? pname(hosts[a.host_id]) : '—'); } },
        { label: 'Zone', render: function (a) { return esc(zones[a.zone_id] ? zones[a.zone_id].name : '—'); } },
        { label: 'Quartier', render: function (a) { return esc(quart[a.quartier_id] ? quart[a.quartier_id].name : '—'); } },
        { label: 'Bénéficiaires', render: function (a) {
          var c = counts[a.id] || { bg: 0, bb: 0, ba: 0 };
          return 'Bg ' + c.bg + '/10 · Bb ' + c.bb + '/30 · Ba ' + c.ba + '/60';
        } },
        { label: 'Statut', render: function (a) { return ui.badge(a.status); } },
        { label: 'Action', cls: 'actions', render: function (a) {
          if (a.status === 'active') return '<button class="btn btn-sm btn-outline" type="button" data-suspend="' + esc(a.id) + '">Suspendre</button>';
          if (a.status === 'suspended') return '<button class="btn btn-sm btn-outline" type="button" data-reactivate="' + esc(a.id) + '">Réactiver</button>';
          return '<a class="btn btn-sm btn-outline" href="#/admin/comptes">Examiner</a>';
        } }
      ], agents, 'Aucun Agent pour le moment.'));
    act(el, '[data-suspend]', async function (b) {
      var a = map[b.dataset.suspend];
      if (!(await ui.confirm('Suspendre l’Agent ' + pname(a) + ' ? Ses bénéficiaires restent rattachés à lui.', 'Suspendre'))) return;
      await DP.api.rpc('admin_review_account', { p_profile: a.id, p_decision: 'suspend', p_reason: null });
      ui.toast('Agent suspendu.', 'ok');
      refresh();
    });
    act(el, '[data-reactivate]', async function (b) {
      await DP.api.rpc('admin_review_account', { p_profile: b.dataset.reactivate, p_decision: 'reactivate', p_reason: null });
      ui.toast('Agent réactivé.', 'ok');
      refresh();
    });
  }

  /* ---------- Bénéficiaires ---------- */
  async function renderBeneficiaries(el, ctx) {
    var cat = (ctx.query && ctx.query.get('categorie')) || '';
    var st = (ctx.query && ctx.query.get('statut')) || '';
    var params = { select: '*', order: 'created_at.desc', limit: 1000 };
    if (cat) params.category = 'eq.' + cat;
    if (st) params.status = 'eq.' + st;
    var rows = await DP.api.get('beneficiaries', params);
    /* Agents, Hôtes et comptes liés (identifiant) : une seule requête de profils. */
    var pr = await profilesFor(rows.map(function (b) { return b.agent_id; })
      .concat(rows.map(function (b) { return b.host_id; }), rows.map(function (b) { return b.user_id; })));
    var map = byId(rows);
    el.innerHTML = ui.header('Bénéficiaires', rows.length + ' bénéficiaire(s) affiché(s). Création par les Agents ; activation par l’Hôte ou l’Administrateur.') +
      ui.card(null, filterBar('#/admin/beneficiaires', [
        { name: 'categorie', label: 'Catégorie', value: cat, options: [['', 'Toutes']].concat(CAT) },
        { name: 'statut', label: 'Statut', value: st, options: [['', 'Tous']].concat(BEN_STATUS_FILTER) }
      ]) + ui.table([
        { label: 'Code', render: function (b) { return '<strong>' + esc(bcode(b)) + '</strong>'; } },
        { label: 'Identifiant', render: function (b) { return esc((pr[b.user_id] || {}).identifiant || '—'); } },
        { label: 'Bénéficiaire', render: function (b) { return esc(benName(b, pr)); } },
        { label: 'Catégorie', render: function (b) { return ui.categoryBadge(b.category); } },
        { label: 'Agent', render: function (b) { return esc(pname(pr[b.agent_id])); } },
        { label: 'Hôte', render: function (b) { return esc(pname(pr[b.host_id])); } },
        { label: 'Statut', render: function (b) { return benStatus(b); } },
        { label: 'Action', cls: 'actions', render: function (b) {
          /* Un brouillon sans Agent peut recevoir un Agent ; le bouton disparaît ensuite. */
          var assign = b.status === 'draft' && b.user_id ? '<button class="btn btn-sm btn-primary" type="button" data-assign="' + esc(b.user_id) + '">Affecter un Agent</button> ' : '';
          return assign + '<button class="btn btn-sm btn-outline" type="button" data-status="' + esc(b.id) + '">Statut</button>';
        } }
      ], rows, 'Aucun bénéficiaire ne correspond à ces filtres.'));
    bindFilters(el);
    act(el, '[data-status]', function (b) {
      var x = map[b.dataset.status];
      statusModal('Statut de ' + (x.code || benName(x, pr)), x.status, STATUS_BEN, function (status) {
        return DP.api.update('beneficiaries', { id: 'eq.' + x.id }, { status: status });
      });
    });
    act(el, '[data-assign]', function (b) { return openAssignAgent(b.dataset.assign); });
  }

  /* Affectation d’un Agent à un bénéficiaire en brouillon (catégorie non encore choisie). Le serveur contrôle la règle. */
  async function openAssignAgent(userId) {
    var lk = await lookups();
    var zmap = byId(lk.zones);
    var m = ui.modal('Affecter un Agent',
      '<p class="small muted">Le bénéficiaire reste en attente de catégorie : il la choisit dans son espace après validation.</p>' +
      (lk.agents.length ? '' : ui.alert('warn', '<strong>Aucun Agent actif pour le moment.</strong> Validez d’abord un Agent.')) +
      '<form class="form" id="as">' +
      ui.field({ name: 'agent', label: 'Agent de rattachement', type: 'select', options: lk.agents.map(function (a) {
        return [a.id, pname(a) + ' (' + (a.code || '') + ') — ' + (zmap[a.zone_id] ? zmap[a.zone_id].name : '—')];
      }), placeholder: 'Choisir un Agent actif', required: true, dataType: 'nullable',
        hint: 'Le bénéficiaire prend automatiquement le quartier de l’Agent.' }) +
      '<div class="form-actions"><button class="btn btn-primary" type="submit">Affecter</button></div></form>');
    var form = m.el.querySelector('#as');
    ui.bindForm(form, async function (d) {
      if (!d.agent) throw new Error('Choisissez un Agent.');
      await DP.api.rpc('admin_assign_agent', { p_profile: userId, p_agent: d.agent });
      m.close();
      refresh();
      return 'Agent affecté.';
    }, null);
  }

  /* Remplacement du titulaire d’un poste (Hôte, Agent ou bénéficiaire) : le nouveau titulaire reprend le même poste.
     Le serveur contrôle les règles (compte actif, même rôle, pas de poste déjà occupé). */
  async function openRemplacer(role, posteId, libelle) {
    var r = await DP.api.get('profiles', { select: 'id,prenom,nom,email,code,identifiant,status,zone_id,quartier_id', role: 'eq.' + role, status: 'eq.active', order: 'nom.asc', limit: 500 });
    var libres = r.filter(function (p) {
      if (p.id === posteId) return false;
      if (role === 'host') return !p.zone_id && !p.code;
      if (role === 'agent') return !p.quartier_id && !p.code;
      return true;
    });
    var titre = { host: 'Hôte', agent: 'Agent', beneficiary: 'bénéficiaire' }[role];
    var quoi = { host: 'la zone et les codes', agent: 'le quartier, les codes et les bénéficiaires', beneficiary: 'la fiche, la catégorie, le code, l’Agent et les projets' }[role];
    var m = ui.modal('Remplacer ' + libelle,
      '<p class="small muted">Le nouveau titulaire reprend le même poste : ' + quoi + ' restent. L’ancien compte est suspendu.</p>' +
      (libres.length ? '' : ui.alert('warn', '<strong>Aucun compte disponible.</strong> Le nouveau titulaire doit être un compte actif du même rôle, sans poste déjà occupé.')) +
      '<form class="form" id="rp">' +
      ui.field({ name: 'nouveau', label: 'Nouveau ' + titre, type: 'select', options: libres.map(function (p) {
        return [p.id, pname(p) + (p.code ? ' (' + p.code + ')' : '') + (p.identifiant ? ' — ' + p.identifiant : '')];
      }), placeholder: 'Choisir un compte actif', required: true, dataType: 'nullable' }) +
      '<div class="form-actions"><button class="btn btn-primary" type="submit">Remplacer</button></div></form>');
    var form = m.el.querySelector('#rp');
    ui.bindForm(form, async function (d) {
      if (!d.nouveau) throw new Error('Choisissez le nouveau titulaire.');
      await DP.api.rpc('admin_remplacer_titulaire', { p_poste: posteId, p_nouveau: d.nouveau });
      m.close();
      refresh();
      return 'Titulaire remplacé. L’ancien compte est suspendu.';
    }, null);
  }

  /* ---------- Partenaires ---------- */
  async function renderPartners(el) {
    var partners = await DP.api.get('partners', { select: '*', order: 'created_at.desc' });
    var prof = await profilesFor(partners.map(function (p) { return p.profile_id; }));
    el.innerHTML = ui.header('Partenaires', partners.length + ' partenaire(s) sur 100 possibles. Une validation n’implique aucun engagement de financement.') +
      ui.card(null, ui.table([
        { label: 'Organisation', render: function (p) { return '<strong>' + esc(p.legal_name) + '</strong><div class="small muted">' + esc(p.representative || '') + '</div>'; } },
        { label: 'Catégorie', render: function (p) { return esc(DP.labels.partnerCategory[p.category] || p.category); } },
        { label: 'Contact', render: function (p) { return esc(p.contact_email || '—') + '<div class="small muted">' + esc(p.phone || '') + '</div>'; } },
        { label: 'Zones / secteurs', render: function (p) { return esc(short(p.geography, 40) || '—') + '<div class="small muted">' + esc(short(p.sectors, 60) || '') + '</div>'; } },
        { label: 'Tickets (USD)', cls: 'num', render: function (p) { return (p.ticket_min ? ui.money(p.ticket_min, 'USD') : '—') + ' à ' + (p.ticket_max ? ui.money(p.ticket_max, 'USD') : '—'); } },
        { label: 'Statut', render: function (p) { return ui.badge((prof[p.profile_id] || {}).status); } },
        { label: 'Action', cls: 'actions', render: function (p) {
          var s = (prof[p.profile_id] || {}).status;
          if (s === 'active') return '<button class="btn btn-sm btn-outline" type="button" data-suspend="' + esc(p.profile_id) + '">Suspendre</button>';
          if (s === 'suspended') return '<button class="btn btn-sm btn-outline" type="button" data-reactivate="' + esc(p.profile_id) + '">Réactiver</button>';
          return '<a class="btn btn-sm btn-outline" href="#/admin/comptes">Examiner</a>';
        } }
      ], partners, 'Aucun partenaire pour le moment.'));
    act(el, '[data-suspend]', async function (b) {
      if (!(await ui.confirm('Suspendre ce partenaire ? Il ne pourra plus consulter les dossiers.', 'Suspendre'))) return;
      await DP.api.rpc('admin_review_account', { p_profile: b.dataset.suspend, p_decision: 'suspend', p_reason: null });
      ui.toast('Partenaire suspendu.', 'ok');
      refresh();
    });
    act(el, '[data-reactivate]', async function (b) {
      await DP.api.rpc('admin_review_account', { p_profile: b.dataset.reactivate, p_decision: 'reactivate', p_reason: null });
      ui.toast('Partenaire réactivé.', 'ok');
      refresh();
    });
  }

  /* ---------- Projets et besoins ---------- */
  async function renderProjects(el, ctx) {
    var st = (ctx.query && ctx.query.get('statut')) || '';
    var params = { select: '*', order: 'created_at.desc', limit: 500 };
    if (st) params.status = 'eq.' + st;
    var rows = await DP.api.get('projects', params);
    var bens = await beneficiariesFor(rows.map(function (p) { return p.beneficiary_id; }));
    var map = byId(rows);
    el.innerHTML = ui.header('Projets et besoins', 'Un dossier devient « Prêt à présenter » après contrôle de l’équipe ; seul ce statut permet une demande de mise en relation.') +
      ui.card(null, filterBar('#/admin/projets', [{ name: 'statut', label: 'Statut', value: st, options: [['', 'Tous']].concat(STATUS_PROJ) }]) +
        ui.table([
          { label: 'Projet', render: function (p) { return '<strong>' + esc(p.title) + '</strong><div class="small muted">' + esc(p.sector || '') + '</div>'; } },
          { label: 'Porteur', render: function (p) { if (!p.beneficiary_id) return esc('Projet d’un agent'); var b = bens[p.beneficiary_id]; return esc(b ? bcode(b) + ' — ' + bname(b) : '—'); } },
          { label: 'Montant', cls: 'num', render: function (p) { return ui.money(p.amount, p.currency); } },
          { label: 'Statut', render: function (p) { return ui.badge(p.status); } },
          { label: 'Créé le', render: function (p) { return ui.date(p.created_at); } },
          { label: 'Action', cls: 'actions', render: function (p) { return '<button class="btn btn-sm btn-outline" type="button" data-status="' + esc(p.id) + '">Statut</button>'; } }
        ], rows, 'Aucun projet ne correspond à ces filtres.'));
    bindFilters(el);
    act(el, '[data-status]', function (b) {
      var p = map[b.dataset.status];
      statusModal('Statut du projet', p.status, STATUS_PROJ, function (status) {
        return DP.api.update('projects', { id: 'eq.' + p.id }, { status: status });
      });
    });
  }

  /* ---------- Ponts (mises en relation) ---------- */
  async function renderPonts(el, ctx) {
    var st = (ctx.query && ctx.query.get('statut')) || '';
    var params = { select: '*', order: 'created_at.desc', limit: 500 };
    if (st) params.status = 'eq.' + st;
    var rows = await DP.api.get('connection_requests', params);
    var projects = byId(await DP.api.get('projects', { select: 'id,title,beneficiary_id,amount,currency', id: inq(rows.map(function (c) { return c.project_id; })) || 'is.null' }));
    var bens = await beneficiariesFor(Object.keys(projects).map(function (k) { return projects[k].beneficiary_id; }));
    var partners = byId(await DP.api.get('partners', { select: 'id,legal_name,category', id: inq(rows.map(function (c) { return c.partner_id; })) || 'is.null' }));
    var map = byId(rows);
    el.innerHTML = ui.header('Ponts — mises en relation', 'Vous êtes le seul à mettre en relation : vous choisissez le projet et le partenaire. Ensuite le bénéficiaire donne son consentement, puis le partenaire étudie le dossier et garde la décision finale. Les demandes encore en attente de l’ancien circuit se valident dans le tableau.') +
      '<p><button class="btn btn-primary" type="button" data-nouvelle>Mettre en relation</button></p>' +
      ui.card(null, filterBar('#/admin/ponts', [{ name: 'statut', label: 'Statut', value: st, options: [['', 'Tous']].concat(Object.keys(DP.labels.status).filter(function (k) {
        return ['requested', 'refused_admin', 'approved_admin', 'consent_given', 'transmitted', 'under_study', 'complement_requested', 'accepted', 'refused', 'closed', 'cancelled'].indexOf(k) !== -1;
      }).map(function (k) { return [k, DP.labels.status[k]]; })) }]) +
        ui.table([
          { label: 'Projet', render: function (c) { var p = projects[c.project_id]; return '<strong>' + esc(p ? p.title : '—') + '</strong><div class="small muted">' + esc(p ? ui.money(p.amount, p.currency) : '') + '</div>'; } },
          { label: 'Bénéficiaire', render: function (c) { var p = projects[c.project_id]; var b = p ? bens[p.beneficiary_id] : null; return esc(bcode(b)); } },
          { label: 'Partenaire', render: function (c) { var x = partners[c.partner_id]; return esc(x ? x.legal_name : '—') + (x ? '<div class="small muted">' + esc(DP.labels.partnerCategory[x.category] || '') + '</div>' : ''); } },
          { label: 'Motif', render: function (c) { return esc(short(c.motive, 120)); } },
          { label: 'Statut', render: function (c) { return ui.badge(c.status) + (c.admin_reason ? '<div class="small muted">' + esc(short(c.admin_reason, 80)) + '</div>' : ''); } },
          { label: 'Demandé le', render: function (c) { return ui.dateTime(c.created_at); } },
          { label: 'Action', cls: 'actions', render: function (c) {
            if (c.status !== 'requested') return '<span class="small muted">' + (CONN_ACTIVE.indexOf(c.status) !== -1 ? 'En cours' : '—') + '</span>';
            return '<button class="btn btn-sm btn-primary" type="button" data-approve="' + esc(c.id) + '">Valider</button> ' +
              '<button class="btn btn-sm btn-outline" type="button" data-refuse="' + esc(c.id) + '">Refuser</button>';
          } }
        ], rows, 'Aucune demande de mise en relation pour le moment.'));
    bindFilters(el);
    act(el, '[data-nouvelle]', function () { nouvelleMiseEnRelation(); });
    act(el, '[data-approve]', async function (b) {
      if (!(await ui.confirm('Valider cette demande ? Le bénéficiaire sera invité à donner son consentement avant tout partage de pièces.', 'Valider'))) return;
      await DP.api.rpc('admin_review_connection', { p_connection: b.dataset.approve, p_approve: true, p_reason: null });
      ui.toast('Demande validée.', 'ok');
      refresh();
    });
    act(el, '[data-refuse]', function (b) {
      reasonModal('Refuser la demande', 'Motif du refus (obligatoire, visible par le partenaire)', 'Refuser', function (reason) {
        return DP.api.rpc('admin_review_connection', { p_connection: b.dataset.refuse, p_approve: false, p_reason: reason });
      });
    });
  }

  /* Mise en relation créée par l'administrateur : projet « prêt » avec bénéficiaire, partenaire actif, motif. */
  async function nouvelleMiseEnRelation() {
    var r = await Promise.all([
      DP.api.get('projects', { select: 'id,title,amount,currency', status: 'eq.ready', beneficiary_id: 'not.is.null', order: 'created_at.desc', limit: 500 }),
      DP.api.get('partners', { select: 'id,legal_name,profile_id', order: 'legal_name.asc', limit: 500 }),
      DP.api.get('profiles', { select: 'id', role: 'eq.partner', status: 'eq.active', limit: 500 })
    ]);
    var projets = Array.isArray(r[0]) ? r[0] : [];
    var actifs = {};
    (Array.isArray(r[2]) ? r[2] : []).forEach(function (p) { actifs[p.id] = true; });
    var partenaires = (Array.isArray(r[1]) ? r[1] : []).filter(function (x) { return actifs[x.profile_id]; });
    if (!projets.length) { ui.toast('Aucun projet « prêt à présenter » rattaché à un bénéficiaire.', 'bad'); return; }
    if (!partenaires.length) { ui.toast('Aucun partenaire actif.', 'bad'); return; }
    var m = ui.modal('Mettre en relation', '<form class="form" id="mer">' +
      ui.field({ name: 'project_id', label: 'Projet', type: 'select', required: true, placeholder: 'Choisir un projet', dataType: 'nullable',
        options: projets.map(function (p) { return [p.id, p.title + ' — ' + ui.money(p.amount, p.currency)]; }) }) +
      ui.field({ name: 'partner_id', label: 'Partenaire', type: 'select', required: true, placeholder: 'Choisir un partenaire', dataType: 'nullable',
        options: partenaires.map(function (x) { return [x.id, x.legal_name]; }) }) +
      ui.field({ name: 'motive', label: 'Motif de la mise en relation', type: 'textarea', rows: 3, required: true, full: true,
        hint: 'Au moins 20 caractères. Visible par le partenaire.' }) +
      '<div class="form-actions"><button class="btn btn-primary" type="submit">Mettre en relation</button></div></form>');
    ui.bindForm(m.el.querySelector('#mer'), async function (d) {
      await DP.api.rpc('admin_mettre_en_relation', { p_project: d.project_id, p_partner: d.partner_id, p_motive: d.motive });
      m.close();
      refresh();
      return 'Mise en relation créée. Le bénéficiaire est invité à donner son consentement.';
    }, null);
  }

  /* ---------- Résultats déclarés ---------- */
  async function renderResults(el) {
    var rows = await DP.api.get('funding_outcomes', { select: '*', order: 'declared_at.desc', limit: 500 });
    var conns = byId(await DP.api.get('connection_requests', { select: 'id,project_id,partner_id', id: inq(rows.map(function (o) { return o.connection_id; })) || 'is.null' }));
    var projects = byId(await DP.api.get('projects', { select: 'id,title', id: inq(Object.keys(conns).map(function (k) { return conns[k].project_id; })) || 'is.null' }));
    var partners = byId(await DP.api.get('partners', { select: 'id,legal_name', id: inq(Object.keys(conns).map(function (k) { return conns[k].partner_id; })) || 'is.null' }));
    var comm = {};
    (await DP.api.get('commission_entries', { select: '*', outcome_id: inq(rows.map(function (o) { return o.id; })) || 'is.null' })).forEach(function (c) { comm[c.outcome_id] = c; });
    var map = byId(rows);
    el.innerHTML = ui.header('Résultats déclarés', 'Valider un résultat crée une simulation de commission. Aucune créance n’est exigible : le déclenchement, le payeur et la base de calcul restent à contractualiser.') +
      ui.card(null, ui.table([
        { label: 'Résultat', render: function (o) { return '<strong>' + esc(RESULT_LABEL[o.result_type] || o.result_type) + '</strong><div class="small muted">' + ui.date(o.outcome_date) + '</div>'; } },
        { label: 'Montant', cls: 'num', render: function (o) { return o.amount ? ui.money(o.amount, o.currency) : '—'; } },
        { label: 'Projet', render: function (o) { var c = conns[o.connection_id]; return esc(c && projects[c.project_id] ? projects[c.project_id].title : '—'); } },
        { label: 'Partenaire', render: function (o) { var c = conns[o.connection_id]; return esc(c && partners[c.partner_id] ? partners[c.partner_id].legal_name : '—'); } },
        { label: 'Preuve', render: function (o) { return esc(o.proof_ref || '—'); } },
        { label: 'Validé', render: function (o) { return o.validated ? ui.badge('validated') : ui.badge('pending'); } },
        { label: 'Commission simulée', render: function (o) {
          var c = comm[o.id];
          if (!c) return '<span class="muted">—</span>';
          return ui.money(c.amount_total, c.currency) + '<div class="small muted">DarajaPlus ' + ui.money(c.amount_darajaplus, c.currency) + ' · Hôte ' + ui.money(c.amount_host, c.currency) + ' · Agent ' + ui.money(c.amount_agent, c.currency) + '</div>';
        } },
        { label: 'Action', cls: 'actions', render: function (o) {
          return o.validated
            ? '<button class="btn btn-sm btn-outline" type="button" data-validate="' + esc(o.id) + '" data-value="false">Annuler</button>'
            : '<button class="btn btn-sm btn-primary" type="button" data-validate="' + esc(o.id) + '" data-value="true">Valider</button>';
        } }
      ], rows, 'Aucun résultat déclaré pour le moment.'));
    act(el, '[data-validate]', async function (b) {
      var o = map[b.dataset.validate];
      var value = b.dataset.value === 'true';
      if (value && !(await ui.confirm('Valider ce résultat ? Une simulation de commission sera créée (non exigible).', 'Valider'))) return;
      await DP.api.rpc('admin_validate_outcome', { p_outcome: o.id, p_validate: value });
      ui.toast(value ? 'Résultat validé.' : 'Validation annulée.', 'ok');
      refresh();
    });
  }

  /* ---------- Offres ---------- */
  async function renderOffers(el, ctx) {
    var st = (ctx.query && ctx.query.get('statut')) || '';
    var params = { select: '*', order: 'created_at.desc', limit: 500 };
    if (st) params.status = 'eq.' + st;
    var rows = await DP.api.get('offers', params);
    var partners = byId(await DP.api.get('partners', { select: 'id,legal_name', id: inq(rows.map(function (o) { return o.partner_id; })) || 'is.null' }));
    var authors = await profilesFor(rows.filter(function (o) { return o.author_kind === 'agent'; }).map(function (o) { return o.author_id; }));
    var map = byId(rows);
    var zmap = byId(await DP.api.get('zones', { select: '*', order: 'id.asc' }));
    var qmap = byId(await DP.api.get('quartiers', { select: 'id,name,zone_id', order: 'id.asc' }));
    var vues = await DP.vues.compter('offre');
    el.innerHTML = ui.header('Offres et opportunités', 'Programmes, appels à projets, offres de financement. Les publications des Agents au-delà du quota mensuel passent en attente de paiement.') +
      ui.card(null, filterBar('#/admin/offres', [{ name: 'statut', label: 'Statut', value: st, options: [['', 'Tous']].concat(STATUS_OFFER) }]) +
        ui.table([
          { label: 'Titre', render: function (o) { return '<strong>' + esc(o.title) + '</strong><div class="small muted">' + esc(short(o.description, 80)) + '</div>'; } },
          { label: 'Publié par', render: function (o) {
            if (o.author_kind === 'partner') return esc(partners[o.partner_id] ? partners[o.partner_id].legal_name : 'Partenaire');
            return 'Agent ' + esc(authors[o.author_id] ? authors[o.author_id].code || '' : '');
          } },
          { label: 'Type', render: function (o) { return esc(OFFER_TYPE_LABEL[o.offer_type] || o.offer_type || '—'); } },
          { label: 'Cible', render: function (o) {
            var cat = o.target_category === 'all' || !o.target_category ? 'Toutes' : ui.categoryBadge(o.target_category);
            return cat + (o.audience && o.audience !== 'all' ? '<div class="small muted">' + esc(portee(o, zmap, qmap)) + '</div>' : '');
          } },
          { label: 'Montant', cls: 'num', render: function (o) { return o.amount_min || o.amount_max ? ui.money(o.amount_min, o.currency) + ' à ' + ui.money(o.amount_max, o.currency) : '—'; } },
          { label: 'Échéance', render: function (o) { return ui.date(o.deadline); } },
          { label: 'Statut', render: function (o) { return ui.badge(o.status); } },
          { label: 'Vues', cls: 'num', render: function (o) { return DP.vues.cellule(vues, o.id, o.views_for_author, 'data-vues-off'); } },
          { label: 'Action', cls: 'actions', render: function (o) { return '<button class="btn btn-sm btn-outline" type="button" data-status="' + esc(o.id) + '">Statut</button>'; } }
        ], rows, 'Aucune offre ne correspond à ces filtres.'));
    bindFilters(el);
    act(el, '[data-vues-off]', async function (b) {
      await DP.api.update('offers', { id: 'eq.' + b.dataset.vuesOff }, { views_for_author: b.dataset.to === 'true' });
      ui.toast('Réglage enregistré.', 'ok');
      refresh();
    });
    act(el, '[data-status]', function (b) {
      var o = map[b.dataset.status];
      statusModal('Statut de l’offre', o.status, STATUS_OFFER, function (status) {
        return DP.api.update('offers', { id: 'eq.' + o.id }, { status: status });
      });
    });
  }

  /* ---------- Carrefours ---------- */
  async function renderCarrefours(el) {
    var r = await Promise.all([
      DP.api.get('carrefours', { select: '*', order: 'created_at.desc' }),
      DP.api.get('zones', { select: '*' }),
      DP.api.get('carrefour_members', { select: 'carrefour_id,status' })
    ]);
    var rows = r[0], zones = byId(r[1]), members = r[2];
    var orgs = await profilesFor(rows.map(function (c) { return c.organizer_id; }));
    var map = byId(rows);
    el.innerHTML = ui.header('Carrefours', 'Mécanisme de contribution mutuelle. DarajaPlus n’encaisse ni ne distribue les fonds ; les règles de cotisation, de rotation et de sortie restent à définir avant lancement.') +
      ui.alert('warn', '<strong>À définir avant lancement :</strong> règles de cotisation, rotation, retards, sorties et sécurisation des fonds.') +
      ui.card(null, ui.table([
        { label: 'Carrefour', render: function (c) { return '<strong>' + esc(c.name) + '</strong><div class="small muted">' + esc(short(c.objective, 70)) + '</div>'; } },
        { label: 'Organisateur', render: function (c) { return esc(pname(orgs[c.organizer_id])); } },
        { label: 'Zone', render: function (c) { return esc(zones[c.zone_id] ? zones[c.zone_id].name : '—'); } },
        { label: 'Cotisation', cls: 'num', render: function (c) { return ui.money(c.contribution_amount, c.currency) + '<div class="small muted">' + esc(c.frequency) + '</div>'; } },
        { label: 'Membres', cls: 'num', render: function (c) {
          var acc = members.filter(function (m) { return m.carrefour_id === c.id && m.status === 'accepted'; }).length;
          return acc + ' / ' + c.max_members;
        } },
        { label: 'Statut', render: function (c) { return ui.badge(c.status); } },
        { label: 'Action', cls: 'actions', render: function (c) {
          return '<button class="btn btn-sm btn-outline" type="button" data-members="' + esc(c.id) + '">Membres</button> ' +
            '<button class="btn btn-sm btn-outline" type="button" data-status="' + esc(c.id) + '">Statut</button>';
        } }
      ], rows, 'Aucun Carrefour créé pour le moment.'));
    act(el, '[data-status]', function (b) {
      var c = map[b.dataset.status];
      statusModal('Statut du Carrefour', c.status, STATUS_CARREFOUR, function (status) {
        return DP.api.update('carrefours', { id: 'eq.' + c.id }, { status: status });
      });
    });
    act(el, '[data-members]', async function (b) {
      var c = map[b.dataset.members];
      var list = await DP.api.get('carrefour_members', { select: '*', carrefour_id: 'eq.' + c.id, order: 'requested_at.asc' });
      var bens = await beneficiariesFor(list.map(function (m) { return m.beneficiary_id; }));
      var body = list.length ? ui.table([
        { label: 'Bénéficiaire', render: function (m) { var x = bens[m.beneficiary_id]; return esc(x ? bcode(x) + ' — ' + benName(x, null) : '—'); } },
        { label: 'Statut', render: function (m) { return ui.badge(m.status); } },
        { label: 'Action', cls: 'actions', render: function (m) {
          if (m.status === 'accepted' || m.status === 'refused') return '—';
          return '<button class="btn btn-sm btn-primary" type="button" data-accept="' + esc(m.beneficiary_id) + '">Accepter</button> ' +
            '<button class="btn btn-sm btn-outline" type="button" data-refuse-m="' + esc(m.beneficiary_id) + '">Refuser</button>';
        } }
      ], list) : ui.empty('Aucune demande d’adhésion.');
      var mm = ui.modal('Membres — ' + c.name, body + '<p class="small muted">Règles : ' + esc(c.rules || 'à définir') + '</p>', '');
      var setMember = function (benId, status) {
        return DP.api.update('carrefour_members', { carrefour_id: 'eq.' + c.id, beneficiary_id: 'eq.' + benId },
          { status: status, decided_at: new Date().toISOString(), decided_by: DP.api.uid });
      };
      act(mm.el, '[data-accept]', async function (x) {
        await setMember(x.dataset.accept, 'accepted');
        mm.close(); ui.toast('Adhésion acceptée.', 'ok'); refresh();
      });
      act(mm.el, '[data-refuse-m]', async function (x) {
        await setMember(x.dataset.refuseM, 'refused');
        mm.close(); ui.toast('Adhésion refusée.', 'ok'); refresh();
      });
    });
  }

  /* ---------- Portée des publications ---------- */
  var RUE_COURTE = { R1: 'R1 (Gamma)', R2: 'R2 (Bêta)', R3: 'R3 (Alpha)' };
  /* Destinataire d'une publication : zone, quartier, rue d'un quartier, bénéficiaires d'un Agent ou toute la plateforme. */
  function portee(p, zmap, qmap) {
    var q = qmap[p.quartier_id] ? qmap[p.quartier_id].name : '';
    if (p.audience === 'zone') return 'Zone ' + (zmap[p.zone_id] ? zmap[p.zone_id].name : '');
    if (p.audience === 'quartier') return 'Quartier ' + q;
    if (p.audience === 'rue') return 'Rue ' + (RUE_COURTE[p.rue] || '') + ' · ' + q;
    if (p.audience === 'agent_beneficiaries') return 'Bénéficiaires d’un Agent';
    return 'Toute la plateforme';
  }

  /* ---------- Annonces ---------- */
  async function renderAnnouncements(el) {
    var r = await Promise.all([
      DP.api.get('announcements', { select: '*', order: 'created_at.desc', limit: 200 }),
      DP.api.get('zones', { select: '*', order: 'id.asc' }),
      DP.api.get('profiles', { select: 'id,code,prenom,nom,email', role: 'eq.agent', status: 'eq.active', order: 'code.asc' }),
      DP.api.get('quartiers', { select: 'id,name,zone_id', order: 'id.asc' }),
      DP.vues.compter('annonce')
    ]);
    var rows = r[0], zones = r[1], agents = r[2], quartiers = r[3], vues = r[4];
    var zmap = byId(zones), qmap = byId(quartiers);
    el.innerHTML = ui.header('Annonces', 'Messages diffusés à toute la plateforme, à une zone, à un quartier, à une rue d’un quartier, ou aux bénéficiaires d’un Agent.') +
      '<div class="grid-2">' +
      ui.card('Nouvelle annonce', '<form class="form" id="f-ann">' +
        ui.field({ name: 'title', label: 'Titre', required: true, full: true }) +
        ui.field({ name: 'body', label: 'Message', type: 'textarea', rows: 4, required: true, full: true }) +
        ui.field({ name: 'audience', label: 'Destinataires', type: 'select', required: true, options: [['all', 'Toute la plateforme'], ['zone', 'Une zone'], ['quartier', 'Un quartier'], ['rue', 'Une rue d’un quartier'], ['agent_beneficiaries', 'Les bénéficiaires d’un Agent']] }) +
        ui.field({ name: 'zone_id', label: 'Zone (si « Une zone »)', type: 'select', placeholder: 'Choisir', dataType: 'nullable', options: zones.map(function (z) { return [z.id, z.name]; }) }) +
        ui.field({ name: 'quartier_id', label: 'Quartier (si « Un quartier » ou « Une rue »)', type: 'select', placeholder: 'Choisir', dataType: 'nullable', options: quartiers.map(function (q) { return [q.id, q.name + ' — ' + (zmap[q.zone_id] ? zmap[q.zone_id].name : '')]; }) }) +
        ui.field({ name: 'rue', label: 'Rue (si « Une rue d’un quartier »)', type: 'select', placeholder: 'Choisir', dataType: 'nullable', options: [['R1', DP.labels.rue.R1], ['R2', DP.labels.rue.R2], ['R3', DP.labels.rue.R3]] }) +
        ui.field({ name: 'agent_id', label: 'Agent (si « Bénéficiaires d’un Agent »)', type: 'select', placeholder: 'Choisir', dataType: 'nullable', options: agents.map(function (a) { return [a.id, (a.code || '') + ' — ' + pname(a)]; }) }) +
        DP.photo.html({ mode: 'form', compact: true, label: 'Photo (facultatif — JPG, PNG ou WebP, 3 Mo maximum)' }) +
        '<div class="form-actions"><button class="btn btn-primary" type="submit">Publier</button></div></form>') +
      ui.card('Annonces publiées', ui.table([
        { label: 'Annonce', render: function (a) { return DP.photo.picture('annonces', a.photo_path, 'Photo de l’annonce', 'ann-thumb') + '<strong>' + esc(a.title) + '</strong><div class="small muted">' + esc(short(a.body, 100)) + '</div>'; } },
        { label: 'Destinataires', render: function (a) { return esc(portee(a, zmap, qmap)); } },
        { label: 'Date', render: function (a) { return ui.date(a.created_at); } },
        { label: 'Statut', render: function (a) { return ui.badge(a.status === 'visible' ? 'published' : 'hidden'); } },
        { label: 'Vues', cls: 'num', render: function (a) { return DP.vues.cellule(vues, a.id, a.views_for_author, 'data-vues-ann'); } },
        { label: 'Action', cls: 'actions', render: function (a) {
          return '<button class="btn btn-sm btn-outline" type="button" data-toggle="' + esc(a.id) + '" data-to="' + (a.status === 'visible' ? 'hidden' : 'visible') + '">' +
            (a.status === 'visible' ? 'Masquer' : 'Afficher') + '</button>';
        } }
      ], rows, 'Aucune annonce pour le moment.')) + '</div>';
    DP.photo.hydrate(el);

    var photo = DP.photo.bind(el.querySelector('#f-ann'), { mode: 'form' });
    ui.bindForm(el.querySelector('#f-ann'), async function (d) {
      if (d.audience === 'zone' && !d.zone_id) throw new Error('Choisissez la zone destinataire.');
      if (d.audience === 'agent_beneficiaries' && !d.agent_id) throw new Error('Choisissez l’Agent destinataire.');
      if ((d.audience === 'quartier' || d.audience === 'rue') && !d.quartier_id) throw new Error('Choisissez le quartier destinataire.');
      if (d.audience === 'rue' && !d.rue) throw new Error('Choisissez la rue (R1, R2 ou R3).');
      await DP.photo.sendWith(photo, 'annonces', 'annonce-', function (chemin) {
        return DP.api.insert('announcements', {
          author_id: DP.api.uid, audience: d.audience, title: d.title, body: d.body, status: 'visible',
          zone_id: d.audience === 'zone' ? Number(d.zone_id) : null,
          agent_id: d.audience === 'agent_beneficiaries' ? d.agent_id : null,
          quartier_id: (d.audience === 'quartier' || d.audience === 'rue') ? Number(d.quartier_id) : null,
          rue: d.audience === 'rue' ? d.rue : null,
          photo_path: chemin
        });
      });
      refresh();
      return 'Annonce publiée.';
    });
    act(el, '[data-vues-ann]', async function (b) {
      await DP.api.update('announcements', { id: 'eq.' + b.dataset.vuesAnn }, { views_for_author: b.dataset.to === 'true' });
      ui.toast('Réglage enregistré.', 'ok');
      refresh();
    });
    act(el, '[data-toggle]', async function (b) {
      await DP.api.update('announcements', { id: 'eq.' + b.dataset.toggle }, { status: b.dataset.to });
      ui.toast('Annonce mise à jour.', 'ok');
      refresh();
    });
  }

  /* ---------- Finances et visibilité ---------- */
  async function renderFinances(el) {
    var r = await Promise.all([
      DP.api.get('visibility_orders', { select: '*', order: 'created_at.desc', limit: 300 }),
      DP.api.get('payments', { select: '*', order: 'created_at.desc', limit: 300 }),
      DP.api.get('commission_entries', { select: '*', order: 'created_at.desc', limit: 300 }),
      DP.api.get('settings', { select: 'value', key: 'eq.payments_enabled' })
    ]);
    var orders = r[0], payments = r[1], commissions = r[2];
    var paymentsOn = r[3][0] ? r[3][0].value === true : false;
    var pay = {};
    payments.forEach(function (p) { pay[p.order_id] = p; });
    var owners = await profilesFor(orders.map(function (o) { return o.owner_id; }));
    var bens = await beneficiariesFor(orders.map(function (o) { return o.beneficiary_id; }));
    var sumFc = commissions.filter(function (c) { return c.currency === 'FC'; }).reduce(function (s, c) { return s + Number(c.amount_total || 0); }, 0);
    var sumUsd = commissions.filter(function (c) { return c.currency === 'USD'; }).reduce(function (s, c) { return s + Number(c.amount_total || 0); }, 0);
    var map = byId(orders);

    el.innerHTML = ui.header('Finances et visibilité', 'Commandes de visibilité, paiements et commissions simulées.',
        '<button class="btn btn-outline" type="button" data-refresh-vis>Mettre à jour les visibilités</button>') +
      ui.alert(paymentsOn ? 'ok' : 'warn', paymentsOn
        ? 'Les paiements en ligne sont activés.'
        : '<strong>Paiements désactivés.</strong> Les commandes sont enregistrées, mais aucun paiement n’est collecté par la plateforme. Une confirmation manuelle reste possible après réception réelle des fonds.') +
      ui.card('Commandes de visibilité', ui.table([
        { label: 'Titulaire', render: function (o) {
          var who = o.beneficiary_id && bens[o.beneficiary_id] ? bcode(bens[o.beneficiary_id]) + ' — ' + bname(bens[o.beneficiary_id]) : pname(owners[o.owner_id]);
          return esc(who) + '<div class="small muted">' + esc(o.category === 'agent' ? 'Agent' : 'Catégorie ' + o.category) + '</div>';
        } },
        { label: 'Durée', render: function (o) { return ui.duration(o.days) + '<div class="small muted">' + ui.date(o.starts_on) + ' → ' + ui.date(o.ends_on) + '</div>'; } },
        { label: 'Montant', cls: 'num', render: function (o) { return ui.money(o.amount_fc, 'FC'); } },
        { label: 'Statut', render: function (o) { return ui.badge(o.status) + '<div class="small muted">' + esc(STATUS_VIS[o.status] || '') + '</div>'; } },
        { label: 'Paiement', render: function (o) { var p = pay[o.id]; return p ? esc(p.status) + (p.reference ? '<div class="small muted">Réf. ' + esc(p.reference) + '</div>' : '') : '—'; } },
        { label: 'Action', cls: 'actions', render: function (o) {
          var p = pay[o.id];
          if (!p || p.status !== 'en_attente') return '—';
          return '<button class="btn btn-sm btn-outline" type="button" data-confirm="' + esc(p.id) + '">Confirmer la réception</button>';
        } }
      ], orders, 'Aucune commande de visibilité pour le moment.')) +
      ui.card('Commissions simulées', ui.kpiGroup('', [
        { label: 'Total simulé (FC)', value: ui.money(sumFc, 'FC'), hint: 'Simulation', icon: 'coin' },
        { label: 'Total simulé (USD)', value: ui.money(sumUsd, 'USD'), hint: 'Simulation', icon: 'coin' }
      ], 3) + ui.table([
        { label: 'Base', cls: 'num', render: function (c) { return ui.money(c.base_amount, c.currency); } },
        { label: 'Taux total', cls: 'num', render: function (c) { return pct(c.rate_total); } },
        { label: 'Commission', cls: 'num', render: function (c) { return ui.money(c.amount_total, c.currency); } },
        { label: 'DarajaPlus (7 %)', cls: 'num', render: function (c) { return ui.money(c.amount_darajaplus, c.currency); } },
        { label: 'Hôte (3 %)', cls: 'num', render: function (c) { return ui.money(c.amount_host, c.currency); } },
        { label: 'Statut', render: function (c) { return ui.badge('pending') + '<div class="small muted">Simulée, non exigible</div>'; } }
      ], commissions, 'Aucune commission simulée.') +
      '<p class="small muted">Payeur, moment d’exigibilité et base de calcul définitive : à contractualiser avant toute facturation.</p>');

    act(el, '[data-refresh-vis]', async function () {
      var n = await DP.api.rpc('refresh_visibility', {});
      ui.toast(n + ' visibilité(s) mise(s) à jour.', 'ok');
      refresh();
    });
    act(el, '[data-confirm]', function (b) {
      var m = ui.modal('Confirmer la réception', '<form class="form" id="cp">' +
        ui.field({ name: 'reference', label: 'Référence du versement (obligatoire)', required: true, full: true, hint: 'Confirmez seulement après réception réelle des fonds.' }) +
        '<div class="form-actions"><button class="btn btn-primary" type="submit">Confirmer</button></div></form>');
      ui.bindForm(m.el.querySelector('#cp'), async function (d) {
        if (!d.reference) throw new Error('La référence est obligatoire.');
        await DP.api.rpc('admin_confirm_payment', { p_payment: b.dataset.confirm, p_reference: d.reference });
        m.close();
        refresh();
        return 'Paiement confirmé.';
      }, null);
    });
  }

  /* ---------- Messages ---------- */
  async function renderMessages(el) {
    var msgs = await DP.api.get('messages', { select: 'thread_user_id,from_admin,read_by_admin,body,created_at', order: 'created_at.desc', limit: 1000 });
    var threads = {};
    msgs.forEach(function (m) {
      var t = threads[m.thread_user_id] || (threads[m.thread_user_id] = { id: m.thread_user_id, last: m, unread: 0 });
      if (!m.from_admin && !m.read_by_admin) t.unread++;
    });
    var list = Object.keys(threads).map(function (k) { return threads[k]; });
    var people = await profilesFor(list.map(function (t) { return t.id; }));
    list.sort(function (a, b) { return a.last.created_at < b.last.created_at ? 1 : -1; });
    /* Suivi des envois à tous les comptes actifs : combien de personnes ont lu. Hors ligne ou ancienne base : liste vide. */
    var envois = await DP.api.rpc('lecture_envois_admin').catch(function () { return []; });
    envois = Array.isArray(envois) ? envois : [];
    el.innerHTML = ui.header('Messages privés', 'Échanges privés entre l’Administrateur général et chaque utilisateur. Aucun message direct entre comptes.') +
      ui.card('Envois à tous les comptes actifs', ui.table([
        { label: 'Message', render: function (e) { return '<strong>' + esc(e.titre) + '</strong><div class="small muted">' + esc(short(e.texte, 100)) + '</div>'; } },
        { label: 'Envoyé le', render: function (e) { return ui.dateTime(e.envoye_le); } },
        { label: 'Lu par', render: function (e) {
          var pct = e.destinataires ? Math.round(e.lus * 100 / e.destinataires) : 0;
          return '<strong>' + e.lus + ' sur ' + e.destinataires + '</strong> <span class="small muted">(' + pct + ' %)</span>';
        } }
      ], envois, 'Aucun envoi à tous les comptes actifs pour le moment.')) +
      ui.card(null, ui.table([
        { label: 'Utilisateur', render: function (t) {
          var p = people[t.id];
          return '<strong>' + esc(pname(p)) + '</strong>' + (t.unread ? ' <span class="count">' + t.unread + '</span>' : '') +
            '<div class="small muted cell-ico">' + (p ? ui.roleChip(p.role, p.category, 20) : '') + '</div>';
        } },
        { label: 'Dernier message', render: function (t) { return esc(short(t.last.body, 100)) + '<div class="small muted">' + ui.dateTime(t.last.created_at) + '</div>'; } },
        { label: 'Action', cls: 'actions', render: function (t) { return '<a class="btn btn-sm btn-outline" href="#/admin/messages/' + esc(t.id) + '">Ouvrir</a>'; } }
      ], list, 'Aucun message pour le moment.'));
  }

  async function renderThread(el, ctx) {
    var uid = ctx.params.uid;
    var p = (await DP.api.get('profiles', { select: '*', id: 'eq.' + uid }))[0];
    if (!p) throw new Error('Utilisateur introuvable.');
    var head = ui.header('Échanges avec ' + pname(p), DP.labels.role[p.role] + (p.code ? ' · ' + p.code : '') + (p.email ? ' · ' + p.email : ''),
      '<a class="btn btn-outline" href="#/admin/messages">← Messages</a>');
    await DP.messages.thread(el, uid, { title: pname(p), header: head });
  }

  /* ---------- Contacts ---------- */
  async function renderContacts(el) {
    var rows = await DP.api.get('contact_requests', { select: '*', order: 'created_at.desc', limit: 300 });
    var map = byId(rows);
    el.innerHTML = ui.header('Demandes de contact', 'Messages reçus depuis le site public.') +
      ui.card(null, ui.table([
        { label: 'Reçu le', render: function (c) { return ui.dateTime(c.created_at); } },
        { label: 'Personne', render: function (c) {
          var contact = (c.email ? '<a href="mailto:' + esc(c.email) + '?subject=' + encodeURIComponent('Re : ' + (c.subject || 'DarajaPlus')) + '">' + esc(c.email) + '</a>' : '') +
            (c.phone ? (c.email ? ' · ' : '') + '<a href="tel:' + esc(c.phone) + '">' + esc(c.phone) + '</a>' : '');
          return '<strong>' + esc(c.name) + '</strong><div class="small">' + (contact || '<span class="muted">Pas de coordonnées</span>') + '</div>';
        } },
        { label: 'Sujet', render: function (c) { return esc(c.subject); } },
        { label: 'Message', render: function (c) { return '<div class="pre-wrap">' + esc(c.message) + '</div>'; } },
        { label: 'Statut', render: function (c) { return c.status === 'new' ? ui.badge('pending') : ui.badge('validated'); } },
        { label: 'Action', cls: 'actions', render: function (c) {
          return c.status === 'new' ? '<button class="btn btn-sm btn-outline" type="button" data-handled="' + esc(c.id) + '">Marquer traité</button>' : '—';
        } }
      ], rows, 'Aucune demande de contact pour le moment.'));
    act(el, '[data-handled]', async function (b) {
      await DP.api.update('contact_requests', { id: 'eq.' + b.dataset.handled }, { status: 'handled' });
      ui.toast('Demande marquée comme traitée.', 'ok');
      refresh();
    });
  }

  /* ---------- Territoires ---------- */
  async function renderTerritories(el) {
    var r = await Promise.all([
      DP.api.get('zones', { select: '*', order: 'id.asc' }),
      DP.api.get('quartiers', { select: '*', order: 'zone_id.asc,id.asc' }),
      DP.api.get('profiles', { select: 'id,role,status,zone_id,prenom,nom,email,code', role: 'eq.host' }),
      DP.api.get('profiles', { select: 'id,zone_id,status', role: 'eq.agent' }),
      DP.api.get('beneficiaries', { select: 'id,quartier_id,host_id,status', status: 'neq.archived' })
    ]);
    var zones = r[0], quartiers = r[1], hosts = r[2], agents = r[3], bens = r[4];
    var rows = zones.map(function (z) {
      var h = hosts.find(function (x) { return x.zone_id === z.id && x.status !== 'rejected'; });
      return {
        zone: z, host: h,
        agents: agents.filter(function (a) { return a.zone_id === z.id; }).length,
        benefs: bens.filter(function (b) { return b.host_id && h && b.host_id === h.id; }).length,
        quartiers: quartiers.filter(function (q) { return q.zone_id === z.id; })
      };
    });
    el.innerHTML = ui.header('Territoires', 'Cité d’entreprise : 5 zones, 10 quartiers par zone, 100 établissements par quartier.') +
      ui.alert('warn', '<strong>À finaliser :</strong> répartition des 26 provinces de la RDC entre les cinq Hôtes.') +
      ui.card(null, ui.table([
        { label: 'Zone', render: function (r) { return '<span class="cell-ico">' + ui.ico('zone', 24) + '<strong>' + esc(r.zone.name) + '</strong></span>'; } },
        { label: 'Hôte', render: function (r) { return r.host ? '<span class="cell-ico">' + ui.ico('hote', 24) + esc(pname(r.host)) + '</span>' + ' <span class="badge badge-muted">' + esc(DP.labels.status[r.host.status] || '') + '</span>' : '<span class="muted">Aucun</span>'; } },
        { label: 'Agents', cls: 'num', render: function (r) { return r.agents + ' / 50 (total)'; } },
        { label: 'Bénéficiaires', cls: 'num', render: function (r) { return r.benefs; } },
        { label: 'Quartiers', render: function (r) { return esc(r.quartiers.map(function (q) { return q.name; }).join(', ') || '—'); } }
      ], rows, 'Aucune zone.'));
  }

  /* ---------- Audit ---------- */
  async function renderAudit(el) {
    var rows = await DP.api.get('audit_logs', { select: '*', order: 'created_at.desc', limit: 200 });
    el.innerHTML = ui.header('Journal d’audit', 'Trace des créations, modifications et validations importantes (200 dernières entrées).') +
      ui.card(null, ui.table([
        { label: 'Date', render: function (a) { return ui.dateTime(a.created_at); } },
        { label: 'Acteur', render: function (a) { return esc(a.actor_role || '—'); } },
        { label: 'Action', render: function (a) { return '<strong>' + esc(a.action) + '</strong><div class="small muted">' + esc(a.table_name) + '</div>'; } },
        { label: 'Objet', render: function (a) { return '<span class="small">' + esc(a.object_id || '—') + '</span>'; } },
        { label: 'Motif', render: function (a) { return esc(a.reason || '—'); } },
        { label: 'Détail', render: function (a) {
          if (!a.after_data && !a.before_data) return '—';
          return '<details><summary>Voir</summary><pre class="small">' + esc(JSON.stringify({ avant: a.before_data, après: a.after_data }, null, 2)) + '</pre></details>';
        } }
      ], rows, 'Aucune entrée d’audit.'));
  }

  /* ---------- Configuration ---------- */
  async function renderConfig(el) {
    var rows = await DP.api.get('settings', { select: '*', order: 'key.asc' });
    var S = {};
    rows.forEach(function (r) { S[r.key] = r.value; });
    var vm = S.visibility_rate_fc_per_month;
    var cm = S.commission_rates || {};
    var caps = S.caps || {};
    el.innerHTML = ui.header('Configuration', 'Paramètres de la plateforme. Chaque changement est enregistré dans le journal d’audit.') +
      '<div class="grid-2">' +
      ui.card('Change et publications', '<form class="form" id="f-fx" data-reset="false">' +
        ui.field({ name: 'fx', label: 'Taux de change (FC pour 1 USD)', type: 'number', dataType: 'number', step: 'any', min: 1, required: true, value: S.exchange_rate_fc_per_usd }) +
        ui.field({ name: 'free', label: 'Publications gratuites par Agent et par mois', type: 'number', dataType: 'number', min: 0, required: true, value: S.agent_free_offers_per_month }) +
        '<div class="form-actions"><button class="btn btn-primary" type="submit">Enregistrer</button></div></form>') +
      ui.card('Tarif de visibilité (FC par mois)', '<form class="form" id="f-vis" data-reset="false">' +
        ui.field({ name: 'month', label: 'Tarif mensuel, le même pour tous (FC)', type: 'number', dataType: 'number', step: 'any', min: 0, required: true, value: vm, hint: 'Tarif de la première année, par mois (1 mois = 30 jours). Les commandes déjà enregistrées ne changent pas.' }) +
        '<div class="form-actions"><button class="btn btn-primary" type="submit">Enregistrer</button></div></form>') +
      ui.card('Fonctionnalités', '<form class="form" id="f-feat" data-reset="false">' +
        ui.field({ name: 'carrefour_enabled', label: 'Espace Carrefours ouvert', type: 'checkbox', value: S.carrefour_enabled === true }) +
        ui.field({ name: 'payments_enabled', label: 'Paiements en ligne activés', type: 'checkbox', value: S.payments_enabled === true, hint: 'À laisser désactivé tant que le cadre juridique et le prestataire de paiement ne sont pas validés.' }) +
        '<div class="form-actions"><button class="btn btn-primary" type="submit">Enregistrer</button></div></form>') +
      ui.card('Décisions de référence (lecture seule)', '<dl class="kv">' +
        '<dt>Commission totale</dt><dd>' + pct(cm.total) + ' (DarajaPlus ' + pct(cm.darajaplus) + ' · Hôte ' + pct(cm.host) + ' · Agent ' + pct(cm.agent) + ')</dd>' +
        '<dt>Capacité Hôtes</dt><dd>' + esc(caps.hosts) + ' · Agents par Hôte : ' + esc(caps.agents_per_host) + '</dd>' +
        '<dt>Par Agent</dt><dd>Bg ' + esc(caps.bg_per_agent) + ' · Bb ' + esc(caps.bb_per_agent) + ' · Ba ' + esc(caps.ba_per_agent) + '</dd>' +
        '<dt>Parrainage</dt><dd>1 Bg → ' + esc(caps.bb_per_bg) + ' Bb ; 1 Bb → ' + esc(caps.ba_per_bb) + ' Ba</dd>' +
        '<dt>Partenaires</dt><dd>' + esc(caps.partners) + ' maximum</dd></dl>' +
        '<p class="small muted">Ces valeurs découlent du cahier des charges. Toute modification demande une décision formelle préalable.</p>') +
      '</div>';

    ui.bindForm(el.querySelector('#f-fx'), async function (d) {
      await DP.api.update('settings', { key: 'eq.exchange_rate_fc_per_usd' }, { value: d.fx });
      await DP.api.update('settings', { key: 'eq.agent_free_offers_per_month' }, { value: d.free });
      return 'Paramètres enregistrés.';
    });
    ui.bindForm(el.querySelector('#f-vis'), async function (d) {
      await DP.api.update('settings', { key: 'eq.visibility_rate_fc_per_month' }, { value: d.month });
      return 'Tarif enregistré.';
    });
    ui.bindForm(el.querySelector('#f-feat'), async function (d) {
      await DP.api.update('settings', { key: 'eq.carrefour_enabled' }, { value: d.carrefour_enabled });
      await DP.api.update('settings', { key: 'eq.payments_enabled' }, { value: d.payments_enabled });
      return 'Fonctionnalités enregistrées.';
    });
  }

  /* ---------- Affectations : placer un compte actif (Ba, Bb, Bg, Agent, Hôte) ---------- */
  var CIBLE = [['ba', 'Bénéficiaire Ba — Alpha'], ['bb', 'Bénéficiaire Bb — Bêta'], ['bg', 'Bénéficiaire Bg — Gamma'], ['agent', 'Agent'], ['host', 'Hôte']];

  /* Comptes actifs (Hôtes, Agents, bénéficiaires), toutes les fiches de bénéficiaires et les plafonds. */
  async function affectationData() {
    var r = await Promise.all([
      DP.api.get('profiles', { select: 'id,role,status,code,prenom,nom,email,host_id,zone_id,quartier_id,identifiant,created_at', role: 'in.(host,agent,beneficiary)', status: 'eq.active', order: 'created_at.desc', limit: 5000 }),
      DP.api.get('beneficiaries', { select: 'id,user_id,code,category,status,prenom,nom,agent_id,host_id,sponsor_id,quartier_id', limit: 5000 }),
      DP.api.get('settings', { select: 'value', key: 'eq.caps' })
    ]);
    var ficheOf = {};
    r[1].forEach(function (b) { if (b.user_id) ficheOf[b.user_id] = b; });
    return { comptes: r[0], fiches: r[1], ficheOf: ficheOf, caps: (r[2][0] && r[2][0].value) || {} };
  }

  /* Un Hôte ou un Agent est toujours placé ; un bénéficiaire ne l’est qu’avec une catégorie. */
  function estPlace(p, data) {
    if (p.role !== 'beneficiary') return true;
    var f = data.ficheOf[p.id];
    return !!(f && f.category);
  }

  /* Personnes rattachées à ce compte : le serveur refuse tout changement de rôle ou de rattachement tant qu’il y en a. */
  function nombreRattaches(p, data) {
    if (p.role === 'host') return data.comptes.filter(function (x) { return x.role === 'agent' && x.host_id === p.id; }).length;
    if (p.role === 'agent') return data.fiches.filter(function (b) { return b.agent_id === p.id; }).length;
    var f = data.ficheOf[p.id];
    return f && f.category ? data.fiches.filter(function (b) { return b.sponsor_id === f.id; }).length : 0;
  }

  /* Fenêtre d’affectation : le choix « Affecter comme » fait apparaître les champs utiles (zone, Hôte, Agent, quartier, parrain). */
  function openAffectation(p, data, lk) {
    if (!p) return;
    var zmap = byId(lk.zones);
    var caps = data.caps || {};
    var f = data.ficheOf[p.id] || null;
    var zname = function (id) { return zmap[id] ? zmap[id].name : '—'; };
    var capTxt = function (k) { return caps[k] != null ? String(caps[k]) : ''; };
    var courant = p.role === 'host' ? 'host' : p.role === 'agent' ? 'agent' : (f && f.category) || '';
    var situation = p.role === 'host' ? 'Hôte' : p.role === 'agent' ? 'Agent' : (f && f.category ? DP.labels.category[f.category] : 'En attente de catégorie');
    var n = nombreRattaches(p, data);

    var info = '<dl class="kv"><dt>Nom</dt><dd>' + esc(pname(p)) + '</dd>' +
      '<dt>Identifiant</dt><dd>' + esc(p.identifiant || '—') + '</dd>' +
      '<dt>Situation actuelle</dt><dd>' + esc(situation) + (p.code ? ' — ' + esc(p.code) : '') + '</dd></dl>';
    var avert = n ? ui.alert('warn', '<strong>' + n + ' personne(s) rattachée(s).</strong> Tant qu’elles ne sont pas réaffectées, ce compte ne peut pas changer de rôle ni de rattachement.') : '';

    var m = ui.modal('Affecter ou classer', info + avert +
      '<form class="form" id="af">' +
      ui.field({ name: 'cible', label: 'Affecter comme', type: 'select', options: CIBLE, value: courant, placeholder: 'Choisir', required: true, dataType: 'nullable' }) +
      '<div id="af-champs" style="display:contents"></div>' +
      '<div class="form-actions"><button class="btn btn-primary" type="submit">Enregistrer l’affectation</button></div></form>');
    var form = m.el.querySelector('#af');
    var champs = m.el.querySelector('#af-champs');

    function htmlChamps(cible) {
      if (!cible) return '';
      if (cible === 'host') {
        var prises = lk.hosts.filter(function (h) {
          return h.id !== p.id && h.zone_id && (h.status === 'active' || h.status === 'suspended');
        }).map(function (h) { return h.zone_id; });
        var libres = lk.zones.filter(function (z) {
          return prises.indexOf(z.id) === -1 && !(p.role === 'host' && z.id === p.zone_id);
        }).map(function (z) { return [z.id, z.name]; });
        return ui.field({ name: 'zone', label: 'Zone attribuée', type: 'select', options: libres, placeholder: 'Choisir une zone', required: true, dataType: 'nullable',
          hint: libres.length ? 'Une seule Hôte par zone : seules les zones libres sont proposées.' : 'Toutes les zones ont déjà un Hôte.' });
      }
      if (cible === 'agent') {
        var hotes = lk.hosts.filter(function (h) { return h.status === 'active' && h.id !== p.id; }).map(function (h) {
          return [h.id, zname(h.zone_id) + ' — ' + pname(h) + ' (' + (h.code || '') + ')'];
        });
        return ui.field({ name: 'host', label: 'Hôte encadrant', type: 'select', options: hotes, placeholder: 'Choisir un Hôte actif', required: true, dataType: 'nullable',
          hint: (capTxt('agents_per_host') ? 'Un Hôte encadre au maximum ' + capTxt('agents_per_host') + ' Agents. ' : '') + 'Le quartier de l’Agent est attribué automatiquement.' });
      }
      /* Ba, Bb, Bg : Agent et, sauf Gamma, parrain du même Agent. Le quartier suit l’Agent. */
      var agents = lk.agents.filter(function (a) { return a.id !== p.id; }).map(function (a) {
        return [a.id, pname(a) + ' (' + (a.code || '') + ') — ' + zname(a.zone_id)];
      });
      var html = ui.field({ name: 'agent', label: 'Agent de rattachement', type: 'select', options: agents, placeholder: 'Choisir un Agent actif', required: true, dataType: 'nullable',
        hint: 'Le quartier suit automatiquement l’Agent choisi.' });
      if (cible !== 'bg') {
        html += ui.field({ name: 'sponsor', label: cible === 'bb' ? 'Parrain (Gamma)' : 'Parrain (Bêta)', type: 'select', options: [],
          placeholder: 'Choisir l’Agent d’abord', required: true, dataType: 'nullable',
          hint: cible === 'bb' ? (capTxt('bb_per_bg') ? 'Un Gamma parraine au maximum ' + capTxt('bb_per_bg') + ' Bêta.' : '')
                               : (capTxt('ba_per_bb') ? 'Un Bêta parraine au maximum ' + capTxt('ba_per_bb') + ' Alpha.' : '') });
      }
      return html;
    }

    /* Listes dépendantes : parrains selon l’Agent et la catégorie. */
    function cabler(cible) {
      if (!cible || cible === 'host' || cible === 'agent') return;
      var F = form.elements;
      F.agent.addEventListener('change', function () {
        if (F.sponsor) {
          var besoin = cible === 'bb' ? 'bg' : 'bb';
          var candidats = data.fiches.filter(function (b) {
            return b.status === 'active' && b.category === besoin && b.agent_id === F.agent.value && !(f && b.id === f.id);
          }).map(function (b) { return [b.id, (b.code || '—') + ' — ' + bname(b)]; });
          F.sponsor.innerHTML = options(candidats, '', candidats.length ? 'Choisir un parrain' : 'Aucun parrain disponible pour cet Agent');
        }
      });
    }

    function rendreChamps(cible) {
      champs.innerHTML = htmlChamps(cible);
      cabler(cible);
      var F = form.elements;
      /* Valeurs actuelles préremplies, pour ne pas tout ressaisir. */
      if (cible === 'agent' && p.role === 'agent' && p.host_id) {
        F.host.value = p.host_id;
        F.host.dispatchEvent(new Event('change'));
      }
      if (f && f.category && cible === f.category && f.agent_id) {
        F.agent.value = f.agent_id;
        F.agent.dispatchEvent(new Event('change'));
        if (F.sponsor) F.sponsor.value = f.sponsor_id || '';
      }
    }

    form.elements.cible.addEventListener('change', function () { rendreChamps(form.elements.cible.value); });
    rendreChamps(courant);

    ui.bindForm(form, async function (d) {
      var c = d.cible;
      if (!c) throw new Error('Choisissez une affectation.');
      var payload = { p_profile: p.id, p_cible: c, p_zone: null, p_host: null, p_agent: null, p_sponsor: null };
      if (c === 'host') {
        if (!d.zone) throw new Error('Choisissez la zone de l’Hôte.');
        payload.p_zone = Number(d.zone);
      } else if (c === 'agent') {
        if (!d.host) throw new Error('Choisissez l’Hôte encadrant.');
        payload.p_host = d.host;
      } else {
        if (!d.agent) throw new Error('Choisissez l’Agent de rattachement.');
        if (c !== 'bg' && !d.sponsor) throw new Error('Choisissez le parrain.');
        payload.p_agent = d.agent;
        payload.p_sponsor = c === 'bg' ? null : d.sponsor;
      }
      /* Modifier une personne déjà placée peut changer son code : on demande confirmation. */
      if (estPlace(p, data) && !(await ui.confirm('Modifier l’affectation de ' + pname(p) + ' ? Son code peut changer, et elle en sera informée.', 'Modifier'))) return false;
      await DP.api.rpc('admin_affecter', payload);
      m.close();
      refresh();
      return 'Affectation enregistrée.';
    }, null);
  }

  async function renderAffectations(el, ctx) {
    var vue = (ctx.query && ctx.query.get('vue')) || 'attente';
    var r = await Promise.all([
      lookups(),
      affectationData(),
      DP.api.get('profiles', { select: 'id', role: 'in.(host,agent,beneficiary)', status: 'eq.pending', limit: 500 })
    ]);
    var lk = r[0], data = r[1], enAttente = r[2];
    var par = byId(data.comptes);
    var zmap = byId(lk.zones);
    var zname = function (id) { return zmap[id] ? zmap[id].name : '—'; };
    var nAttente = data.comptes.filter(function (p) { return !estPlace(p, data); }).length;
    var rows = vue === 'tous' ? data.comptes : data.comptes.filter(function (p) { return !estPlace(p, data); });

    function situation(p) {
      if (p.role === 'host') return 'Hôte — ' + zname(p.zone_id);
      if (p.role === 'agent') return 'Agent';
      var f = data.ficheOf[p.id];
      return f && f.category ? DP.labels.category[f.category] : null;
    }
    function rattachement(p) {
      var r = null;
      if (p.role === 'agent') r = par[p.host_id];
      else if (p.role === 'beneficiary' && data.ficheOf[p.id]) r = par[data.ficheOf[p.id].agent_id];
      return r ? pname(r) : '—';
    }
    var nom = { label: 'Nom', render: function (p) { return '<strong>' + esc(pname(p)) + '</strong>' + (p.identifiant ? '<div class="small muted">' + esc(p.identifiant) + '</div>' : ''); } };
    var colonnes = vue === 'tous' ? [
      nom,
      { label: 'Rôle', render: function (p) { return '<span class="cell-ico">' + ui.roleChip(p.role, p.category, 22) + '</span>'; } },
      { label: 'Situation', render: function (p) { var s = situation(p); return s ? esc(s) : '<span class="badge badge-warn">En attente de catégorie</span>'; } },
      { label: 'Code', render: function (p) { return esc(p.code || (data.ficheOf[p.id] && data.ficheOf[p.id].code) || '—'); } },
      { label: 'Rattaché à', render: function (p) { return esc(rattachement(p)); } },
      { label: 'Action', cls: 'actions', render: function (p) {
        var remplacer = peutRemplacer(p) ? ' <button class="btn btn-sm btn-outline" type="button" data-remplacer-compte="' + esc(p.id) + '">Remplacer</button>' : '';
        return '<button class="btn btn-sm btn-outline" type="button" data-affecter="' + esc(p.id) + '">Modifier</button>' + remplacer + ' <a class="btn btn-sm btn-outline" href="#/admin/messages/' + esc(p.id) + '" aria-label="Envoyer un message privé à ' + esc(pname(p)) + '">Message</a>';
      } }
    ] : [
      nom,
      { label: 'Inscrit le', render: function (p) { return ui.date(p.created_at); } },
      { label: 'Situation', render: function (p) { return '<span class="badge badge-warn">En attente de catégorie</span>'; } },
      { label: 'Action', cls: 'actions', render: function (p) { return '<button class="btn btn-sm btn-primary" type="button" data-affecter="' + esc(p.id) + '">Affecter</button> <a class="btn btn-sm btn-outline" href="#/admin/messages/' + esc(p.id) + '" aria-label="Envoyer un message privé à ' + esc(pname(p)) + '">Message</a>'; } }
    ];
    var tabs = [['attente', 'À affecter (' + nAttente + ')'], ['tous', 'Tous les comptes actifs']];
    var alerte = enAttente.length ? ui.alert('info', '<strong>' + enAttente.length + ' compte(s) en attente de validation.</strong> ' +
      'Ils reçoivent leur affectation au moment de la validation, dans <a href="#/admin/comptes">Comptes à valider</a>.') : '';

    el.innerHTML = ui.header('Affectations', 'Placez les comptes actifs : bénéficiaire (Ba, Bb ou Bg), Agent ou Hôte. Le serveur vérifie chaque règle : quotas, parrains, zones.') +
      alerte +
      '<div class="tabs" role="tablist">' + tabs.map(function (t) {
        return '<a class="tab' + (t[0] === vue ? ' active' : '') + '" href="#/admin/affectations?vue=' + t[0] + '">' + esc(t[1]) + '</a>';
      }).join('') + '</div>' +
      ui.card(null, ui.table(colonnes, rows, vue === 'tous' ? 'Aucun compte actif.' : 'Aucun bénéficiaire en attente d’affectation.'));

    act(el, '[data-affecter]', function (b) { return openAffectation(par[b.dataset.affecter], data, lk); });
    act(el, '[data-remplacer-compte]', function (b) {
      var p = par[b.dataset.remplacerCompte];
      return openRemplacer(p.role, p.id, libelleRemplacer(p));
    });
  }

  /* ---------- Routes ---------- */
  DP.register([
    { path: '/admin', roles: ROLE, title: 'Vue générale', render: renderOverview },
    { path: '/admin/comptes', roles: ROLE, title: 'Comptes à valider', render: renderAccounts },
    { path: '/admin/hotes', roles: ROLE, title: 'Hôtes et zones', render: renderHosts },
    { path: '/admin/agents', roles: ROLE, title: 'Agents', render: renderAgents },
    { path: '/admin/beneficiaires', roles: ROLE, title: 'Bénéficiaires', render: renderBeneficiaries },
    { path: '/admin/affectations', roles: ROLE, title: 'Affectations', render: renderAffectations },
    { path: '/admin/partenaires', roles: ROLE, title: 'Partenaires', render: renderPartners },
    { path: '/admin/projets', roles: ROLE, title: 'Projets et besoins', render: renderProjects },
    { path: '/admin/ponts', roles: ROLE, title: 'Ponts — mises en relation', render: renderPonts },
    { path: '/admin/resultats', roles: ROLE, title: 'Résultats déclarés', render: renderResults },
    { path: '/admin/offres', roles: ROLE, title: 'Offres et opportunités', render: renderOffers },
    { path: '/admin/carrefours', roles: ROLE, title: 'Carrefours', render: renderCarrefours },
    { path: '/admin/annonces', roles: ROLE, title: 'Annonces', render: renderAnnouncements },
    { path: '/admin/finances', roles: ROLE, title: 'Finances et visibilité', render: renderFinances },
    { path: '/admin/messages', roles: ROLE, title: 'Messages privés', render: renderMessages },
    { path: '/admin/messages/:uid', roles: ROLE, title: 'Messages privés', render: renderThread },
    { path: '/admin/contacts', roles: ROLE, title: 'Demandes de contact', render: renderContacts },
    { path: '/admin/territoires', roles: ROLE, title: 'Territoires', render: renderTerritories },
    { path: '/admin/audit', roles: ROLE, title: 'Journal d’audit', render: renderAudit },
    { path: '/admin/configuration', roles: ROLE, title: 'Configuration', render: renderConfig }
  ]);
})();
