-- The hand-run report script gets its own run row (kind 'manual'), so it no longer marks the cron's 'send' row as sent.
-- Additive: only widens the allowed values. Undo: delete the 'manual' rows, then re-add the check with ('preflight', 'send').
alter table naale_weekly_report_runs drop constraint naale_weekly_report_runs_kind_check;
alter table naale_weekly_report_runs add constraint naale_weekly_report_runs_kind_check check (kind in ('preflight', 'send', 'manual'));
