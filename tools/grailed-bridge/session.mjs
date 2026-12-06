import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const aad = Buffer.from('japansterdam-grailed-session-v1');
const key = token => {
 if (!/^[a-f0-9]{64}$/i.test(token || '')) throw new Error('Invalid private worker token.');
 return createHash('sha256').update(token).update(aad).digest();
};

export function grailedState(state) {
 if (!state || !Array.isArray(state.cookies) || !state.cookies.length ||
  state.cookies.some(c => !/^\.?([\w-]+\.)*grailed\.com$/i.test(c.domain || '')) ||
  (state.origins || []).some(o => o.origin !== 'https://www.grailed.com')) {
  throw new Error('Only a Grailed browser session is allowed.');
 }
 return { cookies: state.cookies, origins: state.origins || [] };
}

export function sealSession(state, token) {
 const iv = randomBytes(12);
 const cipher = createCipheriv('aes-256-gcm', key(token), iv);
 cipher.setAAD(aad);
 const data = Buffer.concat([cipher.update(JSON.stringify(grailedState(state)), 'utf8'), cipher.final()]);
 return { version: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
}

export function openSession(record, token) {
 try {
  if (record?.version !== 1) throw new Error();
  const cipher = createDecipheriv('aes-256-gcm', key(token), Buffer.from(record.iv, 'base64'));
  cipher.setAAD(aad);
  cipher.setAuthTag(Buffer.from(record.tag, 'base64'));
  return grailedState(JSON.parse(Buffer.concat([cipher.update(Buffer.from(record.data, 'base64')), cipher.final()]).toString('utf8')));
 } catch {
  throw new Error('Saved Grailed session cannot be opened. Authenticate again.');
 }
}

function requireGrailed(page) {
 if (new URL(page.url()).origin !== 'https://www.grailed.com') throw new Error('Unexpected login destination.');
}

// One deliberate login attempt, only in authentication mode. No automatic retries.
export async function loginWithEmail(page, email, password, progress=()=>{}) {
 progress('login_credentials');
 if (!email || !password) throw new Error('Enter Grailed email and password in the encrypted Apify input fields.');
 progress('login_navigation');
 await page.goto('https://www.grailed.com', { waitUntil: 'domcontentloaded', timeout: 45000 });
 progress('login_open_form');
 const login = page.getByRole('button', { name: /^log in$/i }).or(page.getByRole('link', { name: /^log in$/i }));
 await login.click();
 const emailChoice = page.getByRole('button', { name: /^log in with email$/i });
 if (await emailChoice.isVisible()) await emailChoice.click();
 progress('login_email_field');
 const emailField = page.locator('input[type="email"]');
 await emailField.waitFor();
 requireGrailed(page);
 await emailField.fill(email.trim());
 const passwordField = page.locator('input[type="password"]');
 if (!await passwordField.isVisible()) {
  await page.getByRole('button', { name: /^(continue|next|log in with email)$/i }).click();
 }
 await passwordField.waitFor();
 requireGrailed(page);
 progress('login_password_field');
 await passwordField.fill(password);
 requireGrailed(page);
 progress('login_submit');
 await page.getByRole('button', { name: /^(log in|sign in)$/i }).click();
 // Credentials must be accepted before navigation to seller pages is attempted.
 progress('login_result');
 await passwordField.waitFor({ state: 'hidden', timeout: 30000 });
}
