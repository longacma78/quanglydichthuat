import { useState, type FormEvent } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog, Modal } from '../components/Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import { FORMALITY_LABELS, type Language } from '../types/domain.ts';

interface LanguagesViewProps {
  languages: Language[];
  onChanged: () => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function LanguagesView({ languages, onChanged, notify }: LanguagesViewProps) {
  const [search, setSearch] = useState('');
  const [directionFilter, setDirectionFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Language | null>(null);
  const [deleting, setDeleting] = useState<Language | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [nativeName, setNativeName] = useState('');
  const [direction, setDirection] = useState<'ltr' | 'rtl'>('ltr');
  const [defaultFormality, setDefaultFormality] = useState<'formal' | 'neutral' | 'informal'>('neutral');
  const [scriptNote, setScriptNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const filtered = languages.filter((l) => {
    if (directionFilter && l.direction !== directionFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
      );
    }
    return true;
  });

  function openCreate() {
    setEditing(null);
    setCode('');
    setName('');
    setNativeName('');
    setDirection('ltr');
    setDefaultFormality('neutral');
    setScriptNote('');
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(lang: Language) {
    setEditing(lang);
    setCode(lang.code);
    setName(lang.name);
    setNativeName(lang.nativeName);
    setDirection(lang.direction);
    setDefaultFormality(lang.defaultFormality);
    setScriptNote(lang.scriptNote);
    setFormError('');
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editing) {
        await api.updateLanguage(editing.id, {
          code,
          name,
          nativeName,
          direction,
          defaultFormality,
          scriptNote,
        });
        notify('Đã cập nhật ngôn ngữ.');
      } else {
        await api.createLanguage({
          code,
          name,
          nativeName,
          direction,
          defaultFormality,
          scriptNote,
        });
        notify('Đã thêm ngôn ngữ mới.');
      }
      setModalOpen(false);
      onChanged();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Không thể lưu ngôn ngữ.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.deleteLanguage(deleting.id);
      notify(`Đã xóa ngôn ngữ ${deleting.name}.`);
      setDeleting(null);
      onChanged();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể xóa ngôn ngữ.', 'error');
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Quản lý ngôn ngữ
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Thiết lập danh mục mã BCP-47, chiều văn bản, sắc thái xưng hô mặc định và ghi chú biên tập cho từng ngôn ngữ.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm ngôn ngữ</span>
        </button>
      </div>

      {/* Summary stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng ngôn ngữ</div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-semibold">
            {languages.length}
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs text-slate-500 dark:text-slate-400">Mặc định trang trọng</div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-semibold">
            {languages.filter((l) => l.defaultFormality === 'formal').length}
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs text-slate-500 dark:text-slate-400">Chiều trái → phải</div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-semibold">
            {languages.filter((l) => l.direction === 'ltr').length}
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng lượt gắn hồ sơ</div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-semibold">
            {languages.reduce((s, l) => s + (l.usageCount ?? 0), 0)}
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên hoặc mã ngôn ngữ..."
            className="w-full pl-9 pr-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] focus:border-[#1E3A5F] focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg self-start">
          {[
            { key: '', label: 'Tất cả' },
            { key: 'ltr', label: 'Trái → Phải (LTR)' },
            { key: 'rtl', label: 'Phải → Trái (RTL)' },
          ].map((opt) => (
            <button
              key={opt.key || 'all'}
              type="button"
              onClick={() => setDirectionFilter(opt.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                directionFilter === opt.key
                  ? 'bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((lang) => (
          <article
            key={lang.id}
            className="p-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {lang.code.toUpperCase()} · {lang.direction.toUpperCase()}
                  </div>
                  <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                    {lang.name}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{lang.nativeName}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(lang)}
                    className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label={`Sửa ${lang.name}`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(lang)}
                    className="p-1.5 rounded-md text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    aria-label={`Xóa ${lang.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              {lang.scriptNote && (
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {lang.scriptNote}
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Văn phong: {FORMALITY_LABELS[lang.defaultFormality]}</span>
              <span className="font-mono tabular-nums">
                {lang.usageCount ?? 0} lượt dùng
              </span>
            </div>
          </article>
        ))}
        {filtered.length === 0 && (
          <div className="md:col-span-2 xl:col-span-3 p-12 text-center bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-500">
            Không tìm thấy ngôn ngữ nào phù hợp.
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Chỉnh sửa ngôn ngữ' : 'Thêm ngôn ngữ mới'}
        size="md"
      >
        {formError && (
          <div className="mb-4 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg">
            {formError}
          </div>
        )}
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Mã BCP-47
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="de, es, ar"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tên tiếng Việt
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ví dụ: Tiếng Đức"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Tên bản ngữ
            </label>
            <input
              type="text"
              required
              value={nativeName}
              onChange={(e) => setNativeName(e.target.value)}
              placeholder="Ví dụ: Deutsch"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Chiều chữ viết
              </label>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as 'ltr' | 'rtl')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                <option value="ltr">Trái sang phải (LTR)</option>
                <option value="rtl">Phải sang trái (RTL)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Mức trang trọng mặc định
              </label>
              <select
                value={defaultFormality}
                onChange={(e) =>
                  setDefaultFormality(e.target.value as 'formal' | 'neutral' | 'informal')
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118]"
              >
                <option value="formal">Trang trọng</option>
                <option value="neutral">Trung tính</option>
                <option value="informal">Thân mật</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Ghi chú chữ viết & quy chuẩn
            </label>
            <textarea
              rows={3}
              value={scriptNote}
              onChange={(e) => setScriptNote(e.target.value)}
              placeholder="Lưu ý về dấu câu, kính ngữ, định dạng số..."
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>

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
              {saving ? 'Đang lưu...' : 'Lưu ngôn ngữ'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Xóa ngôn ngữ"
        message={`Bạn có chắc muốn xóa "${deleting?.name ?? ''}"? Hệ thống sẽ từ chối xóa nếu ngôn ngữ đang được sử dụng trong bất kỳ hồ sơ nào.`}
        loading={deleteLoading}
      />
    </div>
  );
}
