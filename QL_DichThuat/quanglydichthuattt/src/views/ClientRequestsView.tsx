import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightCircle,
  Check,
  Copy,
  ExternalLink,
  Inbox,
  Languages,
  Loader2,
  Mail,
  MessageSquarePlus,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import {
  DOMAIN_LABELS,
  PRIORITY_LABELS,
  PRIORITY_TEXT_COLORS,
  REQUEST_STATUS_COLORS,
  REQUEST_STATUS_LABELS,
  formatDateTime,
  formatRelativeDate,
  formatVnd,
  type ClientRequest,
  type ClientRequestStatus,
  type TranslationResult,
  type TranslationTone,
} from '../types/domain.ts';

interface ClientRequestsViewProps {
  refreshKey: number;
  onChanged: () => void;
  onOpenDossier: (dossierId: string) => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

const STATUS_TABS: Array<{ id: '' | ClientRequestStatus; label: string }> = [
  { id: '', label: 'Tất cả' },
  { id: 'new', label: 'Chờ tiếp nhận' },
  { id: 'reviewing', label: 'Đang xem xét' },
  { id: 'quoted', label: 'Đã báo giá' },
  { id: 'converted', label: 'Đã chuyển hồ sơ' },
  { id: 'rejected', label: 'Từ chối' },
];

const TONE_OPTIONS: Array<{ value: TranslationTone; label: string }> = [
  { value: 'neutral', label: 'Trung tính' },
  { value: 'formal', label: 'Trang trọng' },
  { value: 'technical', label: 'Kỹ thuật' },
  { value: 'legal', label: 'Pháp lý' },
  { value: 'informal', label: 'Tự nhiên' },
];

function defaultToneForDomain(domain: ClientRequest['domain']): TranslationTone {
  if (domain === 'legal') return 'legal';
  if (domain === 'technical' || domain === 'ui_ux' || domain === 'medical' || domain === 'academic') {
    return 'technical';
  }
  if (domain === 'business') return 'formal';
  return 'neutral';
}

export function ClientRequestsView({
  refreshKey,
  onChanged,
  onOpenDossier,
  notify,
}: ClientRequestsViewProps) {
  const [items, setItems] = useState<ClientRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | ClientRequestStatus>('');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Editable panel state
  const [editStatus, setEditStatus] = useState<ClientRequestStatus>('new');
  const [editFee, setEditFee] = useState<number>(0);
  const [editReply, setEditReply] = useState('');
  const [saving, setSaving] = useState(false);
  const [converting, setConverting] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<ClientRequest | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Auto-translation state (cached per requestId:tone to avoid redundant API calls)
  const [autoTranslateOnSelect, setAutoTranslateOnSelect] = useState(false);
  const [tone, setTone] = useState<TranslationTone>('neutral');
  const [translations, setTranslations] = useState<Record<string, TranslationResult>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [translateError, setTranslateError] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const failedAutoKeysRef = useRef<Set<string>>(new Set());

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.listRequests();
      setItems(data);
      setSelectedId((curr) => {
        if (curr && data.some((r) => r.id === curr)) return curr;
        return data[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải danh sách yêu cầu khách hàng.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests, refreshKey]);

  const countsByStatus = useMemo(() => {
    const map: Record<string, number> = { '': items.length };
    items.forEach((item) => {
      map[item.status] = (map[item.status] ?? 0) + 1;
    });
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((r) => {
      if (statusFilter && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.trackingCode.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.organization.toLowerCase().includes(q) ||
        (r.customerEmail ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, statusFilter, search]);

  const selected = useMemo(
    () => items.find((r) => r.id === selectedId) ?? filtered[0] ?? null,
    [items, selectedId, filtered],
  );

  useEffect(() => {
    if (!selected) return;
    setEditStatus(selected.status);
    setEditFee(selected.estimatedFeeVnd);
    setEditReply(selected.managerReply || '');
    setTone(defaultToneForDomain(selected.domain));
    setTranslateError('');
  }, [selected?.id, selected?.status, selected?.estimatedFeeVnd, selected?.managerReply, selected?.domain]);

  const activeCacheKey = selected ? `${selected.id}:${tone}` : '';
  const activeTranslation = activeCacheKey ? translations[activeCacheKey] ?? null : null;
  const isTranslatingSelected = Boolean(selected && translatingId === selected.id);

  const runTranslate = useCallback(
    async (target: ClientRequest, chosenTone: TranslationTone, force = false) => {
      if (!target.sourceText?.trim()) {
        setTranslateError('Yêu cầu này chưa có nội dung gốc để dịch.');
        return;
      }
      const key = `${target.id}:${chosenTone}`;
      if (!force && translations[key]) {
        setTranslateError('');
        return;
      }
      setTranslatingId(target.id);
      setTranslateError('');
      try {
        const result = await api.translateText({
          sourceText: target.sourceText,
          sourceLang: target.sourceLangCode || 'auto',
          targetLang: target.targetLangCode || 'vi',
          tone: chosenTone,
          constraintsNote: target.constraintsNote || undefined,
        });
        setTranslations((prev) => ({ ...prev, [key]: result }));
        failedAutoKeysRef.current.delete(key);
        notify('Đã dịch tự động nội dung yêu cầu.');
      } catch (err) {
        failedAutoKeysRef.current.add(key);
        const message = err instanceof ApiError ? err.message : 'Không thể dịch tự động yêu cầu này.';
        setTranslateError(message);
        notify(message, 'error');
      } finally {
        setTranslatingId((curr) => (curr === target.id ? null : curr));
      }
    },
    [translations, notify],
  );

  useEffect(() => {
    if (!autoTranslateOnSelect || !selected || !selected.sourceText?.trim()) return;
    const key = `${selected.id}:${tone}`;
    if (translations[key] || translatingId === selected.id || failedAutoKeysRef.current.has(key)) return;
    void runTranslate(selected, tone, false);
  }, [autoTranslateOnSelect, selected?.id, tone, translations, translatingId, runTranslate]);

  async function handleCopyTranslation() {
    if (!selected || !activeTranslation) return;
    try {
      await navigator.clipboard.writeText(activeTranslation.translatedText);
      setCopiedId(selected.id);
      notify('Đã sao chép bản dịch tự động.');
      window.setTimeout(() => setCopiedId((c) => (c === selected.id ? null : c)), 1800);
    } catch {
      notify('Không thể sao chép tự động, vui lòng chọn và copy thủ công.', 'error');
    }
  }

  function handleInsertTranslationToReply() {
    if (!activeTranslation) return;
    const snippet = `Bản dịch nháp tham khảo:\n${activeTranslation.translatedText}`;
    setEditReply((prev) => (prev.trim() ? `${prev.trim()}\n\n${snippet}` : snippet));
    notify('Đã chèn bản dịch vào ô phản hồi khách hàng.');
  }

  async function handleSaveReply() {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await api.updateRequest(selected.id, {
        status: editStatus,
        estimatedFeeVnd: Math.max(0, Math.round(Number(editFee) || 0)),
        managerReply: editReply.trim(),
      });
      setItems((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
      onChanged();
      notify('Đã lưu trạng thái và phản hồi cho khách hàng.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể cập nhật yêu cầu.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleConvertToDossier() {
    if (!selected || selected.linkedDossierId) return;
    setConverting(true);
    try {
      const res = await api.convertRequest(selected.id);
      setItems((prev) => prev.map((r) => (r.id === res.data.request.id ? res.data.request : r)));
      onChanged();
      notify(res.message || `Đã chuyển thành hồ sơ ${res.data.dossier.code}.`);
      onOpenDossier(res.data.dossier.id);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể chuyển đổi yêu cầu.', 'error');
    } finally {
      setConverting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingTarget) return;
    setDeleteLoading(true);
    try {
      await api.deleteRequest(deletingTarget.id);
      setItems((prev) => {
        const next = prev.filter((r) => r.id !== deletingTarget.id);
        if (selectedId === deletingTarget.id) {
          setSelectedId(next[0]?.id ?? null);
        }
        return next;
      });
      setDeletingTarget(null);
      onChanged();
      notify('Đã xóa yêu cầu khách hàng.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể xóa yêu cầu.', 'error');
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Yêu cầu khách hàng
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Tiếp nhận yêu cầu gửi từ cổng khách hàng, cập nhật báo giá/phản hồi và chuyển thành hồ sơ dịch thuật chính thức.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm shrink-0">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoTranslateOnSelect}
              onChange={(e) => setAutoTranslateOnSelect(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-[#1E3A5F] focus:ring-[#1E3A5F] cursor-pointer"
            />
            <span>Tự dịch khi mở yêu cầu</span>
          </label>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Chờ tiếp nhận: </span>
            <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
              {countsByStatus.new ?? 0}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Tổng yêu cầu: </span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {items.length}
            </span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            const count = countsByStatus[tab.id] ?? 0;
            return (
              <button
                key={tab.id || 'all'}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#1E3A5F] text-white dark:bg-[#2B5B84] font-medium'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono tabular-nums text-xs ${
                    active ? 'text-white/80' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã YC, khách hàng, tiêu đề..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center text-sm text-slate-500 dark:text-slate-400">
          Đang tải danh sách yêu cầu...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <Inbox className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
            Không có yêu cầu nào phù hợp bộ lọc.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Khi khách hàng gửi yêu cầu từ cổng công khai, dữ liệu sẽ hiển thị tại đây.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Master List */}
          <div className="xl:col-span-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((item) => {
              const isActive = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer block ${
                    isActive
                      ? 'bg-[#1E3A5F]/[0.06] dark:bg-[#2B5B84]/20'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">
                      {item.trackingCode}
                    </span>
                    <span className={`font-medium ${REQUEST_STATUS_COLORS[item.status]}`}>
                      {REQUEST_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">
                    {item.title}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.customerName} · {item.organization}
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span className="uppercase">
                      {item.sourceLangCode} → {item.targetLangCode} · {item.wordCount} từ
                    </span>
                    <span title={formatRelativeDate(item.createdAt)}>
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Detail & Manager Action Panel */}
          {selected && (
            <div className="xl:col-span-7 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-mono font-semibold text-[#1E3A5F] dark:text-[#8DC0EE]">
                      {selected.trackingCode}
                    </span>
                    <span className={`font-semibold ${REQUEST_STATUS_COLORS[selected.status]}`}>
                      {REQUEST_STATUS_LABELS[selected.status]}
                    </span>
                    <span className={`font-medium ${PRIORITY_TEXT_COLORS[selected.priority]}`}>
                      Ưu tiên: {PRIORITY_LABELS[selected.priority]}
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {selected.title}
                  </h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>{selected.customerName}</span>
                    <span>{selected.organization}</span>
                    {selected.customerEmail && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Mail className="w-3.5 h-3.5" />
                        {selected.customerEmail}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDeletingTarget(selected)}
                  className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors cursor-pointer shrink-0 self-start"
                  title="Xóa yêu cầu"
                  aria-label="Xóa yêu cầu"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Lĩnh vực</div>
                  <div className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                    {DOMAIN_LABELS[selected.domain]}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Cặp ngôn ngữ</div>
                  <div className="mt-0.5 font-mono uppercase font-medium text-slate-900 dark:text-slate-100">
                    {selected.sourceLangCode} → {selected.targetLangCode}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Hạn mong muốn</div>
                  <div className="mt-0.5 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {formatDateTime(selected.deadline)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Khối lượng</div>
                  <div className="mt-0.5 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {selected.wordCount} từ · {selected.estimatedHours}h
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Ngày giờ gửi</div>
                  <div className="mt-0.5 font-mono tabular-nums text-xs font-medium text-slate-800 dark:text-slate-200">
                    {formatDateTime(selected.createdAt)}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Cập nhật gần nhất</div>
                  <div className="mt-0.5 font-mono tabular-nums text-xs font-medium text-slate-800 dark:text-slate-200">
                    {formatDateTime(selected.updatedAt)}
                  </div>
                </div>
              </div>

              {/* Source Text, Auto-Translation & Constraints */}
              <div className="space-y-4">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Nội dung khách hàng cần dịch
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={tone}
                        onChange={(e) => setTone(e.target.value as TranslationTone)}
                        aria-label="Văn phong dịch tự động"
                        className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-700 dark:text-slate-200 focus:border-[#1E3A5F] focus:outline-none"
                      >
                        {TONE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void runTranslate(selected, tone, Boolean(activeTranslation))}
                        disabled={isTranslatingSelected || !selected.sourceText?.trim()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                      >
                        {isTranslatingSelected ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Đang dịch...</span>
                          </>
                        ) : activeTranslation ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Dịch lại</span>
                          </>
                        ) : (
                          <>
                            <Languages className="w-3.5 h-3.5" />
                            <span>Dịch tự động</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto">
                    {selected.sourceText || '—'}
                  </div>
                </div>

                {translateError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg"
                  >
                    {translateError}
                  </div>
                )}

                {activeTranslation && (
                  <div className="rounded-lg border border-sky-200/90 dark:border-sky-900/70 bg-sky-50/50 dark:bg-sky-950/20 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-medium text-sky-900 dark:text-sky-300 flex items-center gap-1.5">
                        <Languages className="w-3.5 h-3.5" />
                        <span>
                          Bản dịch tự động ({activeTranslation.detectedSourceLang.toUpperCase()} →{' '}
                          {activeTranslation.targetLang.toUpperCase()})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyTranslation()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0C1118] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                        >
                          {copiedId === selected.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Sao chép</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleInsertTranslationToReply}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-sky-800 dark:text-sky-300 bg-white dark:bg-[#0C1118] border border-sky-200 dark:border-sky-800 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-md transition-colors cursor-pointer"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          <span>Chèn vào phản hồi</span>
                        </button>
                      </div>
                    </div>
                    <div className="text-sm text-slate-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto bg-white/80 dark:bg-[#0C1118]/70 rounded-md p-3 border border-sky-100 dark:border-sky-900/50">
                      {activeTranslation.translatedText}
                    </div>
                    {activeTranslation.notes && activeTranslation.notes.length > 0 && (
                      <div className="text-xs text-sky-800/90 dark:text-sky-300/90 space-y-0.5">
                        {activeTranslation.notes.map((note, idx) => (
                          <div key={idx}>• {note}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {selected.constraintsNote && (
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                      Hạn chế / Lưu ý thuật ngữ từ khách hàng
                    </div>
                    <div className="p-3.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/60 text-sm text-amber-950 dark:text-amber-200 whitespace-pre-wrap">
                      {selected.constraintsNote}
                    </div>
                  </div>
                )}
                {(selected.quoteConfirmedAt || selected.customerActionNote) && (
                  <div>
                    <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-1.5">
                      Cập nhật từ khách hàng
                      {selected.quoteConfirmedAt && (
                        <span className="font-mono font-normal text-slate-500 dark:text-slate-400 ml-2">
                          (Đã xác nhận báo giá lúc {formatDateTime(selected.quoteConfirmedAt)})
                        </span>
                      )}
                    </div>
                    <div className="p-3.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/60 text-sm text-emerald-950 dark:text-emerald-200 whitespace-pre-wrap">
                      {selected.customerActionNote || 'Khách hàng đã xác nhận đồng ý báo giá.'}
                    </div>
                  </div>
                )}
              </div>

              {/* Manager Response & Conversion Form */}
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      Trạng thái xử lý
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as ClientRequestStatus)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    >
                      {(Object.keys(REQUEST_STATUS_LABELS) as ClientRequestStatus[]).map((s) => (
                        <option key={s} value={s}>
                          {REQUEST_STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      Báo giá (VNĐ) — {formatVnd(Number(editFee) || 0)}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={editFee}
                      onChange={(e) => setEditFee(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Phản hồi hiển thị công khai trên trang tra cứu khách hàng
                  </label>
                  <textarea
                    rows={3}
                    value={editReply}
                    onChange={(e) => setEditReply(e.target.value)}
                    placeholder="Nhập xác nhận tiếp nhận, tiến độ hoặc lịch gửi bản nháp cho khách hàng..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleSaveReply()}
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Đang lưu...' : 'Lưu phản hồi'}</span>
                  </button>

                  {selected.linkedDossierId && selected.linkedDossierCode ? (
                    <button
                      type="button"
                      onClick={() => onOpenDossier(selected.linkedDossierId!)}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 rounded-lg transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Mở hồ sơ {selected.linkedDossierCode}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleConvertToDossier()}
                      disabled={converting}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-[#0C1118] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      <ArrowRightCircle className="w-4 h-4" />
                      <span>{converting ? 'Đang chuyển đổi...' : 'Chuyển thành hồ sơ dịch thuật'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        onClose={() => setDeletingTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Xóa yêu cầu khách hàng"
        message={`Bạn có chắc muốn xóa yêu cầu "${deletingTarget?.trackingCode ?? ''} — ${deletingTarget?.title ?? ''}"? Thao tác này không thể hoàn tác.`}
        loading={deleteLoading}
      />
    </div>
  );
}
