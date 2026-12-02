import type { RequestEvent } from '@sveltejs/kit';
import { invite } from './actions';
import { attempt, db, failed, isUuid, mustAffect } from './http';

const target = async (event: RequestEvent) => {
	const form = await event.request.formData();
	const id = String(form.get('id') ?? event.params.id);
	return { id, form, valid: isUuid(id) };
};

export const userActions = {
	invite: async (event: RequestEvent) => {
		const { id, valid } = await target(event);
		if (!valid) return failed(400, { error: 'Invalid request' });
		return attempt(() => invite(event, id));
	},
	toggle: async (event: RequestEvent) => {
		const { id, form, valid } = await target(event);
		if (!valid) return failed(400, { error: 'Invalid request' });
		const status = form.get('status') === 'active' ? 'active' : 'inactive';
		return attempt(async () => {
			await db(event, async (sql) => mustAffect(await sql`update app.users set account_status = ${status} where id = ${id}`));
			return { ok: status === 'active' ? 'User activated' : 'User deactivated and signed out' };
		});
	}
};
