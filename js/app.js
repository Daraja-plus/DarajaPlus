/* Routeur, garde-fous par rôle, shells (public / espace privé), session, pages communes. */
(function () {
  var DP = window.DP;
  var esc = DP.ui.esc;
  var routes = [];
  var navToken = 0;

  var homes = {
    admin: '#/admin', host: '#/hote', agent: '#/agent',
    beneficiary: '#/espace', partner: '#/partenaire'
  };

  /* Menus des espaces privés (chaque lien correspond à une route enregistrée). */
  var menus = {
    admin: [
      ['Vue générale', '#/admin'], ['Visiter la Cité 1 DarajaPlus', '#/cite'], ['Actualités', '#/actualites'], ['Comptes à valider', '#/admin/comptes'], ['Hôtes', '#/admin/hotes'],
      ['Agents', '#/admin/agents'], ['Bénéficiaires', '#/admin/beneficiaires'], ['Affectations', '#/admin/affectations'], ['Partenaires', '#/admin/partenaires'],
      ['Projets & besoins', '#/admin/projets'], ['Présentations', '#/admin/presentations'], ['Ponts / mises en relation', '#/admin/ponts'],
      ['Résultats déclarés', '#/admin/resultats'], ['Offres', '#/admin/offres'], ['Carrefours', '#/admin/carrefours'],
      ['Annonces', '#/admin/annonces'], ['Finances & visibilité', '#/admin/finances'],
      ['Messages privés', '#/admin/messages'], ['Contacts', '#/admin/contacts'], ['Territoires', '#/admin/territoires'],
      ['Audit', '#/admin/audit'], ['Configuration', '#/admin/configuration'],
      ['Notifications', '#/notifications'], ['Mon compte', '#/mon-compte']
    ],
    host: [
      ['Tableau de zone', '#/hote'], ['Actualités', '#/actualites'], ['Visiter la Cité 1 DarajaPlus', '#/cite'], ['Agents', '#/hote/agents'], ['Bénéficiaires', '#/hote/beneficiaires'],
      ['Dossiers & projets', '#/hote/dossiers'], ['Ponts', '#/hote/ponts'], ['Carrefours', '#/hote/carrefours'],
      ['Annonces', '#/hote/annonces'], ['Messages (Administrateur)', '#/messages'],
      ['Notifications', '#/notifications'], ['Mon compte', '#/mon-compte']
    ],
    agent: [
      ['Accueil', '#/agent'], ['Actualités', '#/actualites'], ['Visiter la Cité 1 DarajaPlus', '#/cite'], ['Mes bénéficiaires', '#/agent/beneficiaires'], ['Catégories à proposer', '#/agent/categories'], ['Nouveau bénéficiaire', '#/agent/beneficiaires/nouveau'],
      ['Projets & besoins', '#/agent/projets'], ['Publications', '#/agent/offres'], ['Carrefours', '#/agent/carrefours'],
      ['Annonces', '#/agent/annonces'], ['Visibilité', '#/agent/visibilite'], ['Messages (Administrateur)', '#/messages'],
      ['Notifications', '#/notifications'], ['Mon compte', '#/mon-compte']
    ],
    beneficiary: [
      ['Mon tableau de bord', '#/espace'], ['Actualités', '#/actualites'], ['Ma catégorie', '#/espace/categorie'], ['Mon profil', '#/espace/profil'],
      ['Mes entreprises', '#/espace/entreprises'], ['Mes projets & besoins', '#/espace/projets'],
      ['Mes dossiers', '#/espace/dossiers'], ['Opportunités', '#/espace/opportunites'], ['Voir les autres établissements', '#/espace/etablissements'], ['Carrefours', '#/espace/carrefours'],
      ['Visibilité', '#/espace/visibilite'], ['Messages (Administrateur)', '#/messages'],
      ['Notifications', '#/notifications'], ['Mon compte', '#/mon-compte']
    ],
    partner: [
      ['Accueil', '#/partenaire'], ['Actualités', '#/actualites'], ['Visiter la Cité 1 DarajaPlus', '#/cite'], ['Mon profil', '#/partenaire/profil'], ['Mes offres', '#/partenaire/offres'],
      ['Projets disponibles', '#/partenaire/recherche'], ['Mes dossiers', '#/partenaire/dossiers'],
      ['Messages (Administrateur)', '#/messages'], ['Notifications', '#/notifications'], ['Mon compte', '#/mon-compte']
    ]
  };

  var publicNav = [
    ['Accueil', '#/'], ['Fonctionnement', '#/fonctionnement'], ['Bénéficiaires', '#/beneficiaires'],
    ['Partenaires', '#/partenaires'], ['Carrefours', '#/carrefours'], ['Tarifs', '#/tarifs'],
    ['FAQ', '#/faq'], ['Contact', '#/contact']
  ];

  /* ---------- Routes ---------- */
  function toRegex(path) {
    var keys = [];
    var re = path.replace(/\/:([a-zA-Z]+)/g, function (_, k) { keys.push(k); return '/([^/]+)'; });
    return { re: new RegExp('^' + re + '/?$'), keys: keys };
  }

  /* def = { path, public: bool, roles: [...], title, render(el, ctx) } */
  DP.route = function (def) {
    var m = toRegex(def.path);
    routes.push({ def: def, re: m.re, keys: m.keys });
  };
  DP.register = function (list) { list.forEach(DP.route); };

  function find(path) {
    for (var i = 0; i < routes.length; i++) {
      var m = path.match(routes[i].re);
      if (m) {
        var params = {};
        routes[i].keys.forEach(function (k, idx) { params[k] = decodeURIComponent(m[idx + 1]); });
        return { route: routes[i].def, params: params };
      }
    }
    return null;
  }

  /* Adapte un lien enregistré en base (ex. mise en relation) au rôle du destinataire. */
  function resolveLink(link, role) {
    if (!link) return DP.app.homeFor(role);
    if (link.indexOf('/mises-en-relation') !== -1) {
      var map = { admin: '#/admin/ponts', host: '#/hote/ponts', agent: '#/agent', beneficiary: '#/espace/dossiers', partner: '#/partenaire/dossiers' };
      return map[role] || DP.app.homeFor(role);
    }
    return link;
  }

  /* ---------- Session et profil ---------- */
  DP.app = {
    profile: null,
    async loadProfile() {
      if (!DP.api.uid) { this.profile = null; return null; }
      var rows = await DP.api.get('profiles', { select: '*', id: 'eq.' + DP.api.uid });
      this.profile = rows && rows[0] ? rows[0] : null;
      return this.profile;
    },
    homeFor(role) { return homes[role] || '#/'; },
    isAdmin() { return !!(this.profile && this.profile.role === 'admin'); },
    displayName(p) {
      p = p || this.profile;
      if (!p) return '';
      return ((p.prenom || '') + ' ' + (p.nom || '')).trim() || p.email || '';
    },
    async afterLogin(next) {
      var p = await this.loadProfile();
      if (!p) {
        await DP.api.signOut();
        throw new Error('Profil introuvable pour ce compte. Contactez l’administrateur.');
      }
      var target;
      if (p.role !== 'admin' && p.status !== 'active') target = '#/en-attente';
      else if (next && next.charAt(0) === '/' && next.indexOf('/connexion') !== 0 && next.indexOf('/inscription') !== 0) target = '#' + next;
      else target = this.homeFor(p.role);
      location.hash = target;
      await navigate();
    },
    async logout() {
      await DP.push.forgetOnSignOut();
      await DP.api.signOut();
      this.profile = null;
      location.hash = '#/';
      await navigate();
    },
    async unreadCount() {
      if (!DP.api.uid) return 0;
      try {
        var rows = await DP.api.get('notifications', { select: 'id', recipient_id: 'eq.' + DP.api.uid, read_at: 'is.null', limit: 100 });
        return rows.length;
      } catch (e) { return 0; }
    }
  };

  /* ---------- Messagerie privée (utilisateur <-> Administrateur uniquement) ---------- */
  /* Accusé d’un message envoyé :
     Envoyé = enregistré sur la plateforme ; Reçu = l’application du destinataire l’a récupéré ; Lu = le destinataire a ouvert le fil. */
  function etatMessage(m) {
    var autreLu = m.from_admin ? m.read_by_user : m.read_by_admin;
    if (autreLu) return '<span class="small"><strong>✓✓ Lu</strong>' + (m.read_at ? ' le ' + DP.ui.dateTime(m.read_at) : '') + '</span>';
    if (m.delivered_at) return '<span class="small muted">✓✓ Reçu le ' + DP.ui.dateTime(m.delivered_at) + '</span>';
    return '<span class="small muted">✓ Envoyé</span>';
  }
  /* Texte enregistré quand on envoie seulement une photo (sans légende) : il n’est pas réaffiché sous la photo. */
  var PHOTO_SEULE = 'Photo jointe';
  function bubble(m, isAdmin, title) {
    var mine = isAdmin ? !!m.from_admin : !m.from_admin;
    var who = mine ? 'Vous' : (m.from_admin ? 'Administrateur général' : (title || 'Utilisateur'));
    var photo = m.photo_path ? DP.photo.picture('messagerie', m.photo_path, 'Photo jointe au message') : '';
    var texte = m.photo_path && m.body === PHOTO_SEULE ? '' : esc(m.body).replace(/\n/g, '<br>');
    return '<div class="bubble ' + (mine ? 'me' : 'them') + '"><div class="bubble-who">' + esc(who) + ' · ' + DP.ui.dateTime(m.created_at) +
      '</div>' + photo + (texte ? '<div class="bubble-body">' + texte + '</div>' : '') +
      (mine ? '<div class="bubble-etat" data-etat="' + esc(m.id) + '">' + etatMessage(m) + '</div>' : '') + '</div>';
  }

  /* Les accusés changent sans recharger la page : mise à jour toutes les 30 secondes, tant que le fil est affiché. */
  function suivreEtats(el, userId, isAdmin) {
    if (el._etatsTimer) clearInterval(el._etatsTimer);
    el._etatsTimer = setInterval(async function () {
      if (!el.isConnected) { clearInterval(el._etatsTimer); return; }
      try {
        var rows = await DP.api.get('messages', {
          select: 'id,from_admin,read_by_admin,read_by_user,read_at,delivered_at',
          thread_user_id: 'eq.' + userId, from_admin: 'eq.' + (isAdmin ? 'true' : 'false'), limit: 300
        });
        rows.forEach(function (m) {
          var cible = el.querySelector('[data-etat="' + m.id + '"]');
          if (cible) cible.innerHTML = etatMessage(m);
        });
      } catch (e) { /* hors ligne : nouvelle tentative au prochain tour */ }
    }, 30000);
  }

  DP.messages = {
    /* opts: { title, header } ; userId = propriétaire du fil */
    async thread(el, userId, opts) {
      opts = opts || {};
      var isAdmin = DP.app.isAdmin();
      var me = DP.api.uid;
      var msgs = await DP.api.get('messages', { select: '*', thread_user_id: 'eq.' + userId, order: 'created_at.asc', limit: 300 });
      /* Fil ouvert : les messages reçus sont marqués comme reçus puis lus, côté serveur (non bloquant). */
      DP.api.rpc('marquer_messages_recus').catch(function () { /* non bloquant */ });
      DP.api.rpc('marquer_messages_lus', { p_thread_user_id: userId }).catch(function () { /* non bloquant */ });
      el.innerHTML = (opts.header || '') +
        '<div class="card"><div class="card-body"><div class="thread" aria-live="polite">' +
        (msgs.length ? msgs.map(function (m) { return bubble(m, isAdmin, opts.title); }).join('') :
          DP.ui.empty(isAdmin ? 'Aucun message de cet utilisateur.' : 'Aucun message pour le moment. Écrivez à l’Administrateur général.')) +
        '</div>' +
        '<form class="form thread-form" autocomplete="off"><div class="field field-full">' +
        '<label for="msg-body">Votre message</label>' +
        '<textarea id="msg-body" name="body" class="input" rows="3" maxlength="2000" placeholder="Écrivez ici… (ou ajoutez seulement une photo)"></textarea>' +
        '<div class="hint">Message privé : visible uniquement par vous et l’Administrateur général. Ne partagez pas de mot de passe.</div></div>' +
        DP.photo.html({ mode: 'form', compact: true, label: 'Photo (facultatif — JPG, PNG ou WebP, 3 Mo maximum)' }) +
        '<div class="form-actions"><button type="submit" class="btn btn-primary">Envoyer</button></div></form></div></div>';
      var box = el.querySelector('.thread');
      if (box) box.scrollTop = box.scrollHeight;
      DP.photo.hydrate(el);
      suivreEtats(el, userId, isAdmin);
      var form = el.querySelector('.thread-form');
      var photo = DP.photo.bind(form, { mode: 'form' });
      DP.ui.bindForm(form, async function (data) {
        var texte = (data.body || '').trim();
        if (!texte && !photo.file() && !photo.pending()) throw new Error('Écrivez un message ou ajoutez une photo.');
        await DP.photo.sendWith(photo, 'messagerie', 'msg-', function (chemin) {
          return DP.api.insert('messages', {
            thread_user_id: userId, from_user_id: me, from_admin: isAdmin, body: texte || PHOTO_SEULE,
            read_by_admin: isAdmin, read_by_user: !isAdmin, photo_path: chemin
          });
        });
        await DP.messages.thread(el, userId, opts);
        return 'Message envoyé.';
      });
    }
  };

  /* ---------- Pages communes ---------- */
  var ALL = ['admin', 'host', 'agent', 'beneficiary', 'partner'];

  /* Catégories des notifications : chaque type (kind) n’appartient qu’à une seule catégorie. */
  var NOTIF_CATEGORIES = [
    { key: 'comptes', label: 'Comptes', kinds: ['nouveau_compte', 'compte_valide', 'compte'] },
    { key: 'affectations', label: 'Affectations et catégories', kinds: ['affectation', 'categorie'] },
    { key: 'messages', label: 'Messages et annonces', kinds: ['message', 'annonce', 'contact'] },
    { key: 'projets', label: 'Projets, offres et présentations', kinds: ['projet', 'presentation', 'offre', 'document', 'beneficiaire', 'carrefour'] },
    { key: 'finance', label: 'Financement et visibilité', kinds: ['mise_en_relation', 'resultat', 'visibilite', 'besoin'] },
    { key: 'audit', label: 'Journal d’activité', kinds: ['audit'] }
  ];
  var NOTIF_AUTRES = { key: 'autres', label: 'Autres', kinds: [] };

  /* Une rubrique par catégorie, seulement si elle contient des notifications, dans l’ordre ci-dessus.
     Chaque rubrique est fermée au départ : on l’ouvre pour lire ses notifications. Son en-tête indique
     le nombre de notifications non lues. L’état ouvert/fermé est gardé pendant la session. */
  var notifOuvertes = {};
  function notifGroupes(rows, role) {
    var groupes = {};
    rows.forEach(function (n) {
      var cat = NOTIF_CATEGORIES.filter(function (c) { return c.kinds.indexOf(n.kind) !== -1; })[0] || NOTIF_AUTRES;
      (groupes[cat.key] = groupes[cat.key] || { cat: cat, items: [] }).items.push(n);
    });
    return '<div class="notif-rubriques">' + NOTIF_CATEGORIES.concat([NOTIF_AUTRES]).filter(function (c) { return groupes[c.key]; }).map(function (c) {
      var g = groupes[c.key];
      var nonLues = g.items.filter(function (n) { return !n.read_at; }).length;
      var etat = nonLues ? '<span class="badge badge-warn">' + nonLues + ' non lue(s)</span>' : '<span class="badge badge-muted">Tout est lu</span>';
      return '<details class="notif-rubrique' + (nonLues ? ' a-lire' : '') + '" data-rubrique="' + esc(c.key) + '"' + (notifOuvertes[c.key] ? ' open' : '') + '>' +
        '<summary><span class="notif-titre">' + esc(c.label) + ' <span class="small muted">(' + g.items.length + ')</span></span>' + etat + '</summary>' +
        '<ul class="notif-list">' + g.items.map(function (n) {
          return '<li class="notif' + (n.read_at ? '' : ' unread') + '"><div class="notif-main"><strong>' + esc(n.title) + '</strong>' +
            (n.body ? '<div class="small">' + esc(n.body) + '</div>' : '') +
            '<div class="small muted">' + DP.ui.dateTime(n.created_at) + '</div></div>' +
            '<a class="btn btn-sm btn-outline" href="' + esc(resolveLink(n.link, role)) + '" data-mark="' + esc(n.id) + '">Ouvrir</a></li>';
        }).join('') + '</ul></details>';
    }).join('') + '</div>';
  }

  DP.register([
    {
      path: '/notifications', roles: ALL, title: 'Notifications',
      render: async function (el) {
        var rows = await DP.api.get('notifications', { select: '*', recipient_id: 'eq.' + DP.api.uid, order: 'created_at.desc', limit: 100 });
        var unread = rows.filter(function (r) { return !r.read_at; }).length;
        var role = DP.app.profile.role;
        el.innerHTML = DP.ui.header('Notifications', unread ? unread + ' non lue(s)' : 'Tout est lu',
          unread ? '<button class="btn btn-outline" type="button" data-read-all>Tout marquer comme lu</button>' : '') +
          (rows.length ? notifGroupes(rows, role) : DP.ui.card(null, DP.ui.empty('Aucune notification pour le moment.')));
        el.querySelectorAll('details[data-rubrique]').forEach(function (d) {
          d.addEventListener('toggle', function () { notifOuvertes[d.dataset.rubrique] = d.open; });
        });
        el.querySelectorAll('[data-mark]').forEach(function (a) {
          a.addEventListener('click', async function () {
            try { await DP.api.update('notifications', { id: 'eq.' + a.dataset.mark }, { read_at: new Date().toISOString() }); } catch (e) { /* ignoré */ }
          });
        });
        var all = el.querySelector('[data-read-all]');
        if (all) all.addEventListener('click', async function () {
          try {
            await DP.api.update('notifications', { recipient_id: 'eq.' + DP.api.uid, read_at: 'is.null' }, { read_at: new Date().toISOString() });
            DP.ui.toast('Notifications marquées comme lues.', 'ok');
            navigate();
          } catch (e) { DP.ui.toast(DP.ui.errMsg(e), 'bad'); }
        });
      }
    },
    {
      path: '/messages', roles: ['host', 'agent', 'beneficiary', 'partner'], title: 'Messages privés',
      render: async function (el, ctx) {
        await DP.messages.thread(el, DP.api.uid, {
          title: 'Administrateur général',
          header: DP.ui.header('Messages privés', 'Échanges privés avec l’Administrateur général. Aucun message direct entre comptes.')
        });
      }
    },
    {
      path: '/mon-compte', roles: ALL, title: 'Mon compte',
      render: async function (el, ctx) {
        var p = DP.app.profile || {};
        var photoUrl = p.photo_path ? await DP.api.signedUrlFor('visuels', p.photo_path, 3600).catch(function () { return ''; }) : '';
        var initials = ((p.prenom || '').charAt(0) + (p.nom || '').charAt(0)).toUpperCase() || '?';
        el.innerHTML = DP.ui.header('Mon compte', 'Votre photo, vos informations personnelles et votre mot de passe') +
          (DP.geo.complete(p) ? '' : DP.ui.alert('warn', '<strong>Complétez votre profil.</strong> Pour accéder à votre espace, indiquez votre province, puis si vous êtes en ville ou en village, et son nom. C’est obligatoire pour tous les comptes.')) +
          '<div class="grid-2">' +
          DP.ui.card('Photo de profil', '<div id="mc-photo">' + DP.photo.html({
            mode: 'save', url: photoUrl, initials: initials, alt: 'Votre photo de profil',
            label: 'Choisir une nouvelle photo (JPG, PNG ou WebP — 3 Mo maximum)'
          }) + '</div>') +
          DP.ui.card('Informations', '<form class="form" id="f-profile">' +
            '<div class="field-row">' + DP.ui.field({ name: 'nom', label: 'Nom', value: p.nom, required: true }) +
            DP.ui.field({ name: 'postnom', label: 'Post-nom', value: p.postnom, required: true }) + '</div>' +
            DP.ui.field({ name: 'prenom', label: 'Prénom', value: p.prenom, required: true }) +
            DP.ui.field({ name: 'phone', label: 'Téléphone', value: p.phone, placeholder: '+243…', hint: 'Facultatif sauf indication contraire.' }) +
            '<div class="form-actions"><button class="btn btn-primary" type="submit">Enregistrer</button></div></form>' +
            '<p class="small muted role-chip">Rôle : ' + DP.ui.roleChip(p.role, p.category, 22) +
            (p.code ? ' · Identifiant : ' + esc(p.code) : '') + '</p>') +
          DP.ui.card('Localisation (obligatoire)', '<form class="form" id="f-loc" novalidate>' +
            DP.ui.field({ name: 'province', label: 'Province', type: 'select', options: DP.geo.provinceOptions, value: p.province, placeholder: 'Choisissez votre province…', required: true }) +
            '<div class="field-row">' +
              DP.ui.field({ name: 'localite_type', label: 'Ville ou village', type: 'select', options: DP.geo.typeOptions, value: p.localite_type, placeholder: 'Ville ou village ?', required: true }) +
              DP.ui.field({ name: 'localite_nom', label: 'Nom de la ville ou du village', value: p.localite_nom, placeholder: 'Ex. Kikwit, Gombe…', required: true }) +
            '</div>' +
            '<div class="form-actions"><button class="btn btn-primary" type="submit">Enregistrer la localisation</button></div></form>') +
          DP.ui.card('Adresse e-mail', '<form class="form" id="f-email" novalidate>' +
            '<p class="small muted">Adresse actuelle : <strong>' + esc(p.email || '—') + '</strong></p>' +
            DP.ui.field({ name: 'email', label: 'Nouvelle adresse e-mail', type: 'email', required: true, placeholder: 'vous@exemple.com', hint: 'Un lien de confirmation est envoyé à la nouvelle adresse. Votre adresse ne change qu’après confirmation.' }) +
            '<div class="form-actions"><button class="btn btn-primary" type="submit">Changer l’adresse e-mail</button></div></form>') +
          DP.ui.card('Mot de passe', '<form class="form" id="f-pw">' +
            DP.ui.field({ name: 'password', label: 'Nouveau mot de passe', type: 'password', required: true, hint: 'Au moins 6 caractères (8 recommandés).' }) +
            DP.ui.field({ name: 'confirm', label: 'Confirmer le mot de passe', type: 'password', required: true }) +
            '<div class="form-actions"><button class="btn btn-primary" type="submit">Changer le mot de passe</button></div></form>') +
          DP.ui.card('Notifications sur ce téléphone', '<div id="push-box" aria-live="polite"><p class="small muted">Vérification de l’appareil…</p></div>') +
          '</div>';
        DP.ui.bindForm(el.querySelector('#f-profile'), async function (data) {
          await DP.api.update('profiles', { id: 'eq.' + DP.api.uid }, { nom: data.nom, postnom: data.postnom, prenom: data.prenom, phone: data.phone || null });
          await DP.app.loadProfile();
          return 'Informations enregistrées.';
        });
        DP.ui.bindForm(el.querySelector('#f-loc'), async function (data) {
          var err = DP.geo.erreur(data);
          if (err) throw new Error(err);
          await DP.api.update('profiles', { id: 'eq.' + DP.api.uid }, {
            province: data.province, localite_type: data.localite_type, localite_nom: String(data.localite_nom).trim()
          });
          await DP.app.loadProfile();
          /* Venu de la garde de navigation : une fois complète, la localisation renvoie à l'espace d'accueil. */
          if (DP.geo.complete(DP.app.profile) && ctx.query && ctx.query.get('localisation')) {
            location.hash = DP.app.homeFor(DP.app.profile.role);
          }
          return 'Localisation enregistrée.';
        });
        DP.ui.bindForm(el.querySelector('#f-pw'), async function (data) {
          if (data.password.length < 6) throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
          if (data.password !== data.confirm) throw new Error('Les deux mots de passe ne correspondent pas.');
          await DP.api.updatePassword(data.password);
          return 'Mot de passe modifié.';
        });
        DP.ui.bindForm(el.querySelector('#f-email'), async function (data) {
          var email = String(data.email || '').trim();
          if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Adresse e-mail invalide.');
          if (email.toLowerCase() === String(p.email || '').toLowerCase()) throw new Error('Cette adresse est déjà la vôtre.');
          await DP.api.updateEmail(email);
          return 'Un lien de confirmation a été envoyé à la nouvelle adresse. Votre adresse ne change qu’après confirmation.';
        });
        DP.photo.bind(el.querySelector('#mc-photo'), {
          mode: 'save',
          save: function (file) { return DP.photo.saveProfile(file); }
        });
        var pushBox = el.querySelector('#push-box');
        DP.push.bind(pushBox);
        DP.push.render(pushBox);
      }
    }
  ]);

  /* ---------- Shells et navigation ---------- */
  /* Icônes : dessins en ligne (pas d'image à charger, couleur du texte reprise automatiquement). */
  var ICONS = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10.5V20h13v-9.5"/><path d="M10 20v-5h4v5"/>',
    bars: '<path d="M6 9v9"/><path d="M12 5v13"/><path d="M18 11v7"/>',
    deal: '<path d="M3 12l5-5 4 3 4-3 5 5-9 7z"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6"/>',
    gear: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2.4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.2a3 3 0 0 1 0 5.6"/><path d="M18 14.8c1.9.6 3 2.2 3 5.2"/>',
    folder: '<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2.5h8.5A1.5 1.5 0 0 1 21 10v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>',
    user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M4.5 20.5c0-3.8 3.4-6.2 7.5-6.2s7.5 2.4 7.5 6.2"/>',
    menu: '<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>',
    store: '<path d="M4 9l1.5-4.5h13L20 9"/><path d="M4 9c0 1.7 1.3 2.5 2.7 2.5S9.3 10.7 9.3 9c0 1.7 1.3 2.5 2.7 2.5s2.7-.8 2.7-2.5c0 1.7 1.3 2.5 2.7 2.5S20 10.7 20 9"/><path d="M5 11.5V19h14v-7.5"/><path d="M10 19v-4.5h4V19"/>',
    chart: '<path d="M4 20v-6M9 20v-9M14 20v-7M19 20V9"/><path d="M4 9l5-4 4 3 6-5"/><path d="M15 3h4v4"/>',
    people: '<circle cx="12" cy="8" r="3"/><circle cx="5.5" cy="10" r="2.2"/><circle cx="18.5" cy="10" r="2.2"/><path d="M6.5 19c0-3 2.4-5 5.5-5s5.5 2 5.5 5"/><path d="M2 18c0-2.2 1.5-3.6 3.5-3.9M22 18c0-2.2-1.5-3.6-3.5-3.9"/>',
    rocket: '<path d="M14 4c3-1 5.5-1 6 0 .5.5.2 3-1 6l-5 5-4-4z"/><path d="M10 11l-4 1-2 3 4 .5M13 14l-1 4-3 2-.5-4"/><circle cx="15.5" cy="8.5" r="1.3"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.2"/><path d="M4 7.5l8 6 8-6"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.4c-.5-.9-1.5-1.4-2.8-1.4-1.6 0-2.7.8-2.7 2s1 1.7 2.7 2.1 2.8.8 2.8 2.1-1.2 2-2.8 2c-1.3 0-2.4-.5-3-1.5"/><path d="M12 6.4v1.6M12 16v1.6"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.8 2.8 5.4-5.6"/>'
  };
  function icon(name, size, weight) {
    size = size || 22;
    return '<svg class="svg-ico" viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="' + (weight || 1.8) + '" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
  }
  DP.icon = icon;

  /* Nom et devise : « Daraja » en vert, « Plus » en or. */
  function brandHtml() {
    return '<img src="assets/logo-daraja.png" alt="" class="logo" width="48" height="48">' +
      '<span class="brand-txt"><span class="brand-name">Daraja<b>Plus</b></span>' +
      '<span class="brand-tag">Le pont entre vos rêves et leur réalisation</span></span>';
  }

  function publicTopbar(inner) {
    var space = DP.api.uid ? DP.app.homeFor(DP.app.profile && DP.app.profile.role) : '';
    return '<div class="topbar-inner"><a class="brand" href="#/" aria-label="DarajaPlus, accueil">' + brandHtml() + '</a>' +
      '<nav class="topnav" aria-label="Navigation principale">' +
      publicNav.map(function (n) { return '<a href="' + n[1] + '">' + esc(n[0]) + '</a>'; }).join('') + '</nav>' +
      '<div class="topbar-actions">' +
      (DP.api.uid ? '<a class="btn btn-primary btn-sm" href="' + esc(space) + '">Mon espace</a>' :
        '<a class="btn btn-outline btn-sm" href="#/connexion">Connexion</a> <a class="btn btn-primary btn-sm btn-signup" href="#/inscription">Inscription</a>') +
      '<a class="round-btn" href="' + (DP.api.uid ? esc(space) : '#/connexion') + '" aria-label="' + (DP.api.uid ? 'Mon espace' : 'Connexion') + '">' + icon('user') + '</a>' +
      '</div></div>';
  }

  function privateTopbar(profile, unread) {
    return '<div class="topbar-inner is-private"><a class="brand" href="' + esc(DP.app.homeFor(profile.role)) + '" aria-label="DarajaPlus, mon espace">' + brandHtml() + '</a>' +
      '<div class="topbar-actions">' +
      '<span class="who-role">' + DP.ui.ico(DP.ui.roleIcoName(profile.role, profile.category), 34, '', 'who-role-ico') +
      '<span class="who"><strong>' + esc(DP.app.displayName(profile)) + '</strong><span class="muted small">' +
      esc(DP.labels.role[profile.role]) + (profile.category ? ' · ' + esc(DP.labels.category[profile.category]) : '') + '</span></span></span>' +
      '<a class="icon-btn" href="#/notifications" aria-label="Notifications (' + unread + ' non lues)">' + icon('bell') +
      (unread ? '<span class="count">' + (unread > 99 ? '99+' : unread) + '</span>' : '') + '</a>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-logout>Déconnexion</button>' +
      '</div></div>';
  }

  /* Icône d'un lien de menu : seulement quand le lien porte le nom d'une notion illustrée (Cité, Carrefours, Partenaires, Agents…). */
  var NAV_ICO = {
    '#/cite': 'cite', '#/espace/etablissements': 'cite',
    '#/admin/hotes': 'hote', '#/admin/agents': 'agent', '#/hote/agents': 'agent',
    '#/admin/beneficiaires': 'mpme', '#/hote/beneficiaires': 'mpme', '#/agent/beneficiaires': 'mpme', '#/espace/entreprises': 'mpme',
    '#/admin/partenaires': 'partenaire', '#/partenaires': 'partenaire', '#/beneficiaires': 'mpme',
    '#/admin/carrefours': 'carrefour', '#/hote/carrefours': 'carrefour', '#/agent/carrefours': 'carrefour', '#/espace/carrefours': 'carrefour', '#/carrefours': 'carrefour',
    '#/admin/territoires': 'zone'
  };
  function navLabel(href, text, profile) {
    var name = NAV_ICO[href];
    if (href === '#/espace/categorie' && profile && /^b[abg]$/.test(profile.category || '')) name = profile.category;
    var ico = name ? DP.ui.ico(name, 22, '', 'nav-ico') : '';
    return '<span class="nav-lbl' + (ico ? ' has-ico' : '') + '">' + ico + '<span>' + esc(text) + '</span></span>';
  }

  /* Liens du menu d'un rôle : utilisés par la colonne de gauche (ordinateur) et par le panneau Menu (téléphone). */
  function navLinks(profile, unread) {
    var cur = location.hash.split('?')[0];
    return (menus[profile.role] || []).map(function (m) {
      var active = cur === m[1] || (m[1].split('/').length > 2 && cur.indexOf(m[1] + '/') === 0);
      var count = m[1] === '#/notifications' && unread ? ' <span class="count">' + (unread > 99 ? '99+' : unread) + '</span>' : '';
      return '<a href="' + m[1] + '"' + (active ? ' class="active" aria-current="page"' : '') + '>' + navLabel(m[1], m[0], profile) + count + '</a>';
    }).join('');
  }

  function sideHtml(profile, unread) {
    return '<aside class="sidebar" aria-label="Menu de l’espace"><div class="side-role role-chip">' + DP.ui.roleChip(profile.role, profile.category, 28) +
      '</div><nav class="side-nav">' + navLinks(profile, unread) + '</nav></aside>';
  }

  /* Barre du bas (téléphone), espaces privés : accueil du rôle, liste principale, Menu complet, Mon compte.
     Les notifications restent accessibles par la cloche de la barre du haut. */
  var tabs = {
    admin: [['Accueil', '#/admin', 'home'], ['Comptes', '#/admin/comptes', 'bars']],
    host: [['Zone', '#/hote', 'home'], ['Agents', '#/hote/agents', 'bars']],
    agent: [['Accueil', '#/agent', 'home'], ['Bénéficiaires', '#/agent/beneficiaires', 'bars']],
    beneficiary: [['Accueil', '#/espace', 'home'], ['Dossiers', '#/espace/dossiers', 'bars']],
    partner: [['Accueil', '#/partenaire', 'home'], ['Dossiers', '#/partenaire/dossiers', 'bars']]
  };

  function isActive(cur, href) {
    return cur === href || (href.split('/').length > 2 && cur.indexOf(href + '/') === 0);
  }
  function tabLink(t, cur) {
    return '<a href="' + t[1] + '"' + (isActive(cur, t[1]) ? ' aria-current="page"' : '') + '><span class="ico" aria-hidden="true">' + icon(t[2], 26) +
      '</span><span class="lbl">' + esc(t[0]) + '</span></a>';
  }
  function menuButton(label, ico) {
    return '<button type="button" data-menu-open aria-haspopup="dialog" aria-controls="menu-sheet"><span class="ico" aria-hidden="true">' + icon(ico, 26) + '</span>' +
      '<span class="lbl">' + esc(label) + '</span></button>';
  }

  function tabbarHtml(profile) {
    var cur = location.hash.split('?')[0];
    var list = tabs[profile.role] || tabs.beneficiary;
    return '<nav class="tabbar" aria-label="Navigation rapide">' + tabLink(list[0], cur) + tabLink(list[1], cur) + menuButton('Menu', 'menu') +
      tabLink(['Mon compte', '#/mon-compte', 'user'], cur) + '</nav>';
  }

  /* Barre du bas des pages publiques : Accueil, Mes activités (accès aux financements), Partenaires, En savoir plus (panneau d'information). */
  function publicTabbarHtml() {
    var cur = location.hash.split('?')[0] || '#/';
    if (cur === '') cur = '#/';
    function link(label, href, ico, also) {
      var on = cur === href || (also || []).indexOf(cur) !== -1;
      return '<a href="' + href + '"' + (on ? ' aria-current="page"' : '') + '><span class="ico" aria-hidden="true">' + icon(ico, 26) + '</span><span class="lbl">' + esc(label) + '</span></a>';
    }
    return '<nav class="tabbar" aria-label="Navigation rapide">' + link('Accueil', '#/', 'home') + link('Mes activités', '#/financements', 'bars') +
      link('Partenaires', '#/reseau', 'deal', ['#/partenaires']) + menuButton('En savoir plus', 'info') + '</nav>';
  }

  /* Panneau Menu (téléphone) : tous les liens du rôle, avec la déconnexion. */
  function sheetHtml(profile, unread) {
    return '<div class="sheet-backdrop" id="menu-sheet" hidden><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="menu-title">' +
      '<div class="sheet-head"><h2 id="menu-title" class="role-chip">' + DP.ui.ico(DP.ui.roleIcoName(profile.role, profile.category), 30) + '<span>Menu · ' + esc(DP.labels.role[profile.role]) + '</span></h2>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-menu-close>Fermer</button></div>' +
      '<nav class="sheet-nav" aria-label="Menu de l’espace">' + navLinks(profile, unread) + '</nav>' +
      '<div class="sheet-foot"><button type="button" class="btn btn-outline btn-block" data-logout>Déconnexion</button></div>' +
      '</div></div>';
  }

  /* Panneau « En savoir plus » des pages publiques : toutes les rubriques d'information, la connexion et l'installation. */
  var publicMore = [
    ['Fonctionnement', '#/fonctionnement'], ['Bénéficiaires', '#/beneficiaires'], ['Partenaires', '#/partenaires'], ['Carrefours', '#/carrefours'],
    ['Tarifs et visibilité', '#/tarifs'], ['Questions fréquentes', '#/faq'], ['Contact', '#/contact'], ['À propos', '#/a-propos'],
    ['Mentions légales', '#/mentions'], ['Application Android', '#/telecharger']
  ];
  function publicSheetHtml() {
    var links = publicMore.map(function (m) { return '<a href="' + m[1] + '">' + navLabel(m[1], m[0]) + '</a>'; }).join('');
    var space = DP.api.uid ? '<a class="btn btn-primary btn-block" href="' + esc(DP.app.homeFor(DP.app.profile && DP.app.profile.role)) + '">Mon espace</a>' :
      '<a class="btn btn-primary btn-block" href="#/inscription">S’inscrire gratuitement</a><a class="btn btn-outline btn-block" href="#/connexion">Connexion</a>';
    return '<div class="sheet-backdrop" id="menu-sheet" hidden><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="menu-title">' +
      '<div class="sheet-head"><h2 id="menu-title">En savoir plus</h2><button type="button" class="btn btn-ghost btn-sm" data-menu-close>Fermer</button></div>' +
      '<nav class="sheet-nav" aria-label="Rubriques d’information">' + links + '</nav>' +
      '<div class="sheet-foot">' + space + '<button type="button" class="btn btn-ghost btn-block" data-install>Installer DarajaPlus sur mon téléphone</button></div>' +
      '</div></div>';
  }

  function showMenu(open) {
    var s = document.getElementById('menu-sheet');
    if (!s) return;
    s.hidden = !open;
    if (open) { var c = s.querySelector('[data-menu-close]'); if (c) c.focus(); }
  }

  function footerHtml() {
    return '<footer class="site-footer"><div class="footer-inner">' +
      '<div class="footer-brand"><img src="assets/logo-daraja.png" alt="" class="logo" width="38" height="38"><span>Daraja<b>Plus</b></span></div>' +
      '<p class="footer-text">DarajaPlus facilite la mise en relation. Il ne garantit aucun financement : le partenaire reste seul décideur.</p>' +
      '<nav aria-label="Pied de page"><a href="#/mentions">Mentions légales</a> <a href="#/mentions">Confidentialité</a> ' +
      '<a href="#/a-propos">À propos</a> <a href="#/contact">Contact</a> <a href="#/telecharger">Application Android</a></nav>' +
      '<div class="btn-row"><button type="button" class="btn btn-outline btn-sm" data-install>Installer DarajaPlus sur mon téléphone</button></div>' +
      '<div class="small muted">Inscription gratuite pour les bénéficiaires et les partenaires. République démocratique du Congo.</div></div></footer>';
  }

  /* Rendu 3D (relief, perspective, inclinaison au survol) : réservé aux rôles listés ici.
     Pour l'étendre à un autre espace, ajouter son rôle à cette liste (admin, host, agent, beneficiary, partner). */
  var ROLES_3D = ['admin'];
  function setRendu3D(role) {
    var b = document.body;
    if (role) b.setAttribute('data-role', role); else b.removeAttribute('data-role');
    b.classList.toggle('fx3d', !!role && ROLES_3D.indexOf(role) !== -1);
  }

  /* Pages publiques : barre du haut, contenu, pied de page, barre du bas et panneau « En savoir plus ». */
  function mountPublic(topbar, app, inner) {
    setRendu3D(null);
    topbar.className = 'topbar' + (inner ? ' is-inner' : '');
    topbar.innerHTML = publicTopbar();
    app.innerHTML = '<section class="view public-view" id="view" tabindex="-1"></section>' + footerHtml() + publicTabbarHtml() + publicSheetHtml();
    document.body.classList.add('has-tabbar');
  }

  async function navigate() {
    var token = ++navToken;
    var hash = location.hash || '#/';
    var parts = hash.slice(1).split('?');
    var path = (parts[0] || '/').replace(/\/+$/, '') || '/';
    var query = new URLSearchParams(parts[1] || '');
    var app = document.getElementById('app');
    var topbar = document.getElementById('topbar');
    var found = find(path);

    if (!DP.api.uid) DP.app.profile = null;
    var profile = null;
    if (DP.api.uid) {
      try { profile = DP.app.profile || await DP.app.loadProfile(); } catch (e) { profile = null; }
      if (token !== navToken) return;
    }

    if (!found) {
      mountPublic(topbar, app, false);
      document.getElementById('view').innerHTML = '<div class="empty big">Cette page n’existe pas. <a href="#/">Retour à l’accueil</a></div>';
      return;
    }

    var route = found.route;
    /* Localisation obligatoire pour tous les rôles : tant qu'elle n'est pas complète, seul « Mon compte »
       est accessible (ainsi que les pages publiques, et non la page « en attente »). */
    if (profile && !DP.geo.complete(profile) && path !== '/mon-compte' && (!route.public || path === '/en-attente')) {
      location.hash = '#/mon-compte?localisation=1';
      return;
    }
    if (!route.public) {
      if (!DP.api.uid) { location.hash = '#/connexion?next=' + encodeURIComponent(path); return; }
      if (!profile) {
        mountPublic(topbar, app, false);
        document.getElementById('view').innerHTML = DP.ui.alert('warn', 'Profil introuvable pour ce compte. Contactez l’administrateur.') +
          '<button class="btn btn-outline" type="button" data-logout>Se déconnecter</button>';
        return;
      }
      if (profile.role !== 'admin' && profile.status !== 'active') {
        location.hash = '#/en-attente';
        return;
      }
      if (route.roles && route.roles.indexOf(profile.role) === -1) {
        location.hash = DP.app.homeFor(profile.role);
        return;
      }
    }

    var priv = !route.public && profile;
    var unread = priv ? await DP.app.unreadCount() : 0;
    if (token !== navToken) return;

    if (priv) {
      setRendu3D(profile.role);
      /* Téléphone : barre du haut (logo, cloche) et barre du bas fixe ; ordinateur : menu latéral. */
      topbar.className = 'topbar';
      topbar.innerHTML = privateTopbar(profile, unread);
      app.innerHTML = '<div class="shell">' + sideHtml(profile, unread) + '<section class="view" id="view" tabindex="-1"></section></div>' +
        tabbarHtml(profile) + sheetHtml(profile, unread);
      document.body.classList.add('has-tabbar');
    } else {
      mountPublic(topbar, app, path !== '/');
    }

    var view = document.getElementById('view');
    try {
      await route.render(view, { params: found.params, query: query, path: path, profile: profile });
    } catch (e) {
      if (token === navToken) view.innerHTML = DP.ui.errorBox(e);
    }
    if (token === navToken && !priv && path !== '/') topbar.classList.toggle('is-inner', !!view.querySelector(':scope > .page-head'));
    if (token === navToken && priv) await validationBanner(view, token);
    if (token === navToken) window.scrollTo(0, 0);
  }

  /* Confirmation de validation : tant que la personne n'a pas accusé réception, la date et l'heure
     de validation s'affichent en haut de son espace. La notification reste dans « Notifications ». */
  async function validationBanner(view, token) {
    if (!DP.api.uid) return;
    var rows = [];
    try {
      rows = await DP.api.get('notifications', { select: 'id,body,link', recipient_id: 'eq.' + DP.api.uid,
        kind: 'eq.compte_valide', read_at: 'is.null', order: 'created_at.desc', limit: 1 });
    } catch (e) { return; }
    if (token !== navToken || !rows.length) return;
    var n = rows[0];
    var box = document.createElement('div');
    box.className = 'validation-banner';
    /* Le lien de la notification mène à la première étape (pour un bénéficiaire : le choix de catégorie). */
    var next = n.link && n.link.indexOf('#/') === 0 ? n.link : '';
    box.innerHTML = DP.ui.alert('ok', '<strong>Votre compte est validé.</strong><br>' + esc(n.body) +
      '<div class="btn-row">' +
        (next ? '<a class="btn btn-sm btn-primary" href="' + esc(next) + '">' + (next === '#/espace/categorie' ? 'Choisir ma catégorie' : 'Continuer') + '</a>' : '') +
        '<button class="btn btn-sm btn-outline" type="button" data-ack-validation="' + esc(n.id) + '">J’ai compris</button>' +
      '</div>');
    view.insertBefore(box, view.firstChild);
    var btn = box.querySelector('[data-ack-validation]');
    btn.addEventListener('click', async function () {
      btn.disabled = true;
      try {
        await DP.api.update('notifications', { id: 'eq.' + n.id }, { read_at: new Date().toISOString() });
        box.remove();
      } catch (e) { btn.disabled = false; DP.ui.toast(DP.ui.errMsg(e), 'bad'); }
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-logout]');
    if (b) { e.preventDefault(); DP.app.logout(); return; }
    if (e.target.closest && e.target.closest('[data-menu-open]')) { e.preventDefault(); showMenu(true); return; }
    if (e.target.closest && (e.target.closest('[data-menu-close]') || e.target.closest('#menu-sheet a') || e.target.id === 'menu-sheet')) showMenu(false);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') showMenu(false); });

  DP.navigate = navigate;

  /* Retour d'un lien e-mail (réinitialisation du mot de passe) : on ouvre une session à partir des jetons
     contenus dans l'adresse, on efface les jetons de l'adresse, puis on envoie l'utilisateur vers « Mon compte »
     pour qu'il choisisse son nouveau mot de passe. */
  async function handleAuthLink() {
    var h = location.hash || '';
    if (h.indexOf('access_token=') === -1) return;
    var p = new URLSearchParams(h.replace(/^#/, ''));
    var access = p.get('access_token');
    var refresh = p.get('refresh_token');
    var expiresIn = parseInt(p.get('expires_in'), 10) || 3600;
    history.replaceState(null, '', location.pathname + location.search + '#/mon-compte');
    if (!access) return;
    try {
      await DP.api.adoptRecoveryLink(access, refresh, expiresIn);
      DP.app.profile = null;
      DP.ui.toast('Choisissez votre nouveau mot de passe ci-dessous, puis enregistrez.', 'ok');
    } catch (e) {
      DP.ui.toast(DP.api.translate(e && e.message) || 'Lien invalide ou expiré.', 'bad');
      location.hash = '#/mot-de-passe-oublie';
    }
  }

  /* Présence : l’application signale une activité toutes les 2 minutes tant qu’elle est ouverte.
     Le serveur n’enregistre qu’une fois par minute ; une erreur réseau est ignorée sans gêner l’utilisation. */
  var presenceTimer = null;
  function signalerPresence() {
    if (!DP.api.uid) return;
    DP.api.rpc('marquer_presence').catch(function () { /* hors ligne ou compte non actif : ignoré */ });
    DP.api.rpc('marquer_messages_recus').catch(function () { /* hors ligne : ignoré */ });
  }
  function demarrerPresence() {
    if (presenceTimer) return;
    signalerPresence();
    presenceTimer = setInterval(signalerPresence, 2 * 60 * 1000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') signalerPresence();
    });
  }

  DP.start = async function () {
    DP.api.init();
    window.addEventListener('hashchange', navigate);
    await handleAuthLink();
    if (!location.hash) location.hash = '#/';
    await navigate();
    demarrerPresence();
  };
})();
