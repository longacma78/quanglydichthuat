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

export function buildPostmanCollection(baseUrl: string) {
  return {
    info: {
      name: 'DịchHồSơ — Translation Dossier REST API',
      description: 'Bộ kiểm thử tự động Postman Collection v2.1 cho hệ thống quản lý hồ sơ dịch thuật.',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    variable: [
      { key: 'baseUrl', value: baseUrl },
      { key: 'token', value: '' },
      { key: 'dossierId', value: '' },
      { key: 'languageId', value: '' },
      { key: 'targetLanguageId', value: '' },
      { key: 'versionId1', value: '' },
      { key: 'versionId2', value: '' },
    ],
    item: [
      {
        name: '1. Health — Kiểm tra máy chủ & DB',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: [
                'pm.test("HTTP 200 OK", () => pm.response.to.have.status(200));',
                'pm.test("Máy chủ hoạt động", () => pm.expect(pm.response.json().success).to.eql(true));',
              ],
            },
          },
        ],
        request: {
          method: 'GET',
          url: '{{baseUrl}}/api/health',
        },
      },
      {
        name: '2. Auth — Khởi tạo phiên dùng thử',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: [
                'pm.test("HTTP 201 Created", () => pm.response.to.have.status(201));',
                'const res = pm.response.json();',
                'pm.test("Có Bearer token", () => pm.expect(res.data && res.data.token).to.be.a("string"));',
                'if (res.data && res.data.token) { pm.collectionVariables.set("token", res.data.token); }',
              ],
            },
          },
        ],
        request: {
          method: 'POST',
          header: [{ key: 'Content-Type', value: 'application/json' }],
          url: '{{baseUrl}}/api/auth/demo',
        },
      },
      {
        name: '3. Dashboard — Thống kê tổng hợp',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: ['pm.test("HTTP 200 OK", () => pm.response.to.have.status(200));'],
            },
          },
        ],
        request: {
          method: 'GET',
          header: [{ key: 'Authorization', value: 'Bearer {{token}}' }],
          url: '{{baseUrl}}/api/dashboard',
        },
      },
      {
        name: '4. Languages — Danh sách ngôn ngữ',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: [
                'pm.test("HTTP 200 OK", () => pm.response.to.have.status(200));',
                'const langs = pm.response.json().data || [];',
                'if (langs.length >= 2) {',
                '  pm.collectionVariables.set("languageId", langs[0].id);',
                '  pm.collectionVariables.set("targetLanguageId", langs[1].id);',
                '}',
              ],
            },
          },
        ],
        request: {
          method: 'GET',
          header: [{ key: 'Authorization', value: 'Bearer {{token}}' }],
          url: '{{baseUrl}}/api/languages',
        },
      },
      {
        name: '5. Dossiers — Danh sách hồ sơ (có lọc)',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: ['pm.test("HTTP 200 OK", () => pm.response.to.have.status(200));'],
            },
          },
        ],
        request: {
          method: 'GET',
          header: [{ key: 'Authorization', value: 'Bearer {{token}}' }],
          url: '{{baseUrl}}/api/dossiers?page=1&limit=10',
        },
      },
      {
        name: '6. Dossiers — Tạo hồ sơ mới',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: [
                'pm.test("HTTP 201 Created", () => pm.response.to.have.status(201));',
                'const created = pm.response.json().data;',
                'if (created && created.id) { pm.collectionVariables.set("dossierId", created.id); }',
              ],
            },
          },
        ],
        request: {
          method: 'POST',
          header: [
            { key: 'Content-Type', value: 'application/json' },
            { key: 'Authorization', value: 'Bearer {{token}}' },
          ],
          body: {
            mode: 'raw',
            raw: JSON.stringify(
              {
                title: 'Tài liệu hướng dẫn thanh toán',
                domain: 'technical',
                sourceLangId: '{{languageId}}',
                targetLangId: '{{targetLanguageId}}',
                sourceText: 'Please confirm your payment before {{deadline_date}}.',
                deadline: '2026-12-30',
                priority: 'high',
              },
              null,
              2,
            ),
          },
          url: '{{baseUrl}}/api/dossiers',
        },
      },
      {
        name: '7. Dossiers — Xóa hồ sơ vừa tạo (dọn test)',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: ['pm.test("HTTP 200 OK", () => pm.response.to.have.status(200));'],
            },
          },
        ],
        request: {
          method: 'DELETE',
          header: [{ key: 'Authorization', value: 'Bearer {{token}}' }],
          url: '{{baseUrl}}/api/dossiers/{{dossierId}}',
        },
      },
      {
        name: '8. Constraints — Kiểm thử quy tắc hạn chế',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: ['pm.test("HTTP 200 OK", () => pm.response.to.have.status(200));'],
            },
          },
        ],
        request: {
          method: 'POST',
          header: [
            { key: 'Content-Type', value: 'application/json' },
            { key: 'Authorization', value: 'Bearer {{token}}' },
          ],
          body: {
            mode: 'raw',
            raw: JSON.stringify(
              {
                sourceText: 'Welcome {{user_name}}',
                translatedText: 'Chào mừng {{user_name}}',
              },
              null,
              2,
            ),
          },
          url: '{{baseUrl}}/api/constraints/test',
        },
      },
      {
        name: '9. Versions — Lấy danh sách phiên bản',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: [
                'pm.test("HTTP 200 OK", () => pm.response.to.have.status(200));',
                'const versions = pm.response.json().data || [];',
                'if (versions.length >= 2) {',
                '  pm.collectionVariables.set("versionId1", versions[0].id);',
                '  pm.collectionVariables.set("versionId2", versions[1].id);',
                '} else if (versions.length === 1) {',
                '  pm.collectionVariables.set("versionId1", versions[0].id);',
                '  pm.collectionVariables.set("versionId2", versions[0].id);',
                '}',
              ],
            },
          },
        ],
        request: {
          method: 'GET',
          header: [{ key: 'Authorization', value: 'Bearer {{token}}' }],
          url: '{{baseUrl}}/api/versions',
        },
      },
      {
        name: '10. Versions — So sánh phiên bản dịch',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: ['pm.test("HTTP 200 OK", () => pm.response.to.have.status(200));'],
            },
          },
        ],
        request: {
          method: 'GET',
          header: [{ key: 'Authorization', value: 'Bearer {{token}}' }],
          url: '{{baseUrl}}/api/versions/compare?baseId={{versionId1}}&targetId={{versionId2}}',
        },
      },
      {
        name: '11. Kiểm tra bảo mật — Thiếu token (401)',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: ['pm.test("Chặn đúng HTTP 401", () => pm.response.to.have.status(401));'],
            },
          },
        ],
        request: {
          method: 'GET',
          url: '{{baseUrl}}/api/dossiers',
        },
      },
      {
        name: '12. Kiểm tra lỗi — Sai ID hồ sơ (404)',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: ['pm.test("Trả đúng HTTP 404", () => pm.response.to.have.status(404));'],
            },
          },
        ],
        request: {
          method: 'GET',
          header: [{ key: 'Authorization', value: 'Bearer {{token}}' }],
          url: '{{baseUrl}}/api/dossiers/khong-ton-tai',
        },
      },
      {
        name: '13. Auth — Đăng xuất thu hồi token',
        event: [
          {
            listen: 'test',
            script: {
              type: 'text/javascript',
              exec: ['pm.test("HTTP 200 OK", () => pm.response.to.have.status(200));'],
            },
          },
        ],
        request: {
          method: 'POST',
          header: [{ key: 'Authorization', value: 'Bearer {{token}}' }],
          url: '{{baseUrl}}/api/auth/logout',
        },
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
