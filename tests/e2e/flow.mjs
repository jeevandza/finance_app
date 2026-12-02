// End-to-end walkthrough at phone width against a running server with a fresh database.
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const SHOTS = process.env.SHOTS ?? '/tmp/shots';
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch();
const problems = [];
let passed = 0;
const ok = (cond, name) => { if (cond) passed++; else problems.push('FAIL ' + name); console.log(cond ? 'ok  ' : 'FAIL', name); };

async function session() {
	const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 1 });
	const page = await context.newPage();
	page.setDefaultTimeout(8000);
	page.on('pageerror', (e) => problems.push(`pageerror ${page.url()} ${e.message}`));
	page.on('console', (m) => { if (m.type() === 'error' && !/status of (400|403|404)/.test(m.text())) problems.push(`console ${page.url()} ${m.text()}`); });
	return page;
}
const go = async (p, path) => { const r = await p.goto(BASE + path, { waitUntil: 'networkidle' }); await fits(p, path); return r; };
async function fits(p, label) {
	const extra = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	if (extra > 1) problems.push(`overflow ${label} ${extra}px`);
}
const seen = (locator) => locator.first().waitFor().then(() => true, () => false);
const shot = (p, name) => p.screenshot({ path: `${SHOTS}/${name}.png` });
const dialog = (p) => p.locator('dialog[open]');
async function submit(p, button, scope = dialog(p)) {
	await scope.getByRole('button', { name: button, exact: true }).click();
	await p.waitForLoadState('networkidle');
}
async function login(p, email, password) {
	await go(p, '/login');
	await p.getByLabel('Email').fill(email);
	await p.getByLabel('Password').fill(password);
	await p.getByRole('button', { name: 'Sign in' }).click();
	await p.waitForURL((u) => !u.pathname.startsWith('/login'));
	await p.waitForLoadState('networkidle');
}
async function accept(link, password) {
	const p = await session();
	await p.goto(link, { waitUntil: 'networkidle' });
	const boxes = p.locator('input[type=password]');
	await boxes.nth(0).fill(password);
	await boxes.nth(1).fill(password);
	await p.locator('main button, form button').last().click();
	await p.waitForLoadState('networkidle');
	await p.context().close();
}
const field = (p, name) => dialog(p).locator(`[name="${name}"]`);

// ---------- Super Admin ----------
const sa = await session();
await go(sa, '/login'); await shot(sa, '01-login');
await sa.getByLabel('Email').fill('super@example.test'); await sa.getByLabel('Password').fill('wrong-password');
await sa.getByRole('button', { name: 'Sign in' }).click();
ok(await sa.getByRole('alert').filter({ hasText: 'incorrect' }).isVisible().catch(() => false) || await sa.getByRole('alert').first().waitFor().then(() => true), 'wrong password rejected');
await login(sa, 'super@example.test', 'SuperPass-local-1');
ok(sa.url().endsWith('/dashboard'), 'super admin signs in');
async function addVendor(business, name, email) {
	await go(sa, '/vendors');
	await sa.getByRole('button', { name: 'Add vendor' }).click();
	await field(sa, 'business_name').fill(business);
	await field(sa, 'admin_name').fill(name);
	await field(sa, 'admin_email').fill(email);
	await submit(sa, 'Create vendor');
	return sa.getByLabel('Invitation link').inputValue();
}
const link1 = await addVendor('Coastal Interiors', 'Asha Rao', 'asha@example.test');
ok(link1.includes('/set-password/'), 'vendor added with invite link');
const link2 = await addVendor('Hill Builders', 'Vikram Shet', 'vikram@example.test');
await go(sa, '/vendors'); await shot(sa, '02-vendors');

// ---------- Vendor Admin ----------
await accept(link1, 'AshaPass-123'); await accept(link2, 'VikramPass-123');
const admin = await session();
await login(admin, 'asha@example.test', 'AshaPass-123');
ok(admin.url().endsWith('/dashboard'), 'vendor admin signs in');
await go(admin, '/projects');
await admin.getByRole('button', { name: 'New project' }).click();
await field(admin, 'name').fill('Sea View Villa Interiors');
await field(admin, 'customer_name').fill('Mr. D’Souza');
await field(admin, 'location').fill('Mangalore');
await submit(admin, 'Create project');
await admin.getByRole('link', { name: /Sea View Villa/ }).click();
await admin.waitForURL(/projects\/[0-9a-f-]{36}/); await admin.waitForLoadState('networkidle');
const projectPath = new URL(admin.url()).pathname;
await go(admin, `${projectPath}/materials`);
await admin.getByRole('button', { name: 'Add transaction' }).click();
if (await dialog(admin).getByRole('button', { name: 'Material purchase' }).isVisible()) await dialog(admin).getByRole('button', { name: 'Material purchase' }).click();
await field(admin, 'material_name').fill('Marine plywood 19mm');
await field(admin, 'quantity').fill('12.5');
await field(admin, 'purchase_price').fill('2400');
await field(admin, 'selling_price').fill('2000');
await submit(admin, 'Add material');
ok(await seen(dialog(admin).getByText('Must be equal to or above the purchase price')), 'selling below purchase is rejected');
await field(admin, 'selling_price').fill('2950.50');
await shot(admin, '03-add-material');
await submit(admin, 'Add material');
ok(await admin.getByText('₹30,000.00').first().isVisible(), 'material cost 12.5 x 2400');
await go(admin, `${projectPath}/payments`);
await admin.getByRole('button', { name: 'Add transaction' }).click();
if (await dialog(admin).getByRole('button', { name: 'Customer payment' }).isVisible()) await dialog(admin).getByRole('button', { name: 'Customer payment' }).click();
await field(admin, 'amount').fill('50000');
await submit(admin, 'Record payment');
ok(await seen(admin.getByText('+₹50,000.00').filter({ visible: true })), 'payment recorded');
await go(admin, projectPath);
ok(await admin.getByText('₹20,000.00').first().isVisible(), 'cash position 50000 - 30000');
ok(await admin.getByText('₹6,881.25').first().isVisible(), 'expected profit');
await shot(admin, '04-project');
await go(admin, '/dashboard'); await shot(admin, '05-dashboard');
await admin.screenshot({ path: `${SHOTS}/05b-dashboard-full.png`, fullPage: true });
for (const path of ['/transactions', '/activities', '/reports', '/users', '/roles', '/company', '/settings', `${projectPath}/activities`, `${projectPath}/reports`, `${projectPath}/members`]) {
	const r = await go(admin, path); ok(r.status() === 200, 'admin opens ' + path.replace(projectPath, '/projects/:id'));
}
for (const format of ['csv', 'pdf']) {
	const r = await admin.context().request.get(`${BASE}/export?format=${format}`);
	const body = await r.body();
	ok(r.status() === 200 && (format === 'pdf' ? body.subarray(0, 4).toString() === '%PDF' : body.toString().includes('Marine plywood')), `${format} export`);
}
await go(admin, '/transactions'); await shot(admin, '06-transactions');

// ---------- Role with hidden cost price ----------
await go(admin, '/roles');
await admin.getByRole('button', { name: 'New role' }).click();
await field(admin, 'role_name').fill('Site Supervisor');
await submit(admin, 'Create and set permissions');
await admin.waitForURL(/roles\/[0-9a-f-]{36}/);
for (const [module, action] of [['Projects', 'view'], ['Materials', 'view'], ['Materials', 'create'], ['Transactions', 'view']])
	await admin.locator('fieldset').filter({ has: admin.locator('legend', { hasText: new RegExp(`^${module}$`) }) }).getByLabel(action, { exact: true }).check();
await shot(admin, '07-permissions');
await admin.getByRole('button', { name: 'Save permissions' }).click(); await admin.waitForLoadState('networkidle');
await go(admin, '/users');
await admin.getByRole('button', { name: 'Invite user' }).click();
await field(admin, 'full_name').fill('Ravi Kumar'); await field(admin, 'email').fill('ravi@example.test');
await field(admin, 'role_id').selectOption({ label: 'Site Supervisor' });
await submit(admin, 'Send invitation');
const link3 = await admin.getByLabel('Invitation link').inputValue();
await accept(link3, 'RaviPass-1234');
const ravi = await session();
await login(ravi, 'ravi@example.test', 'RaviPass-1234');
ok(ravi.url().endsWith('/projects'), 'user without dashboard lands on projects');
ok(!(await ravi.getByText('Sea View Villa').isVisible()), 'unassigned project is hidden');
ok((await ravi.goto(BASE + projectPath)).status() === 404, 'unassigned project URL is 404');
await go(admin, `${projectPath}/members`);
await admin.getByLabel('Person to add').selectOption({ label: 'Ravi Kumar' });
await admin.getByRole('button', { name: 'Assign to project' }).click(); await admin.waitForLoadState('networkidle');
const r = await go(ravi, `${projectPath}/materials`);
ok(r.status() === 200, 'assigned user opens project');
const html = await ravi.content();
ok(!html.includes('30,000') && !html.includes('30000') && !html.includes('2400'), 'cost price never reaches restricted user');
await shot(ravi, '08-restricted');
ok((await ravi.goto(BASE + '/users')).status() === 403, 'users page forbidden');
ok((await ravi.context().request.get(`${BASE}/export?format=csv`)).status() === 403, 'export forbidden');

// ---------- Isolation ----------
const other = await session();
await login(other, 'vikram@example.test', 'VikramPass-123');
ok((await other.goto(BASE + projectPath)).status() === 404, 'other vendor cannot open project');
ok(!(await (await other.context().request.get(`${BASE}/export?format=csv`)).text()).includes('Marine'), 'other vendor export is empty of our data');

// ---------- Reversal ----------
await go(admin, `${projectPath}/payments`);
await admin.getByRole('button', { name: /Payment|UPI|50,000/ }).filter({ hasText: '50,000' }).first().click();
await dialog(admin).getByRole('button', { name: 'Reverse', exact: true }).click();
await field(admin, 'reason').fill('Cheque bounced');
await submit(admin, 'Confirm reversal');
await go(admin, projectPath);
ok(await admin.getByText('-₹30,000.00').or(admin.getByText('−₹30,000.00')).first().isVisible(), 'reversal removes payment from totals');

// ---------- Super Admin scope, deactivation, theme, desktop ----------
await go(sa, '/dashboard'); await shot(sa, '09-platform');
await go(sa, '/vendors');
await sa.locator('li').filter({ hasText: 'Coastal Interiors' }).getByRole('button', { name: 'View data' }).click(); await sa.waitForLoadState('networkidle');
ok(await sa.getByText('Viewing Coastal Interiors').isVisible(), 'super admin opens vendor data');
await go(sa, projectPath); ok(!(await sa.getByRole('button', { name: 'Add transaction' }).isVisible()), 'super admin is read-only');
await go(admin, '/users');
await admin.getByRole('link', { name: /Ravi Kumar/ }).click(); await admin.waitForLoadState('networkidle');
await admin.getByRole('button', { name: 'Deactivate' }).click(); await admin.getByRole('button', { name: 'Activate', exact: true }).waitFor();
await ravi.goto(BASE + '/projects'); ok(ravi.url().includes('/login'), 'deactivated user is signed out');
await go(admin, '/dashboard');
await admin.getByRole('button', { name: 'More' }).click(); await shot(admin, '10-more');
await admin.keyboard.press('Escape');
await admin.getByRole('button', { name: 'Switch theme' }).click(); await shot(admin, '11-dark');
await admin.context().clearCookies({ name: 'at' });
ok((await go(admin, '/projects')).status() === 200 && admin.url().endsWith('/projects'), 'refresh token renews session');
await admin.setViewportSize({ width: 1440, height: 900 });
await go(admin, '/dashboard'); await shot(admin, '12-desktop-dark');
await admin.getByRole('button', { name: 'Switch theme' }).click(); await shot(admin, '13-desktop');
await go(admin, projectPath + '/materials'); await shot(admin, '14-desktop-materials');
await admin.setViewportSize({ width: 320, height: 640 });
for (const path of ['/dashboard', '/projects', projectPath, '/transactions', '/reports', '/users', '/roles']) await go(admin, path);
await admin.getByRole('button', { name: 'More' }).click(); await dialog(admin).getByRole('button', { name: 'Sign out' }).click(); await admin.waitForURL(/login/);
await go(admin, '/dashboard'); ok(admin.url().includes('/login'), 'signed out');

await browser.close();
console.log(`\n${passed} passed, ${problems.length} problems`);
for (const x of [...new Set(problems)]) console.log(x);
process.exit(problems.length ? 1 : 0);
