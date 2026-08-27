import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { getSetting, setSetting } from '../db/index';

const COOKIE_NAME = 'fangzhou_admin_session';

function signature(value: string, secret: string) {
  return createHmac('sha256', secret).update(value).digest('hex');
}

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left); const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function authConfigured() {
  return Boolean(getSetting('admin_password_hash'));
}

export function initializePassword(password: unknown) {
  const value = String(password ?? '');
  if (value.length < 8) throw new Error('管理密码至少需要 8 位');
  if (authConfigured()) return false;
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(value, salt, 64).toString('hex');
  setSetting('admin_password_hash', `scrypt$${salt}$${hash}`);
  return true;
}

export function verifyPassword(password: unknown) {
  const stored = getSetting('admin_password_hash');
  if (!stored) return false;
  const [algorithm, salt, expected] = stored.split('$');
  if (algorithm !== 'scrypt' || !salt || !expected) return false;
  const actual = scryptSync(String(password ?? ''), salt, 64).toString('hex');
  return safeEqual(actual, expected);
}

export async function isAdmin() {
  const secret = getSetting('session_secret');
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!secret || !token) return false;
  const [expiresAt, receivedSignature] = token.split('.');
  if (!expiresAt || !receivedSignature || !/^\d+$/.test(expiresAt)) return false;
  if (!safeEqual(receivedSignature, signature(expiresAt, secret))) return false;
  return Number(expiresAt) > Date.now();
}

export async function createAdminSession(request: Request) {
  const secret = getSetting('session_secret');
  if (!secret) throw new Error('会话密钥初始化失败');
  const days = Math.max(1, Number(getSetting('session_max_age_days') || 180));
  const maxAge = Math.round(days * 24 * 60 * 60);
  const expiresAt = String(Date.now() + maxAge * 1000);
  const forwardedProtocol = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const secure = forwardedProtocol === 'https' || new URL(request.url).protocol === 'https:';
  (await cookies()).set(COOKIE_NAME, `${expiresAt}.${signature(expiresAt, secret)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge,
  });
}

export async function clearAdminSession() {
  (await cookies()).set(COOKIE_NAME, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
}
