import { attempt, db, failed, isUuid, mustAffect, requirePerm } from '#lib/server/http.ts';

export const load = async (event) => {
	requirePerm(event, 'projects.edit');
	return db(event, async (sql) => ({
		members: (await sql<{ id: string; full_name: string; email: string }[]>`select u.id, u.full_name, u.email from app.project_members m
			join app.users u on u.id = m.user_id where m.project_id = ${event.params.id} order by u.full_name`).slice(),
		candidates: (await sql<{ id: string; full_name: string }[]>`select u.id, u.full_name from app.users u
			where u.vendor_id = app.vendor_id() and u.removed_at is null and u.account_status = 'active' and not u.is_vendor_admin
			and not exists (select 1 from app.project_members m where m.project_id = ${event.params.id} and m.user_id = u.id) order by u.full_name`).slice()
	}));
};
const change = (add: boolean) => async (event: import('@sveltejs/kit').RequestEvent) => {
	const user = String((await event.request.formData()).get('user_id'));
	const project = event.params.id!;
	if (!isUuid(user)) return failed(400, { error: 'Choose a person' });
	return attempt(async () => {
		await db(event, async (sql) => {
			if (add) await sql`insert into app.project_members (project_id, user_id) values (${project}, ${user}) on conflict do nothing`;
			else mustAffect(await sql`delete from app.project_members where project_id = ${project} and user_id = ${user}`);
		});
	});
};
export const actions = { add: change(true), remove: change(false) };
