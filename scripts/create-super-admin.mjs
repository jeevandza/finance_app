// Creates the platform Super Admin. Reads SUPER_ADMIN_NAME / EMAIL / PASSWORD or prompts.
import { createInterface } from 'node:readline/promises';
import bcrypt from 'bcryptjs';
import { admin } from './lib.mjs';

const sql = admin();
let rl;
const ask = async (key, label) => process.env[key] ?? (rl ??= createInterface({ input: process.stdin, output: process.stdout })).question(`${label}: `);
try {
	const name = (await ask('SUPER_ADMIN_NAME', 'Full name')).trim();
	const email = (await ask('SUPER_ADMIN_EMAIL', 'Email')).trim().toLowerCase();
	const password = await ask('SUPER_ADMIN_PASSWORD', 'Password (12+ characters, visible while typing)');
	if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a name and a valid email.');
	if (password.length < 12 || Buffer.byteLength(password) > 72) throw new Error('Password must be 12 to 72 characters.');
	const hash = await bcrypt.hash(password, 12);
	await sql.begin(async (tx) => {
		const [u] = await tx`
			insert into app.users (full_name, email, password_hash, is_super_admin, email_verified_at)
			values (${name}, ${email}, ${hash}, true, now()) returning id`;
		await tx`insert into app.audit_logs (user_id, action, module, record_id) values (${u.id}, 'create_super_admin', 'users', ${u.id})`;
	});
	console.log('Super Admin created:', email);
} catch (e) {
	console.error(e.code === '23505' ? 'A user with this email already exists.' : e.message);
	process.exitCode = 1;
} finally {
	rl?.close();
	await sql.end();
}
