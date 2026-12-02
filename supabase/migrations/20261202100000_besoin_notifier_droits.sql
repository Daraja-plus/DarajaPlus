-- DarajaPlus — P3 : droits de la fonction de notification des besoins (2 déc. 2026)
--
-- Le conseiller de sécurité Supabase signale que besoin_notifier_admins peut être appelée par le rôle anon
-- via /rest/v1/rpc. C'est une fonction de déclencheur : elle n'a aucune raison d'être appelable directement.
-- Le déclencheur reste actif sans cette permission : PostgreSQL ne vérifie EXECUTE qu'à la création du
-- déclencheur, ce qui a été contrôlé en transaction annulée avant application.

revoke all on function public.besoin_notifier_admins() from public, anon, authenticated;
