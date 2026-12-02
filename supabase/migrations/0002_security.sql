-- 02: Identity context, permission checks, protections, RLS and grants.
-- The server verifies the JWT, then runs each request in a transaction with
--   set_config('app.user_id', ...) and set_config('app.scope_vendor', ...).
-- Only the holder of the app_backend password can set these; browsers never reach the database.
-- Every check below re-reads the user and vendor status from the tables.

create function app.setting_uuid(p text) returns uuid language sql stable as
$$ select nullif(current_setting(p, true), '')::uuid $$;

create function app.uid() returns uuid language sql stable security definer set search_path = '' as $$
  select u.id from app.users u left join app.vendors v on v.id = u.vendor_id
  where u.id = app.setting_uuid('app.user_id') and u.account_status = 'active' and u.removed_at is null
    and (u.is_super_admin or v.status = 'active') $$;

create function app.is_super() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_super_admin from app.users where id = app.uid()), false) $$;

create function app.is_vendor_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_vendor_admin from app.users where id = app.uid()), false) $$;

-- The tenant in scope: the user's own vendor, or the vendor a Super Admin explicitly opened.
create function app.vendor_id() returns uuid language sql stable security definer set search_path = '' as $$
  select case when u.is_super_admin
    then (select id from app.vendors where id = app.setting_uuid('app.scope_vendor'))
    else u.vendor_id end
  from app.users u where u.id = app.uid() $$;

-- Super Admin: reads everything in the opened vendor; manages users and company profile; no project or money writes.
create function app.has_perm(p_key text) returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when app.uid() is null then false
    when app.is_super() then p_key like '%.view' or p_key like 'users.%' or p_key = 'vendor_profile.edit'
    when app.is_vendor_admin() then true
    else exists (
      select 1 from app.users u
      join app.role_permissions rp on rp.role_id = u.role_id and rp.is_allowed
      join app.permissions p on p.id = rp.permission_id
      where u.id = app.uid() and p.permission_key = p_key)
  end $$;

create function app.can_see(p_key text) returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when app.uid() is null then false
    when app.is_super() or app.is_vendor_admin() then true
    else exists (
      select 1 from app.users u
      join app.role_data_restrictions x on x.role_id = u.role_id
      join app.data_restrictions d on d.id = x.restriction_id
      where u.id = app.uid() and d.restriction_key = p_key)
  end $$;

-- Project scope: vendor admin and super admin see all vendor projects, others only assigned ones.
create function app.in_project(p_project uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.uid() is not null and exists (
    select 1 from app.projects p where p.id = p_project and p.vendor_id = app.vendor_id()
      and (app.is_super() or app.is_vendor_admin()
        or exists (select 1 from app.project_members m where m.project_id = p.id and m.user_id = app.uid()))) $$;

create function app.project_open(p_project uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.in_project(p_project) and exists (select 1 from app.projects where id = p_project and status <> 'archived') $$;

create function app.audit(p_vendor uuid, p_action text, p_module text, p_record uuid, p_old jsonb, p_new jsonb)
returns void language sql volatile security definer set search_path = '' as $$
  insert into app.audit_logs (vendor_id, user_id, action, module, record_id, old_values, new_values)
  values (p_vendor, app.setting_uuid('app.user_id'), p_action, p_module, p_record,
          p_old - 'password_hash' - 'client_request_id', p_new - 'password_hash' - 'client_request_id') $$;

-- Can the actor grant everything this role grants? Stops privilege escalation.
create function app.role_within_mine(p_role uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.is_super() or app.is_vendor_admin() or (
    not exists (select 1 from app.role_permissions rp join app.permissions p on p.id = rp.permission_id
                where rp.role_id = p_role and rp.is_allowed and not app.has_perm(p.permission_key))
    and not exists (select 1 from app.role_data_restrictions x join app.data_restrictions d on d.id = x.restriction_id
                where x.role_id = p_role and not app.can_see(d.restriction_key))
    and not exists (select 1 from app.roles where id = p_role and is_system_role)) $$;

-- ---------- Protections (apply to every ordinary write path) ----------
create function app.guard_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare actor uuid := app.setting_uuid('app.user_id');
        sys boolean;
begin
  new.updated_at := now();
  if new.role_id is not null then
    select is_system_role into sys from app.roles where id = new.role_id;
    if sys and not new.is_vendor_admin then raise exception 'The Vendor Admin role is reserved' using errcode = '42501'; end if;
    if new.is_vendor_admin and not sys then raise exception 'The primary Vendor Admin role cannot be changed' using errcode = '42501'; end if;
  end if;
  if tg_op = 'INSERT' then
    if actor is not null and app.uid() is not null and not app.is_super() and new.is_vendor_admin
       and exists (select 1 from app.users where vendor_id = new.vendor_id) then
      raise exception 'The primary Vendor Admin cannot be created here' using errcode = '42501';
    end if;
    if actor is not null and new.role_id is not null and not new.is_vendor_admin and not app.role_within_mine(new.role_id) then
      raise exception 'You cannot assign a role with more access than your own' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.is_vendor_admin and (not new.is_vendor_admin or new.account_status <> 'active' or new.removed_at is not null
      or new.role_id is distinct from old.role_id) then
    raise exception 'The primary Vendor Admin cannot be deactivated, removed or downgraded' using errcode = '42501';
  end if;
  if new.is_vendor_admin and not old.is_vendor_admin then
    raise exception 'The primary Vendor Admin cannot be transferred here' using errcode = '42501';
  end if;
  if new.vendor_id is distinct from old.vendor_id or new.is_super_admin <> old.is_super_admin then
    raise exception 'Company and platform role cannot be changed' using errcode = '42501';
  end if;
  if actor is not null and actor <> old.id then
    if new.removed_at is distinct from old.removed_at and not app.has_perm('users.delete') then
      raise exception 'You cannot remove users' using errcode = '42501';
    end if;
    if (new.full_name, new.role_id, new.account_status) is distinct from (old.full_name, old.role_id, old.account_status)
       and not app.has_perm('users.edit') then
      raise exception 'You cannot edit users' using errcode = '42501';
    end if;
  end if;
  if new.role_id is distinct from old.role_id or new.account_status <> old.account_status or new.removed_at is distinct from old.removed_at then
    if actor = old.id then raise exception 'You cannot change your own role or status' using errcode = '42501'; end if;
    if actor is not null and not (app.role_within_mine(old.role_id) and app.role_within_mine(new.role_id)) then
      raise exception 'You cannot manage a user with more access than your own' using errcode = '42501';
    end if;
    if new.account_status = 'inactive' or new.removed_at is not null then
      update app.sessions set revoked_at = now() where user_id = new.id and revoked_at is null;
    end if;
    if new.removed_at is not null then
      delete from app.project_members where user_id = new.id;
      delete from app.auth_tokens where user_id = new.id;
    end if;
  end if;
  return new;
end $$;
create trigger t_guard before insert or update on app.users for each row execute function app.guard_user();

create function app.guard_role() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.is_system_role then raise exception 'The system role is protected' using errcode = '42501'; end if;
  if tg_op = 'DELETE' then
    if exists (select 1 from app.users where role_id = old.id and removed_at is null) then
      raise exception 'Move users to another role before deleting this one' using errcode = '23503';
    end if;
    -- removed users keep history but need a role to point at
    if exists (select 1 from app.users where role_id = old.id) then
      raise exception 'This role is referenced by removed users and cannot be deleted' using errcode = '23503';
    end if;
    return old;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger t_guard before update or delete on app.roles for each row execute function app.guard_role();

create function app.stamp() returns trigger language plpgsql as $$
begin new.updated_at := now(); new.updated_by := app.setting_uuid('app.user_id'); return new; end $$;
create function app.touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger t_touch before update on app.vendors for each row execute function app.touch();
create trigger t_stamp before update on app.projects for each row execute function app.stamp();

create function app.guard_txn() returns trigger language plpgsql security definer set search_path = '' as $$
declare module text := case tg_table_name when 'materials' then 'materials' else 'payments' end;
begin
  if old.status = 'reversed' then raise exception 'Reversed entries cannot be changed' using errcode = '23514'; end if;
  if new.project_id <> old.project_id or new.vendor_id <> old.vendor_id or new.created_by <> old.created_by then
    raise exception 'Immutable column changed' using errcode = '23514';
  end if;
  new.updated_at := now(); new.updated_by := app.setting_uuid('app.user_id');
  return new;
end $$;
create trigger t_guard before update on app.materials for each row execute function app.guard_txn();
create trigger t_guard before update on app.payments for each row execute function app.guard_txn();

-- ---------- Activity feed and audit log ----------
create function app.log_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
        o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
        n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
        v_type text; v_text text; v_project uuid; v_vendor uuid; v_module text; v_action text;
begin
  if tg_op = 'UPDATE' and (o - 'updated_at' - 'updated_by' - 'activity_seen_at') = (n - 'updated_at' - 'updated_by' - 'activity_seen_at') then
    return null;
  end if;
  v_action := lower(tg_op);
  v_vendor := case when tg_table_name = 'vendors' then (r->>'id')::uuid else (r->>'vendor_id')::uuid end;
  v_module := case tg_table_name when 'vendors' then 'vendor_profile' when 'project_members' then 'projects'
                when 'role_permissions' then 'roles' when 'role_data_restrictions' then 'roles' else tg_table_name end;
  if tg_table_name in ('role_permissions','role_data_restrictions') then
    select vendor_id into v_vendor from app.roles where id = (r->>'role_id')::uuid;
    if v_vendor is null then return null; end if;
  end if;
  if tg_table_name = 'projects' and tg_op <> 'DELETE' then
    v_project := new.id; v_text := new.name;
    v_type := case when tg_op = 'INSERT' then 'project_created' else 'project_updated' end;
  elsif tg_table_name = 'project_members' then
    v_project := (r->>'project_id')::uuid;
    v_type := case when tg_op = 'INSERT' then 'user_assigned' else 'user_removed' end;
    select full_name into v_text from app.users where id = (r->>'user_id')::uuid;
    if not exists (select 1 from app.projects where id = v_project) then v_type := null; end if;
  elsif tg_table_name in ('materials','payments') then
    v_project := (r->>'project_id')::uuid;
    v_type := (case tg_table_name when 'materials' then 'material_' else 'payment_' end)
      || case when tg_op = 'INSERT' then 'added' when r->>'status' = 'reversed' then 'reversed' else 'updated' end;
    v_text := coalesce(r->>'material_name', case r->>'method' when 'upi' then 'UPI' else initcap(replace(r->>'method','_',' ')) end || ' payment');
    if r->>'status' = 'reversed' then v_action := 'reverse'; end if;
  end if;
  if v_type is not null then
    insert into app.activities (vendor_id, project_id, user_id, activity_type, description, related_id)
    values (v_vendor, v_project, app.setting_uuid('app.user_id'), v_type, v_text, (r->>'id')::uuid);
  end if;
  perform app.audit(v_vendor, v_action, v_module,
    coalesce(r->>'id', r->>'role_id', r->>'project_id')::uuid, o - 'activity_seen_at', n - 'activity_seen_at');
  return null;
end $$;
create trigger t_log after insert or update on app.vendors for each row execute function app.log_change();
create trigger t_log after insert or update on app.users for each row execute function app.log_change();
create trigger t_log after insert or update or delete on app.roles for each row execute function app.log_change();
create trigger t_log after insert or delete on app.role_permissions for each row execute function app.log_change();
create trigger t_log after insert or delete on app.role_data_restrictions for each row execute function app.log_change();
create trigger t_log after insert or update or delete on app.projects for each row execute function app.log_change();
create trigger t_log after insert or delete on app.project_members for each row execute function app.log_change();
create trigger t_log after insert or update on app.materials for each row execute function app.log_change();
create trigger t_log after insert or update on app.payments for each row execute function app.log_change();

-- ---------- Grants ----------
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_backend') then
    create role app_backend nologin noinherit;   -- set a password after migrating (see README)
  end if;
end $$;
revoke all on schema app from public;
revoke execute on all functions in schema app from public;
grant usage on schema app to app_backend;
grant execute on function app.setting_uuid(text), app.uid(), app.is_super(), app.is_vendor_admin(), app.vendor_id(),
  app.has_perm(text), app.can_see(text), app.in_project(uuid), app.project_open(uuid), app.role_within_mine(uuid),
  app.stamp(), app.touch() to app_backend;

grant select on app.modules, app.permissions, app.data_restrictions to app_backend;
grant select, insert (business_name, contact_number, address), update (business_name, contact_number, address, status)
  on app.vendors to app_backend;
grant select, insert (vendor_id, role_name, description), update (role_name, description), delete on app.roles to app_backend;
grant select, insert (role_id, permission_id), delete on app.role_permissions to app_backend;
grant select, insert (role_id, restriction_id), delete on app.role_data_restrictions to app_backend;
-- password_hash is neither readable nor writable here
grant select (id, vendor_id, full_name, email, role_id, account_status, is_vendor_admin, is_super_admin,
  email_verified_at, activity_seen_at, removed_at, created_at, updated_at) on app.users to app_backend;
grant insert (vendor_id, full_name, email, role_id) on app.users to app_backend;
grant update (full_name, role_id, account_status, removed_at, activity_seen_at) on app.users to app_backend;
grant select, delete on app.projects to app_backend;
grant insert (id, name, description, customer_name, customer_contact, location, start_date, expected_completion_date, status),
  update (name, description, customer_name, customer_contact, location, start_date, expected_completion_date, status)
  on app.projects to app_backend;
grant select, insert (project_id, user_id), delete on app.project_members to app_backend;
-- money columns are readable only through app.material_rows (see 03)
grant select (id, client_request_id, vendor_id, project_id, status) on app.materials to app_backend;
grant insert (client_request_id, project_id, material_name, description, quantity, unit, purchase_price, selling_price,
  transaction_date, supplier_name, notes),
  update (material_name, description, quantity, unit, purchase_price, selling_price, transaction_date, supplier_name, notes,
  status, reversal_reason) on app.materials to app_backend;
grant select on app.payments to app_backend;
grant insert (client_request_id, project_id, amount, payment_date, method, reference_number, description, notes),
  update (amount, payment_date, method, reference_number, description, notes, status, reversal_reason)
  on app.payments to app_backend;
grant select on app.activities, app.audit_logs to app_backend;

-- Server-derived columns: never supplied by the client
alter table app.projects alter vendor_id set default app.vendor_id(), alter created_by set default app.uid();
alter table app.project_members alter vendor_id set default app.vendor_id(), alter assigned_by set default app.uid();
alter table app.materials alter vendor_id set default app.vendor_id(), alter created_by set default app.uid();
alter table app.payments alter vendor_id set default app.vendor_id(), alter created_by set default app.uid();

create function app.stamp_reversal() returns trigger language plpgsql as $$
begin
  if new.status = 'reversed' and old.status = 'posted' then
    new.reversed_at := now(); new.reversed_by := app.setting_uuid('app.user_id');
  end if;
  return new;
end $$;
revoke execute on function app.stamp_reversal() from public;
create trigger t_a_reverse before update on app.materials for each row execute function app.stamp_reversal();
create trigger t_a_reverse before update on app.payments for each row execute function app.stamp_reversal();

-- Editing values needs <module>.edit; reversing needs transactions.edit.
create function app.guard_txn_perm() returns trigger language plpgsql security definer set search_path = '' as $$
declare content_changed boolean :=
  (to_jsonb(new) - 'status' - 'reversal_reason' - 'reversed_at' - 'reversed_by' - 'updated_at' - 'updated_by' - 'total_cost' - 'total_selling' - 'expected_profit')
  is distinct from
  (to_jsonb(old) - 'status' - 'reversal_reason' - 'reversed_at' - 'reversed_by' - 'updated_at' - 'updated_by' - 'total_cost' - 'total_selling' - 'expected_profit');
begin
  if new.status is distinct from old.status or new.reversal_reason is distinct from old.reversal_reason then
    if not app.has_perm('transactions.edit') then raise exception 'You cannot reverse entries' using errcode = '42501'; end if;
  end if;
  if content_changed then
    if not app.has_perm(tg_table_name || '.edit') then raise exception 'You cannot edit this entry' using errcode = '42501'; end if;
    if tg_table_name = 'materials' and not (app.can_see('materials.view_cost') and app.can_see('materials.view_selling_price')) then
      raise exception 'Editing prices requires permission to see them' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke execute on function app.guard_txn_perm() from public;
create trigger t_b_perm before update on app.materials for each row execute function app.guard_txn_perm();
create trigger t_b_perm before update on app.payments for each row execute function app.guard_txn_perm();

-- ---------- Row Level Security ----------
alter table app.vendors enable row level security;
alter table app.roles enable row level security;
alter table app.users enable row level security;
alter table app.modules enable row level security;
alter table app.permissions enable row level security;
alter table app.data_restrictions enable row level security;
alter table app.role_permissions enable row level security;
alter table app.role_data_restrictions enable row level security;
alter table app.projects enable row level security;
alter table app.project_members enable row level security;
alter table app.materials enable row level security;
alter table app.payments enable row level security;
alter table app.activities enable row level security;
alter table app.audit_logs enable row level security;
alter table app.sessions enable row level security;
alter table app.auth_tokens enable row level security;
alter table app.login_attempts enable row level security;

create policy catalog_read on app.modules for select to app_backend using ((select app.uid()) is not null);
create policy catalog_read on app.permissions for select to app_backend using ((select app.uid()) is not null);
create policy catalog_read on app.data_restrictions for select to app_backend using ((select app.uid()) is not null);

create policy vendors_select on app.vendors for select to app_backend
  using (app.is_super() or id = app.vendor_id());
create policy vendors_insert on app.vendors for insert to app_backend with check (app.is_super());
create policy vendors_update on app.vendors for update to app_backend
  using (app.is_super() or (id = app.vendor_id() and app.has_perm('vendor_profile.edit')))
  with check (app.is_super() or (id = app.vendor_id() and app.has_perm('vendor_profile.edit')));

-- Names are visible inside the company (needed for "recorded by").
create policy users_select on app.users for select to app_backend
  using (app.is_super() or id = app.uid() or vendor_id = app.vendor_id());
create policy users_insert on app.users for insert to app_backend
  with check (app.is_super() and vendor_id is not null or vendor_id = app.vendor_id() and app.has_perm('users.create'));
create policy users_update on app.users for update to app_backend
  using (id = app.uid() or app.is_super() and not is_super_admin
    or vendor_id = app.vendor_id() and (app.has_perm('users.edit') or app.has_perm('users.delete')))
  with check (id = app.uid() or app.is_super() and not is_super_admin
    or vendor_id = app.vendor_id() and (app.has_perm('users.edit') or app.has_perm('users.delete')));

create policy roles_select on app.roles for select to app_backend using (vendor_id = app.vendor_id() or app.is_super());
create policy roles_insert on app.roles for insert to app_backend
  with check (vendor_id = app.vendor_id() and app.has_perm('roles.create'));
create policy roles_update on app.roles for update to app_backend
  using (vendor_id = app.vendor_id() and app.has_perm('roles.edit') and app.role_within_mine(id)
         and id is distinct from (select role_id from app.users where id = app.uid()))
  with check (vendor_id = app.vendor_id());
create policy roles_delete on app.roles for delete to app_backend
  using (vendor_id = app.vendor_id() and app.has_perm('roles.delete') and app.role_within_mine(id));

-- You can only grant what you hold, never to your own role.
create function app.can_edit_role(p_role uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.roles r where r.id = p_role and r.vendor_id = app.vendor_id() and not r.is_system_role)
    and (app.has_perm('roles.edit') or app.has_perm('roles.create'))
    and not app.is_super()
    and p_role is distinct from (select role_id from app.users where id = app.uid())
    and app.role_within_mine(p_role) $$;
revoke execute on function app.can_edit_role(uuid) from public;
grant execute on function app.can_edit_role(uuid) to app_backend;

create policy rp_select on app.role_permissions for select to app_backend
  using (exists (select 1 from app.roles r where r.id = role_id));
create policy rp_insert on app.role_permissions for insert to app_backend with check (
  app.can_edit_role(role_id) and app.has_perm((select p.permission_key from app.permissions p where p.id = permission_id)));
create policy rp_delete on app.role_permissions for delete to app_backend using (app.can_edit_role(role_id));
create policy rr_select on app.role_data_restrictions for select to app_backend
  using (exists (select 1 from app.roles r where r.id = role_id));
create policy rr_insert on app.role_data_restrictions for insert to app_backend with check (
  app.can_edit_role(role_id) and app.can_see((select d.restriction_key from app.data_restrictions d where d.id = restriction_id)));
create policy rr_delete on app.role_data_restrictions for delete to app_backend using (app.can_edit_role(role_id));

-- Creator check lets INSERT ... RETURNING work before the creator's membership row exists.
create policy projects_select on app.projects for select to app_backend
  using (vendor_id = app.vendor_id() and app.has_perm('projects.view') and app.in_project(id));
create policy projects_insert on app.projects for insert to app_backend
  with check (vendor_id = app.vendor_id() and app.has_perm('projects.create'));
create policy projects_update on app.projects for update to app_backend
  using (app.has_perm('projects.edit') and app.in_project(id))
  with check (vendor_id = app.vendor_id() and app.has_perm('projects.edit'));
create policy projects_delete on app.projects for delete to app_backend
  using (app.has_perm('projects.delete') and app.in_project(id));

create policy members_select on app.project_members for select to app_backend
  using (user_id = app.uid() or app.in_project(project_id));
create policy members_insert on app.project_members for insert to app_backend
  with check (vendor_id = app.vendor_id() and app.has_perm('projects.edit') and app.in_project(project_id));
create policy members_delete on app.project_members for delete to app_backend
  using (app.has_perm('projects.edit') and app.in_project(project_id));

-- The creator of a project is assigned to it.
create function app.join_creator() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.project_members (project_id, user_id, vendor_id, assigned_by)
  values (new.id, new.created_by, new.vendor_id, new.created_by);
  return null;
end $$;
revoke execute on function app.join_creator() from public;
create trigger t_z_join after insert on app.projects for each row execute function app.join_creator();

create policy materials_select on app.materials for select to app_backend
  using (app.in_project(project_id) and app.has_perm('materials.view'));
create policy materials_insert on app.materials for insert to app_backend
  with check (vendor_id = app.vendor_id() and app.has_perm('materials.create') and app.project_open(project_id));
create policy materials_update on app.materials for update to app_backend
  using (app.in_project(project_id) and (app.has_perm('materials.edit') or app.has_perm('transactions.edit')))
  with check (vendor_id = app.vendor_id());
create policy payments_select on app.payments for select to app_backend
  using (app.in_project(project_id) and app.has_perm('payments.view'));
create policy payments_insert on app.payments for insert to app_backend
  with check (vendor_id = app.vendor_id() and app.has_perm('payments.create') and app.project_open(project_id));
create policy payments_update on app.payments for update to app_backend
  using (app.in_project(project_id) and (app.has_perm('payments.edit') or app.has_perm('transactions.edit')))
  with check (vendor_id = app.vendor_id());

create policy activities_select on app.activities for select to app_backend
  using (app.has_perm('activities.view') and app.in_project(project_id));
-- Audit payloads contain amounts, so only company admins and the Super Admin read them.
create policy audit_select on app.audit_logs for select to app_backend
  using (app.is_super() or app.is_vendor_admin() and vendor_id = app.vendor_id());
-- sessions, auth_tokens, login_attempts: no policy and no grant. Functions only.
