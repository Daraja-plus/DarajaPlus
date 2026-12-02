-- DarajaPlus — P3 : retrait de la notification « besoin » (choix (a), 2 déc. 2026)
--
-- Constat du 2 déc. : le journal d'audit (audit_row, table audit_besoins_etablissement) notifie déjà
-- tous les Administrateurs actifs à chaque ajout, modification ou suppression de besoin.
-- Le déclencheur besoins_notifier_admins ajoutait une seconde notification pour les mêmes changements.
-- Choix du promoteur : garder le journal seul, comme pour les autres tables.
--
-- Effet : les Administrateurs reçoivent une seule notification par changement (type « audit »).
-- Le journal lui-même (audit_besoins_etablissement) n'est pas modifié.
-- Aucune donnée n'est supprimée. Les fonctions de besoin n'écrivaient pas de notification directement.

drop trigger if exists besoins_notifier_admins on public.besoins_etablissement;
drop function if exists public.besoin_notifier_admins();
