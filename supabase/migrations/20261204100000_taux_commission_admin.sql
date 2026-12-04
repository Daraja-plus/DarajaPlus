-- DarajaPlus — taux de commission réservés à l'Administrateur (4 déc. 2026)
--
-- Demande du promoteur (4 déc. 2026) : les pourcentages (parts de DarajaPlus, de l'Hôte, de l'Agent, etc.)
-- ne doivent pas être visibles des tiers ; seuls l'Administrateur et les personnes concernées, en cas de
-- nécessité, peuvent les voir.
--
-- Avant : la politique settings_read laissait tout compte connecté lire tous les réglages, y compris
-- settings.commission_rates (répartition des commissions).
-- Après : tous les réglages restent lisibles (tarif de visibilité, taux de change, plafonds, etc. servent
-- aux écrans), sauf commission_rates, réservé à l'Administrateur.
-- La seule fonction qui lit commission_rates (admin_validate_outcome) est SECURITY DEFINER : non touchée.
-- Les lignes commission_entries d'un Hôte restent lisibles par cet Hôte (politique commissions_read inchangée).

alter policy settings_read on public.settings
  using (key <> 'commission_rates' or public.is_admin());
