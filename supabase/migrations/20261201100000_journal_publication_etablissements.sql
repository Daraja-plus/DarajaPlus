-- DarajaPlus — trace des publications d'établissements (migration du 1 déc. 2026)
--
-- Décision (1 déc. 2026, « fais ce qui est mieux ») : chaque changement de « Rendu public »
-- est journalisé dans le journal d'audit existant (audit_logs), avec l'acteur, la date et
-- l'état avant et après. Le journal est déjà consultable par l'Administrateur (page « Journal d'audit »).
--
-- Réutilise le déclencheur audit_row() employé pour les autres tables (profils, projets, réglages) :
-- il prévient aussi les Administrateurs, comme pour les autres changements journalisés.
--
-- Seul un changement réel de la colonne publie est journalisé : pas de doublon si la valeur ne change pas.
-- Les créations des 5 000 établissements (30 nov.) ne sont pas journalisées : elles ont précédé ce déclencheur.
-- Les changements de propriétaire (P2) devront être ajoutés à ce déclencheur quand P2 existera.
--
-- Migration appliquée en production le 1 déc. 2026, après accord du promoteur.
-- Test en transaction annulée avant application. Vérifiée après application :
-- déclencheur présent et actif, journal d'audit inchangé (403 lignes), 5 000 établissements, 0 publié.

create trigger audit_etablissements_publie
  after update of publie on public.etablissements
  for each row
  when (old.publie is distinct from new.publie)
  execute function public.audit_row();
