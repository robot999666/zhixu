import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { z } from 'zod';

const derive = promisify(scrypt);
const decoySalt = randomBytes(16);
const decoyDigest = randomBytes(32);
const sessionDurationMs = 12 * 60 * 60 * 1000;

const accountsSchema = z.array(z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  username: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(40),
  salt: z.string().regex(/^[a-fA-F0-9]{32}$/),
  passwordHash: z.string().regex(/^[a-fA-F0-9]{64}$/),
}).strict()).min(5).max(20);

export type Account = z.infer<typeof accountsSchema>[number];
export type PlayerIdentity = Pick<Account, 'id' | 'name'>;

export function getAccounts(input: unknown): Account[] {
  const parsed = accountsSchema.safeParse(input);
  if (!parsed.success) throw new Error('ACCOUNTS_FILE must contain between five and twenty valid accounts');
  const users = parsed.data.map((account) => account.username.toLowerCase());
  const ids = parsed.data.map((account) => account.id);
  if (new Set(users).size !== parsed.data.length || new Set(ids).size !== parsed.data.length) {
    throw new Error('Account usernames and identifiers must be unique');
  }
  return parsed.data;
}

export function readAccounts(path: string): Account[] {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new Error('ACCOUNTS_FILE cannot be read or does not contain valid JSON');
  }
  return getAccounts(data);
}

export async function hashPassword(password: string) {
  if (password.length < 1 || password.length > 256) throw new Error('Password must have 1–256 characters');
  const salt = randomBytes(16);
  const digest = await derive(password, salt, 32) as Buffer;
  return { salt: salt.toString('hex'), passwordHash: digest.toString('hex') };
}

export async function checkPassword(account: Account | undefined, password: string): Promise<boolean> {
  const salt = account ? Buffer.from(account.salt, 'hex') : decoySalt;
  const expected = account ? Buffer.from(account.passwordHash, 'hex') : decoyDigest;
  const actual = await derive(password, salt, expected.length) as Buffer;
  return timingSafeEqual(actual, expected) && account !== undefined;
}

export function tokenDigest(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
  return createHash('sha256').update(value).digest('hex');
}

export function issueSession(now: number) {
  const token = randomBytes(32).toString('base64url');
  return { token, digest: createHash('sha256').update(token).digest('hex'), expiresAt: now + sessionDurationMs };
}
