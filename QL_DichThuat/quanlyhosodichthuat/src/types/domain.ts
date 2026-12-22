export type DossierStatus =
  | 'draft'
  | 'pending'
  | 'in_progress'
  | 'review'
  | 'approved'
  | 'archived';

export type DossierPriority = 'low' | 'medium' | 'high' | 'urgent';

export type DossierDomain =
  | 'legal'
  | 'technical'
  | 'medical'
  | 'ui_ux'
  | 'academic'
  | 'marketing'
  | 'business';

export type ConstraintType =
  | 'max_chars'
  | 'max_line_length'
  | 'forbidden_term'
  | 'required_term'
  | 'tone'
  | 'preserve_placeholders'
  | 'custom';

export type ConstraintSeverity = 'info' | 'warning' | 'error';

export type VersionStatus = 'draft' | 'review' | 'approved' | 'rejected';

export type UserEnvironment =
  | 'student'
  | 'teacher'
  | 'office'
  | 'business'
  | 'organization'
  | 'freelancer'
  | 'research'
  | 'personal'
  | 'other';

export const USER_ENVIRONMENT_LABELS: Record<UserEnvironment, string> = {
  student: 'Học sinh / Sinh viên',
  teacher: 'Giáo viên / Giảng viên',
  office: 'Nhân viên văn phòng',
  business: 'Doanh nghiệp / Công ty',
  organization: 'Tổ chức / Cơ quan',
  freelancer: 'Biên dịch viên tự do',
  research: 'Nghiên cứu sinh / Học thuật',
  personal: 'Cá nhân',
  other: 'Khác',
};

export interface User {
  id: string;
  username?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  fullName: string;
  phone?: string;
  environment?: UserEnvironment;
  role: 'customer' | 'translator' | 'reviewer' | 'admin';
  title: string;
  organization: string;
  bio: string;
  avatarUrl: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
  stats?: {
    dossierCount: number;
    versionCount: number;
    languageCount: number;
  };
}

export interface Language {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  nativeName: string;
  direction: 'ltr' | 'rtl';
  defaultFormality: 'formal' | 'neutral' | 'informal';
  scriptNote: string;
  isSystemDefault: boolean;
  usageCount?: number;
  asSourceCount?: number;
  asTargetCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConstraintViolation {
  constraintId: string;
  title: string;
  type: ConstraintType;
  severity: ConstraintSeverity;
  passed: boolean;
  message: string;
}

export interface Constraint {
  id: string;
  ownerId: string;
  dossierId: string | null;
  dossierCode?: string | null;
  dossierTitle?: string | null;
  title: string;
  type: ConstraintType;
  severity: ConstraintSeverity;
  value: string;
  description: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TranslationVersion {
  id: string;
  ownerId: string;
  dossierId: string;
  dossierCode?: string;
  dossierTitle?: string;
  isActiveVersion?: boolean;
  versionNumber: string;
  major: number;
  minor: number;
  translatedText: string;
  changeNote: string;
  status: VersionStatus;
  authorName: string;
  wordCount: number;
  charCount: number;
  compliancePassed: boolean;
  violationCount: number;
  violations: ConstraintViolation[];
  createdAt: string;
  updatedAt: string;
}

export interface AnalysisRecord {
  id: string;
  ownerId: string;
  dossierId: string;
  versionId: string | null;
  sourceWordCount: number;
  sourceCharCount: number;
  sourceSentenceCount: number;
  sourceParagraphCount: number;
  avgWordsPerSentence: number;
  avgWordLength: number;
  readingTimeMinutes: number;
  complexityLevel: 'basic' | 'intermediate' | 'advanced' | 'specialized';
  estimatedHours: number;
  detectedPlaceholders: string[];
  targetWordCount: number;
  targetCharCount: number;
  lengthRatio: number;
  compliancePassedCount: number;
  complianceTotalCount: number;
  violations: ConstraintViolation[];
  terminologyNotes: string[];
  analyzedAt: string;
}

export interface Dossier {
  id: string;
  ownerId: string;
  code: string;
  title: string;
  domain: DossierDomain;
  sourceLangId: string;
  targetLangId: string;
  sourceText: string;
  targetSummary: string;
  notes: string;
  status: DossierStatus;
  priority: DossierPriority;
  deadline: string;
  clientName: string;
  activeVersionId: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  sourceLang?: Language | null;
  targetLang?: Language | null;
  wordCount?: number;
  versionCount?: number;
  activeVersionNumber?: string | null;
  activeVersionStatus?: VersionStatus | null;
  activeTranslatedText?: string;
  estimatedHours?: number;
  compliancePassed?: boolean | null;
  violationCount?: number;
  constraintCount?: number;
  latestAnalysis?: AnalysisRecord | null;
  constraints?: Constraint[];
  versions?: TranslationVersion[];
}

export interface DashboardData {
  summary: {
    totalDossiers: number;
    activeCount: number;
    approvedCount: number;
    urgentCount: number;
    totalLanguages: number;
    totalVersions: number;
    totalConstraints: number;
    totalSourceWords: number;
    totalEstimatedHours: number;
    activeViolationCount: number;
    flaggedDossierCount: number;
    pendingRequestsCount?: number;
    totalRequests?: number;
    newRequestsCount?: number;
    reviewingRequestsCount?: number;
    quotedRequestsCount?: number;
    convertedRequestsCount?: number;
    rejectedRequestsCount?: number;
    repliedRequestsCount?: number;
    totalEstimatedRevenueVnd?: number;
    conversionRatePct?: number;
  };
  charts: {
    byStatus: Array<{ status: string; label: string; count: number }>;
    byDomain: Array<{ domain: string; label: string; words: number }>;
    byLanguagePair: Array<{ pair: string; count: number }>;
    activity7Days: Array<{ date: string; label: string; versions: number; words: number }>;
    requestsByStatus?: Array<{ status: string; label: string; count: number }>;
  };
  flaggedDossiers: Array<{
    id: string;
    code: string;
    title: string;
    versionNumber: string;
    violationCount: number;
    topMessage: string;
    topTitle: string;
    pairLabel: string;
  }>;
  upcomingDeadlines: Array<{
    id: string;
    code: string;
    title: string;
    priority: DossierPriority;
    status: DossierStatus;
    deadline: string;
    pairLabel: string;
  }>;
  recentVersions: Array<{
    id: string;
    dossierId: string;
    dossierCode: string;
    dossierTitle: string;
    versionNumber: string;
    status: VersionStatus;
    authorName: string;
    violationCount: number;
    changeNote: string;
    createdAt: string;
  }>;
  recentRequests?: Array<{
    id: string;
    trackingCode: string;
    title: string;
    customerName: string;
    organization: string;
    status: ClientRequestStatus;
    priority: DossierPriority;
    pairLabel: string;
    wordCount: number;
    estimatedFeeVnd: number;
    hasReply: boolean;
    deadline: string;
    createdAt: string;
  }>;
}

export interface AnalysisSummaryItem {
  dossierId: string;
  dossierCode: string;
  dossierTitle: string;
  domain: DossierDomain;
  status: DossierStatus;
  pairLabel: string;
  latest: AnalysisRecord | null;
}

export interface VersionDiffResponse {
  base: {
    id: string;
    versionNumber: string;
    wordCount: number;
    charCount: number;
    violationCount: number;
  };
  target: {
    id: string;
    versionNumber: string;
    wordCount: number;
    charCount: number;
    violationCount: number;
  };
  summary: {
    addedLines: number;
    removedLines: number;
    wordDelta: number;
    charDelta: number;
  };
  diff: Array<{ type: 'same' | 'removed' | 'added'; text: string }>;
}

export interface ApiContractData {
  project: string;
  database: {
    engine: string;
    mode: string;
    collections: string[];
  };
  totalEndpoints: number;
  endpoints: Array<{
    group: string;
    method: string;
    path: string;
    auth: boolean;
    summary: string;
  }>;
  collections: Array<{
    name: string;
    description: string;
    fields: string[];
  }>;
}

export const STATUS_LABELS: Record<DossierStatus, string> = {
  draft: 'Bản nháp',
  pending: 'Chờ dịch',
  in_progress: 'Đang dịch',
  review: 'Chờ duyệt',
  approved: 'Đã duyệt',
  archived: 'Lưu trữ',
};

export const STATUS_TEXT_COLORS: Record<DossierStatus, string> = {
  draft: 'text-slate-600 dark:text-slate-400',
  pending: 'text-slate-700 dark:text-slate-300',
  in_progress: 'text-[#1E3A5F] dark:text-[#7BB0E0]',
  review: 'text-amber-700 dark:text-amber-400',
  approved: 'text-emerald-700 dark:text-emerald-400',
  archived: 'text-slate-500 dark:text-slate-500',
};

export const PRIORITY_LABELS: Record<DossierPriority, string> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
  urgent: 'Khẩn cấp',
};

export const PRIORITY_TEXT_COLORS: Record<DossierPriority, string> = {
  low: 'text-slate-500 dark:text-slate-400',
  medium: 'text-slate-700 dark:text-slate-300',
  high: 'text-amber-700 dark:text-amber-400',
  urgent: 'text-red-700 dark:text-red-400',
};

export const DOMAIN_LABELS: Record<DossierDomain, string> = {
  legal: 'Pháp lý',
  technical: 'Kỹ thuật',
  medical: 'Y tế',
  ui_ux: 'Giao diện UI',
  academic: 'Học thuật',
  marketing: 'Truyền thông',
  business: 'Kinh doanh',
};

export const CONSTRAINT_TYPE_LABELS: Record<ConstraintType, string> = {
  max_chars: 'Giới hạn ký tự',
  max_line_length: 'Độ dài mỗi dòng',
  forbidden_term: 'Từ ngữ bị cấm',
  required_term: 'Thuật ngữ bắt buộc',
  tone: 'Văn phong / xưng hô',
  preserve_placeholders: 'Giữ biến giữ chỗ',
  custom: 'Quy tắc tùy chỉnh',
};

export const SEVERITY_LABELS: Record<ConstraintSeverity, string> = {
  info: 'Ghi chú',
  warning: 'Cảnh báo',
  error: 'Bắt buộc',
};

export const SEVERITY_TEXT_COLORS: Record<ConstraintSeverity, string> = {
  info: 'text-slate-600 dark:text-slate-400',
  warning: 'text-amber-700 dark:text-amber-400',
  error: 'text-red-700 dark:text-red-400',
};

export const VERSION_STATUS_LABELS: Record<VersionStatus, string> = {
  draft: 'Bản nháp',
  review: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Cần sửa lại',
};

export const VERSION_STATUS_COLORS: Record<VersionStatus, string> = {
  draft: 'text-slate-600 dark:text-slate-400',
  review: 'text-amber-700 dark:text-amber-400',
  approved: 'text-emerald-700 dark:text-emerald-400',
  rejected: 'text-red-700 dark:text-red-400',
};

export const FORMALITY_LABELS: Record<'formal' | 'neutral' | 'informal', string> = {
  formal: 'Trang trọng',
  neutral: 'Trung tính',
  informal: 'Thân mật',
};

export const COMPLEXITY_LABELS: Record<'basic' | 'intermediate' | 'advanced' | 'specialized', string> = {
  basic: 'Cơ bản',
  intermediate: 'Trung bình',
  advanced: 'Nâng cao',
  specialized: 'Chuyên sâu',
};

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(dateStr: string): string {
  if (!dateStr) return '—';
  if (dateStr.length === 10) return formatShortDate(dateStr);
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  const datePart = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
  const timePart = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${datePart} ${timePart}`;
}

export function formatDateTimeSeconds(dateStr: string): string {
  if (!dateStr) return '—';
  if (dateStr.length === 10) return formatShortDate(dateStr);
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  const datePart = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
  const timePart = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
  return `${datePart} ${timePart}`;
}

export function formatRelativeDate(dateStr: string): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return 'Vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} ngày trước`;
  return formatDateTime(dateStr);
}

export type ClientRequestStatus =
  | 'new'
  | 'reviewing'
  | 'quoted'
  | 'converted'
  | 'rejected';

export interface ClientRequest {
  id: string;
  trackingCode: string;
  customerName: string;
  customerEmail?: string;
  organization: string;
  title: string;
  domain: DossierDomain;
  sourceLangCode: string;
  targetLangCode: string;
  priority: DossierPriority;
  deadline: string;
  sourceText?: string;
  constraintsNote?: string;
  wordCount: number;
  estimatedHours: number;
  estimatedFeeVnd: number;
  status: ClientRequestStatus;
  managerReply: string;
  customerActionNote?: string;
  quoteConfirmedAt?: string | null;
  linkedDossierId?: string | null;
  linkedDossierCode: string | null;
  linkedDossierStatus?: DossierStatus | null;
  linkedApprovedVersionNumber?: string | null;
  linkedTranslatedText?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicCatalogData {
  languages: Array<{
    code: string;
    name: string;
    nativeName: string;
    ratePerWordVnd: number;
  }>;
  sampleTrackingCodes: string[];
  stats: {
    supportedLanguages: number;
    handledRequests: number;
    avgTurnaroundHours: number;
    complianceChecks: number;
  };
}

export const REQUEST_STATUS_LABELS: Record<ClientRequestStatus, string> = {
  new: 'Chờ tiếp nhận',
  reviewing: 'Đang xem xét',
  quoted: 'Đã báo giá',
  converted: 'Đã chuyển hồ sơ',
  rejected: 'Từ chối',
};

export const REQUEST_STATUS_COLORS: Record<ClientRequestStatus, string> = {
  new: 'text-amber-700 dark:text-amber-400',
  reviewing: 'text-[#1E3A5F] dark:text-[#7BB0E0]',
  quoted: 'text-slate-700 dark:text-slate-300',
  converted: 'text-emerald-700 dark:text-emerald-400',
  rejected: 'text-red-700 dark:text-red-400',
};

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export interface SetupStatus {
  adminUsername: string;
  customerUsername: string;
  adminEmail: string;
  customerEmail: string;
  adminConfigured: boolean;
  adminViaEnv: boolean;
  customerConfigured: boolean;
  customerViaEnv: boolean;
}

export const ROLE_LABELS: Record<User['role'], string> = {
  admin: 'Quản trị viên',
  reviewer: 'Biên tập viên',
  translator: 'Biên dịch viên',
  customer: 'Khách hàng',
};

export function daysUntil(dateStr: string): number {
  const target = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export type TranslationTone = 'neutral' | 'formal' | 'informal' | 'technical' | 'legal';

export const TRANSLATION_TONE_LABELS: Record<TranslationTone, string> = {
  neutral: 'Trung tính',
  formal: 'Trang trọng',
  informal: 'Thân mật',
  technical: 'Kỹ thuật',
  legal: 'Pháp lý',
};

export interface TranslationResult {
  translatedText: string;
  detectedSourceLang: string;
  targetLang: string;
  tone: TranslationTone;
  notes: string[];
  translatedAt: string;
}

export interface AdminUserItem extends User {
  dossierCount: number;
  requestCount: number;
}

export interface AdminUsersResponse {
  summary: {
    total: number;
    customers: number;
    translators: number;
    reviewers: number;
    admins: number;
    demos: number;
  };
  items: AdminUserItem[];
}

// ── New Business Operations Types ──────────────────────────────────────────

export interface CustomerItem {
  id: string;
  ownerId: string;
  code: string;
  type: 'individual' | 'company';
  name: string;
  companyName: string;
  taxCode: string;
  representative: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  dossierCount?: number;
  quoteCount?: number;
  totalQuoted?: number;
  totalPaid?: number;
  debtAmount?: number;
}

export interface CustomerDetailData {
  customer: CustomerItem;
  dossiers: Array<{
    id: string;
    code: string;
    title: string;
    status: DossierStatus;
    priority: DossierPriority;
    deadline: string;
  }>;
  quotes: QuoteItem[];
  transactions: FinanceTransactionItem[];
  requests: ClientRequest[];
}

export interface CollaboratorItem {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  email: string;
  languagePairs: string[];
  domains: DossierDomain[];
  ratePerWordVnd: number;
  rating: number;
  status: 'active' | 'inactive';
  notes: string;
  totalPaid?: number;
  pendingPayout?: number;
  txCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type QuoteStatus = 'draft' | 'sent' | 'approved' | 'rejected' | 'converted';

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  draft: 'Bản nháp',
  sent: 'Đã gửi khách',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
  converted: 'Đã lập hồ sơ',
};

export const SERVICE_TYPE_LABELS: Record<'standard' | 'urgent' | 'notarized' | 'editing', string> = {
  standard: 'Dịch tiêu chuẩn',
  urgent: 'Dịch hỏa tốc',
  notarized: 'Dịch công chứng',
  editing: 'Hiệu đính / QA',
};

export interface QuoteItem {
  id: string;
  ownerId: string;
  code: string;
  customerId: string | null;
  customerName: string;
  customerEmail: string;
  title: string;
  domain: DossierDomain;
  sourceLangCode: string;
  targetLangCode: string;
  serviceType: 'standard' | 'urgent' | 'notarized' | 'editing';
  wordCount: number;
  pageCount: number;
  unitRateVnd: number;
  translationFee: number;
  reviewFee: number;
  notarizationFee: number;
  printingFee: number;
  surcharge: number;
  discount: number;
  vatPercent: number;
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  validUntil: string;
  notes: string;
  status: QuoteStatus;
  linkedDossierId: string | null;
  linkedDossierCode: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TransactionKind = 'income' | 'expense';
export type TransactionStatus = 'pending' | 'confirmed' | 'adjusted';
export type PaymentMethod = 'transfer' | 'cash' | 'card' | 'other';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  transfer: 'Chuyển khoản',
  cash: 'Tiền mặt',
  card: 'Thẻ',
  other: 'Khác',
};

export interface FinanceTransactionItem {
  id: string;
  ownerId: string;
  code: string;
  kind: TransactionKind;
  category: string;
  amount: number;
  method: PaymentMethod;
  referenceCode: string;
  dossierId: string | null;
  dossierCode: string;
  customerId: string | null;
  customerName: string;
  collaboratorId: string | null;
  collaboratorName: string;
  status: TransactionStatus;
  occurredAt: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceResponse {
  summary: {
    totalIncome: number;
    monthIncome: number;
    totalExpense: number;
    monthExpense: number;
    profit: number;
    receivableDebt: number;
    count: number;
  };
  items: FinanceTransactionItem[];
}

export type HandoverMethod = 'email' | 'in_person' | 'courier' | 'portal';
export type HandoverStatus = 'pending' | 'delivered' | 'confirmed';

export const HANDOVER_METHOD_LABELS: Record<HandoverMethod, string> = {
  email: 'Qua email',
  in_person: 'Trực tiếp',
  courier: 'Chuyển phát nhanh',
  portal: 'Cổng khách hàng',
};

export const HANDOVER_STATUS_LABELS: Record<HandoverStatus, string> = {
  pending: 'Chờ bàn giao',
  delivered: 'Đã bàn giao',
  confirmed: 'Khách đã nhận',
};

export interface HandoverItem {
  id: string;
  ownerId: string;
  code: string;
  dossierId: string;
  dossierCode: string;
  dossierTitle: string;
  receiverName: string;
  receiverContact: string;
  delivererName: string;
  handoverDate: string;
  method: HandoverMethod;
  documentsSummary: string;
  conditionNote: string;
  status: HandoverStatus;
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CalendarEventType = 'deadline' | 'handover' | 'meeting' | 'reminder';

export const CALENDAR_TYPE_LABELS: Record<CalendarEventType, string> = {
  deadline: 'Hạn hồ sơ',
  handover: 'Bàn giao',
  meeting: 'Lịch hẹn',
  reminder: 'Nhắc việc',
};

export interface CalendarEventItem {
  id: string;
  ownerId: string;
  title: string;
  type: CalendarEventType;
  date: string;
  time: string;
  dossierId: string | null;
  dossierCode: string;
  assigneeName: string;
  notes: string;
  completed: boolean;
  source?: 'manual' | 'dossier' | 'handover';
  createdAt: string;
  updatedAt: string;
}

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type TicketCategory = 'revision' | 'quality' | 'delay' | 'billing' | 'support';

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Mới mở',
  in_progress: 'Đang xử lý',
  resolved: 'Đã giải quyết',
  closed: 'Đã đóng',
};

export const TICKET_CATEGORY_LABELS: Record<TicketCategory, string> = {
  revision: 'Yêu cầu chỉnh sửa',
  quality: 'Chất lượng bản dịch',
  delay: 'Tiến độ / trễ hạn',
  billing: 'Báo giá / thanh toán',
  support: 'Hỗ trợ khác',
};

export interface SupportTicketItem {
  id: string;
  ownerId: string;
  code: string;
  dossierId: string | null;
  dossierCode: string;
  customerName: string;
  title: string;
  category: TicketCategory;
  priority: DossierPriority;
  assigneeName: string;
  dueDate: string;
  status: TicketStatus;
  description: string;
  resolutionNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  ownerId: string;
  type: string;
  title: string;
  message: string;
  linkRoute: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  ownerId: string;
  actorId: string;
  actorName: string;
  actorRole: User['role'];
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface CompanySettingsData {
  id: string;
  ownerId: string;
  companyName: string;
  taxCode: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  bankAccount: string;
  bankName: string;
  dossierPrefix: string;
  quotePrefix: string;
  defaultRatePerWordVnd: number;
  defaultVatPercent: number;
  quoteValidDays: number;
  defaultTurnaroundDays: number;
  termsNote: string;
  updatedAt: string;
}
