import { defineEnvVars } from '@sveltejs/kit/env';

const required = (name: string) => (v: string | undefined) => {
	if (!v) throw new Error(`${name} is not set (see .env.example)`);
	return v;
};
const optional = (fallback: string) => (v: string | undefined) => v || fallback;

export const variables = defineEnvVars({
	DATABASE_URL: { schema: required('DATABASE_URL') },
	DATABASE_SSL: { schema: optional('require') },
	JWT_SECRET: {
		schema: (v) => {
			if (!v || v.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
			return v;
		}
	},
	APP_URL: { schema: optional('http://localhost:5173') },
	SMTP_URL: { schema: optional('') },
	MAIL_FROM: { schema: optional('Vendor Ledger <no-reply@example.com>') }
});
