import { redirect } from '@sveltejs/kit';
import { endSession } from '#lib/server/auth.ts';

export const load = () => redirect(303, '/dashboard');
export const actions = {
	default: async ({ cookies, locals }) => {
		await endSession(cookies, locals.sid);
		redirect(303, '/login');
	}
};
