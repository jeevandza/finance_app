import { filtersFrom, listActivities, projectOptions } from '#lib/server/data.ts';
import { db, requireVendor } from '#lib/server/http.ts';

export const load = async (event) => {
	requireVendor(event, 'activities.view');
	const f = filtersFrom(event.url);
	return db(event, async (sql) => {
		const result = { ...(await listActivities(sql, f)), projects: await projectOptions(sql), page: f.page };
		await sql`select app.mark_activity_seen()`;
		return result;
	});
};
