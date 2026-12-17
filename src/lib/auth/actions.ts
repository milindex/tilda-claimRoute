'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  COOKIE_NAME,
  createSessionToken,
  getAdminCredentials,
  resolveNextPath,
  SESSION_MAX_AGE_SECONDS,
} from './session';

export interface LoginState {
  error: string | null;
  username?: string;
}

const INVALID_CREDENTIALS_MESSAGE = 'Invalid username or password.';

const encoder = new TextEncoder();

async function digest(value: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false;
  }
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function credentialsMatch(username: string, password: string): Promise<boolean> {
  const expected = getAdminCredentials();
  // Compare fixed-length digests without short-circuiting so neither field is
  // distinguishable by timing or by which one failed.
  const [actualUsername, actualPassword, expectedUsername, expectedPassword] = await Promise.all([
    digest(username),
    digest(password),
    digest(expected.username),
    digest(expected.password),
  ]);
  const usernameMatches = constantTimeEqual(actualUsername, expectedUsername);
  const passwordMatches = constantTimeEqual(actualPassword, expectedPassword);
  return usernameMatches && passwordMatches;
}

function readField(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

export async function loginAction(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const username = readField(formData, 'username').trim();
  const password = readField(formData, 'password');
  const nextPath = resolveNextPath(readField(formData, 'next'));

  const isValid = await credentialsMatch(username, password);
  if (!isValid) {
    return { error: INVALID_CREDENTIALS_MESSAGE, username };
  }

  const token = await createSessionToken(username);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  redirect(nextPath);
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
  redirect('/login');
}
