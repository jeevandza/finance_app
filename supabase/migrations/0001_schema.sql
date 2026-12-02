-- 01: Schema. Everything lives in schema "app", which Supabase's Data API does not expose.
-- Only the SvelteKit server connects, as the restricted role "app_backend".
create schema app;
create extension if not exists pgcrypto;

create type app.status as enum ('active','inactive');
create type app.project_status as enum ('active','completed','on_hold','archived');
create type app.payment_method as enum ('cash','bank_transfer','upi','cheque','other');
create type app.txn_status as enum ('posted','reversed');

create table app.vendors (
  id uuid primary key default gen_random_uuid(),
  business_name text not null check (length(btrim(business_name)) between 1 and 150),
  contact_number text,
  address text,
  status app.status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.roles (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references app.vendors(id),
  role_name text not null check (length(btrim(role_name)) between 1 and 60),
  description text,
  is_system_role boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, vendor_id)
);
create unique index roles_name_per_vendor on app.roles (vendor_id, lower(role_name));

-- Super Admin: vendor_id NULL and is_super_admin. Vendor users: vendor_id + role.
create table app.users (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid references app.vendors(id),
  full_name text not null check (length(btrim(full_name)) between 1 and 120),
  email text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  password_hash text,                 -- bcrypt; NULL until the invite is accepted
  role_id uuid,
  account_status app.status not null default 'active',
  is_vendor_admin boolean not null default false,
  is_super_admin boolean not null default false,
  email_verified_at timestamptz,
  activity_seen_at timestamptz not null default now(),
  removed_at timestamptz,             -- soft delete keeps financial history intact
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, vendor_id),
  foreign key (role_id, vendor_id) references app.roles (id, vendor_id),  -- no cross-vendor roles
  constraint super_or_vendor check (
    (is_super_admin and vendor_id is null and role_id is null and not is_vendor_admin) or
    (not is_super_admin and vendor_id is not null and role_id is not null)),
  constraint admin_is_active check (not is_vendor_admin or (account_status = 'active' and removed_at is null))
);
create unique index users_email_unique on app.users (email) where removed_at is null;
create unique index one_primary_admin on app.users (vendor_id) where is_vendor_admin;
create index on app.users (vendor_id);

-- RBAC catalog
create table app.modules (
  id smallint generated always as identity primary key,
  module_key text not null unique,
  module_name text not null,
  description text,
  is_active boolean not null default true,
  sort_order int not null
);
create table app.permissions (
  id smallint generated always as identity primary key,
  module_id smallint not null references app.modules(id),
  permission_key text not null unique,
  action text not null check (action in ('view','create','edit','delete')),
  unique (module_id, action)
);
create table app.role_permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references app.roles(id) on delete cascade,
  permission_id smallint not null references app.permissions(id),
  is_allowed boolean not null default true,
  unique (role_id, permission_id)
);
-- Supplementary financial restrictions: a row GRANTS visibility of the field.
create table app.data_restrictions (
  id smallint generated always as identity primary key,
  restriction_key text not null unique,
  label text not null
);
create table app.role_data_restrictions (
  role_id uuid not null references app.roles(id) on delete cascade,
  restriction_id smallint not null references app.data_restrictions(id),
  primary key (role_id, restriction_id)
);

with m(k, n, d, s) as (values
  ('dashboard','Dashboard','Company summary figures',1),
  ('projects','Projects','Edit also manages members and archiving',2),
  ('materials','Materials','Material purchases',3),
  ('payments','Payments','Money received from customers',4),
  ('transactions','Transactions','Combined ledger. Edit allows reversing entries',5),
  ('activities','Activities','Activity timeline',6),
  ('reports','Reports','View includes PDF and CSV export',7),
  ('users','Users','Create, edit, deactivate and remove users',8),
  ('roles','Roles','Roles and their permissions',9),
  ('vendor_profile','Vendor Profile','Company details',10))
insert into app.modules (module_key, module_name, description, sort_order) select * from m;
insert into app.permissions (module_id, permission_key, action)
  select m.id, m.module_key || '.' || a, a from app.modules m
  cross join unnest(array['view','create','edit','delete']) a order by m.sort_order;
insert into app.data_restrictions (restriction_key, label) values
  ('materials.view_cost', 'See purchase price, actual cost and cash position'),
  ('materials.view_selling_price', 'See selling price and selling value');

create table app.projects (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references app.vendors(id),
  name text not null check (length(btrim(name)) between 1 and 150),
  description text,
  customer_name text not null check (length(btrim(customer_name)) > 0),
  customer_contact text,
  location text,
  start_date date not null,
  expected_completion_date date,
  status app.project_status not null default 'active',
  created_by uuid not null references app.users(id),
  created_at timestamptz not null default now(),
  updated_by uuid references app.users(id),
  updated_at timestamptz not null default now(),
  unique (id, vendor_id),
  check (expected_completion_date is null or expected_completion_date >= start_date)
);
create index on app.projects (vendor_id, status);

create table app.project_members (
  project_id uuid not null,
  user_id uuid not null,
  vendor_id uuid not null,
  assigned_by uuid not null references app.users(id),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id),
  foreign key (project_id, vendor_id) references app.projects (id, vendor_id) on delete cascade,
  foreign key (user_id, vendor_id) references app.users (id, vendor_id)
);
create index on app.project_members (user_id);

create table app.materials (
  id uuid primary key default gen_random_uuid(),
  client_request_id uuid not null unique,
  vendor_id uuid not null,
  project_id uuid not null,
  material_name text not null check (length(btrim(material_name)) > 0),
  description text,
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null check (length(btrim(unit)) > 0),
  purchase_price numeric(14,2) not null check (purchase_price >= 0),
  selling_price numeric(14,2) not null,
  total_cost numeric(18,2) generated always as (round(quantity * purchase_price, 2)) stored,
  total_selling numeric(18,2) generated always as (round(quantity * selling_price, 2)) stored,
  expected_profit numeric(18,2) generated always as
    (round(quantity * selling_price, 2) - round(quantity * purchase_price, 2)) stored,
  transaction_date date not null,
  supplier_name text,
  notes text,
  status app.txn_status not null default 'posted',
  reversed_at timestamptz,
  reversed_by uuid references app.users(id),
  reversal_reason text,
  created_by uuid not null references app.users(id),
  created_at timestamptz not null default now(),
  updated_by uuid references app.users(id),
  updated_at timestamptz not null default now(),
  foreign key (project_id, vendor_id) references app.projects (id, vendor_id),
  constraint selling_not_below_purchase check (selling_price >= purchase_price),
  constraint reversal_complete check (
    (status = 'posted' and reversed_at is null and reversed_by is null and reversal_reason is null) or
    (status = 'reversed' and reversed_at is not null and reversed_by is not null
       and length(btrim(coalesce(reversal_reason,''))) > 0))
);
create index on app.materials (project_id, transaction_date desc);
create index on app.materials (vendor_id, transaction_date desc);

create table app.payments (
  id uuid primary key default gen_random_uuid(),
  client_request_id uuid not null unique,
  vendor_id uuid not null,
  project_id uuid not null,
  amount numeric(14,2) not null check (amount > 0),
  payment_date date not null,
  method app.payment_method not null,
  reference_number text,
  description text,
  notes text,
  status app.txn_status not null default 'posted',
  reversed_at timestamptz,
  reversed_by uuid references app.users(id),
  reversal_reason text,
  created_by uuid not null references app.users(id),   -- "Recorded By"
  created_at timestamptz not null default now(),
  updated_by uuid references app.users(id),
  updated_at timestamptz not null default now(),
  foreign key (project_id, vendor_id) references app.projects (id, vendor_id),
  constraint reversal_complete check (
    (status = 'posted' and reversed_at is null and reversed_by is null and reversal_reason is null) or
    (status = 'reversed' and reversed_at is not null and reversed_by is not null
       and length(btrim(coalesce(reversal_reason,''))) > 0))
);
create index on app.payments (project_id, payment_date desc);
create index on app.payments (vendor_id, payment_date desc);

create table app.activities (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null,
  project_id uuid not null,
  user_id uuid references app.users(id),
  activity_type text not null,
  description text not null,          -- never contains amounts
  related_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (project_id, vendor_id) references app.projects (id, vendor_id) on delete cascade
);
create index on app.activities (vendor_id, created_at desc);
create index on app.activities (project_id, created_at desc);

create table app.audit_logs (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid,
  user_id uuid,
  action text not null,
  module text not null,
  record_id uuid,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default clock_timestamp()
);
create index on app.audit_logs (vendor_id, created_at desc);

-- Authentication state. The backend reaches these only through functions.
create table app.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id) on delete cascade,
  family_id uuid not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  rotated_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index on app.sessions (user_id);
create index on app.sessions (family_id);
create table app.auth_tokens (
  token_hash text primary key,
  user_id uuid not null references app.users(id) on delete cascade,
  purpose text not null check (purpose in ('invite','reset','email_change')),
  new_email text,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create table app.login_attempts (
  id bigint generated always as identity primary key,
  key text not null,
  created_at timestamptz not null default now()
);
create index on app.login_attempts (key, created_at desc);
