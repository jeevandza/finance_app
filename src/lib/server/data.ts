import type { Sql } from './db';
import { isUuid } from './http';
import { presetRange, RANGES, type RangeKey } from '#lib/utils/format.ts';
import type { Activity, Option, Project, ProjectStatus, ProjectTotals, Totals, Trend, Txn } from '#lib/types.ts';
import { sumMoney } from '#lib/utils/money.ts';

export const PAGE_SIZE = 20;
export interface Filters { range: RangeKey; from?: string; to?: string; project?: string; status?: ProjectStatus; kind?: 'material' | 'payment'; q: string; page: number }

const date = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined);
export function filtersFrom(url: URL, projectId?: string): Filters {
	const p = url.searchParams;
	const range = (p.get('range') ?? 'all') in RANGES ? ((p.get('range') ?? 'all') as RangeKey) : 'all';
	const dates = range === 'custom' ? { from: date(p.get('from')), to: date(p.get('to')) } : presetRange(range);
	const status = p.get('status');
	const kind = p.get('kind');
	const project = projectId ?? p.get('project');
	return {
		range, ...dates,
		project: isUuid(project) ? project : undefined,
		status: ['active', 'completed', 'on_hold', 'archived'].includes(status ?? '') ? (status as ProjectStatus) : undefined,
		kind: kind === 'material' || kind === 'payment' ? kind : undefined,
		q: (p.get('q') ?? '').trim().slice(0, 100),
		page: Math.max(0, Math.trunc(Number(p.get('page'))) || 0)
	};
}

export const projectOptions = async (sql: Sql) =>
	(await sql<(Option & { status: ProjectStatus })[]>`select id, name, status from app.projects order by name`).slice();

export async function listProjects(sql: Sql, f?: Pick<Filters, 'q' | 'status'>) {
	const like = `%${(f?.q ?? '').replace(/[\\%_]/g, '\\$&')}%`;
	const rows = await sql<Project[]>`
		select p.*, u.full_name as created_by_name from app.projects p left join app.users u on u.id = p.created_by
		where (p.name ilike ${like} or p.customer_name ilike ${like} or coalesce(p.location,'') ilike ${like})
		  and (${f?.status ?? null}::app.project_status is null or p.status = ${f?.status ?? null}::app.project_status)
		order by p.created_at desc`;
	return rows.slice();
}

export async function projectTotals(sql: Sql, f: Filters) {
	const rows = await sql<ProjectTotals[]>`
		select project_id, project_name, status, received::text, cost::text, selling::text, profit::text, cash::text,
		       material_count::int, payment_count::int
		from app.project_financials(${f.from ?? null}, ${f.to ?? null}, ${f.project ?? null}, ${f.status ?? null})`;
	return rows.slice();
}
/** Exact decimal sums of the per-project rows. A hidden figure stays hidden. */
export function totalsOf(rows: ProjectTotals[], perms: string[], restrictions: string[]): Totals {
	const mv = perms.includes('materials.view'), pv = perms.includes('payments.view');
	const cc = mv && restrictions.includes('materials.view_cost'), cs = mv && restrictions.includes('materials.view_selling_price');
	const sum = (show: boolean, k: 'received' | 'cost' | 'selling' | 'profit' | 'cash') => (show ? sumMoney(rows.map((r) => r[k])) : null);
	return {
		received: sum(pv, 'received'), cost: sum(cc, 'cost'), selling: sum(cs, 'selling'), profit: sum(cc && cs, 'profit'), cash: sum(pv && cc, 'cash'),
		material_count: mv ? rows.reduce((n, r) => n + (r.material_count ?? 0), 0) : null,
		payment_count: pv ? rows.reduce((n, r) => n + (r.payment_count ?? 0), 0) : null
	};
}

export async function monthlyTrend(sql: Sql, f: Filters) {
	const rows = await sql<Trend[]>`select month, received::text, cost::text, selling::text
		from app.monthly_trend(${f.from ?? null}, ${f.to ?? null}, ${f.project ?? null})`;
	return rows.slice();
}

export async function listTxns(sql: Sql, f: Filters, size = PAGE_SIZE) {
	const like = `%${f.q.replace(/[\\%_]/g, '\\$&')}%`;
	const rows = await sql<(Txn & { total: number })[]>`
		select l.id, l.kind, l.project_id, pr.name as project_name, l.title, l.detail, l.amount::text, l.selling_amount::text,
		       l.txn_date, l.status, l.created_at, u.full_name as recorded_by,
		       m.material_name, m.quantity, m.unit, m.purchase_price, m.selling_price, m.expected_profit::text as profit, m.supplier_name,
		       pay.method, pay.reference_number,
		       coalesce(m.description, pay.description) as description, coalesce(m.notes, pay.notes) as notes,
		       coalesce(m.reversal_reason, pay.reversal_reason) as reversal_reason,
		       (count(*) over())::int as total
		from app.ledger l
		join app.projects pr on pr.id = l.project_id
		left join app.users u on u.id = l.created_by
		left join app.material_rows m on l.kind = 'material' and m.id = l.id
		left join app.payments pay on l.kind = 'payment' and pay.id = l.id
		where (${f.project ?? null}::uuid is null or l.project_id = ${f.project ?? null}::uuid)
		  and (${f.kind ?? null}::text is null or l.kind = ${f.kind ?? null}::text)
		  and (${f.from ?? null}::date is null or l.txn_date >= ${f.from ?? null}::date)
		  and (${f.to ?? null}::date is null or l.txn_date <= ${f.to ?? null}::date)
		  and (${f.status ?? null}::app.project_status is null or pr.status = ${f.status ?? null}::app.project_status)
		  and (l.title ilike ${like} or coalesce(l.detail,'') ilike ${like} or pr.name ilike ${like})
		order by l.txn_date desc, l.created_at desc, l.id
		limit ${size} offset ${f.page * size}`;
	return { rows: rows.slice() as Txn[], total: rows[0]?.total ?? 0 };
}

export async function listActivities(sql: Sql, f: Filters, size = 25) {
	const rows = await sql<(Activity & { total: number })[]>`
		select a.id, a.project_id, p.name as project_name, a.activity_type, a.description, u.full_name as user_name, a.created_at,
		       (count(*) over())::int as total
		from app.activities a join app.projects p on p.id = a.project_id left join app.users u on u.id = a.user_id
		where (${f.project ?? null}::uuid is null or a.project_id = ${f.project ?? null}::uuid)
		  and (${f.from ?? null}::date is null or a.created_at >= (${f.from ?? null}::date::timestamp at time zone 'Asia/Kolkata'))
		  and (${f.to ?? null}::date is null or a.created_at < ((${f.to ?? null}::date + 1)::timestamp at time zone 'Asia/Kolkata'))
		order by a.created_at desc, a.id limit ${size} offset ${f.page * size}`;
	return { rows: rows.slice() as Activity[], total: rows[0]?.total ?? 0 };
}
