import { redirect } from '@sveltejs/kit';
import { attempt, db, parseForm, requirePerm, requireVendor } from '#lib/server/http.ts';
import { roleSchema } from '#lib/validation.ts';

export const load = async (event) => {
	requireVendor(event, 'roles.view');
	return { roles: await db(event, async (sql) => (await sql<{ id: string; role_name: string; description: string | null; is_system_role: boolean; users: number }[]>`
		select r.id, r.role_name, r.description, r.is_system_role,
		  (select count(*)::int from app.users u where u.role_id = r.id and u.removed_at is null) as users
		from app.roles r where r.vendor_id = app.vendor_id() order by r.is_system_role desc, r.role_name`).slice()) };
};
export const actions = {
	create: async (event) => {
		requirePerm(event, 'roles.create');
		const parsed = await parseForm(event.request, roleSchema);
		if (parsed.invalid) return parsed.invalid;
		let id = '';
		const result = await attempt(async () => {
			const [row] = await db(event, (sql) => sql`insert into app.roles (vendor_id, role_name, description)
				values (app.vendor_id(), ${parsed.data!.role_name}, ${parsed.data!.description || null}) returning id`);
			id = row.id;
		}, parsed.values);
		if (id) redirect(303, `/roles/${id}`);
		return result;
	}
};
