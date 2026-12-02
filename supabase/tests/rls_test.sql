-- Cross-vendor and permission tests (architecture doc §11). Uses the production role app_backend.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\pset format unaligned
begin;
create function pg_temp.ok(c boolean, n text) returns text language plpgsql as $$
begin if c is not true then raise exception 'FAIL: %', n; end if; return 'ok  ' || n; end $$;
create function pg_temp.blocked(q text, n text) returns text language plpgsql as $$
declare k bigint;
begin
  begin execute q; get diagnostics k = row_count;
  exception when others then return 'ok  ' || n || ' [' || sqlstate || ']'; end;
  if k = 0 then return 'ok  ' || n || ' [0 rows]'; end if;
  raise exception 'FAIL (allowed): %', n;
end $$;
create function pg_temp.as_user(e text, scope uuid default null) returns void language plpgsql security definer as $$
begin
  perform set_config('app.user_id', coalesce((select id::text from app.users where email = e), ''), true);
  perform set_config('app.scope_vendor', coalesce(scope::text, ''), true);
end $$;

insert into app.users (full_name, email, is_super_admin) values ('Root','root@t.local', true);
set local role app_backend;
select pg_temp.as_user('root@t.local');
create temp table ids as
  select 'A' k, * from app.register_vendor('Vendor A','','','Asha','asha@t.local')
  union all select 'B', * from app.register_vendor('Vendor B','','','Bala','bala@t.local');
select pg_temp.ok((select count(*) = 2 from app.vendor_overview() where business_name in ('Vendor A','Vendor B')), 'super admin adds and sees vendors');
select pg_temp.ok((select count(*) = 0 from app.projects), 'super admin sees no project data until a vendor is opened');
select pg_temp.blocked($q$insert into app.projects (name, customer_name, start_date) values ('x','y','2026-01-01')$q$, 'super admin cannot write project data');

-- Vendor A admin creates projects, a role-limited user and data
select pg_temp.as_user('asha@t.local');
insert into app.projects (id, name, customer_name, start_date) values
  ('a0000000-0000-0000-0000-000000000001','A One','C','2026-11-01'), ('a0000000-0000-0000-0000-000000000002','A Two','C','2026-11-01');
insert into app.users (vendor_id, full_name, email, role_id)
  select app.vendor_id(), 'Uma', 'uma@t.local', id from app.roles where role_name = 'Project User' and vendor_id = app.vendor_id();
insert into app.project_members (project_id, user_id) select 'a0000000-0000-0000-0000-000000000001', id from app.users where email = 'uma@t.local';
insert into app.materials (client_request_id, project_id, material_name, quantity, unit, purchase_price, selling_price, transaction_date)
  values (gen_random_uuid(),'a0000000-0000-0000-0000-000000000001','Cement',2.555,'kg',10.01,12.99,'2026-11-02');
insert into app.payments (client_request_id, project_id, amount, payment_date, method)
  values (gen_random_uuid(),'a0000000-0000-0000-0000-000000000001',100,'2026-11-03','upi');
select pg_temp.ok((select received=100.00 and cost=25.58 and selling=33.19 and profit=7.61 and cash=74.42
  from app.project_financials(null,null,'a0000000-0000-0000-0000-000000000001')), 'calculations');

-- Cross-vendor isolation
select pg_temp.as_user('bala@t.local');
insert into app.projects (id, name, customer_name, start_date) values ('b0000000-0000-0000-0000-000000000001','B One','C','2026-11-01');
select pg_temp.ok((select count(*) = 1 from app.projects), 'vendor B cannot list vendor A projects');
select pg_temp.ok((select count(*) = 0 from app.material_rows) and (select count(*) = 0 from app.payments) and (select count(*) = 0 from app.activities where project_id::text like 'a%'), 'vendor B sees no A records');
select pg_temp.ok((select count(*) = 0 from app.users where email like '%a@t.local' and email <> 'bala@t.local'), 'vendor B cannot list A users');
select pg_temp.blocked($q$update app.projects set name='x' where id::text like 'a%'$q$, 'B cannot edit A project');
select pg_temp.blocked($q$delete from app.projects where id::text like 'a%'$q$, 'B cannot delete A project');
select pg_temp.blocked($q$insert into app.payments (client_request_id, project_id, amount, payment_date, method) values (gen_random_uuid(),'a0000000-0000-0000-0000-000000000001',1,'2026-11-03','cash')$q$, 'B cannot pay into A project');
select pg_temp.blocked($q$insert into app.projects (vendor_id,name,customer_name,start_date) values (gen_random_uuid(),'x','y','2026-01-01')$q$, 'client cannot supply vendor_id');
select pg_temp.blocked(format($q$insert into app.users (vendor_id, full_name, email, role_id) values (app.vendor_id(),'x','x@t.local',%L)$q$,
  (select id from app.roles limit 0)), 'user needs a role');
reset role;
select pg_temp.blocked(format($q$insert into app.materials (client_request_id, vendor_id, project_id, material_name, quantity, unit, purchase_price, selling_price, transaction_date, created_by)
  values (gen_random_uuid(), %L, 'a0000000-0000-0000-0000-000000000001','x',1,'kg',1,1,'2026-11-02', %L)$q$,
  (select vendor_id from ids where k='B'), (select user_id from ids where k='B')), 'composite FK rejects vendor mismatch');
create temp table a_role as select id from app.roles where vendor_id = (select vendor_id from ids where k='A') and role_name = 'Project User';
grant select on a_role to app_backend;
set local role app_backend;
select pg_temp.blocked($q$insert into app.users (vendor_id, full_name, email, role_id) select app.vendor_id(),'x','x@t.local', id from a_role$q$, 'cannot assign another vendor''s role');
select set_config('app.scope_vendor', (select vendor_id::text from ids where k='A'), true) \g /dev/null
select pg_temp.ok((select count(*) = 1 from app.projects), 'forged scope ignored for vendor users');

-- Project scope and permissions
select pg_temp.as_user('uma@t.local');
select pg_temp.ok((select array_agg(name) = array['A One'] from app.projects), 'user sees only assigned project');
select pg_temp.blocked($q$insert into app.projects (name,customer_name,start_date) values ('x','y','2026-01-01')$q$, 'no projects.create');
select pg_temp.blocked($q$insert into app.payments (client_request_id, project_id, amount, payment_date, method) values (gen_random_uuid(),'a0000000-0000-0000-0000-000000000002',1,'2026-11-03','cash')$q$, 'cannot write to unassigned project');
select pg_temp.blocked($q$update app.materials set quantity = 9$q$, 'no materials.edit');
select pg_temp.blocked($q$update app.payments set status='reversed', reversal_reason='x'$q$, 'no reversal');
select pg_temp.blocked($q$update app.users set role_id = role_id, account_status='inactive' where id = app.uid()$q$, 'cannot change own status');
select pg_temp.blocked($q$insert into app.roles (vendor_id, role_name) values (app.vendor_id(),'x')$q$, 'no roles.create');
select pg_temp.blocked($q$insert into app.role_permissions (role_id, permission_id) select u.role_id, p.id from app.users u, app.permissions p where u.id = app.uid() and p.permission_key='users.edit'$q$, 'cannot grant self');
select pg_temp.blocked($q$select password_hash from app.users$q$, 'password hash unreadable');
select pg_temp.blocked($q$select purchase_price from app.materials$q$, 'base money columns unreadable');
select pg_temp.blocked($q$select * from app.sessions$q$, 'sessions unreadable');
select pg_temp.ok((select count(*) = 0 from app.audit_logs), 'audit hidden from ordinary users');
select pg_temp.blocked($q$delete from app.activities$q$, 'activities append-only');
select pg_temp.blocked($q$insert into app.audit_logs (action,module) values ('x','y')$q$, 'audit not forgeable');
select pg_temp.ok((select count(*) = 0 from app.vendor_overview()), 'overview is super admin only');
select pg_temp.blocked($q$select * from app.register_vendor('x','','','y','y@t.local')$q$, 'only super admin adds vendors');

-- Financial restrictions
select pg_temp.as_user('asha@t.local');
delete from app.role_data_restrictions where role_id in (select id from a_role)
  and restriction_id = (select id from app.data_restrictions where restriction_key='materials.view_cost');
select pg_temp.as_user('uma@t.local');
select pg_temp.ok((select purchase_price is null and total_cost is null and expected_profit is null and total_selling = 33.19 from app.material_rows), 'cost hidden without view_cost');
select pg_temp.ok((select cost is null and cash is null and profit is null and received = 100.00 from app.project_financials()), 'totals hide cost, cash and profit');
select pg_temp.ok((select bool_and(amount is null) from app.ledger where kind='material'), 'ledger hides cost');

-- Delegated user management cannot escalate
select pg_temp.as_user('asha@t.local');
insert into app.roles (vendor_id, role_name) values (app.vendor_id(), 'HR');
insert into app.role_permissions (role_id, permission_id)
  select r.id, p.id from app.roles r, app.permissions p where r.role_name='HR' and r.vendor_id=app.vendor_id()
  and p.permission_key in ('users.view','users.create','users.edit','users.delete','roles.view','roles.edit');
insert into app.users (vendor_id, full_name, email, role_id) select app.vendor_id(),'Hari','hari@t.local',id from app.roles where role_name='HR' and vendor_id=app.vendor_id();
select pg_temp.as_user('hari@t.local');
select pg_temp.blocked($q$insert into app.users (vendor_id, full_name, email, role_id) select app.vendor_id(),'x','x2@t.local', id from a_role$q$, 'cannot assign a stronger role');
select pg_temp.blocked($q$update app.users set account_status='inactive' where is_vendor_admin$q$, 'primary admin cannot be deactivated');
select pg_temp.blocked($q$update app.users set removed_at=now() where is_vendor_admin$q$, 'primary admin cannot be removed');
select pg_temp.blocked($q$update app.roles set role_name='x' where is_system_role$q$, 'system role protected');
select pg_temp.blocked($q$insert into app.role_permissions (role_id, permission_id) select a.id, p.id from a_role a, app.permissions p where p.permission_key='materials.delete'$q$, 'cannot grant unheld permission');
select pg_temp.as_user('root@t.local');
select pg_temp.blocked($q$update app.users set account_status='inactive' where email='asha@t.local'$q$, 'even super admin cannot deactivate primary admin here');

-- Reversal and disabled accounts
select pg_temp.as_user('asha@t.local');
update app.payments set status='reversed', reversal_reason='wrong';
select pg_temp.ok((select received = 0.00 from app.project_financials(null,null,'a0000000-0000-0000-0000-000000000001')), 'reversed excluded');
select pg_temp.blocked($q$update app.payments set amount = 1$q$, 'reversed is final');
update app.users set account_status='inactive' where email='uma@t.local';
select pg_temp.as_user('uma@t.local');
select pg_temp.ok((select count(*) from app.projects) + (select count(*) from app.users) + (select count(*) from app.material_rows) = 0, 'disabled user sees nothing');
select pg_temp.as_user('root@t.local');
update app.vendors set status='inactive' where business_name='Vendor A';
select pg_temp.as_user('asha@t.local');
select pg_temp.ok((select count(*) from app.projects) + (select count(*) from app.payments) = 0, 'inactive vendor blocks everyone');
select pg_temp.as_user('root@t.local', (select vendor_id from ids where k='A'));
select pg_temp.ok((select count(*) = 2 from app.projects), 'super admin reads an opened vendor');
select pg_temp.ok((select count(*) > 0 from app.audit_logs), 'audit recorded');
select pg_temp.as_user('nobody@t.local');
select pg_temp.ok((select count(*) from app.vendors) + (select count(*) from app.users) = 0, 'no identity, no data');
reset role;
select 'ALL TESTS PASSED';
rollback;
