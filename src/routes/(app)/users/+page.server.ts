import { invite } from '#lib/server/actions.ts';
import { attempt, db, parseForm, requirePerm, requireVendor } from '#lib/server/http.ts';
import { userSchema } from '#lib/validation.ts';

export const load = async (event) => {
	requireVendor(event, 'users.view');
	return db(event, async (sql) => ({
		users: (await sql<{ id: string; full_name: string; email: string; account_status: string; is_vendor_admin: boolean; pending: boolean; role_name: string | null; projects: number }[]>`
			select u.id, u.full_name, u.email, u.account_status, u.is_vendor_admin, u.email_verified_at is null as pending, r.role_name,
			  (select count(*)::int from app.project_members m where m.user_id = u.id) as projects
			from app.users u left join app.roles r on r.id = u.role_id
			where u.vendor_id = app.vendor_id() and u.removed_at is null order by u.is_vendor_admin desc, u.full_name`).slice(),
		roles: (await sql<{ id: string; name: string }[]>`select id, role_name as name from app.roles
			where vendor_id = app.vendor_id() and not is_system_role and app.role_within_mine(id) order by role_name`).slice()
	}));
};
export const actions = {
	create: async (event) => {
		requirePerm(event, 'users.create');
		const parsed = await parseForm(event.request, userSchema);
		if (parsed.invalid) return parsed.invalid;
		const u = parsed.data!;
		return attempt(async () => {
			const [row] = await db(event, (sql) => sql`insert into app.users (vendor_id, full_name, email, role_id)
				values (app.vendor_id(), ${u.full_name}, ${u.email}, ${u.role_id}) returning id`);
			return invite(event, row.id);
		}, parsed.values);
	}
};
