-- Grade 10 groups for the weekly usage report (naale-weekly-report/report-groups-table).
-- Additive only: a new, isolated table. Nothing else reads it. `drop table naale_report_groups;` undoes it.
-- Holds the "AI-app list" / "Naale list" split from the lists Idan supplied (not derivable from
-- naale_roster.cohort, whose CHECK allows only naale/tzabarim).
create table naale_report_groups (
  email text primary key check (email = lower(email)),
  group_key text not null check (group_key in ('g10_ai_app', 'g10_naale')),
  created_at timestamptz not null default now()
);

-- Student emails: service role only (RLS on, no policies), same as the other naale_ tables.
alter table naale_report_groups enable row level security;
