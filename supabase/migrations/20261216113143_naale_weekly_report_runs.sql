-- Weekly usage report runs (naale-weekly-report/report-runner). Additive only: a new, isolated table.
-- Lock and log for the weekly report: one row per (Israel date of the report's Thursday, kind).
-- `drop table naale_weekly_report_runs;` undoes it.
create table naale_weekly_report_runs (
  week_key text not null,                                              -- Israel date of the report, e.g. 2026-12-17
  kind text not null check (kind in ('preflight', 'send')),
  status text not null check (status in ('sending', 'sent', 'ok', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  recipients_count integer,
  error text,
  primary key (week_key, kind)
);

-- Service role only (RLS on, no policies), same as the other naale_ tables.
alter table naale_weekly_report_runs enable row level security;
