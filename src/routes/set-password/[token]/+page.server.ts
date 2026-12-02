import { redirect } from '@sveltejs/kit';
import { clearSession, hashPassword, hashToken, startSession } from '#lib/server/auth.ts';
import { anonymous } from '#lib/server/db.ts';
import { failed, parseForm } from '#lib/server/http.ts';
import { passwordSchema } from '#lib/validation.ts';

// Opening the link changes nothing (mail scanners open links); only submitting the form uses it.
export const load = async ({ params }) => {
	const [info] = await anonymous((sql) => sql`select * from app.token_info(${hashToken(params.token)})`);
	const valid = !!info && info.purpose !== 'email_change';
	return { valid, invite: info?.purpose === 'invite', email: valid ? (info.email as string) : '' };
};

export const actions = {
	default: async (event) => {
		const parsed = await parseForm(event.request, passwordSchema);
		if (parsed.invalid) return parsed.invalid;
		const hash = await hashPassword(parsed.data!.password);
		const [row] = await anonymous((sql) => sql`select app.token_set_password(${hashToken(event.params.token)}, ${hash}) as id`);
		if (!row.id) return failed(400, { error: 'This link has expired or was already used.' });
		clearSession(event.cookies);
		await startSession(event.cookies, row.id, event.url.protocol === 'https:');
		redirect(303, '/dashboard');
	}
};
