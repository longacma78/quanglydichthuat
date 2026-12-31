export type UserRole = 'customer' | 'translator' | 'reviewer' | 'admin';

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

export interface User {
  id: string;
  username?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  fullName: string;
  phone?: string;
  environment?: UserEnvironment;
  role: UserRole;
  title: string;
  organization: string;
  bio: string;
  avatarUrl: string;
  passwordHash: string;
  passwordSalt: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PublicUser = Omit<User, 'passwordHash' | 'passwordSalt'>;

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
  createdAt: string;
  updatedAt: string;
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
}

export interface Constraint {
  id: string;
  ownerId: string;
  dossierId: string | null;
  title: string;
  type: ConstraintType;
  severity: ConstraintSeverity;
  value: string;
  description: string;
  isActive: boolean;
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
  detail?: string;
}

export interface TranslationVersion {
  id: string;
  ownerId: string;
  dossierId: string;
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

export type ClientRequestStatus =
  | 'new'
  | 'reviewing'
  | 'quoted'
  | 'converted'
  | 'rejected';

export interface ClientRequest {
  id: string;
  trackingCode: string;
  ownerUserId?: string | null;
  customerName: string;
  customerEmail: string;
  organization: string;
  title: string;
  domain: DossierDomain;
  sourceLangCode: string;
  targetLangCode: string;
  priority: DossierPriority;
  deadline: string;
  sourceText: string;
  constraintsNote: string;
  wordCount: number;
  estimatedHours: number;
  estimatedFeeVnd: number;
  status: ClientRequestStatus;
  managerReply: string;
  customerActionNote?: string;
  quoteConfirmedAt?: string | null;
  linkedDossierId: string | null;
  linkedDossierCode: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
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
}

export interface Collaborator {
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
  createdAt: string;
  updatedAt: string;
}

export type QuoteStatus = 'draft' | 'sent' | 'approved' | 'rejected' | 'converted';

export interface Quote {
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

export interface FinanceTransaction {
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

export type HandoverMethod = 'email' | 'in_person' | 'courier' | 'portal';
export type HandoverStatus = 'pending' | 'delivered' | 'confirmed';

export interface HandoverRecord {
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

export interface CalendarEvent {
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
  createdAt: string;
  updatedAt: string;
}

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type TicketCategory = 'revision' | 'quality' | 'delay' | 'billing' | 'support';

export interface SupportTicket {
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

export type NotificationType =
  | 'dossier'
  | 'request'
  | 'quote'
  | 'finance'
  | 'handover'
  | 'ticket'
  | 'deadline'
  | 'system';

export interface AppNotification {
  id: string;
  ownerId: string;
  type: NotificationType;
  title: string;
  message: string;
  linkRoute: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  ownerId: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface CompanySettings {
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
  apkDownloadUrl?: string;
  updatedAt: string;
}

export interface DatabaseSchema {
  users: User[];
  languages: Language[];
  dossiers: Dossier[];
  constraints: Constraint[];
  versions: TranslationVersion[];
  analyses: AnalysisRecord[];
  clientRequests: ClientRequest[];
  customers: Customer[];
  collaborators: Collaborator[];
  quotes: Quote[];
  transactions: FinanceTransaction[];
  handovers: HandoverRecord[];
  calendarEvents: CalendarEvent[];
  tickets: SupportTicket[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  settings: CompanySettings[];
}
