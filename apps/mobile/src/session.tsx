import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { loginResponseSchema } from '@night/shared';
import { z } from 'zod';
import { api, ApiError, clearSession, loadSession, saveSession, type Session } from './api';

export const message = (error: unknown) => error instanceof Error ? error.message : '暂时无法完成操作。';

type Request = <T>(
  path: string, schema: z.ZodType<T>, body?: object, signal?: AbortSignal, method?: 'GET' | 'POST' | 'PATCH' | 'DELETE',
) => Promise<T>;
type SessionState = {
  session: Session | null; ready: boolean; busy: boolean; error: string;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void; request: Request;
};
const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const current = useRef<Session | null>(null);
  const operation = useRef(false);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const dropSession = useCallback(async (reason = '') => {
    current.current = null;
    queryClient.clear();
    setSession(null);
    setError(reason);
    try {
      await clearSession();
    } catch {
      setError('无法清除本机登录信息，请稍后重试。');
    }
  }, [queryClient]);

  useEffect(() => {
    let alive = true;
    loadSession().then((value) => {
      if (!alive) return;
      current.current = value;
      setSession(value);
    }).catch(() => {
      if (alive) setError('无法读取上次登录，请重新登录。');
    }).finally(() => {
      if (alive) setReady(true);
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!session) return;
    const expire = setTimeout(() => {
      if (current.current === session) void dropSession('登录已过期，请重新登录。');
    }, Math.max(0, session.expiresAt - Date.now()));
    return () => clearTimeout(expire);
  }, [dropSession, session]);

  const request: Request = useCallback(async (path, schema, body, signal, method) => {
    const auth = current.current;
    if (!auth) throw new Error('请先登录。');
    try {
      const result = await api(path, schema, auth.token, body, signal, method);
      if (current.current !== auth) throw new Error('登录状态已更改。');
      return result;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401 && current.current === auth) {
        void dropSession('登录已过期，请重新登录。');
      }
      throw cause;
    }
  }, [dropSession]);

  const login = useCallback(async (username: string, password: string) => {
    if (operation.current) return;
    operation.current = true;
    setError('');
    setBusy(true);
    try {
      const auth = await api('/auth/login', loginResponseSchema, undefined, { username, password });
      await saveSession(auth);
      current.current = auth;
      setSession(auth);
    } catch (cause) {
      setError(message(cause));
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }, []);

  const logout = useCallback(() => {
    if (operation.current) return;
    operation.current = true;
    const auth = current.current;
    setBusy(true);
    void dropSession().finally(() => {
      operation.current = false;
      setBusy(false);
    });
    if (auth) void api('/auth/logout', z.undefined(), auth.token, {}).catch(() => {});
  }, [dropSession]);

  return <SessionContext.Provider value={{ session, ready, busy, error, login, logout, request }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('SessionProvider is missing');
  return value;
}
