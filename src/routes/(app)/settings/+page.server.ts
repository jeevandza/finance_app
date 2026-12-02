import { hashPassword, hashToken, newToken, verifyPassword } from '#lib/server/auth.ts';
import { attempt, db, failed, parseForm } from '#lib/server/http.ts';
import { appLink, sendLink } from '#lib/server/mail.ts';
import { emailSchema, passwordSchema } from '#lib/validation.ts';

/** Sensitive changes need the current password, with a rate limit. */
async function confirmPassword(event: import('@sveltejs/kit').RequestEvent, current: string) {
	return db(event, async (sql) => {
		const [a] = await sql`select app.auth_attempt(${`confirm:${event.locals.ctx!.user.id}`}, 8, 15) as ok`;
		if (!a.ok) return false;
		const [r] = await sql`select app.my_password_hash() as hash`;
		return verifyPassword(current.slice(0, 200), r.hash);
	});
}
export const actions = {
	profile: async (event) => {
		const name = String((await event.request.formData()).get('full_name') ?? '').trim().slice(0, 120);
		if (!name) return failed(400, { error: 'Name is required' });
		return attempt(async () => {
			await db(event, (sql) => sql`update app.users set full_name = ${name} where id = app.uid()`);
			return { ok: 'Profile saved' };
		});
	},
	password: async (event) => {
		const parsed = await parseForm(event.request, passwordSchema);
		if (parsed.invalid) return parsed.invalid;
		if (!(await confirmPassword(event, parsed.raw.current ?? ''))) return failed(400, { error: 'Current password is incorrect.' });
		const hash = await hashPassword(parsed.data!.password);
		return attempt(async () => {
			await db(event, (sql) => sql`select app.change_password(${hash}, ${event.locals.sid})`);
			return { ok: 'Password changed. Other devices were signed out.' };
		});
	},
	email: async (event) => {
		const parsed = await parseForm(event.request, emailSchema);
		if (parsed.invalid) return parsed.invalid;
		if (!(await confirmPassword(event, parsed.raw.current ?? ''))) return failed(400, { error: 'Current password is incorrect.' });
		const token = newToken();
		const { email } = parsed.data!;
		return attempt(async () => {
			await db(event, (sql) => sql`select app.request_email_change(${email}, ${hashToken(token)})`);
			const sent = await sendLink(email, 'Confirm your new email', 'Confirm this address for your account (valid 1 hour):', appLink(`/verify-email/${token}`));
			return sent ? { ok: `Check ${email} for a confirmation link.` } : failed(503, { error: 'Email delivery is not configured, so the new address cannot be verified.' }) as never;
		}, parsed.values);
	}
};
