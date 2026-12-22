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

export interface DatabaseSchema {
  users: User[];
  languages: Language[];
  dossiers: Dossier[];
  constraints: Constraint[];
  versions: TranslationVersion[];
  analyses: AnalysisRecord[];
  clientRequests: ClientRequest[];
}
