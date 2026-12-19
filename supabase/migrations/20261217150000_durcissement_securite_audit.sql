-- DarajaPlus — durcissement de sécurité issu de l'audit du 17 déc. 2026
--
-- Aucune règle métier n'est modifiée : cette migration ne fait que resserrer des droits qui étaient plus
-- larges que ce que l'application utilise (défense en profondeur). Chaque point est détaillé ci-dessous.
-- Appliquée en production le 18 déc. 2026 (version 20261218051223), après accord du promoteur, puis
-- vérifiée : état de la base relu, 14 tests fonctionnels annulés après coup (visiteur, bénéficiaire,
-- Hôtes des 5 zones, propriétaires d'établissement, Administrateur). Ne pas la rejouer.

-- 1. Fichiers : limites côté serveur (jusqu'ici seulement côté navigateur, donc contournables).
--    Mêmes règles que le formulaire : 10 Mo ; PDF, JPG, PNG, DOC, DOCX.
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array[
         'application/pdf', 'image/jpeg', 'image/png',
         'application/msword',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
 where id in ('documents', 'dossiers');

-- 2. Formulaire de contact (ouvert aux visiteurs non connectés) : longueurs bornées pour email, téléphone et
--    objet (message et nom l'étaient déjà), et un visiteur ne peut plus créer un message déjà « traité ».
alter table public.contact_requests
  add constraint contact_requests_email_check   check (email is null or char_length(email) <= 254),
  add constraint contact_requests_phone_check   check (phone is null or char_length(phone) <= 40),
  add constraint contact_requests_subject_check check (char_length(subject) <= 200);

alter policy contact_insert on public.contact_requests
  with check (status = 'new');

-- 3. Établissements : un Hôte ne peut modifier que les établissements qu'il peut déjà voir
--    (mêmes conditions que la politique de lecture establishments_read). Avant : tous.
alter policy establishments_update on public.establishments
  using (
    public.is_admin()
    or created_by = auth.uid()
    or (public.my_role() = 'host' and exists (
          select 1 from public.beneficiary_establishments be
           where be.establishment_id = establishments.id
             and public.can_access_beneficiary(be.beneficiary_id)))
  )
  with check (
    public.is_admin()
    or created_by = auth.uid()
    or (public.my_role() = 'host' and exists (
          select 1 from public.beneficiary_establishments be
           where be.establishment_id = establishments.id
             and public.can_access_beneficiary(be.beneficiary_id)))
  );

-- 4. Profils : un compte connecté ne peut plus écrire directement que ses propres informations de contact,
--    de localisation et sa photo (ce que fait l'application). Rôle, statut, catégorie, zone, rattachements,
--    code et identifiant ne se changent que par les fonctions de l'Administrateur (SECURITY DEFINER, non
--    touchées). Le déclencheur protect_profile reste en place : double protection.
revoke update on public.profiles from authenticated;
grant update (nom, postnom, prenom, phone, photo_path, province, localite_type, localite_nom)
  on public.profiles to authenticated;

-- 5. Registre d'audit : aucune écriture directe par un compte connecté (il est alimenté par le déclencheur
--    audit_row, SECURITY DEFINER, et déjà protégé contre la modification par audit_immutable).
revoke insert, update, delete on public.audit_logs from authenticated;

-- 6. Fonctions SECURITY DEFINER : plus aucune n'est appelable par un visiteur non connecté, sauf les fonctions
--    d'aide que les politiques de lecture ouvertes au rôle « public » évaluent (liste ci-dessous : elles ne
--    renvoient que des informations sur l'appelant, vides pour un visiteur). Les comptes connectés gardent
--    exactement les mêmes droits qu'avant.
do $$
declare
  f record;
  aides text[] := array['can_access_beneficiary', 'is_active', 'is_admin', 'my_agent_id', 'my_partner_id',
                        'my_quartier_id', 'my_role', 'my_zone', 'peut_voir_quartier'];
begin
  for f in
    select p.oid::regprocedure as sig, p.proname
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prosecdef
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname = any (aides) then
      execute format('grant execute on function %s to anon', f.sig);
    end if;
  end loop;
end $$;

-- 7. Numérotation des identifiants : uniquement appelée par admin_affecter et admin_review_account
--    (SECURITY DEFINER). Un compte connecté n'a pas à pouvoir « consommer » des numéros.
revoke execute on function public.next_identifiant() from public, anon, authenticated;

-- 8. Fonctions d'aide sans chemin de recherche fixé (alerte « search_path mutable » de Supabase).
alter function public.safe_uuid(text)        set search_path = '';
alter function public.block_mutation()       set search_path = '';
alter function public.next_identifiant()     set search_path = '';
alter function public.affectation_en_cours() set search_path = '';
