import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSearch,
  FileText,
  KeyRound,
  Languages as LanguagesIcon,
  Lock,
  LogOut,
  Menu,
  Moon,
  RotateCcw,
  Search,
  Send,
  Sun,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { CustomerProfileModal } from '../components/CustomerProfileModal.tsx';
import { InstallAppButton } from '../components/InstallAppButton.tsx';
import { ConfirmDialog, Modal } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import {
  DOMAIN_LABELS,
  PRIORITY_LABELS,
  REQUEST_STATUS_COLORS,
  REQUEST_STATUS_LABELS,
  STATUS_LABELS,
  USER_ENVIRONMENT_LABELS,
  formatDateTime,
  formatVnd,
  type ClientRequest,
  type ClientRequestStatus,
  type DossierDomain,
  type DossierPriority,
  type PublicCatalogData,
  type User,
  type UserEnvironment,
} from '../types/domain.ts';
import { TranslatorView } from './TranslatorView.tsx';

interface CustomerPortalViewProps {
  user: User | null;
  onAuthenticated: (user: User, message?: string) => void;
  onUserUpdated?: (user: User, message?: string) => void;
  notify?: (message: string, tone?: 'success' | 'error') => void;
  onLogout: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onEnterManager: () => void;
}

const FALLBACK_LANGUAGES: PublicCatalogData['languages'] = [
  { code: 'en', name: 'Tiếng Anh', nativeName: 'English', ratePerWordVnd: 1200 },
  { code: 'vi', name: 'Tiếng Việt', nativeName: 'Tiếng Việt', ratePerWordVnd: 1000 },
  { code: 'ja', name: 'Tiếng Nhật', nativeName: '日本語', ratePerWordVnd: 1800 },
  { code: 'ko', name: 'Tiếng Hàn', nativeName: '한국어', ratePerWordVnd: 1700 },
  { code: 'fr', name: 'Tiếng Pháp', nativeName: 'Français', ratePerWordVnd: 1600 },
  { code: 'zh-CN', name: 'Tiếng Trung Giản Thể', nativeName: '简体中文', ratePerWordVnd: 1500 },
  { code: 'de', name: 'Tiếng Đức', nativeName: 'Deutsch', ratePerWordVnd: 1850 },
  { code: 'es', name: 'Tiếng Tây Ban Nha', nativeName: 'Español', ratePerWordVnd: 1600 },
];

const DOMAIN_MULTIPLIER: Record<DossierDomain, number> = {
  legal: 1.4,
  medical: 1.45,
  technical: 1.25,
  academic: 1.3,
  ui_ux: 1.15,
  business: 1.1,
  marketing: 1.1,
};

const QUICK_SAMPLES: Array<{
  label: string;
  domain: DossierDomain;
  sourceLang: string;
  targetLang: string;
  title: string;
  text: string;
}> = [
  {
    label: 'Pháp lý (EN→VI)',
    domain: 'legal',
    sourceLang: 'en',
    targetLang: 'vi',
    title: 'Dịch điều khoản bảo mật hợp đồng dịch vụ',
    text: 'Neither Party shall disclose any Confidential Information received from the other Party under this Agreement to any third party without prior written consent, except as required by applicable law.',
  },
  {
    label: 'Giao diện UI (EN→VI)',
    domain: 'ui_ux',
    sourceLang: 'en',
    targetLang: 'vi',
    title: 'Bản địa hóa màn hình thanh toán ứng dụng',
    text: 'Complete your payment {{order_id}} within {{minutes}} minutes to keep your discount active. Tap Continue to verify your billing address or cancel at any time.',
  },
  {
    label: 'Y tế (JA→VI)',
    domain: 'medical',
    sourceLang: 'ja',
    targetLang: 'vi',
    title: 'Hướng dẫn an toàn thiết bị xét nghiệm',
    text: '使用前に必ず電源ケーブルの接地を確認してください。異常音や発煙が発生した場合は、直ちに電源を切断し、指定サービス窓口へ連絡してください。',
  },
];

const PROGRESS_STEPS: Array<{ status: ClientRequestStatus; label: string }> = [
  { status: 'new', label: 'Chờ tiếp nhận' },
  { status: 'reviewing', label: 'Đang xem xét' },
  { status: 'quoted', label: 'Đã báo giá' },
  { status: 'converted', label: 'Đã chuyển hồ sơ' },
];

function estimateWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const cjkChars = (trimmed.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g) || []).length;
  const withoutCjk = trimmed.replace(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g, ' ').trim();
  const latinWords = withoutCjk ? withoutCjk.split(/\s+/).filter(Boolean).length : 0;
  return Math.max(latinWords + Math.round(cjkChars / 2), trimmed.length > 0 ? 1 : 0);
}

function defaultDeadlineDate(days = 5): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}T17:00`;
}

function stepIndexForStatus(status: ClientRequestStatus): number {
  const idx = PROGRESS_STEPS.findIndex((s) => s.status === status);
  return idx === -1 ? -1 : idx;
}

const RECENT_CODES_KEY = 'dichhoso-recent-tracking-codes';
const ACCEPTED_TEXT_EXTENSIONS = '.txt,.md,.csv,.json,.html,.xml,.srt';
const MAX_UPLOAD_BYTES = 500 * 1024;

function detectPlaceholders(text: string): string[] {
  const matches = text.match(/\{\{[^}\n]+\}\}|\{[a-zA-Z_][a-zA-Z0-9_]*\}|%[sd]/g);
  return matches ? Array.from(new Set(matches)).slice(0, 12) : [];
}

function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function loadRecentCodes(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_CODES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((c): c is string => typeof c === 'string' && c.length > 0).slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

const FAQ_ITEMS = [
  {
    q: 'Bao lâu tôi sẽ nhận được phản hồi báo giá?',
    a: 'Điều phối viên sẽ xem xét yêu cầu và cập nhật phản hồi cùng báo giá trực tiếp trên mã tra cứu của bạn ngay sau khi tiếp nhận. Khi có báo giá, bạn có thể bấm “Xác nhận báo giá” ngay trong mục Yêu cầu của tôi.',
  },
  {
    q: 'Nội dung tài liệu của tôi có bị công khai không?',
    a: 'Không. Trang tra cứu công khai chỉ hiển thị trạng thái và phản hồi của quản lý; email liên hệ, văn bản gốc và bản dịch đã duyệt luôn được giữ kín và chỉ hiển thị cho chính chủ tài khoản khi đăng nhập.',
  },
  {
    q: 'Tôi có thể tải tệp văn bản hoặc giữ nguyên thuật ngữ riêng không?',
    a: 'Có. Bạn có thể tải trực tiếp các tệp .txt, .md, .csv, .json, .html, .srt lên công cụ ước tính và biểu mẫu gửi yêu cầu. Hệ thống sẽ tự phát hiện biến giữ chỗ như {{order_id}} để bạn đưa vào mục lưu ý thuật ngữ chỉ với một lần bấm.',
  },
  {
    q: 'Làm sao để nhận bản dịch khi hoàn thành hoặc sửa lại yêu cầu?',
    a: 'Đăng nhập tài khoản khách hàng để xem toàn bộ lịch sử trong “Yêu cầu của tôi”: bạn có thể bổ sung ghi chú, đổi hạn mong muốn, hủy yêu cầu đang chờ, gửi lại yêu cầu tương tự hoặc tải bản dịch ngay khi đội ngũ duyệt xong.',
  },
];

export function CustomerPortalView({
  user,
  onAuthenticated,
  onUserUpdated,
  notify,
  onLogout,
  isDark,
  onToggleTheme,
  onEnterManager,
}: CustomerPortalViewProps) {
  type PortalPage = 'home' | 'translator' | 'submit' | 'estimate' | 'track' | 'my-requests' | 'support';
  const VALID_PAGES: PortalPage[] = ['home', 'translator', 'submit', 'estimate', 'track', 'my-requests', 'support'];
  const getInitialPage = (): PortalPage => {
    try {
      const h = window.location.hash.replace(/^#/, '').toLowerCase() as PortalPage;
      if (VALID_PAGES.includes(h)) return h;
    } catch {
      // Ignore hash access errors
    }
    return 'home';
  };

  const [catalog, setCatalog] = useState<PublicCatalogData | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activePage, setActivePage] = useState<PortalPage>(getInitialPage);
  const [translatorDraft, setTranslatorDraft] = useState<{
    sourceText: string;
    sourceLangCode?: string;
    targetLangCode?: string;
    constraintsNote?: string;
  } | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Customer account auth modal state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [authIdentifier, setAuthIdentifier] = useState('khach1234');
  const [authPassword, setAuthPassword] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regFirstName, setRegFirstName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regEnvironment, setRegEnvironment] = useState<UserEnvironment>('student');
  const [authOrg, setAuthOrg] = useState('');
  const [forgotStep, setForgotStep] = useState<'request' | 'verify'>('request');
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotPreviewCode, setForgotPreviewCode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');
  const [myRequests, setMyRequests] = useState<ClientRequest[]>([]);
  const [myRequestsLoading, setMyRequestsLoading] = useState(false);

  // Instant estimator state
  const [estDomain, setEstDomain] = useState<DossierDomain>('legal');
  const [estSourceLang, setEstSourceLang] = useState('en');
  const [estTargetLang, setEstTargetLang] = useState('vi');
  const [estPriority, setEstPriority] = useState<DossierPriority>('medium');
  const [estText, setEstText] = useState(QUICK_SAMPLES[0].text);
  const [estTitle, setEstTitle] = useState(QUICK_SAMPLES[0].title);

  // Tracking lookup state
  const [trackCode, setTrackCode] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [tracked, setTracked] = useState<ClientRequest | null>(null);

  // Submission form state
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [title, setTitle] = useState('');
  const [domain, setDomain] = useState<DossierDomain>('business');
  const [sourceLangCode, setSourceLangCode] = useState('en');
  const [targetLangCode, setTargetLangCode] = useState('vi');
  const [priority, setPriority] = useState<DossierPriority>('medium');
  const [deadline, setDeadline] = useState(defaultDeadlineDate(5));
  const [sourceText, setSourceText] = useState('');
  const [constraintsNote, setConstraintsNote] = useState('');
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedReceipt, setSubmittedReceipt] = useState<ClientRequest | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // File upload refs & labels
  const estFileRef = useRef<HTMLInputElement | null>(null);
  const formFileRef = useRef<HTMLInputElement | null>(null);
  const [estFileName, setEstFileName] = useState('');
  const [estUploadError, setEstUploadError] = useState('');
  const [formFileName, setFormFileName] = useState('');
  const [formUploadError, setFormUploadError] = useState('');

  // Recent tracking codes (guest-friendly)
  const [recentCodes, setRecentCodes] = useState<string[]>(loadRecentCodes);

  // My Requests search/filter & interactive actions
  const [myReqSearch, setMyReqSearch] = useState('');
  const [myReqStatus, setMyReqStatus] = useState<'' | ClientRequestStatus>('');
  const [actionModal, setActionModal] = useState<{
    mode: 'accept_quote' | 'add_note' | 'update_deadline';
    req: ClientRequest;
  } | null>(null);
  const [actionNote, setActionNote] = useState('');
  const [actionDeadline, setActionDeadline] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [cancelTarget, setCancelTarget] = useState<ClientRequest | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [deliverableReq, setDeliverableReq] = useState<ClientRequest | null>(null);
  const [copiedDeliverable, setCopiedDeliverable] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getPublicCatalog()
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch(() => {
        // Fallback static language list remains usable offline
      });
    return () => {
      active = false;
    };
  }, []);

  async function refreshMyRequests() {
    if (!user) {
      setMyRequests([]);
      return;
    }
    setMyRequestsLoading(true);
    try {
      const list = await api.listCustomerRequests();
      setMyRequests(list);
    } catch {
      setMyRequests([]);
    } finally {
      setMyRequestsLoading(false);
    }
  }

  useEffect(() => {
    if (user) {
      setCustomerName((curr) => curr || user.fullName);
      setCustomerEmail((curr) => curr || user.email);
      setOrganization((curr) => curr || user.organization);
      void refreshMyRequests();
    } else {
      setMyRequests([]);
    }
  }, [user]);

  function openCustomerAuthModal(mode: 'login' | 'register' | 'forgot' = 'login') {
    setAuthMode(mode);
    setAuthError('');
    setAuthSuccess('');
    setForgotStep('request');
    setForgotPreviewCode('');
    setResetCode('');
    setNewPassword('');
    setConfirmNewPassword('');
    if (mode === 'forgot') {
      setForgotIdentifier(authIdentifier);
    }
    setAuthModalOpen(true);
  }

  async function handleCustomerAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setAuthLoading(true);
    try {
      if (authMode === 'login') {
        const res = await api.login({ identifier: authIdentifier.trim(), password: authPassword });
        onAuthenticated(res.user);
        setAuthModalOpen(false);
        setAuthPassword('');
      } else if (authMode === 'register') {
        const res = await api.registerCustomer({
          username: regUsername.trim(),
          password: authPassword,
          lastName: regLastName.trim(),
          firstName: regFirstName.trim(),
          phone: regPhone.trim(),
          email: regEmail.trim(),
          environment: regEnvironment,
          organization: authOrg.trim() || undefined,
        });
        onAuthenticated(res.user, 'Đã tạo và đăng nhập tài khoản khách hàng.');
        setAuthModalOpen(false);
        setAuthPassword('');
      } else if (authMode === 'forgot') {
        if (forgotStep === 'request') {
          const res = await api.forgotPassword({
            identifier: forgotIdentifier.trim(),
            email: forgotEmail.trim(),
            phone: forgotPhone.trim() || undefined,
          });
          setForgotPreviewCode(res.data.previewCode);
          setResetCode('');
          setForgotStep('verify');
          setAuthSuccess(
            res.message || 'Đã tạo mã xác nhận đặt lại mật khẩu (hiệu lực 10 phút).',
          );
        } else {
          if (newPassword.length < 6) {
            setAuthError('Mật khẩu mới cần tối thiểu 6 ký tự.');
            setAuthLoading(false);
            return;
          }
          if (newPassword !== confirmNewPassword) {
            setAuthError('Xác nhận mật khẩu mới chưa khớp.');
            setAuthLoading(false);
            return;
          }
          const res = await api.resetPassword({
            identifier: forgotIdentifier.trim(),
            email: forgotEmail.trim(),
            resetCode: resetCode.trim(),
            newPassword,
          });
          setAuthIdentifier(forgotIdentifier.trim());
          setAuthPassword('');
          setAuthMode('login');
          setForgotStep('request');
          setForgotPreviewCode('');
          setAuthSuccess(
            res.message || 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
          );
        }
      }
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Không thể xác thực tài khoản.');
    } finally {
      setAuthLoading(false);
    }
  }

  const languages = catalog?.languages?.length ? catalog.languages : FALLBACK_LANGUAGES;
  const sampleCodes = catalog?.sampleTrackingCodes ?? ['YC-2026-001', 'YC-2026-002', 'YC-2026-003'];

  const estimate = useMemo(() => {
    const words = estimateWords(estText);
    const langMeta =
      languages.find((l) => l.code === estSourceLang) ??
      languages.find((l) => l.code === estTargetLang);
    const baseRate = langMeta?.ratePerWordVnd ?? 1400;
    const domainMult = DOMAIN_MULTIPLIER[estDomain] ?? 1.15;
    const priorityMult = estPriority === 'urgent' ? 1.35 : estPriority === 'high' ? 1.15 : 1.0;
    const speed =
      estDomain === 'legal' || estDomain === 'medical'
        ? 220
        : estDomain === 'technical' || estDomain === 'academic'
          ? 280
          : 360;
    const hours = words > 0 ? Number(Math.max(0.5, words / speed).toFixed(1)) : 0;
    const rawFee = words * baseRate * domainMult * priorityMult;
    const fee = words > 0 ? Math.max(50000, Math.round(rawFee / 10000) * 10000) : 0;
    return { words, baseRate, hours, fee, domainMult, priorityMult };
  }, [estText, estSourceLang, estTargetLang, estDomain, estPriority, languages]);

  const formEstimate = useMemo(() => {
    const words = estimateWords(sourceText);
    const langMeta =
      languages.find((l) => l.code === sourceLangCode) ??
      languages.find((l) => l.code === targetLangCode);
    const baseRate = langMeta?.ratePerWordVnd ?? 1400;
    const domainMult = DOMAIN_MULTIPLIER[domain] ?? 1.15;
    const priorityMult = priority === 'urgent' ? 1.35 : priority === 'high' ? 1.15 : 1.0;
    const fee = words > 0 ? Math.max(50000, Math.round((words * baseRate * domainMult * priorityMult) / 10000) * 10000) : 0;
    return { words, fee };
  }, [sourceText, sourceLangCode, targetLangCode, domain, priority, languages]);

  useEffect(() => {
    const onHashChange = () => {
      const h = window.location.hash.replace(/^#/, '').toLowerCase() as PortalPage;
      if (VALID_PAGES.includes(h)) {
        setActivePage(h);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  function navigatePage(page: PortalPage) {
    setMobileMenuOpen(false);
    setActivePage(page);
    try {
      if (window.location.hash !== `#${page}`) {
        window.history.pushState(null, '', `#${page}`);
      }
    } catch {
      // Ignore history restrictions
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function scrollToSection(id: string) {
    const map: Record<string, PortalPage> = {
      home: 'home',
      services: 'home',
      translator: 'translator',
      submit: 'submit',
      estimate: 'estimate',
      track: 'track',
      'my-requests': 'my-requests',
      support: 'support',
    };
    navigatePage(map[id] ?? 'home');
  }

  function sendTextToTranslator(payload: {
    sourceText: string;
    sourceLangCode?: string;
    targetLangCode?: string;
    constraintsNote?: string;
  }) {
    setTranslatorDraft(payload);
    navigatePage('translator');
  }

  const detectedPlaceholders = useMemo(() => detectPlaceholders(sourceText), [sourceText]);

  const filteredMyRequests = useMemo(() => {
    const q = myReqSearch.trim().toLowerCase();
    return myRequests.filter((item) => {
      if (myReqStatus && item.status !== myReqStatus) return false;
      if (!q) return true;
      return (
        item.trackingCode.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        (item.linkedDossierCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [myRequests, myReqSearch, myReqStatus]);

  function rememberTrackingCode(code: string) {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setRecentCodes((prev) => {
      const next = [clean, ...prev.filter((c) => c !== clean)].slice(0, 5);
      try {
        localStorage.setItem(RECENT_CODES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  function clearRecentCodes() {
    setRecentCodes([]);
    try {
      localStorage.removeItem(RECENT_CODES_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function handleFileUpload(e: ChangeEvent<HTMLInputElement>, target: 'estimate' | 'form') {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const setErr = target === 'estimate' ? setEstUploadError : setFormUploadError;
    setErr('');
    if (file.size > MAX_UPLOAD_BYTES) {
      setErr('Tệp vượt quá giới hạn 500 KB. Vui lòng tách nhỏ hoặc dán phần nội dung chính.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '').replace(/^\uFEFF/, '').trim();
      if (!content) {
        setErr('Tệp không có nội dung văn bản.');
        return;
      }
      const trimmed = content.slice(0, 100000);
      const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      if (target === 'estimate') {
        setEstFileName(file.name);
        setEstText(trimmed);
        if (baseTitle.length >= 1) setEstTitle(baseTitle);
      } else {
        setFormFileName(file.name);
        setSourceText(trimmed);
        if (!title.trim() && baseTitle.length >= 1) setTitle(baseTitle);
      }
      notify?.(`Đã nạp nội dung từ tệp ${file.name}.`);
    };
    reader.onerror = () => {
      setErr('Không thể đọc tệp này. Hãy dùng tệp văn bản UTF-8.');
    };
    reader.readAsText(file, 'utf-8');
  }

  function addPlaceholdersToNotes() {
    if (detectedPlaceholders.length === 0) return;
    const snippet = `Giữ nguyên các biến: ${detectedPlaceholders.join(', ')}.`;
    setConstraintsNote((curr) => (curr.includes(snippet) ? curr : curr ? `${curr}\n${snippet}` : snippet));
    notify?.('Đã thêm danh sách biến giữ chỗ vào ô lưu ý thuật ngữ.');
  }

  function downloadReceiptFile(reqItem: ClientRequest) {
    const lines = [
      'PHIẾU BIÊN NHẬN YÊU CẦU DỊCH THUẬT — DỊCHHỒSƠ',
      '================================================',
      `Mã tra cứu: ${reqItem.trackingCode}`,
      `Trạng thái: ${REQUEST_STATUS_LABELS[reqItem.status]}`,
      `Tiêu đề: ${reqItem.title}`,
      `Lĩnh vực: ${DOMAIN_LABELS[reqItem.domain]}`,
      `Cặp ngôn ngữ: ${langName(reqItem.sourceLangCode)} -> ${langName(reqItem.targetLangCode)}`,
      `Mức ưu tiên: ${PRIORITY_LABELS[reqItem.priority]}`,
      `Số từ ước tính: ${reqItem.wordCount} từ`,
      `Thời gian dự kiến: ~${reqItem.estimatedHours} giờ làm việc`,
      `Chi phí dự kiến: ${formatVnd(reqItem.estimatedFeeVnd)}`,
      `Ngày giờ tiếp nhận: ${formatDateTime(reqItem.createdAt)}`,
      `Hạn mong muốn: ${formatDateTime(reqItem.deadline)}`,
      reqItem.linkedDossierCode ? `Mã hồ sơ chính thức: ${reqItem.linkedDossierCode}` : '',
      reqItem.managerReply ? `\nPhản hồi từ quản lý:\n${reqItem.managerReply}` : '',
    ].filter(Boolean);
    downloadTextFile(`phieu-yeu-cau-${reqItem.trackingCode}.txt`, lines.join('\n'));
    notify?.(`Đã tải phiếu biên nhận ${reqItem.trackingCode}.`);
  }

  function reuseRequestToForm(reqItem: ClientRequest) {
    setDomain(reqItem.domain);
    setSourceLangCode(reqItem.sourceLangCode);
    setTargetLangCode(reqItem.targetLangCode);
    setPriority(reqItem.priority);
    setTitle(`${reqItem.title} (Mới)`);
    if (reqItem.sourceText) setSourceText(reqItem.sourceText);
    if (reqItem.constraintsNote) setConstraintsNote(reqItem.constraintsNote);
    setDeadline(defaultDeadlineDate(5));
    setSubmittedReceipt(null);
    scrollToSection('submit');
    notify?.(`Đã điền lại thông tin từ ${reqItem.trackingCode}.`);
  }

  function openCustomerAction(
    mode: 'accept_quote' | 'add_note' | 'update_deadline',
    reqItem: ClientRequest,
  ) {
    setActionModal({ mode, req: reqItem });
    setActionNote('');
    setActionDeadline(
      reqItem.deadline && reqItem.deadline.includes('T')
        ? reqItem.deadline.slice(0, 16)
        : reqItem.deadline
          ? `${reqItem.deadline}T17:00`
          : defaultDeadlineDate(5),
    );
    setActionError('');
  }

  async function handleSubmitCustomerAction(e: FormEvent) {
    e.preventDefault();
    if (!actionModal) return;
    setActionError('');
    setActionLoading(true);
    try {
      const res = await api.respondCustomerRequest(actionModal.req.id, {
        action: actionModal.mode,
        note: actionNote.trim() || undefined,
        deadline: actionModal.mode === 'update_deadline' ? actionDeadline : undefined,
      });
      setMyRequests((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
      if (tracked?.trackingCode === res.data.trackingCode) {
        setTracked(res.data);
      }
      setActionModal(null);
      notify?.(res.message || 'Đã cập nhật yêu cầu.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Không thể thực hiện thao tác.');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleConfirmCancelRequest() {
    if (!cancelTarget) return;
    setCancelLoading(true);
    try {
      const res = await api.respondCustomerRequest(cancelTarget.id, { action: 'cancel' });
      setMyRequests((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
      if (tracked?.trackingCode === res.data.trackingCode) {
        setTracked(res.data);
      }
      setCancelTarget(null);
      notify?.(res.message || 'Đã hủy yêu cầu dịch thuật.');
    } catch (err) {
      notify?.(err instanceof ApiError ? err.message : 'Không thể hủy yêu cầu.', 'error');
    } finally {
      setCancelLoading(false);
    }
  }

  function applyEstimateToForm() {
    setDomain(estDomain);
    setSourceLangCode(estSourceLang);
    setTargetLangCode(estTargetLang);
    setPriority(estPriority);
    if (estTitle) setTitle(estTitle);
    setSourceText(estText);
    setSubmittedReceipt(null);
    scrollToSection('submit');
  }

  async function runTrack(codeInput?: string) {
    const code = (codeInput ?? trackCode).trim().toUpperCase();
    if (!code) {
      setTrackError('Vui lòng nhập mã tra cứu (ví dụ: YC-2026-001).');
      return;
    }
    setTrackCode(code);
    setTrackError('');
    setTrackLoading(true);
    try {
      const data = await api.trackPublicRequest(code);
      setTracked(data);
      rememberTrackingCode(code);
    } catch (err) {
      setTracked(null);
      setTrackError(err instanceof ApiError ? err.message : 'Không thể tra cứu mã này lúc này.');
    } finally {
      setTrackLoading(false);
    }
  }

  function handleTrackSubmit(e: FormEvent) {
    e.preventDefault();
    void runTrack();
  }

  async function handleSubmitRequest(e: FormEvent) {
    e.preventDefault();
    setSubmitError('');
    if (sourceLangCode === targetLangCode) {
      setSubmitError('Ngôn ngữ nguồn và ngôn ngữ đích không được trùng nhau.');
      return;
    }
    setSubmitLoading(true);
    try {
      const res = await api.submitPublicRequest({
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        organization: organization.trim() || undefined,
        title: title.trim(),
        domain,
        sourceLangCode,
        targetLangCode,
        priority,
        deadline,
        sourceText: sourceText.trim(),
        constraintsNote: constraintsNote.trim() || undefined,
      });
      setSubmittedReceipt(res.data);
      setTrackCode(res.data.trackingCode);
      rememberTrackingCode(res.data.trackingCode);
      setCopiedCode(false);
      setFormFileName('');
      if (user) {
        void refreshMyRequests();
      }
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : 'Không thể gửi yêu cầu. Vui lòng thử lại.',
      );
    } finally {
      setSubmitLoading(false);
    }
  }

  function handleCopyCode(code: string) {
    try {
      void navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  }

  function resetFormForNewRequest() {
    setSubmittedReceipt(null);
    setTitle('');
    setSourceText('');
    setConstraintsNote('');
    setFormFileName('');
    setFormUploadError('');
    setSubmitError('');
  }

  function langName(code: string): string {
    return languages.find((l) => l.code === code)?.name ?? code.toUpperCase();
  }

  const activeStepIdx = tracked ? stepIndexForStatus(tracked.status) : -1;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0C1118] text-slate-900 dark:text-slate-100">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#131A24]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
        {/* Top brand & account actions row */}
        <div className="max-w-[1280px] mx-auto h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Zone 1: Wordmark */}
          <button
            type="button"
            onClick={() => navigatePage('home')}
            className="flex items-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#1E3A5F] to-[#2B5B84] text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              DịchHồSơ
            </span>
          </button>

          {/* Zone 2: Theme toggle + Customer Auth + Manager Portal CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {user ? (
              <div className="hidden sm:flex items-center gap-1 pl-1 pr-1.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0C1118]">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 max-w-[160px] truncate transition-colors cursor-pointer"
                  title="Chỉnh sửa tài khoản khách hàng"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-[#8DC0EE] shrink-0" />
                  <span className="truncate">{user.fullName}</span>
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="p-1.5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openCustomerAuthModal('login')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Đăng nhập khách</span>
              </button>
            )}
            <button
              type="button"
              onClick={onEnterManager}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{user && user.role !== 'customer' ? 'Về quản lý' : 'Trang quản lý'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="sm:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              aria-label="Mở menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Always-visible primary navigation bar at the top (1 tab = 1 dedicated page) */}
        <div className="border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/90 dark:bg-[#0F151E]/95">
          <nav
            aria-label="Điều hướng chính"
            className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-1 sm:gap-1.5 overflow-x-auto py-1.5"
          >
            {(
              [
                { id: 'home', label: 'Trang chủ' },
                { id: 'translator', label: 'Dịch nhanh' },
                { id: 'submit', label: 'Gửi yêu cầu' },
                { id: 'estimate', label: 'Ước tính' },
                { id: 'track', label: 'Tra cứu' },
                { id: 'my-requests', label: 'Yêu cầu của tôi' },
                { id: 'support', label: 'Hỗ trợ' },
              ] as Array<{ id: PortalPage; label: string }>
            ).map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigatePage(item.id)}
                  className={`px-3 py-1.5 text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#1E3A5F] text-white font-semibold dark:bg-[#2B5B84]'
                      : 'font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 hover:bg-slate-200/70 dark:hover:text-white dark:hover:bg-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onEnterManager}
              className="ml-auto px-3 py-1.5 text-sm font-semibold text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user && user.role !== 'customer' ? 'Về quản lý →' : 'Trang quản lý →'}
            </button>
          </nav>
        </div>

        {/* Small-screen account & install dropdown */}
        {mobileMenuOpen && (
          <div className="sm:hidden bg-white dark:bg-[#131A24] border-t border-slate-200 dark:border-slate-800 px-4 py-3 space-y-2">
            <InstallAppButton variant="menu" onBeforeOpen={() => setMobileMenuOpen(false)} />
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setProfileModalOpen(true);
                  }}
                  className="block w-full text-left px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Tài khoản ({user.fullName})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="block w-full text-left px-3 py-2 text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                >
                  Đăng xuất
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openCustomerAuthModal('login');
                }}
                className="block w-full text-left px-3 py-2 text-sm font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Đăng nhập / Đăng ký khách hàng
              </button>
            )}
          </div>
        )}
      </header>

      {activePage === 'translator' ? (
        <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
          <TranslatorView
            mode="customer"
            initialPayload={translatorDraft}
            onConsumeInitial={() => setTranslatorDraft(null)}
            onBack={() => navigatePage('home')}
            onSendToRequest={(payload) => {
              setSourceText(payload.sourceText);
              setSourceLangCode(payload.sourceLangCode);
              setTargetLangCode(payload.targetLangCode);
              setConstraintsNote(payload.constraintsNote);
              setSubmittedReceipt(null);
              navigatePage('submit');
            }}
          />
        </main>
      ) : (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
        {/* HOME PAGE */}
        {activePage === 'home' && (
        <div className="space-y-12">
        <section>
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F223A] to-[#1E3A5F] border border-slate-200/80 dark:border-slate-800 aspect-[16/10] sm:aspect-[16/8] lg:aspect-[16/7] max-h-[540px] w-full flex items-end">
            <img
              src="/src/assets/images/customer_portal_hero_1797812936344.jpg"
              alt="Không gian biên dịch chuyên nghiệp với bản thảo song ngữ"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/72 to-slate-950/28" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />

            <div className="relative z-10 p-6 sm:p-10 lg:p-14 max-w-2xl text-white">
              <p className="text-xs sm:text-sm font-medium tracking-wide text-slate-300">
                Cổng khách hàng · DịchHồSơ
              </p>
              <h1 className="mt-3 font-display text-3xl sm:text-4xl lg:text-[46px] font-semibold leading-[1.12] tracking-tight text-balance">
                Dịch thuật chuẩn xác, kiểm soát từng thuật ngữ và phiên bản.
              </h1>
              <p className="mt-4 text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-xl">
                Gửi tài liệu trực tuyến, ước tính chi phí ngay trên trình duyệt và theo dõi tiến độ bằng mã tra cứu riêng — đồng bộ trực tiếp với đội ngũ biên dịch.
              </p>
              <div className="mt-6 sm:mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => scrollToSection('submit')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-950 bg-white hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <span>Gửi yêu cầu dịch</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <InstallAppButton variant="hero" />
                <button
                  type="button"
                  onClick={() => scrollToSection('track')}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-200 hover:text-white underline underline-offset-4 transition-colors cursor-pointer"
                >
                  Tra cứu tiến độ
                </button>
              </div>
            </div>
          </div>

          {/* Customer Quick Action Bar (replaces heavy statistics strip) */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:grid-rows-2 lg:grid-rows-1 lg:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={() => navigatePage('translator')}
              className="p-5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
            >
              <LanguagesIcon className="w-4 h-4 text-[#1E3A5F] dark:text-[#8DC0EE]" />
              <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#1E3A5F] dark:group-hover:text-[#8DC0EE]">
                Dịch nhanh song song
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Một bên nhập văn bản, một bên nhận bản dịch ngay
              </div>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('submit')}
              className="p-5 text-left sm:border-l lg:border-l-0 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
            >
              <Send className="w-4 h-4 text-[#1E3A5F] dark:text-[#8DC0EE]" />
              <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#1E3A5F] dark:group-hover:text-[#8DC0EE]">
                Gửi tài liệu cần dịch
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Nhập nội dung, yêu cầu riêng và nhận mã tra cứu ngay
              </div>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('estimate')}
              className="p-5 text-left sm:border-t lg:border-t-0 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
            >
              <Calculator className="w-4 h-4 text-[#1E3A5F] dark:text-[#8DC0EE]" />
              <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#1E3A5F] dark:group-hover:text-[#8DC0EE]">
                Ước tính chi phí nhanh
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Dán văn bản để xem chi phí và thời gian dự kiến
              </div>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('track')}
              className="p-5 text-left sm:border-t sm:border-l lg:border-t-0 lg:border-l-0 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
            >
              <FileSearch className="w-4 h-4 text-[#1E3A5F] dark:text-[#8DC0EE]" />
              <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#1E3A5F] dark:group-hover:text-[#8DC0EE]">
                Tra cứu tiến độ
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Xem trạng thái xử lý và phản hồi kèm ngày giờ
              </div>
            </button>
          </div>
        </section>

        {/* Simple Customer Flow & Supported Languages */}
        <section id="services" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE]">
                Đơn giản & minh bạch
              </p>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Quy trình gửi yêu cầu dành cho khách hàng
              </h2>
            </div>
            <button
              type="button"
              onClick={() => scrollToSection('submit')}
              className="text-sm font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer self-start md:self-auto whitespace-nowrap"
            >
              Bắt đầu gửi yêu cầu →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <div className="text-xs font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">Bước 1</div>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Gửi nội dung & yêu cầu riêng
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Chọn cặp ngôn ngữ, lĩnh vực, hạn mong muốn và ghi chú các thuật ngữ hoặc văn phong bạn cần giữ nguyên.
              </p>
            </div>
            <div className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <div className="text-xs font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">Bước 2</div>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Nhận báo giá & xác nhận
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Đội ngũ biên dịch xem xét tài liệu, gửi báo giá chính thức và lịch bàn giao trực tiếp lên mã tra cứu của bạn.
              </p>
            </div>
            <div className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <div className="text-xs font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">Bước 3</div>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Theo dõi & phản hồi
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Tra cứu trạng thái bất cứ lúc nào hoặc đăng nhập tài khoản khách hàng để xem lại toàn bộ các yêu cầu đã gửi.
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Ngôn ngữ hỗ trợ
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Chọn nhanh một ngôn ngữ để đưa vào biểu mẫu gửi yêu cầu dịch thuật
                </p>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('estimate')}
                className="text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap self-start sm:self-auto"
              >
                Mở công cụ ước tính →
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {languages.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => {
                    setSourceLangCode(lang.code);
                    if (targetLangCode === lang.code) {
                      setTargetLangCode(lang.code === 'vi' ? 'en' : 'vi');
                    }
                    scrollToSection('submit');
                  }}
                  className="p-3.5 text-left rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#1E3A5F] dark:hover:border-[#60A5FA] hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                >
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {lang.name}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {lang.nativeName}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
        </div>
        )}

        {/* ESTIMATE PAGE */}
        {activePage === 'estimate' && (
        <section id="estimate" className="scroll-mt-24">
          <div className="mb-6">
            <p className="text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE]">
              Công cụ ước tính nhanh
            </p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Tính nhanh số từ, thời gian và chi phí dự kiến
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Dán đoạn văn bản hoặc chọn mẫu thử:
                </span>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  {QUICK_SAMPLES.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => {
                        setEstDomain(s.domain);
                        setEstSourceLang(s.sourceLang);
                        setEstTargetLang(s.targetLang);
                        setEstTitle(s.title);
                        setEstText(s.text);
                      }}
                      className="text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 font-medium cursor-pointer"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ngôn ngữ nguồn
                  </label>
                  <select
                    value={estSourceLang}
                    onChange={(e) => setEstSourceLang(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  >
                    {languages.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ngôn ngữ đích
                  </label>
                  <select
                    value={estTargetLang}
                    onChange={(e) => setEstTargetLang(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  >
                    {languages.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Lĩnh vực
                  </label>
                  <select
                    value={estDomain}
                    onChange={(e) => setEstDomain(e.target.value as DossierDomain)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  >
                    {(Object.keys(DOMAIN_LABELS) as DossierDomain[]).map((d) => (
                      <option key={d} value={d}>
                        {DOMAIN_LABELS[d]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Tiến độ
                  </label>
                  <select
                    value={estPriority}
                    onChange={(e) => setEstPriority(e.target.value as DossierPriority)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  >
                    {(Object.keys(PRIORITY_LABELS) as DossierPriority[]).map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <textarea
                rows={5}
                value={estText}
                onChange={(e) => setEstText(e.target.value)}
                placeholder="Dán nội dung bạn muốn ước tính vào đây..."
                className="w-full px-3.5 py-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:bg-white dark:focus:bg-[#131A24] focus:outline-none leading-relaxed"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3">
                  <input
                    ref={estFileRef}
                    type="file"
                    accept={ACCEPTED_TEXT_EXTENSIONS}
                    onChange={(e) => handleFileUpload(e, 'estimate')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => estFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer font-medium"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Tải tệp văn bản</span>
                  </button>
                  <span className="text-slate-500 dark:text-slate-400">
                    {estFileName ? `Đã nạp: ${estFileName}` : '.txt, .md, .csv, .json, .srt (tối đa 500 KB)'}
                  </span>
                </div>
                {estUploadError && (
                  <span className="text-red-700 dark:text-red-400">{estUploadError}</span>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Kết quả ước tính sơ bộ
                </h3>
                <div className="mt-5 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Chi phí dự kiến (làm tròn 10.000đ)
                  </div>
                  <div className="mt-1 font-mono tabular-nums text-3xl sm:text-4xl font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">
                    {formatVnd(estimate.fee)}
                  </div>
                </div>

                <dl className="mt-5 space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">Số từ ước tính</dt>
                    <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {estimate.words} từ
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">Thời gian hoàn thành dự kiến</dt>
                    <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      ~{estimate.hours} giờ làm việc
                    </dd>
                  </div>
                </dl>
                <p className="mt-5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Mức giá mang tính tham khảo. Điều phối viên sẽ xác nhận chi phí chính thức và lịch giao ngay sau khi tiếp nhận yêu cầu.
                </p>
              </div>

              <div className="mt-6 space-y-2.5">
                <button
                  type="button"
                  onClick={applyEstimateToForm}
                  disabled={estSourceLang === estTargetLang || !estText.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  <span>Đưa vào biểu mẫu gửi yêu cầu</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    sendTextToTranslator({
                      sourceText: estText,
                      sourceLangCode: estSourceLang,
                      targetLangCode: estTargetLang,
                    })
                  }
                  disabled={estSourceLang === estTargetLang || !estText.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1E3A5F] dark:text-[#9AC6ED] bg-white dark:bg-[#131A24] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  <LanguagesIcon className="w-4 h-4" />
                  <span>Dịch thử ngay bằng Dịch nhanh</span>
                </button>
              </div>
            </div>
          </div>
        </section>
        )}

        {/* TRACK PAGE */}
        {activePage === 'track' && (
        <section id="track" className="scroll-mt-24">
          <div className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 lg:p-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-xl">
                <div className="flex items-center gap-2 text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE]">
                  <FileSearch className="w-4 h-4" />
                  <span>Tra cứu tiến độ công khai</span>
                </div>
                <h2 className="mt-2 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  Kiểm tra trạng thái hồ sơ bằng mã tra cứu
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Hệ thống chỉ hiển thị tiến độ xử lý và phản hồi từ quản lý — email cá nhân và nội dung tài liệu gốc luôn được bảo mật.
                </p>
              </div>

              <form onSubmit={handleTrackSubmit} className="w-full lg:w-auto lg:min-w-[400px]">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={trackCode}
                      onChange={(e) => setTrackCode(e.target.value.toUpperCase())}
                      placeholder="Nhập mã, VD: YC-2026-001"
                      className="w-full pl-9 pr-3 py-2.5 text-sm font-mono uppercase rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:bg-white dark:focus:bg-[#131A24] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={trackLoading}
                    className="px-5 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {trackLoading ? 'Đang tìm...' : 'Tra cứu'}
                  </button>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>Mã mẫu:</span>
                  {sampleCodes.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => void runTrack(code)}
                      className="font-mono text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer"
                    >
                      {code}
                    </button>
                  ))}
                </div>
                {recentCodes.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>Tra cứu gần đây:</span>
                    {recentCodes.map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => void runTrack(code)}
                        className="font-mono text-slate-700 dark:text-slate-300 hover:text-[#1E3A5F] dark:hover:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer"
                      >
                        {code}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={clearRecentCodes}
                      className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    >
                      Xóa
                    </button>
                  </div>
                )}
              </form>
            </div>

            {trackError && (
              <div
                role="alert"
                className="mt-6 px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg"
              >
                {trackError}
              </div>
            )}

            {tracked && (
              <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-mono font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">
                        {tracked.trackingCode}
                      </span>
                      <span className={`font-semibold ${REQUEST_STATUS_COLORS[tracked.status]}`}>
                        {REQUEST_STATUS_LABELS[tracked.status]}
                      </span>
                      {tracked.linkedDossierCode && (
                        <span className="font-mono text-emerald-700 dark:text-emerald-400">
                          Hồ sơ: {tracked.linkedDossierCode}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {tracked.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      {tracked.organization} · {DOMAIN_LABELS[tracked.domain]} ·{' '}
                      {langName(tracked.sourceLangCode)} → {langName(tracked.targetLangCode)}
                    </p>
                  </div>
                  <div className="text-left md:text-right shrink-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Chi phí dự kiến</div>
                    <div className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-slate-100">
                      {formatVnd(tracked.estimatedFeeVnd)}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {tracked.wordCount} từ · Hạn {formatDateTime(tracked.deadline)}
                    </div>
                  </div>
                </div>

                {/* Progress Timeline */}
                {tracked.status === 'rejected' ? (
                  <div className="mt-6 px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg">
                    Yêu cầu này hiện đã tạm từ chối. Vui lòng xem ghi chú từ quản lý bên dưới hoặc gửi lại yêu cầu mới.
                  </div>
                ) : (
                  <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {PROGRESS_STEPS.map((step, idx) => {
                      const done = idx <= activeStepIdx;
                      const current = idx === activeStepIdx;
                      return (
                        <div key={step.status} className="space-y-2">
                          <div
                            className={`h-1.5 rounded-full ${
                              done
                                ? 'bg-[#1E3A5F] dark:bg-[#60A5FA]'
                                : 'bg-slate-200 dark:bg-slate-800'
                            }`}
                          />
                          <div
                            className={`text-xs ${
                              current
                                ? 'font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]'
                                : done
                                  ? 'font-medium text-slate-800 dark:text-slate-200'
                                  : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {idx + 1}. {step.label}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-6 p-4 rounded-xl bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Phản hồi từ đội ngũ quản lý
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {tracked.managerReply
                      ? tracked.managerReply
                      : 'Yêu cầu đang chờ bộ phận điều phối xem xét và phản hồi báo giá chi tiết.'}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span>Ngày gửi: {formatDateTime(tracked.createdAt)}</span>
                      <span>Cập nhật lần cuối: {formatDateTime(tracked.updatedAt)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadReceiptFile(tracked)}
                      className="font-sans inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Tải phiếu biên nhận</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
        )}

        {/* MY REQUESTS PAGE */}
        {activePage === 'my-requests' && (
          <section id="my-requests" className="scroll-mt-24">
            <div className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 lg:p-10 space-y-6">
            {!user ? (
              <div className="py-10 text-center max-w-md mx-auto space-y-4">
                <div className="w-12 h-12 rounded-xl bg-[#1E3A5F]/10 dark:bg-[#2B5B84]/25 text-[#1E3A5F] dark:text-[#9AC6ED] flex items-center justify-center mx-auto">
                  <UserIcon className="w-6 h-6" />
                </div>
                <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  Yêu cầu của tôi
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Đăng nhập tài khoản khách hàng để xem toàn bộ lịch sử yêu cầu, xác nhận báo giá, bổ sung ghi chú và tải bản dịch đã duyệt.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError('');
                      setAuthModalOpen(true);
                    }}
                    className="px-5 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] rounded-lg transition-colors cursor-pointer"
                  >
                    Đăng nhập khách hàng
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePage('track')}
                    className="px-4 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  >
                    Tra cứu bằng mã
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
                      Yêu cầu của tôi
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {user.email} · Quản lý, xác nhận báo giá, bổ sung ghi chú và tải bản dịch đã duyệt.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setProfileModalOpen(true)}
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline underline-offset-4 cursor-pointer"
                    >
                      Sửa thông tin
                    </button>
                    <button
                      type="button"
                      onClick={() => void refreshMyRequests()}
                      className="text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer"
                    >
                      Làm mới
                    </button>
                  </div>
                </div>

                {myRequests.length > 0 && (
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0">
                      {(
                        [
                          { id: '', label: 'Tất cả' },
                          { id: 'new', label: 'Chờ tiếp nhận' },
                          { id: 'reviewing', label: 'Đang xem xét' },
                          { id: 'quoted', label: 'Đã báo giá' },
                          { id: 'converted', label: 'Đã chuyển hồ sơ' },
                        ] as Array<{ id: '' | ClientRequestStatus; label: string }>
                      ).map((tab) => {
                        const active = myReqStatus === tab.id;
                        return (
                          <button
                            key={tab.id || 'all'}
                            type="button"
                            onClick={() => setMyReqStatus(tab.id)}
                            className={`px-3 py-1.5 text-xs rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              active
                                ? 'bg-[#1E3A5F] text-white dark:bg-[#2B5B84] font-medium'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="relative w-full md:w-64 shrink-0">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={myReqSearch}
                        onChange={(e) => setMyReqSearch(e.target.value)}
                        placeholder="Tìm mã YC, tiêu đề..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {myRequestsLoading ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Đang tải...</p>
                ) : myRequests.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Bạn chưa gửi yêu cầu dịch thuật nào từ tài khoản này. Hãy sử dụng biểu mẫu bên dưới để tạo yêu cầu mới.
                  </p>
                ) : filteredMyRequests.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Không có yêu cầu nào khớp bộ lọc hiện tại.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {filteredMyRequests.map((reqItem) => {
                      const canCancel = reqItem.status === 'new' || reqItem.status === 'quoted';
                      const canEditNote = reqItem.status !== 'rejected';
                      const canUpdateDeadline = reqItem.status !== 'converted' && reqItem.status !== 'rejected';
                      return (
                        <div
                          key={reqItem.id}
                          className="p-4 bg-slate-50/50 dark:bg-[#0C1118]/50 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                                <span className="font-mono font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">
                                  {reqItem.trackingCode}
                                </span>
                                <span className={`font-semibold ${REQUEST_STATUS_COLORS[reqItem.status]}`}>
                                  {REQUEST_STATUS_LABELS[reqItem.status]}
                                </span>
                                {reqItem.linkedDossierCode && (
                                  <span className="font-mono text-emerald-700 dark:text-emerald-400">
                                    Hồ sơ: {reqItem.linkedDossierCode}
                                    {reqItem.linkedDossierStatus
                                      ? ` (${STATUS_LABELS[reqItem.linkedDossierStatus]})`
                                      : ''}
                                  </span>
                                )}
                                {reqItem.quoteConfirmedAt && (
                                  <span className="text-emerald-700 dark:text-emerald-400">
                                    · Đã xác nhận báo giá
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                                {reqItem.title}
                              </div>
                              {reqItem.managerReply && (
                                <div className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                                  Phản hồi: {reqItem.managerReply}
                                </div>
                              )}
                            </div>
                            <div className="text-left sm:text-right shrink-0">
                              <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {formatVnd(reqItem.estimatedFeeVnd)}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                                Gửi lúc {formatDateTime(reqItem.createdAt)}
                              </div>
                              <div className="text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums mt-0.5">
                                Hạn {formatDateTime(reqItem.deadline)}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80 text-xs">
                            <button
                              type="button"
                              onClick={() => void runTrack(reqItem.trackingCode)}
                              className="font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer"
                            >
                              Xem tiến độ
                            </button>
                            {reqItem.status === 'quoted' && (
                              <button
                                type="button"
                                onClick={() => openCustomerAction('accept_quote', reqItem)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Xác nhận báo giá</span>
                              </button>
                            )}
                            {reqItem.linkedTranslatedText && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeliverableReq(reqItem);
                                  setCopiedDeliverable(false);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>Xem & tải bản dịch ({reqItem.linkedApprovedVersionNumber || 'Đã duyệt'})</span>
                              </button>
                            )}
                            {canEditNote && (
                              <button
                                type="button"
                                onClick={() => openCustomerAction('add_note', reqItem)}
                                className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 cursor-pointer"
                              >
                                Bổ sung ghi chú
                              </button>
                            )}
                            {canUpdateDeadline && (
                              <button
                                type="button"
                                onClick={() => openCustomerAction('update_deadline', reqItem)}
                                className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 cursor-pointer"
                              >
                                Đổi hạn
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => downloadReceiptFile(reqItem)}
                              className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>Phiếu biên nhận</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => reuseRequestToForm(reqItem)}
                              className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Gửi lại tương tự</span>
                            </button>
                            {canCancel && (
                              <button
                                type="button"
                                onClick={() => setCancelTarget(reqItem)}
                                className="text-red-700 dark:text-red-400 hover:underline underline-offset-4 cursor-pointer"
                              >
                                Hủy yêu cầu
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
        )}

        {/* SUBMIT REQUEST PAGE */}
        {activePage === 'submit' && (
        <section id="submit" className="scroll-mt-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-4 space-y-5">
              <div>
                <p className="text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE]">
                  Gửi tài liệu trực tuyến
                </p>
                <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  Tạo yêu cầu dịch thuật mới
                </h2>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Sau khi gửi, bạn sẽ nhận ngay một mã tra cứu dạng <span className="font-mono text-slate-800 dark:text-slate-200">YC-2026-XXX</span>. Đội ngũ quản lý sẽ tiếp nhận, phản hồi báo giá và chuyển thành hồ sơ biên dịch chính thức.
                </p>
              </div>
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3 text-sm text-slate-600 dark:text-slate-400">
                <div>
                  <div className="font-medium text-slate-900 dark:text-slate-100">Bảo mật nội dung</div>
                  <p className="text-xs mt-0.5 leading-relaxed">
                    Email liên hệ và nội dung văn bản gốc chỉ hiển thị cho quản lý đã xác thực, không công khai qua API tra cứu.
                  </p>
                </div>
                <div>
                  <div className="font-medium text-slate-900 dark:text-slate-100">Đồng bộ hai cổng</div>
                  <p className="text-xs mt-0.5 leading-relaxed">
                    Mọi thay đổi trạng thái hoặc chuyển đổi hồ sơ bên trang quản lý sẽ hiển thị tức thì tại mục Tra cứu tiến độ.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
              {submittedReceipt ? (
                <div className="py-4 space-y-6">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                        Đã tiếp nhận yêu cầu dịch thuật
                      </h3>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                        Hãy lưu lại mã tra cứu bên dưới để kiểm tra tiến độ và phản hồi từ quản lý.
                      </p>
                    </div>
                  </div>

                  <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Mã tra cứu của bạn</div>
                      <div className="mt-1 font-mono text-2xl sm:text-3xl font-semibold text-[#1E3A5F] dark:text-[#8DC0EE] tracking-wide">
                        {submittedReceipt.trackingCode}
                      </div>
                      <div className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        Tiếp nhận lúc: {formatDateTime(submittedReceipt.createdAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(submittedReceipt.trackingCode)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                    >
                      {copiedCode ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedCode ? 'Đã sao chép' : 'Sao chép mã'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Số từ</div>
                      <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {submittedReceipt.wordCount} từ
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Ước tính</div>
                      <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {submittedReceipt.estimatedHours} giờ
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Chi phí dự kiến</div>
                      <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {formatVnd(submittedReceipt.estimatedFeeVnd)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Hạn mong muốn</div>
                      <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {formatDateTime(submittedReceipt.deadline)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigatePage('track');
                        void runTrack(submittedReceipt.trackingCode);
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] rounded-lg transition-colors cursor-pointer"
                    >
                      <Search className="w-4 h-4" />
                      <span>Tra cứu yêu cầu này</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        sendTextToTranslator({
                          sourceText: sourceText,
                          sourceLangCode,
                          targetLangCode,
                          constraintsNote,
                        })
                      }
                      disabled={!sourceText.trim()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1E3A5F] dark:text-[#9AC6ED] border border-[#1E3A5F]/40 dark:border-[#2B5B84] hover:bg-[#1E3A5F]/5 dark:hover:bg-[#2B5B84]/15 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <LanguagesIcon className="w-4 h-4" />
                      <span>Dịch thử ngay</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadReceiptFile(submittedReceipt)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Tải phiếu biên nhận (.txt)</span>
                    </button>
                    <button
                      type="button"
                      onClick={resetFormForNewRequest}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      Gửi yêu cầu khác
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitRequest} className="space-y-4">
                  {submitError && (
                    <div
                      role="alert"
                      className="px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg"
                    >
                      {submitError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Họ và tên <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        minLength={1}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Ví dụ: Nguyễn Minh Anh"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Email liên hệ <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="ten@congty.vn"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Đơn vị / Công ty
                      </label>
                      <input
                        type="text"
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                        placeholder="Tùy chọn (mặc định: Khách hàng cá nhân)"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Lĩnh vực tài liệu <span className="text-red-600">*</span>
                      </label>
                      <select
                        value={domain}
                        onChange={(e) => setDomain(e.target.value as DossierDomain)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      >
                        {(Object.keys(DOMAIN_LABELS) as DossierDomain[]).map((d) => (
                          <option key={d} value={d}>
                            {DOMAIN_LABELS[d]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Tiêu đề yêu cầu <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      minLength={1}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ví dụ: Dịch hướng dẫn vận hành thiết bị cảm biến nhiệt"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Ngôn ngữ nguồn
                      </label>
                      <select
                        value={sourceLangCode}
                        onChange={(e) => setSourceLangCode(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      >
                        {languages.map((l) => (
                          <option key={l.code} value={l.code}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Ngôn ngữ đích
                      </label>
                      <select
                        value={targetLangCode}
                        onChange={(e) => setTargetLangCode(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      >
                        {languages.map((l) => (
                          <option key={l.code} value={l.code}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Mức ưu tiên
                      </label>
                      <select
                        value={priority}
                        onChange={(e) => setPriority(e.target.value as DossierPriority)}
                        className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      >
                        {(Object.keys(PRIORITY_LABELS) as DossierPriority[]).map((p) => (
                          <option key={p} value={p}>
                            {PRIORITY_LABELS[p]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Hạn mong muốn
                      </label>
                      <input
                        type="datetime-local"
                        value={deadline}
                        onChange={(e) => setDeadline(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                        Văn bản cần dịch <span className="text-red-600">*</span>
                      </label>
                      <div className="flex items-center gap-2 text-xs">
                        <input
                          ref={formFileRef}
                          type="file"
                          accept={ACCEPTED_TEXT_EXTENSIONS}
                          onChange={(e) => handleFileUpload(e, 'form')}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => formFileRef.current?.click()}
                          className="inline-flex items-center gap-1.5 font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Tải tệp (.txt, .md, .csv, .json, .srt)</span>
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={5}
                      required
                      minLength={1}
                      value={sourceText}
                      onChange={(e) => setSourceText(e.target.value)}
                      placeholder="Nhập hoặc dán nội dung tài liệu gốc (không giới hạn tối thiểu ký tự) hoặc tải tệp văn bản..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none leading-relaxed"
                    />
                    {(formFileName || formUploadError) && (
                      <div className="mt-1.5 text-xs">
                        {formFileName && (
                          <span className="text-slate-500 dark:text-slate-400">
                            Đã nạp tệp: {formFileName}
                          </span>
                        )}
                        {formUploadError && (
                          <span className="text-red-700 dark:text-red-400 ml-2">{formUploadError}</span>
                        )}
                      </div>
                    )}
                    {detectedPlaceholders.length > 0 && (
                      <div className="mt-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600 dark:text-slate-300">
                          <span>Phát hiện biến giữ chỗ:</span>
                          <span className="font-mono text-[#1E3A5F] dark:text-[#8DC0EE]">
                            {detectedPlaceholders.join(' · ')}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={addPlaceholdersToNotes}
                          className="font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
                        >
                          Thêm vào lưu ý thuật ngữ
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Hạn chế / Lưu ý thuật ngữ (tùy chọn)
                    </label>
                    <textarea
                      rows={2}
                      value={constraintsNote}
                      onChange={(e) => setConstraintsNote(e.target.value)}
                      placeholder="Ví dụ: Giữ nguyên biến {{id}}, xưng hô trang trọng, không dịch tên thương hiệu..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Ước tính nhanh:{' '}
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formEstimate.words} từ
                      </span>{' '}
                      ·{' '}
                      <span className="font-mono tabular-nums font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">
                        {formatVnd(formEstimate.fee)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={!sourceText.trim()}
                        onClick={() =>
                          sendTextToTranslator({
                            sourceText,
                            sourceLangCode,
                            targetLangCode,
                            constraintsNote,
                          })
                        }
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1E3A5F] dark:text-[#9AC6ED] border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <LanguagesIcon className="w-4 h-4" />
                        <span>Dịch thử ngay</span>
                      </button>
                      <button
                        type="submit"
                        disabled={submitLoading}
                        className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                        <span>{submitLoading ? 'Đang gửi...' : 'Gửi yêu cầu dịch thuật'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>
        )}

        {/* SUPPORT & FAQ PAGE */}
        {activePage === 'support' && (
        <section id="support" className="scroll-mt-24">
          <div className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 lg:p-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
              <div>
                <p className="text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE]">
                  Hỗ trợ khách hàng
                </p>
                <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  Câu hỏi thường gặp
                </h2>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('submit')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer self-start md:self-auto whitespace-nowrap"
              >
                <span>Gửi yêu cầu để được tư vấn</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
        )}
      </main>
      )}

      {/* Quiet Footer */}
      <footer className="mt-16 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md bg-[#1E3A5F] dark:bg-[#2B5B84] text-white flex items-center justify-center">
              <BookOpen className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="font-display font-semibold text-slate-900 dark:text-slate-100">
                DịchHồSơ
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Cổng tiếp nhận khách hàng & quản lý hồ sơ dịch thuật
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => navigatePage('home')}
              className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Trang chủ
            </button>
            <button
              type="button"
              onClick={() => navigatePage('translator')}
              className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Dịch nhanh
            </button>
            <button
              type="button"
              onClick={() => navigatePage('submit')}
              className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Gửi yêu cầu
            </button>
            <button
              type="button"
              onClick={() => navigatePage('estimate')}
              className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Ước tính
            </button>
            <button
              type="button"
              onClick={() => navigatePage('track')}
              className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Tra cứu
            </button>
            <button
              type="button"
              onClick={() => navigatePage('my-requests')}
              className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Yêu cầu của tôi
            </button>
            <button
              type="button"
              onClick={() => navigatePage('support')}
              className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Hỗ trợ
            </button>
            <button
              type="button"
              onClick={onEnterManager}
              className="font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer"
            >
              Trang quản lý →
            </button>
          </div>
        </div>
      </footer>

      {/* Customer Account Login / Register / Forgot Password Modal */}
      <Modal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title={
          authMode === 'login'
            ? 'Đăng nhập tài khoản khách hàng'
            : authMode === 'forgot'
              ? 'Quên mật khẩu'
              : 'Đăng ký tài khoản khách hàng'
        }
        description={
          authMode === 'login'
            ? 'Nhập TK (tên đăng nhập) hoặc email và MK đã đăng ký.'
            : authMode === 'forgot'
              ? 'Xác minh TK, email và số điện thoại để đặt lại mật khẩu mới.'
              : 'Điền đầy đủ thông tin cá nhân và môi trường sử dụng để tạo tài khoản.'
        }
        size={authMode === 'register' ? 'lg' : 'md'}
      >
        {authMode !== 'forgot' && (
          <div className="grid grid-cols-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 mb-5">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError('');
                setAuthSuccess('');
              }}
              className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                authMode === 'login'
                  ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError('');
                setAuthSuccess('');
              }}
              className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                authMode === 'register'
                  ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Đăng ký mới
            </button>
          </div>
        )}

        {authError && (
          <div
            role="alert"
            className="mb-4 px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg"
          >
            {authError}
          </div>
        )}

        {authSuccess && (
          <div
            role="status"
            className="mb-4 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg"
          >
            {authSuccess}
          </div>
        )}

        <form onSubmit={handleCustomerAuthSubmit} className="space-y-4">
          {authMode === 'login' && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  TK (Tên đăng nhập hoặc Email)
                </label>
                <input
                  type="text"
                  required
                  value={authIdentifier}
                  onChange={(e) => setAuthIdentifier(e.target.value)}
                  placeholder="VD: khach1234"
                  autoComplete="username"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    MK (Mật khẩu)
                  </label>
                  <button
                    type="button"
                    onClick={() => openCustomerAuthModal('forgot')}
                    className="text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer"
                  >
                    Quên mật khẩu?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showAuthPassword ? 'text' : 'password'}
                    required
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Nhập mật khẩu đã đăng ký"
                    autoComplete="current-password"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAuthPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label={showAuthPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {authLoading ? 'Đang đăng nhập...' : 'Đăng nhập'}
              </button>
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                TK khách mặc định: <span className="font-mono font-medium">khach1234</span> · Chưa có tài khoản? Chọn tab <strong>Đăng ký mới</strong>.
              </p>
            </>
          )}

          {authMode === 'register' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    TK (Tên đăng nhập)
                  </label>
                  <input
                    type="text"
                    required
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="VD: minhquan99"
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    MK (Mật khẩu)
                  </label>
                  <div className="relative">
                    <input
                      type={showAuthPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      autoComplete="new-password"
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAuthPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={showAuthPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Họ
                  </label>
                  <input
                    type="text"
                    required
                    value={regLastName}
                    onChange={(e) => setRegLastName(e.target.value)}
                    placeholder="VD: Lê Minh"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Tên
                  </label>
                  <input
                    type="text"
                    required
                    value={regFirstName}
                    onChange={(e) => setRegFirstName(e.target.value)}
                    placeholder="VD: Quân"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Số điện thoại
                  </label>
                  <input
                    type="tel"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="VD: 0912345678"
                    autoComplete="tel"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="VD: quan@gmail.com"
                    autoComplete="email"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Môi trường sử dụng
                  </label>
                  <select
                    value={regEnvironment}
                    onChange={(e) => setRegEnvironment(e.target.value as UserEnvironment)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  >
                    {(Object.entries(USER_ENVIRONMENT_LABELS) as Array<[UserEnvironment, string]>).map(
                      ([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ),
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Đơn vị / Trường học / Tổ chức (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={authOrg}
                    onChange={(e) => setAuthOrg(e.target.value)}
                    placeholder="VD: Công ty TNHH Sao Việt"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {authLoading ? 'Đang tạo tài khoản...' : 'Tạo tài khoản khách hàng'}
              </button>
            </>
          )}

          {authMode === 'forgot' && (
            <>
              {forgotStep === 'request' ? (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      TK (Tên đăng nhập hoặc Email)
                    </label>
                    <input
                      type="text"
                      required
                      value={forgotIdentifier}
                      onChange={(e) => setForgotIdentifier(e.target.value)}
                      placeholder="VD: khach1234"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Email đã đăng ký
                    </label>
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="Email gắn với tài khoản"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Số điện thoại (bắt buộc nếu tài khoản đã lưu SĐT)
                    </label>
                    <input
                      type="tel"
                      value={forgotPhone}
                      onChange={(e) => setForgotPhone(e.target.value)}
                      placeholder="VD: 0912345678"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{authLoading ? 'Đang kiểm tra...' : 'Lấy mã xác nhận đặt lại MK'}</span>
                  </button>
                </>
              ) : (
                <>
                  {forgotPreviewCode && (
                    <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                      <div className="font-medium">
                        Mã xác nhận thử nghiệm (do chưa nối máy chủ email SMTP):
                      </div>
                      <div className="font-mono text-lg font-semibold tracking-widest text-slate-900 dark:text-white">
                        {forgotPreviewCode}
                      </div>
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Mã xác nhận (6 chữ số)
                    </label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      maxLength={6}
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Nhập 6 chữ số"
                      className="w-full px-3.5 py-2.5 font-mono text-sm tracking-widest rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      MK mới (tối thiểu 6 ký tự)
                    </label>
                    <div className="relative">
                      <input
                        type={showAuthPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Nhập mật khẩu mới"
                        autoComplete="new-password"
                        className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAuthPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        aria-label={showAuthPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {showAuthPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Nhập lại MK mới
                    </label>
                    <input
                      type={showAuthPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Xác nhận mật khẩu mới"
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    {authLoading ? 'Đang cập nhật...' : 'Xác nhận đặt lại mật khẩu'}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => openCustomerAuthModal('login')}
                className="w-full py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                ← Quay lại đăng nhập
              </button>
            </>
          )}
        </form>
      </Modal>

      {user && (
        <CustomerProfileModal
          open={profileModalOpen}
          onClose={() => setProfileModalOpen(false)}
          user={user}
          onUpdated={(updatedUser, message) => {
            setCustomerName(updatedUser.fullName);
            setOrganization(updatedUser.organization || '');
            onUserUpdated?.(updatedUser, message);
          }}
        />
      )}

      {/* Customer Action Modal (accept quote / add note / update deadline) */}
      <Modal
        open={Boolean(actionModal)}
        onClose={() => setActionModal(null)}
        title={
          actionModal?.mode === 'accept_quote'
            ? 'Xác nhận báo giá dịch thuật'
            : actionModal?.mode === 'update_deadline'
              ? 'Cập nhật hạn mong muốn'
              : 'Bổ sung ghi chú / yêu cầu riêng'
        }
        description={
          actionModal ? `${actionModal.req.trackingCode} — ${actionModal.req.title}` : undefined
        }
        size="md"
      >
        {actionModal && (
          <form onSubmit={handleSubmitCustomerAction} className="space-y-4">
            {actionError && (
              <div
                role="alert"
                className="px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg"
              >
                {actionError}
              </div>
            )}

            {actionModal.mode === 'accept_quote' && (
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800 text-sm">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Mức báo giá đã gửi từ đội ngũ biên dịch
                </div>
                <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">
                  {formatVnd(actionModal.req.estimatedFeeVnd)}
                </div>
              </div>
            )}

            {actionModal.mode === 'update_deadline' ? (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Hạn hoàn thành mong muốn mới (ngày & giờ)
                </label>
                <input
                  type="datetime-local"
                  required
                  value={actionDeadline}
                  onChange={(e) => setActionDeadline(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {actionModal.mode === 'accept_quote'
                    ? 'Lời nhắn kèm theo (tùy chọn)'
                    : 'Nội dung cần bổ sung cho biên dịch viên'}
                </label>
                <textarea
                  rows={3}
                  required={actionModal.mode === 'add_note'}
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  placeholder={
                    actionModal.mode === 'accept_quote'
                      ? 'Ví dụ: Đồng ý báo giá, mong team gửi bản nháp trước lịch hẹn.'
                      : 'Ví dụ: Bổ sung ngữ cảnh, thuật ngữ chuyên ngành hoặc yêu cầu định dạng...'
                  }
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-5 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {actionLoading
                  ? 'Đang gửi...'
                  : actionModal.mode === 'accept_quote'
                    ? 'Đồng ý & xác nhận'
                    : actionModal.mode === 'update_deadline'
                      ? 'Lưu hạn mới'
                      : 'Gửi ghi chú'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Approved Deliverable Viewer Modal */}
      <Modal
        open={Boolean(deliverableReq)}
        onClose={() => setDeliverableReq(null)}
        title={`Bản dịch hoàn chỉnh (${deliverableReq?.linkedApprovedVersionNumber || 'Đã duyệt'})`}
        description={
          deliverableReq
            ? `${deliverableReq.trackingCode} · Hồ sơ ${deliverableReq.linkedDossierCode ?? ''} · ${deliverableReq.title}`
            : undefined
        }
        size="lg"
      >
        {deliverableReq && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed max-h-[55vh] overflow-y-auto">
              {deliverableReq.linkedTranslatedText}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(deliverableReq.linkedTranslatedText || '');
                    setCopiedDeliverable(true);
                    setTimeout(() => setCopiedDeliverable(false), 2000);
                  } catch {
                    notify?.('Không thể sao chép tự động.', 'error');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedDeliverable ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>{copiedDeliverable ? 'Đã sao chép' : 'Sao chép bản dịch'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    `ban-dich-${deliverableReq.trackingCode}.txt`,
                    deliverableReq.linkedTranslatedText || '',
                  );
                  notify?.('Đã tải tệp bản dịch (.txt).');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Tải tệp (.txt)</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => void handleConfirmCancelRequest()}
        title="Hủy yêu cầu dịch thuật"
        message={`Bạn có chắc muốn hủy yêu cầu "${cancelTarget?.trackingCode ?? ''} — ${cancelTarget?.title ?? ''}"? Yêu cầu sẽ chuyển sang trạng thái đã hủy/từ chối.`}
        confirmLabel="Xác nhận hủy"
        loading={cancelLoading}
      />
    </div>
  );
}
