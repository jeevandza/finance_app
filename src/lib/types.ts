export type ProjectStatus = 'active' | 'completed' | 'on_hold' | 'archived';
export type PaymentMethod = 'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'other';
export type Kind = 'material' | 'payment';

export interface Context {
	user: { id: string; fullName: string; email: string; isSuper: boolean; isVendorAdmin: boolean; roleName: string | null };
	/** The user's company, or the vendor a Super Admin has opened. */
	vendor: { id: string; name: string } | null;
	perms: string[];
	restrictions: string[];
}
export interface Project {
	id: string; name: string; description: string | null; customer_name: string; customer_contact: string | null;
	location: string | null; start_date: string; expected_completion_date: string | null; status: ProjectStatus;
	created_at: Date; created_by_name: string | null;
}
/** Money is a decimal string. null = hidden from this user. */
export interface Txn {
	id: string; kind: Kind; project_id: string; project_name: string; title: string; detail: string | null;
	amount: string | null; selling_amount: string | null; txn_date: string; status: 'posted' | 'reversed';
	created_at: Date; recorded_by: string | null;
	// material
	quantity?: string; unit?: string; purchase_price?: string | null; selling_price?: string | null; profit?: string | null;
	material_name?: string; supplier_name?: string | null;
	// payment
	method?: PaymentMethod; reference_number?: string | null;
	description: string | null; notes: string | null; reversal_reason: string | null;
}
export interface Totals {
	received: string | null; cost: string | null; selling: string | null; profit: string | null; cash: string | null;
	material_count: number | null; payment_count: number | null;
}
export interface ProjectTotals extends Totals { project_id: string; project_name: string; status: ProjectStatus }
export interface Trend { month: string; received: string | null; cost: string | null; selling: string | null }
export interface Activity {
	id: string; project_id: string; project_name: string; activity_type: string; description: string;
	user_name: string | null; created_at: Date;
}
export interface Option { id: string; name: string }
