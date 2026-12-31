import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BudgetCategoryMeta,
  BudgetItem,
  ChecklistTask,
  GuestItem,
  KuaRequirementItem,
  KuaWorkflowStep,
  MaharItem,
  NotificationRecipient,
  NotificationRecipientRole,
  PlannerState,
  SeserahanCategoryMeta,
  SeserahanItem,
  TimelineEvent,
  VendorItem,
  WeddingProfile,
} from '../types/planner';
import {
  BUDGET_CATEGORIES,
  createDefaultBudgetCategories,
  createDefaultGuestRelations,
  createDefaultKuaRequirements,
  createDefaultKuaWorkflowSteps,
  createDefaultSeserahanCategories,
  createDefaultTaskCategories,
  createDefaultTimelinePhases,
  createInitialPlannerState,
  createReferenceExampleState,
} from '../data/templateData';
import { generateId } from '../utils/calculations';
import {
  addBudgetCategoryMeta,
  addSeserahanCategoryMeta,
  addStringOption,
  removeBudgetCategoryAndItems,
  removeSeserahanCategoryAndItems,
  removeStringOption,
  removeTimelinePhaseAndEvents,
  renumberKuaWorkflowSteps,
} from '../utils/categories';
import {
  WorkspaceMode,
  WorkspaceSnapshot,
  applyStateUpdateToWorkspace,
  enterTemplateWorkspace,
  getActivePlannerState,
  hasPlannerUserData,
  restoreDefaultWorkspace,
  switchToUserWorkspace,
} from '../utils/workspaceMode';
import {
  getConfiguredAllowedEmails,
  getDevPreviewAuthOverride,
  getWorkerApiBase,
  isEmailAllowed,
  isValidRecipientEmail,
  MAX_NOTIFICATION_RECIPIENTS,
  normalizeEmail,
  SHARED_WORKSPACE_ID,
} from '../utils/access';

export type AccessStatus = 'loading' | 'unauthenticated' | 'unauthorized' | 'authorized';

export type TestEmailKind = 'test' | 'sample-digest';

export interface TestEmailResult {
  ok: boolean;
  message: string;
  retryAfterSeconds?: number;
  recipientCount?: number;
}

const LOCAL_STORAGE_KEY = 'wedding_planner_planner_v1';
const TEMPLATE_STORAGE_KEY = 'wedding_planner_template_v1';
const WORKSPACE_MODE_KEY = 'wedding_planner_mode_v1';

function clampStr(val: string, maxLen: number): string {
  return (val ?? '').toString().trim().slice(0, maxLen);
}

function clampNum(val: number, max = 100000000000): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.round(n), max);
}

function clampIsoDate(val: string): string {
  const s = (val ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

function parseBudgetCategories(raw: unknown, fallback: BudgetCategoryMeta[]): BudgetCategoryMeta[] {
  if (!Array.isArray(raw)) return fallback;
  return raw
    .filter(
      (c): c is Partial<BudgetCategoryMeta> =>
        Boolean(c) && typeof c === 'object' && typeof (c as BudgetCategoryMeta).id === 'string' && typeof (c as BudgetCategoryMeta).label === 'string'
    )
    .map((c, idx) => {
      const defaultMatch = BUDGET_CATEGORIES.find((d) => d.id === c.id);
      return {
        id: clampStr(c.id!, 60) || `cat-${idx + 1}`,
        order: idx + 1,
        label: clampStr(c.label!, 60) || `Kategori ${idx + 1}`,
        defaultSubItems: Array.isArray(c.defaultSubItems)
          ? c.defaultSubItems.filter((s): s is string => typeof s === 'string')
          : defaultMatch
          ? [...defaultMatch.defaultSubItems]
          : [],
      };
    });
}

function parseSeserahanCategories(
  raw: unknown,
  fallback: SeserahanCategoryMeta[]
): SeserahanCategoryMeta[] {
  if (!Array.isArray(raw)) return fallback;
  return raw
    .filter(
      (c): c is Partial<SeserahanCategoryMeta> =>
        Boolean(c) && typeof c === 'object' && typeof (c as SeserahanCategoryMeta).id === 'string' && typeof (c as SeserahanCategoryMeta).label === 'string'
    )
    .map((c, idx) => ({
      id: clampStr(c.id!, 60) || `sr-cat-${idx + 1}`,
      order: idx + 1,
      label: clampStr(c.label!, 60) || `Kategori ${idx + 1}`,
    }));
}

function parseStringArray(raw: unknown, fallback: string[], maxLen = 80): string[] {
  if (!Array.isArray(raw)) return fallback;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = clampStr(item, maxLen);
    if (!cleaned || seen.has(cleaned.toLowerCase())) continue;
    seen.add(cleaned.toLowerCase());
    result.push(cleaned);
  }
  return result;
}

type PlannerOptionGroup =
  | 'budgetCategory'
  | 'seserahanCategory'
  | 'timelinePhase'
  | 'taskCategory'
  | 'guestRelation';

interface CloudPlannerOptionDoc {
  id: string;
  group: PlannerOptionGroup;
  key: string;
  label: string;
  order: number;
}

function buildPlannerOptionDocs(
  uid: string,
  state: PlannerState
): Array<{ id: string; data: Record<string, unknown> }> {
  const docs: Array<{ id: string; data: Record<string, unknown> }> = [];
  const pushDoc = (group: PlannerOptionGroup, idx: number, key: string, label: string) => {
    const safeOrder = Math.max(1, Math.min(100, idx + 1));
    docs.push({
      id: `${group}_${safeOrder}`,
      data: {
        workspaceId: SHARED_WORKSPACE_ID,
        group,
        key: clampStr(key, 80) || `opt-${safeOrder}`,
        label: clampStr(label, 80) || `Opsi ${safeOrder}`,
        order: safeOrder,
        createdBy: uid,
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  };

  state.budgetCategories.forEach((c, idx) => pushDoc('budgetCategory', idx, c.id, c.label));
  state.seserahanCategories.forEach((c, idx) => pushDoc('seserahanCategory', idx, c.id, c.label));
  state.timelinePhases.forEach((p, idx) => pushDoc('timelinePhase', idx, p, p));
  state.taskCategories.forEach((t, idx) => pushDoc('taskCategory', idx, t, t));
  state.guestRelations.forEach((r, idx) => pushDoc('guestRelation', idx, r, r));
  return docs;
}

function parseNotificationRecipients(raw: unknown): NotificationRecipient[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const list: NotificationRecipient[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Partial<NotificationRecipient>;
    const email = normalizeEmail(typeof r.email === 'string' ? r.email : '');
    if (!isValidRecipientEmail(email) || seen.has(email)) continue;
    seen.add(email);
    const role: NotificationRecipientRole =
      r.role === 'Utama' || r.role === 'Pasangan' || r.role === 'Tambahan' ? r.role : 'Tambahan';
    list.push({
      id: typeof r.id === 'string' && r.id.trim() ? clampStr(r.id, 128) : generateId('rcp'),
      email,
      label: clampStr(typeof r.label === 'string' ? r.label : '', 80),
      role,
      active: r.active !== false,
    });
  }
  return list.slice(0, MAX_NOTIFICATION_RECIPIENTS);
}

function parsePlannerState(raw: string | null, fallbackFactory: () => PlannerState): PlannerState {
  try {
    if (!raw) return fallbackFactory();
    const parsed = JSON.parse(raw) as Partial<PlannerState>;
    const base = createInitialPlannerState();
    return {
      profile: {
        ...base.profile,
        ...(parsed.profile ?? {}),
      },
      budgetCategories: parseBudgetCategories(parsed.budgetCategories, base.budgetCategories),
      seserahanCategories: parseSeserahanCategories(
        parsed.seserahanCategories,
        base.seserahanCategories
      ),
      timelinePhases: parseStringArray(parsed.timelinePhases, base.timelinePhases, 80),
      taskCategories: parseStringArray(parsed.taskCategories, base.taskCategories, 60),
      guestRelations: parseStringArray(parsed.guestRelations, base.guestRelations, 60),
      budgetItems: Array.isArray(parsed.budgetItems) ? parsed.budgetItems : [],
      seserahanItems: Array.isArray(parsed.seserahanItems) ? parsed.seserahanItems : [],
      guests: Array.isArray(parsed.guests) ? parsed.guests : [],
      kuaRequirements: Array.isArray(parsed.kuaRequirements)
        ? parsed.kuaRequirements
        : base.kuaRequirements,
      kuaWorkflowSteps: Array.isArray(parsed.kuaWorkflowSteps)
        ? parsed.kuaWorkflowSteps
        : base.kuaWorkflowSteps,
      vendors: Array.isArray(parsed.vendors) ? parsed.vendors : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      timelineEvents: Array.isArray(parsed.timelineEvents) ? parsed.timelineEvents : [],
      maharItems: Array.isArray(parsed.maharItems) ? parsed.maharItems : [],
      notificationRecipients: parseNotificationRecipients(parsed.notificationRecipients),
    };
  } catch {
    return fallbackFactory();
  }
}

function loadInitialWorkspace(): WorkspaceSnapshot {
  try {
    const rawMode = window.localStorage.getItem(WORKSPACE_MODE_KEY);
    const mode: WorkspaceMode = rawMode === 'template' ? 'template' : 'user';
    const userState = parsePlannerState(
      window.localStorage.getItem(LOCAL_STORAGE_KEY),
      createInitialPlannerState
    );
    const templateState = parsePlannerState(
      window.localStorage.getItem(TEMPLATE_STORAGE_KEY),
      createReferenceExampleState
    );
    return { mode, userState, templateState };
  } catch {
    return {
      mode: 'user',
      userState: createInitialPlannerState(),
      templateState: createReferenceExampleState(),
    };
  }
}

export interface PlannerContextValue {
  state: PlannerState;
  workspaceMode: WorkspaceMode;
  isTemplateMode: boolean;
  hasUserData: boolean;
  user: User | null;
  accessStatus: AccessStatus;
  allowedEmails: string[];
  syncError: string | null;
  toastMessage: string | null;
  clearToast: () => void;
  showToast: (msg: string) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updateProfile: (patch: Partial<WeddingProfile>) => Promise<void>;

  addBudgetCategory: (
    label: string
  ) => Promise<{ ok: boolean; error?: string; added?: BudgetCategoryMeta }>;
  deleteBudgetCategory: (categoryId: string) => Promise<void>;

  addSeserahanCategory: (
    label: string
  ) => Promise<{ ok: boolean; error?: string; added?: SeserahanCategoryMeta }>;
  deleteSeserahanCategory: (categoryId: string) => Promise<void>;

  addTimelinePhase: (label: string) => Promise<{ ok: boolean; error?: string; added?: string }>;
  deleteTimelinePhase: (phase: string) => Promise<void>;

  addTaskCategory: (label: string) => Promise<{ ok: boolean; error?: string; added?: string }>;
  deleteTaskCategory: (category: string) => Promise<void>;

  addGuestRelation: (label: string) => Promise<{ ok: boolean; error?: string; added?: string }>;
  deleteGuestRelation: (relation: string) => Promise<void>;

  addBudgetItem: (item: Omit<BudgetItem, 'id'>) => Promise<BudgetItem>;
  updateBudgetItem: (id: string, patch: Partial<Omit<BudgetItem, 'id'>>) => Promise<void>;
  deleteBudgetItem: (id: string) => Promise<void>;

  addSeserahanItem: (item: Omit<SeserahanItem, 'id'>) => Promise<SeserahanItem>;
  updateSeserahanItem: (id: string, patch: Partial<Omit<SeserahanItem, 'id'>>) => Promise<void>;
  deleteSeserahanItem: (id: string) => Promise<void>;

  addGuest: (item: Omit<GuestItem, 'id'>) => Promise<GuestItem>;
  updateGuest: (id: string, patch: Partial<Omit<GuestItem, 'id'>>) => Promise<void>;
  deleteGuest: (id: string) => Promise<void>;

  addKuaRequirement: (item: Omit<KuaRequirementItem, 'id'>) => Promise<KuaRequirementItem>;
  updateKuaRequirement: (id: string, patch: Partial<Omit<KuaRequirementItem, 'id'>>) => Promise<void>;
  deleteKuaRequirement: (id: string) => Promise<void>;
  addKuaWorkflowStep: (
    step: Omit<KuaWorkflowStep, 'id' | 'stepNumber'>
  ) => Promise<KuaWorkflowStep>;
  deleteKuaWorkflowStep: (id: string) => Promise<void>;
  toggleKuaWorkflowStep: (id: string) => Promise<void>;

  addVendor: (item: Omit<VendorItem, 'id'>) => Promise<VendorItem>;
  updateVendor: (id: string, patch: Partial<Omit<VendorItem, 'id'>>) => Promise<void>;
  deleteVendor: (id: string) => Promise<void>;
  syncVendorToBudget: (vendor: VendorItem) => Promise<void>;

  addTask: (item: Omit<ChecklistTask, 'id'>) => Promise<ChecklistTask>;
  updateTask: (id: string, patch: Partial<Omit<ChecklistTask, 'id'>>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;

  addTimelineEvent: (item: Omit<TimelineEvent, 'id'>) => Promise<TimelineEvent>;
  updateTimelineEvent: (id: string, patch: Partial<Omit<TimelineEvent, 'id'>>) => Promise<void>;
  deleteTimelineEvent: (id: string) => Promise<void>;

  addMaharItem: (item: Omit<MaharItem, 'id'>) => Promise<MaharItem>;
  updateMaharItem: (id: string, patch: Partial<Omit<MaharItem, 'id'>>) => Promise<void>;
  deleteMaharItem: (id: string) => Promise<void>;

  addNotificationRecipient: (input: {
    email: string;
    label: string;
    role: NotificationRecipientRole;
  }) => Promise<{ ok: boolean; error?: string; added?: NotificationRecipient }>;
  toggleNotificationRecipient: (id: string) => Promise<void>;
  deleteNotificationRecipient: (id: string) => Promise<void>;
  sendTestNotificationEmail: (kind?: TestEmailKind) => Promise<TestEmailResult>;

  enableTemplateMode: () => void;
  switchToUserProfile: () => Promise<void>;
  resetPlannerData: () => Promise<void>;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
}

const PlannerContext = createContext<PlannerContextValue | null>(null);

export const PlannerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>(() => loadInitialWorkspace());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const allowedEmails = useMemo(() => getConfiguredAllowedEmails(), []);
  const devPreviewOverride = useMemo(() => getDevPreviewAuthOverride(), []);
  const workspaceRef = useRef<WorkspaceSnapshot>(workspace);
  const state = getActivePlannerState(workspace);
  const stateRef = useRef<PlannerState>(state);
  const toastTimerRef = useRef<number | null>(null);

  const canWriteCloud = useCallback((): string | null => {
    const currentUser = auth.currentUser;
    if (!currentUser) return null;
    if (!isEmailAllowed(currentUser.email, currentUser.emailVerified, allowedEmails)) return null;
    return currentUser.uid;
  }, [allowedEmails]);

  const setState = useCallback((updater: PlannerState | ((prev: PlannerState) => PlannerState)) => {
    setWorkspace((prevWs) => {
      const nextWs =
        typeof updater === 'function'
          ? applyStateUpdateToWorkspace(prevWs, updater)
          : applyStateUpdateToWorkspace(prevWs, () => updater);
      workspaceRef.current = nextWs;
      stateRef.current = getActivePlannerState(nextWs);
      return nextWs;
    });
  }, []);

  useEffect(() => {
    workspaceRef.current = workspace;
    stateRef.current = getActivePlannerState(workspace);
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(workspace.userState));
      window.localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(workspace.templateState));
      window.localStorage.setItem(WORKSPACE_MODE_KEY, workspace.mode);
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }, [workspace]);

  const clearToast = useCallback(() => {
    setToastMessage(null);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  const ensureCloudWorkspace = useCallback(
    async (
      uid: string,
      profile: WeddingProfile,
      options?: { optionsInitialized?: boolean; migratedFromUid?: string }
    ) => {
      const wsRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID);
      const snap = await getDoc(wsRef);
      const baseFields: Record<string, unknown> = {
        groomName: clampStr(profile.groomName, 120),
        brideName: clampStr(profile.brideName, 120),
        weddingDate: clampIsoDate(profile.weddingDate),
        weddingBudget: clampNum(profile.weddingBudget),
        seserahanBudget: clampNum(profile.seserahanBudget),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      };
      if (!snap.exists()) {
        const createPayload: Record<string, unknown> = {
          workspaceId: SHARED_WORKSPACE_ID,
          ...baseFields,
          optionsInitialized: options?.optionsInitialized ?? true,
          createdBy: uid,
          createdAt: serverTimestamp(),
        };
        if (options?.migratedFromUid) {
          createPayload.migratedFromUid = clampStr(options.migratedFromUid, 128);
        }
        await setDoc(wsRef, createPayload);
      } else {
        const updatePayload: Record<string, unknown> = { ...baseFields };
        if (options?.optionsInitialized !== undefined) {
          updatePayload.optionsInitialized = options.optionsInitialized;
        }
        await updateDoc(wsRef, updatePayload);
      }
    },
    []
  );

  const syncPlannerOptionsToCloud = useCallback(
    async (nextState: PlannerState) => {
      if (workspaceRef.current.mode === 'template') return;
      const uid = canWriteCloud();
      if (!uid) return;
      const colPath = `workspaces/${SHARED_WORKSPACE_ID}/plannerOptions`;
      try {
        await ensureCloudWorkspace(uid, nextState.profile, { optionsInitialized: true });
        const existingSnap = await getDocs(
          query(
            collection(db, colPath),
            where('workspaceId', '==', SHARED_WORKSPACE_ID),
            limit(500)
          )
        );
        if (existingSnap.docs.length > 0) {
          const deleteBatch = writeBatch(db);
          existingSnap.docs.forEach((d) => deleteBatch.delete(d.ref));
          await deleteBatch.commit();
        }
        const optionDocs = buildPlannerOptionDocs(uid, nextState);
        if (optionDocs.length > 0) {
          const createBatch = writeBatch(db);
          optionDocs.forEach((entry) => {
            createBatch.set(doc(db, colPath, entry.id), entry.data);
          });
          await createBatch.commit();
        }
      } catch (err) {
        setSyncError('Gagal menyinkronkan pengaturan kategori ke cloud.');
        try {
          handleFirestoreError(err, OperationType.WRITE, colPath);
        } catch {
          return;
        }
      }
    },
    [canWriteCloud, ensureCloudWorkspace]
  );

  const pushFullStateToCloud = useCallback(
    async (uid: string, nextState: PlannerState, migratedFromUid?: string) => {
      setSyncError(null);
      try {
        await ensureCloudWorkspace(uid, nextState.profile, {
          optionsInitialized: true,
          migratedFromUid,
        });

        const recipients = parseNotificationRecipients(nextState.notificationRecipients);

        const collectionPairs: Array<{
          name: string;
          docs: Array<{ id: string; data: Record<string, unknown> }>;
        }> = [
          {
            name: 'plannerOptions',
            docs: buildPlannerOptionDocs(uid, nextState),
          },
          {
            name: 'budgetItems',
            docs: nextState.budgetItems.map((i) => ({
              id: i.id,
              data: {
                workspaceId: SHARED_WORKSPACE_ID,
                categoryId: i.categoryId,
                name: clampStr(i.name, 160) || 'Item',
                status: i.status,
                budget: clampNum(i.budget),
                realisasi: clampNum(i.realisasi),
                dpLunas: clampNum(i.dpLunas),
                deadline: clampIsoDate(i.deadline),
                notes: clampStr(i.notes, 500),
                ...(i.vendorId ? { vendorId: clampStr(i.vendorId, 128) } : {}),
                createdBy: uid,
                updatedBy: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
            })),
          },
          {
            name: 'seserahanItems',
            docs: nextState.seserahanItems.map((i) => ({
              id: i.id,
              data: {
                workspaceId: SHARED_WORKSPACE_ID,
                categoryId: i.categoryId,
                barang: clampStr(i.barang, 160) || 'Barang',
                brand: clampStr(i.brand, 120),
                anggaran: clampNum(i.anggaran),
                realisasi: clampNum(i.realisasi),
                status: i.status,
                keterangan: clampStr(i.keterangan, 500),
                createdBy: uid,
                updatedBy: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
            })),
          },
          {
            name: 'guests',
            docs: nextState.guests.map((g) => ({
              id: g.id,
              data: {
                workspaceId: SHARED_WORKSPACE_ID,
                nama: clampStr(g.nama, 160) || 'Tamu',
                tamuDari: g.tamuDari,
                hubungan: g.hubungan,
                jenisUndangan: g.jenisUndangan,
                jumlahTamu: Math.max(1, Math.min(50, Math.round(g.jumlahTamu || 1))),
                status: g.status,
                rsvpStatus: g.rsvpStatus,
                keterangan: clampStr(g.keterangan, 300),
                createdBy: uid,
                updatedBy: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
            })),
          },
          {
            name: 'kuaRequirements',
            docs: nextState.kuaRequirements.map((r) => ({
              id: r.id,
              data: {
                workspaceId: SHARED_WORKSPACE_ID,
                side: r.side,
                order: Math.max(1, Math.min(100, Math.round(r.order))),
                label: clampStr(r.label, 200) || 'Persyaratan',
                price: clampNum(r.price),
                done: Boolean(r.done),
                createdBy: uid,
                updatedBy: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
            })),
          },
          {
            name: 'kuaWorkflowSteps',
            docs: nextState.kuaWorkflowSteps.map((s) => ({
              id: s.id,
              data: {
                workspaceId: SHARED_WORKSPACE_ID,
                side: s.side,
                stepNumber: Math.max(1, Math.min(100, Math.round(s.stepNumber))),
                title: clampStr(s.title, 240) || 'Langkah',
                note: clampStr(s.note, 300),
                done: Boolean(s.done),
                createdBy: uid,
                updatedBy: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
            })),
          },
          {
            name: 'vendors',
            docs: nextState.vendors.map((v) => ({
              id: v.id,
              data: {
                workspaceId: SHARED_WORKSPACE_ID,
                name: clampStr(v.name, 160) || 'Vendor',
                categoryId: v.categoryId,
                contact: clampStr(v.contact, 120),
                packageDesc: clampStr(v.packageDesc, 500),
                estimatedPrice: clampNum(v.estimatedPrice),
                agreedPrice: clampNum(v.agreedPrice),
                deposit: clampNum(v.deposit),
                paymentDeadline: clampIsoDate(v.paymentDeadline ?? ''),
                dealStatus: v.dealStatus,
                notes: clampStr(v.notes, 500),
                createdBy: uid,
                updatedBy: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
            })),
          },
          {
            name: 'tasks',
            docs: nextState.tasks.map((t) => ({
              id: t.id,
              data: {
                workspaceId: SHARED_WORKSPACE_ID,
                title: clampStr(t.title, 200) || 'Tugas',
                category: clampStr(t.category, 60) || 'Umum',
                priority: t.priority,
                dueDate: clampIsoDate(t.dueDate),
                pic: t.pic,
                completed: Boolean(t.completed),
                notes: clampStr(t.notes, 400),
                createdBy: uid,
                updatedBy: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
            })),
          },
          {
            name: 'timelineEvents',
            docs: nextState.timelineEvents.map((e) => ({
              id: e.id,
              data: {
                workspaceId: SHARED_WORKSPACE_ID,
                title: clampStr(e.title, 200) || 'Agenda',
                phase: e.phase,
                date: clampIsoDate(e.date),
                pic: e.pic,
                completed: Boolean(e.completed),
                notes: clampStr(e.notes, 400),
                createdBy: uid,
                updatedBy: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
            })),
          },
          {
            name: 'maharItems',
            docs: nextState.maharItems.map((m) => ({
              id: m.id,
              data: {
                workspaceId: SHARED_WORKSPACE_ID,
                namaBarang: clampStr(m.namaBarang, 160) || 'Mahar',
                spesifikasi: clampStr(m.spesifikasi, 240),
                anggaran: clampNum(m.anggaran),
                realisasi: clampNum(m.realisasi),
                status: m.status,
                keterangan: clampStr(m.keterangan, 400),
                createdBy: uid,
                updatedBy: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
            })),
          },
          {
            name: 'notificationRecipients',
            docs: recipients.map((r) => ({
              id: r.id,
              data: {
                workspaceId: SHARED_WORKSPACE_ID,
                email: normalizeEmail(r.email),
                label: clampStr(r.label, 80),
                role: r.role,
                active: Boolean(r.active),
                createdBy: uid,
                updatedBy: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
            })),
          },
        ];

        for (const col of collectionPairs) {
          const colPath = `workspaces/${SHARED_WORKSPACE_ID}/${col.name}`;
          const existingSnap = await getDocs(
            query(
              collection(db, colPath),
              where('workspaceId', '==', SHARED_WORKSPACE_ID),
              limit(500)
            )
          );
          if (existingSnap.docs.length > 0) {
            const deleteBatch = writeBatch(db);
            existingSnap.docs.forEach((d) => deleteBatch.delete(d.ref));
            await deleteBatch.commit();
          }
          if (col.docs.length > 0) {
            const createBatch = writeBatch(db);
            col.docs.forEach((entry) => {
              createBatch.set(doc(db, colPath, entry.id), entry.data);
            });
            await createBatch.commit();
          }
        }
      } catch (err) {
        setSyncError('Sinkronisasi cloud tertunda. Perubahan tetap aman tersimpan secara lokal.');
        try {
          handleFirestoreError(err, OperationType.WRITE, `workspaces/${SHARED_WORKSPACE_ID}`);
        } catch {
          return;
        }
      }
    },
    [ensureCloudWorkspace]
  );

  const buildPlannerStateFromDocs = useCallback(
    (
      pData: Record<string, unknown>,
      docs: {
        plannerOptions: CloudPlannerOptionDoc[];
        budgetItems: BudgetItem[];
        seserahanItems: SeserahanItem[];
        guests: GuestItem[];
        kuaRequirements: KuaRequirementItem[];
        kuaWorkflowSteps: KuaWorkflowStep[];
        vendors: VendorItem[];
        tasks: ChecklistTask[];
        timelineEvents: TimelineEvent[];
        maharItems: MaharItem[];
        notificationRecipients: NotificationRecipient[];
      }
    ): PlannerState => {
      const hasOptions = Boolean(pData.optionsInitialized) || docs.plannerOptions.length > 0;
      const sortedByGroup = (group: PlannerOptionGroup) =>
        docs.plannerOptions
          .filter((o) => o.group === group)
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

      const cloudBudgetCategories: BudgetCategoryMeta[] = hasOptions
        ? sortedByGroup('budgetCategory').map((o, idx) => {
            const defMatch = BUDGET_CATEGORIES.find((d) => d.id === o.key);
            return {
              id: o.key,
              order: idx + 1,
              label: o.label,
              defaultSubItems: defMatch ? [...defMatch.defaultSubItems] : [],
            };
          })
        : createDefaultBudgetCategories();

      const cloudSeserahanCategories: SeserahanCategoryMeta[] = hasOptions
        ? sortedByGroup('seserahanCategory').map((o, idx) => ({
            id: o.key,
            order: idx + 1,
            label: o.label,
          }))
        : createDefaultSeserahanCategories();

      const cloudTimelinePhases: string[] = hasOptions
        ? sortedByGroup('timelinePhase').map((o) => o.label)
        : createDefaultTimelinePhases();

      const cloudTaskCategories: string[] = hasOptions
        ? sortedByGroup('taskCategory').map((o) => o.label)
        : createDefaultTaskCategories();

      const cloudGuestRelations: string[] = hasOptions
        ? sortedByGroup('guestRelation').map((o) => o.label)
        : createDefaultGuestRelations();

      return {
        profile: {
          groomName: String(pData.groomName ?? ''),
          brideName: String(pData.brideName ?? ''),
          weddingDate: String(pData.weddingDate ?? ''),
          weddingBudget: Number(pData.weddingBudget ?? 0),
          seserahanBudget: Number(pData.seserahanBudget ?? 0),
        },
        budgetCategories: cloudBudgetCategories,
        seserahanCategories: cloudSeserahanCategories,
        timelinePhases: cloudTimelinePhases,
        taskCategories: cloudTaskCategories,
        guestRelations: cloudGuestRelations,
        budgetItems: docs.budgetItems,
        seserahanItems: docs.seserahanItems,
        guests: docs.guests,
        kuaRequirements:
          hasOptions || docs.kuaRequirements.length > 0
            ? docs.kuaRequirements.sort((a, b) => a.order - b.order)
            : createDefaultKuaRequirements(),
        kuaWorkflowSteps:
          hasOptions || docs.kuaWorkflowSteps.length > 0
            ? docs.kuaWorkflowSteps.sort((a, b) => a.stepNumber - b.stepNumber)
            : createDefaultKuaWorkflowSteps(),
        vendors: docs.vendors,
        tasks: docs.tasks,
        timelineEvents: docs.timelineEvents,
        maharItems: docs.maharItems,
        notificationRecipients: parseNotificationRecipients(docs.notificationRecipients),
      };
    },
    []
  );

  const loadFromCloud = useCallback(
    async (firebaseUser: User) => {
      const uid = firebaseUser.uid;
      if (!isEmailAllowed(firebaseUser.email, firebaseUser.emailVerified, allowedEmails)) {
        return;
      }
      setSyncError(null);
      try {
        const wsRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID);
        const wsSnap = await getDoc(wsRef);

        if (!wsSnap.exists()) {
          // Zero-data-loss one-time migration: check legacy /users/{uid} before initializing shared workspace
          let seedState: PlannerState = workspaceRef.current.userState;
          let migratedFromUid: string | undefined;

          try {
            const legacyProfileSnap = await getDoc(doc(db, 'users', uid));
            if (legacyProfileSnap.exists()) {
              const legacyData = legacyProfileSnap.data();
              const fetchLegacySub = async <T,>(subName: string): Promise<T[]> => {
                const path = `users/${uid}/${subName}`;
                const snap = await getDocs(
                  query(collection(db, path), where('ownerId', '==', uid), limit(500))
                );
                return snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
              };

              const [
                plannerOptions,
                budgetItems,
                seserahanItems,
                guests,
                kuaRequirements,
                kuaWorkflowSteps,
                vendors,
                tasks,
                timelineEvents,
                maharItems,
              ] = await Promise.all([
                fetchLegacySub<CloudPlannerOptionDoc>('plannerOptions'),
                fetchLegacySub<BudgetItem>('budgetItems'),
                fetchLegacySub<SeserahanItem>('seserahanItems'),
                fetchLegacySub<GuestItem>('guests'),
                fetchLegacySub<KuaRequirementItem>('kuaRequirements'),
                fetchLegacySub<KuaWorkflowStep>('kuaWorkflowSteps'),
                fetchLegacySub<VendorItem>('vendors'),
                fetchLegacySub<ChecklistTask>('tasks'),
                fetchLegacySub<TimelineEvent>('timelineEvents'),
                fetchLegacySub<MaharItem>('maharItems'),
              ]);

              seedState = buildPlannerStateFromDocs(legacyData, {
                plannerOptions,
                budgetItems,
                seserahanItems,
                guests,
                kuaRequirements,
                kuaWorkflowSteps,
                vendors,
                tasks,
                timelineEvents,
                maharItems,
                notificationRecipients: [],
              });
              migratedFromUid = uid;
            }
          } catch {
            // Legacy doc absent or inaccessible; fall back safely to current local userState
          }

          const existingRecipients = parseNotificationRecipients(seedState.notificationRecipients);
          const userEmail = normalizeEmail(firebaseUser.email);
          const initialRecipients =
            existingRecipients.length > 0
              ? existingRecipients
              : isValidRecipientEmail(userEmail)
              ? [
                  {
                    id: generateId('rcp'),
                    email: userEmail,
                    label: clampStr(firebaseUser.displayName ?? 'Akun Utama', 80),
                    role: 'Utama' as const,
                    active: true,
                  },
                ]
              : [];

          const preparedState: PlannerState = {
            ...seedState,
            notificationRecipients: initialRecipients,
          };

          setWorkspace((prevWs) => {
            const nextWs: WorkspaceSnapshot = {
              ...prevWs,
              userState: preparedState,
            };
            workspaceRef.current = nextWs;
            stateRef.current = getActivePlannerState(nextWs);
            return nextWs;
          });

          await pushFullStateToCloud(uid, preparedState, migratedFromUid);
          if (migratedFromUid) {
            showToast('Data lama Anda berhasil dipindahkan ke ruang bersama pasangan.');
          }
          return;
        }

        const pData = wsSnap.data();
        const fetchSub = async <T,>(subName: string): Promise<T[]> => {
          const path = `workspaces/${SHARED_WORKSPACE_ID}/${subName}`;
          try {
            const snap = await getDocs(
              query(
                collection(db, path),
                where('workspaceId', '==', SHARED_WORKSPACE_ID),
                limit(500)
              )
            );
            return snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
          } catch (err) {
            handleFirestoreError(err, OperationType.LIST, path);
          }
        };

        const [
          plannerOptions,
          budgetItems,
          seserahanItems,
          guests,
          kuaRequirements,
          kuaWorkflowSteps,
          vendors,
          tasks,
          timelineEvents,
          maharItems,
          notificationRecipients,
        ] = await Promise.all([
          fetchSub<CloudPlannerOptionDoc>('plannerOptions'),
          fetchSub<BudgetItem>('budgetItems'),
          fetchSub<SeserahanItem>('seserahanItems'),
          fetchSub<GuestItem>('guests'),
          fetchSub<KuaRequirementItem>('kuaRequirements'),
          fetchSub<KuaWorkflowStep>('kuaWorkflowSteps'),
          fetchSub<VendorItem>('vendors'),
          fetchSub<ChecklistTask>('tasks'),
          fetchSub<TimelineEvent>('timelineEvents'),
          fetchSub<MaharItem>('maharItems'),
          fetchSub<NotificationRecipient>('notificationRecipients'),
        ]);

        const cloudState = buildPlannerStateFromDocs(pData, {
          plannerOptions,
          budgetItems,
          seserahanItems,
          guests,
          kuaRequirements,
          kuaWorkflowSteps,
          vendors,
          tasks,
          timelineEvents,
          maharItems,
          notificationRecipients,
        });

        setWorkspace((prevWs) => {
          const nextWs: WorkspaceSnapshot = {
            ...prevWs,
            userState: cloudState,
          };
          workspaceRef.current = nextWs;
          stateRef.current = getActivePlannerState(nextWs);
          return nextWs;
        });
      } catch (err) {
        setSyncError('Tidak dapat memuat data cloud bersama. Pastikan aturan Firestore sudah sesuai.');
        try {
          handleFirestoreError(err, OperationType.GET, `workspaces/${SHARED_WORKSPACE_ID}`);
        } catch {
          return;
        }
      }
    },
    [allowedEmails, buildPlannerStateFromDocs, pushFullStateToCloud, showToast]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (
        firebaseUser &&
        isEmailAllowed(firebaseUser.email, firebaseUser.emailVerified, allowedEmails)
      ) {
        void loadFromCloud(firebaseUser);
      }
    });
    return unsub;
  }, [allowedEmails, loadFromCloud]);

  const accessStatus: AccessStatus = useMemo(() => {
    if (devPreviewOverride === 'allowed') return 'authorized';
    if (devPreviewOverride === 'denied') return 'unauthorized';
    if (!authReady) return 'loading';
    if (!user) return 'unauthenticated';
    return isEmailAllowed(user.email, user.emailVerified, allowedEmails)
      ? 'authorized'
      : 'unauthorized';
  }, [allowedEmails, authReady, devPreviewOverride, user]);

  const signInWithGoogle = useCallback(async () => {
    try {
      setSyncError(null);
      const cred = await signInWithPopup(auth, googleProvider);
      if (isEmailAllowed(cred.user.email, cred.user.emailVerified, allowedEmails)) {
        showToast('Berhasil masuk dengan Google. Data bersama disinkronkan.');
      }
    } catch {
      setSyncError('Gagal masuk dengan Google. Pastikan popup tidak diblokir browser.');
    }
  }, [allowedEmails, showToast]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setSyncError(null);
    showToast('Berhasil keluar dari akun Google.');
  }, [showToast]);

  const syncSubDocCreate = useCallback(
    async (subName: string, id: string, data: Record<string, unknown>) => {
      if (workspaceRef.current.mode === 'template') return;
      const uid = canWriteCloud();
      if (!uid) return;
      const path = `workspaces/${SHARED_WORKSPACE_ID}/${subName}/${id}`;
      try {
        await ensureCloudWorkspace(uid, workspaceRef.current.userState.profile);
        await setDoc(doc(db, `workspaces/${SHARED_WORKSPACE_ID}/${subName}`, id), {
          ...data,
          workspaceId: SHARED_WORKSPACE_ID,
          createdBy: uid,
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        setSyncError('Gagal menyinkronkan item baru ke cloud.');
        try {
          handleFirestoreError(err, OperationType.CREATE, path);
        } catch {
          return;
        }
      }
    },
    [canWriteCloud, ensureCloudWorkspace]
  );

  const syncSubDocUpdate = useCallback(
    async (subName: string, id: string, data: Record<string, unknown>) => {
      if (workspaceRef.current.mode === 'template') return;
      const uid = canWriteCloud();
      if (!uid) return;
      const safeData = { ...data };
      delete safeData.lastNotifiedDate;
      const path = `workspaces/${SHARED_WORKSPACE_ID}/${subName}/${id}`;
      try {
        await updateDoc(doc(db, `workspaces/${SHARED_WORKSPACE_ID}/${subName}`, id), {
          ...safeData,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        setSyncError('Gagal memperbarui item di cloud.');
        try {
          handleFirestoreError(err, OperationType.UPDATE, path);
        } catch {
          return;
        }
      }
    },
    [canWriteCloud]
  );

  const syncSubDocDelete = useCallback(
    async (subName: string, id: string) => {
      if (workspaceRef.current.mode === 'template') return;
      const uid = canWriteCloud();
      if (!uid) return;
      const path = `workspaces/${SHARED_WORKSPACE_ID}/${subName}/${id}`;
      try {
        await deleteDoc(doc(db, `workspaces/${SHARED_WORKSPACE_ID}/${subName}`, id));
      } catch (err) {
        setSyncError('Gagal menghapus item di cloud.');
        try {
          handleFirestoreError(err, OperationType.DELETE, path);
        } catch {
          return;
        }
      }
    },
    [canWriteCloud]
  );

  const updateProfile = useCallback(
    async (patch: Partial<WeddingProfile>) => {
      const nextProfile: WeddingProfile = {
        ...stateRef.current.profile,
        ...patch,
        groomName: clampStr(patch.groomName ?? stateRef.current.profile.groomName, 120),
        brideName: clampStr(patch.brideName ?? stateRef.current.profile.brideName, 120),
        weddingDate: clampIsoDate(patch.weddingDate ?? stateRef.current.profile.weddingDate),
        weddingBudget: clampNum(patch.weddingBudget ?? stateRef.current.profile.weddingBudget),
        seserahanBudget: clampNum(
          patch.seserahanBudget ?? stateRef.current.profile.seserahanBudget
        ),
      };
      setState((prev) => ({ ...prev, profile: nextProfile }));
      if (workspaceRef.current.mode === 'template') return;
      const uid = canWriteCloud();
      if (uid) {
        try {
          await ensureCloudWorkspace(uid, nextProfile);
        } catch (err) {
          setSyncError('Gagal menyimpan profil ke cloud.');
          try {
            handleFirestoreError(err, OperationType.UPDATE, `workspaces/${SHARED_WORKSPACE_ID}`);
          } catch {
            return;
          }
        }
      }
    },
    [canWriteCloud, ensureCloudWorkspace, setState]
  );

  const addBudgetCategory = useCallback(
    async (label: string) => {
      const current = stateRef.current;
      const res = addBudgetCategoryMeta(current.budgetCategories, label);
      if (!res.added) {
        return { ok: false, error: res.error };
      }
      const nextState: PlannerState = {
        ...current,
        budgetCategories: res.categories,
      };
      setState(nextState);
      await syncPlannerOptionsToCloud(nextState);
      return { ok: true, added: res.added };
    },
    [setState, syncPlannerOptionsToCloud]
  );

  const deleteBudgetCategory = useCallback(
    async (categoryId: string) => {
      const current = stateRef.current;
      const res = removeBudgetCategoryAndItems(
        current.budgetCategories,
        current.budgetItems,
        current.vendors,
        categoryId
      );
      const nextState: PlannerState = {
        ...current,
        budgetCategories: res.categories,
        budgetItems: res.budgetItems,
      };
      setState(nextState);
      await syncPlannerOptionsToCloud(nextState);
      for (const itemId of res.removedItemIds) {
        await syncSubDocDelete('budgetItems', itemId);
      }
    },
    [setState, syncPlannerOptionsToCloud, syncSubDocDelete]
  );

  const addSeserahanCategory = useCallback(
    async (label: string) => {
      const current = stateRef.current;
      const res = addSeserahanCategoryMeta(current.seserahanCategories, label);
      if (!res.added) {
        return { ok: false, error: res.error };
      }
      const nextState: PlannerState = {
        ...current,
        seserahanCategories: res.categories,
      };
      setState(nextState);
      await syncPlannerOptionsToCloud(nextState);
      return { ok: true, added: res.added };
    },
    [setState, syncPlannerOptionsToCloud]
  );

  const deleteSeserahanCategory = useCallback(
    async (categoryId: string) => {
      const current = stateRef.current;
      const res = removeSeserahanCategoryAndItems(
        current.seserahanCategories,
        current.seserahanItems,
        categoryId
      );
      const nextState: PlannerState = {
        ...current,
        seserahanCategories: res.categories,
        seserahanItems: res.seserahanItems,
      };
      setState(nextState);
      await syncPlannerOptionsToCloud(nextState);
      for (const itemId of res.removedItemIds) {
        await syncSubDocDelete('seserahanItems', itemId);
      }
    },
    [setState, syncPlannerOptionsToCloud, syncSubDocDelete]
  );

  const addTimelinePhase = useCallback(
    async (label: string) => {
      const current = stateRef.current;
      const res = addStringOption(
        current.timelinePhases,
        label,
        80,
        'Nama tahap jadwal wajib diisi.'
      );
      if (!res.added) {
        return { ok: false, error: res.error };
      }
      const nextState: PlannerState = {
        ...current,
        timelinePhases: res.options,
      };
      setState(nextState);
      await syncPlannerOptionsToCloud(nextState);
      return { ok: true, added: res.added };
    },
    [setState, syncPlannerOptionsToCloud]
  );

  const deleteTimelinePhase = useCallback(
    async (phase: string) => {
      const current = stateRef.current;
      const res = removeTimelinePhaseAndEvents(
        current.timelinePhases,
        current.timelineEvents,
        phase
      );
      const nextState: PlannerState = {
        ...current,
        timelinePhases: res.phases,
        timelineEvents: res.events,
      };
      setState(nextState);
      await syncPlannerOptionsToCloud(nextState);
      for (const evId of res.removedEventIds) {
        await syncSubDocDelete('timelineEvents', evId);
      }
    },
    [setState, syncPlannerOptionsToCloud, syncSubDocDelete]
  );

  const addTaskCategory = useCallback(
    async (label: string) => {
      const current = stateRef.current;
      const res = addStringOption(
        current.taskCategories,
        label,
        60,
        'Nama kategori tugas wajib diisi.'
      );
      if (!res.added) {
        return { ok: false, error: res.error };
      }
      const nextState: PlannerState = {
        ...current,
        taskCategories: res.options,
      };
      setState(nextState);
      await syncPlannerOptionsToCloud(nextState);
      return { ok: true, added: res.added };
    },
    [setState, syncPlannerOptionsToCloud]
  );

  const deleteTaskCategory = useCallback(
    async (category: string) => {
      const current = stateRef.current;
      const nextState: PlannerState = {
        ...current,
        taskCategories: removeStringOption(current.taskCategories, category),
      };
      setState(nextState);
      await syncPlannerOptionsToCloud(nextState);
    },
    [setState, syncPlannerOptionsToCloud]
  );

  const addGuestRelation = useCallback(
    async (label: string) => {
      const current = stateRef.current;
      const res = addStringOption(
        current.guestRelations,
        label,
        60,
        'Nama hubungan tamu wajib diisi.'
      );
      if (!res.added) {
        return { ok: false, error: res.error };
      }
      const nextState: PlannerState = {
        ...current,
        guestRelations: res.options,
      };
      setState(nextState);
      await syncPlannerOptionsToCloud(nextState);
      return { ok: true, added: res.added };
    },
    [setState, syncPlannerOptionsToCloud]
  );

  const deleteGuestRelation = useCallback(
    async (relation: string) => {
      const current = stateRef.current;
      const nextState: PlannerState = {
        ...current,
        guestRelations: removeStringOption(current.guestRelations, relation),
      };
      setState(nextState);
      await syncPlannerOptionsToCloud(nextState);
    },
    [setState, syncPlannerOptionsToCloud]
  );

  const addBudgetItem = useCallback(
    async (item: Omit<BudgetItem, 'id'>) => {
      const newItem: BudgetItem = {
        ...item,
        id: generateId('bg'),
        name: clampStr(item.name, 160),
        budget: clampNum(item.budget),
        realisasi: clampNum(item.realisasi),
        dpLunas: clampNum(item.dpLunas),
        deadline: clampIsoDate(item.deadline),
        notes: clampStr(item.notes, 500),
      };
      setState((prev) => ({ ...prev, budgetItems: [...prev.budgetItems, newItem] }));
      await syncSubDocCreate('budgetItems', newItem.id, {
        categoryId: newItem.categoryId,
        name: newItem.name,
        status: newItem.status,
        budget: newItem.budget,
        realisasi: newItem.realisasi,
        dpLunas: newItem.dpLunas,
        deadline: newItem.deadline,
        notes: newItem.notes,
        ...(newItem.vendorId ? { vendorId: newItem.vendorId } : {}),
      });
      return newItem;
    },
    [syncSubDocCreate]
  );

  const updateBudgetItem = useCallback(
    async (id: string, patch: Partial<Omit<BudgetItem, 'id'>>) => {
      const cleanPatch: Partial<Omit<BudgetItem, 'id'>> = { ...patch };
      if (cleanPatch.name !== undefined) cleanPatch.name = clampStr(cleanPatch.name, 160);
      if (cleanPatch.budget !== undefined) cleanPatch.budget = clampNum(cleanPatch.budget);
      if (cleanPatch.realisasi !== undefined) cleanPatch.realisasi = clampNum(cleanPatch.realisasi);
      if (cleanPatch.dpLunas !== undefined) cleanPatch.dpLunas = clampNum(cleanPatch.dpLunas);
      if (cleanPatch.deadline !== undefined) cleanPatch.deadline = clampIsoDate(cleanPatch.deadline);
      if (cleanPatch.notes !== undefined) cleanPatch.notes = clampStr(cleanPatch.notes, 500);

      setState((prev) => ({
        ...prev,
        budgetItems: prev.budgetItems.map((i) => (i.id === id ? { ...i, ...cleanPatch } : i)),
      }));
      await syncSubDocUpdate('budgetItems', id, cleanPatch as Record<string, unknown>);
    },
    [syncSubDocUpdate]
  );

  const deleteBudgetItem = useCallback(
    async (id: string) => {
      setState((prev) => ({
        ...prev,
        budgetItems: prev.budgetItems.filter((i) => i.id !== id),
      }));
      await syncSubDocDelete('budgetItems', id);
    },
    [syncSubDocDelete]
  );

  const addSeserahanItem = useCallback(
    async (item: Omit<SeserahanItem, 'id'>) => {
      const newItem: SeserahanItem = {
        ...item,
        id: generateId('sr'),
        barang: clampStr(item.barang, 160),
        brand: clampStr(item.brand, 120),
        anggaran: clampNum(item.anggaran),
        realisasi: clampNum(item.realisasi),
        keterangan: clampStr(item.keterangan, 500),
      };
      setState((prev) => ({ ...prev, seserahanItems: [...prev.seserahanItems, newItem] }));
      await syncSubDocCreate('seserahanItems', newItem.id, {
        categoryId: newItem.categoryId,
        barang: newItem.barang,
        brand: newItem.brand,
        anggaran: newItem.anggaran,
        realisasi: newItem.realisasi,
        status: newItem.status,
        keterangan: newItem.keterangan,
      });
      return newItem;
    },
    [syncSubDocCreate]
  );

  const updateSeserahanItem = useCallback(
    async (id: string, patch: Partial<Omit<SeserahanItem, 'id'>>) => {
      const cleanPatch: Partial<Omit<SeserahanItem, 'id'>> = { ...patch };
      if (cleanPatch.barang !== undefined) cleanPatch.barang = clampStr(cleanPatch.barang, 160);
      if (cleanPatch.brand !== undefined) cleanPatch.brand = clampStr(cleanPatch.brand, 120);
      if (cleanPatch.anggaran !== undefined) cleanPatch.anggaran = clampNum(cleanPatch.anggaran);
      if (cleanPatch.realisasi !== undefined) cleanPatch.realisasi = clampNum(cleanPatch.realisasi);
      if (cleanPatch.keterangan !== undefined)
        cleanPatch.keterangan = clampStr(cleanPatch.keterangan, 500);

      setState((prev) => ({
        ...prev,
        seserahanItems: prev.seserahanItems.map((i) => (i.id === id ? { ...i, ...cleanPatch } : i)),
      }));
      await syncSubDocUpdate('seserahanItems', id, cleanPatch as Record<string, unknown>);
    },
    [syncSubDocUpdate]
  );

  const deleteSeserahanItem = useCallback(
    async (id: string) => {
      setState((prev) => ({
        ...prev,
        seserahanItems: prev.seserahanItems.filter((i) => i.id !== id),
      }));
      await syncSubDocDelete('seserahanItems', id);
    },
    [syncSubDocDelete]
  );

  const addGuest = useCallback(
    async (item: Omit<GuestItem, 'id'>) => {
      const newItem: GuestItem = {
        ...item,
        id: generateId('gs'),
        nama: clampStr(item.nama, 160),
        jumlahTamu: Math.max(1, Math.min(50, Math.round(item.jumlahTamu || 1))),
        keterangan: clampStr(item.keterangan, 300),
      };
      setState((prev) => ({ ...prev, guests: [...prev.guests, newItem] }));
      await syncSubDocCreate('guests', newItem.id, {
        nama: newItem.nama,
        tamuDari: newItem.tamuDari,
        hubungan: newItem.hubungan,
        jenisUndangan: newItem.jenisUndangan,
        jumlahTamu: newItem.jumlahTamu,
        status: newItem.status,
        rsvpStatus: newItem.rsvpStatus,
        keterangan: newItem.keterangan,
      });
      return newItem;
    },
    [syncSubDocCreate]
  );

  const updateGuest = useCallback(
    async (id: string, patch: Partial<Omit<GuestItem, 'id'>>) => {
      const cleanPatch: Partial<Omit<GuestItem, 'id'>> = { ...patch };
      if (cleanPatch.nama !== undefined) cleanPatch.nama = clampStr(cleanPatch.nama, 160);
      if (cleanPatch.jumlahTamu !== undefined)
        cleanPatch.jumlahTamu = Math.max(1, Math.min(50, Math.round(cleanPatch.jumlahTamu || 1)));
      if (cleanPatch.keterangan !== undefined)
        cleanPatch.keterangan = clampStr(cleanPatch.keterangan, 300);

      setState((prev) => ({
        ...prev,
        guests: prev.guests.map((g) => (g.id === id ? { ...g, ...cleanPatch } : g)),
      }));
      await syncSubDocUpdate('guests', id, cleanPatch as Record<string, unknown>);
    },
    [syncSubDocUpdate]
  );

  const deleteGuest = useCallback(
    async (id: string) => {
      setState((prev) => ({
        ...prev,
        guests: prev.guests.filter((g) => g.id !== id),
      }));
      await syncSubDocDelete('guests', id);
    },
    [syncSubDocDelete]
  );

  const addKuaRequirement = useCallback(
    async (item: Omit<KuaRequirementItem, 'id'>) => {
      const newItem: KuaRequirementItem = {
        ...item,
        id: generateId('kua'),
        label: clampStr(item.label, 200),
        price: clampNum(item.price),
      };
      setState((prev) => ({ ...prev, kuaRequirements: [...prev.kuaRequirements, newItem] }));
      await syncSubDocCreate('kuaRequirements', newItem.id, {
        side: newItem.side,
        order: newItem.order,
        label: newItem.label,
        price: newItem.price,
        done: newItem.done,
      });
      return newItem;
    },
    [syncSubDocCreate]
  );

  const updateKuaRequirement = useCallback(
    async (id: string, patch: Partial<Omit<KuaRequirementItem, 'id'>>) => {
      const cleanPatch: Partial<Omit<KuaRequirementItem, 'id'>> = { ...patch };
      if (cleanPatch.label !== undefined) cleanPatch.label = clampStr(cleanPatch.label, 200);
      if (cleanPatch.price !== undefined) cleanPatch.price = clampNum(cleanPatch.price);

      setState((prev) => ({
        ...prev,
        kuaRequirements: prev.kuaRequirements.map((r) =>
          r.id === id ? { ...r, ...cleanPatch } : r
        ),
      }));
      await syncSubDocUpdate('kuaRequirements', id, cleanPatch as Record<string, unknown>);
    },
    [syncSubDocUpdate]
  );

  const deleteKuaRequirement = useCallback(
    async (id: string) => {
      setState((prev) => ({
        ...prev,
        kuaRequirements: prev.kuaRequirements.filter((r) => r.id !== id),
      }));
      await syncSubDocDelete('kuaRequirements', id);
    },
    [syncSubDocDelete]
  );

  const addKuaWorkflowStep = useCallback(
    async (step: Omit<KuaWorkflowStep, 'id' | 'stepNumber'>) => {
      const sideSteps = stateRef.current.kuaWorkflowSteps.filter((s) => s.side === step.side);
      const nextStepNumber = Math.min(
        100,
        sideSteps.reduce((max, s) => Math.max(max, s.stepNumber), 0) + 1
      );
      const newStep: KuaWorkflowStep = {
        ...step,
        id: generateId('kuastep'),
        stepNumber: nextStepNumber,
        title: clampStr(step.title, 240) || 'Langkah',
        note: clampStr(step.note, 300),
      };
      setState((prev) => ({
        ...prev,
        kuaWorkflowSteps: [...prev.kuaWorkflowSteps, newStep],
      }));
      await syncSubDocCreate('kuaWorkflowSteps', newStep.id, {
        side: newStep.side,
        stepNumber: newStep.stepNumber,
        title: newStep.title,
        note: newStep.note,
        done: newStep.done,
      });
      return newStep;
    },
    [setState, syncSubDocCreate]
  );

  const deleteKuaWorkflowStep = useCallback(
    async (id: string) => {
      const currentSteps = stateRef.current.kuaWorkflowSteps;
      const target = currentSteps.find((s) => s.id === id);
      const remaining = renumberKuaWorkflowSteps(currentSteps.filter((s) => s.id !== id));
      setState((prev) => ({
        ...prev,
        kuaWorkflowSteps: remaining,
      }));
      await syncSubDocDelete('kuaWorkflowSteps', id);
      if (target) {
        const updatedSameSide = remaining.filter((s) => s.side === target.side);
        for (const s of updatedSameSide) {
          const prevStep = currentSteps.find((p) => p.id === s.id);
          if (prevStep && prevStep.stepNumber !== s.stepNumber) {
            await syncSubDocUpdate('kuaWorkflowSteps', s.id, { stepNumber: s.stepNumber });
          }
        }
      }
    },
    [setState, syncSubDocDelete, syncSubDocUpdate]
  );

  const toggleKuaWorkflowStep = useCallback(
    async (id: string) => {
      const existingStep = stateRef.current.kuaWorkflowSteps.find((s) => s.id === id);
      if (!existingStep) return;
      const nextDone = !existingStep.done;
      setState((prev) => ({
        ...prev,
        kuaWorkflowSteps: prev.kuaWorkflowSteps.map((s) =>
          s.id === id ? { ...s, done: nextDone } : s
        ),
      }));
      await syncSubDocUpdate('kuaWorkflowSteps', id, { done: nextDone });
    },
    [setState, syncSubDocUpdate]
  );

  const addVendor = useCallback(
    async (item: Omit<VendorItem, 'id'>) => {
      const newItem: VendorItem = {
        ...item,
        id: generateId('vn'),
        name: clampStr(item.name, 160),
        contact: clampStr(item.contact, 120),
        packageDesc: clampStr(item.packageDesc, 500),
        estimatedPrice: clampNum(item.estimatedPrice),
        agreedPrice: clampNum(item.agreedPrice),
        deposit: clampNum(item.deposit),
        paymentDeadline: clampIsoDate(item.paymentDeadline ?? ''),
        notes: clampStr(item.notes, 500),
      };
      setState((prev) => ({ ...prev, vendors: [...prev.vendors, newItem] }));
      await syncSubDocCreate('vendors', newItem.id, {
        name: newItem.name,
        categoryId: newItem.categoryId,
        contact: newItem.contact,
        packageDesc: newItem.packageDesc,
        estimatedPrice: newItem.estimatedPrice,
        agreedPrice: newItem.agreedPrice,
        deposit: newItem.deposit,
        paymentDeadline: newItem.paymentDeadline ?? '',
        dealStatus: newItem.dealStatus,
        notes: newItem.notes,
      });
      return newItem;
    },
    [syncSubDocCreate]
  );

  const updateVendor = useCallback(
    async (id: string, patch: Partial<Omit<VendorItem, 'id'>>) => {
      const cleanPatch: Partial<Omit<VendorItem, 'id'>> = { ...patch };
      if (cleanPatch.name !== undefined) cleanPatch.name = clampStr(cleanPatch.name, 160);
      if (cleanPatch.contact !== undefined) cleanPatch.contact = clampStr(cleanPatch.contact, 120);
      if (cleanPatch.packageDesc !== undefined)
        cleanPatch.packageDesc = clampStr(cleanPatch.packageDesc, 500);
      if (cleanPatch.estimatedPrice !== undefined)
        cleanPatch.estimatedPrice = clampNum(cleanPatch.estimatedPrice);
      if (cleanPatch.agreedPrice !== undefined)
        cleanPatch.agreedPrice = clampNum(cleanPatch.agreedPrice);
      if (cleanPatch.deposit !== undefined) cleanPatch.deposit = clampNum(cleanPatch.deposit);
      if (cleanPatch.paymentDeadline !== undefined)
        cleanPatch.paymentDeadline = clampIsoDate(cleanPatch.paymentDeadline);
      if (cleanPatch.notes !== undefined) cleanPatch.notes = clampStr(cleanPatch.notes, 500);

      setState((prev) => ({
        ...prev,
        vendors: prev.vendors.map((v) => (v.id === id ? { ...v, ...cleanPatch } : v)),
      }));
      await syncSubDocUpdate('vendors', id, cleanPatch as Record<string, unknown>);
    },
    [syncSubDocUpdate]
  );

  const deleteVendor = useCallback(
    async (id: string) => {
      setState((prev) => ({
        ...prev,
        vendors: prev.vendors.filter((v) => v.id !== id),
      }));
      await syncSubDocDelete('vendors', id);
    },
    [syncSubDocDelete]
  );

  const syncVendorToBudget = useCallback(
    async (vendor: VendorItem) => {
      const existingBudget = stateRef.current.budgetItems.find((b) => b.vendorId === vendor.id);
      const status =
        vendor.dealStatus === 'Deal' && vendor.deposit >= vendor.agreedPrice && vendor.agreedPrice > 0
          ? 'Done'
          : vendor.dealStatus === 'Deal'
          ? 'On Progress'
          : 'Belum';
      if (existingBudget) {
        await updateBudgetItem(existingBudget.id, {
          categoryId: vendor.categoryId,
          name: vendor.name,
          budget: vendor.estimatedPrice,
          realisasi: vendor.agreedPrice,
          dpLunas: vendor.deposit,
          deadline: vendor.paymentDeadline ?? existingBudget.deadline,
          status,
          notes: vendor.packageDesc || vendor.notes,
        });
        showToast(`Data "${vendor.name}" diperbarui di Anggaran Nikah.`);
      } else {
        await addBudgetItem({
          categoryId: vendor.categoryId,
          name: vendor.name,
          status,
          budget: vendor.estimatedPrice,
          realisasi: vendor.agreedPrice,
          dpLunas: vendor.deposit,
          deadline: vendor.paymentDeadline ?? '',
          notes: vendor.packageDesc || vendor.notes,
          vendorId: vendor.id,
        });
        showToast(`"${vendor.name}" disalin ke Anggaran Nikah.`);
      }
    },
    [addBudgetItem, showToast, updateBudgetItem]
  );

  const addTask = useCallback(
    async (item: Omit<ChecklistTask, 'id'>) => {
      const newItem: ChecklistTask = {
        ...item,
        id: generateId('tk'),
        title: clampStr(item.title, 200),
        category: clampStr(item.category, 60) || 'Umum',
        dueDate: clampIsoDate(item.dueDate),
        notes: clampStr(item.notes, 400),
      };
      setState((prev) => ({ ...prev, tasks: [...prev.tasks, newItem] }));
      await syncSubDocCreate('tasks', newItem.id, {
        title: newItem.title,
        category: newItem.category,
        priority: newItem.priority,
        dueDate: newItem.dueDate,
        pic: newItem.pic,
        completed: newItem.completed,
        notes: newItem.notes,
      });
      return newItem;
    },
    [syncSubDocCreate]
  );

  const updateTask = useCallback(
    async (id: string, patch: Partial<Omit<ChecklistTask, 'id'>>) => {
      const cleanPatch: Partial<Omit<ChecklistTask, 'id'>> = { ...patch };
      if (cleanPatch.title !== undefined) cleanPatch.title = clampStr(cleanPatch.title, 200);
      if (cleanPatch.category !== undefined)
        cleanPatch.category = clampStr(cleanPatch.category, 60) || 'Umum';
      if (cleanPatch.dueDate !== undefined) cleanPatch.dueDate = clampIsoDate(cleanPatch.dueDate);
      if (cleanPatch.notes !== undefined) cleanPatch.notes = clampStr(cleanPatch.notes, 400);

      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...cleanPatch } : t)),
      }));
      await syncSubDocUpdate('tasks', id, cleanPatch as Record<string, unknown>);
    },
    [syncSubDocUpdate]
  );

  const deleteTask = useCallback(
    async (id: string) => {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== id),
      }));
      await syncSubDocDelete('tasks', id);
    },
    [syncSubDocDelete]
  );

  const addTimelineEvent = useCallback(
    async (item: Omit<TimelineEvent, 'id'>) => {
      const newItem: TimelineEvent = {
        ...item,
        id: generateId('tl'),
        title: clampStr(item.title, 200),
        date: clampIsoDate(item.date),
        notes: clampStr(item.notes, 400),
      };
      setState((prev) => ({ ...prev, timelineEvents: [...prev.timelineEvents, newItem] }));
      await syncSubDocCreate('timelineEvents', newItem.id, {
        title: newItem.title,
        phase: newItem.phase,
        date: newItem.date,
        pic: newItem.pic,
        completed: newItem.completed,
        notes: newItem.notes,
      });
      return newItem;
    },
    [syncSubDocCreate]
  );

  const updateTimelineEvent = useCallback(
    async (id: string, patch: Partial<Omit<TimelineEvent, 'id'>>) => {
      const cleanPatch: Partial<Omit<TimelineEvent, 'id'>> = { ...patch };
      if (cleanPatch.title !== undefined) cleanPatch.title = clampStr(cleanPatch.title, 200);
      if (cleanPatch.date !== undefined) cleanPatch.date = clampIsoDate(cleanPatch.date);
      if (cleanPatch.notes !== undefined) cleanPatch.notes = clampStr(cleanPatch.notes, 400);

      setState((prev) => ({
        ...prev,
        timelineEvents: prev.timelineEvents.map((e) =>
          e.id === id ? { ...e, ...cleanPatch } : e
        ),
      }));
      await syncSubDocUpdate('timelineEvents', id, cleanPatch as Record<string, unknown>);
    },
    [syncSubDocUpdate]
  );

  const deleteTimelineEvent = useCallback(
    async (id: string) => {
      setState((prev) => ({
        ...prev,
        timelineEvents: prev.timelineEvents.filter((e) => e.id !== id),
      }));
      await syncSubDocDelete('timelineEvents', id);
    },
    [syncSubDocDelete]
  );

  const addMaharItem = useCallback(
    async (item: Omit<MaharItem, 'id'>) => {
      const newItem: MaharItem = {
        ...item,
        id: generateId('mh'),
        namaBarang: clampStr(item.namaBarang, 160),
        spesifikasi: clampStr(item.spesifikasi, 240),
        anggaran: clampNum(item.anggaran),
        realisasi: clampNum(item.realisasi),
        keterangan: clampStr(item.keterangan, 400),
      };
      setState((prev) => ({ ...prev, maharItems: [...prev.maharItems, newItem] }));
      await syncSubDocCreate('maharItems', newItem.id, {
        namaBarang: newItem.namaBarang,
        spesifikasi: newItem.spesifikasi,
        anggaran: newItem.anggaran,
        realisasi: newItem.realisasi,
        status: newItem.status,
        keterangan: newItem.keterangan,
      });
      return newItem;
    },
    [syncSubDocCreate]
  );

  const updateMaharItem = useCallback(
    async (id: string, patch: Partial<Omit<MaharItem, 'id'>>) => {
      const cleanPatch: Partial<Omit<MaharItem, 'id'>> = { ...patch };
      if (cleanPatch.namaBarang !== undefined)
        cleanPatch.namaBarang = clampStr(cleanPatch.namaBarang, 160);
      if (cleanPatch.spesifikasi !== undefined)
        cleanPatch.spesifikasi = clampStr(cleanPatch.spesifikasi, 240);
      if (cleanPatch.anggaran !== undefined) cleanPatch.anggaran = clampNum(cleanPatch.anggaran);
      if (cleanPatch.realisasi !== undefined) cleanPatch.realisasi = clampNum(cleanPatch.realisasi);
      if (cleanPatch.keterangan !== undefined)
        cleanPatch.keterangan = clampStr(cleanPatch.keterangan, 400);

      setState((prev) => ({
        ...prev,
        maharItems: prev.maharItems.map((m) => (m.id === id ? { ...m, ...cleanPatch } : m)),
      }));
      await syncSubDocUpdate('maharItems', id, cleanPatch as Record<string, unknown>);
    },
    [syncSubDocUpdate]
  );

  const deleteMaharItem = useCallback(
    async (id: string) => {
      setState((prev) => ({
        ...prev,
        maharItems: prev.maharItems.filter((m) => m.id !== id),
      }));
      await syncSubDocDelete('maharItems', id);
    },
    [syncSubDocDelete]
  );

  const addNotificationRecipient = useCallback(
    async (input: {
      email: string;
      label: string;
      role: NotificationRecipientRole;
    }): Promise<{ ok: boolean; error?: string; added?: NotificationRecipient }> => {
      const email = normalizeEmail(input.email);
      if (!isValidRecipientEmail(email)) {
        return { ok: false, error: 'Format alamat email tidak valid.' };
      }
      const currentList = stateRef.current.notificationRecipients ?? [];
      if (currentList.some((r) => normalizeEmail(r.email) === email)) {
        return { ok: false, error: 'Alamat email ini sudah ada di daftar penerima.' };
      }
      if (currentList.length >= MAX_NOTIFICATION_RECIPIENTS) {
        return {
          ok: false,
          error: `Maksimal ${MAX_NOTIFICATION_RECIPIENTS} alamat email penerima agar aman dalam kuota Gmail gratis.`,
        };
      }
      const added: NotificationRecipient = {
        id: generateId('rcp'),
        email,
        label: clampStr(input.label, 80),
        role: input.role,
        active: true,
      };
      setState((prev) => ({
        ...prev,
        notificationRecipients: [...(prev.notificationRecipients ?? []), added],
      }));
      await syncSubDocCreate('notificationRecipients', added.id, {
        email: added.email,
        label: added.label,
        role: added.role,
        active: added.active,
      });
      return { ok: true, added };
    },
    [setState, syncSubDocCreate]
  );

  const toggleNotificationRecipient = useCallback(
    async (id: string) => {
      const target = (stateRef.current.notificationRecipients ?? []).find((r) => r.id === id);
      if (!target) return;
      const nextActive = !target.active;
      setState((prev) => ({
        ...prev,
        notificationRecipients: (prev.notificationRecipients ?? []).map((r) =>
          r.id === id ? { ...r, active: nextActive } : r
        ),
      }));
      await syncSubDocUpdate('notificationRecipients', id, { active: nextActive });
    },
    [setState, syncSubDocUpdate]
  );

  const deleteNotificationRecipient = useCallback(
    async (id: string) => {
      setState((prev) => ({
        ...prev,
        notificationRecipients: (prev.notificationRecipients ?? []).filter((r) => r.id !== id),
      }));
      await syncSubDocDelete('notificationRecipients', id);
    },
    [setState, syncSubDocDelete]
  );

  const sendTestNotificationEmail = useCallback(
    async (kind: TestEmailKind = 'test'): Promise<TestEmailResult> => {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        return {
          ok: false,
          message: 'Masuk dengan akun Google terdaftar terlebih dahulu untuk mengirim email tes.',
        };
      }
      try {
        const idToken = await currentUser.getIdToken();
        const apiBase = getWorkerApiBase();
        const response = await fetch(`${apiBase}/api/test-email`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ kind }),
        });
      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        return {
          ok: false,
          message: 'Layanan email uji coba belum aktif di lingkungan ini.',
        };
      }
      const data = (await response.json()) as {
        success?: boolean;
        message?: string;
        error?: string;
        retryAfterSeconds?: number;
        recipientCount?: number;
      };
      if (response.status === 429) {
        return {
          ok: false,
          message:
            data.error ||
            `Tunggu sebentar sebelum mengirim email tes lagi (${data.retryAfterSeconds ?? 60} detik).`,
          retryAfterSeconds: data.retryAfterSeconds ?? 60,
        };
      }
      if (!response.ok || data.success !== true) {
        return {
          ok: false,
          message: data.error || 'Gagal mengirim email tes. Periksa pengaturan layanan email.',
        };
      }
      return {
        ok: true,
        message:
          data.message ||
          `Email tes berhasil dikirim ke ${data.recipientCount ?? 1} penerima aktif.`,
        recipientCount: data.recipientCount,
      };
    } catch {
      return {
        ok: false,
        message: 'Tidak dapat terhubung ke layanan email pengingat. Coba lagi beberapa saat lagi.',
      };
    }
  }, []);

  const enableTemplateMode = useCallback(() => {
    setWorkspace((prevWs) => {
      const nextWs = enterTemplateWorkspace(prevWs, createReferenceExampleState());
      workspaceRef.current = nextWs;
      stateRef.current = getActivePlannerState(nextWs);
      return nextWs;
    });
    showToast('Contoh Data aktif. Data profil Anda tetap aman.');
  }, [showToast]);

  const switchToUserProfile = useCallback(async () => {
    let userHasSavedData = false;
    setWorkspace((prevWs) => {
      const nextWs = switchToUserWorkspace(prevWs);
      workspaceRef.current = nextWs;
      stateRef.current = getActivePlannerState(nextWs);
      userHasSavedData = hasPlannerUserData(nextWs.userState);
      return nextWs;
    });

    const currentUser = auth.currentUser;
    if (
      currentUser &&
      isEmailAllowed(currentUser.email, currentUser.emailVerified, allowedEmails)
    ) {
      await loadFromCloud(currentUser);
      userHasSavedData = hasPlannerUserData(workspaceRef.current.userState);
    }

    showToast(
      userHasSavedData
        ? 'Data profil Anda berhasil dimuat kembali.'
        : 'Beralih ke profil Anda. Lengkapi profil untuk mulai mencatat.'
    );
  }, [allowedEmails, loadFromCloud, showToast]);

  const resetPlannerData = useCallback(async () => {
    const preservedRecipients = parseNotificationRecipients(
      workspaceRef.current.userState.notificationRecipients
    );
    const clean: PlannerState = {
      ...createInitialPlannerState(),
      notificationRecipients: preservedRecipients,
    };
    const nextWs = restoreDefaultWorkspace(clean, createReferenceExampleState());
    workspaceRef.current = nextWs;
    stateRef.current = getActivePlannerState(nextWs);
    setWorkspace(nextWs);
    const uid = canWriteCloud();
    if (uid) {
      await pushFullStateToCloud(uid, clean);
    }
    showToast('Seluruh data Anda telah dihapus. Anda mulai lagi dari awal.');
  }, [canWriteCloud, pushFullStateToCloud, showToast]);

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(
      {
        version: 2,
        exportedAt: new Date().toISOString(),
        data: workspaceRef.current.userState,
      },
      null,
      2
    );
  }, []);

  const importBackupJson = useCallback(
    async (jsonText: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const parsed = JSON.parse(jsonText);
        const candidate: Partial<PlannerState> = parsed?.data ?? parsed;
        if (!candidate || typeof candidate !== 'object' || !candidate.profile) {
          return { ok: false, error: 'Format file cadangan JSON tidak sesuai.' };
        }
        const base = createInitialPlannerState();
        const merged: PlannerState = {
          profile: { ...base.profile, ...candidate.profile },
          budgetCategories: parseBudgetCategories(
            candidate.budgetCategories,
            base.budgetCategories
          ),
          seserahanCategories: parseSeserahanCategories(
            candidate.seserahanCategories,
            base.seserahanCategories
          ),
          timelinePhases: parseStringArray(candidate.timelinePhases, base.timelinePhases, 80),
          taskCategories: parseStringArray(candidate.taskCategories, base.taskCategories, 60),
          guestRelations: parseStringArray(candidate.guestRelations, base.guestRelations, 60),
          budgetItems: Array.isArray(candidate.budgetItems) ? candidate.budgetItems : [],
          seserahanItems: Array.isArray(candidate.seserahanItems) ? candidate.seserahanItems : [],
          guests: Array.isArray(candidate.guests) ? candidate.guests : [],
          kuaRequirements: Array.isArray(candidate.kuaRequirements)
            ? candidate.kuaRequirements
            : base.kuaRequirements,
          kuaWorkflowSteps: Array.isArray(candidate.kuaWorkflowSteps)
            ? candidate.kuaWorkflowSteps
            : base.kuaWorkflowSteps,
          vendors: Array.isArray(candidate.vendors) ? candidate.vendors : [],
          tasks: Array.isArray(candidate.tasks) ? candidate.tasks : [],
          timelineEvents: Array.isArray(candidate.timelineEvents) ? candidate.timelineEvents : [],
          maharItems: Array.isArray(candidate.maharItems) ? candidate.maharItems : [],
          notificationRecipients: parseNotificationRecipients(
            candidate.notificationRecipients ?? workspaceRef.current.userState.notificationRecipients
          ),
        };
        setWorkspace((prevWs) => {
          const nextWs: WorkspaceSnapshot = {
            ...prevWs,
            mode: 'user',
            userState: merged,
          };
          workspaceRef.current = nextWs;
          stateRef.current = getActivePlannerState(nextWs);
          return nextWs;
        });
        const uid = canWriteCloud();
        if (uid) {
          await pushFullStateToCloud(uid, merged);
        }
        showToast('Data cadangan berhasil dipulihkan ke ruang bersama Anda.');
        return { ok: true };
      } catch {
        return { ok: false, error: 'File tidak bisa dibaca sebagai JSON yang valid.' };
      }
    },
    [canWriteCloud, pushFullStateToCloud, showToast]
  );

  const isTemplateMode = workspace.mode === 'template';
  const hasUserData = useMemo(() => hasPlannerUserData(workspace.userState), [workspace.userState]);

  const value = useMemo<PlannerContextValue>(
    () => ({
      state,
      workspaceMode: workspace.mode,
      isTemplateMode,
      hasUserData,
      user,
      accessStatus,
      allowedEmails,
      syncError,
      toastMessage,
      clearToast,
      showToast,
      signInWithGoogle,
      signOutUser,
      updateProfile,
      addBudgetCategory,
      deleteBudgetCategory,
      addSeserahanCategory,
      deleteSeserahanCategory,
      addTimelinePhase,
      deleteTimelinePhase,
      addTaskCategory,
      deleteTaskCategory,
      addGuestRelation,
      deleteGuestRelation,
      addBudgetItem,
      updateBudgetItem,
      deleteBudgetItem,
      addSeserahanItem,
      updateSeserahanItem,
      deleteSeserahanItem,
      addGuest,
      updateGuest,
      deleteGuest,
      addKuaRequirement,
      updateKuaRequirement,
      deleteKuaRequirement,
      addKuaWorkflowStep,
      deleteKuaWorkflowStep,
      toggleKuaWorkflowStep,
      addVendor,
      updateVendor,
      deleteVendor,
      syncVendorToBudget,
      addTask,
      updateTask,
      deleteTask,
      addTimelineEvent,
      updateTimelineEvent,
      deleteTimelineEvent,
      addMaharItem,
      updateMaharItem,
      deleteMaharItem,
      addNotificationRecipient,
      toggleNotificationRecipient,
      deleteNotificationRecipient,
      sendTestNotificationEmail,
      enableTemplateMode,
      switchToUserProfile,
      resetPlannerData,
      exportBackupJson,
      importBackupJson,
    }),
    [
      state,
      workspace.mode,
      isTemplateMode,
      hasUserData,
      user,
      accessStatus,
      allowedEmails,
      syncError,
      toastMessage,
      clearToast,
      showToast,
      signInWithGoogle,
      signOutUser,
      updateProfile,
      addBudgetCategory,
      deleteBudgetCategory,
      addSeserahanCategory,
      deleteSeserahanCategory,
      addTimelinePhase,
      deleteTimelinePhase,
      addTaskCategory,
      deleteTaskCategory,
      addGuestRelation,
      deleteGuestRelation,
      addBudgetItem,
      updateBudgetItem,
      deleteBudgetItem,
      addSeserahanItem,
      updateSeserahanItem,
      deleteSeserahanItem,
      addGuest,
      updateGuest,
      deleteGuest,
      addKuaRequirement,
      updateKuaRequirement,
      deleteKuaRequirement,
      addKuaWorkflowStep,
      deleteKuaWorkflowStep,
      toggleKuaWorkflowStep,
      addVendor,
      updateVendor,
      deleteVendor,
      syncVendorToBudget,
      addTask,
      updateTask,
      deleteTask,
      addTimelineEvent,
      updateTimelineEvent,
      deleteTimelineEvent,
      addMaharItem,
      updateMaharItem,
      deleteMaharItem,
      addNotificationRecipient,
      toggleNotificationRecipient,
      deleteNotificationRecipient,
      sendTestNotificationEmail,
      enableTemplateMode,
      switchToUserProfile,
      resetPlannerData,
      exportBackupJson,
      importBackupJson,
    ]
  );

  return <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>;
};

export function usePlanner(): PlannerContextValue {
  const ctx = useContext(PlannerContext);
  if (!ctx) throw new Error('usePlanner must be used within PlannerProvider');
  return ctx;
}
