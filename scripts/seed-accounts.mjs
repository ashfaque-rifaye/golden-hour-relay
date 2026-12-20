// Prints the demo responder numbers from data/demo-accounts.json. Sign-in is mobile + OTP; there are no passwords to seed.
// Usage: node scripts/seed-accounts.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { accounts } = JSON.parse(readFileSync(path.join(ROOT, 'data', 'demo-accounts.json'), 'utf8'));
for (const a of accounts) console.log(`${a.phone}  ${a.username.padEnd(15)} ${a.roles.join(', ')}`);
