import { filtersFrom, listActivities } from '#lib/server/data.ts';
import { db, requirePerm } from '#lib/server/http.ts';

export const load = async (event) => {
	requirePerm(event, 'activities.view');
	const f = filtersFrom(event.url, event.params.id);
	return { ...(await db(event, (sql) => listActivities(sql, f))), page: f.page };
};
