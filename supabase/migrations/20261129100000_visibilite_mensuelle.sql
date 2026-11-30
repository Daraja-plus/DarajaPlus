-- Visibilité : tarif mensuel (décision du promoteur, 29 nov. 2026).
--
-- 3 000 FC par mois, le même pour tous les utilisateurs (bénéficiaires de toutes catégories et Agents),
-- tarif de la première année. Référence de calcul du projet : 1 mois = 30 jours ; 1 USD = 2 300 FC
-- (réglage exchange_rate_fc_per_usd, l'équivalent en dollars n'est qu'indicatif).
--
-- Ce que fait cette migration :
--   1. ajoute le réglage visibility_rate_fc_per_month (3 000) ;
--   2. ajoute request_visibility_months(p_months) : commande de 1 à 12 mois, montant = tarif mensuel × mois ;
--   3. remplace request_visibility(p_days) par un simple renvoi vers la nouvelle fonction
--      (un jour entamé compte pour un mois entier), pour qu'une ancienne version de l'application
--      encore ouverte ne commande plus jamais au tarif par jour ;
--   4. retire le droit d'exécution de PUBLIC et anon sur ces deux fonctions.
--
-- Ce qu'elle ne fait pas :
--   - elle ne modifie aucune commande déjà enregistrée (anciens tarifs par jour) ;
--   - elle ne supprime pas l'ancien réglage visibility_rate_fc_per_day : il n'est plus utilisé.
--
-- La table visibility_orders ne change pas : days = mois × 30, rate_fc = équivalent par jour
-- (tarif mensuel / 30), amount_fc = tarif mensuel × mois.

insert into public.settings (key, value)
values ('visibility_rate_fc_per_month', '3000'::jsonb)
on conflict (key) do nothing;

create or replace function public.request_visibility_months(p_months integer)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_role text;
  v_cat text;
  v_ben uuid;
  v_month numeric;
  v_days integer;
  v_amount numeric;
  v_order uuid;
begin
  if p_months is null or p_months < 1 or p_months > 12 then
    raise exception 'Durée : entre 1 et 12 mois';
  end if;

  select role into v_role from profiles where id = auth.uid() and status = 'active';
  if v_role = 'beneficiary' then
    v_ben := my_beneficiary_id();
    if v_ben is null then raise exception 'Aucune fiche bénéficiaire liée à ce compte'; end if;
    select category into v_cat from beneficiaries where id = v_ben;
  elsif v_role = 'agent' then
    v_cat := 'agent';
  else
    raise exception 'Visibilité réservée aux bénéficiaires et aux Agents';
  end if;

  v_month := (select value from settings where key = 'visibility_rate_fc_per_month')::text::numeric;
  if v_month is null or v_month < 0 then
    raise exception 'Tarif mensuel de visibilité non défini';
  end if;

  v_days := p_months * 30;
  v_amount := v_month * p_months;

  insert into visibility_orders (owner_id, beneficiary_id, category, days, rate_fc, amount_fc,
                                 starts_on, ends_on, status)
  values (auth.uid(), v_ben, v_cat, v_days, round(v_month / 30, 2), v_amount,
          current_date, current_date + (v_days - 1), 'pending_payment')
  returning id into v_order;

  insert into payments (order_id, amount_fc, provider, status)
  values (v_order, v_amount, 'manuel', 'en_attente');

  return jsonb_build_object('order_id', v_order, 'amount_fc', v_amount, 'months', p_months,
                            'days', v_days, 'category', v_cat);
end $function$;

create or replace function public.request_visibility(p_days integer)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if p_days is null or p_days < 1 then
    raise exception 'Durée : entre 1 et 12 mois';
  end if;
  return public.request_visibility_months(((p_days + 29) / 30)::integer);
end $function$;

revoke all on function public.request_visibility_months(integer) from public, anon;
grant execute on function public.request_visibility_months(integer) to authenticated, service_role;

revoke all on function public.request_visibility(integer) from public, anon;
grant execute on function public.request_visibility(integer) to authenticated, service_role;
