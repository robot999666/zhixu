import { randomBytes, scryptSync } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

const output = resolve(process.argv[2] ?? 'data/dev-accounts.json');
const password = process.env.ZHIXU_TEST_PASSWORD;
if (!password) throw Error('Set ZHIXU_TEST_PASSWORD to generate test accounts.');
const accounts = Array.from({ length: 20 }, (_, index) => {
  const id = 'test' + String(index + 1).padStart(2, '0');
  const salt = randomBytes(16);
  return {
    id,
    username: id,
    name: id,
    salt: salt.toString('hex'),
    passwordHash: scryptSync(password, salt, 32).toString('hex'),
  };
});
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(accounts, null, 2), { flag: 'wx', mode: 0o600 });
console.log('20 test accounts generated');
