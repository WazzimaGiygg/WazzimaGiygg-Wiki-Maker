import type { User } from 'firebase/auth';

export interface TotpStatusResult {
  enrolled: boolean;
  verifiedForCurrentSession: boolean;
  enrolledAt: string | null;
  lastVerifiedAt: string | null;
}

export interface TotpSetupResult {
  secret: string;
  manualKeyFormatted: string;
  otpauthUri: string;
  qrDataUrl: string;
  issuer: string;
  accountLabel: string;
  setupToken: string;
  expiresAt: string;
}

export class TotpClientError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'TotpClientError';
    this.status = status;
    this.code = code;
  }
}

async function callTotpEndpoint<T>(
  user: User,
  url: string,
  options: { method: 'GET' | 'POST'; body?: Record<string, unknown> }
): Promise<T> {
  const sendWithToken = async (forceRefresh: boolean): Promise<Response> => {
    const idToken = await user.getIdToken(forceRefresh);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    return fetch(url, {
      method: options.method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  };

  let res = await sendWithToken(false);
  if (res.status === 401) {
    res = await sendWithToken(true);
  }

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const errObj =
      payload && typeof payload === 'object'
        ? (payload as { error?: unknown; code?: unknown })
        : {};
    const message =
      typeof errObj.error === 'string' && errObj.error.trim()
        ? errObj.error
        : 'Google Authenticator verification request failed.';
    const code =
      typeof errObj.code === 'string' && errObj.code.trim()
        ? errObj.code
        : 'TOTP_REQUEST_FAILED';
    throw new TotpClientError(res.status, code, message);
  }

  return payload as T;
}

export async function fetchTotpStatus(user: User): Promise<TotpStatusResult> {
  return callTotpEndpoint<TotpStatusResult>(user, '/api/totp/status', {
    method: 'GET',
  });
}

export async function requestTotpSetup(user: User): Promise<TotpSetupResult> {
  return callTotpEndpoint<TotpSetupResult>(user, '/api/totp/setup', {
    method: 'POST',
    body: {},
  });
}

export async function submitTotpEnrollment(
  user: User,
  setupToken: string,
  code: string
): Promise<TotpStatusResult> {
  return callTotpEndpoint<TotpStatusResult>(user, '/api/totp/enroll', {
    method: 'POST',
    body: { setupToken, code },
  });
}

export async function submitTotpVerification(
  user: User,
  code: string
): Promise<TotpStatusResult> {
  return callTotpEndpoint<TotpStatusResult>(user, '/api/totp/verify', {
    method: 'POST',
    body: { code },
  });
}
