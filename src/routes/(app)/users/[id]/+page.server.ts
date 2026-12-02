import { error, redirect } from '@sveltejs/kit';
import { attempt, db, failed, isUuid, mustAffect, requireVendor } from '#lib/server/http.ts';
import { userActions } from '#lib/server/users.ts';

export const load = async (event) => {
	requireVendor(event, 'users.view');
	if (!isUuid(event.params.id)) error(404);
	return db(event, async (sql) => {
		const [u] = await sql`select u.id, u.full_name, u.email, u.account_status, u.is_vendor_admin, u.role_id, r.role_name,
			u.email_verified_at is null as pending, u.created_at
			from app.users u left join app.roles r on r.id = u.role_id where u.id = ${event.params.id} and u.vendor_id = app.vendor_id() and u.removed_at is null`;
		if (!u) error(404, 'User not found');
		return {
			person: { ...u } as { id: string; full_name: string; email: string; account_status: string; is_vendor_admin: boolean; role_id: string; role_name: string; pending: boolean },
			roles: (await sql<{ id: string; name: string }[]>`select id, role_name as name from app.roles where vendor_id = app.vendor_id() and not is_system_role and app.role_within_mine(id) order by role_name`).slice(),
			assigned: (await sql<{ id: string; name: string }[]>`select p.id, p.name from app.project_members m join app.projects p on p.id = m.project_id where m.user_id = ${event.params.id} order by p.name`).slice(),
			available: (await sql<{ id: string; name: string }[]>`select p.id, p.name from app.projects p where app.has_perm('projects.edit')
				and not exists (select 1 from app.project_members m where m.project_id = p.id and m.user_id = ${event.params.id}) order by p.name`).slice()
		};
	});
};

export const actions = {
	invite: userActions.invite,
	toggle: userActions.toggle,
	save: async (event) => {
		const form = await event.request.formData();
		const name = String(form.get('full_name') ?? '').trim().slice(0, 120);
		const role = String(form.get('role_id') ?? '');
		if (!name) return failed(400, { error: 'Name is required' });
		return attempt(async () => {
			await db(event, async (sql) => {
				const changes = isUuid(role) ? { full_name: name, role_id: role } : { full_name: name };
				mustAffect(await sql`update app.users set ${sql(changes)} where id = ${event.params.id}`);
			});
		});
	},
	remove: async (event) => {
		const result = await attempt(async () => {
			await db(event, async (sql) => mustAffect(await sql`update app.users set removed_at = now() where id = ${event.params.id} and removed_at is null`));
		});
		if (!('status' in result)) redirect(303, '/users');
		return result;
	},
	assign: async (event) => membership(event, true),
	unassign: async (event) => membership(event, false)
};
async function membership(event: import('@sveltejs/kit').RequestEvent, add: boolean) {
	const project = String((await event.request.formData()).get('project_id'));
	if (!isUuid(project)) return failed(400, { error: 'Choose a project' });
	return attempt(async () => {
		await db(event, async (sql) => {
			if (add) await sql`insert into app.project_members (project_id, user_id) values (${project}, ${event.params.id!}) on conflict do nothing`;
			else mustAffect(await sql`delete from app.project_members where project_id = ${project} and user_id = ${event.params.id!}`);
		});
	});
}
