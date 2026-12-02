export const TIME_ZONE = 'Asia/Kolkata';
export const todayISO = (now = new Date()) =>
	new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export const formatDate = (iso: string | null | undefined) =>
	iso ? new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : '—';
export const formatDateTime = (d: Date | string) =>
	new Intl.DateTimeFormat('en-IN', { timeZone: TIME_ZONE, day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(d));
export const formatMonth = (iso: string) =>
	new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

function shift(iso: string, days: number) {
	const d = new Date(`${iso}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}
export const RANGES = { all: 'All time', '30d': 'Last 30 days', month: 'This month', fy: 'This financial year', custom: 'Custom dates' } as const;
export type RangeKey = keyof typeof RANGES;
export function presetRange(key: RangeKey, today = todayISO()): { from?: string; to?: string } {
	if (key === '30d') return { from: shift(today, -29), to: today };
	if (key === 'month') return { from: `${today.slice(0, 7)}-01`, to: today };
	if (key === 'fy') {
		const y = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) < 4 ? 1 : 0); // Indian FY starts 1 April
		return { from: `${y}-04-01`, to: today };
	}
	return {};
}
export const PROJECT_STATUS = { active: 'Active', completed: 'Completed', on_hold: 'On Hold', archived: 'Archived' } as const;
export const PAYMENT_METHOD = { cash: 'Cash', bank_transfer: 'Bank Transfer', upi: 'UPI', cheque: 'Cheque', other: 'Other' } as const;
export const ACTIVITY: Record<string, string> = {
	project_created: 'Project created', project_updated: 'Project updated', user_assigned: 'User assigned', user_removed: 'User removed',
	material_added: 'Material added', material_updated: 'Material updated', material_reversed: 'Material reversed',
	payment_added: 'Customer payment added', payment_updated: 'Customer payment updated', payment_reversed: 'Customer payment reversed'
};
export const UNITS = ['pieces', 'kg', 'tonnes', 'meters', 'feet', 'sq ft', 'liters', 'boxes', 'bags', 'rolls', 'sets'];
