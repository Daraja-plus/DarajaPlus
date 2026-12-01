-- DarajaPlus — P3 : besoins de financement par établissement (migration rédigée le 1 déc. 2026)
--
-- Règles (claude/Modele_etablissements_DarajaPlus_v1.md, §1 et §4) :
--  - [Décidé] La personne ajoute un ou plusieurs besoins à son établissement, dans la limite de sa catégorie.
--  - [Décidé] Statuts : « en cours », « en attente d'appui », « satisfait ».
--  - [Délégué] Plafond : total des besoins d'un établissement <= maximum de sa catégorie.
--    Maximums retenus provisoirement : Ba 500 USD, Bb 2 000 USD, Bg 5 000 USD (fourchettes du cahier des charges).
--    CONTRADICTION NON TRANCHÉE : le document de décision indique « Bb 2 500 $ ». Le promoteur doit trancher.
--    Le plafond est dans settings (clé besoin_plafonds) : une seule mise à jour suffit pour le changer.
--  - [Proposition, à valider] Le propriétaire met un besoin « en cours » ou « en attente d'appui ». Seul l'Administrateur
--    pose « satisfait » (un résultat positif doit être vérifiable). Un besoin « satisfait » ne peut plus être
--    modifié ni supprimé par le propriétaire.
--  - [À confirmer] Les besoins « satisfaits » comptent-ils dans le total plafonné ? Ici oui (le total est cumulé).
--  - Tout changement est journalisé (audit_row), comme les autres opérations sensibles. Chaque changement notifie
--    aussi les Administrateurs (règle du journal). [À confirmer] : l'accord du promoteur sur ces notifications
--    par besoin n'est pas encore donné.
--  - Lecture : le propriétaire et l'Administrateur. Le partenaire ne voit que les besoins des établissements
--    rendus publics, par la fonction besoins_publies(), sans propriétaire ni coordonnées.
--
-- Hors périmètre : usage des fonds, pièces justificatives, devises autres que USD.
-- Non appliquée en production à la rédaction : accord du promoteur requis.

-- -----------------------------------------------------------------------------
-- 1. Plafonds par catégorie (paramètres modifiables)
-- -----------------------------------------------------------------------------

insert into public.settings (key, value)
values ('besoin_plafonds', '{"ba": 500, "bb": 2000, "bg": 5000}')
on conflict (key) do nothing;

create or replace function public.besoin_plafond(p_categorie text)
returns numeric
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_plafond numeric;
begin
  select (s.value ->> p_categorie)::numeric into v_plafond
    from public.settings s
   where s.key = 'besoin_plafonds';

  if v_plafond is null then
    raise exception 'Plafond de besoins non défini pour la catégorie %', p_categorie;
  end if;
  return v_plafond;
end $$;

revoke all on function public.besoin_plafond(text) from public, anon, authenticated;


-- -----------------------------------------------------------------------------
-- 2. Table des besoins
-- -----------------------------------------------------------------------------

create table public.besoins_etablissement (
  id bigint generated always as identity primary key,
  etablissement_code text not null references public.etablissements(code),
  objet text not null check (char_length(btrim(objet)) between 3 and 200),
  montant numeric(12,2) not null check (montant > 0),
  devise text not null default 'USD' check (devise = 'USD'),
  echeance date,
  statut text not null default 'en_cours'
    check (statut in ('en_cours', 'en_attente_appui', 'satisfait')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index besoins_etablissement_code_idx on public.besoins_etablissement (etablissement_code);

alter table public.besoins_etablissement enable row level security;

revoke all on public.besoins_etablissement from public, anon, authenticated;
grant select on public.besoins_etablissement to authenticated;

create policy besoins_lecture on public.besoins_etablissement
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.etablissements e
       where e.code = besoins_etablissement.etablissement_code
         and e.owner_profile_id = auth.uid()
    )
  );

drop trigger if exists audit_besoins_etablissement on public.besoins_etablissement;
create trigger audit_besoins_etablissement
  after insert or update or delete on public.besoins_etablissement
  for each row execute function public.audit_row();


-- -----------------------------------------------------------------------------
-- 3. Fonctions d'écriture (le propriétaire, ou l'Administrateur pour le statut)
-- -----------------------------------------------------------------------------

create or replace function public.besoin_ajouter(
  p_code text,
  p_objet text,
  p_montant numeric,
  p_echeance date default null
)
returns bigint
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_categorie text;
  v_objet text := btrim(coalesce(p_objet, ''));
  v_montant numeric := round(coalesce(p_montant, 0), 2);
  v_total numeric;
  v_plafond numeric;
  v_id bigint;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;

  -- Verrou sur l'établissement : deux ajouts simultanés ne peuvent pas dépasser le plafond.
  select e.categorie into v_categorie
    from public.etablissements e
   where e.code = p_code and e.owner_profile_id = auth.uid()
   for update;

  if not found then
    raise exception 'Établissement introuvable ou non attribué à votre compte';
  end if;
  if char_length(v_objet) < 3 or char_length(v_objet) > 200 then
    raise exception 'L’objet du besoin doit compter entre 3 et 200 caractères';
  end if;
  if v_montant <= 0 then
    raise exception 'Le montant doit être supérieur à 0';
  end if;

  v_plafond := public.besoin_plafond(v_categorie);
  select coalesce(sum(b.montant), 0) into v_total
    from public.besoins_etablissement b
   where b.etablissement_code = p_code;

  if v_total + v_montant > v_plafond then
    raise exception 'Le total des besoins de cet établissement ne peut pas dépasser % USD (il reste % USD)',
      v_plafond, v_plafond - v_total;
  end if;

  insert into public.besoins_etablissement (etablissement_code, objet, montant, echeance)
  values (p_code, v_objet, v_montant, p_echeance)
  returning id into v_id;

  return v_id;
end $$;


create or replace function public.besoin_modifier(
  p_id bigint,
  p_objet text,
  p_montant numeric,
  p_echeance date default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_besoin public.besoins_etablissement%rowtype;
  v_categorie text;
  v_objet text := btrim(coalesce(p_objet, ''));
  v_montant numeric := round(coalesce(p_montant, 0), 2);
  v_total numeric;
  v_plafond numeric;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;

  select b.* into v_besoin from public.besoins_etablissement b where b.id = p_id for update;
  if not found then raise exception 'Besoin introuvable'; end if;

  select e.categorie into v_categorie
    from public.etablissements e
   where e.code = v_besoin.etablissement_code
     and (e.owner_profile_id = auth.uid() or public.is_admin())
   for update;
  if not found then raise exception 'Besoin introuvable ou non attribué à votre compte'; end if;

  if v_besoin.statut = 'satisfait' and not public.is_admin() then
    raise exception 'Ce besoin est satisfait : seul l’Administrateur peut le modifier';
  end if;
  if char_length(v_objet) < 3 or char_length(v_objet) > 200 then
    raise exception 'L’objet du besoin doit compter entre 3 et 200 caractères';
  end if;
  if v_montant <= 0 then
    raise exception 'Le montant doit être supérieur à 0';
  end if;

  v_plafond := public.besoin_plafond(v_categorie);
  select coalesce(sum(b.montant), 0) into v_total
    from public.besoins_etablissement b
   where b.etablissement_code = v_besoin.etablissement_code and b.id <> p_id;

  if v_total + v_montant > v_plafond then
    raise exception 'Le total des besoins de cet établissement ne peut pas dépasser % USD (il reste % USD)',
      v_plafond, v_plafond - v_total;
  end if;

  update public.besoins_etablissement
     set objet = v_objet, montant = v_montant, echeance = p_echeance, updated_at = now()
   where id = p_id;
end $$;


create or replace function public.besoin_supprimer(p_id bigint)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_besoin public.besoins_etablissement%rowtype;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;

  select b.* into v_besoin from public.besoins_etablissement b where b.id = p_id for update;
  if not found then raise exception 'Besoin introuvable'; end if;

  if not exists (
    select 1 from public.etablissements e
     where e.code = v_besoin.etablissement_code
       and (e.owner_profile_id = auth.uid() or public.is_admin())
  ) then
    raise exception 'Besoin introuvable ou non attribué à votre compte';
  end if;
  if v_besoin.statut = 'satisfait' and not public.is_admin() then
    raise exception 'Ce besoin est satisfait : seul l’Administrateur peut le supprimer';
  end if;

  delete from public.besoins_etablissement where id = p_id;
end $$;


create or replace function public.besoin_changer_statut(p_id bigint, p_statut text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_besoin public.besoins_etablissement%rowtype;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_statut not in ('en_cours', 'en_attente_appui', 'satisfait') then
    raise exception 'Statut inconnu : %', p_statut;
  end if;

  select b.* into v_besoin from public.besoins_etablissement b where b.id = p_id for update;
  if not found then raise exception 'Besoin introuvable'; end if;

  if public.is_admin() then
    null;
  elsif exists (
    select 1 from public.etablissements e
     where e.code = v_besoin.etablissement_code and e.owner_profile_id = auth.uid()
  ) then
    if p_statut = 'satisfait' then
      raise exception 'Seul l’Administrateur peut marquer un besoin comme satisfait';
    end if;
    if v_besoin.statut = 'satisfait' then
      raise exception 'Ce besoin est satisfait : seul l’Administrateur peut le changer';
    end if;
  else
    raise exception 'Besoin introuvable ou non attribué à votre compte';
  end if;

  update public.besoins_etablissement
     set statut = p_statut, updated_at = now()
   where id = p_id;
end $$;


-- -----------------------------------------------------------------------------
-- 4. Lectures par fonction
-- -----------------------------------------------------------------------------

create or replace function public.mes_besoins()
returns table (
  id bigint,
  etablissement_code text,
  objet text,
  montant numeric,
  devise text,
  echeance date,
  statut text
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select b.id, b.etablissement_code, b.objet, b.montant, b.devise, b.echeance, b.statut
    from public.besoins_etablissement b
    join public.etablissements e on e.code = b.etablissement_code
   where e.owner_profile_id = auth.uid()
   order by b.etablissement_code, b.id
$$;

create or replace function public.besoins_publies()
returns table (
  etablissement_code text,
  categorie text,
  objet text,
  montant numeric,
  devise text,
  echeance date,
  statut text
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select b.etablissement_code, e.categorie, b.objet, b.montant, b.devise, b.echeance, b.statut
    from public.besoins_etablissement b
    join public.etablissements e on e.code = b.etablissement_code
   where e.publie = true
     and exists (
       select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'partner' and p.status = 'active'
     )
   order by e.categorie, e.ordre, b.id
$$;


-- -----------------------------------------------------------------------------
-- 5. Droits d'exécution
-- -----------------------------------------------------------------------------

revoke all on function public.besoin_ajouter(text, text, numeric, date) from public, anon;
revoke all on function public.besoin_modifier(bigint, text, numeric, date) from public, anon;
revoke all on function public.besoin_supprimer(bigint) from public, anon;
revoke all on function public.besoin_changer_statut(bigint, text) from public, anon;
revoke all on function public.mes_besoins() from public, anon;
revoke all on function public.besoins_publies() from public, anon;

grant execute on function public.besoin_ajouter(text, text, numeric, date) to authenticated;
grant execute on function public.besoin_modifier(bigint, text, numeric, date) to authenticated;
grant execute on function public.besoin_supprimer(bigint) to authenticated;
grant execute on function public.besoin_changer_statut(bigint, text) to authenticated;
grant execute on function public.mes_besoins() to authenticated;
grant execute on function public.besoins_publies() to authenticated;
