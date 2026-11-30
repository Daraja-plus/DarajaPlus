-- DarajaPlus — les 5 000 établissements (migration P1, 26 novembre 2026)
--
-- Décisions du promoteur (26 novembre 2026) :
--  1. Les 5 000 établissements existent dès maintenant, libres ou occupés
--     (50 quartiers × 100 : 10 en R1 Gamma, 30 en R2 Bêta, 60 en R3 Alpha).
--  2. Ils sont verrouillés. Seuls l'Administrateur, les Hôtes (leur zone) et les Agents
--     (leur quartier) les voient. Les partenaires n'en voient aucun à ce stade.
--  3. Chaque établissement a un code permanent, créé avec lui :
--       DP-C1-Z{zone}Q{rang}R{rue}P{place}-H{zone}A{rang}{catégorie}{ordre}
--     Exemple : DP-C1-Z1Q1R1P1-H1A1Bg1.
--  4. Pas d'attribution ici. Un établissement se libère ou s'occupe seulement
--     quand l'attribution (P2) le donne à une personne.
--  5. Visibilité de la Cité 1 (27 nov.) : bénéficiaire = toute la Cité 1 ; Hôte = sa zone ;
--     Agent = son quartier ; partenaire = seulement les établissements rendus publics par
--     l'Administrateur (colonne publie). Propriétaire et nom ne sortent jamais de la vue.
--
-- Choix techniques (à valider) :
--  - Table distincte de `establishments`. Les 3 entreprises existantes ne sont pas touchées.
--    Le déclencheur protect_establishment réécrit la classe à l'insertion : il ne convient pas
--    à 5 000 emplacements créés par l'Administrateur.
--  - La catégorie suit la rue (R1 = Bg, R2 = Bb, R3 = Ba), comme dans 20261120110000.
--  - Exemple corrigé : le message du promoteur associait R1 à « Ba1 ». La règle validée
--    (R1 = Gamma) l'emporte : le code porte Bg1, pas Ba1.
--  - « DP-C1 » est le même pour tous les codes : une seule Cité contient toutes les zones.
--    Ce sont les autres segments (zone, quartier, rue, place, hôte, agent, catégorie, ordre)
--    qui varient d'un emplacement à l'autre. Le code d'un emplacement ne change jamais.
--  - Le suffixe « ordre » est numéroté dans toute la Cité, par catégorie (Bg1 à Bg500, etc.).
--    Décidé le 27 nov. : numérotation dans toute la Cité.
--
-- Migration appliquée en production le 30 nov. 2026, après accord du promoteur.
-- Vérification en production (lecture seule) : 5 000 libres, 0 occupé, 0 publié, 100 par quartier.

-- -----------------------------------------------------------------------------
-- 1. Table
-- -----------------------------------------------------------------------------

create table public.etablissements (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique,
  cite             smallint not null default 1 check (cite = 1),
  zone_id          smallint not null references public.zones(id),
  quartier_id      integer not null references public.quartiers(id),
  quartier_rang    smallint not null check (quartier_rang between 1 and 10),
  rue              smallint not null check (rue in (1, 2, 3)),
  categorie        text not null check (categorie in ('ba', 'bb', 'bg')),
  place            smallint not null check (place >= 1),
  ordre            integer not null check (ordre >= 1),
  owner_profile_id uuid references public.profiles(id),
  nom              text,
  publie           boolean not null default false,
  statut           text generated always as (
                     case when owner_profile_id is null then 'libre' else 'occupe' end
                   ) stored,
  created_at       timestamptz not null default now(),
  constraint etablissements_rue_categorie check (
    (rue = 1 and categorie = 'bg') or (rue = 2 and categorie = 'bb') or (rue = 3 and categorie = 'ba')
  ),
  constraint etablissements_place_unique unique (quartier_id, rue, place),
  constraint etablissements_ordre_unique unique (categorie, ordre)
);

create index etablissements_owner_idx on public.etablissements (owner_profile_id);
create index etablissements_zone_quartier_idx on public.etablissements (zone_id, quartier_id);

-- -----------------------------------------------------------------------------
-- 2. Verrouillage : lecture seulement, selon le rôle ; aucune écriture directe
-- -----------------------------------------------------------------------------

alter table public.etablissements enable row level security;

revoke all on public.etablissements from anon, authenticated;
grant select on public.etablissements to authenticated;

-- Lecture de la table : l'Administrateur (tout, y compris les propriétaires) et le propriétaire
-- de son propre établissement. Hôtes, Agents, partenaires et bénéficiaires ne lisent pas la table :
-- ils passent par la vue ci-dessous, qui ne contient ni propriétaire, ni nom.
create policy etablissements_read on public.etablissements
  for select to authenticated
  using (
    is_admin()
    or owner_profile_id = auth.uid()
  );

-- Vue « visite de la Cité 1 » : ce que chaque compte actif voit, avec le code, la catégorie et le statut.
-- Jamais de propriétaire, de nom ni de total : ceux-ci restent réservés à l'Administrateur (table).
--  - Bénéficiaire : toute la Cité 1 (réponse du promoteur, 26 nov.).
--  - Hôte : les établissements de sa zone (réponse du 27 nov.).
--  - Agent : les établissements de son quartier (réponse du 27 nov.). Sans quartier : aucun.
--  - Partenaire : seulement les établissements rendus publics par l'Administrateur (27 nov.).
--  - Administrateur : tout.
create view public.etablissements_visite as
  select e.code, e.zone_id, e.quartier_id, e.quartier_rang, e.rue, e.categorie, e.place, e.ordre, e.statut
    from public.etablissements e
    join public.profiles p on p.id = auth.uid() and p.status = 'active'
   where p.role in ('beneficiary', 'admin')
      or (p.role = 'host' and e.zone_id = p.zone_id)
      or (p.role = 'agent' and e.quartier_id = p.quartier_id)
      or (p.role = 'partner' and e.publie);

revoke all on public.etablissements_visite from anon;
grant select on public.etablissements_visite to authenticated;

-- Publication aux partenaires : seul l'Administrateur rend un établissement visible, ou le retire.
-- Pas d'écriture directe sur la table : cette fonction est la seule porte.
create or replace function public.set_etablissement_publie(p_code text, p_publie boolean)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not is_admin() then
    raise exception 'Réservé à l’Administrateur.';
  end if;
  if p_publie is null then
    raise exception 'Indiquez si l’établissement est rendu public ou non.';
  end if;
  update public.etablissements set publie = p_publie where code = p_code;
  if not found then
    raise exception 'Établissement introuvable : %', p_code;
  end if;
  return p_publie;
end $function$;

revoke all on function public.set_etablissement_publie(text, boolean) from public, anon;
grant execute on function public.set_etablissement_publie(text, boolean) to authenticated;

-- Pas de politique d'insertion, de modification ni de suppression pour les comptes connectés :
-- les changements passeront par des fonctions contrôlées (P2 et suivantes).

-- -----------------------------------------------------------------------------
-- 3. Création des 5 000 emplacements
-- -----------------------------------------------------------------------------

insert into public.etablissements
  (code, cite, zone_id, quartier_id, quartier_rang, rue, categorie, place, ordre)
with quartiers_rang as (
  select q.id as quartier_id,
         q.zone_id,
         row_number() over (partition by q.zone_id order by q.id)::smallint as quartier_rang
    from public.quartiers q
),
rues(rue, categorie) as (
  values (1, 'bg'), (2, 'bb'), (3, 'ba')
),
places as (
  select qr.quartier_id, qr.zone_id, qr.quartier_rang, r.rue, r.categorie,
         p.place::smallint as place
    from quartiers_rang qr
   cross join rues r
   cross join lateral generate_series(1, public.places_de_rue(r.categorie)) as p(place)
),
numerotes as (
  select pl.*,
         row_number() over (partition by pl.categorie order by pl.quartier_id, pl.place)::integer as ordre
    from places pl
)
select
  'DP-C1-Z' || n.zone_id || 'Q' || n.quartier_rang || 'R' || n.rue || 'P' || n.place
    || '-H' || n.zone_id || 'A' || n.quartier_rang || initcap(n.categorie) || n.ordre,
  1, n.zone_id, n.quartier_id, n.quartier_rang, n.rue, n.categorie, n.place, n.ordre
from numerotes n;

-- -----------------------------------------------------------------------------
-- 4. Contrôle : la migration échoue (et rien n'est gardé) si le compte n'est pas exact
-- -----------------------------------------------------------------------------

do $verification$
declare
  v_total integer;
  v_libres integer;
  v_mauvais_quartier integer;
begin
  select count(*) into v_total from public.etablissements;
  if v_total <> 5000 then
    raise exception 'Attendu 5000 établissements, trouvé %', v_total;
  end if;

  select count(*) into v_libres from public.etablissements where statut <> 'libre';
  if v_libres <> 0 then
    raise exception 'Aucun établissement ne doit être occupé à la création (trouvé %)', v_libres;
  end if;

  if (select count(*) from public.etablissements where publie) <> 0 then
    raise exception 'Aucun établissement ne doit être rendu public à la création';
  end if;

  select count(*) into v_mauvais_quartier
    from (select quartier_id from public.etablissements group by quartier_id having count(*) <> 100) x;
  if v_mauvais_quartier <> 0 then
    raise exception 'Chaque quartier doit compter exactement 100 établissements';
  end if;
end $verification$;
