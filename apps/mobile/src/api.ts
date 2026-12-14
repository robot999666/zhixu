import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { errorSchema, loginResponseSchema } from '@night/shared';
import type { z } from 'zod';
import { Platform } from 'react-native';

export type Session = z.infer<typeof loginResponseSchema>;
export const origin: string = Constants.expoConfig?.extra?.apiBaseUrl ?? '';
const sessionKey = 'night.session';

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export type ApiMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';
// Wire protocol is pinned independently of Android patch releases.
export const clientVersion = '1.2.0';

export async function api<T>(
  path: string, schema: z.ZodType<T>, token?: string, body?: object, signal?: AbortSignal, method?: ApiMethod,
): Promise<T> {
  if (!origin) throw new Error('应用尚未配置服务器地址。');
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(`${origin}/api/v1${path}`, {
      method: method ?? (body === undefined ? 'GET' : 'POST'),
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'X-Zhixu-Client-Version': clientVersion,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error',
      signal: controller.signal,
    });
    const data: unknown = response.status === 204 ? undefined : await response.json().catch(() => undefined);
    if (!response.ok) {
      const error = errorSchema.safeParse(data);
      throw new ApiError(response.status, error.success ? error.data.code : 'HTTP_ERROR',
        error.success ? error.data.message : `服务器返回 ${response.status}。`);
    }
    const result = schema.safeParse(data);
    if (!result.success) throw new Error('服务器响应与当前 App 版本不兼容。');
    return result.data;
  } catch (err) {
    if (controller.signal.aborted || err instanceof TypeError) throw new Error('暂时连不上服务器，请检查网络后重试。');
    throw err;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

// The development browser preview keeps tokens and drafts only in memory.
const previewStorage = new Map<string, string>();
export const privateStorage = {
  async get(key: string) {
    return Platform.OS === 'web' ? previewStorage.get(key) ?? null : SecureStore.getItemAsync(key);
  },
  async set(key: string, value: string) {
    if (Platform.OS === 'web') previewStorage.set(key, value);
    else await SecureStore.setItemAsync(key, value);
  },
  async remove(key: string) {
    if (Platform.OS === 'web') previewStorage.delete(key);
    else await SecureStore.deleteItemAsync(key);
  },
};

export async function loadSession() {
  const saved = await privateStorage.get(sessionKey);
  if (!saved) return null;
  try {
    const parsed = loginResponseSchema.safeParse(JSON.parse(saved));
    if (parsed.success && parsed.data.expiresAt > Date.now()) return parsed.data;
  } catch {
    // Remove an unreadable session created by an interrupted write or older build.
  }
  await clearSession();
  return null;
}

export function saveSession(session: Session) {
  return privateStorage.set(sessionKey, JSON.stringify(session));
}

export function clearSession() {
  return privateStorage.remove(sessionKey);
}
