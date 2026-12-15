/* Helpers d'interface communs : formatage, tableaux, formulaires, modales, notifications. */
(function () {
  var DP = window.DP;

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function money(amount, currency) {
    if (amount === null || amount === undefined || amount === '') return '—';
    var n = Number(amount);
    var s = n.toLocaleString('fr-FR', { maximumFractionDigits: currency === 'FC' ? 0 : 2 }).replace(/[  ]/g, ' ');
    return s + ' ' + (currency || 'USD');
  }

  function date(d) {
    if (!d) return '—';
    var x = new Date(d);
    if (isNaN(x)) return esc(d);
    return x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function dateTime(d) {
    if (!d) return '—';
    var x = new Date(d);
    if (isNaN(x)) return esc(d);
    return x.toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function errMsg(e) { return (e && e.message) ? e.message : String(e); }

  /* 60 → « 2 mois » (1 mois = 30 jours). Les anciennes commandes comptées en jours restent lisibles : 45 → « 45 jours ». */
  function duration(days) {
    var n = Number(days) || 0;
    if (n >= 30 && n % 30 === 0) return (n / 30) + ' mois';
    return n + ' jour' + (n > 1 ? 's' : '');
  }

  /* 3000 FC au taux de 2300 FC pour 1 USD → « 1,30 USD » (équivalent indicatif). */
  function usdOf(fc, fx) {
    var r = Number(fx) || 0;
    if (!r) return '';
    return (Number(fc) / r).toFixed(2).replace('.', ',') + ' USD';
  }

  /* ---- Labels métier (statuts, rôles, catégories) ---- */
  DP.labels = {
    role: {
      admin: 'Administrateur général', host: 'Hôte territorial', agent: 'Agent',
      beneficiary: 'Bénéficiaire', partner: 'Partenaire'
    },
    category: { ba: 'Ba — Alpha', bb: 'Bb — Bêta', bg: 'Bg — Gamma' },
    categoryShort: { ba: 'Ba', bb: 'Bb', bg: 'Bg' },
    partnerCategory: {
      institution_financiere: 'Institution financière',
      investisseur: 'Investisseur / particulier financeur',
      incubateur: 'Incubateur / structure d’accompagnement',
      autre: 'Autre (à définir)'
    },
    status: {
      pending: 'En attente', active: 'Actif', rejected: 'Refusé', suspended: 'Suspendu',
      draft: 'Brouillon', incomplete: 'Incomplet', to_verify: 'À vérifier', archived: 'Archivé',
      ready: 'Prêt à présenter', in_progress: 'En cours', closed: 'Clôturé',
      requested: 'Demande envoyée', approved_admin: 'Validée par l’administrateur',
      refused_admin: 'Refusée par l’administrateur', consent_given: 'Consentement donné',
      transmitted: 'Documents autorisés transmis', under_study: 'En étude par le partenaire',
      complement_requested: 'Complément demandé', accepted: 'Acceptée', refused: 'Refusée',
      cancelled: 'Annulée', pending_payment: 'En attente de paiement', published: 'Publiée',
      hidden: 'Masquée', expired: 'Expirée', paid: 'Payée', open: 'Ouvert', full: 'Complet',
      running: 'En cours', visible: 'Visible', confirmed: 'Confirmé', validated: 'Validé'
    },
    audience: {
      all: 'Toute la plateforme', zone: 'Ma zone', quartier: 'Mon quartier', rue: 'Ma rue', agent_beneficiaries: 'Mes bénéficiaires'
    },
    rue: { R1: 'R1 — entreprises moyennes (Gamma)', R2: 'R2 — petites entreprises (Bêta)', R3: 'R3 — microentreprises (Alpha)' }
  };

  var tones = {
    active: 'ok', validated: 'ok', published: 'ok', accepted: 'ok', ready: 'ok', visible: 'ok', paid: 'ok', confirmed: 'ok',
    pending: 'warn', requested: 'warn', to_verify: 'warn', incomplete: 'warn', pending_payment: 'warn',
    complement_requested: 'warn', under_study: 'warn', draft: 'muted', archived: 'muted', closed: 'muted',
    cancelled: 'muted', expired: 'muted', hidden: 'muted',
    rejected: 'bad', refused: 'bad', refused_admin: 'bad', suspended: 'bad'
  };

  function badge(status) {
    var label = DP.labels.status[status] || status || '—';
    return '<span class="badge badge-' + (tones[status] || 'info') + '">' + esc(label) + '</span>';
  }

  /* ---- Icônes de DarajaPlus (assets/icons) ----
     Treize repères : Administrateur, Hôte, Partenaire, Agent, Ba, Bb, Bg, MPME, Cité, Zone, Quartier, Rue, Carrefour.
     « ico » : version compacte et carrée, pour les listes, les titres et les menus ; le texte voisin dit toujours le nom.
     « tile » : tuile complète avec son libellé, pour les légendes et les grands espaces. */
  var ICO_NAMES = ['administrateur', 'hote', 'partenaire', 'agent', 'ba', 'bb', 'bg', 'mpme', 'cite', 'zone', 'quartier', 'rue', 'carrefour'];
  var ROLE_ICO = { admin: 'administrateur', host: 'hote', agent: 'agent', partner: 'partenaire', beneficiary: 'mpme' };
  function ico(name, size, label, cls) {
    if (ICO_NAMES.indexOf(name) === -1) return '';
    size = size || 24;
    return '<img class="dp-ico' + (cls ? ' ' + cls : '') + '" src="assets/icons/' + name + '-sq.webp" width="' + size + '" height="' + size + '" ' +
      (label ? 'alt="' + esc(label) + '"' : 'alt="" aria-hidden="true"') + ' decoding="async">';
  }
  function tile(name, width, label) {
    if (ICO_NAMES.indexOf(name) === -1) return '';
    width = width || 96;
    return '<img class="dp-tile" src="assets/icons/' + name + '.webp" width="' + width + '" height="' + Math.round(width * 239 / 152) + '" ' +
      'alt="' + esc(label || '') + '" loading="lazy" decoding="async">';
  }
  /* Icône d'un rôle ; un bénéficiaire catégorisé prend l'icône de sa catégorie (Ba, Bb ou Bg). */
  function roleIcoName(role, category) {
    if (role === 'beneficiary' && category && ICO_NAMES.indexOf(category) !== -1) return category;
    return ROLE_ICO[role] || '';
  }
  function roleChip(role, category, size) {
    var name = roleIcoName(role, category);
    var label = DP.labels.role[role] || role || '—';
    return (name ? ico(name, size || 22) + ' ' : '') + '<span>' + esc(label) + '</span>';
  }

  function categoryBadge(cat) {
    if (!cat) return '<span class="muted">—</span>';
    return '<span class="badge badge-cat cat-' + esc(cat) + '">' + ico(cat, 16) + esc(DP.labels.categoryShort[cat] || cat) + '</span>';
  }

  /* ---- Structures ---- */
  /* Icône d'un titre de page, quand le titre désigne l'un des treize repères (une icône passée en 4e argument l'emporte). */
  var TITLE_ICO = {
    'Hôtes et zones': 'hote', 'Tableau de zone': 'zone', 'Agents': 'agent', 'Mes Agents': 'agent', 'Mon espace Agent': 'agent',
    'Partenaires': 'partenaire', 'Mon profil partenaire': 'partenaire',
    'Carrefours': 'carrefour', 'Carrefours de ma zone': 'carrefour', 'Mes Carrefours': 'carrefour',
    'Territoires': 'cite', 'Visiter la Cité 1 DarajaPlus': 'cite', 'Voir les autres établissements': 'mpme', 'Mes entreprises': 'mpme'
  };
  function header(title, subtitle, actionsHtml, iconName) {
    var name = iconName === undefined ? TITLE_ICO[title] : iconName;
    return '<div class="page-head"><div><h1>' + (name ? ico(name, 40, '', 'head-ico') : '') + esc(title) + '</h1>' +
      (subtitle ? '<p class="page-sub">' + esc(subtitle) + '</p>' : '') + '</div>' +
      (actionsHtml ? '<div class="page-actions">' + actionsHtml + '</div>' : '') + '</div>';
  }

  function card(title, bodyHtml, actionsHtml) {
    return '<div class="card">' + (title ? '<div class="card-head"><h2>' + esc(title) + '</h2>' +
      (actionsHtml ? '<div class="card-actions">' + actionsHtml + '</div>' : '') + '</div>' : '') +
      '<div class="card-body">' + (bodyHtml || '') + '</div></div>';
  }

  function stat(label, value, hint, tone) {
    return '<div class="stat' + (tone ? ' stat-' + tone : '') + '"><div class="stat-value">' + esc(value) +
      '</div><div class="stat-label">' + esc(label) + '</div>' +
      (hint ? '<div class="stat-hint">' + esc(hint) + '</div>' : '') + '</div>';
  }

  function stats(items) {
    return '<div class="stats">' + items.map(function (i) { return stat(i[0], i[1], i[2], i[3]); }).join('') + '</div>';
  }

  /* Carte d'indicateur compacte (tableau de bord de l'Administrateur) : icône, valeur, libellé, aide et jauge facultative.
     item : { label, value?, hint?, max?, tone?, ico?, svg?, href?, wide? }
       icon = repère illustré (assets/icons) ou dessin en ligne de DP.icon ; sans valeur : carte-lien simple ; primary = action principale (carte verte).
       max  = capacité prévue : affiche « valeur / max » et une jauge ; tone « warn » = élément à traiter ; href = la carte devient un lien. */
  function kpi(i) {
    var val = i.value === undefined || i.value === null ? null : i.value;
    var max = Number(i.max) || 0;
    var n = Number(val) || 0;
    var pct = max ? Math.min(100, Math.max(n > 0 ? 2 : 0, Math.round(n * 1000 / max) / 10)) : 0;
    /* « icon » accepte un repère illustré ou un dessin en ligne ; « ico » et « svg » restent acceptés. */
    var icoName = i.ico || (i.icon && ICO_NAMES.indexOf(i.icon) !== -1 ? i.icon : '');
    var svgName = i.svg || (!icoName && i.icon) || 'bars';
    var image = icoName ? ico(icoName, 34, '', 'kpi-img')
      : '<span class="kpi-chip">' + (DP.icon ? DP.icon(svgName, 20) : '') + '</span>';
    var cls = 'kpi' + (i.tone === 'warn' ? ' kpi-warn' : '') + (val === null ? ' kpi-cta' : '') + (i.primary ? ' kpi-primary' : '') + (i.wide ? ' kpi-wide' : '');
    var inner = '<span class="kpi-top"><span class="kpi-ico">' + image + '</span><span class="kpi-body">' +
      (val === null ? '' : '<span class="kpi-val">' + esc(val) + (max ? '<small>/ ' + esc(max.toLocaleString('fr-FR').replace(/[\u00a0\u202f]/g, '\u00a0')) + '</small>' : '') + '</span>') +
      '<span class="kpi-lbl">' + esc(i.label) + '</span>' +
      (i.hint ? '<span class="kpi-hint">' + esc(i.hint) + '</span>' : '') + '</span></span>' +
      (max ? '<span class="kpi-bar" role="img" aria-label="' + esc(n + ' sur ' + max) + '"><i style="width:' + pct + '%"></i></span>' : '');
    return i.href ? '<a class="' + cls + '" href="' + esc(i.href) + '">' + inner + '</a>' : '<div class="' + cls + '">' + inner + '</div>';
  }

  /* Un groupe de cartes d'indicateurs sous un titre ; « cols » = 3 ou 4 : nombre de colonnes sur grand écran. */
  function kpiGroup(title, items, cols) {
    return '<section class="dash-group">' + (title ? '<h2 class="dash-title">' + esc(title) + '</h2>' : '') +
      '<div class="kpis kpis-' + (cols || 3) + '">' + items.map(kpi).join('') + '</div></section>';
  }

  /* Accès rapides : cartes-liens compactes. items : [libellé, adresse, icône, action principale ?] */
  function quick(title, items, cols) {
    return kpiGroup(title || 'Accès rapides', items.map(function (x) {
      return { label: x[0], href: x[1], icon: x[2], primary: !!x[3] };
    }), cols || 3);
  }

  /* columns: [{label, render(row) -> html, key?, cls?}] */
  function table(columns, rows, emptyText) {
    if (!rows || !rows.length) return empty(emptyText || 'Aucun élément pour le moment.');
    var head = columns.map(function (c) { return '<th class="' + (c.cls || '') + '">' + esc(c.label) + '</th>'; }).join('');
    var body = rows.map(function (r) {
      return '<tr>' + columns.map(function (c) {
        var v = c.render ? c.render(r) : esc(r[c.key]);
        return '<td class="' + (c.cls || '') + '" data-label="' + esc(c.label) + '">' + (v === undefined || v === null ? '' : v) + '</td>';
      }).join('') + '</tr>';
    }).join('');
    return '<div class="table-wrap"><table class="table"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>';
  }

  function empty(msg) { return '<div class="empty">' + esc(msg) + '</div>'; }

  function alert(kind, html) { return '<div class="alert alert-' + (kind || 'info') + '">' + html + '</div>'; }

  function loading(el) { el.innerHTML = '<div class="loading" role="status">Chargement…</div>'; }

  function errorBox(e) {
    return alert('bad', '<strong>Une erreur est survenue.</strong> ' + esc(errMsg(e)));
  }

  /* ---- Formulaires ---- */
  /* opts: {name, label, type, value, required, options:[[val,label]], hint, placeholder, min, max, rows, full, disabled} */
  function field(o) {
    var id = 'f_' + o.name + '_' + Math.random().toString(36).slice(2, 7);
    var req = o.required ? ' required' : '';
    var attrs = ' name="' + esc(o.name) + '" id="' + id + '"' + req + (o.disabled ? ' disabled' : '') +
      (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') +
      (o.min !== undefined ? ' min="' + o.min + '"' : '') + (o.max !== undefined ? ' max="' + o.max + '"' : '') +
      (o.step ? ' step="' + o.step + '"' : '') + (o.dataType ? ' data-type="' + o.dataType + '"' : '');
    var input;
    var val = o.value === undefined || o.value === null ? '' : o.value;
    if (o.type === 'select') {
      input = '<select class="input"' + attrs + '>' + (o.placeholder ? '<option value="">' + esc(o.placeholder) + '</option>' : '') +
        (o.options || []).map(function (opt) {
          return '<option value="' + esc(opt[0]) + '"' + (String(opt[0]) === String(val) ? ' selected' : '') + '>' + esc(opt[1]) + '</option>';
        }).join('') + '</select>';
    } else if (o.type === 'textarea') {
      input = '<textarea class="input" rows="' + (o.rows || 4) + '"' + attrs + '>' + esc(val) + '</textarea>';
    } else if (o.type === 'checkbox') {
      return '<div class="field field-check' + (o.full ? ' field-full' : '') + '"><label><input type="checkbox" name="' + esc(o.name) + '" id="' + id + '"' +
        (o.value ? ' checked' : '') + '> ' + esc(o.label) + '</label>' + (o.hint ? '<div class="hint">' + esc(o.hint) + '</div>' : '') + '</div>';
    } else {
      input = '<input class="input" type="' + (o.type || 'text') + '" value="' + esc(val) + '"' + attrs + '>';
    }
    return '<div class="field' + (o.full ? ' field-full' : '') + '"><label for="' + id + '">' + esc(o.label) +
      (o.required ? ' <span class="req" aria-hidden="true">*</span>' : '') + '</label>' + input +
      (o.hint ? '<div class="hint">' + esc(o.hint) + '</div>' : '') + '</div>';
  }

  /* Lit les valeurs d'un formulaire. data-type="number" -> nombre ; checkbox -> booléen. */
  function formData(form) {
    var out = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled) return;
      if (el.type === 'checkbox') { out[el.name] = el.checked; return; }
      var v = el.value;
      if (el.dataset.type === 'number') v = v === '' ? null : Number(v);
      else if (el.dataset.type === 'nullable') v = v === '' ? null : v;
      else v = v.trim();
      out[el.name] = v;
    });
    return out;
  }

  /* Attache un gestionnaire de soumission : désactive le bouton, affiche le retour, gère les erreurs. */
  function bindForm(form, handler, okMessage) {
    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var btn = form.querySelector('[type=submit]');
      var old = btn ? btn.innerHTML : '';
      if (btn) { btn.disabled = true; btn.innerHTML = 'Patientez…'; }
      try {
        var result = await handler(formData(form), form);
        var msg = typeof result === 'string' ? result : okMessage;
        if (msg) toast(msg, 'ok');
        if (result !== false && form.dataset.reset !== 'false') form.reset();
      } catch (e) {
        toast(errMsg(e), 'bad');
      } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = old; }
      }
    });
  }

  /* ---- Notifications légères ---- */
  function toast(msg, kind) {
    var host = document.getElementById('toasts');
    if (!host) return;
    var el = document.createElement('div');
    el.className = 'toast toast-' + (kind || 'info');
    el.setAttribute('role', kind === 'bad' ? 'alert' : 'status');
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(function () { el.classList.add('toast-out'); }, 3800);
    setTimeout(function () { el.remove(); }, 4300);
  }

  /* ---- Modale et confirmation ---- */
  function modal(title, bodyHtml, footerHtml) {
    var wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="modal-head"><h2>' + esc(title) + '</h2><button type="button" class="btn btn-ghost btn-sm" data-close aria-label="Fermer">✕</button></div>' +
      '<div class="modal-body">' + bodyHtml + '</div>' +
      (footerHtml ? '<div class="modal-foot">' + footerHtml + '</div>' : '') + '</div>';
    document.body.appendChild(wrap);
    function close() { wrap.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    wrap.addEventListener('click', function (e) { if (e.target === wrap || e.target.hasAttribute('data-close')) close(); });
    document.addEventListener('keydown', onKey);
    return { el: wrap, close: close };
  }

  function confirmBox(message, okLabel) {
    return new Promise(function (resolve) {
      var m = modal('Confirmation', '<p>' + esc(message) + '</p>',
        '<button type="button" class="btn btn-outline" data-cancel>Annuler</button> <button type="button" class="btn btn-primary" data-ok>' + esc(okLabel || 'Confirmer') + '</button>');
      m.el.querySelector('[data-cancel]').addEventListener('click', function () { m.close(); resolve(false); });
      m.el.querySelector('[data-ok]').addEventListener('click', function () { m.close(); resolve(true); });
      m.el.addEventListener('click', function (e) { if (e.target === m.el) resolve(false); });
    });
  }

  DP.ui = {
    esc: esc, money: money, date: date, dateTime: dateTime, errMsg: errMsg, duration: duration, usdOf: usdOf,
    badge: badge, categoryBadge: categoryBadge,
    ico: ico, tile: tile, roleChip: roleChip, roleIcoName: roleIcoName,
    header: header, card: card, stat: stat, stats: stats, kpi: kpi, kpiGroup: kpiGroup, quick: quick, table: table, empty: empty,
    alert: alert, loading: loading, errorBox: errorBox,
    field: field, formData: formData, bindForm: bindForm,
    toast: toast, modal: modal, confirm: confirmBox
  };
})();
