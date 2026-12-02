import { hashToken } from '#lib/server/auth.ts';
import { anonymous } from '#lib/server/db.ts';
import { attempt } from '#lib/server/http.ts';

export const load = async ({ params }) => {
	const [info] = await anonymous((sql) => sql`select * from app.token_info(${hashToken(params.token)})`);
	return { newEmail: info?.purpose === 'email_change' ? (info.new_email as string) : null };
};
export const actions = {
	default: async ({ params }) => attempt(async () => {
		const [row] = await anonymous((sql) => sql`select app.confirm_email_change(${hashToken(params.token)}) as ok`);
		return row.ok ? { ok: 'Email updated. Use it the next time you sign in.' } : { error: 'This link has expired or was already used.' };
	})
};
