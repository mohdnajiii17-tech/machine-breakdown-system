-- =====================================================================
-- Factory Lock - Supabase PostgreSQL schema
-- Idempotent: safe to run multiple times in the Supabase SQL editor
-- or via `npm run db:init`.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------
create table if not exists users (
  user_id               text primary key,
  name                  text not null,
  email                 text not null,
  role                  text not null,
  password_hash         text not null,
  skills                text[] not null default '{}',
  is_available          boolean not null default true,
  active_workload_count integer not null default 0,
  assigned_machines     text[] not null default '{}',
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create unique index if not exists uq_users_email on users (lower(email));

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'users_role_check') then
    alter table users add constraint users_role_check
      check (role in ('OPERATOR', 'TECHNICIAN', 'SUPERVISOR', 'INSPECTOR', 'ADMIN'));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Machines
-- ---------------------------------------------------------------------
create table if not exists machines (
  machine_id                text primary key,
  name                      text not null,
  category                  text not null,
  line_location             text not null,
  criticality               text not null default 'MEDIUM',
  status                    text not null default 'AVAILABLE',
  digital_lock_active       boolean not null default false,
  active_lock_id            text,
  active_lock_timestamp     timestamptz,
  active_lock_technician_id text,
  last_maintenance_date     timestamptz not null default now(),
  total_breakdowns_count    integer not null default 0,
  health_score              integer not null default 100,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'machines_criticality_check') then
    alter table machines add constraint machines_criticality_check
      check (criticality in ('HIGH', 'MEDIUM', 'LOW'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'machines_status_check') then
    alter table machines add constraint machines_status_check
      check (status in (
        'AVAILABLE', 'BREAKDOWN_REPORTED', 'MAINTENANCE_LOCKED',
        'TECHNICIAN_ASSIGNED', 'UNDER_MAINTENANCE', 'REPAIR_COMPLETED',
        'INSPECTION_REQUIRED', 'INSPECTION_APPROVED'
      ));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Breakdowns
-- ---------------------------------------------------------------------
create table if not exists breakdowns (
  breakdown_id               text primary key,
  machine_id                 text not null references machines(machine_id) on delete restrict,
  reported_by                text not null references users(user_id) on delete restrict,
  reported_symptom           text not null,
  symptom_label              text not null,
  notes                      text not null default '',
  photo_url                  text not null default '',
  calculated_priority_score  integer not null,
  priority_tier              text not null,
  priority_factors           jsonb not null default '{}'::jsonb,
  status                     text not null default 'REPORTED',
  assigned_technician_id     text references users(user_id) on delete set null,
  repeated_failure_flag      boolean not null default false,
  repeated_failure_details   jsonb not null default '{}'::jsonb,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);

create index if not exists idx_breakdowns_machine on breakdowns (machine_id);
create index if not exists idx_breakdowns_status on breakdowns (status);
-- One active (non-CLOSED) ticket per machine. This is the database-level
-- guarantee that a locked machine cannot receive a second breakdown report.
create unique index if not exists uq_breakdowns_active_machine
  on breakdowns (machine_id) where status <> 'CLOSED';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'breakdowns_symptom_check') then
    alter table breakdowns add constraint breakdowns_symptom_check
      check (reported_symptom in ('NOISE', 'VIBRATION', 'OVERHEATING', 'LEAKAGE', 'STOPPED', 'ELECTRICAL', 'OTHER'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'breakdowns_tier_check') then
    alter table breakdowns add constraint breakdowns_tier_check
      check (priority_tier in ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'breakdowns_status_check') then
    alter table breakdowns add constraint breakdowns_status_check
      check (status in ('REPORTED', 'LOCKED', 'ASSIGNED', 'IN_PROGRESS', 'REPAIRED', 'PENDING_INSPECTION', 'RELEASED', 'CLOSED'));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Job cards
-- ---------------------------------------------------------------------
create table if not exists job_cards (
  job_id                    text primary key,
  breakdown_id              text not null references breakdowns(breakdown_id) on delete restrict,
  machine_id                text not null references machines(machine_id) on delete restrict,
  assigned_technician_id    text not null references users(user_id) on delete restrict,
  assigned_by_supervisor_id text not null references users(user_id) on delete restrict,
  job_stage                 text not null default 'START',
  surfaced_history          jsonb not null default '{}'::jsonb,
  checklist                 jsonb not null default '[]'::jsonb,
  findings_text             text not null default '',
  action_taken_text         text not null default '',
  parts_used                jsonb not null default '[]'::jsonb,
  part_unavailable_flag     boolean not null default false,
  part_unavailable_notes    text not null default '',
  supervisor_inspection     jsonb not null default '{}'::jsonb,
  start_time                timestamptz,
  completion_time           timestamptz,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

create index if not exists idx_job_cards_machine on job_cards (machine_id);
create index if not exists idx_job_cards_breakdown on job_cards (breakdown_id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'job_cards_stage_check') then
    alter table job_cards add constraint job_cards_stage_check
      check (job_stage in ('START', 'FINDING', 'ACTION', 'PARTS_USED', 'COMPLETED'));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Spare parts
-- ---------------------------------------------------------------------
create table if not exists spare_parts (
  part_id                         text primary key,
  name                            text not null,
  category                        text not null,
  current_stock                   integer not null default 0,
  min_stock_threshold             integer not null default 2,
  unit_cost                       numeric(12,2) not null default 0,
  compatible_machine_categories   text[] not null default '{}',
  bin_location                    text not null default '',
  created_at                      timestamptz not null default now(),
  updated_at                      timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'spare_parts_stock_check') then
    alter table spare_parts add constraint spare_parts_stock_check check (current_stock >= 0);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Audit logs (append-only)
-- ---------------------------------------------------------------------
create table if not exists audit_logs (
  log_id         text primary key,
  timestamp      timestamptz not null default now(),
  actor_user_id  text not null,
  actor_name     text not null,
  actor_role     text not null,
  action_type    text not null,
  machine_id     text not null,
  breakdown_id   text,
  previous_state text,
  new_state      text,
  details        text not null default '',
  created_at     timestamptz not null default now()
);

create index if not exists idx_audit_logs_timestamp on audit_logs (timestamp desc);
create index if not exists idx_audit_logs_machine on audit_logs (machine_id);

-- Reject every UPDATE and DELETE on audit_logs. The table is append-only.
create or replace function prevent_audit_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_logs is append-only: % is not permitted', TG_OP;
end;
$$;

drop trigger if exists trg_audit_logs_append_only on audit_logs;
create trigger trg_audit_logs_append_only
  before update or delete on audit_logs
  for each row execute function prevent_audit_mutation();

-- ---------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------
create table if not exists notifications (
  notification_id text primary key,
  user_id         text not null references users(user_id) on delete cascade,
  type            text not null,
  title           text not null,
  message         text not null,
  machine_id      text,
  breakdown_id    text,
  job_id          text,
  is_read         boolean not null default false,
  created_at      timestamptz not null default now()
);

create index if not exists idx_notifications_user on notifications (user_id, created_at desc);
create index if not exists idx_notifications_unread on notifications (user_id) where is_read = false;
