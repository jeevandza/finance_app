import { error, redirect } from '@sveltejs/kit';
import { attempt, db, isUuid, mustAffect, parseForm, requireVendor } from '#lib/server/http.ts';
import { roleSchema } from '#lib/validation.ts';

export const load = async (event) => {
	requireVendor(event, 'roles.view');
	if (!isUuid(event.params.id)) error(404);
	const id = event.params.id;
	return db(event, async (sql) => {
		const [role] = await sql`select id, role_name, description, is_system_role, app.can_edit_role(id) as editable,
			app.has_perm('roles.delete') and app.role_within_mine(id) and not is_system_role as deletable
			from app.roles where id = ${id} and vendor_id = app.vendor_id()`;
		if (!role) error(404, 'Role not found');
		// The matrix is built from the database catalog, not hard-coded.
		const permissions = await sql<{ id: number; module: string; hint: string | null; action: string; granted: boolean; mine: boolean }[]>`
			select p.id, m.module_name as module, m.description as hint, p.action, app.has_perm(p.permission_key) as mine,
			  ${role.is_system_role} or exists (select 1 from app.role_permissions rp where rp.role_id = ${id} and rp.permission_id = p.id and rp.is_allowed) as granted
			from app.permissions p join app.modules m on m.id = p.module_id where m.is_active order by m.sort_order, array_position(array['view','create','edit','delete'], p.action::text)`;
		const restrictions = await sql<{ id: number; label: string; granted: boolean; mine: boolean }[]>`
			select d.id, d.label, app.can_see(d.restriction_key) as mine,
			  ${role.is_system_role} or exists (select 1 from app.role_data_restrictions x where x.role_id = ${id} and x.restriction_id = d.id) as granted
			from app.data_restrictions d order by d.id`;
		return {
			role: { ...role } as { id: string; role_name: string; description: string | null; is_system_role: boolean; editable: boolean; deletable: boolean },
			permissions: permissions.slice(), restrictions: restrictions.slice()
		};
	});
};

export const actions = {
	permissions: async (event) => {
		const form = await event.request.formData();
		const ids = (name: string) => form.getAll(name).map(Number).filter(Number.isInteger);
		const perms = ids('permission'), restrictions = ids('restriction'), id = event.params.id;
		return attempt(async () => {
			// One transaction: either the whole matrix is saved or nothing.
			await db(event, async (sql) => {
				const [r] = await sql`select app.can_edit_role(${id}) as ok`;
				if (!r.ok) throw Object.assign(new Error('permission denied'), { code: '42501' });
				await sql`delete from app.role_permissions where role_id = ${id} and not (permission_id = any(${perms}::int[]))`;
				for (const p of perms) await sql`insert into app.role_permissions (role_id, permission_id) select ${id}, ${p}
					where not exists (select 1 from app.role_permissions where role_id = ${id} and permission_id = ${p})`;
				await sql`delete from app.role_data_restrictions where role_id = ${id} and not (restriction_id = any(${restrictions}::int[]))`;
				for (const x of restrictions) await sql`insert into app.role_data_restrictions (role_id, restriction_id) select ${id}, ${x}
					where not exists (select 1 from app.role_data_restrictions where role_id = ${id} and restriction_id = ${x})`;
			});
			return { ok: 'Permissions saved' };
		});
	},
	rename: async (event) => {
		const parsed = await parseForm(event.request, roleSchema);
		if (parsed.invalid) return parsed.invalid;
		return attempt(async () => {
			await db(event, async (sql) => mustAffect(await sql`update app.roles set role_name = ${parsed.data!.role_name}, description = ${parsed.data!.description || null} where id = ${event.params.id}`));
		});
	},
	remove: async (event) => {
		const result = await attempt(async () => {
			await db(event, async (sql) => mustAffect(await sql`delete from app.roles where id = ${event.params.id}`));
		});
		if (!('status' in result)) redirect(303, '/roles');
		return result;
	}
};
