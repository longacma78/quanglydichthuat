import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from './Modal.tsx';
import { api, ApiError } from '../services/api.ts';
import {
  DOMAIN_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  type Dossier,
  type DossierDomain,
  type DossierPriority,
  type DossierStatus,
  type Language,
} from '../types/domain.ts';

interface DossierFormModalProps {
  open: boolean;
  onClose: () => void;
  languages: Language[];
  initialDossier?: Dossier | null;
  onSaved: (dossier: Dossier, message: string) => void;
}

function defaultDeadline(): string {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}T17:00`;
}

function normalizeDeadlineForInput(val: string): string {
  if (!val) return defaultDeadline();
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return `${val}T17:00`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(val)) return val.slice(0, 16);
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) return defaultDeadline();
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  const hh = String(parsed.getHours()).padStart(2, '0');
  const mm = String(parsed.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function DossierFormModal({
  open,
  onClose,
  languages,
  initialDossier,
  onSaved,
}: DossierFormModalProps) {
  const isEditing = Boolean(initialDossier);
  const [title, setTitle] = useState('');
  const [domain, setDomain] = useState<DossierDomain>('technical');
  const [sourceLangId, setSourceLangId] = useState('');
  const [targetLangId, setTargetLangId] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [initialTranslation, setInitialTranslation] = useState('');
  const [targetSummary, setTargetSummary] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<DossierStatus>('pending');
  const [priority, setPriority] = useState<DossierPriority>('medium');
  const [deadline, setDeadline] = useState(defaultDeadline());
  const [clientName, setClientName] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialDossier) {
      setTitle(initialDossier.title);
      setDomain(initialDossier.domain);
      setSourceLangId(initialDossier.sourceLangId);
      setTargetLangId(initialDossier.targetLangId);
      setSourceText(initialDossier.sourceText);
      setTargetSummary(initialDossier.targetSummary);
      setNotes(initialDossier.notes);
      setStatus(initialDossier.status);
      setPriority(initialDossier.priority);
      setDeadline(normalizeDeadlineForInput(initialDossier.deadline));
      setClientName(initialDossier.clientName);
      setTagsInput(initialDossier.tags.join(', '));
      setInitialTranslation('');
    } else {
      const en = languages.find((l) => l.code === 'en');
      const vi = languages.find((l) => l.code === 'vi');
      setTitle('');
      setDomain('technical');
      setSourceLangId(en?.id || languages[0]?.id || '');
      setTargetLangId(vi?.id || languages[1]?.id || languages[0]?.id || '');
      setSourceText('');
      setInitialTranslation('');
      setTargetSummary('');
      setNotes('');
      setStatus('pending');
      setPriority('medium');
      setDeadline(defaultDeadline());
      setClientName('');
      setTagsInput('');
    }
  }, [open, initialDossier, languages]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);

    try {
      if (isEditing && initialDossier) {
        const res = await api.updateDossier(initialDossier.id, {
          title,
          domain,
          sourceLangId,
          targetLangId,
          sourceText,
          targetSummary,
          notes,
          status,
          priority,
          deadline,
          clientName,
          tags,
        });
        onSaved(res.data, res.message || 'Đã cập nhật hồ sơ dịch thuật.');
      } else {
        const res = await api.createDossier({
          title,
          domain,
          sourceLangId,
          targetLangId,
          sourceText,
          targetSummary,
          notes,
          status,
          priority,
          deadline,
          clientName,
          tags,
          initialTranslation: initialTranslation.trim() || undefined,
        });
        onSaved(res.data, res.message || 'Đã tạo hồ sơ dịch thuật mới.');
      }
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể lưu hồ sơ.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Chỉnh sửa hồ sơ dịch thuật' : 'Tạo hồ sơ cần dịch mới'}
      description={
        isEditing
          ? 'Khi thay đổi văn bản gốc, hệ thống sẽ tự đánh giá lại phiên bản dịch hiện hành.'
          : 'Khai báo văn bản nguồn, cặp ngôn ngữ và thông tin bàn giao để tự động phân tích.'
      }
      size="lg"
    >
      {error && (
        <div
          role="alert"
          className="mb-4 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Tiêu đề hồ sơ
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Hướng dẫn tích hợp thanh toán QR"
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Ngôn ngữ nguồn
            </label>
            <select
              required
              value={sourceLangId}
              onChange={(e) => setSourceLangId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            >
              {languages.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.name} ({lang.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Ngôn ngữ đích
            </label>
            <select
              required
              value={targetLangId}
              onChange={(e) => setTargetLangId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            >
              {languages.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.name} ({lang.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Lĩnh vực
            </label>
            <select
              value={domain}
              onChange={(e) => setDomain(e.target.value as DossierDomain)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            >
              {Object.entries(DOMAIN_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Trạng thái
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as DossierStatus)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            >
              {Object.entries(STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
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
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            >
              {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Hạn hoàn thành
            </label>
            <input
              type="datetime-local"
              required
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Đơn vị / Khách hàng
            </label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Ví dụ: Khối Sản phẩm Số"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Văn bản gốc cần dịch
          </label>
          <textarea
            required
            rows={5}
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            placeholder="Dán nội dung nguồn cần chuyển ngữ (hỗ trợ biến {{variable}}, mã lỗi, nhiều đoạn văn)..."
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none leading-relaxed"
          />
        </div>

        {!isEditing && (
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Bản dịch khởi tạo v1.0 (tùy chọn)
            </label>
            <textarea
              rows={3}
              value={initialTranslation}
              onChange={(e) => setInitialTranslation(e.target.value)}
              placeholder="Nếu đã có bản nháp dịch đầu tiên, dán tại đây để tự kiểm tra hạn chế ngay."
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none leading-relaxed"
            />
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Mục tiêu / Ghi chú biên dịch
          </label>
          <input
            type="text"
            value={targetSummary}
            onChange={(e) => setTargetSummary(e.target.value)}
            placeholder="Yêu cầu tóm tắt cho người dịch và người duyệt"
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Nhãn phân loại (cách nhau bởi dấu phẩy)
          </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="pháp lý, gấp, phát hành quý IV"
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
          />
        </div>

        <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {loading ? 'Đang lưu...' : isEditing ? 'Lưu thay đổi' : 'Tạo hồ sơ'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
