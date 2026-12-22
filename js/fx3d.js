/* DarajaPlus — rendu 3D : inclinaison des tuiles selon le pointeur (souris ou stylet).
   Actif seulement quand <body> porte la classe « fx3d » (voir ROLES_3D dans app.js).
   Aucune bibliothèque : le relief lui-même est en CSS (section « Rendu 3D » de css/style.css).
   Sur écran tactile, ou si la personne a demandé moins d'animations, rien ne bouge : seul le relief reste. */
(function () {
  var TUILES = '.kpi, .rep li, .stat';
  var MAX = 9;                 /* inclinaison maximale, en degrés */
  var reduit = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var cur = null, raf = 0, px = 0, py = 0;

  function remettre(el) {
    if (!el) return;
    el.classList.remove('is-tilting');
    el.style.removeProperty('--rx'); el.style.removeProperty('--ry');
    el.style.removeProperty('--gx'); el.style.removeProperty('--gy');
    el.style.removeProperty('--sx'); el.style.removeProperty('--sy');
  }

  function appliquer() {
    raf = 0;
    if (!cur || !cur.isConnected) { cur = null; return; }
    var r = cur.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var x = Math.max(0, Math.min(1, (px - r.left) / r.width));
    var y = Math.max(0, Math.min(1, (py - r.top) / r.height));
    cur.classList.add('is-tilting');
    cur.style.setProperty('--ry', ((x - .5) * 2 * MAX).toFixed(2) + 'deg');
    cur.style.setProperty('--rx', ((.5 - y) * 2 * MAX).toFixed(2) + 'deg');
    cur.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
    cur.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
    /* L'ombre portée glisse à l'opposé de l'inclinaison, comme si la lumière restait en haut à gauche. */
    cur.style.setProperty('--sx', ((.5 - x) * 18).toFixed(1) + 'px');
    cur.style.setProperty('--sy', ((.5 - y) * 8).toFixed(1) + 'px');
  }

  document.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch' || reduit.matches || !document.body.classList.contains('fx3d')) {
      if (cur) { remettre(cur); cur = null; }
      return;
    }
    var t = e.target && e.target.closest ? e.target.closest(TUILES) : null;
    if (t !== cur) { remettre(cur); cur = t; }
    if (!cur) return;
    px = e.clientX; py = e.clientY;
    if (!raf) raf = requestAnimationFrame(appliquer);
  }, { passive: true });

  /* Le pointeur quitte la fenêtre : la tuile revient à plat. */
  document.addEventListener('pointerout', function (e) {
    if (!e.relatedTarget && cur) { remettre(cur); cur = null; }
  }, { passive: true });

  /* Changement de page : plus de tuile suivie. */
  window.addEventListener('hashchange', function () { remettre(cur); cur = null; });
})();
