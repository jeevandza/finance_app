import postgres from 'postgres';

try { process.loadEnvFile('.env'); } catch { /* variables may come from the shell */ }

export function admin() {
	const url = process.env.DATABASE_ADMIN_URL;
	if (!url) {
		console.error('Set DATABASE_ADMIN_URL (see .env.example).');
		process.exit(1);
	}
	return postgres(url, { ssl: process.env.DATABASE_SSL === 'disable' ? false : 'require', max: 1, prepare: false, onnotice: () => {} });
}
