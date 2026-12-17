/* DarajaPlus — page « hors ligne » : recharge la page au retour d'Internet ou au clic sur « Réessayer ».
   Code placé dans un fichier à part (et non dans offline.html) pour respecter la politique de sécurité CSP. */
window.addEventListener('online', function () { location.reload(); });
document.getElementById('retry').addEventListener('click', function () { location.reload(); });
