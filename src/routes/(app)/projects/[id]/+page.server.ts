import { error, redirect } from '@sveltejs/kit';
import { saveProject, txnActions } from '#lib/server/actions.ts';
import { filtersFrom, listActivities, listTxns, monthlyTrend, projectTotals, totalsOf } from '#lib/server/data.ts';
import { attempt, db, mustAffect } from '#lib/server/http.ts';

export const load = async (event) => {
	const ctx = event.locals.ctx!;
	const f = filtersFrom(event.url, event.params.id);
	return db(event, async (sql) => {
		const rows = await projectTotals(sql, { ...f, status: undefined });
		if (!rows.length) error(404, 'Project not found');
		return {
			filtered: !!(f.from || f.to), totals: totalsOf(rows, ctx.perms, ctx.restrictions), trend: await monthlyTrend(sql, f),
			recent: (await listTxns(sql, { ...f, status: undefined, q: '', page: 0 }, 6)).rows,
			activities: (await listActivities(sql, { ...f, page: 0 }, 6)).rows
		};
	});
};
export const actions = {
	...txnActions,
	update: (event) => saveProject(event, event.params.id),
	remove: async (event) => {
		const result = await attempt(async () => {
			await db(event, async (sql) => mustAffect(await sql`delete from app.projects where id = ${event.params.id}`));
		});
		if (!('status' in result)) redirect(303, '/projects');
		return result;
	}
};
