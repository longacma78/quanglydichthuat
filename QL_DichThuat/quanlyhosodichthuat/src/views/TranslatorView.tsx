import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Copy,
  GitBranch,
  History,
  Loader2,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import {
  TRANSLATION_TONE_LABELS,
  type Dossier,
  type TranslationTone,
} from '../types/domain.ts';

interface LanguageOption {
  code: string;
  name: string;
  shortLabel: string;
  speechLang: string;
}

const LANGUAGES: LanguageOption[] = [
  { code: 'vi', name: 'Tiếng Việt', shortLabel: 'Việt', speechLang: 'vi-VN' },
  { code: 'en', name: 'Tiếng Anh', shortLabel: 'Anh', speechLang: 'en-US' },
  { code: 'ja', name: 'Tiếng Nhật', shortLabel: 'Nhật', speechLang: 'ja-JP' },
  { code: 'ko', name: 'Tiếng Hàn', shortLabel: 'Hàn', speechLang: 'ko-KR' },
  { code: 'zh-CN', name: 'Tiếng Trung (Giản thể)', shortLabel: 'Trung', speechLang: 'zh-CN' },
  { code: 'zh-TW', name: 'Tiếng Trung (Phồn thể)', shortLabel: 'Trung (PT)', speechLang: 'zh-TW' },
  { code: 'fr', name: 'Tiếng Pháp', shortLabel: 'Pháp', speechLang: 'fr-FR' },
  { code: 'de', name: 'Tiếng Đức', shortLabel: 'Đức', speechLang: 'de-DE' },
  { code: 'es', name: 'Tiếng Tây Ban Nha', shortLabel: 'TBN', speechLang: 'es-ES' },
  { code: 'th', name: 'Tiếng Thái', shortLabel: 'Thái', speechLang: 'th-TH' },
  { code: 'ru', name: 'Tiếng Nga', shortLabel: 'Nga', speechLang: 'ru-RU' },
  { code: 'it', name: 'Tiếng Ý', shortLabel: 'Ý', speechLang: 'it-IT' },
  { code: 'pt', name: 'Tiếng Bồ Đào Nha', shortLabel: 'BĐN', speechLang: 'pt-PT' },
  { code: 'id', name: 'Tiếng Indonesia', shortLabel: 'Indo', speechLang: 'id-ID' },
  { code: 'ms', name: 'Tiếng Mã Lai', shortLabel: 'Mã Lai', speechLang: 'ms-MY' },
  { code: 'ar', name: 'Tiếng Ả Rập', shortLabel: 'Ả Rập', speechLang: 'ar-SA' },
  { code: 'hi', name: 'Tiếng Hindi', shortLabel: 'Hindi', speechLang: 'hi-IN' },
  { code: 'nl', name: 'Tiếng Hà Lan', shortLabel: 'Hà Lan', speechLang: 'nl-NL' },
];

const QUICK_SAMPLES: Array<{
  label: string;
  sourceLang: string;
  targetLang: string;
  tone: TranslationTone;
  text: string;
}> = [
  {
    label: 'Hợp đồng (EN→VI)',
    sourceLang: 'en',
    targetLang: 'vi',
    tone: 'legal',
    text: 'Neither Party shall disclose any Confidential Information received under this Agreement without prior written consent.',
  },
  {
    label: 'Giao diện (EN→VI)',
    sourceLang: 'en',
    targetLang: 'vi',
    tone: 'technical',
    text: 'Complete your order {{order_id}} within {{minutes}} minutes to keep the discount active.',
  },
  {
    label: 'Email công việc (VI→EN)',
    sourceLang: 'vi',
    targetLang: 'en',
    tone: 'formal',
    text: 'Kính gửi Quý đối tác, chúng tôi đã hoàn tất bản dịch dự thảo và gửi đính kèm để Quý vị rà soát trước 17:00 ngày mai.',
  },
];

const HISTORY_KEY = 'dichhoso-translate-history';
const MAX_HISTORY = 25;

interface HistoryEntry {
  id: string;
  sourceText: string;
  translatedText: string;
  sourceLang: string;
  detectedSourceLang: string;
  targetLang: string;
  tone: TranslationTone;
  notes: string[];
}

function getLangName(code: string): string {
  if (code === 'auto') return 'Phát hiện ngôn ngữ';
  return LANGUAGES.find((l) => l.code === code)?.name ?? code.toUpperCase();
}

function getSpeechLang(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.speechLang ?? 'en-US';
}

function countWordsSimple(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const cjk = (trimmed.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g) || []).length;
  const nonCjk = trimmed.replace(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g, ' ').trim();
  const latin = nonCjk ? nonCjk.split(/\s+/).filter(Boolean).length : 0;
  return Math.max(latin + Math.round(cjk / 2), 1);
}

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: HistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
  } catch {
    // Ignore storage quota errors
  }
}

export interface TranslatorViewProps {
  mode: 'manager' | 'customer';
  onBack?: () => void;
  initialPayload?: {
    sourceText: string;
    sourceLangCode?: string;
    targetLangCode?: string;
    constraintsNote?: string;
  } | null;
  onConsumeInitial?: () => void;
  onSendToRequest?: (payload: {
    sourceText: string;
    sourceLangCode: string;
    targetLangCode: string;
    constraintsNote: string;
  }) => void;
  onOpenDossier?: (dossierId: string) => void;
  notify?: (message: string, tone?: 'success' | 'error') => void;
}

export function TranslatorView({
  mode,
  onBack,
  initialPayload,
  onConsumeInitial,
  onSendToRequest,
  onOpenDossier,
  notify,
}: TranslatorViewProps) {
  const [sourceLang, setSourceLang] = useState<string>('auto');
  const [targetLang, setTargetLang] = useState<string>('vi');
  const [tone, setTone] = useState<TranslationTone>('neutral');
  const [constraintsNote, setConstraintsNote] = useState('');
  const [showOptions, setShowOptions] = useState(false);

  const [sourceText, setSourceText] = useState('');

  useEffect(() => {
    if (!initialPayload) return;
    if (initialPayload.sourceText) {
      setSourceText(initialPayload.sourceText.slice(0, 30000));
    }
    if (initialPayload.sourceLangCode) {
      setSourceLang(initialPayload.sourceLangCode);
    }
    if (initialPayload.targetLangCode && initialPayload.targetLangCode !== 'auto') {
      setTargetLang(initialPayload.targetLangCode);
    }
    if (typeof initialPayload.constraintsNote === 'string') {
      setConstraintsNote(initialPayload.constraintsNote);
    }
    setError('');
    setTranslatedText('');
    onConsumeInitial?.();
  }, [initialPayload, onConsumeInitial]);
  const [translatedText, setTranslatedText] = useState('');
  const [detectedLang, setDetectedLang] = useState<string>('');
  const [notes, setNotes] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedSource, setCopiedSource] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState(false);

  // Google Translate-style language picker overlay
  const [openPicker, setOpenPicker] = useState<'source' | 'target' | null>(null);
  const [langSearch, setLangSearch] = useState('');
  const toolbarRef = useRef<HTMLDivElement>(null);
  const langSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!openPicker) return;
    setTimeout(() => langSearchInputRef.current?.focus(), 20);
    const onMouseDown = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenPicker(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPicker(null);
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openPicker]);

  const filteredPickerLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    const list = openPicker === 'source'
      ? [{ code: 'auto', name: 'Phát hiện ngôn ngữ', shortLabel: 'Tự động', speechLang: 'en-US' }, ...LANGUAGES]
      : LANGUAGES;
    if (!q) return list;
    return list.filter(
      (l) => l.name.toLowerCase().includes(q) || l.code.toLowerCase().includes(q),
    );
  }, [openPicker, langSearch]);

  function handleTogglePicker(side: 'source' | 'target') {
    if (openPicker === side) {
      setOpenPicker(null);
      return;
    }
    setLangSearch('');
    setOpenPicker(side);
  }

  function handlePickLanguage(code: string) {
    if (openPicker === 'source') {
      if (code !== 'auto' && code === targetLang) {
        setTargetLang(sourceLang === 'auto' ? (code === 'vi' ? 'en' : 'vi') : sourceLang);
      }
      setSourceLang(code);
    } else if (openPicker === 'target') {
      if (code === sourceLang) {
        setSourceLang(targetLang);
      }
      setTargetLang(code);
    }
    setOpenPicker(null);
    setLangSearch('');
  }

  // History
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [historySearch, setHistorySearch] = useState('');

  // Manager: Save directly as new dossier version
  const [savePanelOpen, setSavePanelOpen] = useState(false);
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [selectedDossierId, setSelectedDossierId] = useState('');
  const [versionNote, setVersionNote] = useState('');
  const [savingVersion, setSavingVersion] = useState(false);

  useEffect(() => {
    if (mode !== 'manager' || !savePanelOpen || dossiers.length > 0) return;
    api
      .listDossiers({ limit: 50, sort: 'updated_desc' })
      .then((res) => {
        setDossiers(res.items);
        if (res.items[0]) setSelectedDossierId(res.items[0].id);
      })
      .catch(() => {
        // Silent, user can see empty dropdown
      });
  }, [mode, savePanelOpen, dossiers.length]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (item) =>
        item.sourceText.toLowerCase().includes(q) ||
        item.translatedText.toLowerCase().includes(q) ||
        getLangName(item.detectedSourceLang).toLowerCase().includes(q) ||
        getLangName(item.targetLang).toLowerCase().includes(q),
    );
  }, [history, historySearch]);

  function toastMsg(msg: string, toneType: 'success' | 'error' = 'success') {
    if (notify) notify(msg, toneType);
  }

  async function handleTranslate() {
    const trimmed = sourceText.trim();
    if (!trimmed) {
      setError('Vui lòng nhập nội dung cần dịch ở khung bên trái.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await api.translateText({
        sourceText: trimmed,
        sourceLang,
        targetLang,
        tone,
        constraintsNote: constraintsNote.trim() || undefined,
      });
      setTranslatedText(result.translatedText);
      setDetectedLang(result.detectedSourceLang);
      setNotes(result.notes ?? []);

      const entry: HistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sourceText: trimmed,
        translatedText: result.translatedText,
        sourceLang,
        detectedSourceLang: result.detectedSourceLang,
        targetLang: result.targetLang,
        tone: result.tone,
        notes: result.notes ?? [],
      };
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, MAX_HISTORY);
        saveHistory(next);
        return next;
      });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể kết nối máy chủ dịch thuật. Vui lòng thử lại.',
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSwapLanguages() {
    const resolvedSource = sourceLang === 'auto' ? detectedLang || 'en' : sourceLang;
    const nextSource = targetLang;
    const nextTarget = resolvedSource === nextSource ? (nextSource === 'vi' ? 'en' : 'vi') : resolvedSource;
    setSourceLang(nextSource);
    setTargetLang(nextTarget);
    if (translatedText) {
      setSourceText(translatedText);
      setTranslatedText(sourceText);
      setDetectedLang(nextSource);
      setNotes([]);
    }
  }

  function handleUseOutputAsSource() {
    if (!translatedText) return;
    setSourceText(translatedText);
    const nextSource = targetLang;
    const nextTarget = detectedLang && detectedLang !== nextSource ? detectedLang : nextSource === 'vi' ? 'en' : 'vi';
    setSourceLang(nextSource);
    setTargetLang(nextTarget);
    setTranslatedText('');
    setNotes([]);
  }

  function handleCopy(text: string, which: 'source' | 'target') {
    if (!text) return;
    try {
      void navigator.clipboard.writeText(text);
      if (which === 'source') {
        setCopiedSource(true);
        setTimeout(() => setCopiedSource(false), 1800);
      } else {
        setCopiedTarget(true);
        setTimeout(() => setCopiedTarget(false), 1800);
      }
      toastMsg('Đã sao chép văn bản.');
    } catch {
      toastMsg('Trình duyệt không cho phép sao chép tự động.', 'error');
    }
  }

  function handleSpeak(text: string, langCode: string) {
    if (!text.trim() || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      toastMsg('Trình duyệt hiện tại không hỗ trợ đọc văn bản.', 'error');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.slice(0, 600));
    utter.lang = getSpeechLang(langCode === 'auto' ? detectedLang || 'en' : langCode);
    window.speechSynthesis.speak(utter);
  }

  function handleClear() {
    setSourceText('');
    setTranslatedText('');
    setDetectedLang('');
    setNotes([]);
    setError('');
  }

  function handleLoadHistory(item: HistoryEntry) {
    setSourceLang(item.sourceLang);
    setTargetLang(item.targetLang);
    setTone(item.tone);
    setSourceText(item.sourceText);
    setTranslatedText(item.translatedText);
    setDetectedLang(item.detectedSourceLang);
    setNotes(item.notes ?? []);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleDeleteHistoryItem(id: string) {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveHistory(next);
      return next;
    });
  }

  function handleClearAllHistory() {
    setHistory([]);
    saveHistory([]);
    toastMsg('Đã xóa toàn bộ lịch sử dịch nhanh.');
  }

  async function handleSaveToDossier() {
    if (!selectedDossierId || !translatedText.trim()) return;
    setSavingVersion(true);
    try {
      const res = await api.createVersion(selectedDossierId, {
        translatedText: translatedText.trim(),
        changeNote: versionNote.trim() || 'Lưu từ trang dịch thuật song song',
        bumpType: 'minor',
        status: 'draft',
        setAsActive: true,
      });
      setSavePanelOpen(false);
      toastMsg(res.message || `Đã lưu thành phiên bản ${res.data.versionNumber}.`);
      if (onOpenDossier) onOpenDossier(selectedDossierId);
    } catch (err) {
      toastMsg(err instanceof ApiError ? err.message : 'Không thể lưu phiên bản vào hồ sơ.', 'error');
    } finally {
      setSavingVersion(false);
    }
  }

  const wordCount = countWordsSimple(sourceText);
  const charCount = sourceText.length;
  const outputWordCount = countWordsSimple(translatedText);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          {mode === 'customer' && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại cổng khách hàng</span>
            </button>
          )}
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Dịch thuật song song
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Một bên nhập văn bản gốc, một bên nhận bản dịch ngay — giữ nguyên biến giữ chỗ và chọn ngôn ngữ tự do.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowOptions((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              showOptions
                ? 'border-[#1E3A5F] bg-[#1E3A5F]/10 text-[#1E3A5F] dark:border-[#6BA3D6] dark:bg-[#2B5B84]/25 dark:text-[#9AC6ED]'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Văn phong & ràng buộc</span>
          </button>
        </div>
      </div>

      {/* Main Split-Screen Translator Card (Google Translate layout) */}
      <section className="relative bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
        {/* Clean Google Translate-style Language Bar */}
        <div ref={toolbarRef} className="relative">
          <div className="px-3 sm:px-5 h-14 border-b border-slate-200 dark:border-slate-800 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
            {/* Source Language Picker Trigger */}
            <div className="flex items-center justify-start min-w-0">
              <button
                type="button"
                onClick={() => handleTogglePicker('source')}
                aria-expanded={openPicker === 'source'}
                className={`inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors max-w-full cursor-pointer ${
                  openPicker === 'source'
                    ? 'bg-[#1E3A5F]/10 text-[#1E3A5F] dark:bg-[#2B5B84]/25 dark:text-[#9AC6ED]'
                    : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="truncate">
                  {sourceLang === 'auto' && detectedLang
                    ? `${getLangName(detectedLang)} (đã phát hiện)`
                    : getLangName(sourceLang)}
                </span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 text-slate-500 transition-transform ${
                    openPicker === 'source' ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>

            {/* Swap button */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleSwapLanguages}
                className="p-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#1E3A5F] dark:hover:text-[#9AC6ED] transition-colors cursor-pointer"
                title="Đổi chiều ngôn ngữ"
                aria-label="Đổi chiều ngôn ngữ"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            {/* Target Language Picker Trigger */}
            <div className="flex items-center justify-start min-w-0">
              <button
                type="button"
                onClick={() => handleTogglePicker('target')}
                aria-expanded={openPicker === 'target'}
                className={`inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors max-w-full cursor-pointer ${
                  openPicker === 'target'
                    ? 'bg-[#1E3A5F]/10 text-[#1E3A5F] dark:bg-[#2B5B84]/25 dark:text-[#9AC6ED]'
                    : 'text-[#1E3A5F] dark:text-[#9AC6ED] hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="truncate">{getLangName(targetLang)}</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 text-slate-500 transition-transform ${
                    openPicker === 'target' ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Searchable Multi-Column Language Selector Panel (like Google Translate) */}
          {openPicker && (
            <div
              role="listbox"
              aria-label={openPicker === 'source' ? 'Chọn ngôn ngữ nguồn' : 'Chọn ngôn ngữ đích'}
              className="absolute left-0 right-0 top-full z-30 bg-white dark:bg-[#131A24] border-b border-slate-200 dark:border-slate-800 shadow-lg rounded-b-2xl"
            >
              <div className="px-4 sm:px-6 py-3 border-b border-slate-100 dark:border-slate-800/80 flex items-center gap-3">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  ref={langSearchInputRef}
                  type="text"
                  value={langSearch}
                  onChange={(e) => setLangSearch(e.target.value)}
                  placeholder={`Tìm ${openPicker === 'source' ? 'ngôn ngữ nguồn' : 'ngôn ngữ đích'}...`}
                  className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                />
                {langSearch && (
                  <button
                    type="button"
                    onClick={() => setLangSearch('')}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Xóa tìm kiếm"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpenPicker(null)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                >
                  Đóng
                </button>
              </div>

              <div className="p-4 sm:p-5 max-h-[300px] overflow-y-auto">
                {filteredPickerLanguages.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    Không tìm thấy ngôn ngữ phù hợp.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">
                    {filteredPickerLanguages.map((lang) => {
                      const selected =
                        openPicker === 'source'
                          ? sourceLang === lang.code
                          : targetLang === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => handlePickLanguage(lang.code)}
                          className={`flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg text-left transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#1E3A5F]/10 text-[#1E3A5F] font-semibold dark:bg-[#2B5B84]/25 dark:text-[#9AC6ED]'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <span className="truncate">{lang.name}</span>
                          {selected && <Check className="w-4 h-4 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Optional Tone & Constraints Strip */}
        {showOptions && (
          <div className="px-4 sm:px-6 py-3 bg-slate-50/80 dark:bg-[#0C1118]/80 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                Văn phong:
              </span>
              {(Object.keys(TRANSLATION_TONE_LABELS) as TranslationTone[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTone(t)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    tone === t
                      ? 'bg-[#1E3A5F] text-white dark:bg-[#2B5B84]'
                      : 'text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A24] hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {TRANSLATION_TONE_LABELS[t]}
                </button>
              ))}
            </div>
            <div className="md:col-span-7">
              <input
                type="text"
                value={constraintsNote}
                onChange={(e) => setConstraintsNote(e.target.value)}
                placeholder="Ghi chú hạn chế / thuật ngữ bắt buộc (VD: giữ nguyên từ 'SLA', xưng 'Quý khách'...)"
                className="w-full px-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Two-Pane Side-by-Side Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
          {/* LEFT PANE: Source Input */}
          <div className="flex flex-col min-h-[290px] lg:min-h-[380px] p-4 sm:p-6">
            <div className="flex items-start justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Văn bản gốc · {getLangName(sourceLang)}
              </span>
              {sourceText && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="p-1 -mr-1 -mt-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Xóa văn bản"
                  aria-label="Xóa văn bản"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <textarea
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value.slice(0, 30000))}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleTranslate();
                }
              }}
              placeholder="Nhập hoặc dán văn bản cần dịch tại đây... (Ctrl + Enter để dịch nhanh)"
              className="flex-1 w-full resize-none bg-transparent text-base sm:text-lg leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none min-h-[190px] lg:min-h-[260px]"
            />

            {!sourceText && (
              <div className="pt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span>Mẫu thử:</span>
                {QUICK_SAMPLES.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => {
                      setSourceLang(s.sourceLang);
                      setTargetLang(s.targetLang);
                      setTone(s.tone);
                      setSourceText(s.text);
                      setError('');
                    }}
                    className="text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline underline-offset-4 font-medium cursor-pointer"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}

            <div className="pt-4 mt-auto border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleSpeak(sourceText, sourceLang)}
                  disabled={!sourceText.trim()}
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  title="Nghe văn bản gốc"
                  aria-label="Nghe văn bản gốc"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(sourceText, 'source')}
                  disabled={!sourceText.trim()}
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  title="Sao chép văn bản gốc"
                  aria-label="Sao chép văn bản gốc"
                >
                  {copiedSource ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
                <span className="ml-2 font-mono tabular-nums text-xs text-slate-400 dark:text-slate-500">
                  {wordCount} từ · {charCount.toLocaleString('vi-VN')} / 30.000
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handleTranslate()}
                disabled={loading || !sourceText.trim()}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] dark:hover:bg-[#356C9A] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{loading ? 'Đang dịch...' : 'Dịch ngay'}</span>
              </button>
            </div>
          </div>

          {/* RIGHT PANE: Translation Output */}
          <div className="flex flex-col min-h-[290px] lg:min-h-[380px] p-4 sm:p-6 bg-slate-50/70 dark:bg-[#0C1118]/75 rounded-b-2xl lg:rounded-bl-none lg:rounded-br-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="text-xs font-medium text-[#1E3A5F] dark:text-[#8DC0EE]">
                Bản dịch · {getLangName(targetLang)} · {TRANSLATION_TONE_LABELS[tone]}
              </span>
            </div>

            <div className="flex-1 min-h-[190px] lg:min-h-[260px]">
              {error ? (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300 leading-relaxed"
                >
                  {error}
                </div>
              ) : loading ? (
                <div className="space-y-3 pt-2 animate-pulse">
                  <div className="h-5 bg-slate-200/80 dark:bg-slate-800 rounded w-11/12" />
                  <div className="h-5 bg-slate-200/80 dark:bg-slate-800 rounded w-4/5" />
                  <div className="h-5 bg-slate-200/80 dark:bg-slate-800 rounded w-2/3" />
                </div>
              ) : translatedText ? (
                <div className="space-y-4">
                  <div className="text-base sm:text-lg leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-wrap select-text">
                    {translatedText}
                  </div>
                  {notes.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Lưu ý thuật ngữ
                      </div>
                      {notes.map((n, i) => (
                        <p key={i} className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          · {n}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-base sm:text-lg text-slate-400 dark:text-slate-500 pt-1">
                  Bản dịch sẽ hiển thị ở đây sau khi bạn nhấn &ldquo;Dịch ngay&rdquo;.
                </p>
              )}
            </div>

            <div className="pt-4 mt-auto border-t border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleSpeak(translatedText, targetLang)}
                  disabled={!translatedText}
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  title="Nghe bản dịch"
                  aria-label="Nghe bản dịch"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(translatedText, 'target')}
                  disabled={!translatedText}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  title="Sao chép bản dịch"
                >
                  {copiedTarget ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>{copiedTarget ? 'Đã sao chép' : 'Sao chép'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleUseOutputAsSource}
                  disabled={!translatedText}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  title="Chuyển bản dịch sang ô nhập để dịch ngược"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Dịch ngược</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {translatedText && (
                  <span className="font-mono tabular-nums text-xs text-slate-400 dark:text-slate-500">
                    {outputWordCount} từ
                  </span>
                )}
                {mode === 'manager' && translatedText && (
                  <button
                    type="button"
                    onClick={() => setSavePanelOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E3A5F] dark:text-[#9AC6ED] border border-[#1E3A5F]/30 dark:border-[#6BA3D6]/40 bg-white dark:bg-[#131A24] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>Lưu vào hồ sơ</span>
                  </button>
                )}
                {mode === 'customer' && onSendToRequest && sourceText.trim() && (
                  <button
                    type="button"
                    onClick={() =>
                      onSendToRequest({
                        sourceText: sourceText.trim(),
                        sourceLangCode: sourceLang === 'auto' ? detectedLang || 'en' : sourceLang,
                        targetLangCode: targetLang,
                        constraintsNote: constraintsNote.trim(),
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E3A5F] dark:text-[#9AC6ED] border border-[#1E3A5F]/30 dark:border-[#6BA3D6]/40 bg-white dark:bg-[#131A24] hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Gửi dịch chuyên sâu</span>
                  </button>
                )}
              </div>
            </div>

            {/* Inline Manager Save-to-Dossier Form */}
            {mode === 'manager' && savePanelOpen && translatedText && (
              <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={selectedDossierId}
                    onChange={(e) => setSelectedDossierId(e.target.value)}
                    className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
                  >
                    {dossiers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.title}
                      </option>
                    ))}
                    {dossiers.length === 0 && <option value="">Chưa có hồ sơ nào</option>}
                  </select>
                  <input
                    type="text"
                    value={versionNote}
                    onChange={(e) => setVersionNote(e.target.value)}
                    placeholder="Ghi chú phiên bản..."
                    className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingVersion || !selectedDossierId}
                    onClick={() => void handleSaveToDossier()}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    {savingVersion ? 'Đang lưu...' : 'Xác nhận lưu phiên bản'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSavePanelOpen(false)}
                    className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Translation History */}
      <section className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#1E3A5F] dark:text-[#8DC0EE]" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Lịch sử dịch gần đây ({filteredHistory.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Tìm nội dung hoặc ngôn ngữ..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0C1118] text-slate-900 dark:text-slate-100 focus:border-[#1E3A5F] focus:outline-none w-56"
              />
            </div>
            {historySearch && (
              <button
                type="button"
                onClick={() => setHistorySearch('')}
                className="text-xs text-[#1E3A5F] dark:text-[#8DC0EE] hover:underline cursor-pointer"
              >
                Bỏ lọc
              </button>
            )}
            {history.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllHistory}
                className="text-xs text-red-700 dark:text-red-400 hover:underline cursor-pointer ml-1"
              >
                Xóa tất cả
              </button>
            )}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {history.length === 0
              ? 'Chưa có lượt dịch nào gần đây.'
              : 'Không tìm thấy lượt dịch nào phù hợp.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredHistory.map((item) => (
              <div
                key={item.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 group"
              >
                <button
                  type="button"
                  onClick={() => handleLoadHistory(item)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="font-mono font-semibold text-[#1E3A5F] dark:text-[#8DC0EE] uppercase">
                      {item.detectedSourceLang} → {item.targetLang}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {TRANSLATION_TONE_LABELS[item.tone]}
                    </span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs sm:text-sm">
                    <p className="text-slate-600 dark:text-slate-400 line-clamp-2">
                      {item.sourceText}
                    </p>
                    <p className="text-slate-900 dark:text-slate-100 font-medium line-clamp-2">
                      {item.translatedText}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteHistoryItem(item.id)}
                  className="p-1.5 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 self-end sm:self-start cursor-pointer shrink-0"
                  title="Xóa mục lịch sử"
                  aria-label="Xóa mục lịch sử"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
