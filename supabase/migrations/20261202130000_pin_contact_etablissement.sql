-- DarajaPlus — P4 (partie 1) : contact, code parrain et code PIN d'un établissement (2 déc. 2026)
--
-- Décidé (réponses du promoteur, 26 nov. 2026) :
--  - connexion à un établissement = téléphone ou e-mail de l'établissement + code PIN ;
--  - PIN : 4 chiffres, blocage après 5 mauvais essais, réinitialisation par l'Administrateur, secret ;
--  - code parrain : donné par l'Agent seul, pour un établissement libre de son quartier.
-- Choix technique validé le 2 déc. : compte technique par établissement. La fonction de connexion
-- (qui ouvre la session) viendra dans une migration suivante. Ce fichier prépare les données et les vérifications.
-- Le PIN n'est jamais stocké en clair (hachage bcrypt, extension pgcrypto dans le schéma extensions).
-- La table des secrets n'est lisible par aucun rôle public : seules les fonctions l'utilisent.
-- Le PIN n'est pas journalisé par le journal d'audit (il n'y a pas de déclencheur d'audit sur cette table).

-- 1. Contact de l'établissement et code parrain
alter table public.etablissements
  add column if not exists contact_telephone text,
  add column if not exists contact_email text,
  add column if not exists code_parrain text;

alter table public.etablissements add constraint etablissements_contact_telephone_format
  check (contact_telephone is null or contact_telephone ~ '^\+?[0-9]{8,15}$');

alter table public.etablissements add constraint etablissements_contact_email_format
  check (contact_email is null or contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');

create unique index if not exists etablissements_contact_telephone_unique
  on public.etablissements (contact_telephone) where contact_telephone is not null;
create unique index if not exists etablissements_contact_email_unique
  on public.etablissements (contact_email) where contact_email is not null;
create unique index if not exists etablissements_code_parrain_unique
  on public.etablissements (code_parrain) where code_parrain is not null;

-- 2. Secrets : PIN haché et compteur d'essais. Aucun droit direct.
create table if not exists public.etablissement_secrets (
  etablissement_code text primary key references public.etablissements(code),
  pin_hash text,
  essais_echoues smallint not null default 0 check (essais_echoues >= 0),
  bloque boolean not null default false,
  pin_defini_le timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.etablissement_secrets enable row level security;
revoke all on public.etablissement_secrets from public, anon, authenticated;

-- 3. Journal des connexions (sans secret) : réussite, échec de PIN, accès bloqué
create table if not exists public.etablissement_connexions (
  id bigserial primary key,
  etablissement_code text not null references public.etablissements(code),
  reussie boolean not null,
  raison text not null check (raison in ('ok', 'pin_faux', 'bloque')),
  created_at timestamptz not null default now()
);

alter table public.etablissement_connexions enable row level security;
revoke all on public.etablissement_connexions from public, anon, authenticated;
grant select on public.etablissement_connexions to authenticated;

create policy etablissement_connexions_admin_read on public.etablissement_connexions
  for select to authenticated
  using (public.is_admin());

-- 4. Téléphone : chiffres et + seulement, 8 à 15 chiffres
create or replace function public.etablissement_normaliser_telephone(p_tel text)
returns text
language plpgsql immutable set search_path to 'public'
as $$
declare
  v text;
begin
  if p_tel is null or btrim(p_tel) = '' then
    return null;
  end if;
  v := regexp_replace(btrim(p_tel), '[[:space:].()-]', '', 'g');
  if v !~ '^\+?[0-9]{8,15}$' then
    raise exception 'Téléphone invalide : 8 à 15 chiffres, avec + au besoin';
  end if;
  return v;
end;
$$;

-- 5. Contact : propriétaire (ou Administrateur)
create or replace function public.etablissement_definir_contact(p_code text, p_telephone text, p_email text)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_owner uuid;
  v_tel text;
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  select e.owner_profile_id into v_owner from public.etablissements e where e.code = p_code;
  if not found then
    raise exception 'Établissement introuvable';
  end if;
  if v_owner is null then
    raise exception 'Établissement libre : pas de contact à enregistrer';
  end if;
  if auth.uid() is null or (v_owner is distinct from auth.uid() and not public.is_admin()) then
    raise exception 'Réservé au propriétaire de l''établissement' using errcode = '42501';
  end if;
  v_tel := public.etablissement_normaliser_telephone(p_telephone);
  if v_email = '' then
    v_email := null;
  end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'E-mail invalide';
  end if;
  if v_tel is null and v_email is null then
    raise exception 'Indiquer un téléphone ou un e-mail pour l''établissement';
  end if;
  begin
    update public.etablissements
       set contact_telephone = v_tel,
           contact_email = v_email
     where code = p_code;
  exception when unique_violation then
    raise exception 'Ce téléphone ou cet e-mail est déjà utilisé par un autre établissement';
  end;
end;
$$;

-- 6. PIN : propriétaire seulement, après le contact ; refusé si bloqué
create or replace function public.etablissement_definir_pin(p_code text, p_pin text)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_owner uuid;
  v_tel text;
  v_email text;
  v_bloque boolean;
begin
  select e.owner_profile_id, e.contact_telephone, e.contact_email
    into v_owner, v_tel, v_email
    from public.etablissements e
   where e.code = p_code;
  if not found then
    raise exception 'Établissement introuvable';
  end if;
  if auth.uid() is null or v_owner is distinct from auth.uid() then
    raise exception 'Réservé au propriétaire de l''établissement' using errcode = '42501';
  end if;
  if v_tel is null and v_email is null then
    raise exception 'Renseignez d''abord le téléphone ou l''e-mail de l''établissement';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'Le code PIN doit comporter exactement 4 chiffres';
  end if;
  select s.bloque into v_bloque from public.etablissement_secrets s where s.etablissement_code = p_code;
  if coalesce(v_bloque, false) then
    raise exception 'Code PIN bloqué : demandez la réinitialisation à l''Administrateur';
  end if;
  insert into public.etablissement_secrets (etablissement_code, pin_hash, essais_echoues, bloque, pin_defini_le, updated_at)
  values (p_code, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)), 0, false, now(), now())
  on conflict (etablissement_code) do update
    set pin_hash = excluded.pin_hash,
        essais_echoues = 0,
        bloque = false,
        pin_defini_le = now(),
        updated_at = now();
end;
$$;

-- 7. Réinitialisation du PIN par l'Administrateur
create or replace function public.admin_pin_reinitialiser(p_code text)
returns void
language plpgsql security definer set search_path to 'public'
as $$
begin
  if not public.is_admin() then
    raise exception 'Réservé à l''Administrateur' using errcode = '42501';
  end if;
  if not exists (select 1 from public.etablissements e where e.code = p_code) then
    raise exception 'Établissement introuvable';
  end if;
  insert into public.etablissement_secrets (etablissement_code, pin_hash, essais_echoues, bloque, updated_at)
  values (p_code, null, 0, false, now())
  on conflict (etablissement_code) do update
    set pin_hash = null,
        essais_echoues = 0,
        bloque = false,
        pin_defini_le = null,
        updated_at = now();
end;
$$;

-- 8. Vérification du PIN pour la connexion : réservée au serveur (rôle service_role).
--    Ne lève pas d'erreur sur un mauvais PIN : le compteur d'essais doit être enregistré.
create or replace function public.etablissement_verifier_pin(p_telephone text, p_email text, p_pin text)
returns table (
  resultat_ok boolean,
  resultat_code text,
  resultat_owner uuid,
  resultat_message text
)
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_tel text;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_code text;
  v_owner uuid;
  v_owner_status text;
  v_hash text;
  v_bloque boolean;
  v_erreur constant text := 'Identifiants incorrects';
begin
  begin
    v_tel := public.etablissement_normaliser_telephone(p_telephone);
  exception when others then
    v_tel := null;
  end;
  if v_email = '' then
    v_email := null;
  end if;
  if v_tel is null and v_email is null then
    return query select false, null::text, null::uuid, v_erreur;
    return;
  end if;

  select e.code, e.owner_profile_id into v_code, v_owner
    from public.etablissements e
   where (v_tel is not null and e.contact_telephone = v_tel)
      or (v_tel is null and e.contact_email = v_email)
   limit 1;
  if v_code is null then
    return query select false, null::text, null::uuid, v_erreur;
    return;
  end if;

  select p.status into v_owner_status from public.profiles p where p.id = v_owner;
  if v_owner is null or v_owner_status is distinct from 'active' then
    return query select false, null::text, null::uuid, v_erreur;
    return;
  end if;

  select s.pin_hash, s.bloque into v_hash, v_bloque
    from public.etablissement_secrets s
   where s.etablissement_code = v_code;

  if coalesce(v_bloque, false) then
    insert into public.etablissement_connexions (etablissement_code, reussie, raison)
    values (v_code, false, 'bloque');
    return query select false, null::text, null::uuid,
      'Accès bloqué : demandez la réinitialisation du PIN à l''Administrateur'::text;
    return;
  end if;

  if v_hash is null then
    return query select false, null::text, null::uuid, v_erreur;
    return;
  end if;

  if p_pin is not null and extensions.crypt(p_pin, v_hash) = v_hash then
    update public.etablissement_secrets
       set essais_echoues = 0, updated_at = now()
     where etablissement_code = v_code;
    insert into public.etablissement_connexions (etablissement_code, reussie, raison)
    values (v_code, true, 'ok');
    return query select true, v_code, v_owner, 'OK'::text;
    return;
  end if;

  update public.etablissement_secrets
     set essais_echoues = essais_echoues + 1,
         bloque = (essais_echoues + 1) >= 5,
         updated_at = now()
   where etablissement_code = v_code;
  insert into public.etablissement_connexions (etablissement_code, reussie, raison)
  values (v_code, false, 'pin_faux');
  return query select false, null::text, null::uuid, v_erreur;
end;
$$;

-- 9. Codes parrain : l'Agent actif voit, pour son quartier, les établissements libres et leur code.
--    Le code est créé à la première demande, une seule fois par établissement.
create or replace function public.mes_codes_parrain()
returns table (
  ret_code text,
  ret_parrain text,
  ret_categorie text,
  ret_rue smallint,
  ret_place smallint
)
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_quartier integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p
     where p.id = auth.uid() and p.role = 'agent' and p.status = 'active'
  ) then
    raise exception 'Réservé à l''Agent actif' using errcode = '42501';
  end if;
  select p.quartier_id into v_quartier from public.profiles p where p.id = auth.uid();
  if v_quartier is null then
    raise exception 'Votre quartier n''est pas défini';
  end if;

  update public.etablissements e
     set code_parrain = upper(
           substr(encode(extensions.gen_random_bytes(5), 'hex'), 1, 5) || '-' ||
           substr(encode(extensions.gen_random_bytes(5), 'hex'), 1, 5))
   where e.quartier_id = v_quartier
     and e.owner_profile_id is null
     and e.code_parrain is null;

  return query
    select e.code, e.code_parrain, e.categorie, e.rue, e.place
      from public.etablissements e
     where e.quartier_id = v_quartier
       and e.owner_profile_id is null
     order by e.categorie desc, e.rue, e.place;
end;
$$;

-- 10. Droits des fonctions
revoke all on function public.etablissement_normaliser_telephone(text) from public, anon, authenticated;
revoke all on function public.etablissement_definir_contact(text, text, text) from public, anon;
grant execute on function public.etablissement_definir_contact(text, text, text) to authenticated;
revoke all on function public.etablissement_definir_pin(text, text) from public, anon;
grant execute on function public.etablissement_definir_pin(text, text) to authenticated;
revoke all on function public.admin_pin_reinitialiser(text) from public, anon;
grant execute on function public.admin_pin_reinitialiser(text) to authenticated;
revoke all on function public.etablissement_verifier_pin(text, text, text) from public, anon, authenticated;
grant execute on function public.etablissement_verifier_pin(text, text, text) to service_role;
revoke all on function public.mes_codes_parrain() from public, anon;
grant execute on function public.mes_codes_parrain() to authenticated;
