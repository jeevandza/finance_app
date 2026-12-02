import { redirect } from '@sveltejs/kit';
import { txnActions } from '#lib/server/actions.ts';
import { filtersFrom, listActivities, listTxns, monthlyTrend, projectOptions, projectTotals, totalsOf } from '#lib/server/data.ts';
import { can, db, requirePerm, requireUser } from '#lib/server/http.ts';
import { sumMoney } from '#lib/utils/money.ts';

export const load = async (event) => {
	const user = requireUser(event);
	// Sign-in always lands here; send roles without a dashboard somewhere they can use.
	if (user.vendor && !can(user, 'dashboard.view')) redirect(303, can(user, 'projects.view') ? '/projects' : '/settings');
	const ctx = requirePerm(event, 'dashboard.view');
	if (!ctx.vendor) {
		// Platform overview for the Super Admin
		const vendors = await db(event, async (sql) => (await sql`
			select id, business_name, status, users::int, projects::int, received::text, cost::text, selling::text from app.vendor_overview()`).slice());
		return { platform: {
			vendors: vendors.length, active: vendors.filter((v) => v.status === 'active').length,
			users: vendors.reduce((n, v) => n + v.users, 0), projects: vendors.reduce((n, v) => n + v.projects, 0),
			received: sumMoney(vendors.map((v) => v.received)), cost: sumMoney(vendors.map((v) => v.cost)), selling: sumMoney(vendors.map((v) => v.selling)),
			rows: vendors as unknown as { id: string; business_name: string; status: string; projects: number; received: string; cost: string; selling: string }[]
		}, company: null };
	}
	const f = filtersFrom(event.url);
	const company = await db(event, async (sql) => {
		const rows = await projectTotals(sql, f);
		const [{ users }] = await sql<{ users: number }[]>`select count(*)::int as users from app.users where vendor_id = app.vendor_id() and removed_at is null`;
		return {
			filtered: !!(f.from || f.to), rows, totals: totalsOf(rows, ctx.perms, ctx.restrictions),
			projects: await projectOptions(sql), users,
			trend: await monthlyTrend(sql, f),
			recent: (await listTxns(sql, { ...f, q: '', page: 0 }, 6)).rows,
			activities: (await listActivities(sql, { ...f, page: 0 }, 6)).rows
		};
	});
	return { company, platform: null };
};
export const actions = txnActions;
