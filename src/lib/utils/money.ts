import Decimal from 'decimal.js';

// Postgres NUMERIC rounds halves away from zero; match it exactly.
const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
const DECIMAL = /^-?\d+(\.\d+)?$/;

/** Indian digit grouping on the string itself: no floating point. */
export function formatMoney(value: string | null | undefined): string {
	if (value == null || !DECIMAL.test(value)) return '—';
	const fixed = new D(value).toFixed(2);
	const negative = fixed.startsWith('-') && /[1-9]/.test(fixed);
	const [int, frac] = fixed.replace('-', '').split('.');
	const head = int.slice(0, -3);
	const grouped = head ? `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${int.slice(-3)}` : int;
	return `${negative ? '-' : ''}₹${grouped}.${frac}`;
}
export const isNegative = (v: string | null) => !!v && v.startsWith('-') && /[1-9]/.test(v);
export const formatQty = (v: string) => (v.includes('.') ? v.replace(/\.?0+$/, '') : v);

/** Form preview only; the database computes stored values. */
export function previewTotals(quantity: string, purchase: string, selling: string) {
	if (![quantity, purchase, selling].every((v) => DECIMAL.test(v))) return null;
	const q = new D(quantity);
	const cost = q.times(purchase).toDecimalPlaces(2);
	const sell = q.times(selling).toDecimalPlaces(2);
	return { cost: cost.toFixed(2), selling: sell.toFixed(2), profit: sell.minus(cost).toFixed(2) };
}
export const compareDecimal = (a: string, b: string) => new D(a).comparedTo(new D(b));
export function sumMoney(values: (string | null)[]): string | null {
	if (values.some((v) => v === null)) return null;
	return values.reduce((t, v) => t.plus(v!), new D(0)).toFixed(2);
}
/** Chart geometry only. */
export const chartNumber = (v: string | null) => (v ? Number(v) : 0);
export function shortMoney(n: number): string {
	const a = Math.abs(n);
	const f = (v: number, s: string) => `₹${Number(v.toFixed(1))}${s}`;
	if (a >= 1e7) return f(n / 1e7, 'Cr');
	if (a >= 1e5) return f(n / 1e5, 'L');
	if (a >= 1e3) return f(n / 1e3, 'k');
	return f(n, '');
}
