-- The copy cron gets its own run row (kind 'copy'), and a takeover keeps the error it replaces in last_error
-- (before, a retry wiped it, so a failed night left no trace). Additive: one nullable column, a wider check.
-- Undo: delete the 'copy' rows, re-add the check with ('preflight', 'send', 'manual'), `alter table ... drop column last_error`.
alter table naale_weekly_report_runs add column last_error text;
alter table naale_weekly_report_runs drop constraint naale_weekly_report_runs_kind_check;
alter table naale_weekly_report_runs add constraint naale_weekly_report_runs_kind_check check (kind in ('preflight', 'send', 'manual', 'copy'));
