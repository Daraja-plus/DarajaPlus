-- DarajaPlus — un Agent actif a toujours son quartier (migration du 30 novembre 2026)
--
-- Décision du promoteur (27 nov. 2026) : « Tout agent doit obligatoirement avoir son quartier. »
--
-- Les chemins existants le garantissent déjà :
--  - nomination (admin_affecter) et validation (admin_review_account) : le quartier est pris
--    par quartier_libre_pour_zone, qui lève une erreur si la zone est pleine (jamais de null) ;
--  - remplacement de titulaire (20261120120000) : le nouveau titulaire reprend le quartier de l'ancien.
--
-- La contrainte est une garantie de la base, quel que soit le chemin d'écriture.
--
-- Choix technique (à signaler) : la contrainte vise les Agents ACTIFS. Le remplacement de titulaire
-- suspend l'ancien compte et vide son quartier (20261120120000, étape 4). Une contrainte sans
-- exception bloquerait ce remplacement. Un compte suspendu n'est plus un Agent en poste.
--
-- Vérification (production, lecture seule, 30 nov. 2026) : 16 Agents, tous actifs, 0 sans quartier.
--
-- Migration appliquée en production le 1 déc. 2026, après accord du promoteur.
-- Test en transaction annulée avant application (5 cas).

alter table public.profiles
  add constraint profiles_agent_quartier_obligatoire
  check (role <> 'agent' or status <> 'active' or quartier_id is not null);

comment on constraint profiles_agent_quartier_obligatoire on public.profiles is
  'Un Agent actif a toujours un quartier (décision du 27 nov. 2026). Un compte suspendu (ancien titulaire remplacé) peut ne pas en avoir.';
