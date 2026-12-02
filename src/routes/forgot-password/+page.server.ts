import { hashToken, newToken } from '#lib/server/auth.ts';
import { anonymous } from '#lib/server/db.ts';
import { parseForm } from '#lib/server/http.ts';
import { appLink, sendLink } from '#lib/server/mail.ts';
import { emailSchema } from '#lib/validation.ts';

export const actions = {
	default: async ({ request }) => {
		const parsed = await parseForm(request, emailSchema);
		if (parsed.invalid) return parsed.invalid;
		const { email } = parsed.data!;
		const token = newToken();
		const [user] = await anonymous(async (sql) => {
			const [a] = await sql`select app.auth_attempt(${`reset:${email}`}, 3, 60) as ok`;
			return a.ok ? sql`select * from app.token_reset(${email}, ${hashToken(token)})` : [];
		});
		if (user) await sendLink(user.email, 'Reset your password', 'Choose a new password (valid 1 hour):', appLink(`/set-password/${token}`));
		// Same answer whether or not the account exists.
		return { ok: 'If an account exists for that email, a reset link has been sent.' };
	}
};
