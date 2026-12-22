-- Uitgevoerd op 22 december 2026. Organische ronde van 02:30 naar 09:30 UTC (10:30 winter, 11:30 zomer).
-- Een dag van Meta eindigt om 07:00 of 08:00 UTC; om 02:30 was gisteren dus nog niet af.
-- De advertentieronde van 02:45 blijft staan: die accounts gebruiken de Nederlandse tijd.
-- Terugdraaien: dezelfde regels met '30 2 * * 1-6' en '30 2 * * 0'.
select cron.alter_job(jobid, schedule := '30 9 * * 1-6') from cron.job where jobname = 'meta-sync-nachtelijk';
select cron.alter_job(jobid, schedule := '30 9 * * 0') from cron.job where jobname = 'meta-sync-wekelijks-90d';
