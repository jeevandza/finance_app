import { txnActions } from '#lib/server/actions.ts';
import { filtersFrom, listTxns, PAGE_SIZE, projectOptions } from '#lib/server/data.ts';
import { db, requireVendor } from '#lib/server/http.ts';

export const load = async (event) => {
	requireVendor(event, 'transactions.view');
	const f = filtersFrom(event.url);
	return db(event, async (sql) => ({ ...(await listTxns(sql, f)), projects: await projectOptions(sql), page: f.page, size: PAGE_SIZE }));
};
export const actions = txnActions;
