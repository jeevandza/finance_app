import type { RequestEvent } from '@sveltejs/kit';
import { filtersFrom, listTxns, projectTotals, totalsOf, projectOptions } from './data';
import { db, requireVendor } from './http';

const LIMIT = 5000;

/** One loader for the report screen and both exports, so they always agree. */
export async function loadReport(event: RequestEvent) {
	const ctx = requireVendor(event, 'reports.view');
	const f = { ...filtersFrom(event.url, event.params.id), q: '', page: 0 };
	return db(event, async (sql) => {
		const rows = await projectTotals(sql, f);
		const txns = await listTxns(sql, f, LIMIT);
		return {
			from: f.from ?? null, to: f.to ?? null, rows, totals: totalsOf(rows, ctx.perms, ctx.restrictions),
			txns: txns.rows, truncated: txns.total > LIMIT, projects: await projectOptions(sql), company: ctx.vendor.name
		};
	});
}
