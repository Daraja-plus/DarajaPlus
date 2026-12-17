/* DarajaPlus — démarrage de l'application.
   Ce code était auparavant écrit directement dans index.html. Il est placé dans un fichier à part
   pour que la politique de sécurité du navigateur (CSP) puisse interdire tout script écrit dans la page. */
/* Installation sur téléphone ou ordinateur : le bouton du pied de page n'apparaît que si le navigateur le propose. */
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  window.DP_installPrompt = e;
  document.documentElement.classList.add('can-install');
});
window.addEventListener('appinstalled', function () {
  window.DP_installPrompt = null;
  document.documentElement.classList.remove('can-install');
});
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('[data-install]');
  if (!b || !window.DP_installPrompt) return;
  window.DP_installPrompt.prompt();
  window.DP_installPrompt = null;
  document.documentElement.classList.remove('can-install');
});
/* Cache hors ligne : l'application s'ouvre même avec une connexion faible ou coupée. */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}

/* Polices Google : chargées sans bloquer l'affichage (la feuille est d'abord en « print », puis passe en « all »). */
(function () {
  var l = document.getElementById('fonts-css');
  if (!l) return;
  function on() { l.media = 'all'; }
  if (l.sheet) on(); else l.addEventListener('load', on);
})();

DP.start();
