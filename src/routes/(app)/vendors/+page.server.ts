import { redirect } from '@sveltejs/kit';
import { invite } from '#lib/server/actions.ts';
import { attempt, db, isUuid, parseForm, requireSuper } from '#lib/server/http.ts';
import { asUser } from '#lib/server/db.ts';
import { newVendorSchema } from '#lib/validation.ts';

export const load = async (event) => {
	requireSuper(event);
	const vendors = await db(event, async (sql) => (await sql`
		select id, business_name, contact_number, status, admin_name, admin_email, admin_pending, users::int, projects::int from app.vendor_overview()`).slice());
	return { vendors: vendors as unknown as { id: string; business_name: string; contact_number: string | null; status: string; admin_name: string; admin_email: string; admin_pending: boolean; users: number; projects: number }[] };
};

export const actions = {
	create: async (event) => {
		requireSuper(event);
		const parsed = await parseForm(event.request, newVendorSchema);
		if (parsed.invalid) return parsed.invalid;
		const v = parsed.data!;
		return attempt(async () => {
			const [row] = await db(event, (sql) => sql`select * from app.register_vendor(${v.business_name}, ${v.contact_number}, ${v.address}, ${v.admin_name}, ${v.admin_email})`);
			return invite(event, row.user_id);
		}, parsed.values);
	},
	open: async (event) => {
		const ctx = requireSuper(event);
		const id = String((await event.request.formData()).get('id'));
		if (!isUuid(id)) return;
		await asUser(ctx.user.id, null, (sql) => sql`select app.open_vendor(${id})`);
		event.cookies.set('scope', id, { path: '/', httpOnly: true, sameSite: 'lax', secure: event.url.protocol === 'https:', maxAge: 8 * 3600 });
		redirect(303, '/dashboard');
	},
	close: async (event) => {
		event.cookies.delete('scope', { path: '/' });
		redirect(303, '/vendors');
	}
};
