export interface WorkerFetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface WorkerScheduledController {
  cron: string;
  scheduledTime: number;
  noRetry(): void;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export interface WorkerEnv {
  ASSETS: WorkerFetcher;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_DATABASE_ID?: string;
  WORKSPACE_ID?: string;
  ALLOWED_EMAILS?: string;
  REMINDER_TIMEZONE?: string;
  // Cloudflare Secrets (configured via `wrangler secret put`)
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  APPS_SCRIPT_URL?: string;
  APPS_SCRIPT_SECRET_TOKEN?: string;
  AGENT_API_TOKEN?: string;
}

export type ReminderUrgency = 'overdue' | 'h0' | 'h1' | 'h3' | 'h7';

export type ReminderSourceType = 'tugas' | 'linimasa' | 'anggaran' | 'vendor';

export interface ReminderEntry {
  key: string;
  sourceType: ReminderSourceType;
  categoryLabel: string;
  title: string;
  dueDate: string;
  diffDays: number;
  urgency: ReminderUrgency;
  urgencyLabel: string;
  statusLabel: string;
  detail: string;
  amountRemaining?: number;
  docPaths: string[];
}

export interface WorkspaceProfileDoc {
  groomName?: string;
  brideName?: string;
  weddingDate?: string;
}

export interface RawTaskDoc {
  id: string;
  docPath: string;
  title: string;
  category: string;
  status: string;
  priority: string;
  pic: string;
  deadline: string;
  notes: string;
  lastNotifiedDate?: string;
}

export interface RawTimelineDoc {
  id: string;
  docPath: string;
  phase: string;
  title: string;
  status: string;
  targetDate: string;
  pic: string;
  notes: string;
  lastNotifiedDate?: string;
}

export interface RawBudgetDoc {
  id: string;
  docPath: string;
  categoryId: string;
  name: string;
  status: string;
  budget: number;
  realisasi: number;
  dpLunas: number;
  deadline: string;
  notes: string;
  vendorId?: string;
  lastNotifiedDate?: string;
}

export interface RawVendorDoc {
  id: string;
  docPath: string;
  name: string;
  categoryId: string;
  contact: string;
  dealStatus: string;
  agreedPrice: number;
  deposit: number;
  paymentDeadline: string;
  notes: string;
  lastNotifiedDate?: string;
}

export interface RawRecipientDoc {
  id: string;
  docPath: string;
  email: string;
  label: string;
  role: string;
  active: boolean;
}

export interface AppsScriptDigestPayload {
  secretToken: string;
  mode: 'daily-digest' | 'test';
  todayWib: string;
  generatedAtWib: string;
  coupleName: string;
  weddingDate: string;
  recipients: string[];
  requestedBy?: string;
  summary: {
    total: number;
    overdue: number;
    h0: number;
    h1: number;
    h3: number;
    h7: number;
  };
  items: Array<{
    sourceType: ReminderSourceType;
    categoryLabel: string;
    title: string;
    dueDate: string;
    diffDays: number;
    urgency: ReminderUrgency;
    urgencyLabel: string;
    statusLabel: string;
    detail: string;
    amountRemaining?: number;
  }>;
}
