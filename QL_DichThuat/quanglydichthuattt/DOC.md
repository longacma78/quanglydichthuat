# DOC.md — Phân tích & Thiết kế Hệ thống DịchHồSơ

> **Dự án:** DịchHồSơ — Quản lý hồ sơ dịch thuật (Web + Android + REST API)
> **Công nghệ:** Node.js · Express · MongoDB Atlas · React 19 + Vite · React Native (Expo)
> **URL Deploy:** `https://quanglydichthuat.onrender.com`
> **Postman Collection:** `postman/DossierTranslate.postman_collection.json` (`GET /api/docs/postman`)

---

## 1. Mô tả bài toán
- **Vấn đề:** Nhóm biên dịch và công ty dịch thuật nhỏ thường quản lý hồ sơ qua email/Excel/Zalo nên dễ thất lạc yêu cầu, trễ hạn, sai thuật ngữ/biến giữ chỗ (`{{user_name}}`), khó kiểm soát phiên bản dịch.
- **Đối tượng:** Khách hàng, biên dịch viên/biên tập viên, quản trị viên.
- **Lợi ích:** Gom toàn bộ quy trình từ tiếp nhận → báo giá → dịch & kiểm lỗi → bàn giao → thu chi vào 1 hệ thống đồng bộ giữa **Web** và **Android**.

## 2. Vai trò người dùng (RBAC)
| Vai trò | Quyền hạn chính |
| --- | --- |
| **Khách (công khai)** | Xem bảng giá, dịch nhanh, gửi yêu cầu dịch, tra cứu bằng mã `YC-...`. |
| **`customer`** | Theo dõi **Yêu cầu của tôi**, xác nhận báo giá, bổ sung ghi chú/đổi hạn/hủy, sửa hồ sơ cá nhân. Bị chặn `403` vào trang quản lý. |
| **`translator` / `reviewer`** | Toàn bộ CRUD hồ sơ (`ownerId`), ngôn ngữ, hạn chế, phiên bản, phân tích, CRM, báo giá, thu chi, bàn giao, CTV, lịch, khiếu nại, xuất CSV. |
| **`admin`** | Toàn quyền quản lý + quản trị tài khoản (`/api/admin/users*`), cài đặt công ty (`PUT /api/settings`), upload/cấu hình `.APK`. |

Mật khẩu băm `scrypt` + salt 16 byte; token Bearer ký `HMAC-SHA256`; kiểm tra `ownerId` chặn truy cập dữ liệu tài khoản khác (`403`).

## 3. Luồng hoạt động hệ thống
1. Khách gửi yêu cầu trên Web (`POST /api/public/requests`) → lưu `clientRequests`, sinh mã `YC-...`.
2. Quản lý duyệt/báo giá/chuyển đổi (`POST /api/requests/:id/convert`) → sinh hồ sơ trong `dossiers`.
3. Biên dịch viên xử lý trên **Web** (phân tích, kiểm lỗi hạn chế, so sánh `diff` phiên bản) hoặc trên **Android** (xem KPI, thêm/sửa/xóa hồ sơ, cập nhật trạng thái, chụp ảnh tài liệu tham chiếu, đặt nhắc hạn cục bộ).
4. Mọi thao tác đi qua Express REST API → lưu MongoDB Atlas → nền tảng kia tải lại là thấy ngay.

## 4. Chức năng Web & Android (bổ trợ nhau)
- **Website (28 trang):** Cổng Khách hàng (7 trang) + Không gian Quản lý (21 trang: Dashboard biểu đồ, Kanban, Lịch, CRM, Báo giá, Thu chi, Bàn giao, Ngôn ngữ, Hồ sơ, Phân tích, Hạn chế, Phiên bản, Khiếu nại, CTV, Thông báo, Nhật ký, Tài khoản, Cài đặt & `.APK`, Xuất CSV, Tài liệu API).
- **Android (`mobile/` — 7 màn hình Expo):** Đăng nhập/Đăng ký/Dùng thử (`SecureStore`), Tổng quan KPI, Danh sách hồ sơ (tìm/lọc), Chi tiết hồ sơ (đổi trạng thái, **Camera/Thư viện ảnh**, **Thông báo nhắc hạn cục bộ**, sửa/xóa), Form thêm/sửa, Yêu cầu KH (tự đổi theo vai trò), Cá nhân (kiểm tra `/api/health`, test thông báo, đăng xuất). Tự cảnh báo **mất mạng không văng app**.

## 5. Tổ chức dữ liệu (17 Collections MongoDB)
Tự động kết nối **MongoDB Atlas** qua `MONGODB_URI` (tên DB mặc định `quanlydichthuat`); fallback JSON cục bộ `data/dichhoso-db.json` khi chạy offline.

| # | Collection | Mục đích & quan hệ chính |
| --- | --- | --- |
| 1 | `users` | Tài khoản, vai trò, `passwordHash`/`passwordSalt` (gốc của `ownerId`) |
| 2 | `languages` | Danh mục ngôn ngữ BCP-47 (`dossiers.sourceLangId`, `targetLangId`) |
| 3 | `dossiers` | Hồ sơ dịch thuật trung tâm (`status`: `draft`→`pending`→`in_progress`→`review`→`approved`→`archived`) |
| 4 | `constraints` | Quy tắc hạn chế toàn cục hoặc theo `dossierId` |
| 5 | `versions` | Phiên bản dịch (`draft`→`review`→`approved`/`rejected`) gắn `dossierId` |
| 6 | `analyses` | Kết quả phân tích số từ, độ khó, thời gian & tuân thủ |
| 7 | `clientRequests` | Yêu cầu từ cổng khách (`new`→`reviewing`→`quoted`→`converted`/`rejected`) |
| 8 | `customers` | Khách hàng CRM (`individual`/`company`) |
| 9 | `collaborators` | Cộng tác viên dịch thuật |
| 10 | `quotes` | Báo giá (`draft`→`sent`→`approved`→`converted`/`rejected`) |
| 11 | `transactions` | Phiếu thu chi & công nợ (`pending`→`confirmed`/`adjusted`) |
| 12 | `handovers` | Phiếu bàn giao (`pending`→`delivered`→`confirmed`) |
| 13 | `calendarEvents` | Lịch công việc & nhắc hạn |
| 14 | `tickets` | Khiếu nại/yêu cầu chỉnh sửa (`open`→`in_progress`→`resolved`→`closed`) |
| 15 | `notifications` | Thông báo nội bộ & cảnh báo quá hạn |
| 16 | `auditLogs` | Nhật ký thao tác bất biến |
| 17 | `settings` | Cấu hình công ty & `apkDownloadUrl` |

## 6. Thiết kế REST API (101 Endpoints)
Mọi phản hồi dùng JSON chuẩn `{ success, data }` hoặc `{ success: false, code, message }`. Mã HTTP chuẩn: `200`, `201`, `400`, `401`, `403`, `404`, `409`.

| Nhóm API | Số lượng | Endpoint tiêu biểu | Quyền |
| --- | --- | --- | --- |
| Hệ thống, Tài liệu & `.APK` | 12 | `GET /api/health`, `/api/docs/contract`, `/api/docs/postman`, `/api/public/*`, `POST /api/translate`, `/api/app/*` | Công khai / Admin |
| Xác thực & Hồ sơ cá nhân | 13 | `POST /api/auth/register`, `/login`, `/demo`, `/logout`, `/forgot-password`, `/reset-password`, `GET/PUT /api/profile` | Công khai / Auth |
| Khách hàng & Dashboard | 3 | `GET /api/customer/requests`, `POST /api/customer/requests/:id/respond`, `GET /api/dashboard` | Auth / Quản lý |
| Ngôn ngữ, Hồ sơ & Phân tích | 16 | CRUD `/api/languages`, CRUD `/api/dossiers`, `/bulk-status`, `/duplicate`, `/analyze`, `/versions`, `/api/analyses` | Quản lý |
| Hạn chế & Phiên bản | 12 | CRUD `/api/constraints`, `POST /api/constraints/test`, CRUD `/api/versions`, `/compare`, `/restore` | Quản lý |
| Yêu cầu KH & Admin Users | 8 | CRUD `/api/requests`, `/:id/convert`, `/api/admin/users*` | Quản lý / Admin |
| CRM, Báo giá, Thu chi, Bàn giao | 18 | `/api/customers*`, `/api/quotes*`, `/api/finance/*`, `/api/handovers*` | Quản lý |
| CTV, Lịch, Khiếu nại, Thông báo, Audit, Cài đặt, CSV | 19 | `/api/collaborators*`, `/api/calendar*`, `/api/tickets*`, `/api/notifications*`, `/api/audit-logs`, `/api/settings`, `/api/export/csv` | Quản lý / Admin |

**Kiểm thử Postman/Newman:** `16 thư mục · 99 request · 102 kiểm tra đạt 100% (0 lỗi, 0 lỗi 500, TB 321ms)` trên `https://quanglydichthuat.onrender.com`.
```bash
npx newman run https://quanglydichthuat.onrender.com/api/docs/postman --env-var "baseUrl=https://quanglydichthuat.onrender.com"
```

## 7. Giao diện & Điều hướng
- **Website:** Thanh menu trên cho Cổng Khách hàng (7 trang) + Sidebar 4 nhóm (`Điều hành`, `Kinh doanh`, `Biên dịch`, `Hệ thống`) cho Quản lý.
- **Android:** `LoginScreen` → `MainTabs` (`Tổng quan`, `Hồ sơ`, `Yêu cầu`, `Cá nhân`) + Stack (`DossierDetailScreen`, `DossierFormScreen`).

## 8. Kiến trúc hệ thống
```text
Website (React 19 + Vite + PWA) ┐
                                ├── HTTPS · REST API · Bearer Token ──► Node.js / Express (MVC) ──► MongoDB Atlas (17 collections)
Android (React Native + Expo)  ┘
```

## 9. Kế hoạch & 6 kịch bản nghiệm thu
- **Tiến độ:** Phân tích → Thiết kế → Backend MVC → Kiểm thử Postman (`99/99`) → Giao diện Web → Khung Android `mobile/` → Deploy Render & Build `.APK`.
- **6 kịch bản tích hợp:** (1) Đăng nhập cùng tài khoản Web & Android · (2) Thêm hồ sơ trên Web → Android thấy ngay · (3) Sửa/xóa trên Android → Web cập nhật · (4) Thiếu dữ liệu/sai ID → trả `400`/`404` · (5) Truy cập tài khoản khác → chặn `403` · (6) Tắt mạng trên Android → hiện cảnh báo, không văng app.
