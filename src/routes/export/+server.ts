import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { loadReport } from '#lib/server/report.ts';
import { toCSV } from '#lib/utils/csv.ts';
import { formatDate, PAYMENT_METHOD, todayISO } from '#lib/utils/format.ts';
import { formatMoney, formatQty } from '#lib/utils/money.ts';

// Same loader as the report page: same permissions, same hidden fields.
export const GET = async (event) => {
	const r = await loadReport(event);
	const pdf = event.url.searchParams.get('format') === 'pdf';
	const money = (v: string | null | undefined) => (v == null ? '' : pdf ? formatMoney(v).replace('₹', '') : v);
	const period = r.from || r.to ? `${formatDate(r.from)} to ${formatDate(r.to)}` : 'All time';
	const summary = [
		['Total received', r.totals.received], ['Total actual cost', r.totals.cost], ['Total selling value (expected)', r.totals.selling],
		['Expected profit', r.totals.profit], [r.from || r.to ? 'Net cash movement in period' : 'Cash position', r.totals.cash]
	].filter(([, v]) => v != null).map(([k, v]) => [k!, money(v)]);
	const head = ['Date', 'Type', 'Project', 'Item', 'Quantity', 'Cost / received', 'Selling value', 'Reference / supplier', 'Status'];
	const body = r.txns.map((t) => [
		t.txn_date, t.kind === 'material' ? 'Material' : 'Payment', t.project_name,
		t.kind === 'material' ? t.title : PAYMENT_METHOD[t.method!], t.quantity ? `${formatQty(t.quantity)} ${t.unit}` : '',
		money(t.amount), money(t.selling_amount), t.detail ?? '', t.status === 'reversed' ? 'Reversed' : 'Posted'
	]);
	const name = `report-${todayISO()}`;

	if (!pdf) {
		const csv = toCSV([[`${r.company} report`], ['Period', period], ...summary, [], head, ...body]);
		return new Response('﻿' + csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}.csv"` } });
	}
	const doc = new jsPDF({ orientation: 'landscape' });
	doc.setFontSize(15).text(`${r.company} - Financial report`, 14, 15);
	doc.setFontSize(9).text(`Period: ${period}    Amounts in INR    Reversed entries are excluded from totals`, 14, 21);
	autoTable(doc, { startY: 25, head: [['Summary', 'INR']], body: summary, tableWidth: 110, styles: { fontSize: 9 }, headStyles: { fillColor: [43, 47, 119] }, columnStyles: { 1: { halign: 'right' } } });
	autoTable(doc, { head: [head], body, styles: { fontSize: 8 }, headStyles: { fillColor: [43, 47, 119] }, columnStyles: { 5: { halign: 'right' }, 6: { halign: 'right' } } });
	if (r.truncated) doc.text('List limited to the latest 5,000 transactions. Totals include everything.', 14, 8);
	return new Response(doc.output('arraybuffer'), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${name}.pdf"` } });
};
