import { randomBytes, scryptSync } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const output = resolve(process.argv[2] ?? 'data/dev-accounts.json');
const accounts = Array.from({ length: 5 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0');
  const salt = randomBytes(16);
  return {
    id: `player${number}`,
    username: `player${number}`,
    name: `测试玩家 ${index + 1}`,
    salt: salt.toString('hex'),
    passwordHash: scryptSync(`ArchiveDev-${number}`, salt, 32).toString('hex'),
  };
});

mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify(accounts, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
console.log(`已写入局域网测试账号配置：${output}`);
