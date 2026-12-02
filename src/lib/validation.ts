import { z } from 'zod';
import { compareDecimal } from './utils/money';

const text = (max: number) => z.string().trim().max(max, `At most ${max} characters`).default('');
const required = (label: string, max = 150) => z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `At most ${max} characters`);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date');
const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email').max(254));
/** Decimal kept as a string, limited to what the NUMERIC column stores (no silent rounding). */
function decimal(label: string, scale: number, digits: number, positive: boolean) {
	return z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`)
		.regex(new RegExp(`^\\d{1,${digits}}(\\.\\d{1,${scale}})?$`), `Enter a number with up to ${scale} decimals`)
		.refine((v) => !positive || /[1-9]/.test(v), `${label} must be greater than zero`);
}
/** bcrypt only reads the first 72 bytes. */
const password = z.string().min(8, 'At least 8 characters')
	.refine((v) => new TextEncoder().encode(v).length <= 72, 'Password is too long');

export const materialSchema = z.object({
	project_id: z.uuid('Choose a project'),
	material_name: required('Material name'), description: text(500),
	quantity: decimal('Quantity', 3, 11, true), unit: required('Unit', 30),
	purchase_price: decimal('Purchase price', 2, 12, false), selling_price: decimal('Selling price', 2, 12, false),
	transaction_date: isoDate, supplier_name: text(150), notes: text(1000)
}).superRefine((v, ctx) => {
	const ok = /^\d+(\.\d+)?$/;
	if (ok.test(v.purchase_price) && ok.test(v.selling_price) && compareDecimal(v.selling_price, v.purchase_price) < 0)
		ctx.addIssue({ code: 'custom', path: ['selling_price'], message: 'Must be equal to or above the purchase price' });
});
export const paymentSchema = z.object({
	project_id: z.uuid('Choose a project'), amount: decimal('Amount', 2, 12, true), payment_date: isoDate,
	method: z.enum(['cash', 'bank_transfer', 'upi', 'cheque', 'other']),
	reference_number: text(100), description: text(500), notes: text(1000)
});
export const projectSchema = z.object({
	name: required('Project name'), description: text(1000), customer_name: required('Customer name'),
	customer_contact: text(100), location: text(200), start_date: isoDate,
	expected_completion_date: z.union([z.literal(''), isoDate]).default(''),
	status: z.enum(['active', 'completed', 'on_hold', 'archived']).default('active')
}).refine((v) => !v.expected_completion_date || v.expected_completion_date >= v.start_date, {
	path: ['expected_completion_date'], message: 'Cannot be before the start date'
});
export const vendorSchema = z.object({ business_name: required('Company name'), contact_number: text(30), address: text(300) });
export const newVendorSchema = vendorSchema.extend({ admin_name: required('Administrator name', 120), admin_email: email });
export const userSchema = z.object({ full_name: required('Name', 120), email, role_id: z.uuid('Choose a role') });
export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password').max(200) });
export const emailSchema = z.object({ email });
export const passwordSchema = z.object({ password, confirm: z.string() })
	.refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
export const roleSchema = z.object({ role_name: required('Role name', 60), description: text(300) });
