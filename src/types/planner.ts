export type ModuleId =
  | 'dashboard'
  | 'timeline'
  | 'checklist'
  | 'budget'
  | 'kua'
  | 'vendor'
  | 'guests'
  | 'seserahan'
  | 'mahar';

export type ItemStatus = 'Belum' | 'On Progress' | 'Done';

export type BudgetCategoryId = string;

export type SeserahanCategoryId = string;

export type GuestSide = 'CPW' | 'CPP';
export type GuestRelation = string;
export type InvitationType = 'Cetak' | 'Digital';
export type InvitationStatus = 'Belum' | 'Terkirim';
export type RsvpStatus = 'Menunggu' | 'Hadir' | 'Berhalangan';

export type TaskPriority = 'Tinggi' | 'Sedang' | 'Rendah';
export type PicRole = 'CPW' | 'CPP' | 'Bersama';

export type VendorDealStatus = 'Survei' | 'Shortlist' | 'Deal' | 'Batal';
export type TimelinePhase = string;

export interface WeddingProfile {
  groomName: string;
  brideName: string;
  weddingDate: string; // ISO YYYY-MM-DD or ''
  weddingBudget: number;
  seserahanBudget: number;
  updatedAt?: string;
}

export interface BudgetCategoryMeta {
  id: BudgetCategoryId;
  order: number;
  label: string;
  defaultSubItems: string[];
}

export interface BudgetItem {
  id: string;
  categoryId: BudgetCategoryId;
  name: string;
  status: ItemStatus;
  budget: number;
  realisasi: number;
  dpLunas: number;
  deadline: string; // YYYY-MM-DD or ''
  lastNotifiedDate?: string; // YYYY-MM-DD or '' (updated by Cloudflare Worker)
  notes: string;
  vendorId?: string;
}

export interface SeserahanCategoryMeta {
  id: SeserahanCategoryId;
  order: number;
  label: string;
}

export interface SeserahanItem {
  id: string;
  categoryId: SeserahanCategoryId;
  barang: string;
  brand: string;
  anggaran: number;
  realisasi: number;
  status: ItemStatus;
  keterangan: string; // Shopping URL or notes
}

export interface GuestItem {
  id: string;
  nama: string;
  tamuDari: GuestSide;
  hubungan: GuestRelation;
  jenisUndangan: InvitationType;
  jumlahTamu: number;
  status: InvitationStatus;
  rsvpStatus: RsvpStatus;
  keterangan: string;
}

export interface KuaRequirementItem {
  id: string;
  side: GuestSide;
  order: number;
  label: string;
  price: number;
  done: boolean;
}

export interface KuaWorkflowStep {
  id: string;
  side: GuestSide;
  stepNumber: number;
  title: string;
  note: string;
  done: boolean;
}

export interface VendorItem {
  id: string;
  name: string;
  categoryId: BudgetCategoryId;
  contact: string;
  packageDesc: string;
  estimatedPrice: number;
  agreedPrice: number;
  deposit: number;
  paymentDeadline?: string; // YYYY-MM-DD or ''
  lastNotifiedDate?: string; // YYYY-MM-DD or '' (updated by Cloudflare Worker)
  dealStatus: VendorDealStatus;
  notes: string;
}

export interface ChecklistTask {
  id: string;
  title: string;
  category: string;
  priority: TaskPriority;
  dueDate: string;
  lastNotifiedDate?: string; // YYYY-MM-DD or '' (updated by Cloudflare Worker)
  pic: PicRole;
  completed: boolean;
  notes: string;
}

export interface TimelineEvent {
  id: string;
  title: string;
  phase: TimelinePhase;
  date: string;
  lastNotifiedDate?: string; // YYYY-MM-DD or '' (updated by Cloudflare Worker)
  pic: PicRole;
  completed: boolean;
  notes: string;
}

export interface MaharItem {
  id: string;
  namaBarang: string;
  spesifikasi: string;
  anggaran: number;
  realisasi: number;
  status: ItemStatus;
  keterangan: string;
}

export type NotificationRecipientRole = 'Utama' | 'Pasangan' | 'Tambahan';

export interface NotificationRecipient {
  id: string;
  email: string;
  label: string;
  role: NotificationRecipientRole;
  active: boolean;
}

export interface PlannerState {
  profile: WeddingProfile;
  budgetCategories: BudgetCategoryMeta[];
  seserahanCategories: SeserahanCategoryMeta[];
  timelinePhases: TimelinePhase[];
  taskCategories: string[];
  guestRelations: GuestRelation[];
  budgetItems: BudgetItem[];
  seserahanItems: SeserahanItem[];
  guests: GuestItem[];
  kuaRequirements: KuaRequirementItem[];
  kuaWorkflowSteps: KuaWorkflowStep[];
  vendors: VendorItem[];
  tasks: ChecklistTask[];
  timelineEvents: TimelineEvent[];
  maharItems: MaharItem[];
  notificationRecipients?: NotificationRecipient[];
}
