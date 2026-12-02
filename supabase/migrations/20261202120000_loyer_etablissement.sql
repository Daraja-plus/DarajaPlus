-- DarajaPlus — P5 : loyer des établissements (2 déc. 2026)
--
-- Décidé (réponses du promoteur, 26 nov. 2026) :
--  - loyer de 1,30 USD par mois, le même pour tous (réglage settings.loyer_mensuel_usd) ;
--  - l'Administrateur décide quand il s'applique : pour tous, une ou plusieurs zones, quartiers, rues ou établissements ;
--  - pas de paiement en ligne (settings.payments_enabled reste faux) : l'Administrateur valide le paiement avec une référence.
-- Propositions de l'assistant (à confirmer) :
--  - seul un établissement occupé peut devoir un loyer ;
--  - on ne valide qu'un loyer exigible, pour la période en cours ou une période passée ;
--  - une erreur se corrige par annulation motivée : aucune ligne n'est supprimée ;
--  - le loyer n'est enregistré que lorsqu'il est validé (pas de liste de loyers à payer générée d'avance).
-- Les écritures passent par des fonctions réservées à l'Administrateur. Les lectures sont filtrées par RLS.

-- 1. Réglage du loyer mensuel (USD), sans écraser une valeur déjà présente
insert into public.settings (key, value)
values ('loyer_mensuel_usd', '1.30'::jsonb)
on conflict (key) do nothing;

-- 2. Activation du loyer : une ligne par portée (tous, zone, quartier, rue ou établissement)
create table if not exists public.loyer_activation (
  id bigserial primary key,
  scope text not null check (scope in ('tous', 'zone', 'quartier', 'rue', 'etablissement')),
  valeur text not null default '*',
  actif boolean not null default false,
  decide_par uuid references public.profiles(id),
  decide_le timestamptz not null default now(),
  constraint loyer_activation_valeur check (
    (scope = 'tous' and valeur = '*') or (scope <> 'tous' and valeur <> '*')
  ),
  constraint loyer_activation_unique unique (scope, valeur)
);

-- 3. Loyers validés par établissement et par mois
create table if not exists public.loyers_etablissement (
  id bigserial primary key,
  etablissement_code text not null references public.etablissements(code),
  periode date not null check (extract(day from periode) = 1),
  montant numeric(10, 2) not null check (montant > 0),
  statut text not null default 'valide' check (statut in ('valide', 'annule')),
  reference text not null check (char_length(reference) between 2 and 120),
  valide_par uuid references public.profiles(id),
  valide_le timestamptz not null default now(),
  motif_annulation text check (char_length(motif_annulation) <= 300),
  annule_par uuid references public.profiles(id),
  annule_le timestamptz
);

create unique index if not exists loyers_un_valide_par_periode
  on public.loyers_etablissement (etablissement_code, periode)
  where statut = 'valide';

-- 4. Fonctions de lecture et de calcul

create or replace function public.loyer_mensuel_usd()
returns numeric
language sql stable security definer set search_path to 'public'
as $$
  select coalesce(
    (select (s.value #>> '{}')::numeric from public.settings s where s.key = 'loyer_mensuel_usd'),
    1.30
  )
$$;

-- Un loyer est exigible si l'établissement est occupé et qu'une activation active le concerne.
create or replace function public.loyer_exigible(p_code text)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select exists (
    select 1
      from public.etablissements e
     where e.code = p_code
       and e.owner_profile_id is not null
       and exists (
         select 1
           from public.loyer_activation a
          where a.actif
            and (
              a.scope = 'tous'
              or (a.scope = 'zone' and a.valeur = e.zone_id::text)
              or (a.scope = 'quartier' and a.valeur = e.quartier_id::text)
              or (a.scope = 'rue' and a.valeur = e.rue::text)
              or (a.scope = 'etablissement' and a.valeur = e.code)
            )
       )
  )
$$;

-- Pour le propriétaire : ses établissements, si le loyer est exigible et si le mois en cours est payé.
create or replace function public.mes_loyers()
returns table (
  etablissement_code text,
  exigible boolean,
  mois_en_cours_paye boolean,
  dernier_paiement date,
  loyer_mensuel numeric
)
language sql stable security definer set search_path to 'public'
as $$
  select e.code,
         public.loyer_exigible(e.code),
         exists (
           select 1 from public.loyers_etablissement l
            where l.etablissement_code = e.code
              and l.statut = 'valide'
              and l.periode = date_trunc('month', now())::date
         ),
         (select max(l.periode) from public.loyers_etablissement l
           where l.etablissement_code = e.code and l.statut = 'valide'),
         public.loyer_mensuel_usd()
    from public.etablissements e
   where e.owner_profile_id = auth.uid()
   order by e.code
$$;

-- 5. Fonctions d'écriture, réservées à l'Administrateur

create or replace function public.admin_loyer_activer(p_scope text, p_valeur text, p_actif boolean)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_valeur text;
begin
  if not public.is_admin() then
    raise exception 'Réservé à l''Administrateur' using errcode = '42501';
  end if;
  if p_scope not in ('tous', 'zone', 'quartier', 'rue', 'etablissement') then
    raise exception 'Portée inconnue : %', p_scope;
  end if;
  if p_actif is null then
    raise exception 'Indiquer si le loyer est activé ou désactivé';
  end if;
  v_valeur := case when p_scope = 'tous' then '*' else btrim(coalesce(p_valeur, '')) end;
  if p_scope = 'zone' and v_valeur !~ '^[1-5]$' then
    raise exception 'Zone : un chiffre de 1 à 5';
  elsif p_scope = 'quartier' and v_valeur !~ '^([1-9]|[1-4][0-9]|50)$' then
    raise exception 'Quartier : un numéro de 1 à 50';
  elsif p_scope = 'rue' and v_valeur !~ '^[1-3]$' then
    raise exception 'Rue : 1 (R1), 2 (R2) ou 3 (R3)';
  elsif p_scope = 'etablissement' and not exists (select 1 from public.etablissements e where e.code = v_valeur) then
    raise exception 'Établissement introuvable : %', v_valeur;
  end if;
  insert into public.loyer_activation (scope, valeur, actif, decide_par, decide_le)
  values (p_scope, v_valeur, p_actif, auth.uid(), now())
  on conflict (scope, valeur) do update
    set actif = excluded.actif,
        decide_par = excluded.decide_par,
        decide_le = excluded.decide_le;
end;
$$;

create or replace function public.admin_loyer_valider(p_code text, p_periode date, p_reference text)
returns bigint
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_periode date;
  v_reference text;
  v_owner uuid;
  v_id bigint;
begin
  if not public.is_admin() then
    raise exception 'Réservé à l''Administrateur' using errcode = '42501';
  end if;
  if p_periode is null then
    raise exception 'Indiquer la période';
  end if;
  v_periode := date_trunc('month', p_periode)::date;
  if v_periode > date_trunc('month', now())::date then
    raise exception 'Impossible de valider une période future';
  end if;
  v_reference := btrim(coalesce(p_reference, ''));
  if char_length(v_reference) < 2 or char_length(v_reference) > 120 then
    raise exception 'Référence de paiement : de 2 à 120 caractères';
  end if;
  select e.owner_profile_id into v_owner from public.etablissements e where e.code = p_code;
  if not found then
    raise exception 'Établissement introuvable : %', p_code;
  end if;
  if v_owner is null then
    raise exception 'Établissement libre : pas de loyer à valider';
  end if;
  if not public.loyer_exigible(p_code) then
    raise exception 'Aucun loyer exigible pour cet établissement (activation non faite)';
  end if;
  if exists (
    select 1 from public.loyers_etablissement l
     where l.etablissement_code = p_code and l.periode = v_periode and l.statut = 'valide'
  ) then
    raise exception 'Loyer déjà validé pour cette période';
  end if;
  insert into public.loyers_etablissement (etablissement_code, periode, montant, statut, reference, valide_par, valide_le)
  values (p_code, v_periode, public.loyer_mensuel_usd(), 'valide', v_reference, auth.uid(), now())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.admin_loyer_annuler(p_id bigint, p_motif text)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_motif text := btrim(coalesce(p_motif, ''));
begin
  if not public.is_admin() then
    raise exception 'Réservé à l''Administrateur' using errcode = '42501';
  end if;
  if char_length(v_motif) < 2 or char_length(v_motif) > 300 then
    raise exception 'Motif d''annulation : de 2 à 300 caractères';
  end if;
  update public.loyers_etablissement
     set statut = 'annule',
         motif_annulation = v_motif,
         annule_par = auth.uid(),
         annule_le = now()
   where id = p_id and statut = 'valide';
  if not found then
    raise exception 'Loyer introuvable ou déjà annulé';
  end if;
end;
$$;

-- 6. Droits des fonctions
revoke all on function public.loyer_exigible(text) from public, anon, authenticated;
revoke all on function public.loyer_mensuel_usd() from public, anon;
grant execute on function public.loyer_mensuel_usd() to authenticated;
revoke all on function public.mes_loyers() from public, anon;
grant execute on function public.mes_loyers() to authenticated;
revoke all on function public.admin_loyer_activer(text, text, boolean) from public, anon;
grant execute on function public.admin_loyer_activer(text, text, boolean) to authenticated;
revoke all on function public.admin_loyer_valider(text, date, text) from public, anon;
grant execute on function public.admin_loyer_valider(text, date, text) to authenticated;
revoke all on function public.admin_loyer_annuler(bigint, text) from public, anon;
grant execute on function public.admin_loyer_annuler(bigint, text) to authenticated;

-- 7. Tables : pas d'écriture directe ; lecture filtrée par RLS
alter table public.loyer_activation enable row level security;
alter table public.loyers_etablissement enable row level security;

revoke all on public.loyer_activation, public.loyers_etablissement from public, anon, authenticated;
grant select on public.loyer_activation, public.loyers_etablissement to authenticated;

drop policy if exists loyer_activation_admin_read on public.loyer_activation;
create policy loyer_activation_admin_read on public.loyer_activation
  for select to authenticated
  using (public.is_admin());

drop policy if exists loyers_lecture on public.loyers_etablissement;
create policy loyers_lecture on public.loyers_etablissement
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.etablissements e
       where e.code = loyers_etablissement.etablissement_code
         and e.owner_profile_id = auth.uid()
    )
  );

-- 8. Journal d'audit (même mécanisme que les autres tables)
drop trigger if exists audit_loyer_activation on public.loyer_activation;
create trigger audit_loyer_activation
  after insert or update or delete on public.loyer_activation
  for each row execute function public.audit_row();

drop trigger if exists audit_loyers_etablissement on public.loyers_etablissement;
create trigger audit_loyers_etablissement
  after insert or update or delete on public.loyers_etablissement
  for each row execute function public.audit_row();
