-- DarajaPlus — attribution de l'établissement à l'acceptation de la catégorie (migration du 1 déc. 2026)
--
-- Décisions du promoteur (1 déc. 2026, réponses à la question sur le moment et le numéro) :
--  1. L'établissement est attribué à l'acceptation de la catégorie, et non à la validation du compte.
--     À ce moment, la catégorie, l'Agent (donc le quartier) et la place sont connus.
--  2. L'établissement attribué est celui de même quartier, même rue (R1 Gamma, R2 Bêta, R3 Alpha)
--     et même place que la fiche (beneficiaries.place_rue). Les codes AH… ne changent pas.
-- Décisions antérieures reprises ici : un établissement libre par personne, dans le quartier de l'Agent ;
-- un compte peut avoir plusieurs établissements (une seule fiche active par place dans ce cas) ;
-- les places par quartier sont 10 en R1, 30 en R2, 60 en R3, égales aux quotas des Agents.
--
-- Cohérence : un établissement n'a au plus qu'un propriétaire, celui de la fiche active qui occupe
-- sa place. Le déclencheur est au niveau de l'instruction : à chaque mise à jour des fiches, il libère
-- d'abord les établissements dont la place a changé ou été quittée, puis attribue les nouvelles places.
-- Un renumérotage de place ou un changement de compte reste donc cohérent.
--
-- Trace : chaque changement de propriétaire est journalisé (audit_row), comme le « Rendu public ».
-- Ce journal prévient aussi les Administrateurs : une notification par attribution.
--
-- Fiches déjà actives (13 au 1er déc. 2026) : cette migration n'attribue rien à elle seule. Leur rattachement
-- se fait ensuite par supabase/scripts/etablissements_rattrapage.sql, après accord.
--
-- Migration appliquée en production le 1 déc. 2026, après accord du promoteur. Tests en transaction annulée :
--   attribution, changement de catégorie, archivage, réactivation, remplacement de compte, nom, refus,
--   trace (7 changements de propriétaire) : OK ;
--   rattrapage des 13 fiches actives : OK en test, puis appliqué en production : 13 établissements
--   attribués, 0 conflit, 13 notifications « Votre établissement est attribué ».

-- -----------------------------------------------------------------------------
-- 1. Numéro de rue selon la catégorie (1 = R1 Gamma, 2 = R2 Bêta, 3 = R3 Alpha)
-- -----------------------------------------------------------------------------

create or replace function public.rue_numero_de_categorie(p_category text)
returns smallint
language sql
immutable
set search_path = public
as $$
  select (case p_category when 'bg' then 1 when 'bb' then 2 when 'ba' then 3 end)::smallint
$$;

revoke all on function public.rue_numero_de_categorie(text) from public, anon, authenticated;


-- -----------------------------------------------------------------------------
-- 2. Synchronisation des établissements avec les fiches (une passe par instruction)
-- -----------------------------------------------------------------------------

create or replace function public.etablissements_synchroniser()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  r record;
  v_code text;
begin
  -- 1. Libérer : l'établissement occupé par l'ancienne place d'une fiche qui a changé de place,
  --    de quartier, de catégorie, de compte ou qui n'est plus active.
  update public.etablissements e
     set owner_profile_id = null
   where e.owner_profile_id is not null
     and exists (
       select 1
         from anciens a
         join nouveaux n on n.id = a.id
        where a.user_id = e.owner_profile_id
          and a.category is not null
          and a.place_rue is not null
          and e.quartier_id = a.quartier_id
          and e.rue = public.rue_numero_de_categorie(a.category)
          and e.place = a.place_rue
          and (n.status is distinct from 'active'
               or n.user_id is distinct from a.user_id
               or n.quartier_id is distinct from a.quartier_id
               or n.category is distinct from a.category
               or n.place_rue is distinct from a.place_rue));

  -- 2. Attribuer : chaque fiche active reçoit l'établissement de sa place.
  for r in
    select n.id, n.user_id, n.quartier_id, n.category, n.place_rue
      from nouveaux n
     where n.status = 'active'
       and n.user_id is not null
       and n.quartier_id is not null
       and n.category is not null
       and n.place_rue is not null
  loop
    update public.etablissements e
       set owner_profile_id = r.user_id
     where e.quartier_id = r.quartier_id
       and e.rue = public.rue_numero_de_categorie(r.category)
       and e.place = r.place_rue
       and e.owner_profile_id is null
    returning e.code into v_code;

    if found then
      insert into public.notifications (recipient_id, kind, title, body, link) values
        (r.user_id, 'compte', 'Votre établissement est attribué',
         'Votre établissement porte le code ' || v_code
           || '. Vous pouvez lui donner son nom dans votre espace.',
         '#/espace');
    elsif not exists (
      select 1 from public.etablissements e
       where e.quartier_id = r.quartier_id
         and e.rue = public.rue_numero_de_categorie(r.category)
         and e.place = r.place_rue
         and e.owner_profile_id = r.user_id
    ) then
      raise exception 'Établissement introuvable ou déjà occupé pour la place % de ce quartier', r.place_rue;
    end if;
  end loop;

  return null;
end $$;

revoke all on function public.etablissements_synchroniser() from public, anon, authenticated;

drop trigger if exists etablissements_synchroniser on public.beneficiaries;
create trigger etablissements_synchroniser
  after update on public.beneficiaries
  referencing old table as anciens new table as nouveaux
  for each statement execute function public.etablissements_synchroniser();


-- -----------------------------------------------------------------------------
-- 3. Trace des changements de propriétaire (même journal que « Rendu public »)
-- -----------------------------------------------------------------------------

drop trigger if exists audit_etablissements_proprietaire on public.etablissements;
create trigger audit_etablissements_proprietaire
  after update of owner_profile_id on public.etablissements
  for each row
  when (old.owner_profile_id is distinct from new.owner_profile_id)
  execute function public.audit_row();


-- -----------------------------------------------------------------------------
-- 4. Lecture et nom : le propriétaire voit son établissement et peut le nommer
-- -----------------------------------------------------------------------------

create or replace function public.mes_etablissements()
returns table (
  code text,
  zone_id smallint,
  quartier_rang smallint,
  rue smallint,
  categorie text,
  place smallint,
  ordre integer,
  nom text
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select e.code, e.zone_id, e.quartier_rang, e.rue, e.categorie, e.place, e.ordre, e.nom
    from public.etablissements e
   where e.owner_profile_id = auth.uid()
   order by e.ordre
$$;

revoke all on function public.mes_etablissements() from public, anon;
grant execute on function public.mes_etablissements() to authenticated;

create or replace function public.etablissement_nommer(p_code text, p_nom text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_nom text := trim(coalesce(p_nom, ''));
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if char_length(v_nom) < 2 or char_length(v_nom) > 120 then
    raise exception 'Le nom doit compter entre 2 et 120 caractères';
  end if;

  update public.etablissements
     set nom = v_nom
   where code = p_code
     and owner_profile_id = auth.uid();

  if not found then
    raise exception 'Établissement introuvable ou non attribué à votre compte';
  end if;
end $$;

revoke all on function public.etablissement_nommer(text, text) from public, anon;
grant execute on function public.etablissement_nommer(text, text) to authenticated;
