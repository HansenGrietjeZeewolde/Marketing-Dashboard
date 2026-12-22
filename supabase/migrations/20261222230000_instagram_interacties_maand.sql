-- Uitgevoerd op 22 december 2026. Instagram-interacties per kalendermaand volgens de telling die Meta sinds
-- december 2026 gebruikt, ook voor oude maanden. Eigen kolom: account_daily.total_interactions
-- (de oude telling) blijft ongewijzigd. Leeg = niet geleverd.
alter table public.account_month_totals add column interactions bigint check (interactions >= 0);
