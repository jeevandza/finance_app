import { error } from '@sveltejs/kit';
import { attempt, db, isUuid, mustAffect, parseForm, requireSuper } from '#lib/server/http.ts';
import { userActions } from '#lib/server/users.ts';
import { vendorSchema } from '#lib/validation.ts';

export const load = async (event) => {
	requireSuper(event);
	if (!isUuid(event.params.id)) error(404);
	return db(event, async (sql) => {
		const [vendor] = await sql`select id, business_name, contact_number, address, status from app.vendors where id = ${event.params.id}`;
		if (!vendor) error(404, 'Vendor not found');
		const users = await sql`select u.id, u.full_name, u.email, u.account_status, u.is_vendor_admin, u.email_verified_at is null as pending, r.role_name
			from app.users u join app.roles r on r.id = u.role_id where u.vendor_id = ${event.params.id} and u.removed_at is null order by u.is_vendor_admin desc, u.full_name`;
		return {
			vendor: { ...vendor } as { id: string; business_name: string; contact_number: string | null; address: string | null; status: string },
			users: users.slice() as unknown as { id: string; full_name: string; email: string; account_status: string; is_vendor_admin: boolean; pending: boolean; role_name: string }[]
		};
	});
};

export const actions = {
	save: async (event) => {
		requireSuper(event);
		const parsed = await parseForm(event.request, vendorSchema);
		if (parsed.invalid) return parsed.invalid;
		const v = parsed.data!;
		return attempt(async () => {
			await db(event, async (sql) => mustAffect(await sql`update app.vendors set business_name = ${v.business_name},
				contact_number = ${v.contact_number || null}, address = ${v.address || null} where id = ${event.params.id}`));
		}, parsed.values);
	},
	status: async (event) => {
		requireSuper(event);
		const status = (await event.request.formData()).get('status') === 'active' ? 'active' : 'inactive';
		return attempt(async () => {
			await db(event, async (sql) => mustAffect(await sql`update app.vendors set status = ${status} where id = ${event.params.id}`));
			return { ok: status === 'active' ? 'Vendor activated' : 'Vendor deactivated. Its users can no longer use the app.' };
		});
	},
	invite: userActions.invite,
	toggle: userActions.toggle
};
