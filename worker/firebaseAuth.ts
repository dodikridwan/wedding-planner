import { WorkerEnv } from './types';

const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FIREBASE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const FIRESTORE_SCOPE = 'https://www.googleapis.com/auth/datastore';

interface CachedAccessToken {
  cacheKey: string;
  token: string;
  expiresAtMs: number;
}

interface JwkKey {
  kid: string;
  kty: string;
  alg?: string;
  n: string;
  e: string;
}

interface CachedJwkSet {
  keys: JwkKey[];
  expiresAtMs: number;
}

let cachedServiceToken: CachedAccessToken | null = null;
let cachedJwkSet: CachedJwkSet | null = null;

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlEncodeJson(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return base64UrlEncodeBytes(bytes);
}

function base64UrlDecodeToBytes(input: string): Uint8Array<ArrayBuffer> {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Mints a short-lived Google OAuth2 access token for Firestore REST API
 * using Web Crypto API (RS256) with Firebase Service Account credentials.
 */
export async function getServiceAccountAccessToken(env: WorkerEnv): Promise<string> {
  const clientEmail = (env.FIREBASE_CLIENT_EMAIL ?? '').trim();
  const privateKeyPem = (env.FIREBASE_PRIVATE_KEY ?? '').trim();
  if (!clientEmail || !privateKeyPem) {
    throw new Error(
      'Kredensial Firebase Service Account (FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY) belum disetel di Cloudflare Secrets.'
    );
  }

  const nowMs = Date.now();
  const cacheKey = `${clientEmail}:${env.FIREBASE_PROJECT_ID}`;
  if (
    cachedServiceToken &&
    cachedServiceToken.cacheKey === cacheKey &&
    cachedServiceToken.expiresAtMs - 300_000 > nowMs
  ) {
    return cachedServiceToken.token;
  }

  const nowSec = Math.floor(nowMs / 1000);
  const headerB64 = base64UrlEncodeJson({ alg: 'RS256', typ: 'JWT' });
  const claimB64 = base64UrlEncodeJson({
    iss: clientEmail,
    sub: clientEmail,
    aud: GOOGLE_OAUTH_TOKEN_URL,
    scope: FIRESTORE_SCOPE,
    iat: nowSec,
    exp: nowSec + 3600,
  });
  const signingInput = `${headerB64}.${claimB64}`;

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signatureBuffer = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  const assertion = `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(signatureBuffer))}`;

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const response = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gagal menukar token Service Account Google (HTTP ${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Respons OAuth2 Google tidak menyertakan access_token.');
  }

  cachedServiceToken = {
    cacheKey,
    token: data.access_token,
    expiresAtMs: nowMs + (data.expires_in ?? 3600) * 1000,
  };
  return data.access_token;
}

async function getFirebasePublicJwks(): Promise<JwkKey[]> {
  const nowMs = Date.now();
  if (cachedJwkSet && cachedJwkSet.expiresAtMs > nowMs) {
    return cachedJwkSet.keys;
  }

  const res = await fetch(FIREBASE_JWK_URL);
  if (!res.ok) {
    throw new Error(`Gagal mengambil kunci publik Firebase Auth (HTTP ${res.status}).`);
  }

  const cacheControl = res.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  const json = (await res.json()) as { keys?: JwkKey[] };
  const keys = Array.isArray(json.keys) ? json.keys : [];
  cachedJwkSet = {
    keys,
    expiresAtMs: nowMs + Math.max(300, ttlSec) * 1000,
  };
  return keys;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

/**
 * Cryptographically verifies a Firebase Auth ID Token (RS256) using Google's public JWKs
 * and Web Crypto API on Cloudflare Workers.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string
): Promise<VerifiedFirebaseUser> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Format Firebase ID token tidak valid.');
  }
  const [headerB64, payloadB64, sigB64] = parts;

  const header = JSON.parse(new TextDecoder().decode(base64UrlDecodeToBytes(headerB64))) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Header algoritma token tidak valid.');
  }

  const payload = JSON.parse(new TextDecoder().decode(base64UrlDecodeToBytes(payloadB64))) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) {
    throw new Error('Audience token tidak cocok dengan proyek Firebase.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Issuer token tidak valid.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Subject token kosong.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Sesi token sudah kedaluwarsa. Silakan muat ulang halaman.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Waktu penerbitan token tidak valid.');
  }

  const jwks = await getFirebasePublicJwks();
  const matchedKey = jwks.find((k) => k.kid === header.kid);
  if (!matchedKey) {
    throw new Error('Kunci penandatangan Firebase tidak ditemukan.');
  }

  const publicKey = await crypto.subtle.importKey(
    'jwk',
    {
      kty: matchedKey.kty,
      n: matchedKey.n,
      e: matchedKey.e,
      alg: 'RS256',
      ext: true,
    },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signatureBytes = base64UrlDecodeToBytes(sigB64);
  const dataBytes = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const verified = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    publicKey,
    signatureBytes,
    dataBytes
  );
  if (!verified) {
    throw new Error('Tanda tangan Firebase ID token tidak valid.');
  }

  return {
    uid: payload.sub,
    email: (payload.email ?? '').trim().toLowerCase(),
    emailVerified: payload.email_verified === true,
  };
}
