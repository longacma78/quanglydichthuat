import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Edit3,
  GitBranch,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import {
  COMPLEXITY_LABELS,
  CONSTRAINT_TYPE_LABELS,
  DOMAIN_LABELS,
  formatDateTime,
  formatDateTimeSeconds,
  formatRelativeDate,
  PRIORITY_LABELS,
  PRIORITY_TEXT_COLORS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  STATUS_TEXT_COLORS,
  VERSION_STATUS_COLORS,
  VERSION_STATUS_LABELS,
  type Dossier,
  type VersionStatus,
} from '../types/domain.ts';

interface DossierDetailDrawerProps {
  dossierId: string | null;
  onClose: () => void;
  onEdit: (dossier: Dossier) => void;
  onDelete: (dossier: Dossier) => void;
  onChanged: () => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

type DetailTab = 'source' | 'analysis' | 'constraints' | 'versions';

export function DossierDetailDrawer({
  dossierId,
  onClose,
  onEdit,
  onDelete,
  onChanged,
  notify,
}: DossierDetailDrawerProps) {
  const [dossier, setDossier] = useState<Dossier | null>(null);
  const [tab, setTab] = useState<DetailTab>('source');
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');

  // New version state
  const [translatedText, setTranslatedText] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [bumpType, setBumpType] = useState<'minor' | 'major'>('minor');
  const [verStatus, setVerStatus] = useState<VersionStatus>('draft');
  const [savingVer, setSavingVer] = useState(false);

  async function loadDetail(id: string) {
    setLoading(true);
    setError('');
    try {
      const data = await api.getDossier(id);
      setDossier(data);
      const activeVer = data.versions?.find((v) => v.id === data.activeVersionId) ?? data.versions?.[0];
      setTranslatedText(activeVer?.translatedText ?? '');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải chi tiết hồ sơ.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!dossierId) {
      setDossier(null);
      return;
    }
    setTab('source');
    setChangeNote('');
    loadDetail(dossierId);
  }, [dossierId]);

  useEffect(() => {
    if (!dossierId) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [dossierId, onClose]);

  if (!dossierId) return null;

  async function handleRunAnalysis() {
    if (!dossier) return;
    setAnalyzing(true);
    try {
      await api.runAnalysis(dossier.id);
      await loadDetail(dossier.id);
      onChanged();
      notify('Đã chạy lại phân tích văn bản và kiểm tra hạn chế.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể phân tích hồ sơ.', 'error');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSaveVersion(e: FormEvent) {
    e.preventDefault();
    if (!dossier) return;
    setSavingVer(true);
    try {
      const res = await api.createVersion(dossier.id, {
        translatedText,
        changeNote,
        bumpType,
        status: verStatus,
        setAsActive: true,
      });
      setChangeNote('');
      await loadDetail(dossier.id);
      onChanged();
      notify(res.message || `Đã lưu phiên bản ${res.data.versionNumber}.`);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể lưu phiên bản mới.', 'error');
    } finally {
      setSavingVer(false);
    }
  }

  async function handleRestoreVersion(versionId: string) {
    if (!dossier) return;
    try {
      const res = await api.restoreVersion(versionId);
      await loadDetail(dossier.id);
      onChanged();
      notify(res.message || 'Đã khôi phục phiên bản chính thức.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể khôi phục phiên bản.', 'error');
    }
  }

  async function handleApproveVersion(versionId: string) {
    if (!dossier) return;
    try {
      await api.updateVersion(versionId, { status: 'approved' });
      await loadDetail(dossier.id);
      onChanged();
      notify('Đã duyệt phiên bản dịch.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể duyệt phiên bản.', 'error');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Chi tiết hồ sơ dịch thuật"
        className="w-full max-w-3xl h-full bg-white dark:bg-[#131A24] border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            {dossier ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">{dossier.code}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {dossier.sourceLang?.name} → {dossier.targetLang?.name}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{DOMAIN_LABELS[dossier.domain]}</span>
                </div>
                <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {dossier.title}
                </h2>
              </>
            ) : (
              <div className="h-6 w-56 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {dossier && (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(dossier)}
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Chỉnh sửa hồ sơ"
                  aria-label="Chỉnh sửa hồ sơ"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(dossier)}
                  className="p-2 rounded-lg text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                  title="Xóa hồ sơ"
                  aria-label="Xóa hồ sơ"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-6 border-b border-slate-200 dark:border-slate-800 flex items-center gap-6 overflow-x-auto shrink-0">
          {(
            [
              { id: 'source', label: 'Cần dịch' },
              { id: 'analysis', label: 'Phân tích' },
              {
                id: 'constraints',
                label: `Hạn chế (${dossier?.constraints?.length ?? 0})`,
              },
              {
                id: 'versions',
                label: `Phiên bản (${dossier?.versions?.length ?? 0})`,
              },
            ] as Array<{ id: DetailTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'border-[#1E3A5F] text-[#1E3A5F] dark:border-[#6BA3D6] dark:text-[#9AC6ED]'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading && !dossier ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-24 bg-slate-100 dark:bg-slate-800 rounded-lg" />
              <div className="h-40 bg-slate-100 dark:bg-slate-800 rounded-lg" />
            </div>
          ) : error ? (
            <div className="p-4 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg">
              {error}
            </div>
          ) : dossier ? (
            <>
              {tab === 'source' && (
                <div className="space-y-6">
                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">Trạng thái</dt>
                      <dd className={`mt-1 font-medium ${STATUS_TEXT_COLORS[dossier.status]}`}>
                        {STATUS_LABELS[dossier.status]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">Ưu tiên</dt>
                      <dd className={`mt-1 font-medium ${PRIORITY_TEXT_COLORS[dossier.priority]}`}>
                        {PRIORITY_LABELS[dossier.priority]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">Hạn hoàn thành</dt>
                      <dd className="mt-1 font-medium font-mono tabular-nums text-xs text-slate-900 dark:text-slate-100">
                        {formatDateTime(dossier.deadline)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">Khách hàng</dt>
                      <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100 truncate">
                        {dossier.clientName}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-xs text-slate-500 dark:text-slate-400">Ngày giờ tạo</dt>
                      <dd className="mt-1 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                        {formatDateTime(dossier.createdAt)}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-xs text-slate-500 dark:text-slate-400">Cập nhật lần cuối</dt>
                      <dd className="mt-1 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                        {formatDateTime(dossier.updatedAt)}
                      </dd>
                    </div>
                  </dl>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Văn bản nguồn ({dossier.wordCount ?? 0} từ)
                        </h3>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(dossier.sourceText);
                              notify('Đã sao chép văn bản nguồn.');
                            } catch {
                              notify('Không thể sao chép tự động.', 'error');
                            }
                          }}
                          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Sao chép</span>
                        </button>
                      </div>
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800 text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap min-h-[168px]">
                        {dossier.sourceText}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Soạn bản dịch mới
                        </h3>
                        <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                          {translatedText.trim() ? translatedText.trim().split(/\s+/).length : 0} từ · {translatedText.length} ký tự
                        </span>
                      </div>
                      <textarea
                        rows={7}
                        form="quick-version-form"
                        required
                        value={translatedText}
                        onChange={(e) => setTranslatedText(e.target.value)}
                        placeholder="Nhập nội dung bản dịch song song với bản gốc..."
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none leading-relaxed"
                      />
                    </div>
                  </div>

                  {/* Live placeholder preservation strip */}
                  {(() => {
                    const sourceVars = Array.from(
                      new Set(dossier.sourceText.match(/\{\{[^}]+\}\}|\{[a-zA-Z_][a-zA-Z0-9_]*\}/g) ?? []),
                    );
                    if (sourceVars.length === 0) return null;
                    return (
                      <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0C1118] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">Biến giữ chỗ:</span>
                        {sourceVars.map((v) => {
                          const ok = translatedText.includes(v);
                          return (
                            <span
                              key={v}
                              className={`inline-flex items-center gap-1 font-mono ${
                                ok
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-red-700 dark:text-red-400 font-medium'
                              }`}
                            >
                              {ok ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                              {v}
                            </span>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {(dossier.targetSummary || dossier.notes) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {dossier.targetSummary && (
                        <div>
                          <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Mục tiêu bản dịch
                          </h4>
                          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                            {dossier.targetSummary}
                          </p>
                        </div>
                      )}
                      {dossier.notes && (
                        <div>
                          <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Ghi chú kỹ thuật
                          </h4>
                          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                            {dossier.notes}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {dossier.tags.length > 0 && (
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Nhãn phân loại: {dossier.tags.join(' · ')}
                    </div>
                  )}

                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                    <form id="quick-version-form" onSubmit={handleSaveVersion} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          required
                          value={changeNote}
                          onChange={(e) => setChangeNote(e.target.value)}
                          placeholder="Ghi chú thay đổi của phiên bản mới (bắt buộc)"
                          className="sm:col-span-2 px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
                        />
                        <select
                          value={bumpType}
                          onChange={(e) => setBumpType(e.target.value as 'minor' | 'major')}
                          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100"
                        >
                          <option value="minor">Phiên bản nhỏ (v1.x)</option>
                          <option value="major">Phiên bản lớn (v2.0)</option>
                        </select>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <select
                          value={verStatus}
                          onChange={(e) => setVerStatus(e.target.value as VersionStatus)}
                          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100"
                        >
                          <option value="draft">Lưu dạng Bản nháp</option>
                          <option value="review">Chuyển Chờ duyệt</option>
                          <option value="approved">Đánh dấu Đã duyệt</option>
                        </select>
                        <button
                          type="submit"
                          disabled={savingVer}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                        >
                          <GitBranch className="w-4 h-4" />
                          <span>{savingVer ? 'Đang lưu...' : 'Lưu thành phiên bản mới'}</span>
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {tab === 'analysis' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Báo cáo phân tích ngôn ngữ
                      </h3>
                      {dossier.latestAnalysis && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                          Phân tích lúc {formatDateTime(dossier.latestAnalysis.analyzedAt)} ({formatRelativeDate(dossier.latestAnalysis.analyzedAt)})
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleRunAnalysis}
                      disabled={analyzing}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
                      <span>Phân tích lại</span>
                    </button>
                  </div>

                  {dossier.latestAnalysis ? (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Số từ nguồn</div>
                          <div className="mt-1 text-xl font-semibold font-mono tabular-nums">
                            {dossier.latestAnalysis.sourceWordCount}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Độ phức tạp</div>
                          <div className="mt-1 text-base font-semibold">
                            {COMPLEXITY_LABELS[dossier.latestAnalysis.complexityLevel]}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Ước tính giờ dịch</div>
                          <div className="mt-1 text-xl font-semibold font-mono tabular-nums">
                            {dossier.latestAnalysis.estimatedHours}h
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Tỷ lệ độ dài</div>
                          <div className="mt-1 text-xl font-semibold font-mono tabular-nums">
                            {dossier.latestAnalysis.lengthRatio}x
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-4 gap-x-6 text-sm">
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Ký tự nguồn: </span>
                          <span className="font-mono tabular-nums font-medium">
                            {dossier.latestAnalysis.sourceCharCount}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Số câu / đoạn: </span>
                          <span className="font-mono tabular-nums font-medium">
                            {dossier.latestAnalysis.sourceSentenceCount} / {dossier.latestAnalysis.sourceParagraphCount}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Thời gian đọc: </span>
                          <span className="font-mono tabular-nums font-medium">
                            ~{dossier.latestAnalysis.readingTimeMinutes} phút
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Từ / câu TB: </span>
                          <span className="font-mono tabular-nums font-medium">
                            {dossier.latestAnalysis.avgWordsPerSentence}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Ký tự bản dịch: </span>
                          <span className="font-mono tabular-nums font-medium">
                            {dossier.latestAnalysis.targetCharCount}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Đạt hạn chế: </span>
                          <span className="font-mono tabular-nums font-medium">
                            {dossier.latestAnalysis.compliancePassedCount}/{dossier.latestAnalysis.complianceTotalCount}
                          </span>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                        <h4 className="text-sm font-semibold mb-2.5">Nhận định thuật ngữ & cấu trúc</h4>
                        <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
                          {dossier.latestAnalysis.terminologyNotes.map((note, idx) => (
                            <li key={idx} className="leading-relaxed">
                              · {note}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-slate-500">Chưa có dữ liệu phân tích.</p>
                  )}
                </div>
              )}

              {tab === 'constraints' && (
                <div className="space-y-4">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Bao gồm cả quy tắc toàn hệ thống và quy tắc áp dụng riêng cho hồ sơ {dossier.code}.
                  </p>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                    {(dossier.constraints ?? []).map((rule) => {
                      const check = dossier.latestAnalysis?.violations.find(
                        (v) => v.constraintId === rule.id,
                      );
                      return (
                        <div key={rule.id} className="py-4 flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {rule.title}
                            </div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {CONSTRAINT_TYPE_LABELS[rule.type]} · {SEVERITY_LABELS[rule.severity]} ·{' '}
                              {rule.dossierId ? 'Riêng hồ sơ này' : 'Toàn hệ thống'}
                            </div>
                            {rule.value && (
                              <div className="mt-1.5 text-xs font-mono text-slate-700 dark:text-slate-300">
                                Giá trị: {rule.value}
                              </div>
                            )}
                            {check && (
                              <div
                                className={`mt-1.5 flex items-center gap-1.5 text-xs ${
                                  check.passed
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-red-700 dark:text-red-400'
                                }`}
                              >
                                {check.passed ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>{check.message}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {(dossier.constraints ?? []).length === 0 && (
                      <p className="py-8 text-sm text-center text-slate-500">
                        Chưa có quy tắc hạn chế nào áp dụng.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {tab === 'versions' && (
                <div className="space-y-4">
                  {(dossier.versions ?? []).map((ver) => {
                    const isActive = dossier.activeVersionId === ver.id;
                    return (
                      <div
                        key={ver.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0C1118]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-semibold text-sm text-slate-900 dark:text-slate-100">
                              {ver.versionNumber}
                            </span>
                            {isActive && (
                              <span className="font-medium text-[#1E3A5F] dark:text-[#9AC6ED]">
                                · Hiện hành
                              </span>
                            )}
                            <span className="text-slate-400">·</span>
                            <span className={`font-medium ${VERSION_STATUS_COLORS[ver.status]}`}>
                              {VERSION_STATUS_LABELS[ver.status]}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                              {ver.wordCount} từ · {ver.charCount} ký tự
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {!isActive && (
                              <button
                                type="button"
                                onClick={() => handleRestoreVersion(ver.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Đặt chính thức
                              </button>
                            )}
                            {ver.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => handleApproveVersion(ver.id)}
                                className="px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                              >
                                Duyệt bản dịch
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {ver.authorName} · Dịch lúc <span className="font-mono font-medium text-slate-700 dark:text-slate-200">{formatDateTimeSeconds(ver.createdAt)}</span> · {ver.changeNote}
                        </p>

                        <div className="mt-3 text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                          {ver.translatedText}
                        </div>

                        {ver.violationCount > 0 && (
                          <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 text-xs text-red-700 dark:text-red-400 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>Có {ver.violationCount} cảnh báo quy tắc hạn chế cần xử lý.</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {(dossier.versions ?? []).length === 0 && (
                    <p className="py-8 text-sm text-center text-slate-500">
                      Hồ sơ này chưa có phiên bản dịch nào. Chuyển sang thẻ "Cần dịch" để tạo v1.0.
                    </p>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
