import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import {
  COMPLEXITY_LABELS,
  DOMAIN_LABELS,
  formatRelativeDate,
  type AnalysisSummaryItem,
} from '../types/domain.ts';

interface AnalysisViewProps {
  refreshKey: number;
  onOpenDossier: (id: string) => void;
  notify: (message: string, tone?: 'success' | 'error') => void;
}

export function AnalysisView({ refreshKey, onOpenDossier, notify }: AnalysisViewProps) {
  const [items, setItems] = useState<AnalysisSummaryItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await api.listAnalyses();
      setItems(data);
      setSelectedId((prev) =>
        prev && data.some((d) => d.dossierId === prev) ? prev : data[0]?.dossierId ?? null,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu phân tích.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [refreshKey]);

  async function handleReanalyze(dossierId: string) {
    setAnalyzingId(dossierId);
    try {
      await api.runAnalysis(dossierId);
      await load();
      notify('Đã cập nhật kết quả phân tích ngôn ngữ.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Không thể phân tích hồ sơ.', 'error');
    } finally {
      setAnalyzingId(null);
    }
  }

  const selected = items.find((i) => i.dossierId === selectedId) ?? null;
  const chartData = items.map((item) => ({
    code: item.dossierCode,
    hours: item.latest?.estimatedHours ?? 0,
    words: item.latest?.sourceWordCount ?? 0,
  }));

  if (loading && items.length === 0) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-56 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-64 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Phân tích văn bản & khối lượng dịch
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Tính toán tự động số từ, độ phức tạp, giờ công ước tính, tỷ lệ giãn nở bản dịch và mức độ tuân thủ quy tắc hạn chế.
        </p>
      </div>

      {error && (
        <div className="p-4 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl">
          {error}
        </div>
      )}

      {/* Dual Charts: Effort + Complexity Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Ước tính giờ dịch theo từng hồ sơ
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-5">
            Tính dựa trên số từ nguồn (hỗ trợ tiếng Việt và ký tự CJK) nhân hệ số độ phức tạp lĩnh vực
          </p>
          {chartData.length > 0 ? (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                  <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: 'none',
                      borderRadius: 8,
                      color: '#f8fafc',
                      fontSize: 12,
                    }}
                    formatter={(value: unknown) => [`${value} giờ`, 'Ước tính']}
                  />
                  <Bar dataKey="hours" fill="#2B5B84" radius={[4, 4, 0, 0]} maxBarSize={38} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">Chưa có hồ sơ nào để phân tích.</p>
          )}
        </section>

        <section className="lg:col-span-4 p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Phân loại độ khó
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tỷ trọng mức độ chuyên sâu toàn kho hồ sơ
          </p>
          {(() => {
            const counts: Record<string, number> = {
              basic: 0,
              intermediate: 0,
              advanced: 0,
              specialized: 0,
            };
            items.forEach((it) => {
              const lvl = it.latest?.complexityLevel;
              if (lvl) counts[lvl] = (counts[lvl] ?? 0) + 1;
            });
            const pieData = [
              { key: 'basic', name: 'Cơ bản', value: counts.basic, color: '#94a3b8' },
              { key: 'intermediate', name: 'Trung bình', value: counts.intermediate, color: '#64748b' },
              { key: 'advanced', name: 'Nâng cao', value: counts.advanced, color: '#2B5B84' },
              { key: 'specialized', name: 'Chuyên sâu', value: counts.specialized, color: '#1E3A5F' },
            ];
            return (
              <>
                <div className="h-[165px] w-full mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData.filter((d) => d.value > 0)}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={44}
                        outerRadius={68}
                        paddingAngle={2}
                      >
                        {pieData
                          .filter((d) => d.value > 0)
                          .map((entry) => (
                            <Cell key={entry.key} fill={entry.color} stroke="transparent" />
                          ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          border: 'none',
                          borderRadius: 8,
                          color: '#f8fafc',
                          fontSize: 12,
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs mt-1">
                  {pieData.map((row) => (
                    <div key={row.key} className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">{row.name}</span>
                      <span className="font-mono tabular-nums font-medium">{row.value}</span>
                    </div>
                  ))}
                </div>
              </>
            );
          })()}
        </section>
      </div>

      {/* Split inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
          {items.map((item) => {
            const active = item.dossierId === selectedId;
            return (
              <button
                key={item.dossierId}
                type="button"
                onClick={() => setSelectedId(item.dossierId)}
                className={`w-full p-4 text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1E3A5F]/8 dark:bg-[#2B5B84]/20'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">{item.dossierCode}</span>
                  <span className="font-mono">{item.pairLabel}</span>
                </div>
                <div className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
                  {item.dossierTitle}
                </div>
                <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {DOMAIN_LABELS[item.domain]} · {item.latest?.sourceWordCount ?? 0} từ ·{' '}
                  {item.latest ? COMPLEXITY_LABELS[item.latest.complexityLevel] : 'Chưa phân tích'}
                </div>
              </button>
            );
          })}
          {items.length === 0 && (
            <div className="p-8 text-center text-sm text-slate-500">Chưa có dữ liệu hồ sơ.</div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          {selected && selected.latest ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {selected.dossierCode} · {selected.pairLabel} · Cập nhật{' '}
                    {formatRelativeDate(selected.latest.analyzedAt)}
                  </div>
                  <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {selected.dossierTitle}
                  </h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenDossier(selected.dossierId)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Mở hồ sơ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReanalyze(selected.dossierId)}
                    disabled={analyzingId === selected.dossierId}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        analyzingId === selected.dossierId ? 'animate-spin' : ''
                      }`}
                    />
                    <span>Chạy lại</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Từ nguồn / đích</div>
                  <div className="mt-1 font-mono tabular-nums text-lg font-semibold">
                    {selected.latest.sourceWordCount} / {selected.latest.targetWordCount}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Tỷ lệ ký tự</div>
                  <div className="mt-1 font-mono tabular-nums text-lg font-semibold">
                    {selected.latest.lengthRatio}x
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Độ phức tạp</div>
                  <div className="mt-1 text-base font-semibold">
                    {COMPLEXITY_LABELS[selected.latest.complexityLevel]}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Thời gian ước tính</div>
                  <div className="mt-1 font-mono tabular-nums text-lg font-semibold">
                    {selected.latest.estimatedHours}h
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Ký tự nguồn: </span>
                  <span className="font-mono tabular-nums">{selected.latest.sourceCharCount}</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Số câu / đoạn: </span>
                  <span className="font-mono tabular-nums">
                    {selected.latest.sourceSentenceCount} / {selected.latest.sourceParagraphCount}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">TB từ mỗi câu: </span>
                  <span className="font-mono tabular-nums">
                    {selected.latest.avgWordsPerSentence}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Độ dài từ TB: </span>
                  <span className="font-mono tabular-nums">{selected.latest.avgWordLength} ký tự</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Thời gian đọc: </span>
                  <span className="font-mono tabular-nums">
                    ~{selected.latest.readingTimeMinutes} phút
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Đạt quy tắc: </span>
                  <span className="font-mono tabular-nums">
                    {selected.latest.compliancePassedCount}/{selected.latest.complianceTotalCount}
                  </span>
                </div>
              </div>

              {selected.latest.detectedPlaceholders.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold mb-1.5">Biến giữ chỗ phát hiện trong nguồn</h4>
                  <p className="font-mono text-xs text-slate-700 dark:text-slate-300">
                    {selected.latest.detectedPlaceholders.join(' · ')}
                  </p>
                </div>
              )}

              <div>
                <h4 className="text-sm font-semibold mb-2">Nhận định chuyên môn</h4>
                <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
                  {selected.latest.terminologyNotes.map((note, idx) => (
                    <li key={idx}>· {note}</li>
                  ))}
                </ul>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-sm font-semibold mb-2.5">Kết quả đối chiếu hạn chế</h4>
                <div className="space-y-2">
                  {selected.latest.violations.map((v) => (
                    <div
                      key={v.constraintId}
                      className="flex items-start gap-2.5 text-sm py-1.5"
                    >
                      {v.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-red-700 dark:text-red-400 mt-0.5 shrink-0" />
                      )}
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {v.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {v.message}
                        </div>
                      </div>
                    </div>
                  ))}
                  {selected.latest.violations.length === 0 && (
                    <p className="text-sm text-slate-500">Không có quy tắc hạn chế nào gắn với hồ sơ này.</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500">
              Chọn một hồ sơ ở cột bên trái để xem báo cáo phân tích chi tiết.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
