import { txnActions } from '#lib/server/actions.ts';
import { loadReport } from '#lib/server/report.ts';

export const load = (event) => loadReport(event);
export const actions = txnActions;
