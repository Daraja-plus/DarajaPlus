-- DarajaPlus — rattrapage : attribuer leur établissement aux fiches déjà actives
--
-- Contexte : la migration 20261201120000 (attribution à l'acceptation de la catégorie) n'attribue rien
-- aux fiches déjà actives. Ce script les rattache, une seule fois, à l'établissement de leur place
-- (même quartier, même rue selon la catégorie, même place).
--
-- NE PAS LANCER sans l'accord écrit de l'Administrateur général. Deux effets à accepter :
--   1. une notification « Votre établissement est attribué » est envoyée à chaque bénéficiaire concerné ;
--   2. le journal d'audit prévient les Administrateurs pour chaque attribution (même règle que « Rendu public »).
--
-- Ordre :
--   a) migration 20261201120000 appliquée en production (préalable obligatoire) ;
--   b) lire l'aperçu (lecture seule) ;
--   c) lancer la partie « Application » après accord.
-- La partie « Application » est une seule transaction : si une fiche n'a pas d'établissement libre,
-- tout est annulé et rien n'est modifié. En cas d'erreur, lancer ROLLBACK avant de relancer.
--
-- Statut : partie « Application » lancée en production le 1 déc. 2026, après accord du promoteur.
-- Résultat : 13 établissements attribués, 0 conflit, 13 notifications « Votre établissement est attribué ».
-- Effet non prévu à l'écriture : la mise à jour sans changement de valeur a aussi déclenché le journal
-- d'audit existant de la table beneficiaries (13 entrées « beneficiaries · update »). Ce script ne doit pas
-- être relancé : il n'a plus d'objet (toutes les fiches actives sont attribuées).

-- =============================================================================
-- b) Aperçu : lecture seule
-- =============================================================================

select b.code as fiche,
       b.category,
       b.quartier_id,
       b.place_rue,
       e.code as etablissement,
       e.owner_profile_id as occupe_par
  from public.beneficiaries b
  left join public.etablissements e
    on e.quartier_id = b.quartier_id
   and e.rue = public.rue_numero_de_categorie(b.category)
   and e.place = b.place_rue
 where b.status = 'active'
   and b.user_id is not null
 order by b.code;


-- =============================================================================
-- c) Application : ne rien lancer avant l'accord
-- =============================================================================

begin;

do $$
declare
  v_manquantes integer;
begin
  select count(*) into v_manquantes
    from public.beneficiaries b
    left join public.etablissements e
      on e.quartier_id = b.quartier_id
     and e.rue = public.rue_numero_de_categorie(b.category)
     and e.place = b.place_rue
   where b.status = 'active'
     and b.user_id is not null
     and (e.code is null
          or (e.owner_profile_id is not null and e.owner_profile_id <> b.user_id));

  if v_manquantes > 0 then
    raise exception 'Rattrapage arrêté : % fiche(s) sans établissement libre à sa place. Rien n''a été modifié.', v_manquantes;
  end if;
end $$;

-- Mise à jour sans changement de valeur : elle déclenche etablissements_synchroniser
-- pour toutes les fiches actives, qui attribuent leur établissement.
update public.beneficiaries
   set status = status
 where status = 'active'
   and user_id is not null;

commit;
