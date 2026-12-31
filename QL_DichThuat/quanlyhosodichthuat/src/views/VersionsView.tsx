import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import {
  formatDateTimeSeconds,
  formatRelativeDate,
  VERSION_STATUS_COLORS,
  VERSION_STATUS_LABELS,
  type Dossier,
  type TranslationVersion,
  type VersionDiffResponse,
} from '../types/domain.ts';

interface VersionsViewProps {
  refreshKey: number;
  onOpenDossier: (id: string) => void;
  onChanged: () => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function VersionsView({
  refreshKey,
  onOpenDossier,
  onChanged,
  notify,
}: VersionsViewProps) {
  const [versions, setVersions] = useState<TranslationVersion[]>([]);
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [dossierFilter, setDossierFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<TranslationVersion | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Diff comparison state
  const [compareDossierId, setCompareDossierId] = useState('');
  const [baseId, setBaseId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [diffResult, setDiffResult] = useState<VersionDiffResponse | null>(null);
  const [comparing, setComparing] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [vList, dList] = await Promise.all([
        api.listVersions({
          dossierId: dossierFilter,
          status: statusFilter,
          search: search.trim(),
        }),
        api.listDossiers({ limit: 50 }),
      ]);
      setVersions(vList);
      setDossiers(dList.items);

      // Default compare pair to first dossier with >= 2 versions
      if (!compareDossierId) {
        const grouped = new Map<string, TranslationVersion[]>();
        for (const v of vList) {
          const list = grouped.get(v.dossierId) ?? [];
          list.push(v);
          grouped.set(v.dossierId, list);
        }
        for (const [dId, list] of grouped.entries()) {
          if (list.length >= 2) {
            const sorted = [...list].sort((a, b) =>
              a.major !== b.major ? a.major - b.major : a.minor - b.minor,
            );
            setCompareDossierId(dId);
            setBaseId(sorted[0].id);
            setTargetId(sorted[sorted.length - 1].id);
            break;
          }
        }
      }
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải danh sách phiên bản.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [dossierFilter, statusFilter, search, refreshKey]);

  const compareCandidates = versions.filter((v) => v.dossierId === compareDossierId);
  const displayedVersions = dateFilter
    ? versions.filter((v) => {
        const d = new Date(v.createdAt);
        if (Number.isNaN(d.getTime())) return false;
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}` === dateFilter;
      })
    : versions;

  async function handleCompare() {
    if (!baseId || !targetId) {
      notify('Vui lòng chọn cả hai phiên bản để so sánh.', 'error');
      return;
    }
    setComparing(true);
    try {
      const res = await api.compareVersions(baseId, targetId);
      setDiffResult(res);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể so sánh phiên bản.', 'error');
    } finally {
      setComparing(false);
    }
  }

  async function handleRestore(version: TranslationVersion) {
    try {
      const res = await api.restoreVersion(version.id);
      notify(res.message || `Đã đặt ${version.versionNumber} làm phiên bản chính thức.`);
      await load();
      onChanged();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể khôi phục phiên bản.', 'error');
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.deleteVersion(deleting.id);
      setDeleting(null);
      notify('Đã xóa phiên bản dịch.');
      await load();
      onChanged();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể xóa phiên bản.', 'error');
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Phiên bản dịch & đối chiếu thay đổi
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Theo dõi toàn bộ lịch sử v1.0, v1.1, v2.0 của từng hồ sơ, so sánh khác biệt theo dòng và khôi phục phiên bản chính thức.
        </p>
      </div>

      {/* Interactive Version Diff Tool */}
      <section className="p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="flex items-center gap-2 mb-4">
          <ArrowLeftRight className="w-4 h-4 text-[#1E3A5F] dark:text-[#7BB0E0]" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            So sánh trực tiếp hai phiên bản
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Hồ sơ
            </label>
            <select
              value={compareDossierId}
              onChange={(e) => {
                const dId = e.target.value;
                setCompareDossierId(dId);
                const list = versions
                  .filter((v) => v.dossierId === dId)
                  .sort((a, b) => (a.major !== b.major ? a.major - b.major : a.minor - b.minor));
                setBaseId(list[0]?.id ?? '');
                setTargetId(list[list.length - 1]?.id ?? '');
                setDiffResult(null);
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            >
              <option value="">Chọn hồ sơ...</option>
              {dossiers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Phiên bản gốc
            </label>
            <select
              value={baseId}
              onChange={(e) => setBaseId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            >
              {compareCandidates.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.versionNumber} ({v.wordCount} từ)
                </option>
              ))}
              {compareCandidates.length === 0 && <option value="">Không có bản lưu</option>}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Phiên bản mới
            </label>
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            >
              {compareCandidates.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.versionNumber} ({v.wordCount} từ)
                </option>
              ))}
              {compareCandidates.length === 0 && <option value="">Không có bản lưu</option>}
            </select>
          </div>
          <button
            type="button"
            onClick={handleCompare}
            disabled={comparing || !baseId || !targetId}
            className="py-2 px-4 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg disabled:opacity-50 cursor-pointer"
          >
            {comparing ? 'Đang so sánh...' : 'So sánh thay đổi'}
          </button>
        </div>

        {diffResult && (
          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span>
                {diffResult.base.versionNumber} → {diffResult.target.versionNumber}
              </span>
              <span className="text-emerald-700 dark:text-emerald-400">
                +{diffResult.summary.addedLines} dòng thêm
              </span>
              <span className="text-red-700 dark:text-red-400">
                −{diffResult.summary.removedLines} dòng xóa
              </span>
              <span>
                Chênh lệch từ: {diffResult.summary.wordDelta >= 0 ? '+' : ''}
                {diffResult.summary.wordDelta}
              </span>
              <span>
                Chênh lệch ký tự: {diffResult.summary.charDelta >= 0 ? '+' : ''}
                {diffResult.summary.charDelta}
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden font-mono text-xs divide-y divide-slate-100 dark:divide-slate-800/70">
              {diffResult.diff.map((line, idx) => (
                <div
                  key={idx}
                  className={`px-3.5 py-2 whitespace-pre-wrap leading-relaxed ${
                    line.type === 'added'
                      ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950/35 dark:text-emerald-200'
                      : line.type === 'removed'
                        ? 'bg-red-50 text-red-950 dark:bg-red-950/35 dark:text-red-200 line-through decoration-red-400/70'
                        : 'bg-white dark:bg-[#0C1118] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="select-none inline-block w-5 opacity-60">
                    {line.type === 'added' ? '+' : line.type === 'removed' ? '−' : ' '}
                  </span>
                  {line.text || ' '}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo số phiên bản, ghi chú, nội dung..."
            className="w-full pl-9 pr-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
          />
        </div>
        <select
          value={dossierFilter}
          onChange={(e) => setDossierFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
        >
          <option value="">Mọi hồ sơ</option>
          {dossiers.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.title}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
        >
          <option value="">Mọi trạng thái</option>
          {Object.entries(VERSION_STATUS_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          aria-label="Lọc bản dịch theo ngày"
          title="Lọc theo ngày dịch"
          className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
        />
        {dateFilter && (
          <button
            type="button"
            onClick={() => setDateFilter('')}
            className="text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline whitespace-nowrap cursor-pointer"
          >
            Bỏ lọc ngày
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 whitespace-nowrap">Phiên bản</th>
                <th className="py-3 px-4 whitespace-nowrap">Hồ sơ & ghi chú</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Từ / Ký tự</th>
                <th className="py-3 px-4 whitespace-nowrap">Kiểm tra hạn chế</th>
                <th className="py-3 px-4 whitespace-nowrap">Trạng thái</th>
                <th className="py-3 px-4 whitespace-nowrap">Ngày giờ dịch</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Đang tải lịch sử phiên bản...
                  </td>
                </tr>
              ) : displayedVersions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Chưa có phiên bản dịch nào phù hợp.
                  </td>
                </tr>
              ) : (
                displayedVersions.map((ver) => (
                  <tr
                    key={ver.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {ver.versionNumber}
                      </span>
                      {ver.isActiveVersion && (
                        <div className="text-xs font-medium text-[#1E3A5F] dark:text-[#7BB0E0]">
                          Hiện hành
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 min-w-[240px]">
                      <button
                        type="button"
                        onClick={() => onOpenDossier(ver.dossierId)}
                        className="font-medium text-slate-900 dark:text-slate-100 hover:underline text-left cursor-pointer"
                      >
                        {ver.dossierTitle}
                      </button>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{ver.dossierCode}</span> · {ver.changeNote}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                      {ver.wordCount} / {ver.charCount}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                      {ver.violationCount > 0 ? (
                        <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {ver.violationCount} cảnh báo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đạt chuẩn
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`text-xs font-medium ${VERSION_STATUS_COLORS[ver.status]}`}>
                        {VERSION_STATUS_LABELS[ver.status]}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      <div className="font-mono font-medium">{formatDateTimeSeconds(ver.createdAt)}</div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                        {formatRelativeDate(ver.createdAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        {!ver.isActiveVersion && (
                          <button
                            type="button"
                            onClick={() => handleRestore(ver)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Đặt làm phiên bản chính thức"
                            aria-label={`Khôi phục ${ver.versionNumber}`}
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleting(ver)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          title="Xóa phiên bản"
                          aria-label={`Xóa ${ver.versionNumber}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Xóa phiên bản dịch"
        message={`Bạn có chắc muốn xóa phiên bản ${deleting?.versionNumber ?? ''}?`}
        loading={deleteLoading}
      />
    </div>
  );
}
