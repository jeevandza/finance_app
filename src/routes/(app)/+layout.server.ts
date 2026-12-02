import { db, requireUser } from '#lib/server/http.ts';

export const load = async (event) => {
	const ctx = requireUser(event);
	event.depends('app:shell');
	let unread = 0;
	if (ctx.vendor && ctx.perms.includes('activities.view')) {
		[{ unread }] = await db(event, (sql) => sql<{ unread: number }[]>`
			select count(*)::int as unread from app.activities a
			where a.user_id is distinct from app.uid() and a.created_at > (select activity_seen_at from app.users where id = app.uid())`);
	}
	return { ctx, unread };
};
