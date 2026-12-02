import { describe, expect, it } from 'vitest';
import { formatMoney, previewTotals, sumMoney } from '../src/lib/utils/money';
import { csvCell } from '../src/lib/utils/csv';
import { materialSchema, paymentSchema } from '../src/lib/validation';

const material = {
	project_id: '123e4567-e89b-42d3-a456-426614174000', material_name: 'Cement', quantity: '2', unit: 'bags',
	purchase_price: '100', selling_price: '100', transaction_date: '2026-11-27'
};

describe('money', () => {
	it('uses Indian grouping without float loss', () => {
		expect(formatMoney('12345678901.05')).toBe('₹12,34,56,78,901.05');
		expect(formatMoney('-30000')).toBe('-₹30,000.00');
		expect(formatMoney(null)).toBe('—');
	});
	it('rounds half up like Postgres NUMERIC', () => {
		expect(previewTotals('0.5', '0.01', '0.03')).toEqual({ cost: '0.01', selling: '0.02', profit: '0.01' });
	});
	it('adds decimals exactly and keeps hidden values hidden', () => {
		expect(sumMoney(['0.10', '0.20'])).toBe('0.30');
		expect(sumMoney(['1', null])).toBeNull();
	});
});

describe('csv', () => {
	it('neutralises formulas but keeps negative numbers', () => {
		expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
		expect(csvCell('-30.50')).toBe('-30.50');
		expect(csvCell('a,"b"')).toBe('"a,""b"""');
	});
});

describe('validation', () => {
	it('accepts selling equal to purchase and rejects below', () => {
		expect(materialSchema.safeParse(material).success).toBe(true);
		expect(materialSchema.safeParse({ ...material, selling_price: '99.99' }).success).toBe(false);
	});
	it('rejects zero quantity, extra decimals and zero payment', () => {
		expect(materialSchema.safeParse({ ...material, quantity: '0' }).success).toBe(false);
		expect(materialSchema.safeParse({ ...material, purchase_price: '1.005' }).success).toBe(false);
		expect(paymentSchema.safeParse({ project_id: material.project_id, amount: '0.00', payment_date: '2026-11-27', method: 'upi' }).success).toBe(false);
	});
});
