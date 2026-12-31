export type UserRole = 'customer' | 'translator' | 'reviewer' | 'admin';
export type DossierStatus = 'draft' | 'pending' | 'in_progress' | 'review' | 'approved' | 'archived';
export type DossierPriority = 'low' | 'medium' | 'high' | 'urgent';
export type DossierDomain = 'legal' | 'technical' | 'medical' | 'ui_ux' | 'academic' | 'marketing' | 'business';

export interface PublicUser {
  id: string;
  username?: string;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  title: string;
  organization: string;
  bio: string;
  isDemo?: boolean;
}

export interface Language {
  id: string;
  code: string;
  name: string;
  nativeName: string;
}

export interface DossierItem {
  id: string;
  code: string;
  title: string;
  domain: DossierDomain;
  sourceLangId: string;
  targetLangId: string;
  sourceText: string;
  notes?: string;
  status: DossierStatus;
  priority: DossierPriority;
  deadline: string;
  clientName?: string;
  wordCount?: number;
  versionCount?: number;
  sourceLang?: Language | null;
  targetLang?: Language | null;
}

export interface DossierPayload {
  title: string;
  domain: DossierDomain;
  sourceLangId: string;
  targetLangId: string;
  sourceText: string;
  deadline: string;
  priority: DossierPriority;
  status: DossierStatus;
  clientName?: string;
  notes?: string;
}

export interface DashboardData {
  summary: {
    totalDossiers: number;
    activeCount: number;
    approvedCount: number;
    urgentCount: number;
    totalSourceWords: number;
    flaggedDossierCount: number;
    pendingRequestsCount: number;
  };
  upcomingDeadlines: Array<{
    id: string;
    code: string;
    title: string;
    priority: DossierPriority;
    deadline: string;
    pairLabel: string;
  }>;
}

export interface ClientRequestItem {
  id: string;
  trackingCode: string;
  customerName: string;
  title: string;
  sourceLangCode: string;
  targetLangCode: string;
  deadline: string;
  wordCount: number;
  estimatedFeeVnd: number;
  status: string;
  managerReply: string;
}

export const colors = {
  navy: '#0F172A',
  primary: '#0D9488',
  primaryDark: '#0F766E',
  bg: '#F8FAFC',
  surface: '#FFFFFF',
  border: '#E2E8F0',
  text: '#0F172A',
  textMuted: '#64748B',
  danger: '#DC2626',
  warning: '#D97706',
  info: '#2563EB',
  success: '#059669',
};

export const STATUS_META: Record<string, { label: string; bg: string; color: string }> = {
  draft: { label: 'Bản nháp', bg: '#F1F5F9', color: '#475569' },
  pending: { label: 'Chờ dịch', bg: '#FEF3C7', color: '#B45309' },
  in_progress: { label: 'Đang dịch', bg: '#DBEAFE', color: '#1D4ED8' },
  review: { label: 'Chờ duyệt', bg: '#EDE9FE', color: '#6D28D9' },
  approved: { label: 'Đã duyệt', bg: '#D1FAE5', color: '#047857' },
  archived: { label: 'Lưu trữ', bg: '#E2E8F0', color: '#334155' },
  new: { label: 'Chờ tiếp nhận', bg: '#FEF3C7', color: '#B45309' },
  reviewing: { label: 'Đang xem xét', bg: '#DBEAFE', color: '#1D4ED8' },
  quoted: { label: 'Đã báo giá', bg: '#EDE9FE', color: '#6D28D9' },
  converted: { label: 'Đã chuyển HS', bg: '#D1FAE5', color: '#047857' },
  rejected: { label: 'Từ chối', bg: '#FEE2E2', color: '#B91C1C' },
};

export const PRIORITY_META: Record<string, { label: string; bg: string; color: string }> = {
  low: { label: 'Thấp', bg: '#F1F5F9', color: '#475569' },
  medium: { label: 'Trung bình', bg: '#DBEAFE', color: '#1D4ED8' },
  high: { label: 'Cao', bg: '#FEF3C7', color: '#B45309' },
  urgent: { label: 'Khẩn cấp', bg: '#FEE2E2', color: '#B91C1C' },
};

export const DOMAIN_LABELS: Record<string, string> = {
  legal: 'Pháp lý',
  technical: 'Kỹ thuật',
  medical: 'Y tế',
  ui_ux: 'Giao diện UI',
  academic: 'Học thuật',
  marketing: 'Truyền thông',
  business: 'Kinh doanh',
};

export const ROLE_LABELS: Record<string, string> = {
  customer: 'Khách hàng',
  translator: 'Biên dịch viên',
  reviewer: 'Biên tập / Duyệt',
  admin: 'Quản trị viên',
};
