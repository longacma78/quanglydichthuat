import { useEffect, useState } from 'react';
import { CheckSquare, Download, Search, Square } from 'lucide-react';
import { api, ApiError } from '../services/api.ts';
import type { ApiContractData } from '../types/domain.ts';

interface ApiDocsViewProps {
  notify: (message: string, tone?: 'success' | 'error') => void;
}

const ACCEPTANCE_SCENARIOS = [
  'Đăng nhập bằng cùng một tài khoản trên website và ứng dụng Android (Expo).',
  'Thêm hồ sơ mới trên website và truy vấn lại trên Android thấy bản ghi mới.',
  'Sửa hoặc xóa dữ liệu từ REST API / Android và website cập nhật khi tải lại.',
  'Gửi request thiếu trường bắt buộc (400) hoặc sai ID (404) nhận thông báo lỗi JSON rõ ràng.',
  'Truy cập hồ sơ của tài khoản khác bị từ chối với HTTP 403 Forbidden.',
  'Ngắt kết nối mạng trên ứng dụng client báo lỗi kết nối rõ ràng, không thoát đột ngột.',
];

const METHOD_COLORS: Record<string, string> = {
  GET: 'text-emerald-700 dark:text-emerald-400',
  POST: 'text-[#1E3A5F] dark:text-[#7BB0E0]',
  PUT: 'text-amber-700 dark:text-amber-400',
  DELETE: 'text-red-700 dark:text-red-400',
};

export function ApiDocsView({ notify }: ApiDocsViewProps) {
  const [contract, setContract] = useState<ApiContractData | null>(null);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [checked, setChecked] = useState<boolean[]>(() =>
    ACCEPTANCE_SCENARIOS.map(() => false),
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getApiContract()
      .then((res) => setContract(res))
      .catch((err) =>
        notify(err instanceof ApiError ? err.message : 'Không thể tải API Contract.', 'error'),
      )
      .finally(() => setLoading(false));
  }, []);

  async function handleDownloadPostman() {
    try {
      await api.downloadPostman();
      notify('Đã tải xuống Postman Collection v2.1 JSON.');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Không thể tải Postman Collection.',
        'error',
      );
    }
  }

  const groups = contract
    ? Array.from(new Set(contract.endpoints.map((e) => e.group)))
    : [];

  const filteredEndpoints = (contract?.endpoints ?? []).filter((ep) => {
    if (groupFilter && ep.group !== groupFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-64 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-64 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Tài liệu kiến trúc & REST API
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Lược đồ cơ sở dữ liệu, danh sách {contract?.totalEndpoints ?? 0} endpoint thực tế đang chạy và bộ kiểm thử Postman Collection để tích hợp web cùng Android (Expo).
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadPostman}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] dark:bg-[#2B5B84] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Tải Postman Collection</span>
        </button>
      </div>

      {/* Database Collections */}
      <section>
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
          Cấu trúc cơ sở dữ liệu ({contract?.collections.length ?? 0} collections)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {contract?.collections.map((col) => (
            <div
              key={col.name}
              className="p-4 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl"
            >
              <div className="font-mono text-sm font-semibold text-[#1E3A5F] dark:text-[#7BB0E0]">
                {col.name}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {col.description}
              </p>
              <p className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 font-mono text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {col.fields.join(', ')}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Endpoints table */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Danh mục API Contract ({filteredEndpoints.length})
          </h2>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Lọc đường dẫn hoặc mô tả..."
                className="pl-9 pr-3.5 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
              />
            </div>
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131A24]"
            >
              <option value="">Tất cả phân hệ</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4 whitespace-nowrap">Phương thức</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Đường dẫn</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Phân hệ</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Xác thực</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Chức năng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredEndpoints.map((ep, idx) => (
                  <tr key={`${ep.method}-${ep.path}-${idx}`}>
                    <td className={`py-2.5 px-4 font-mono text-xs font-semibold ${METHOD_COLORS[ep.method] ?? ''}`}>
                      {ep.method}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {ep.path}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {ep.group}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {ep.auth ? 'Bearer Token' : 'Công khai'}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-slate-300 min-w-[240px]">
                      {ep.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Acceptance checklist */}
      <section className="p-6 bg-white dark:bg-[#131A24] border border-slate-200 dark:border-slate-800 rounded-xl">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Danh mục kịch bản nghiệm thu liên nền tảng
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 mb-4">
          Đánh dấu các kịch bản bạn đã kiểm thử trên Postman, giao diện web và ứng dụng di động Expo.
        </p>
        <div className="space-y-2.5">
          {ACCEPTANCE_SCENARIOS.map((text, idx) => {
            const done = checked[idx];
            return (
              <button
                key={idx}
                type="button"
                onClick={() =>
                  setChecked((prev) => prev.map((val, i) => (i === idx ? !val : val)))
                }
                className="w-full flex items-start gap-3 text-left py-1.5 text-sm text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                {done ? (
                  <CheckSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                )}
                <span className={done ? 'line-through text-slate-400 dark:text-slate-500' : ''}>
                  {text}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
