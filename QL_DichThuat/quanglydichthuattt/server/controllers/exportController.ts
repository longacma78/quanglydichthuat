import type { Request, Response } from 'express';
import { getDatabaseEngineInfo, getDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { countWords } from '../models/linguisticEngine.ts';

function escapeCsvCell(raw: string | number | null | undefined): string {
  const str = String(raw ?? '');
  // Neutralize CSV formula injection (Excel/Sheets)
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportDossiersCsv(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const langMap = new Map(db.languages.filter((l) => l.ownerId === userId).map((l) => [l.id, l]));
  const dossiers = db.dossiers
    .filter((d) => d.ownerId === userId)
    .sort((a, b) => a.code.localeCompare(b.code));

  const headers = [
    'Mã hồ sơ',
    'Tiêu đề',
    'Lĩnh vực',
    'Ngôn ngữ nguồn',
    'Ngôn ngữ đích',
    'Số từ gốc',
    'Trạng thái',
    'Mức ưu tiên',
    'Hạn hoàn thành',
    'Khách hàng',
    'Phiên bản hiện hành',
    'Số cảnh báo hạn chế',
  ];

  const rows = dossiers.map((d) => {
    const activeVersion = db.versions.find((v) => v.id === d.activeVersionId);
    return [
      d.code,
      d.title,
      d.domain,
      langMap.get(d.sourceLangId)?.name ?? '',
      langMap.get(d.targetLangId)?.name ?? '',
      countWords(d.sourceText),
      d.status,
      d.priority,
      d.deadline,
      d.clientName,
      activeVersion?.versionNumber ?? 'Chưa có',
      activeVersion?.violationCount ?? 0,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csv = `\uFEFF${headers.map(escapeCsvCell).join(',')}\n${rows.join('\n')}`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ho-so-dich-thuat.csv"');
  res.status(200).send(csv);
}

export const API_ENDPOINTS = [
  { group: 'Xác thực', method: 'POST', path: '/api/auth/register', auth: false, summary: 'Đăng ký tài khoản mới (hash scrypt)' },
  { group: 'Xác thực', method: 'POST', path: '/api/auth/login', auth: false, summary: 'Đăng nhập và nhận Bearer token' },
  { group: 'Xác thực', method: 'POST', path: '/api/auth/demo', auth: false, summary: 'Tạo không gian dùng thử cô lập kèm dữ liệu mẫu' },
  { group: 'Xác thực', method: 'POST', path: '/api/auth/logout', auth: true, summary: 'Thu hồi phiên đăng nhập' },
  { group: 'Xác thực', method: 'GET', path: '/api/auth/me', auth: true, summary: 'Lấy thông tin phiên hiện tại' },
  { group: 'Hồ sơ cá nhân', method: 'GET', path: '/api/profile', auth: true, summary: 'Xem hồ sơ người dùng và thống kê' },
  { group: 'Hồ sơ cá nhân', method: 'PUT', path: '/api/profile', auth: true, summary: 'Cập nhật họ tên, chức danh, đơn vị' },
  { group: 'Hồ sơ cá nhân', method: 'PUT', path: '/api/profile/password', auth: true, summary: 'Đổi mật khẩu (xác minh mật khẩu cũ)' },
  { group: 'Tổng quan', method: 'GET', path: '/api/dashboard', auth: true, summary: 'KPI tổng hợp, dữ liệu biểu đồ và hạn sắp tới' },
  { group: 'Ngôn ngữ', method: 'GET', path: '/api/languages', auth: true, summary: 'Danh sách ngôn ngữ (tìm kiếm, lọc)' },
  { group: 'Ngôn ngữ', method: 'POST', path: '/api/languages', auth: true, summary: 'Thêm ngôn ngữ mới (BCP-47)' },
  { group: 'Ngôn ngữ', method: 'GET', path: '/api/languages/:id', auth: true, summary: 'Chi tiết ngôn ngữ và số lượng hồ sơ sử dụng' },
  { group: 'Ngôn ngữ', method: 'PUT', path: '/api/languages/:id', auth: true, summary: 'Cập nhật ngôn ngữ' },
  { group: 'Ngôn ngữ', method: 'DELETE', path: '/api/languages/:id', auth: true, summary: 'Xóa ngôn ngữ không còn tham chiếu' },
  { group: 'Hồ sơ cần dịch', method: 'GET', path: '/api/dossiers', auth: true, summary: 'Danh sách hồ sơ (search, filter, sort, phân trang)' },
  { group: 'Hồ sơ cần dịch', method: 'POST', path: '/api/dossiers', auth: true, summary: 'Tạo hồ sơ mới và chạy phân tích ban đầu' },
  { group: 'Hồ sơ cần dịch', method: 'GET', path: '/api/dossiers/:id', auth: true, summary: 'Chi tiết hồ sơ kèm ngôn ngữ, phân tích, hạn chế, phiên bản' },
  { group: 'Hồ sơ cần dịch', method: 'PUT', path: '/api/dossiers/:id', auth: true, summary: 'Cập nhật hồ sơ và tự đánh giá lại phiên bản hiện hành' },
  { group: 'Hồ sơ cần dịch', method: 'DELETE', path: '/api/dossiers/:id', auth: true, summary: 'Xóa hồ sơ và các bản ghi liên quan' },
  { group: 'Hồ sơ cần dịch', method: 'POST', path: '/api/dossiers/:id/duplicate', auth: true, summary: 'Nhân bản nhanh hồ sơ dịch thuật thành bản nháp mới' },
  { group: 'Hồ sơ cần dịch', method: 'PATCH', path: '/api/dossiers/bulk-status', auth: true, summary: 'Cập nhật trạng thái hàng loạt cho nhiều hồ sơ' },
  { group: 'Phân tích', method: 'GET', path: '/api/analyses', auth: true, summary: 'Tổng hợp phân tích tất cả hồ sơ' },
  { group: 'Phân tích', method: 'GET', path: '/api/dossiers/:id/analysis', auth: true, summary: 'Lịch sử phân tích của một hồ sơ' },
  { group: 'Phân tích', method: 'POST', path: '/api/dossiers/:id/analyze', auth: true, summary: 'Chạy lại phân tích văn bản và tuân thủ hạn chế' },
  { group: 'Hạn chế', method: 'GET', path: '/api/constraints', auth: true, summary: 'Danh sách quy tắc hạn chế (lọc theo phạm vi/loại/mức độ)' },
  { group: 'Hạn chế', method: 'POST', path: '/api/constraints', auth: true, summary: 'Thêm quy tắc hạn chế mới' },
  { group: 'Hạn chế', method: 'GET', path: '/api/constraints/:id', auth: true, summary: 'Chi tiết quy tắc hạn chế' },
  { group: 'Hạn chế', method: 'PUT', path: '/api/constraints/:id', auth: true, summary: 'Cập nhật quy tắc và đánh giá lại bản dịch' },
  { group: 'Hạn chế', method: 'DELETE', path: '/api/constraints/:id', auth: true, summary: 'Xóa quy tắc hạn chế' },
  { group: 'Hạn chế', method: 'POST', path: '/api/constraints/test', auth: true, summary: 'Kiểm thử nhanh bản dịch theo các quy tắc đang bật' },
  { group: 'Phiên bản dịch', method: 'GET', path: '/api/versions', auth: true, summary: 'Danh sách phiên bản dịch (tìm kiếm, lọc)' },
  { group: 'Phiên bản dịch', method: 'POST', path: '/api/dossiers/:id/versions', auth: true, summary: 'Tạo phiên bản dịch mới (tăng v1.x / v2.0)' },
  { group: 'Phiên bản dịch', method: 'GET', path: '/api/versions/compare', auth: true, summary: 'So sánh diff dòng giữa hai phiên bản' },
  { group: 'Phiên bản dịch', method: 'GET', path: '/api/versions/:id', auth: true, summary: 'Chi tiết phiên bản dịch' },
  { group: 'Phiên bản dịch', method: 'PUT', path: '/api/versions/:id', auth: true, summary: 'Cập nhật nội dung hoặc duyệt phiên bản' },
  { group: 'Phiên bản dịch', method: 'DELETE', path: '/api/versions/:id', auth: true, summary: 'Xóa phiên bản dịch' },
  { group: 'Phiên bản dịch', method: 'POST', path: '/api/versions/:id/restore', auth: true, summary: 'Đặt làm phiên bản dịch chính thức của hồ sơ' },
  { group: 'Cổng khách hàng (Công khai)', method: 'GET', path: '/api/public/catalog', auth: false, summary: 'Lấy danh sách ngôn ngữ hỗ trợ và mã tra cứu mẫu' },
  { group: 'Cổng khách hàng (Công khai)', method: 'POST', path: '/api/public/requests', auth: false, summary: 'Khách hàng gửi yêu cầu dịch thuật và nhận mã theo dõi' },
  { group: 'Cổng khách hàng (Công khai)', method: 'GET', path: '/api/public/track', auth: false, summary: 'Tra cứu tiến độ yêu cầu theo mã YC-2026-XXX' },
  { group: 'Tài khoản khách hàng', method: 'GET', path: '/api/customer/requests', auth: true, summary: 'Xem danh sách yêu cầu của tôi kèm bản dịch đã duyệt' },
  { group: 'Tài khoản khách hàng', method: 'POST', path: '/api/customer/requests/:id/respond', auth: true, summary: 'Xác nhận báo giá, bổ sung ghi chú, đổi hạn hoặc hủy yêu cầu' },
  { group: 'Dịch nhanh song song', method: 'POST', path: '/api/translate', auth: false, summary: 'Dịch văn bản hai bên (tự nhận diện ngôn ngữ, văn phong, giữ biến)' },
  { group: 'Yêu cầu khách hàng', method: 'GET', path: '/api/requests', auth: true, summary: 'Quản lý danh sách yêu cầu từ cổng khách hàng' },
  { group: 'Yêu cầu khách hàng', method: 'PUT', path: '/api/requests/:id', auth: true, summary: 'Cập nhật trạng thái và phản hồi tiến độ cho khách' },
  { group: 'Yêu cầu khách hàng', method: 'POST', path: '/api/requests/:id/convert', auth: true, summary: 'Chuyển yêu cầu khách hàng thành hồ sơ dịch thuật' },
  { group: 'Yêu cầu khách hàng', method: 'DELETE', path: '/api/requests/:id', auth: true, summary: 'Xóa yêu cầu khách hàng' },
  { group: 'Xuất dữ liệu & Tài liệu', method: 'GET', path: '/api/export/csv', auth: true, summary: 'Xuất danh sách hồ sơ dịch thuật định dạng CSV' },
  { group: 'Xuất dữ liệu & Tài liệu', method: 'GET', path: '/api/docs/contract', auth: false, summary: 'Lược đồ CSDL và danh sách API Contract JSON' },
  { group: 'Xuất dữ liệu & Tài liệu', method: 'GET', path: '/api/docs/postman', auth: false, summary: 'Tải xuống Postman Collection v2.1 JSON' },
];

export function getApiContract(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: {
      project: 'DịchHồSơ — Quản lý hồ sơ dịch thuật',
      database: getDatabaseEngineInfo(),
      totalEndpoints: API_ENDPOINTS.length,
      endpoints: API_ENDPOINTS,
      collections: [
        {
          name: 'users',
          description: 'Tài khoản người dùng (mật khẩu băm scrypt + salt, không lưu plaintext)',
          fields: ['id', 'email', 'fullName', 'role', 'title', 'organization', 'passwordHash', 'passwordSalt'],
        },
        {
          name: 'languages',
          description: 'Danh mục ngôn ngữ nguồn/đích theo chuẩn BCP-47',
          fields: ['id', 'ownerId', 'code', 'name', 'nativeName', 'direction', 'defaultFormality', 'scriptNote'],
        },
        {
          name: 'dossiers',
          description: 'Hồ sơ cần dịch và siêu dữ liệu nghiệp vụ',
          fields: ['id', 'ownerId', 'code', 'title', 'domain', 'sourceLangId', 'targetLangId', 'sourceText', 'status', 'priority', 'deadline', 'activeVersionId'],
        },
        {
          name: 'constraints',
          description: 'Quy tắc hạn chế: giới hạn ký tự, độ dài dòng, từ cấm, thuật ngữ bắt buộc, biến giữ chỗ',
          fields: ['id', 'ownerId', 'dossierId', 'title', 'type', 'severity', 'value', 'isActive'],
        },
        {
          name: 'versions',
          description: 'Phiên bản dịch theo số hiệu vMajor.Minor kèm lịch sử vi phạm',
          fields: ['id', 'ownerId', 'dossierId', 'versionNumber', 'translatedText', 'changeNote', 'status', 'wordCount', 'compliancePassed', 'violations'],
        },
        {
          name: 'analyses',
          description: 'Báo cáo phân tích ngôn ngữ và thời gian ước tính theo từng hồ sơ',
          fields: ['id', 'ownerId', 'dossierId', 'versionId', 'sourceWordCount', 'sourceSentenceCount', 'complexityLevel', 'estimatedHours', 'lengthRatio', 'terminologyNotes'],
        },
        {
          name: 'clientRequests',
          description: 'Yêu cầu dịch thuật gửi từ cổng khách hàng kèm mã tra cứu công khai',
          fields: ['id', 'trackingCode', 'customerName', 'title', 'domain', 'sourceLangCode', 'targetLangCode', 'wordCount', 'estimatedFeeVnd', 'status', 'managerReply', 'linkedDossierCode'],
        },
      ],
    },
  });
}

interface PostmanReqOpts {
  name: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  auth?: boolean;
  body?: unknown;
  tests?: string[];
}

function makeItem(opts: PostmanReqOpts) {
  const headers: Array<{ key: string; value: string }> = [];
  if (opts.body !== undefined) {
    headers.push({ key: 'Content-Type', value: 'application/json' });
  }
  if (opts.auth) {
    headers.push({ key: 'Authorization', value: 'Bearer {{token}}' });
  }
  const item: Record<string, unknown> = {
    name: opts.name,
    request: {
      method: opts.method,
      header: headers,
      url: `{{baseUrl}}${opts.path}`,
      ...(opts.body !== undefined
        ? { body: { mode: 'raw', raw: JSON.stringify(opts.body, null, 2) } }
        : {}),
    },
  };
  if (opts.tests && opts.tests.length > 0) {
    item.event = [
      {
        listen: 'test',
        script: { type: 'text/javascript', exec: opts.tests },
      },
    ];
  }
  return item;
}

const ok = (status = 200) => `pm.test("HTTP ${status}", () => pm.response.to.have.status(${status}));`;
const okIn = (statuses: number[]) =>
  `pm.test("HTTP ${statuses.join('/')}", () => pm.expect([${statuses.join(',')}]).to.include(pm.response.code));`;
const saveVar = (key: string, expr: string) =>
  `{ const _v = (${expr}); if (_v) pm.collectionVariables.set(${JSON.stringify(key)}, _v); }`;

export function buildPostmanCollection(baseUrl: string) {
  return {
    info: {
      name: 'DịchHồSơ — Full REST API Test Suite',
      description:
        'Bộ kiểm thử tự động toàn diện Postman Collection v2.1 cho toàn bộ phân hệ DịchHồSơ (hơn 90 request chia 16 thư mục, tự tạo/nối ID, kiểm tra bảo mật 401/403/404 và tự dọn dữ liệu test).',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    variable: [
      { key: 'baseUrl', value: baseUrl },
      { key: 'token', value: '' },
      { key: 'sourceLangId', value: '' },
      { key: 'targetLangId', value: '' },
      { key: 'tempLangId', value: '' },
      { key: 'dossierId', value: '' },
      { key: 'dupDossierId', value: '' },
      { key: 'convertedDossierId', value: '' },
      { key: 'quoteDossierId', value: '' },
      { key: 'constraintId', value: '' },
      { key: 'versionId1', value: '' },
      { key: 'versionId2', value: '' },
      { key: 'publicRequestId', value: '' },
      { key: 'trackingCode', value: '' },
      { key: 'customerId', value: '' },
      { key: 'quoteId', value: '' },
      { key: 'tempQuoteId', value: '' },
      { key: 'txId', value: '' },
      { key: 'handoverId', value: '' },
      { key: 'collaboratorId', value: '' },
      { key: 'calendarId', value: '' },
      { key: 'ticketId', value: '' },
    ],
    item: [
      {
        name: '01. Hệ thống & Tài liệu',
        item: [
          makeItem({
            name: 'GET /api/health',
            method: 'GET',
            path: '/api/health',
            tests: [ok(200), 'pm.test("status ok", () => pm.expect(pm.response.json().status).to.eql("ok"));'],
          }),
          makeItem({ name: 'GET /api/docs/contract', method: 'GET', path: '/api/docs/contract', tests: [ok(200)] }),
          makeItem({ name: 'GET /api/docs/postman', method: 'GET', path: '/api/docs/postman', tests: [ok(200)] }),
          makeItem({
            name: 'GET /api/app/android-info',
            method: 'GET',
            path: '/api/app/android-info',
            tests: [ok(200), 'pm.test("has available flag", () => pm.expect(pm.response.json().data).to.have.property("available"));'],
          }),
          makeItem({
            name: 'GET /api/app/download/android.apk',
            method: 'GET',
            path: '/api/app/download/android.apk',
            tests: [okIn([200, 404])],
          }),
        ],
      },
      {
        name: '02. Cổng Khách hàng (Công khai)',
        item: [
          makeItem({ name: 'GET /api/public/catalog', method: 'GET', path: '/api/public/catalog', tests: [ok(200)] }),
          makeItem({
            name: 'POST /api/public/requests',
            method: 'POST',
            path: '/api/public/requests',
            body: {
              customerName: 'Postman Test User',
              customerEmail: 'postman-test@example.com',
              organization: 'QA Lab',
              title: 'Yêu cầu kiểm thử API tự động',
              domain: 'technical',
              sourceLangCode: 'en',
              targetLangCode: 'vi',
              priority: 'medium',
              deadline: '2027-01-30',
              sourceText: 'Hello {{user_name}}, this is an automated API verification request.',
            },
            tests: [
              ok(201),
              saveVar('trackingCode', 'pm.response.json().data?.trackingCode'),
            ],
          }),
          makeItem({
            name: 'GET /api/public/track?code={{trackingCode}}',
            method: 'GET',
            path: '/api/public/track?code={{trackingCode}}',
            tests: [ok(200)],
          }),
          makeItem({
            name: 'GET /api/public/track (sai mã -> 404)',
            method: 'GET',
            path: '/api/public/track?code=KHONG-TON-TAI-999',
            tests: [ok(404)],
          }),
        ],
      },
      {
        name: '03. Xác thực & Hồ sơ cá nhân',
        item: [
          makeItem({ name: 'GET /api/auth/setup-status', method: 'GET', path: '/api/auth/setup-status', tests: [ok(200)] }),
          makeItem({
            name: 'POST /api/auth/login (sai thông tin -> 401)',
            method: 'POST',
            path: '/api/auth/login',
            body: { identifier: 'khong-ton-tai-qa', password: 'invalid-password' },
            tests: [ok(401)],
          }),
          makeItem({
            name: 'POST /api/auth/demo (tự lưu token)',
            method: 'POST',
            path: '/api/auth/demo',
            tests: [
              ok(201),
              'pm.test("có Bearer token", () => pm.expect(pm.response.json().data?.token).to.be.a("string"));',
              saveVar('token', 'pm.response.json().data?.token'),
            ],
          }),
          makeItem({ name: 'GET /api/auth/me', method: 'GET', path: '/api/auth/me', auth: true, tests: [ok(200)] }),
          makeItem({ name: 'GET /api/profile', method: 'GET', path: '/api/profile', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'PUT /api/profile',
            method: 'PUT',
            path: '/api/profile',
            auth: true,
            body: { fullName: 'Nguyễn Minh Anh', title: 'Biên dịch viên cấp cao', organization: 'Ban Biên dịch QA' },
            tests: [ok(200)],
          }),
        ],
      },
      {
        name: '04. Tổng quan & Ngôn ngữ',
        item: [
          makeItem({ name: 'GET /api/dashboard', method: 'GET', path: '/api/dashboard', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'GET /api/languages',
            method: 'GET',
            path: '/api/languages',
            auth: true,
            tests: [
              ok(200),
              saveVar('sourceLangId', '(pm.response.json().data || [])[0]?.id'),
              saveVar('targetLangId', '(pm.response.json().data || [])[1]?.id'),
            ],
          }),
          makeItem({
            name: 'POST /api/languages',
            method: 'POST',
            path: '/api/languages',
            auth: true,
            body: {
              code: 'sv',
              name: 'Tiếng Thụy Điển (QA)',
              nativeName: 'Svenska',
              direction: 'ltr',
              defaultFormality: 'neutral',
            },
            tests: [okIn([201, 409]), saveVar('tempLangId', 'pm.response.json().data?.id')],
          }),
          makeItem({ name: 'GET /api/languages/{{tempLangId}}', method: 'GET', path: '/api/languages/{{tempLangId}}', auth: true, tests: [okIn([200, 404])] }),
          makeItem({
            name: 'PUT /api/languages/{{tempLangId}}',
            method: 'PUT',
            path: '/api/languages/{{tempLangId}}',
            auth: true,
            body: { name: 'Tiếng Thụy Điển (Đã sửa)' },
            tests: [okIn([200, 404])],
          }),
          makeItem({ name: 'DELETE /api/languages/{{tempLangId}}', method: 'DELETE', path: '/api/languages/{{tempLangId}}', auth: true, tests: [okIn([200, 404])] }),
        ],
      },
      {
        name: '05. Hồ sơ dịch & Phân tích',
        item: [
          makeItem({ name: 'GET /api/dossiers', method: 'GET', path: '/api/dossiers?page=1&limit=10', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'POST /api/dossiers',
            method: 'POST',
            path: '/api/dossiers',
            auth: true,
            body: {
              title: 'Hồ sơ kiểm thử Postman tự động',
              domain: 'technical',
              sourceLangId: '{{sourceLangId}}',
              targetLangId: '{{targetLangId}}',
              sourceText: 'Please confirm your payment before {{deadline_date}} for order {{order_id}}.',
              deadline: '2027-01-30',
              priority: 'high',
            },
            tests: [ok(201), saveVar('dossierId', 'pm.response.json().data?.id')],
          }),
          makeItem({ name: 'GET /api/dossiers/{{dossierId}}', method: 'GET', path: '/api/dossiers/{{dossierId}}', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'PUT /api/dossiers/{{dossierId}}',
            method: 'PUT',
            path: '/api/dossiers/{{dossierId}}',
            auth: true,
            body: { status: 'in_progress', priority: 'urgent' },
            tests: [ok(200)],
          }),
          makeItem({
            name: 'POST /api/dossiers/{{dossierId}}/duplicate',
            method: 'POST',
            path: '/api/dossiers/{{dossierId}}/duplicate',
            auth: true,
            tests: [ok(201), saveVar('dupDossierId', 'pm.response.json().data?.id')],
          }),
          makeItem({
            name: 'PATCH /api/dossiers/bulk-status',
            method: 'PATCH',
            path: '/api/dossiers/bulk-status',
            auth: true,
            body: { ids: ['{{dupDossierId}}'], status: 'pending' },
            tests: [ok(200)],
          }),
          makeItem({ name: 'POST /api/dossiers/{{dossierId}}/analyze', method: 'POST', path: '/api/dossiers/{{dossierId}}/analyze', auth: true, tests: [okIn([200, 201])] }),
          makeItem({ name: 'GET /api/dossiers/{{dossierId}}/analysis', method: 'GET', path: '/api/dossiers/{{dossierId}}/analysis', auth: true, tests: [ok(200)] }),
          makeItem({ name: 'GET /api/analyses', method: 'GET', path: '/api/analyses', auth: true, tests: [ok(200)] }),
        ],
      },
      {
        name: '06. Quy tắc hạn chế',
        item: [
          makeItem({ name: 'GET /api/constraints', method: 'GET', path: '/api/constraints', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'POST /api/constraints',
            method: 'POST',
            path: '/api/constraints',
            auth: true,
            body: {
              dossierId: '{{dossierId}}',
              title: 'Bắt buộc giữ biến QA',
              type: 'preserve_placeholders',
              severity: 'error',
              value: '{{deadline_date}}',
            },
            tests: [ok(201), saveVar('constraintId', 'pm.response.json().data?.id')],
          }),
          makeItem({ name: 'GET /api/constraints/{{constraintId}}', method: 'GET', path: '/api/constraints/{{constraintId}}', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'PUT /api/constraints/{{constraintId}}',
            method: 'PUT',
            path: '/api/constraints/{{constraintId}}',
            auth: true,
            body: { title: 'Bắt buộc giữ biến QA (đã sửa)', severity: 'warning' },
            tests: [ok(200)],
          }),
          makeItem({
            name: 'POST /api/constraints/test',
            method: 'POST',
            path: '/api/constraints/test',
            auth: true,
            body: { sourceText: 'Welcome {{user_name}}', translatedText: 'Chào mừng {{user_name}}' },
            tests: [ok(200)],
          }),
          makeItem({ name: 'DELETE /api/constraints/{{constraintId}}', method: 'DELETE', path: '/api/constraints/{{constraintId}}', auth: true, tests: [ok(200)] }),
        ],
      },
      {
        name: '07. Phiên bản dịch',
        item: [
          makeItem({
            name: 'POST /api/dossiers/{{dossierId}}/versions (v1)',
            method: 'POST',
            path: '/api/dossiers/{{dossierId}}/versions',
            auth: true,
            body: {
              translatedText: 'Vui lòng xác nhận thanh toán trước {{deadline_date}} cho đơn {{order_id}}.',
              changeNote: 'Bản nháp đầu tiên QA',
              bumpType: 'minor',
              status: 'draft',
              setAsActive: true,
            },
            tests: [ok(201), saveVar('versionId1', 'pm.response.json().data?.id')],
          }),
          makeItem({
            name: 'POST /api/dossiers/{{dossierId}}/versions (v2)',
            method: 'POST',
            path: '/api/dossiers/{{dossierId}}/versions',
            auth: true,
            body: {
              translatedText: 'Kính mời quý khách xác nhận thanh toán trước {{deadline_date}} cho đơn hàng {{order_id}}.',
              changeNote: 'Bản chỉnh sửa trang trọng QA',
              bumpType: 'minor',
              status: 'review',
              setAsActive: true,
            },
            tests: [ok(201), saveVar('versionId2', 'pm.response.json().data?.id')],
          }),
          makeItem({ name: 'GET /api/versions', method: 'GET', path: '/api/versions', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'GET /api/versions/compare',
            method: 'GET',
            path: '/api/versions/compare?baseId={{versionId1}}&targetId={{versionId2}}',
            auth: true,
            tests: [ok(200)],
          }),
          makeItem({ name: 'GET /api/versions/{{versionId1}}', method: 'GET', path: '/api/versions/{{versionId1}}', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'PUT /api/versions/{{versionId1}}',
            method: 'PUT',
            path: '/api/versions/{{versionId1}}',
            auth: true,
            body: { changeNote: 'Cập nhật ghi chú QA', status: 'approved' },
            tests: [ok(200)],
          }),
          makeItem({
            name: 'POST /api/versions/{{versionId1}}/restore',
            method: 'POST',
            path: '/api/versions/{{versionId1}}/restore',
            auth: true,
            tests: [ok(200)],
          }),
        ],
      },
      {
        name: '08. Yêu cầu KH (Hộp thư quản lý)',
        item: [
          makeItem({
            name: 'GET /api/requests?search={{trackingCode}}',
            method: 'GET',
            path: '/api/requests?search={{trackingCode}}',
            auth: true,
            tests: [
              ok(200),
              saveVar(
                'publicRequestId',
                '(pm.response.json().data || []).find(r => r.trackingCode === pm.collectionVariables.get("trackingCode"))?.id',
              ),
            ],
          }),
          makeItem({
            name: 'PUT /api/requests/{{publicRequestId}}',
            method: 'PUT',
            path: '/api/requests/{{publicRequestId}}',
            auth: true,
            body: { status: 'reviewing', managerReply: 'Đã tiếp nhận kiểm thử tự động.', estimatedFeeVnd: 150000 },
            tests: [ok(200)],
          }),
          makeItem({
            name: 'POST /api/requests/{{publicRequestId}}/convert',
            method: 'POST',
            path: '/api/requests/{{publicRequestId}}/convert',
            auth: true,
            tests: [okIn([200, 201]), saveVar('convertedDossierId', 'pm.response.json().data?.dossier?.id')],
          }),
          makeItem({ name: 'DELETE /api/requests/{{publicRequestId}}', method: 'DELETE', path: '/api/requests/{{publicRequestId}}', auth: true, tests: [ok(200)] }),
        ],
      },
      {
        name: '09. Khách hàng CRM',
        item: [
          makeItem({ name: 'POST /api/customers/sync', method: 'POST', path: '/api/customers/sync', auth: true, tests: [ok(200)] }),
          makeItem({ name: 'GET /api/customers', method: 'GET', path: '/api/customers', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'POST /api/customers',
            method: 'POST',
            path: '/api/customers',
            auth: true,
            body: {
              type: 'company',
              name: 'Nguyễn Văn QA',
              companyName: 'Công ty Kiểm thử ABC',
              phone: '0900000001',
              email: 'qa-customer@example.com',
              notes: 'Khách hàng tạo từ bộ kiểm thử tự động',
            },
            tests: [ok(201), saveVar('customerId', 'pm.response.json().data?.id')],
          }),
          makeItem({ name: 'GET /api/customers/{{customerId}}', method: 'GET', path: '/api/customers/{{customerId}}', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'PUT /api/customers/{{customerId}}',
            method: 'PUT',
            path: '/api/customers/{{customerId}}',
            auth: true,
            body: { notes: 'Đã cập nhật qua Postman QA', archived: true },
            tests: [ok(200)],
          }),
        ],
      },
      {
        name: '10. Báo giá',
        item: [
          makeItem({ name: 'GET /api/quotes', method: 'GET', path: '/api/quotes', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'POST /api/quotes',
            method: 'POST',
            path: '/api/quotes',
            auth: true,
            body: {
              customerId: '{{customerId}}',
              customerName: 'Nguyễn Văn QA',
              customerEmail: 'qa-customer@example.com',
              title: 'Báo giá dịch tài liệu kỹ thuật QA',
              domain: 'technical',
              sourceLangCode: 'en',
              targetLangCode: 'vi',
              serviceType: 'standard',
              wordCount: 1000,
              pageCount: 4,
              unitRateVnd: 900,
              vatPercent: 8,
              validUntil: '2027-01-30',
            },
            tests: [ok(201), saveVar('quoteId', 'pm.response.json().data?.id')],
          }),
          makeItem({
            name: 'PUT /api/quotes/{{quoteId}}',
            method: 'PUT',
            path: '/api/quotes/{{quoteId}}',
            auth: true,
            body: { status: 'approved', discount: 50000 },
            tests: [ok(200)],
          }),
          makeItem({
            name: 'POST /api/quotes/{{quoteId}}/convert',
            method: 'POST',
            path: '/api/quotes/{{quoteId}}/convert',
            auth: true,
            tests: [okIn([200, 201]), saveVar('quoteDossierId', 'pm.response.json().data?.dossier?.id')],
          }),
          makeItem({ name: 'DELETE /api/quotes/{{quoteId}} (chặn xóa đã chuyển -> 400)', method: 'DELETE', path: '/api/quotes/{{quoteId}}', auth: true, tests: [ok(400)] }),
          makeItem({
            name: 'POST /api/quotes (bản nháp test xóa)',
            method: 'POST',
            path: '/api/quotes',
            auth: true,
            body: {
              customerId: '{{customerId}}',
              customerName: 'Nguyễn Văn QA',
              customerEmail: 'qa-customer@example.com',
              title: 'Báo giá nháp kiểm thử xóa QA',
              domain: 'business',
              sourceLangCode: 'en',
              targetLangCode: 'vi',
              serviceType: 'standard',
              wordCount: 500,
              pageCount: 2,
              unitRateVnd: 800,
              vatPercent: 8,
              validUntil: '2027-01-30',
            },
            tests: [ok(201), saveVar('tempQuoteId', 'pm.response.json().data?.id')],
          }),
          makeItem({ name: 'DELETE /api/quotes/{{tempQuoteId}}', method: 'DELETE', path: '/api/quotes/{{tempQuoteId}}', auth: true, tests: [ok(200)] }),
        ],
      },
      {
        name: '11. Thu chi & Công nợ',
        item: [
          makeItem({ name: 'GET /api/finance/transactions', method: 'GET', path: '/api/finance/transactions', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'POST /api/finance/transactions',
            method: 'POST',
            path: '/api/finance/transactions',
            auth: true,
            body: {
              kind: 'income',
              category: 'Tạm ứng dịch thuật QA',
              amount: 500000,
              method: 'transfer',
              dossierId: '{{dossierId}}',
              customerId: '{{customerId}}',
              customerName: 'Nguyễn Văn QA',
              status: 'confirmed',
              occurredAt: '2026-12-31',
              notes: 'Giao dịch kiểm thử Postman',
            },
            tests: [ok(201), saveVar('txId', 'pm.response.json().data?.id')],
          }),
          makeItem({
            name: 'PATCH /api/finance/transactions/{{txId}}/adjust',
            method: 'PATCH',
            path: '/api/finance/transactions/{{txId}}/adjust',
            auth: true,
            body: { status: 'adjusted', notes: 'Điều chỉnh kiểm thử Postman tự động' },
            tests: [ok(200)],
          }),
          makeItem({ name: 'GET /api/finance/export/csv', method: 'GET', path: '/api/finance/export/csv', auth: true, tests: [ok(200)] }),
        ],
      },
      {
        name: '12. Bàn giao hồ sơ',
        item: [
          makeItem({ name: 'GET /api/handovers', method: 'GET', path: '/api/handovers', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'POST /api/handovers',
            method: 'POST',
            path: '/api/handovers',
            auth: true,
            body: {
              dossierId: '{{dossierId}}',
              receiverName: 'Nguyễn Văn QA',
              receiverContact: '0900000001',
              handoverDate: '2026-12-31',
              method: 'email',
              documentsSummary: 'Bản dịch PDF/DOCX hoàn thiện (QA)',
              status: 'delivered',
            },
            tests: [ok(201), saveVar('handoverId', 'pm.response.json().data?.id')],
          }),
          makeItem({
            name: 'PATCH /api/handovers/{{handoverId}}/status',
            method: 'PATCH',
            path: '/api/handovers/{{handoverId}}/status',
            auth: true,
            body: { status: 'confirmed' },
            tests: [ok(200)],
          }),
          makeItem({ name: 'DELETE /api/handovers/{{handoverId}}', method: 'DELETE', path: '/api/handovers/{{handoverId}}', auth: true, tests: [ok(200)] }),
        ],
      },
      {
        name: '13. Cộng tác viên, Lịch & Khiếu nại',
        item: [
          makeItem({ name: 'GET /api/collaborators', method: 'GET', path: '/api/collaborators', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'POST /api/collaborators',
            method: 'POST',
            path: '/api/collaborators',
            auth: true,
            body: { name: 'CTV Kiểm thử QA', email: 'ctv-qa@example.com', languagePairs: ['en-vi'], domains: ['technical'], ratePerWordVnd: 500, rating: 5, status: 'active' },
            tests: [ok(201), saveVar('collaboratorId', 'pm.response.json().data?.id')],
          }),
          makeItem({
            name: 'PUT /api/collaborators/{{collaboratorId}}',
            method: 'PUT',
            path: '/api/collaborators/{{collaboratorId}}',
            auth: true,
            body: { notes: 'Đã cập nhật QA' },
            tests: [ok(200)],
          }),
          makeItem({ name: 'DELETE /api/collaborators/{{collaboratorId}}', method: 'DELETE', path: '/api/collaborators/{{collaboratorId}}', auth: true, tests: [ok(200)] }),
          makeItem({ name: 'GET /api/calendar', method: 'GET', path: '/api/calendar', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'POST /api/calendar',
            method: 'POST',
            path: '/api/calendar',
            auth: true,
            body: { title: 'Họp kiểm thử Postman QA', type: 'meeting', date: '2027-01-15', time: '09:30' },
            tests: [ok(201), saveVar('calendarId', 'pm.response.json().data?.id')],
          }),
          makeItem({
            name: 'PUT /api/calendar/{{calendarId}}',
            method: 'PUT',
            path: '/api/calendar/{{calendarId}}',
            auth: true,
            body: { completed: true },
            tests: [ok(200)],
          }),
          makeItem({ name: 'DELETE /api/calendar/{{calendarId}}', method: 'DELETE', path: '/api/calendar/{{calendarId}}', auth: true, tests: [ok(200)] }),
          makeItem({ name: 'GET /api/tickets', method: 'GET', path: '/api/tickets', auth: true, tests: [ok(200)] }),
          makeItem({
            name: 'POST /api/tickets',
            method: 'POST',
            path: '/api/tickets',
            auth: true,
            body: { dossierId: '{{dossierId}}', customerName: 'Nguyễn Văn QA', title: 'Kiểm thử yêu cầu chỉnh sửa', category: 'revision', priority: 'low', description: 'Nội dung test tự động.' },
            tests: [ok(201), saveVar('ticketId', 'pm.response.json().data?.id')],
          }),
          makeItem({
            name: 'PUT /api/tickets/{{ticketId}}',
            method: 'PUT',
            path: '/api/tickets/{{ticketId}}',
            auth: true,
            body: { status: 'resolved', resolutionNote: 'Đã kiểm tra xong.' },
            tests: [ok(200)],
          }),
          makeItem({ name: 'DELETE /api/tickets/{{ticketId}}', method: 'DELETE', path: '/api/tickets/{{ticketId}}', auth: true, tests: [ok(200)] }),
        ],
      },
      {
        name: '14. Thông báo, Nhật ký, Cài đặt & CSV',
        item: [
          makeItem({ name: 'GET /api/notifications', method: 'GET', path: '/api/notifications', auth: true, tests: [ok(200)] }),
          makeItem({ name: 'PATCH /api/notifications/read-all', method: 'PATCH', path: '/api/notifications/read-all', auth: true, tests: [ok(200)] }),
          makeItem({ name: 'GET /api/audit-logs', method: 'GET', path: '/api/audit-logs', auth: true, tests: [ok(200)] }),
          makeItem({ name: 'GET /api/settings', method: 'GET', path: '/api/settings', auth: true, tests: [ok(200)] }),
          makeItem({ name: 'GET /api/export/csv', method: 'GET', path: '/api/export/csv', auth: true, tests: [ok(200)] }),
          makeItem({ name: 'GET /api/customer/requests', method: 'GET', path: '/api/customer/requests', auth: true, tests: [ok(200)] }),
        ],
      },
      {
        name: '15. Bảo mật & Phân quyền (401 / 403 / 404)',
        item: [
          makeItem({ name: 'Thiếu token -> 401 (/api/dossiers)', method: 'GET', path: '/api/dossiers', tests: [ok(401)] }),
          makeItem({ name: 'Thiếu token -> 401 (/api/customers)', method: 'GET', path: '/api/customers', tests: [ok(401)] }),
          makeItem({ name: 'Thiếu token -> 401 (/api/settings)', method: 'GET', path: '/api/settings', tests: [ok(401)] }),
          makeItem({ name: 'Không phải Admin -> 403 (/api/admin/users)', method: 'GET', path: '/api/admin/users', auth: true, tests: [ok(403)] }),
          makeItem({
            name: 'Không phải Admin -> 403 (PUT /api/settings)',
            method: 'PUT',
            path: '/api/settings',
            auth: true,
            body: { companyName: 'Test Chặn Quyền' },
            tests: [ok(403)],
          }),
          makeItem({ name: 'Không phải Admin -> 403 (DELETE /api/app/android-apk)', method: 'DELETE', path: '/api/app/android-apk', auth: true, tests: [ok(403)] }),
          makeItem({ name: 'Sai ID hồ sơ -> 404', method: 'GET', path: '/api/dossiers/khong-ton-tai-qa', auth: true, tests: [ok(404)] }),
          makeItem({ name: 'Sai đường dẫn API -> 404', method: 'GET', path: '/api/duong-dan-khong-ton-tai', tests: [ok(404)] }),
        ],
      },
      {
        name: '16. Dọn dữ liệu test & Đăng xuất',
        item: [
          makeItem({ name: 'DELETE /api/versions/{{versionId2}}', method: 'DELETE', path: '/api/versions/{{versionId2}}', auth: true, tests: [okIn([200, 404])] }),
          makeItem({ name: 'DELETE /api/dossiers/{{dupDossierId}}', method: 'DELETE', path: '/api/dossiers/{{dupDossierId}}', auth: true, tests: [okIn([200, 404])] }),
          makeItem({ name: 'DELETE /api/dossiers/{{convertedDossierId}}', method: 'DELETE', path: '/api/dossiers/{{convertedDossierId}}', auth: true, tests: [okIn([200, 404])] }),
          makeItem({ name: 'DELETE /api/dossiers/{{quoteDossierId}}', method: 'DELETE', path: '/api/dossiers/{{quoteDossierId}}', auth: true, tests: [okIn([200, 404])] }),
          makeItem({ name: 'DELETE /api/dossiers/{{dossierId}}', method: 'DELETE', path: '/api/dossiers/{{dossierId}}', auth: true, tests: [okIn([200, 404])] }),
          makeItem({ name: 'POST /api/auth/logout', method: 'POST', path: '/api/auth/logout', auth: true, tests: [ok(200)] }),
        ],
      },
    ],
  };
}

export function downloadPostmanCollection(req: Request, res: Response): void {
  const host = req.get('x-forwarded-host') || req.get('host') || 'localhost:3000';
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  const baseUrl = `${proto}://${host}`;
  const collection = buildPostmanCollection(baseUrl);

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="DossierTranslate.postman_collection.json"');
  res.status(200).send(JSON.stringify(collection, null, 2));
}
