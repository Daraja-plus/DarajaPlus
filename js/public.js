/* Pages publiques : accueil, services, informations, contact, inscription, connexion, statut du compte. */
(function () {
  var DP = window.DP;
  var esc = DP.ui.esc;

  /* ---------- Outils de mise en page ---------- */
  /* Bandeau vert de titre avec le bouton « retour à l’accueil » de la maquette. */
  var BACK_LINK = '<a class="back-btn" href="#/" aria-label="Retour à l’accueil">' + DP.icon('back', 24, 2.2) + '</a>';
  function head(title, sub, crumb, iconName) {
    return DP.ui.header(title, sub || '', '', iconName || '').replace('<div class="page-head"><div>', '<div class="page-head"><div>' + BACK_LINK);
  }
  function box(title, html) {
    return '<section class="section"><h2>' + esc(title) + '</h2>' + html + '</section>';
  }
  function legal(text) {
    return '<p class="legal-note">' + esc(text) + '</p>';
  }
  function ctaInscription(title, text) {
    return '<div class="cta-band"><div><strong>' + esc(title) + '</strong><p>' + esc(text) + '</p></div>' +
      '<div class="btn-row"><a class="btn btn-accent" href="#/inscription">S’inscrire gratuitement</a>' +
      '<a class="btn btn-outline" href="#/connexion">Connexion</a></div></div>';
  }
  function steps(list) {
    return '<ol class="steps">' + list.map(function (s) {
      return '<li><strong>' + esc(s[0]) + '</strong><span>' + esc(s[1]) + '</span></li>';
    }).join('') + '</ol>';
  }
  /* Grand bouton arrondi de la maquette : un titre, une phrase et une flèche. */
  function pill(href, title, text, cls) {
    return '<a class="cta-pill' + (cls ? ' ' + cls : '') + '" href="' + esc(href) + '"><span class="cta-t"><strong>' + esc(title) + '</strong><span>' + esc(text) + '</span></span>' +
      '<span class="cta-go" aria-hidden="true">' + DP.icon('next', 24, 2.4) + '</span></a>';
  }

  /* Vrai quand le site tourne déjà comme application (APK ou écran d’accueil). */
  var dejaInstallee = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true || document.referrer.indexOf('android-app://com.darajaplus.app') === 0;

  /* ---------- Contenus partagés ---------- */
  var RUBRICS = [
    ['Fonctionnement', '#/fonctionnement', 'Comment se déroule une mise en relation, étape par étape.'],
    ['Bénéficiaires', '#/beneficiaires', 'MPME et porteurs de projets : catégories Ba, Bb et Bg.'],
    ['Partenaires', '#/partenaires', 'Institutions financières, investisseurs et incubateurs.'],
    ['Carrefours', '#/carrefours', 'Cotisations mutuelles versées à tour de rôle.'],
    ['Tarifs & visibilité', '#/tarifs', 'Tarifs indicatifs et règles de commission.'],
    ['FAQ', '#/faq', 'Les questions les plus fréquentes.'],
    ['Contact', '#/contact', 'Écrire à l’administration de DarajaPlus.'],
    ['À propos', '#/a-propos', 'Mission, principes et réseau de terrain.']
  ];

  /* Les treize icônes, dans l'ordre de la planche : le nom est celui écrit sur la tuile. */
  var REPERES = [
    ['administrateur', 'Administrateur'], ['hote', 'Hôte'], ['partenaire', 'Partenaire'], ['agent', 'Agent'],
    ['ba', 'Ba, bénéficiaire Alpha'], ['bb', 'Bb, bénéficiaire Bêta'], ['bg', 'Bg, bénéficiaire Gamma'], ['mpme', 'MPME'],
    ['cite', 'Cité DarajaPlus'], ['zone', 'Zone'], ['quartier', 'Quartier'], ['rue', 'Rue'], ['carrefour', 'Carrefour']
  ];

  /* Recherche de l’accueil : une simple liste de pages (titre, adresse, phrase, mots utiles en plus). */
  var SEARCH_INDEX = [
    ['Accéder aux financements', '#/financements', 'Votre parcours vers un partenaire financier.', 'financement crédit prêt argent capital besoin dossier'],
    ['Être accompagné par nos partenaires', '#/partenaires', 'Banques, investisseurs et incubateurs.', 'accompagnement banque microfinance investisseur incubateur'],
    ['Rejoindre notre réseau', '#/reseau', 'Entrepreneurs et partenaires : qui peut nous rejoindre.', 'adhérer devenir membre réseau'],
    ['Inscription', '#/inscription', 'Créer un compte gratuit.', 'créer compte s’inscrire gratuit'],
    ['Connexion', '#/connexion', 'Accéder à votre espace.', 'se connecter identifiant mot de passe'],
    ['Installer l’application', '#/telecharger', 'Android, iPhone et ordinateur.', 'télécharger apk android iphone mobile téléphone']
  ].concat(RUBRICS.map(function (r) { return [r[0], r[1], r[2], '']; }));

  function norm(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }
  function searchHtml(query) {
    var words = norm(query).split(/\s+/).filter(Boolean);
    if (!words.length) return '';
    var hits = SEARCH_INDEX.filter(function (r) {
      var hay = norm(r.join(' '));
      return words.every(function (w) { return hay.indexOf(w) !== -1; });
    });
    if (!hits.length) {
      return '<p class="search-none">Aucun résultat pour « ' + esc(query.trim()) + ' ». Essayez « financement », « partenaire » ou « inscription ».</p>';
    }
    return '<ul class="search-results">' + hits.map(function (r) {
      return '<li><a href="' + esc(r[1]) + '"><strong>' + esc(r[0]) + '</strong><span>' + esc(r[2]) + '</span></a></li>';
    }).join('') + '</ul>';
  }

  /* « Ma progression » : part des informations de profil déjà remplies (nom, post-nom, prénom, téléphone, photo, localisation). */
  function completion(p) {
    var checks = [p.nom, p.postnom, p.prenom, p.phone, p.photo_path, DP.geo.complete(p)];
    return Math.round(checks.filter(Boolean).length * 100 / checks.length);
  }
  function progressHtml(p) {
    var pct = completion(p);
    return '<h2 class="sec-title">Ma progression</h2>' +
      '<div class="prog-row"><div class="prog-card">' +
        '<div class="prog-top"><strong>' + pct + ' %</strong><span class="small muted">Profil complété</span></div>' +
        '<div class="progress" role="progressbar" aria-label="Profil complété" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><span style="width:' + pct + '%"></span></div>' +
      '</div><a class="prog-btn" href="#/mon-compte" aria-label="Compléter mon profil">' + DP.icon('trend', 26, 2.2) + '</a></div>';
  }

  var PARTNER_CATS = [
    ['Institutions financières', 'Banques, institutions de microfinance et autres organismes de financement.'],
    ['Investisseurs et particuliers financeurs', 'Personnes ou structures capables d’investir. Le partenaire indique ses domaines, ses tickets minimum et maximum et ses zones.'],
    ['Incubateurs et structures d’accompagnement', 'Programmes d’accompagnement, de formation ou de conseil pour les porteurs de projets.'],
    ['Autre', 'Catégorie d’attente pour les autres contributeurs. Les champs et droits sont à définir avant activation.']
  ];

  var PARTNER_CAT_OPTIONS = Object.keys(DP.labels.partnerCategory).map(function (k) {
    return [k, DP.labels.partnerCategory[k]];
  });

  var CONTACT_SUBJECTS = [
    ['information', 'Demande d’information'],
    ['inscription', 'Question sur mon inscription'],
    ['compte', 'Problème de compte'],
    ['autre', 'Autre']
  ];

  /* Inscription : seuls le bénéficiaire et le partenaire. Agent et Hôte sont des nominations de l’Administrateur. */
  var ROLE_CARDS = [
    ['beneficiary', 'Bénéficiaire', 'Micro, petite ou moyenne entreprise, ou porteur de projet.'],
    ['partner', 'Partenaire', 'Institution financière, investisseur, incubateur ou autre contributeur.']
  ];

  /* Envoi du message de contact : retour « minimal » car l’accès anonyme ne peut pas relire la ligne. */
  async function postContact(row) {
    var res;
    try {
      res = await fetch(DP.config.SUPABASE_URL + '/rest/v1/contact_requests', {
        method: 'POST',
        headers: {
          apikey: DP.config.SUPABASE_KEY,
          Authorization: 'Bearer ' + DP.config.SUPABASE_KEY,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify(row)
      });
    } catch (e) {
      throw new Error(DP.api.translate('Failed to fetch'));
    }
    if (!res.ok) {
      var body = await res.json().catch(function () { return {}; });
      throw new Error(DP.api.translate(body.message || 'Envoi impossible. Réessayez plus tard.'));
    }
  }

  /* ---------- Pages ---------- */
  DP.register([
    {
      path: '/', public: true, title: 'Accueil',
      render: function (el, ctx) {
        el.classList.add('home-view');
        var p = DP.api.uid ? ((ctx && ctx.profile) || DP.app.profile) : null;
        var space = p ? DP.app.homeFor(p.role) : '';
        el.innerHTML =
          '<section class="home-hero" aria-labelledby="home-title"><div class="home-hero-in">' +
            '<h1 id="home-title">Bonjour !</h1><p>Que voulez-vous faire aujourd’hui ?</p>' +
            '<form class="home-search" role="search" id="home-search" novalidate>' +
              DP.icon('search', 22, 2.2) +
              '<input type="search" id="home-q" name="q" placeholder="Rechercher une page…" aria-label="Rechercher une page du site" autocomplete="off" enterkeyhint="search">' +
              '<button type="submit" aria-label="Lancer la recherche">' + DP.icon('next', 22, 2.4) + '</button>' +
            '</form>' +
            '<div id="search-out" aria-live="polite"></div>' +
          '</div></section>' +
          '<div class="home-body">' +
            '<h2 class="sec-title">Nos services</h2>' +
            '<div class="svc-grid">' +
              '<a class="svc svc-green" href="#/financements"><span class="svc-ico">' + DP.icon('store', 40, 1.8) + '</span><span class="svc-t">Accéder aux financements</span><span class="svc-go" aria-hidden="true">' + DP.icon('next', 20, 2.4) + '</span></a>' +
              '<a class="svc svc-yellow" href="#/partenaires"><span class="svc-ico">' + DP.icon('chart', 40, 1.8) + '</span><span class="svc-t">Être accompagné par nos partenaires</span><span class="svc-go" aria-hidden="true">' + DP.icon('next', 20, 2.4) + '</span></a>' +
              '<a class="svc svc-white" href="#/reseau"><span class="svc-ico">' + DP.icon('people', 40, 1.8) + '</span><span class="svc-t">Rejoindre notre réseau</span><span class="svc-go" aria-hidden="true">' + DP.icon('next', 20, 2.4) + '</span></a>' +
            '</div>' +
            (p && p.role !== 'admin' ? progressHtml(p) : '') +
            (p ? pill(space, 'Accéder à mon espace', 'Retrouvez vos dossiers et vos opportunités')
               : pill('#/inscription', 'Inscrivez-vous dès maintenant', 'Inscription gratuite')) +
            (dejaInstallee ? '' : pill('#/telecharger', 'Installer l’application Android', 'Téléchargement direct sur votre téléphone', 'cta-app')) +
            '<div class="home-more"><h2 class="sec-title">Découvrir DarajaPlus</h2>' +
              '<div class="rubric-grid">' + RUBRICS.map(function (r) {
                return '<a class="rubric" href="' + r[1] + '"><strong>' + esc(r[0]) + '</strong><span>' + esc(r[2]) + '</span></a>';
              }).join('') + '</div></div>' +
          '</div>';

        var form = el.querySelector('#home-search');
        var input = el.querySelector('#home-q');
        var out = el.querySelector('#search-out');
        function run() { out.innerHTML = searchHtml(input.value); }
        form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
        input.addEventListener('input', run);
      }
    },
    {
      path: '/telecharger', public: true, title: 'Installer l’application',
      render: function (el) {
        var list = [
          ['Téléchargez le fichier', 'Touchez le bouton « Télécharger », puis attendez la fin du téléchargement de DarajaPlus.apk.'],
          ['Autorisez l’installation', 'Ouvrez le fichier. Si Android bloque, touchez « Paramètres » et activez « Installer des applis inconnues » pour votre navigateur (Chrome, par exemple).'],
          ['Installez', 'Revenez en arrière, touchez « Installer », puis ouvrez DarajaPlus.']
        ];
        el.innerHTML = head('Installer DarajaPlus', 'L’application sur votre téléphone, sans passer par le Play Store.') +
          '<div class="page-narrow">' +
            '<h2 class="sec-title">Téléphone Android</h2>' +
            '<a class="btn btn-primary btn-block apk-link" href="' + esc(DP.config.APK_URL) + '">Télécharger l’application Android</a>' +
            '<div class="apk-steps">' + list.map(function (s, i) {
              return '<div class="step-card"><b class="step-n" aria-hidden="true">' + (i + 1) + '</b><div><strong>' + esc(s[0]) + '</strong><span>' + esc(s[1]) + '</span></div></div>';
            }).join('') + '</div>' +
            '<p class="note-line">Google Play Protect peut afficher un avertissement : c’est normal pour une application installée hors du Play Store. Téléchargez-la uniquement depuis cette page.</p>' +
            '<p class="note-line">L’application s’appuie sur Chrome : gardez-le installé et à jour.</p>' +
            '<h2 class="sec-title">Autres appareils</h2>' +
            '<div class="card"><div class="card-body">' +
              '<h3>Ordinateur ou autre téléphone</h3>' +
              '<p>Installez le site comme une application, directement depuis le navigateur.</p>' +
              '<button type="button" class="btn btn-outline btn-block" data-install>Installer depuis le navigateur</button>' +
              '<p class="no-install small muted">Si aucun bouton n’apparaît, ouvrez le menu du navigateur et choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>' +
            '</div></div>' +
            '<div class="card"><div class="card-body">' +
              '<h3>iPhone et iPad</h3>' +
              '<p>Ouvrez cette page dans Safari, puis : <strong>Partager → Sur l’écran d’accueil</strong>.</p>' +
            '</div></div>' +
          '</div>';
      }
    },
    {
      path: '/financements', public: true, title: 'Accéder aux financements',
      render: function (el) {
        var logged = !!DP.api.uid;
        var list = [
          ['Complétez votre profil', 'Présentez votre activité et votre besoin : c’est la base de votre dossier.'],
          ['Votre dossier est structuré', 'Votre Agent vous accompagne ; l’administration vérifie que le dossier est complet.'],
          ['Mise en relation', 'Un partenaire financier adapté reçoit votre dossier, avec votre autorisation, puis décide.']
        ];
        el.innerHTML = head('Accéder aux financements', 'DarajaPlus met en relation les MPME et les porteurs de projets avec des partenaires financiers et d’accompagnement.') +
          '<div class="page-narrow">' +
            '<h2 class="sec-title">Votre parcours</h2>' +
            list.map(function (s, i) {
              return '<div class="step-card"><b class="step-n" aria-hidden="true">' + (i + 1) + '</b><div><strong>' + esc(s[0]) + '</strong><span>' + esc(s[1]) + '</span></div></div>';
            }).join('') +
            '<p class="note-line">L’obtention d’un financement dépend de l’étude de chaque dossier par le partenaire financier.</p>' +
            pill(logged ? '#/mon-compte' : '#/inscription', 'Compléter mon profil', logged ? 'Mon compte' : 'Inscription gratuite') +
          '</div>';
      }
    },
    {
      path: '/reseau', public: true, title: 'Rejoindre notre réseau',
      render: function (el) {
        var mail = DP.config.CONTACT_EMAIL;
        el.innerHTML = head('Rejoindre notre réseau', 'Entrepreneurs, partenaires financiers et structures d’accompagnement : rejoignez DarajaPlus.') +
          '<div class="page-narrow">' +
            '<h2 class="sec-title">Qui peut nous rejoindre ?</h2>' +
            '<a class="who-card who-yellow" href="#/inscription?role=beneficiary"><span class="who-ico">' + DP.ui.ico('mpme', 56) + '</span><span><strong>MPME et porteurs de projets</strong><span>Faites connaître votre activité et votre besoin de financement.</span></span></a>' +
            '<a class="who-card" href="#/inscription?role=partner"><span class="who-ico">' + DP.ui.ico('partenaire', 56) + '</span><span><strong>Partenaires financiers et d’accompagnement</strong><span>Banques, microfinance, investisseurs, incubateurs : repérez des projets adaptés.</span></span></a>' +
            '<h2 class="sec-title">Nous contacter</h2>' +
            '<div class="contact-card">' +
              (mail ? '<a href="mailto:' + esc(mail) + '">' + esc(mail) + '</a>' : '<a href="#/contact">Écrire à l’administration</a>') +
            '</div>' +
            pill('#/inscription', 'Inscrivez-vous dès maintenant', 'Inscription gratuite') +
          '</div>';
      }
    },
    {
      path: '/fonctionnement', public: true, title: 'Fonctionnement',
      render: function (el) {
        el.innerHTML = head('Comment fonctionne DarajaPlus', 'Un parcours clair, de l’inscription à la décision du partenaire.', 'Fonctionnement') +
          box('Les étapes du pont', steps([
            ['Enregistrement', 'Vous créez votre compte. L’Administrateur général valide votre accès.'],
            ['Qualification', 'Votre activité, vos besoins et vos pièces sont structurés. Le système signale ce qui manque.'],
            ['Dossier prêt à présenter', 'Un dossier n’est présenté qu’après contrôles et lorsqu’il est complet.'],
            ['Demande de mise en relation', 'Un partenaire repère un dossier autorisé et envoie une demande motivée.'],
            ['Validation de l’Administrateur', 'L’Administrateur accepte ou refuse la demande, avec un motif.'],
            ['Votre consentement', 'Vous êtes informé et vous autorisez explicitement le partage.'],
            ['Transmission limitée', 'Seules les pièces choisies sont transmises, au partenaire désigné, pour une durée définie.'],
            ['Décision du partenaire', 'Le partenaire étudie le dossier et décide seul : accord, refus ou demande de compléments.'],
            ['Suivi par l’Hôte', 'L’Hôte de votre zone coordonne le suivi jusqu’à la conclusion du dossier.']
          ])) +
          box('Qui fait quoi ?',
            '<div class="pillars">' +
              '<div class="pillar"><div class="pillar-head">' + DP.ui.ico('agent', 40) + '<strong>Agent</strong></div><p class="small">Vous accompagne sur le terrain, prépare et complète votre dossier.</p></div>' +
              '<div class="pillar"><div class="pillar-head">' + DP.ui.ico('hote', 40) + '<strong>Hôte territorial</strong></div><p class="small">Coordonne la zone, suit les dossiers et les mises en relation.</p></div>' +
              '<div class="pillar"><div class="pillar-head">' + DP.ui.ico('administrateur', 40) + '<strong>Administrateur général</strong></div><p class="small">Valide les comptes et les demandes de mise en relation, et supervise la plateforme.</p></div>' +
            '</div>') +
          box('Les repères de DarajaPlus', '<p class="small">Ces icônes vous accompagnent dans toute la plateforme : les personnes d’un côté, les lieux de l’autre.</p>' +
            '<div class="tiles">' + REPERES.map(function (r) {
              return '<figure>' + DP.ui.tile(r[0], 96, r[1]) + '</figure>';
            }).join('') + '</div>') +
          legal('Une mise en relation n’est pas une promesse de financement. Le partenaire conserve sa décision et ses conditions.') +
          ctaInscription('Commencer le parcours', 'L’inscription est gratuite.');
      }
    },
    {
      path: '/beneficiaires', public: true, title: 'Bénéficiaires',
      render: function (el) {
        var cats = [
          ['ba', 'Alpha', 'Très petites activités, petits entrepreneurs et petites initiatives économiques.', '50 à 500 USD'],
          ['bb', 'Bêta', 'Petites entreprises et activités en développement, entrepreneurs ayant déjà une expérience.', '500 à 2 500 USD'],
          ['bg', 'Gamma', 'Moyennes entreprises, entreprises structurées et projets nécessitant des financements plus importants.', '2 500 à 5 000 USD']
        ];
        el.innerHTML = head('Pour les MPME et les porteurs de projets', 'Trois catégories pour organiser les besoins de financement.', 'Bénéficiaires', 'mpme') +
          '<div class="grid">' + cats.map(function (c) {
            return '<div class="card"><div class="card-body">' +
              '<div class="cat-ico-row">' + DP.ui.ico(c[0], 44) + '<span class="badge badge-cat cat-' + c[0] + '">' + esc(DP.labels.categoryShort[c[0]]) + '</span></div>' +
              '<h2 style="margin-top:.5rem">' + esc(DP.labels.category[c[0]]) + '</h2>' +
              '<p>' + esc(c[2]) + '</p>' +
              '<p class="small"><strong>Fourchette indicative :</strong> ' + esc(c[3]) + '<br><span class="muted">Non garantie, ce n’est pas une promesse de financement.</span></p>' +
            '</div></div>';
          }).join('') + '</div>' +
          box('Comment vous inscrire', steps([
            ['Inscription gratuite', 'Vous créez votre compte et décrivez votre activité.'],
            ['Validation', 'L’Administrateur général examine votre demande et valide votre accès.'],
            ['Rattachement', 'L’Administrateur décide de votre catégorie et de l’Agent qui vous accompagne.'],
            ['Votre dossier', 'Vous complétez votre profil, vos projets, vos besoins et vos pièces.']
          ])) +
          box('À savoir', '<ul class="small"><li>Ba, Bb et Bg sont des catégories propres à DarajaPlus. Elles ne désignent pas la taille juridique de votre entreprise.</li>' +
            '<li>Les classes d’établissement R1, R2 et R3 sont un autre axe, à confirmer dans le modèle de données.</li>' +
            '<li>Les avantages propres à chaque catégorie restent à définir : aucun privilège n’est promis à ce stade.</li></ul>') +
          ctaInscription('Vous êtes entrepreneur ?', 'Créez votre compte gratuitement.');
      }
    },
    {
      path: '/partenaires', public: true, title: 'Partenaires',
      render: function (el) {
        el.innerHTML = head('Pour les partenaires financiers et d’accompagnement', 'Trouvez des projets adaptés à vos critères, dans un cadre encadré.', 'Partenaires', 'partenaire') +
          box('Catégories de partenaires', '<div class="pillars">' + PARTNER_CATS.map(function (c) {
            return '<div class="pillar"><strong>' + esc(c[0]) + '</strong><p class="small">' + esc(c[1]) + '</p></div>';
          }).join('') + '</div>') +
          box('Le processus', steps([
            ['Inscription gratuite', 'Vous présentez votre organisation, vos critères et vos capacités.'],
            ['Validation', 'L’Administrateur général vérifie votre profil et peut demander un complément.'],
            ['Recherche de projets autorisés', 'Vous consultez les profils que la plateforme rend disponibles, sans documents confidentiels.'],
            ['Demande motivée', 'Vous demandez une mise en relation sur un dossier précis.'],
            ['Décision de votre seul ressort', 'Vous étudiez le dossier et décidez seul des suites à donner.']
          ])) +
          legal('Les documents confidentiels ne sont transmis qu’après le consentement du bénéficiaire et la validation de l’Administrateur. L’inscription partenaire est gratuite.') +
          '<div class="btn-row"><a class="btn btn-primary" href="#/inscription">Demander une inscription partenaire</a></div>';
      }
    },
    {
      path: '/carrefours', public: true, title: 'Carrefours',
      render: function (el) {
        el.innerHTML = head('Les Carrefours', 'Des cotisations mutuelles à tour de rôle.', 'Carrefours', 'carrefour') +
          box('Le principe', '<p>Un Carrefour est un groupe de membres. Chacun verse une somme à intervalles réguliers, et la collecte est remise à chaque membre à tour de rôle. Le principe s’inspire de la tontine.</p>' +
            '<p>Ce mécanisme est distinct du financement par un partenaire.</p>') +
          '<div class="grid-2">' +
            '<div class="card"><div class="card-body"><h2>Ce que la plateforme fait</h2><ul>' +
              '<li>Affiche le calendrier et les règles du groupe.</li>' +
              '<li>Gère les demandes d’adhésion, acceptées par l’Agent organisateur.</li>' +
              '<li>Enregistre les cotisations et les remises, avec leurs preuves et leur historique.</li></ul></div></div>' +
            '<div class="card"><div class="card-body"><h2>Ce que la plateforme ne fait pas</h2><ul>' +
              '<li>Elle ne reçoit, ne garde ni ne redistribue les fonds par défaut.</li>' +
              '<li>Elle n’est pas une messagerie entre membres. Les messages privés passent uniquement par l’Administrateur.</li>' +
              '<li>Aucune commission de financement n’est appliquée automatiquement aux Carrefours.</li></ul></div></div>' +
          '</div>' +
          box('Règles à valider avant tout lancement', '<ul class="small">' +
            '<li>Montant de la cotisation et périodicité</li><li>Nombre de participants et durée</li>' +
            '<li>Ordre de rotation (convenu, tiré au sort ou négocié)</li><li>Retards, défaut et sortie</li>' +
            '<li>Détenteur des fonds, responsabilités et prestataire</li></ul>') +
          legal('Aucun Carrefour ne démarre tant que ces règles ne sont pas validées par l’administration.');
      }
    },
    {
      path: '/tarifs', public: true, title: 'Tarifs & visibilité',
      render: function (el) {
        el.innerHTML = head('Tarifs et règles de commission', 'Les montants ci-dessous sont indicatifs et ne sont pas encore facturés en ligne.', 'Tarifs & visibilité') +
          box('Visibilité mensuelle',
            '<div class="table-wrap"><table class="price-table"><thead><tr><th>Qui</th><th>Tarif mensuel</th><th>Équivalent indicatif</th></tr></thead><tbody>' +
            '<tr><td>Tous les utilisateurs</td><td>3 000 FC</td><td>1,30 USD</td></tr>' +
            '</tbody></table></div>' +
            '<p class="small muted">Tarif de la première année, par mois. Référence de calcul : 1 USD = 2 300 FC, à titre indicatif. La date et la source du taux seront précisées.</p>') +
          box('Publications des Agents', '<p>Chaque Agent dispose de <strong>5 publications gratuites par mois</strong>. Le prix au-delà de ce quota est <strong>à définir</strong>.</p>') +
          box('Commission sur un financement obtenu',
            '<p>Une commission peut s’appliquer lorsqu’un financement est obtenu grâce à une mise en relation DarajaPlus. Son taux et sa répartition sont communiqués par l’administration aux seules personnes concernées, avant toute application.</p>' +
            legal('Cette commission s’applique uniquement après validation des règles de paiement : qui paie, à quel moment et sur quelle base. Elle n’est pas active actuellement.')) +
          box('Points en attente', '<ul class="small"><li>Les paiements en ligne ne sont pas encore activés.</li>' +
            '<li>Les tarifs de publicité et de popularité sont à définir.</li></ul>');
      }
    },
    {
      path: '/faq', public: true, title: 'Questions fréquentes',
      render: function (el) {
        var qa = [
          ['Mon inscription est-elle payante ?', 'Non. L’inscription des bénéficiaires et des partenaires est gratuite.'],
          ['Pourquoi mon compte est-il en attente ?', 'Chaque compte est examiné par l’Administrateur général avant activation. Vous ne pouvez accéder à votre espace qu’après validation.'],
          ['Une mise en relation garantit-elle un financement ?', 'Non. La mise en relation organise la rencontre et le dossier. Le partenaire décide seul.'],
          ['Qui décide du financement ?', 'Le partenaire financeur ou accompagnateur. DarajaPlus ne finance pas directement les bénéficiaires.'],
          ['Qui peut voir mes documents ?', 'Vos pièces ne sont jamais publiques. Un document n’est transmis qu’après votre consentement, à un partenaire désigné, pour une durée limitée.'],
          ['Puis-je écrire à un autre membre ?', 'Non. Les messages privés sont réservés à l’Administrateur général. Il n’existe pas de messagerie directe entre membres.'],
          ['Qu’est-ce qu’un Carrefour ?', 'Un groupe de cotisations mutuelles versées à tour de rôle, inspiré de la tontine. Il est distinct du financement.'],
          ['DarajaPlus garde-t-il l’argent des Carrefours ?', 'Non, par défaut. Cette fonction ne sera activée qu’après validation du cadre juridique et du prestataire.'],
          ['Combien coûte la commission ?', 'Aucune commission n’est appliquée actuellement. Si elle l’est un jour, ce sera uniquement lorsqu’un financement est obtenu, et son taux sera communiqué aux personnes concernées avant toute application.'],
          ['Mes données sont-elles protégées ?', 'Nous ne collectons que ce qui est nécessaire. Vous pouvez demander la correction de vos données. Les durées de conservation restent à valider juridiquement.'],
          ['Quel est le rôle de l’Administrateur général ?', 'Il valide les comptes et les demandes de mise en relation, décide des annonces et supervise la plateforme. Ses décisions sensibles sont journalisées.'],
          ['Je ne trouve pas ma réponse.', 'Écrivez-nous depuis la page Contact.']
        ];
        el.innerHTML = head('Questions fréquentes', 'Les réponses courtes aux questions les plus posées.', 'FAQ') +
          '<section class="section faq">' + qa.map(function (q) {
            return '<details><summary>' + esc(q[0]) + '</summary><p>' + esc(q[1]) + '</p></details>';
          }).join('') + '</section>' +
          '<p>Vous ne trouvez pas la réponse ? <a href="#/contact">Écrivez à l’administration</a>.</p>';
      }
    },
    {
      path: '/contact', public: true, title: 'Contact',
      render: function (el) {
        el.innerHTML = head('Contacter l’administration', 'Votre message est lu par l’Administrateur général.', 'Contact') +
          '<div class="auth-wrap"><div class="card"><div class="card-body" id="contact-box">' +
          (DP.config.CONTACT_EMAIL ? '<p class="small muted">Adresse officielle : <a href="mailto:' + esc(DP.config.CONTACT_EMAIL) + '">' + esc(DP.config.CONTACT_EMAIL) + '</a></p>' : '') +
          '<form class="form" id="f-contact" novalidate>' +
            DP.ui.field({ name: 'name', label: 'Nom complet', required: true, placeholder: 'Prénom et nom' }) +
            '<div class="field-row">' +
              DP.ui.field({ name: 'email', label: 'Adresse e-mail', type: 'email', placeholder: 'vous@exemple.com', hint: 'Pour vous répondre.' }) +
              DP.ui.field({ name: 'phone', label: 'Téléphone (facultatif)', type: 'tel' }) +
            '</div>' +
            DP.ui.field({ name: 'subject', label: 'Objet', type: 'select', options: CONTACT_SUBJECTS, value: 'information' }) +
            DP.ui.field({ name: 'message', label: 'Message', type: 'textarea', rows: 5, required: true, hint: 'Entre 10 et 2 000 caractères. Ne joignez pas de mot de passe.' }) +
            '<div class="form-actions"><button class="btn btn-primary btn-block" type="submit">Envoyer le message</button></div>' +
          '</form></div></div></div>';
        var form = el.querySelector('#f-contact');
        form.addEventListener('submit', async function (ev) {
          ev.preventDefault();
          var fd = new FormData(form);
          var v = function (k) { return String(fd.get(k) || '').trim(); };
          var btn = form.querySelector('[type=submit]');
          try {
            if (v('name').length < 2) throw new Error('Indiquez votre nom complet.');
            var msg = v('message');
            if (msg.length < 10 || msg.length > 2000) throw new Error('Le message doit contenir entre 10 et 2 000 caractères.');
            var email = v('email');
            if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new Error('Adresse e-mail invalide.');
            if (btn) btn.disabled = true;
            await postContact({ name: v('name'), email: email || null, phone: v('phone') || null, subject: v('subject') || 'information', message: msg });
            el.querySelector('#contact-box').innerHTML = DP.ui.alert('ok', '<strong>Message envoyé.</strong> L’administrateur vous répondra.');
          } catch (e) {
            DP.ui.toast(DP.ui.errMsg(e), 'bad');
            if (btn) btn.disabled = false;
          }
        });
      }
    },
    {
      path: '/a-propos', public: true, title: 'À propos',
      render: function (el) {
        el.innerHTML = head('À propos de DarajaPlus', 'Une plateforme pour rapprocher les entrepreneurs et ceux qui peuvent les soutenir.', 'À propos') +
          box('Notre mission', '<p>DarajaPlus, « pont » en swahili, veut faciliter l’accès des entrepreneurs aux financements, aux partenaires et aux opportunités. La plateforme ne se substitue ni aux banques, ni aux investisseurs : elle prépare les dossiers et organise la rencontre.</p>') +
          box('Nos principes', '<div class="pillars">' +
            ['Accessibilité', 'Proximité', 'Transparence', 'Confidentialité', 'Responsabilité', 'Traçabilité'].map(function (p) {
              return '<div class="pillar"><strong>' + esc(p) + '</strong></div>';
            }).join('') + '</div>') +
          box('Un réseau de terrain', '<p>La plateforme s’appuie sur des Agents qui accompagnent les entrepreneurs et des Hôtes qui coordonnent cinq zones. L’Administrateur général supervise l’ensemble.</p>') +
          box('Coordonnées officielles', '<p class="muted">À compléter par l’organisation : adresse, téléphone et e-mail officiels.</p>') +
          '<div class="btn-row"><a class="btn btn-outline" href="#/contact">Nous écrire</a></div>';
      }
    },
    {
      path: '/mentions', public: true, title: 'Mentions légales',
      render: function (el) {
        el.innerHTML = head('Mentions légales et confidentialité', '', 'Mentions légales') +
          box('Éditeur', '<p class="muted">Identité de l’éditeur, siège et représentant : à compléter.</p>') +
          box('Conditions d’utilisation', '<ul class="small"><li>DarajaPlus est un intermédiaire de mise en relation.</li>' +
            '<li>Chaque utilisateur est responsable de l’exactitude de ses informations.</li>' +
            '<li>Les comptes peuvent être suspendus en cas de manquement, après examen.</li>' +
            '<li>Les contenus interdits et les réclamations seront précisés dans les conditions définitives.</li></ul>') +
          box('Confidentialité', '<ul class="small"><li>Nous collectons seulement les informations nécessaires à la qualification et au service.</li>' +
            '<li>Un document n’est partagé qu’après votre consentement explicite, pour un partenaire désigné et une durée définie.</li>' +
            '<li>Vous pouvez demander la correction de vos données.</li>' +
            '<li>Les durées de conservation et de suppression restent à définir.</li></ul>') +
          legal('Textes juridiques définitifs à valider par un juriste avant publication.');
      }
    },
    {
      path: '/connexion', public: true, title: 'Connexion',
      render: function (el, ctx) {
        if (DP.api.uid) {
          var p = DP.app.profile;
          if (p && (p.role === 'admin' || p.status === 'active')) { location.hash = DP.app.homeFor(p.role); return; }
          location.hash = '#/en-attente';
          return;
        }
        el.innerHTML = head('Connexion', 'Accédez à votre espace DarajaPlus.') +
          '<div class="auth-wrap"><div class="card"><div class="card-body">' +
          '<form class="form" id="f-login">' +
            DP.ui.field({ name: 'email', label: 'Adresse e-mail', type: 'email', required: true, placeholder: 'vous@exemple.com' }) +
            DP.ui.field({ name: 'password', label: 'Mot de passe', type: 'password', required: true }) +
            '<div class="form-actions"><button class="btn btn-primary btn-block" type="submit">Se connecter</button></div>' +
          '</form>' +
          '<p class="small" style="margin-top:1rem">Pas encore de compte ? <a href="#/inscription">Inscription gratuite</a><br>' +
          '<a href="#/mot-de-passe-oublie">Mot de passe oublié ?</a></p>' +
          '</div></div></div>';
        var next = ctx.query.get('next');
        DP.ui.bindForm(el.querySelector('#f-login'), async function (data) {
          await DP.api.signIn(data.email, data.password);
          await DP.app.afterLogin(next);
          return 'Connexion réussie.';
        });
      }
    },
    {
      path: '/inscription', public: true, title: 'Inscription',
      render: function (el, ctx) {
        /* Venu du bouton « Devenir partenaire » de l’accueil : la case Partenaire est cochée d’avance. */
        var wanted = ctx && ctx.query && ctx.query.get('role') === 'partner' ? 'partner' : ROLE_CARDS[0][0];
        var roleHtml = ROLE_CARDS.map(function (r) {
          return '<label style="display:flex;gap:.6rem;align-items:flex-start;padding:.7rem;border:1px solid var(--line);border-radius:10px;cursor:pointer;min-height:44px">' +
            '<input type="radio" name="requested_role" value="' + r[0] + '"' + (r[0] === wanted ? ' checked' : '') + ' style="margin-top:.3rem">' +
            '<span><strong>' + esc(r[1]) + '</strong><br><span class="small muted">' + esc(r[2]) + '</span></span></label>';
        }).join('');
        el.innerHTML = head('Créer un compte', 'L’inscription est gratuite. Votre compte doit être validé avant tout accès.', 'Inscription') +
          '<div class="auth-wrap"><div class="card"><div class="card-body" id="signup-box">' +
          '<form class="form" id="f-signup" novalidate>' +
            '<fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:700;margin-bottom:.5rem">Vous êtes</legend>' +
              '<div class="form">' + roleHtml + '</div></fieldset>' +
            '<div class="field-row three">' +
              DP.ui.field({ name: 'nom', label: 'Nom (obligatoire)' }) +
              DP.ui.field({ name: 'postnom', label: 'Post-nom (obligatoire)' }) +
              DP.ui.field({ name: 'prenom', label: 'Prénom (obligatoire)' }) +
            '</div>' +
            '<div class="field-row">' +
              DP.ui.field({ name: 'email', label: 'Adresse e-mail', type: 'email', placeholder: 'vous@exemple.com' }) +
              DP.ui.field({ name: 'phone', label: 'Téléphone', type: 'tel', placeholder: '+243…' }) +
            '</div>' +
            '<div class="field-row">' +
              DP.ui.field({ name: 'province', label: 'Province (obligatoire)', type: 'select', options: DP.geo.provinceOptions, placeholder: 'Choisissez votre province…' }) +
              DP.ui.field({ name: 'localite_type', label: 'Ville ou village (obligatoire)', type: 'select', options: DP.geo.typeOptions, placeholder: 'Ville ou village ?' }) +
            '</div>' +
            DP.ui.field({ name: 'localite_nom', label: 'Nom de la ville ou du village (obligatoire)', placeholder: 'Ex. Kikwit, Gombe…' }) +
            '<div class="field-row">' +
              DP.ui.field({ name: 'password', label: 'Mot de passe', type: 'password', hint: 'Au moins 6 caractères (8 recommandés).' }) +
              DP.ui.field({ name: 'confirm', label: 'Confirmer le mot de passe', type: 'password' }) +
            '</div>' +
            '<div id="signup-photo" style="margin:.5rem 0 1rem">' + DP.photo.html({
              mode: 'form', alt: 'Photo de profil', label: 'Photo de profil (facultatif — JPG, PNG ou WebP, 3 Mo maximum)'
            }) + '</div>' +
            '<fieldset id="partner-fields" hidden style="border:1px solid var(--line);border-radius:12px;padding:1rem;margin:0">' +
              '<legend style="font-weight:700;padding:0 .3rem">Informations partenaire</legend>' +
              '<div class="form">' +
                DP.ui.field({ name: 'partner_category', label: 'Catégorie (obligatoire)', type: 'select', options: PARTNER_CAT_OPTIONS, placeholder: 'Choisissez…' }) +
                '<div class="field-row">' +
                  DP.ui.field({ name: 'legal_name', label: 'Raison sociale ou nom (obligatoire)' }) +
                  DP.ui.field({ name: 'representative', label: 'Représentant' }) +
                '</div>' +
                DP.ui.field({ name: 'sectors', label: 'Secteurs d’intervention', placeholder: 'Ex. agriculture, commerce' }) +
                DP.ui.field({ name: 'geography', label: 'Zone géographique', placeholder: 'Ex. Kinshasa, Lubumbashi' }) +
                '<div class="field-row">' +
                  DP.ui.field({ name: 'ticket_min', label: 'Ticket minimum (USD)', type: 'number', min: 0, step: 'any' }) +
                  DP.ui.field({ name: 'ticket_max', label: 'Ticket maximum (USD)', type: 'number', min: 0, step: 'any' }) +
                '</div>' +
                DP.ui.field({ name: 'description', label: 'Présentation', type: 'textarea', rows: 3 }) +
              '</div></fieldset>' +
            '<div class="field field-check"><label><input type="checkbox" name="consent" id="f-consent"> ' +
              'J’accepte les conditions et la politique de confidentialité <span class="muted">(à valider juridiquement)</span>.</label></div>' +
            '<div class="form-actions"><button class="btn btn-primary btn-block" type="submit">Créer mon compte</button></div>' +
          '</form>' +
          '<p class="small muted" style="margin-top:1rem">Vous ne recevrez l’accès à votre espace qu’après validation par l’Administrateur général.</p>' +
          '</div></div></div>';

        var form = el.querySelector('#f-signup');
        var pf = el.querySelector('#partner-fields');
        function syncRole() { pf.hidden = form.querySelector('input[name=requested_role]:checked').value !== 'partner'; }
        form.querySelectorAll('input[name=requested_role]').forEach(function (r) { r.addEventListener('change', syncRole); });
        syncRole();
        var photoCtl = DP.photo.bind(el.querySelector('#signup-photo'), { mode: 'form' });

        form.addEventListener('submit', async function (ev) {
          ev.preventDefault();
          var fd = new FormData(form);
          var v = function (k) { return String(fd.get(k) || '').trim(); };
          var role = v('requested_role');
          var btn = form.querySelector('[type=submit]');
          try {
            if (!v('nom') || !v('postnom') || !v('prenom')) throw new Error('Le nom, le post-nom et le prénom sont obligatoires.');
            var email = v('email').toLowerCase();
            if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Adresse e-mail invalide.');
            var pw = String(fd.get('password') || '');
            if (pw.length < 6) throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
            if (pw !== String(fd.get('confirm') || '')) throw new Error('Les deux mots de passe ne correspondent pas.');
            if (!fd.get('consent')) throw new Error('Vous devez accepter les conditions pour créer un compte.');
            var locErr = DP.geo.erreur({ province: v('province'), localite_type: v('localite_type'), localite_nom: v('localite_nom') });
            if (locErr) throw new Error(locErr);

            var meta = {
              requested_role: role, nom: v('nom'), postnom: v('postnom'), prenom: v('prenom'), phone: v('phone') || null,
              province: v('province'), localite_type: v('localite_type'), localite_nom: v('localite_nom')
            };
            if (role === 'partner') {
              if (!v('partner_category')) throw new Error('Choisissez la catégorie de votre organisation.');
              if (!v('legal_name')) throw new Error('Indiquez la raison sociale ou le nom de votre organisation.');
              var tmin = v('ticket_min') === '' ? null : Number(v('ticket_min'));
              var tmax = v('ticket_max') === '' ? null : Number(v('ticket_max'));
              if ((tmin !== null && tmin < 0) || (tmax !== null && tmax < 0)) throw new Error('Les tickets ne peuvent pas être négatifs.');
              if (tmin !== null && tmax !== null && tmin > tmax) throw new Error('Le ticket minimum ne peut pas dépasser le maximum.');
              Object.assign(meta, {
                partner_category: v('partner_category'), legal_name: v('legal_name'), representative: v('representative') || null,
                sectors: v('sectors') || null, geography: v('geography') || null, ticket_min: tmin, ticket_max: tmax,
                description: v('description') || null
              });
            }
            if (btn) btn.disabled = true;
            var photoFile = photoCtl.file();
            var res = await DP.api.signUp(email, pw, meta);
            if (res && res.access_token) {
              /* Session ouverte tout de suite : la photo est enregistrée avant la première page. */
              if (photoFile) {
                try { await DP.photo.saveProfile(photoFile); }
                catch (pe) { DP.ui.toast('Compte créé. La photo n’a pas pu être enregistrée : ajoutez-la dans Mon compte.', 'bad'); }
              }
              await DP.app.afterLogin(null);
              return;
            }
            el.querySelector('#signup-box').innerHTML = DP.ui.alert('ok',
              '<strong>Compte créé.</strong> Si une confirmation par e-mail est demandée, validez-la. ' +
              'L’Administrateur général examinera ensuite votre demande. Tant que votre compte n’est pas validé, vous n’avez accès à aucun espace.' +
              (photoFile ? '<p class="small">Votre photo n’a pas été gardée : ajoutez-la dans Mon compte après votre première connexion.</p>' : ''));
          } catch (e) {
            DP.ui.toast(DP.ui.errMsg(e), 'bad');
            if (btn) btn.disabled = false;
          }
        });
      }
    },
    {
      path: '/mot-de-passe-oublie', public: true, title: 'Mot de passe oublié',
      render: function (el) {
        el.innerHTML = head('Mot de passe oublié', 'Recevez un lien pour choisir un nouveau mot de passe.', 'Mot de passe oublié') +
          '<div class="auth-wrap"><div class="card"><div class="card-body">' +
          '<form class="form" id="f-reset">' +
            DP.ui.field({ name: 'email', label: 'Adresse e-mail du compte', type: 'email', required: true }) +
            '<div class="form-actions"><button class="btn btn-primary btn-block" type="submit">Envoyer le lien</button></div>' +
          '</form></div></div></div>';
        DP.ui.bindForm(el.querySelector('#f-reset'), async function (data) {
          await DP.api.resetPassword(data.email);
          return 'Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d’être envoyé.';
        });
      }
    },
    {
      path: '/en-attente', public: true, title: 'Statut du compte',
      render: async function (el) {
        var head0 = DP.ui.header('Statut de votre compte', '');
        if (!DP.api.uid) {
          el.innerHTML = head0 + DP.ui.alert('info', 'Connectez-vous pour voir le statut de votre compte.') +
            '<a class="btn btn-primary" href="#/connexion">Connexion</a>';
          return;
        }
        var p;
        try { p = await DP.app.loadProfile(); } catch (e) { el.innerHTML = head0 + DP.ui.errorBox(e); return; }
        if (!p) {
          el.innerHTML = head0 + DP.ui.alert('warn', 'Profil introuvable pour ce compte. Contactez l’administration.') +
            '<button class="btn btn-outline" type="button" data-logout>Se déconnecter</button>';
          return;
        }
        if (p.role === 'admin' || p.status === 'active') { location.hash = DP.app.homeFor(p.role); return; }

        var body;
        if (p.status === 'rejected') {
          body = DP.ui.alert('bad', '<strong>Votre demande n’a pas été acceptée.</strong>' +
            (p.rejection_reason ? '<br>Motif : ' + esc(p.rejection_reason) : '') +
            '<br>Vous pouvez écrire à l’administration depuis la page Contact pour obtenir des précisions.');
        } else if (p.status === 'suspended') {
          body = DP.ui.alert('warn', '<strong>Votre compte est suspendu.</strong>' +
            (p.rejection_reason ? '<br>Motif : ' + esc(p.rejection_reason) : '') +
            '<br>Contactez l’administration depuis la page Contact.');
        } else {
          body = DP.ui.alert('info', '<strong>Votre compte est en attente de validation par l’Administrateur général.</strong>' +
            '<br>Vous recevrez une notification dès la décision. Aucun espace n’est accessible avant validation.' +
            (p.requested_role ? '<br>Profil demandé : ' + esc(DP.labels.role[p.requested_role] || p.requested_role) : ''));
        }
        el.innerHTML = head0 + body +
          '<div class="btn-row"><a class="btn btn-outline" href="#/contact">Contacter l’administration</a>' +
          '<button class="btn btn-ghost" type="button" data-logout>Se déconnecter</button></div>';
        if (p.status === 'pending') watchValidation(el, head0);
      }
    }
  ]);

  /* Page « en attente » : le statut est relu toutes les 15 secondes. Dès que le compte est validé,
     la personne voit la confirmation avec la date et l’heure, puis peut commencer sans recharger la page. */
  function watchValidation(el, head0) {
    var timer = setInterval(async function () {
      if (!document.body.contains(el)) { clearInterval(timer); return; }
      var fresh;
      try { fresh = await DP.app.loadProfile(); } catch (e) { return; }
      if (!fresh || (fresh.role !== 'admin' && fresh.status !== 'active')) return;
      clearInterval(timer);
      var when = fresh.validated_at ? '<br>Validé le ' + DP.ui.esc(DP.ui.dateTime(fresh.validated_at)) + '.' : '';
      el.innerHTML = head0 +
        DP.ui.alert('ok', '<strong>Votre compte est validé.</strong>' + when +
          '<br>Vous pouvez commencer dès maintenant.') +
        '<div class="btn-row"><a class="btn btn-primary" href="' + DP.ui.esc(fresh.role === 'beneficiary' ? '#/espace/categorie' : DP.app.homeFor(fresh.role)) + '">Commencer</a></div>';
    }, 15000);
  }
})();
