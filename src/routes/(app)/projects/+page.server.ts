import { saveProject } from '#lib/server/actions.ts';
import { filtersFrom, listProjects, projectTotals } from '#lib/server/data.ts';
import { db, requireVendor } from '#lib/server/http.ts';

export const load = async (event) => {
	requireVendor(event, 'projects.view');
	const f = filtersFrom(event.url);
	return db(event, async (sql) => ({
		projects: await listProjects(sql, f),
		totals: await projectTotals(sql, { ...f, from: undefined, to: undefined, project: undefined })
	}));
};
export const actions = { create: (event) => saveProject(event) };
