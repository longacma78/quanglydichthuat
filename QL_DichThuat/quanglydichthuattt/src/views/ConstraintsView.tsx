import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Edit3, Play, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog, Modal } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import {
  CONSTRAINT_TYPE_LABELS,
  SEVERITY_LABELS,
  SEVERITY_TEXT_COLORS,
  type Constraint,
  type ConstraintSeverity,
  type ConstraintType,
  type ConstraintViolation,
  type Dossier,
} from '../types/domain.ts';

interface ConstraintsViewProps {
  refreshKey: number;
  onChanged: () => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function ConstraintsView({ refreshKey, onChanged, notify }: ConstraintsViewProps) {
  const [items, setItems] = useState<Constraint[]>([]);
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Constraint | null>(null);
  const [deleting, setDeleting] = useState<Constraint | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const [title, setTitle] = useState('');
  const [type, setType] = useState<ConstraintType>('max_chars');
  const [severity, setSeverity] = useState<ConstraintSeverity>('warning');
  const [dossierId, setDossierId] = useState('');
  const [value, setValue] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Live tester state
  const [testDossierId, setTestDossierId] = useState('');
  const [testSource, setTestSource] = useState('Welcome back, {{user_name}}. Please confirm.');
  const [testTarget, setTestTarget] = useState('Chào mừng bạn quay lại.');
  const [testResults, setTestResults] = useState<ConstraintViolation[] | null>(null);
  const [testing, setTesting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [cList, dList] = await Promise.all([
        api.listConstraints({ search: search.trim(), scope, type: typeFilter }),
        api.listDossiers({ limit: 50 }),
      ]);
      setItems(cList);
      setDossiers(dList.items);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể tải quy tắc hạn chế.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [search, scope, typeFilter, refreshKey]);

  function openCreate() {
    setEditing(null);
    setTitle('');
    setType('forbidden_term');
    setSeverity('warning');
    setDossierId('');
    setValue('');
    setDescription('');
    setIsActive(true);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(c: Constraint) {
    setEditing(c);
    setTitle(c.title);
    setType(c.type);
    setSeverity(c.severity);
    setDossierId(c.dossierId ?? '');
    setValue(c.value);
    setDescription(c.description);
    setIsActive(c.isActive);
    setFormError('');
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        title,
        type,
        severity,
        dossierId: dossierId || null,
        value,
        description,
        isActive,
      };
      if (editing) {
        await api.updateConstraint(editing.id, payload);
        notify('Đã cập nhật quy tắc hạn chế.');
      } else {
        await api.createConstraint(payload);
        notify('Đã thêm quy tắc hạn chế mới.');
      }
      setModalOpen(false);
      await load();
      onChanged();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Không thể lưu quy tắc.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(c: Constraint) {
    try {
      await api.updateConstraint(c.id, { isActive: !c.isActive });
      await load();
      onChanged();
      notify(c.isActive ? 'Đã tạm tắt quy tắc.' : 'Đã kích hoạt quy tắc.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể cập nhật trạng thái.', 'error');
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.deleteConstraint(deleting.id);
      setDeleting(null);
      await load();
      onChanged();
      notify('Đã xóa quy tắc hạn chế.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể xóa quy tắc.', 'error');
    } finally {
      setDeleteLoading(false);
    }
  }

  async function handleRunTest(e: FormEvent) {
    e.preventDefault();
    setTesting(true);
    try {
      const res = await api.testConstraints({
        dossierId: testDossierId || undefined,
        sourceText: testSource,
        translatedText: testTarget,
      });
      setTestResults(res.results);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể kiểm thử quy tắc.', 'error');
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Hạn chế & quy tắc biên dịch
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Thiết lập giới hạn ký tự, độ dài dòng, từ cấm, thuật ngữ bắt buộc và kiểm định tự động trước khi duyệt.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm quy tắc</span>
        </button>
      </div>

      {/* Quick Preset Templates */}
      <div className="p-4 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center gap-2.5">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
          Mẫu quy tắc nhanh:
        </span>
        {[
          {
            label: 'SMS 160 ký tự',
            title: 'Giới hạn 1 tin nhắn SMS',
            type: 'max_chars' as ConstraintType,
            severity: 'error' as ConstraintSeverity,
            value: '160',
            description: 'Đảm bảo thông báo hiển thị gọn trong 1 tin nhắn SMS.',
          },
          {
            label: 'Độ dài dòng UI 60',
            title: 'Dòng giao diện tối đa 60 ký tự',
            type: 'max_line_length' as ConstraintType,
            severity: 'warning' as ConstraintSeverity,
            value: '60',
            description: 'Tránh tràn dòng trên nút bấm và tiêu đề màn hình nhỏ.',
          },
          {
            label: 'Cấm từ khẩu ngữ',
            title: 'Không dùng đại từ thân mật',
            type: 'forbidden_term' as ConstraintType,
            severity: 'warning' as ConstraintSeverity,
            value: 'bạn, nhé, tụi mình, nha, ok',
            description: 'Dùng văn phong chuyên nghiệp cho tài liệu khách hàng.',
          },
          {
            label: 'Văn phong pháp lý',
            title: 'Chuẩn văn phong hợp đồng B2B',
            type: 'tone' as ConstraintType,
            severity: 'info' as ConstraintSeverity,
            value: 'Trang trọng, khách quan, câu đơn rõ nghĩa',
            description: 'Áp dụng cho biên bản, hợp đồng và điều khoản dịch vụ.',
          },
        ].map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => {
              setEditing(null);
              setTitle(preset.title);
              setType(preset.type);
              setSeverity(preset.severity);
              setDossierId('');
              setValue(preset.value);
              setDescription(preset.description);
              setIsActive(true);
              setFormError('');
              setModalOpen(true);
            }}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
          >
            + {preset.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tiêu đề hoặc giá trị quy tắc..."
            className="w-full pl-9 pr-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] focus:border-[#1E3A5F] focus:outline-none"
          />
        </div>
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
        >
          <option value="">Mọi phạm vi</option>
          <option value="global">Toàn hệ thống</option>
          <option value="dossier">Riêng từng hồ sơ</option>
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
        >
          <option value="">Mọi loại hạn chế</option>
          {Object.entries(CONSTRAINT_TYPE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* Main layout: Rules list + live compliance tester */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Đang tải danh sách quy tắc...</div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Chưa có quy tắc hạn chế phù hợp.
            </div>
          ) : (
            items.map((rule) => (
              <div key={rule.id} className="p-5 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className={`text-sm font-semibold ${
                        rule.isActive
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-slate-400 line-through'
                      }`}
                    >
                      {rule.title}
                    </h3>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <span>{CONSTRAINT_TYPE_LABELS[rule.type]}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-medium ${SEVERITY_TEXT_COLORS[rule.severity]}`}>
                      {SEVERITY_LABELS[rule.severity]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {rule.dossierCode ? `${rule.dossierCode}` : 'Toàn hệ thống'}
                    </span>
                  </div>
                  {rule.value && (
                    <p className="mt-2 font-mono text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0C1118] px-2.5 py-1.5 rounded border border-slate-200/80 dark:border-slate-800 inline-block max-w-full break-words">
                      {rule.value}
                    </p>
                  )}
                  {rule.description && (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {rule.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(rule)}
                    className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {rule.isActive ? 'Tắt' : 'Bật'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(rule)}
                    className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label={`Sửa ${rule.title}`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(rule)}
                    className="p-1.5 rounded-md text-slate-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    aria-label={`Xóa ${rule.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Interactive Rule Tester */}
        <section className="xl:col-span-5 p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Kiểm thử nhanh bản dịch
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Đối chiếu trực tiếp văn bản nháp với các quy tắc hạn chế đang bật qua REST API.
          </p>

          <form onSubmit={handleRunTest} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phạm vi kiểm tra
              </label>
              <select
                value={testDossierId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setTestDossierId(nextId);
                  const chosen = dossiers.find((d) => d.id === nextId);
                  if (chosen) setTestSource(chosen.sourceText);
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                <option value="">Chỉ áp dụng quy tắc toàn hệ thống</option>
                {dossiers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Văn bản gốc
              </label>
              <textarea
                rows={3}
                value={testSource}
                onChange={(e) => setTestSource(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Bản dịch cần kiểm tra
              </label>
              <textarea
                rows={3}
                value={testTarget}
                onChange={(e) => setTestTarget(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={testing}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg disabled:opacity-60 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{testing ? 'Đang kiểm định...' : 'Chạy kiểm tra hạn chế'}</span>
            </button>
          </form>

          {testResults && (
            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Kết quả ({testResults.filter((r) => r.passed).length}/{testResults.length} đạt)
              </div>
              {testResults.map((r) => (
                <div key={r.constraintId} className="flex items-start gap-2 text-xs">
                  {r.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
                  )}
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">{r.title}</div>
                    <div className="text-slate-500 dark:text-slate-400">{r.message}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Chỉnh sửa quy tắc hạn chế' : 'Thêm quy tắc hạn chế'}
        size="md"
      >
        {formError && (
          <div className="mb-4 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg">
            {formError}
          </div>
        )}
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Tên quy tắc
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Giới hạn tiêu đề thông báo 120 ký tự"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Loại hạn chế
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as ConstraintType)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                {Object.entries(CONSTRAINT_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Mức độ
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as ConstraintSeverity)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                {Object.entries(SEVERITY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Phạm vi áp dụng
            </label>
            <select
              value={dossierId}
              onChange={(e) => setDossierId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            >
              <option value="">Toàn hệ thống (mọi hồ sơ)</option>
              {dossiers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Giá trị kiểm tra
            </label>
            <input
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={
                type === 'max_chars' || type === 'max_line_length'
                  ? 'Ví dụ: 160'
                  : 'Ví dụ: thuật ngữ 1, thuật ngữ 2'
              }
              className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Giải thích quy tắc
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="accent-[#1E3A5F]"
            />
            <span>Kích hoạt kiểm tra tự động ngay</span>
          </label>
          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Đang lưu...' : 'Lưu quy tắc'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Xóa quy tắc hạn chế"
        message={`Bạn có chắc muốn xóa quy tắc "${deleting?.title ?? ''}"?`}
        loading={deleteLoading}
      />
    </div>
  );
}
