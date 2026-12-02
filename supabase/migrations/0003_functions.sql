-- 03: Masked views, reporting, vendor registration and authentication functions.

-- The only way to read material money values. Runs as owner, so the WHERE clause repeats the RLS rule
-- and the CASE expressions apply the financial restrictions.
create view app.material_rows with (security_barrier = true) as
  select m.id, m.vendor_id, m.project_id, m.material_name, m.description, m.quantity::text as quantity, m.unit,
    case when c.cost then m.purchase_price::text end as purchase_price,
    case when c.sell then m.selling_price::text end as selling_price,
    case when c.cost then m.total_cost end as total_cost,
    case when c.sell then m.total_selling end as total_selling,
    case when c.cost and c.sell then m.expected_profit end as expected_profit,
    m.transaction_date, m.supplier_name, m.notes, m.status, m.reversal_reason, m.created_by, m.created_at
  from app.materials m
  cross join (select app.can_see('materials.view_cost') as cost, app.can_see('materials.view_selling_price') as sell,
                     app.has_perm('materials.view') as ok) c
  where c.ok and app.in_project(m.project_id);
grant select on app.material_rows to app_backend;

create view app.ledger with (security_invoker = true) as
  select m.id, 'material'::text as kind, m.project_id, m.material_name as title, m.supplier_name as detail,
         m.total_cost as amount, m.total_selling as selling_amount, m.transaction_date as txn_date,
         m.status, m.created_at, m.created_by
  from app.material_rows m
  union all
  select p.id, 'payment', p.project_id, case p.method::text when 'upi' then 'UPI' else initcap(replace(p.method::text,'_',' ')) end || ' payment', p.reference_number,
         p.amount, null, p.payment_date, p.status, p.created_at, p.created_by
  from app.payments p;
grant select on app.ledger to app_backend;

-- Totals per project. NULL means "you are not allowed to see this figure", never zero.
create function app.project_financials(p_from date default null, p_to date default null,
  p_project uuid default null, p_status app.project_status default null)
returns table (project_id uuid, project_name text, status app.project_status,
  received numeric, cost numeric, selling numeric, profit numeric, cash numeric, material_count bigint, payment_count bigint)
language sql stable security invoker set search_path = '' as $$
  with f as (select app.has_perm('materials.view') mv, app.has_perm('payments.view') pv,
                    app.can_see('materials.view_cost') cc, app.can_see('materials.view_selling_price') cs),
  m as (select t.project_id, sum(t.total_cost) c, sum(t.total_selling) s, count(*) n from app.material_rows t
        where t.status = 'posted' and (p_from is null or t.transaction_date >= p_from) and (p_to is null or t.transaction_date <= p_to)
        group by 1),
  p as (select t.project_id, sum(t.amount) a, count(*) n from app.payments t
        where t.status = 'posted' and (p_from is null or t.payment_date >= p_from) and (p_to is null or t.payment_date <= p_to)
        group by 1)
  select pr.id, pr.name, pr.status,
    case when f.pv then coalesce(p.a, 0.00) end,
    case when f.mv and f.cc then coalesce(m.c, 0.00) end,
    case when f.mv and f.cs then coalesce(m.s, 0.00) end,
    case when f.mv and f.cc and f.cs then coalesce(m.s, 0.00) - coalesce(m.c, 0.00) end,
    case when f.pv and f.mv and f.cc then coalesce(p.a, 0.00) - coalesce(m.c, 0.00) end,
    case when f.mv then coalesce(m.n, 0) end,
    case when f.pv then coalesce(p.n, 0) end
  from app.projects pr cross join f
  left join m on m.project_id = pr.id left join p on p.project_id = pr.id
  where (p_project is null or pr.id = p_project) and (p_status is null or pr.status = p_status)
  order by pr.name $$;

create function app.monthly_trend(p_from date default null, p_to date default null, p_project uuid default null)
returns table (month date, received numeric, cost numeric, selling numeric)
language sql stable security invoker set search_path = '' as $$
  select date_trunc('month', l.txn_date)::date,
    sum(l.amount) filter (where l.kind = 'payment'),
    sum(l.amount) filter (where l.kind = 'material'),
    sum(l.selling_amount)
  from app.ledger l
  where l.status = 'posted' and (p_from is null or l.txn_date >= p_from) and (p_to is null or l.txn_date <= p_to)
    and (p_project is null or l.project_id = p_project)
  group by 1 order by 1 $$;

-- Super Admin platform overview (explicit global path; returns nothing to anyone else).
create function app.vendor_overview()
returns table (id uuid, business_name text, contact_number text, status app.status, created_at timestamptz,
  admin_name text, admin_email text, admin_pending boolean, users bigint, projects bigint, received numeric, cost numeric, selling numeric)
language sql stable security definer set search_path = '' as $$
  select v.id, v.business_name, v.contact_number, v.status, v.created_at, a.full_name, a.email, a.password_hash is null,
    (select count(*) from app.users u where u.vendor_id = v.id and u.removed_at is null),
    (select count(*) from app.projects p where p.vendor_id = v.id),
    (select coalesce(sum(amount),0.00) from app.payments x where x.vendor_id = v.id and x.status = 'posted'),
    (select coalesce(sum(total_cost),0.00) from app.materials x where x.vendor_id = v.id and x.status = 'posted'),
    (select coalesce(sum(total_selling),0.00) from app.materials x where x.vendor_id = v.id and x.status = 'posted')
  from app.vendors v left join app.users a on a.vendor_id = v.id and a.is_vendor_admin
  where app.is_super() order by v.business_name $$;

create function app.open_vendor(p_vendor uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_super() or not exists (select 1 from app.vendors where id = p_vendor) then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  perform app.audit(p_vendor, 'open', 'vendors', p_vendor, null, null);
end $$;

-- One atomic registration: vendor, protected role, primary admin. Super Admin only.
create function app.register_vendor(p_business text, p_contact text, p_address text, p_name text, p_email text)
returns table (vendor_id uuid, user_id uuid) language plpgsql security definer set search_path = '' as $$
declare v uuid; r uuid; u uuid;
begin
  if not app.is_super() then raise exception 'Only the Super Admin can add vendors' using errcode = '42501'; end if;
  insert into app.vendors (business_name, contact_number, address)
    values (btrim(p_business), nullif(btrim(p_contact),''), nullif(btrim(p_address),'')) returning id into v;
  insert into app.roles (vendor_id, role_name, description, is_system_role)
    values (v, 'Vendor Admin', 'Full access to the company. Protected.', true) returning id into r;
  insert into app.users (vendor_id, full_name, email, role_id, is_vendor_admin)
    values (v, btrim(p_name), lower(btrim(p_email)), r, true) returning id into u;
  -- editable starter role
  insert into app.roles (vendor_id, role_name, description)
    values (v, 'Project User', 'Works on assigned projects') returning id into r;
  insert into app.role_permissions (role_id, permission_id)
    select r, id from app.permissions where permission_key in ('dashboard.view','projects.view','materials.view','materials.create',
      'payments.view','payments.create','transactions.view','activities.view','reports.view');
  insert into app.role_data_restrictions (role_id, restriction_id) select r, id from app.data_restrictions;
  return query select v, u;
end $$;

create function app.mark_activity_seen() returns void language sql security invoker set search_path = '' as
$$ update app.users set activity_seen_at = now() where id = app.uid() $$;

-- ---------- Authentication (called before or outside a user context) ----------
create function app.auth_login_lookup(p_email text)
returns table (id uuid, password_hash text, allowed boolean) language sql stable security definer set search_path = '' as $$
  select u.id, u.password_hash, u.account_status = 'active' and (u.is_super_admin or v.status = 'active')
  from app.users u left join app.vendors v on v.id = u.vendor_id
  where u.email = lower(btrim(p_email)) and u.removed_at is null $$;

-- Rate limit: records the attempt and says whether it is allowed.
create function app.auth_attempt(p_key text, p_max int, p_minutes int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from app.login_attempts where created_at < now() - interval '1 day';
  perform pg_advisory_xact_lock(hashtext(p_key));
  select count(*) into n from app.login_attempts where key = p_key and created_at > now() - make_interval(mins => p_minutes);
  if n >= p_max then return false; end if;
  insert into app.login_attempts (key) values (p_key);
  return true;
end $$;
create function app.auth_clear_attempts(p_key text) returns void language sql security definer set search_path = '' as
$$ delete from app.login_attempts where key = p_key $$;

create function app.session_create(p_user uuid, p_hash text, p_days int) returns void
language sql security definer set search_path = '' as $$
  delete from app.sessions where user_id = p_user and expires_at < now();
  insert into app.sessions (user_id, family_id, token_hash, expires_at)
  values (p_user, gen_random_uuid(), p_hash, now() + make_interval(days => p_days)) $$;

-- Refresh with rotation. Reusing a rotated token revokes the whole family,
-- except within a short grace period (parallel requests from one browser).
create function app.session_refresh(p_old text, p_new text)
returns table (user_id uuid, rotated boolean) language plpgsql security definer set search_path = '' as $$
declare s app.sessions;
begin
  select * into s from app.sessions where token_hash = p_old for update;
  if not found or s.revoked_at is not null or s.expires_at < now() then return; end if;
  if not exists (select 1 from app.users u left join app.vendors v on v.id = u.vendor_id where u.id = s.user_id
       and u.account_status = 'active' and u.removed_at is null and (u.is_super_admin or v.status = 'active')) then return; end if;
  if s.rotated_at is not null then
    if s.rotated_at > now() - interval '30 seconds' then return query select s.user_id, false; return; end if;
    update app.sessions set revoked_at = now() where family_id = s.family_id and revoked_at is null;
    return;
  end if;
  update app.sessions set rotated_at = now() where id = s.id;
  insert into app.sessions (user_id, family_id, token_hash, expires_at) values (s.user_id, s.family_id, p_new, s.expires_at);
  return query select s.user_id, true;
end $$;

-- Access tokens are only honoured while their session family is alive (immediate logout).
create function app.session_alive(p_user uuid, p_hash text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.sessions s join app.sessions live on live.family_id = s.family_id
    where s.token_hash = p_hash and s.user_id = p_user and live.revoked_at is null and live.expires_at > now()) $$;

create function app.session_revoke(p_hash text) returns void language sql security definer set search_path = '' as $$
  update app.sessions set revoked_at = now() where family_id = (select family_id from app.sessions where token_hash = p_hash) $$;

-- Invite links: caller must be allowed to manage that user.
create function app.token_invite(p_user uuid, p_hash text) returns void language plpgsql security definer set search_path = '' as $$
declare t app.users;
begin
  select * into t from app.users where id = p_user and removed_at is null;
  if not found or t.password_hash is not null then raise exception 'This user has already set a password' using errcode = '23514'; end if;
  if not (app.is_super() and not t.is_super_admin
      or t.vendor_id = app.vendor_id() and (app.has_perm('users.create') or app.has_perm('users.edit')) and app.role_within_mine(t.role_id)) then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  delete from app.auth_tokens where user_id = p_user and purpose = 'invite';
  insert into app.auth_tokens (token_hash, user_id, purpose, expires_at) values (p_hash, p_user, 'invite', now() + interval '72 hours');
  perform app.audit(t.vendor_id, 'invite', 'users', p_user, null, null);
end $$;

create function app.token_reset(p_email text, p_hash text) returns table (full_name text, email text)
language plpgsql security definer set search_path = '' as $$
declare u app.users;
begin
  select * into u from app.users x where x.email = lower(btrim(p_email)) and x.removed_at is null and x.account_status = 'active';
  if not found then return; end if;
  delete from app.auth_tokens where user_id = u.id and purpose = 'reset';
  insert into app.auth_tokens (token_hash, user_id, purpose, expires_at) values (p_hash, u.id, 'reset', now() + interval '1 hour');
  return query select u.full_name, u.email;
end $$;

create function app.token_info(p_hash text) returns table (purpose text, email text, new_email text, full_name text)
language sql stable security definer set search_path = '' as $$
  select t.purpose, u.email, t.new_email, u.full_name from app.auth_tokens t join app.users u on u.id = t.user_id
  where t.token_hash = p_hash and t.used_at is null and t.expires_at > now() and u.removed_at is null $$;

create function app.token_set_password(p_token text, p_password_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t app.auth_tokens;
begin
  update app.auth_tokens set used_at = now() where token_hash = p_token and used_at is null and expires_at > now()
    and purpose in ('invite','reset') returning * into t;
  if not found then return null; end if;
  update app.users set password_hash = p_password_hash, email_verified_at = coalesce(email_verified_at, now())
    where id = t.user_id and removed_at is null;
  update app.sessions set revoked_at = now() where user_id = t.user_id and revoked_at is null;
  perform app.audit((select vendor_id from app.users where id = t.user_id), 'password_set', 'users', t.user_id, null, null);
  return t.user_id;
end $$;

create function app.my_password_hash() returns text language sql stable security definer set search_path = '' as
$$ select password_hash from app.users where id = app.uid() $$;

create function app.change_password(p_hash text, p_keep_session text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if app.uid() is null then raise exception 'Not authorised' using errcode = '42501'; end if;
  update app.users set password_hash = p_hash where id = app.uid();
  update app.sessions set revoked_at = now() where user_id = app.uid() and revoked_at is null
    and family_id is distinct from (select family_id from app.sessions where token_hash = p_keep_session);
  perform app.audit(app.vendor_id(), 'password_change', 'users', app.uid(), null, null);
end $$;

create function app.request_email_change(p_new text, p_hash text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if app.uid() is null then raise exception 'Not authorised' using errcode = '42501'; end if;
  if exists (select 1 from app.users where email = lower(btrim(p_new)) and removed_at is null) then
    raise exception 'That email is already in use' using errcode = '23505';
  end if;
  delete from app.auth_tokens where user_id = app.uid() and purpose = 'email_change';
  insert into app.auth_tokens (token_hash, user_id, purpose, new_email, expires_at)
    values (p_hash, app.uid(), 'email_change', lower(btrim(p_new)), now() + interval '1 hour');
end $$;

-- Same user ID and admin status; only the email changes, after proving control of it.
create function app.confirm_email_change(p_token text) returns boolean language plpgsql security definer set search_path = '' as $$
declare t app.auth_tokens;
begin
  update app.auth_tokens set used_at = now() where token_hash = p_token and used_at is null and expires_at > now()
    and purpose = 'email_change' returning * into t;
  if not found then return false; end if;
  update app.users set email = t.new_email, email_verified_at = now() where id = t.user_id and removed_at is null;
  delete from app.auth_tokens where user_id = t.user_id and purpose = 'reset';
  return true;
end $$;

revoke execute on all functions in schema app from public;
grant execute on function
  app.setting_uuid(text), app.uid(), app.is_super(), app.is_vendor_admin(), app.vendor_id(), app.has_perm(text), app.can_see(text),
  app.in_project(uuid), app.project_open(uuid), app.role_within_mine(uuid), app.can_edit_role(uuid), app.stamp(), app.touch(), app.stamp_reversal(),
  app.project_financials(date,date,uuid,app.project_status), app.monthly_trend(date,date,uuid),
  app.vendor_overview(), app.open_vendor(uuid), app.register_vendor(text,text,text,text,text), app.mark_activity_seen(),
  app.auth_login_lookup(text), app.auth_attempt(text,int,int), app.auth_clear_attempts(text),
  app.session_create(uuid,text,int), app.session_refresh(text,text), app.session_alive(uuid,text), app.session_revoke(text),
  app.token_invite(uuid,text), app.token_reset(text,text), app.token_info(text), app.token_set_password(text,text),
  app.my_password_hash(), app.change_password(text,text), app.request_email_change(text,text), app.confirm_email_change(text)
to app_backend;

-- Supabase API roles get nothing.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on schema app from anon, authenticated;
  end if;
end $$;
