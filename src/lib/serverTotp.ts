import crypto from 'node:crypto';
import QRCode from 'qrcode';
import {
  type AuthenticatedAccount,
  type FirebaseClientConfig,
  type FirestoreRestFieldValue,
  ServerAuthError,
  fetchFirestoreDocumentPathAsCaller,
  getFirebaseServerConfig,
} from './serverAuth.ts';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_ISSUER = 'WazzimaGiygg Maker';
const TOTP_DIGITS = 6;
const TOTP_PERIOD_SECONDS = 30;
const TOTP_WINDOW = 1;
const SETUP_TOKEN_TTL_MS = 10 * 60 * 1000;
const FIRESTORE_COMMIT_TIMEOUT_MS = 8000;
const TOTP_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const TOTP_RATE_LIMIT_MAX_FAILURES = 8;

const SETUP_SIGNING_SECRET =
  process.env.TOTP_SETUP_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

const failedAttemptBuckets = new Map<string, { count: number; resetAt: number }>();

function assertTotpAttemptAllowed(uid: string): void {
  const now = Date.now();
  const bucket = failedAttemptBuckets.get(uid);
  if (!bucket) return;
  if (now >= bucket.resetAt) {
    failedAttemptBuckets.delete(uid);
    return;
  }
  if (bucket.count >= TOTP_RATE_LIMIT_MAX_FAILURES) {
    const waitSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    throw new ServerAuthError(
      429,
      'TOO_MANY_TOTP_ATTEMPTS',
      `Too many incorrect Google Authenticator codes. Wait ${waitSeconds}s before trying again.`
    );
  }
}

function recordTotpFailure(uid: string): void {
  const now = Date.now();
  if (failedAttemptBuckets.size > 5000) {
    for (const [key, entry] of failedAttemptBuckets.entries()) {
      if (now >= entry.resetAt) {
        failedAttemptBuckets.delete(key);
      }
    }
  }
  const existing = failedAttemptBuckets.get(uid);
  if (!existing || now >= existing.resetAt) {
    failedAttemptBuckets.set(uid, {
      count: 1,
      resetAt: now + TOTP_RATE_LIMIT_WINDOW_MS,
    });
    return;
  }
  existing.count += 1;
}

function clearTotpFailures(uid: string): void {
  failedAttemptBuckets.delete(uid);
}

export interface TotpStatusResponse {
  enrolled: boolean;
  verifiedForCurrentSession: boolean;
  enrolledAt: string | null;
  lastVerifiedAt: string | null;
}

export interface TotpSetupResponse {
  secret: string;
  manualKeyFormatted: string;
  otpauthUri: string;
  qrDataUrl: string;
  issuer: string;
  accountLabel: string;
  setupToken: string;
  expiresAt: string;
}

function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[\s=]+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new ServerAuthError(400, 'INVALID_TOTP_SECRET', 'Malformed TOTP secret key.');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

function generateBase32Secret(byteLength = 20): string {
  return base32Encode(crypto.randomBytes(byteLength));
}

function formatManualSecret(secret: string): string {
  return secret.match(/.{1,4}/g)?.join(' ') ?? secret;
}

function computeTotpAtStep(secretBuffer: Buffer, step: number): string {
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(step / 0x100000000);
  const low = step >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', secretBuffer).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const codeInt =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(codeInt % 1_000_000).padStart(TOTP_DIGITS, '0');
}

function normalizeTotpCode(rawCode: unknown): string {
  if (typeof rawCode !== 'string') {
    throw new ServerAuthError(400, 'INVALID_TOTP_CODE', 'Please enter a 6-digit code.');
  }
  const cleaned = rawCode.replace(/\s+/g, '').trim();
  if (!/^\d{6}$/.test(cleaned)) {
    throw new ServerAuthError(
      400,
      'INVALID_TOTP_CODE',
      'Enter the 6-digit numeric code from Google Authenticator.'
    );
  }
  return cleaned;
}

function verifyTotpCode(
  secret: string,
  rawCode: unknown,
  minStepExclusive?: number
): { ok: true; step: number } | { ok: false; reason: 'INVALID_CODE' | 'CODE_ALREADY_USED' } {
  const code = normalizeTotpCode(rawCode);
  const secretBuffer = base32Decode(secret);
  const currentStep = Math.floor(Date.now() / 1000 / TOTP_PERIOD_SECONDS);
  const offsets = [0, -1, 1];
  const codeBuf = Buffer.from(code, 'utf8');

  for (const offset of offsets) {
    if (Math.abs(offset) > TOTP_WINDOW) continue;
    const candidateStep = currentStep + offset;
    if (candidateStep < 1) continue;

    const expected = computeTotpAtStep(secretBuffer, candidateStep);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (expectedBuf.length === codeBuf.length && crypto.timingSafeEqual(expectedBuf, codeBuf)) {
      if (minStepExclusive !== undefined && candidateStep <= minStepExclusive) {
        return { ok: false, reason: 'CODE_ALREADY_USED' };
      }
      return { ok: true, step: candidateStep };
    }
  }

  return { ok: false, reason: 'INVALID_CODE' };
}

interface SetupTokenPayload {
  uid: string;
  secret: string;
  accountLabel: string;
  exp: number;
}

function signSetupToken(payload: SetupTokenPayload): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SETUP_SIGNING_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

function verifySetupToken(token: unknown, expectedUid: string): SetupTokenPayload {
  if (typeof token !== 'string' || !token.includes('.')) {
    throw new ServerAuthError(
      400,
      'INVALID_SETUP_TOKEN',
      'Your setup session is missing or invalid. Refresh the QR code and try again.'
    );
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new ServerAuthError(
      400,
      'INVALID_SETUP_TOKEN',
      'Malformed Google Authenticator setup token.'
    );
  }

  const [encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SETUP_SIGNING_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    throw new ServerAuthError(
      400,
      'INVALID_SETUP_TOKEN',
      'Setup verification token expired or invalid. Generate a new QR code.'
    );
  }

  let parsed: SetupTokenPayload;
  try {
    parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SetupTokenPayload;
  } catch {
    throw new ServerAuthError(400, 'INVALID_SETUP_TOKEN', 'Corrupted setup payload.');
  }

  if (
    !parsed ||
    parsed.uid !== expectedUid ||
    typeof parsed.secret !== 'string' ||
    typeof parsed.accountLabel !== 'string' ||
    typeof parsed.exp !== 'number'
  ) {
    throw new ServerAuthError(
      403,
      'SETUP_TOKEN_MISMATCH',
      'This QR code does not belong to the currently signed-in Google account.'
    );
  }

  if (Date.now() > parsed.exp) {
    throw new ServerAuthError(
      410,
      'SETUP_EXPIRED',
      'The QR code setup session expired. A fresh QR code is required.'
    );
  }

  return parsed;
}

function parseTotpFields(fields: Record<string, FirestoreRestFieldValue> | undefined): {
  enabled: boolean;
  secret: string;
  lastUsedStep: number;
  verifiedAuthTime: number;
  verifiedAuthTimes: number[];
  enrolledAt: string | null;
  lastVerifiedAt: string | null;
} {
  const enabled = fields?.enabled?.booleanValue === true;
  const secret = fields?.secret?.stringValue || '';
  const lastUsedStep = Number.parseInt(fields?.lastUsedStep?.integerValue || '0', 10) || 0;
  const verifiedAuthTime = Number.parseInt(fields?.verifiedAuthTime?.integerValue || '0', 10) || 0;
  const rawTimes = fields?.verifiedAuthTimes?.arrayValue?.values ?? [];
  const verifiedAuthTimes = rawTimes
    .map((v) => Number.parseInt(v.integerValue || '0', 10))
    .filter((n) => Number.isInteger(n) && n >= 1000000000);

  return {
    enabled,
    secret,
    lastUsedStep,
    verifiedAuthTime,
    verifiedAuthTimes,
    enrolledAt: fields?.enrolledAt?.timestampValue ?? null,
    lastVerifiedAt: fields?.lastVerifiedAt?.timestampValue ?? null,
  };
}

function isAuthTimeVerified(
  parsed: ReturnType<typeof parseTotpFields>,
  authTime: number
): boolean {
  if (!parsed.enabled) return false;
  return parsed.verifiedAuthTime === authTime || parsed.verifiedAuthTimes.includes(authTime);
}

async function commitTotpWriteAsCaller(params: {
  uid: string;
  idToken: string;
  config: FirebaseClientConfig;
  fields: Record<string, FirestoreRestFieldValue>;
  updateMask?: string[];
  transformFields: string[];
  mustNotExist?: boolean;
}): Promise<void> {
  const { uid, idToken, config, fields, updateMask, transformFields, mustNotExist } = params;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FIRESTORE_COMMIT_TIMEOUT_MS);

  const docName = `projects/${config.projectId}/databases/${config.firestoreDatabaseId}/documents/users/${uid}/security/totp`;
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    config.projectId
  )}/databases/${encodeURIComponent(config.firestoreDatabaseId)}/documents:commit`;

  const writeEntry: Record<string, unknown> = {
    update: {
      name: docName,
      fields,
    },
    updateTransforms: transformFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    })),
    currentDocument: mustNotExist ? { exists: false } : { exists: true },
  };

  if (updateMask && updateMask.length > 0) {
    writeEntry.updateMask = { fieldPaths: updateMask };
  }

  try {
    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ writes: [writeEntry] }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => '');
      if (res.status === 409) {
        throw new ServerAuthError(
          409,
          'TOTP_STATE_CONFLICT',
          'Google Authenticator configuration already changed. Refreshing status...'
        );
      }
      if (res.status === 403) {
        throw new ServerAuthError(
          403,
          'FIRESTORE_PERMISSION_DENIED',
          errorText || 'Firestore denied saving the Google Authenticator configuration.'
        );
      }
      throw new ServerAuthError(
        503,
        'TOTP_SAVE_FAILED',
        'Could not save Google Authenticator verification state to Firestore.'
      );
    }
  } catch (error) {
    if (error instanceof ServerAuthError) {
      throw error;
    }
    throw new ServerAuthError(
      503,
      'TOTP_SAVE_FAILED',
      'Timed out while saving Google Authenticator verification state.'
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function getTotpStatusForAccount(
  account: AuthenticatedAccount
): Promise<TotpStatusResponse> {
  const config = getFirebaseServerConfig();
  const docSnap = await fetchFirestoreDocumentPathAsCaller(
    `users/${account.uid}/security/totp`,
    account.idToken,
    config
  );

  if (!docSnap.exists) {
    return {
      enrolled: false,
      verifiedForCurrentSession: false,
      enrolledAt: null,
      lastVerifiedAt: null,
    };
  }

  const parsed = parseTotpFields(docSnap.fields);
  return {
    enrolled: parsed.enabled,
    verifiedForCurrentSession: isAuthTimeVerified(parsed, account.authTime),
    enrolledAt: parsed.enrolledAt,
    lastVerifiedAt: parsed.lastVerifiedAt,
  };
}

export async function createTotpSetupForAccount(
  account: AuthenticatedAccount
): Promise<TotpSetupResponse> {
  const status = await getTotpStatusForAccount(account);
  if (status.enrolled) {
    throw new ServerAuthError(
      409,
      'ALREADY_ENROLLED',
      'Google Authenticator is already enabled for this account. Enter your 6-digit code instead.'
    );
  }

  const secret = generateBase32Secret(20);
  const accountLabel = (account.email || account.uid).slice(0, 200);
  const label = `${encodeURIComponent(TOTP_ISSUER)}:${encodeURIComponent(accountLabel)}`;
  const otpauthUri =
    `otpauth://totp/${label}` +
    `?secret=${encodeURIComponent(secret)}` +
    `&issuer=${encodeURIComponent(TOTP_ISSUER)}` +
    `&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD_SECONDS}`;

  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 220,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });

  const expiresAtMs = Date.now() + SETUP_TOKEN_TTL_MS;
  const setupToken = signSetupToken({
    uid: account.uid,
    secret,
    accountLabel,
    exp: expiresAtMs,
  });

  return {
    secret,
    manualKeyFormatted: formatManualSecret(secret),
    otpauthUri,
    qrDataUrl,
    issuer: TOTP_ISSUER,
    accountLabel,
    setupToken,
    expiresAt: new Date(expiresAtMs).toISOString(),
  };
}

export async function enrollTotpForAccount(
  account: AuthenticatedAccount,
  setupToken: unknown,
  rawCode: unknown
): Promise<TotpStatusResponse> {
  assertTotpAttemptAllowed(account.uid);
  const verifiedPayload = verifySetupToken(setupToken, account.uid);
  const config = getFirebaseServerConfig();

  const existingDoc = await fetchFirestoreDocumentPathAsCaller(
    `users/${account.uid}/security/totp`,
    account.idToken,
    config
  );
  if (existingDoc.exists && parseTotpFields(existingDoc.fields).enabled) {
    throw new ServerAuthError(
      409,
      'ALREADY_ENROLLED',
      'Google Authenticator is already active for this account.'
    );
  }

  let check: ReturnType<typeof verifyTotpCode>;
  try {
    check = verifyTotpCode(verifiedPayload.secret, rawCode);
  } catch (error) {
    recordTotpFailure(account.uid);
    throw error;
  }
  if (!check.ok) {
    recordTotpFailure(account.uid);
    throw new ServerAuthError(
      400,
      'INVALID_TOTP_CODE',
      'Invalid 6-digit code. Make sure you scanned the QR code above and your device clock is synced.'
    );
  }
  clearTotpFailures(account.uid);

  await commitTotpWriteAsCaller({
    uid: account.uid,
    idToken: account.idToken,
    config,
    mustNotExist: true,
    transformFields: ['enrolledAt', 'lastVerifiedAt', 'updatedAt'],
    fields: {
      uid: { stringValue: account.uid },
      enabled: { booleanValue: true },
      secret: { stringValue: verifiedPayload.secret },
      issuer: { stringValue: TOTP_ISSUER },
      accountLabel: { stringValue: verifiedPayload.accountLabel },
      digits: { integerValue: String(TOTP_DIGITS) },
      period: { integerValue: String(TOTP_PERIOD_SECONDS) },
      lastUsedStep: { integerValue: String(check.step) },
      verifiedAuthTime: { integerValue: String(account.authTime) },
      verifiedAuthTimes: {
        arrayValue: {
          values: [{ integerValue: String(account.authTime) }],
        },
      },
    },
  });

  return {
    enrolled: true,
    verifiedForCurrentSession: true,
    enrolledAt: new Date().toISOString(),
    lastVerifiedAt: new Date().toISOString(),
  };
}

export async function verifyTotpForAccount(
  account: AuthenticatedAccount,
  rawCode: unknown
): Promise<TotpStatusResponse> {
  assertTotpAttemptAllowed(account.uid);
  const config = getFirebaseServerConfig();
  const docSnap = await fetchFirestoreDocumentPathAsCaller(
    `users/${account.uid}/security/totp`,
    account.idToken,
    config
  );

  if (!docSnap.exists) {
    throw new ServerAuthError(
      409,
      'TOTP_NOT_ENROLLED',
      'Google Authenticator is not yet activated on this account. Activate it first.'
    );
  }

  const parsed = parseTotpFields(docSnap.fields);
  if (!parsed.enabled || !parsed.secret) {
    throw new ServerAuthError(
      409,
      'TOTP_NOT_ENROLLED',
      'Google Authenticator setup is incomplete. Activate it to continue.'
    );
  }

  let check: ReturnType<typeof verifyTotpCode>;
  try {
    check = verifyTotpCode(parsed.secret, rawCode, parsed.lastUsedStep);
  } catch (error) {
    recordTotpFailure(account.uid);
    throw error;
  }
  if (!check.ok) {
    recordTotpFailure(account.uid);
    if (check.reason === 'CODE_ALREADY_USED') {
      throw new ServerAuthError(
        409,
        'CODE_ALREADY_USED',
        'This 6-digit code was already used. Wait up to 30 seconds for the next code in Google Authenticator.'
      );
    }
    throw new ServerAuthError(
      400,
      'INVALID_TOTP_CODE',
      'Incorrect 6-digit Google Authenticator code. Please check the app and try again.'
    );
  }
  clearTotpFailures(account.uid);

  const dedupedTimes = parsed.verifiedAuthTimes.filter((t) => t !== account.authTime);
  const nextAuthTimes = [...dedupedTimes, account.authTime].slice(-5);

  await commitTotpWriteAsCaller({
    uid: account.uid,
    idToken: account.idToken,
    config,
    mustNotExist: false,
    updateMask: ['verifiedAuthTime', 'verifiedAuthTimes', 'lastUsedStep'],
    transformFields: ['lastVerifiedAt', 'updatedAt'],
    fields: {
      verifiedAuthTime: { integerValue: String(account.authTime) },
      verifiedAuthTimes: {
        arrayValue: {
          values: nextAuthTimes.map((t) => ({ integerValue: String(t) })),
        },
      },
      lastUsedStep: { integerValue: String(check.step) },
    },
  });

  return {
    enrolled: true,
    verifiedForCurrentSession: true,
    enrolledAt: parsed.enrolledAt,
    lastVerifiedAt: new Date().toISOString(),
  };
}
