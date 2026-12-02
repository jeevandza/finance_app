import { txnActions } from '#lib/server/actions.ts';
import { filtersFrom, listTxns, PAGE_SIZE } from '#lib/server/data.ts';
import { db, requirePerm } from '#lib/server/http.ts';

export const load = async (event) => {
	requirePerm(event, 'materials.view');
	const f = { ...filtersFrom(event.url, event.params.id), kind: 'material' as const, status: undefined };
	return { ...(await db(event, (sql) => listTxns(sql, f))), page: f.page, size: PAGE_SIZE };
};
export const actions = txnActions;
