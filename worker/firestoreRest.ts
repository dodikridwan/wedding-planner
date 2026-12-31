import { WorkerEnv } from './types';

export interface FirestoreRestConfig {
  projectId: string;
  databaseId: string;
  workspaceId: string;
}

export function getFirestoreRestConfig(env: WorkerEnv): FirestoreRestConfig {
  const projectId = (env.FIREBASE_PROJECT_ID ?? '').trim();
  if (!projectId) {
    throw new Error('FIREBASE_PROJECT_ID belum dikonfigurasi pada Cloudflare Worker.');
  }
  const databaseId = (env.FIREBASE_DATABASE_ID ?? '').trim() || '(default)';
  const workspaceId = (env.WORKSPACE_ID ?? '').trim() || 'main';
  return { projectId, databaseId, workspaceId };
}

function getDocumentsRootPath(config: FirestoreRestConfig): string {
  return `projects/${encodeURIComponent(config.projectId)}/databases/${encodeURIComponent(config.databaseId)}/documents`;
}

function getFirestoreBaseUrl(config: FirestoreRestConfig): string {
  return `https://firestore.googleapis.com/v1/${getDocumentsRootPath(config)}`;
}

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: null;
  mapValue?: { fields?: Record<string, FirestoreValue> };
  arrayValue?: { values?: FirestoreValue[] };
}

interface FirestoreDocumentResponse {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if (val.stringValue !== undefined) return val.stringValue;
  if (val.booleanValue !== undefined) return val.booleanValue;
  if (val.integerValue !== undefined) return Number(val.integerValue);
  if (val.doubleValue !== undefined) return Number(val.doubleValue);
  if (val.timestampValue !== undefined) return val.timestampValue;
  if (val.nullValue !== undefined) return null;
  if (val.arrayValue) {
    return (val.arrayValue.values ?? []).map((v) => decodeFirestoreValue(v));
  }
  if (val.mapValue) {
    return decodeFirestoreFields(val.mapValue.fields);
  }
  return undefined;
}

export function decodeFirestoreFields(
  fields: Record<string, FirestoreValue> | undefined
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [key, value] of Object.entries(fields)) {
    out[key] = decodeFirestoreValue(value);
  }
  return out;
}

export interface DecodedFirestoreDoc {
  id: string;
  docPath: string;
  data: Record<string, unknown>;
}

function extractRelativeDocPath(fullName: string): string {
  const marker = '/documents/';
  const idx = fullName.indexOf(marker);
  return idx >= 0 ? fullName.slice(idx + marker.length) : fullName;
}

export async function getFirestoreDocument(
  config: FirestoreRestConfig,
  accessToken: string,
  relativeDocPath: string
): Promise<DecodedFirestoreDoc | null> {
  const url = `${getFirestoreBaseUrl(config)}/${relativeDocPath}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Firestore GET gagal (${relativeDocPath}, HTTP ${res.status}): ${text.slice(0, 180)}`);
  }
  const doc = (await res.json()) as FirestoreDocumentResponse;
  const docPath = doc.name ? extractRelativeDocPath(doc.name) : relativeDocPath;
  const id = docPath.split('/').pop() ?? '';
  return {
    id,
    docPath,
    data: decodeFirestoreFields(doc.fields),
  };
}

export async function listFirestoreCollection(
  config: FirestoreRestConfig,
  accessToken: string,
  relativeColPath: string
): Promise<DecodedFirestoreDoc[]> {
  const results: DecodedFirestoreDoc[] = [];
  let pageToken = '';

  for (let page = 0; page < 10; page += 1) {
    const qs = new URLSearchParams({ pageSize: '300' });
    if (pageToken) qs.set('pageToken', pageToken);
    const url = `${getFirestoreBaseUrl(config)}/${relativeColPath}?${qs.toString()}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.status === 404) {
      return [];
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(
        `Firestore LIST gagal (${relativeColPath}, HTTP ${res.status}): ${text.slice(0, 180)}`
      );
    }
    const json = (await res.json()) as {
      documents?: FirestoreDocumentResponse[];
      nextPageToken?: string;
    };
    for (const doc of json.documents ?? []) {
      if (!doc.name) continue;
      const docPath = extractRelativeDocPath(doc.name);
      const id = docPath.split('/').pop() ?? '';
      results.push({
        id,
        docPath,
        data: decodeFirestoreFields(doc.fields),
      });
    }
    if (!json.nextPageToken) break;
    pageToken = json.nextPageToken;
  }

  return results;
}

/**
 * Updates `lastNotifiedDate` on all notified documents using Firestore REST `:commit` batch
 * (1 subrequest per chunk of up to 450 docs, staying within Cloudflare Workers' 50-subrequest limit).
 */
export async function commitLastNotifiedDates(
  config: FirestoreRestConfig,
  accessToken: string,
  relativeDocPaths: string[],
  dateIso: string
): Promise<void> {
  if (relativeDocPaths.length === 0) return;

  const root = getDocumentsRootPath(config);
  const commitUrl = `${getFirestoreBaseUrl(config)}:commit`;
  const chunkSize = 450;

  for (let i = 0; i < relativeDocPaths.length; i += chunkSize) {
    const chunk = relativeDocPaths.slice(i, i + chunkSize);
    const writes = chunk.map((relPath) => ({
      update: {
        name: `${root}/${relPath}`,
        fields: {
          lastNotifiedDate: { stringValue: dateIso },
        },
      },
      updateMask: {
        fieldPaths: ['lastNotifiedDate'],
      },
    }));

    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Firestore :commit lastNotifiedDate gagal (HTTP ${res.status}): ${text.slice(0, 200)}`);
    }
  }
}

export async function updateRateLimitDocument(
  config: FirestoreRestConfig,
  accessToken: string,
  timestampIso: string,
  senderEmail: string
): Promise<void> {
  const relPath = `workspaces/${config.workspaceId}/notificationMeta/rateLimit`;
  const url = `${getFirestoreBaseUrl(config)}/${relPath}?updateMask.fieldPaths=lastTestEmailAt&updateMask.fieldPaths=lastTestEmailBy`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: {
        lastTestEmailAt: { timestampValue: timestampIso },
        lastTestEmailBy: { stringValue: senderEmail },
      },
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Gagal memperbarui dokumen rateLimit (HTTP ${res.status}): ${text.slice(0, 180)}`);
  }
}

function encodeFirestoreValue(val: unknown): FirestoreValue {
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (val === null) return { nullValue: null };
  throw new Error(`Tipe nilai Firestore tidak didukung: ${typeof val}`);
}

export function encodeFirestoreFields(
  data: Record<string, unknown>,
  timestampFields: string[] = []
): Record<string, FirestoreValue> {
  const out: Record<string, FirestoreValue> = {};
  for (const [key, value] of Object.entries(data)) {
    out[key] = timestampFields.includes(key)
      ? { timestampValue: String(value) }
      : encodeFirestoreValue(value);
  }
  return out;
}

/**
 * Membuat dokumen dengan ID tertentu. Mengembalikan 'exists' bila dokumen
 * dengan ID itu sudah ada (HTTP 409), tanpa menimpa isinya.
 */
export async function createFirestoreDocument(
  config: FirestoreRestConfig,
  accessToken: string,
  relativeColPath: string,
  docId: string,
  data: Record<string, unknown>,
  timestampFields: string[] = []
): Promise<'created' | 'exists'> {
  const url = `${getFirestoreBaseUrl(config)}/${relativeColPath}?documentId=${encodeURIComponent(docId)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: encodeFirestoreFields(data, timestampFields) }),
  });
  if (res.status === 409) return 'exists';
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(
      `Firestore CREATE gagal (${relativeColPath}/${docId}, HTTP ${res.status}): ${text.slice(0, 180)}`
    );
  }
  return 'created';
}

/** Membuat atau memperbarui dokumen, hanya field yang diberikan. */
export async function upsertFirestoreDocument(
  config: FirestoreRestConfig,
  accessToken: string,
  relativeDocPath: string,
  data: Record<string, unknown>,
  timestampFields: string[] = []
): Promise<void> {
  const qs = new URLSearchParams();
  for (const key of Object.keys(data)) {
    qs.append('updateMask.fieldPaths', key);
  }
  const url = `${getFirestoreBaseUrl(config)}/${relativeDocPath}?${qs.toString()}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: encodeFirestoreFields(data, timestampFields) }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(
      `Firestore UPSERT gagal (${relativeDocPath}, HTTP ${res.status}): ${text.slice(0, 180)}`
    );
  }
}
