import { attempt, db, mustAffect, parseForm, requireVendor } from '#lib/server/http.ts';
import { vendorSchema } from '#lib/validation.ts';

export const load = async (event) => {
	requireVendor(event, 'vendor_profile.view');
	const [v] = await db(event, (sql) => sql`select business_name, contact_number, address from app.vendors where id = app.vendor_id()`);
	return { company: { ...v } as { business_name: string; contact_number: string | null; address: string | null } };
};
export const actions = {
	save: async (event) => {
		const parsed = await parseForm(event.request, vendorSchema);
		if (parsed.invalid) return parsed.invalid;
		const v = parsed.data!;
		return attempt(async () => {
			await db(event, async (sql) => mustAffect(await sql`update app.vendors set business_name = ${v.business_name},
				contact_number = ${v.contact_number || null}, address = ${v.address || null} where id = app.vendor_id()`));
			return { ok: 'Company profile saved' };
		}, parsed.values);
	}
};
