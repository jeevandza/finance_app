import { redirect } from '@sveltejs/kit';
import { startSession, verifyPassword } from '#lib/server/auth.ts';
import { anonymous } from '#lib/server/db.ts';
import { failed, parseForm } from '#lib/server/http.ts';
import { loginSchema } from '#lib/validation.ts';

export const load = ({ locals }) => {
	if (locals.ctx) redirect(303, '/dashboard');
};

export const actions = {
	default: async (event) => {
		const parsed = await parseForm(event.request, loginSchema);
		if (parsed.invalid) return parsed.invalid;
		const { email, password } = parsed.data!;
		let ip = 'unknown';
		try { ip = event.getClientAddress(); } catch { /* no address header */ }
		const keys = [`login:${email}:${ip}`, `login-ip:${ip}`];
		const allowed = await anonymous(async (sql) => {
			const [a] = await sql`select app.auth_attempt(${keys[0]}, 8, 15) as ok`;
			const [b] = await sql`select app.auth_attempt(${keys[1]}, 50, 15) as ok`;
			return a.ok && b.ok;
		});
		if (!allowed) return failed(429, { error: 'Too many attempts. Wait 15 minutes and try again.', values: { email } });

		const [user] = await anonymous((sql) => sql`select * from app.auth_login_lookup(${email})`);
		const valid = await verifyPassword(password, user?.password_hash);
		if (!valid) return failed(400, { error: 'Email or password is incorrect.', values: { email } });
		// Said only after the password is proven.
		if (!user.allowed) return failed(403, { error: 'This account or company is inactive. Contact your administrator.', values: { email } });

		await anonymous((sql) => sql`select app.auth_clear_attempts(${keys[0]})`);
		event.cookies.delete('scope', { path: '/' });
		await startSession(event.cookies, user.id, event.url.protocol === 'https:');
		redirect(303, '/dashboard');
	}
};
