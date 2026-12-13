import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BOOTSTRAPPED_BUREAUCRAT_EMAIL = 'mafersao1100@gmail.com';
const AUTH_TIMEOUT_MS = 8000;
const VALID_FIRESTORE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export interface FirebaseClientConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

export class ServerAuthError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ServerAuthError';
    this.status = status;
    this.code = code;
  }
}

export interface AuthenticatedBureaucrat {
  uid: string;
  email: string;
  displayName: string;
  role: 'bureaucrat';
  isBootstrapped: boolean;
}

let cachedFirebaseConfig: FirebaseClientConfig | null = null;

export function getFirebaseServerConfig(): FirebaseClientConfig {
  if (cachedFirebaseConfig) {
    return cachedFirebaseConfig;
  }

  const configPath = path.resolve(__dirname, '../../firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as Partial<FirebaseClientConfig>;

  if (!parsed.projectId || !parsed.apiKey || !parsed.firestoreDatabaseId) {
    throw new ServerAuthError(
      503,
      'SERVER_AUTH_MISCONFIGURED',
      'Firebase authentication configuration is incomplete on the server.'
    );
  }

  cachedFirebaseConfig = {
    projectId: parsed.projectId,
    apiKey: parsed.apiKey,
    firestoreDatabaseId: parsed.firestoreDatabaseId,
  };
  return cachedFirebaseConfig;
}

const COMPACT_JWT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

function extractBearerToken(authorizationHeader?: string): string {
  if (!authorizationHeader || typeof authorizationHeader !== 'string') {
    throw new ServerAuthError(
      401,
      'AUTH_REQUIRED',
      'Authentication is required to access this endpoint.'
    );
  }

  const match = authorizationHeader.match(/^\s*Bearer\s+([^\s]+)\s*$/i);
  const token = match?.[1];
  if (!token || token.length < 20 || token.length > 8192 || !COMPACT_JWT_RE.test(token)) {
    throw new ServerAuthError(
      401,
      'INVALID_AUTH_HEADER',
      'A valid Firebase Bearer ID token is required.'
    );
  }

  return token;
}

interface IdentityLookupUser {
  localId?: string;
  email?: string;
  emailVerified?: boolean;
  displayName?: string;
  disabled?: boolean;
}

async function verifyFirebaseIdToken(
  idToken: string,
  apiKey: string
): Promise<{ uid: string; email: string; emailVerified: boolean; displayName: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        throw new ServerAuthError(
          401,
          'INVALID_TOKEN',
          'Your authentication session is invalid or expired. Please sign in again.'
        );
      }
      throw new ServerAuthError(
        503,
        'AUTH_VERIFICATION_UNAVAILABLE',
        'Unable to verify Firebase authentication credentials at this time.'
      );
    }

    const payload = (await res.json()) as { users?: IdentityLookupUser[] };
    const user = payload.users?.[0];
    if (!user || !user.localId || !VALID_FIRESTORE_ID_RE.test(user.localId)) {
      throw new ServerAuthError(
        401,
        'INVALID_TOKEN',
        'Unable to resolve a verified account from the provided token.'
      );
    }

    if (user.disabled) {
      throw new ServerAuthError(403, 'ACCOUNT_DISABLED', 'This account has been disabled.');
    }

    const email = (user.email || '').trim();
    const emailVerified = Boolean(user.emailVerified);
    const displayName = (user.displayName || email.split('@')[0] || 'Collaborator').trim();

    return {
      uid: user.localId,
      email,
      emailVerified,
      displayName,
    };
  } catch (error) {
    if (error instanceof ServerAuthError) {
      throw error;
    }
    throw new ServerAuthError(
      503,
      'AUTH_VERIFICATION_UNAVAILABLE',
      'Authentication verification timed out or could not reach Firebase Auth.'
    );
  } finally {
    clearTimeout(timer);
  }
}

export interface FirestoreRestFieldValue {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreRestFieldValue[] };
}

interface FirestoreDocumentResponse {
  fields?: Record<string, FirestoreRestFieldValue>;
}

export async function fetchFirestoreDocumentPathAsCaller(
  documentPath: string,
  idToken: string,
  config: FirebaseClientConfig
): Promise<{ exists: boolean; fields?: Record<string, FirestoreRestFieldValue> }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);

  const normalizedPath = documentPath
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    config.projectId
  )}/databases/${encodeURIComponent(config.firestoreDatabaseId)}/documents/${normalizedPath}`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (res.status === 404) {
      return { exists: false };
    }

    if (!res.ok) {
      throw new ServerAuthError(
        503,
        'FIRESTORE_CHECK_UNAVAILABLE',
        'Could not verify user security records from Firestore.'
      );
    }

    const data = (await res.json()) as FirestoreDocumentResponse;
    return { exists: true, fields: data.fields };
  } catch (error) {
    if (error instanceof ServerAuthError) {
      throw error;
    }
    throw new ServerAuthError(
      503,
      'FIRESTORE_CHECK_UNAVAILABLE',
      'Timed out while reading user security records from Firestore.'
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Verifies a Firebase Auth Bearer token and enforces Bureaucrat-only access
 * (matching `isBureaucrat()` in `firestore.rules`, fail-closed).
 */
export async function verifyBureaucratBearerToken(
  authorizationHeader?: string
): Promise<AuthenticatedBureaucrat> {
  const idToken = extractBearerToken(authorizationHeader);
  const config = getFirebaseServerConfig();
  const account = await verifyFirebaseIdToken(idToken, config.apiKey);

  if (!account.emailVerified) {
    throw new ServerAuthError(
      403,
      'EMAIL_VERIFICATION_REQUIRED',
      'A verified email address is required to access the Bureaucrat article importer.'
    );
  }

  if (account.email.toLowerCase() === BOOTSTRAPPED_BUREAUCRAT_EMAIL) {
    return {
      uid: account.uid,
      email: account.email,
      displayName: account.displayName,
      role: 'bureaucrat',
      isBootstrapped: true,
    };
  }

  const [blockedDoc, adminDoc] = await Promise.all([
    fetchFirestoreDocumentPathAsCaller(`blocked_users/${account.uid}`, idToken, config),
    fetchFirestoreDocumentPathAsCaller(`admins/${account.uid}`, idToken, config),
  ]);

  if (blockedDoc.exists) {
    throw new ServerAuthError(
      403,
      'ACCOUNT_BLOCKED',
      'Blocked accounts cannot access the Bureaucrat article importer.'
    );
  }

  const role = adminDoc.exists ? adminDoc.fields?.role?.stringValue : undefined;
  if (role !== 'bureaucrat') {
    throw new ServerAuthError(
      403,
      'BUREAUCRAT_ONLY',
      'Only verified Bureaucrats may import English articles into this wiki.'
    );
  }

  return {
    uid: account.uid,
    email: account.email,
    displayName: account.displayName,
    role: 'bureaucrat',
    isBootstrapped: false,
  };
}
