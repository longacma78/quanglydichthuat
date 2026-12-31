# DịchHồSơ — Hệ thống quản lý công ty & hồ sơ dịch thuật

Ứng dụng web full-stack quản lý toàn trình **công ty và hồ sơ dịch thuật**, gồm hai phân hệ tách biệt rõ ràng:

- **Cổng Khách hàng** (`CustomerPortalView`): 7 trang riêng trên thanh điều hướng cố định phía trên (`Trang chủ`, `Dịch nhanh`, `Gửi yêu cầu`, `Ước tính`, `Tra cứu`, `Yêu cầu của tôi`, `Hỗ trợ`).
- **Không gian Quản lý & Quản trị** (`AppShell`): **21 màn hình nghiệp vụ** chia thành **4 nhóm** (`Điều hành`, `Kinh doanh`, `Biên dịch`, `Hệ thống`), tích hợp chuông thông báo trực tiếp, tìm nhanh `Ctrl+K`, nhật ký thao tác bất biến và quản lý **tệp cài đặt Android (.APK)** ngay trong trang Cài đặt hệ thống.

> **Lưu ý về hình ảnh trong README:** Toàn bộ ảnh chụp màn hình được tham chiếu từ thư mục `ảnh/` theo thứ tự `anh1.png`, `anh2.png`, `anh3.png`, ... (nếu lưu đuôi `.jpg`, `.jpeg`, `.webp` thì đổi phần mở rộng tương ứng). Hiện tại dự án không đi kèm sẵn thư mục `ảnh/` trong repo, bạn chỉ cần chép các ảnh đã chụp vào `./ảnh/` theo đúng tên bên dưới để GitHub / trình xem Markdown hiển thị đầy đủ.

---

## 1. Kiến trúc tổng thể

```text
┌────────────────────────────────────────────────────────────────┐
│              FRONTEND (React 19 + Vite 8 + Tailwind)           │
│    Cổng Khách hàng (7 trang)  |  Quản lý & Quản trị (21 trang) │
│    PWA (manifest, icons, SW)  |  Thanh tìm nhanh Ctrl+K        │
└───────────────────────────────┬────────────────────────────────┘
                                │ RESTful API (JSON / Stream + Bearer Token)
┌───────────────────────────────▼────────────────────────────────┐
│               BACKEND (Node.js + Express — MVC)                │
│  server.ts → routes/api.ts (101 endpoints) → middleware        │
│    ├─ 18 controllers (hồ sơ, CRM, báo giá, thu chi, bàn giao,  │
│    │   Kanban, lịch, khiếu nại, CTV, thông báo, audit, APK...) │
│    ├─ linguisticEngine.ts (phân tích ngôn ngữ & kiểm lỗi)      │
│    ├─ translateController.ts (proxy dịch nhanh Gemini API)     │
│    └─ appDownloadController.ts (upload/stream/link .APK thật)  │
└───────────────────────────────┬────────────────────────────────┘
                                │ database.ts (lớp lưu trữ kép)
            ┌───────────────────┴───────────────────┐
            ▼                                       ▼
     MongoDB Atlas (khi có MONGODB_URI)      JSON cục bộ (mặc định)
     17 collections đồng bộ tự động          data/dichhoso-db.json
```

---

## 2. Chương trình chạy như thế nào?

### 2.1. Khởi động máy chủ (`server.ts`)
1. Nạp biến môi trường từ `.env` (`dotenv/config`).
2. Gọi `initDatabase()` trong `server/config/database.ts`:
   - Có `MONGODB_URI`: kết nối **MongoDB Atlas** (tên DB lấy từ `MONGODB_DB_NAME`, mặc định `quanlydichthuat`) và đảm bảo đủ **17 collections**.
   - Không có `MONGODB_URI` (hoặc mất kết nối): tự động chạy bằng tệp cục bộ `data/dichhoso-db.json` (ghi nguyên tử qua tệp `.tmp` rồi `rename`).
3. Gắn header bảo mật cơ bản (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), parser JSON (`1mb`), router `/api` và `errorHandler`. Riêng endpoint tải lên tệp `.apk` nhận luồng nhị phân trực tiếp để không tốn RAM và không bị vướng giới hạn JSON.
4. **Chế độ dev** (`npm run dev`): gắn Vite middleware trực tiếp vào Express trên cổng `3000` (tắt WebSocket HMR ở chế độ middleware để tránh cảnh báo `WebSocket closed without opened`).
5. **Chế độ production** (`npm run build` → `npm run start`): phục vụ tệp tĩnh từ `dist/` và fallback SPA về `dist/index.html`.

### 2.2. Xác thực, đăng ký & phân quyền (`auth.ts`, `authController.ts`)
- **Đăng nhập bằng `TK` / `MK`**: hỗ trợ tên đăng nhập (`TK`) hoặc email đã đăng ký cùng mật khẩu (`MK`). Mở thẳng 2 tab **Đăng nhập** / **Đăng ký**.
- **Đăng ký mở rộng**: `TK`, `MK`, `Họ`, `Tên`, `SĐT`, `Email`, `Môi trường sử dụng` (Giáo viên, Học sinh / Sinh viên, Tổ chức / Doanh nghiệp, Cơ quan nhà nước, Freelance, Khác) và `Đơn vị / Trường học`.
- **Quên mật khẩu 2 bước**: tạo mã xác nhận dùng 1 lần (băm SHA-256, hiệu lực 10 phút, giới hạn tốc độ & số lần thử) và đặt lại mật khẩu bằng `timingSafeEqual`. Chặn tự đặt lại với tài khoản `admin` hoặc tài khoản cấu hình qua `.env`.
- **Bảo mật phiên & mật khẩu**: mật khẩu băm `crypto.scryptSync` + `salt` ngẫu nhiên 16 byte; token Bearer ký HMAC-SHA256 (hiệu lực 24 giờ, chỉ giữ trong bộ nhớ JS phía client, hỗ trợ thu hồi khi đăng xuất).
- **Phân quyền 3 cấp**:
  - `customer`: truy cập cổng công khai, `/api/customer/*` và `/api/profile*` (gọi route quản lý trả `403`).
  - `translator` / `reviewer`: truy cập không gian quản lý nghiệp vụ dịch thuật, CRM, báo giá, tài chính, bàn giao, CTV, lịch, khiếu nại, thông báo và nhật ký.
  - `admin`: toàn quyền quản lý, cộng thêm **Quản lý tài khoản** (`/api/admin/users*`), chỉnh sửa **Cài đặt hệ thống** (`PUT /api/settings`) và tải lên / gắn link / gỡ bỏ **tệp `.APK` Android**.

### 2.3. Chu trình nghiệp vụ trọn vẹn
1. **Tiếp nhận**: khách hàng gửi yêu cầu tại `Gửi yêu cầu` (`POST /api/public/requests`, hỗ trợ tải tệp văn bản tối đa 500 KB, tự sinh mã theo dõi `YC-...`) → tra cứu tại `Tra cứu` hoặc theo dõi ở `Yêu cầu của tôi`.
2. **Chuyển đổi & quản lý**: quản lý duyệt/báo giá/trao đổi và chuyển thẳng thành hồ sơ dịch (`dossiers`), theo dõi tiến độ trực quan trên **Bảng Kanban** và **Lịch công việc** (tự gộp hạn hồ sơ và ngày bàn giao).
3. **Kinh doanh**: quản lý hồ sơ **Khách hàng** (cá nhân & doanh nghiệp, lịch sử hồ sơ/báo giá/công nợ), lập **Báo giá** (tính đơn giá, chiết khấu, VAT), ghi nhận **Thu chi & công nợ** và tạo **Phiếu bàn giao**.
4. **Biên dịch & kiểm định**: **Dịch nhanh** qua proxy Gemini API phía server (`GEMINI_API_KEY`), phân tích ngôn ngữ (`linguisticEngine.ts`), kiểm tra tuân thủ quy tắc hạn chế (`constraints`), quản lý & so sánh `diff` phiên bản dịch (`versions`), xử lý **Khiếu nại & yêu cầu sửa** (`tickets`).
5. **Điều phối & kiểm soát**: quản lý **Cộng tác viên**, **Tài khoản** (`admin`), trung tâm **Thông báo** (tự cảnh báo hồ sơ quá hạn), **Nhật ký hoạt động** (`auditLogs`) ghi lại mọi thao tác quan trọng, và **Xuất CSV** (chống chèn công thức Excel).

### 2.4. Cài đặt trên điện thoại & quản lý tệp `.APK` thật (`appDownloadController.ts`, `InstallAppButton.tsx`, `SettingsView.tsx`)
Dự án là ứng dụng web **PWA** đầy đủ (`manifest.webmanifest`, service worker tự cập nhật, bộ icon `192×192`, `512×512`, `maskable`, `apple-touch-icon.png`). Vì môi trường chạy web không có Android SDK / Java / Gradle để tự biên dịch `.apk`, cơ chế cài đặt được thiết kế **trung thực và sẵn sàng cho dự án thực tế**:

- **Khi CHƯA có tệp `.apk` thật trên máy chủ**:
  - Nút hiển thị đúng nhãn **`Cài ứng dụng`** (không ghi giả là `Tải APK`).
  - Hộp thoại thông báo rõ chưa có tệp `.apk` trong thư mục Tải xuống; cảnh báo riêng nếu đang mở trong **khung xem trước (iframe)** (kèm nút mở tab mới) hoặc trình duyệt nhúng (**Zalo / Facebook Messenger**).
  - Hỗ trợ thêm trực tiếp biểu tượng lên **Màn hình chính** (Android Chrome / iOS Safari) với trạng thái rõ ràng (`prompting` → `installing` → `pending_check` / `installed` / `dismissed`) để không bao giờ bị treo mãi ở dòng "đang cài đặt".
- **Cách gắn tệp `.APK` thật (dành cho chủ dự án)**:
  1. Vào `Cài đặt hệ thống → Tệp cài đặt Android (.APK)`, bấm chép địa chỉ web HTTPS công khai.
  2. Mở **PWABuilder.com** (hoặc Bubblewrap / Capacitor), dán địa chỉ để đóng gói tệp `.apk` thật (miễn phí, khoảng 2 phút).
  3. Quay lại **Cài đặt hệ thống** (tài khoản `admin`): **tải thẳng tệp `.apk` lên** (tối đa 150 MB, kiểm tra chữ ký ZIP/APK `PK\x03\x04`, ghi nguyên tử kèm thanh `%` upload) hoặc dán **link HTTPS tải trực tiếp** (đã chặn địa chỉ nội bộ/riêng tư).
  *(Cũng có thể chép thủ công vào `public/downloads/dichhoso.apk` hoặc khai báo `APK_DOWNLOAD_URL` trong `.env`.)*
- **Khi ĐÃ có tệp `.apk` thật**:
  - Nút trên toàn website tự chuyển sang **`Tải APK`**.
  - Hộp thoại hiển thị đúng **tên tệp**, **dung lượng (MB)**, ngày cập nhật, nguồn tải; khi tải xuống sẽ stream thực tế để hiển thị **`%`**, **MB đã tải / tổng MB**, **tốc độ tải (`KB/s` hoặc `MB/s`)**, **thời gian còn lại**, nút **Hủy / Tải lại**, và hướng dẫn chạm vào tệp trong thư mục **Tải xuống** để cài trên Android.

---

## 3. Điều hướng giao diện & danh sách màn hình (22 views)

### Cổng Khách hàng (`CustomerPortalView` — 7 trang)
| # | Trang | Chức năng chính | Ảnh minh họa |
| :-: | :--- | :--- | :--- |
| 1 | `Trang chủ` | Giới thiệu quy trình, lối tắt vào từng chức năng | `anh1.png` |
| 2 | `Dịch nhanh` | Dịch văn bản trực tiếp theo cặp ngôn ngữ và văn phong | `anh2.png` |
| 3 | `Gửi yêu cầu` | Nhập tay / tải tệp văn bản, tự phát hiện biến `{{var}}`, xuất biên nhận | `anh3.png` |
| 4 | `Ước tính` | Ước tính nhanh số từ, độ phức tạp và thời gian hoàn thành | `anh4.png` |
| 5 | `Tra cứu` | Tra cứu tiến độ theo mã vận đơn và lưu lịch sử tra cứu | `anh5.png` |
| 6 | `Yêu cầu của tôi` | Xác nhận báo giá, gửi ghi chú, dời hạn, hủy, xem & tải bản dịch đã duyệt | `anh6.png` |
| 7 | `Hỗ trợ` | Câu hỏi thường gặp (FAQ) | `anh7.png` |

![Trang chủ Cổng Khách hàng](./ảnh/anh1.png)
![Trang Dịch nhanh trên Cổng Khách hàng](./ảnh/anh2.png)
![Trang Gửi yêu cầu dịch](./ảnh/anh3.png)
![Trang Ước tính chi phí và thời gian dịch](./ảnh/anh4.png)
![Trang Tra cứu tiến độ theo mã](./ảnh/anh5.png)
![Trang Yêu cầu của tôi](./ảnh/anh6.png)
![Trang Hỗ trợ và câu hỏi thường gặp](./ảnh/anh7.png)

### Đăng nhập, đăng ký & quên mật khẩu (`AuthScreen`)
![Màn hình đăng nhập, đăng ký và quên mật khẩu](./ảnh/anh8.png)

### Không gian Quản lý & Quản trị (`AppShell` — 4 nhóm, 21 màn hình)

#### Nhóm 1 — Điều hành
- **Tổng quan (`DashboardView`)**: KPI tổng hợp, biểu đồ tương tác, hàng đợi tác vụ, nút xuất CSV và tạo nhanh hồ sơ.
- **Yêu cầu khách (`ClientRequestsView`)**: tiếp nhận, báo giá, phản hồi và chuyển thành hồ sơ dịch.
- **Hồ sơ dịch (`DossiersView`)**: CRUD, nhân bản, lọc nâng cao, thao tác hàng loạt, xuất CSV.
- **Bảng Kanban (`KanbanView`)**: theo dõi & kéo/chuyển trạng thái hồ sơ trực quan.
- **Lịch công việc (`CalendarView`)**: lịch tác nghiệp hợp nhất sự kiện thủ công, hạn hồ sơ và ngày bàn giao.
- **Khiếu nại & sửa (`TicketsView`)**: tiếp nhận phản hồi, yêu cầu chỉnh sửa và theo dõi xử lý.

![Trang Tổng quan Dashboard](./ảnh/anh9.png)
![Trang Yêu cầu khách hàng](./ảnh/anh10.png)
![Trang Hồ sơ dịch thuật](./ảnh/anh11.png)
![Trang Bảng Kanban](./ảnh/anh21.png)
![Trang Lịch công việc](./ảnh/anh22.png)
![Trang Khiếu nại và chỉnh sửa](./ảnh/anh23.png)

#### Nhóm 2 — Kinh doanh
- **Khách hàng (`CustomersView`)**: quản lý khách hàng cá nhân / doanh nghiệp, MST, liên hệ và lịch sử hồ sơ/công nợ.
- **Báo giá (`QuotesView`)**: lập, chỉnh sửa, tính VAT/chiết khấu và theo dõi trạng thái báo giá.
- **Thu chi & công nợ (`FinanceView`)**: ghi nhận phiếu thu/chi, điều chỉnh giao dịch và theo dõi công nợ.
- **Bàn giao (`HandoversView`)**: tạo phiếu bàn giao, xác nhận người nhận và theo dõi tình trạng bàn giao.

![Trang Quản lý khách hàng](./ảnh/anh24.png)
![Trang Quản lý báo giá](./ảnh/anh25.png)
![Trang Thu chi và công nợ](./ảnh/anh26.png)
![Trang Quản lý bàn giao](./ảnh/anh27.png)

#### Nhóm 3 — Biên dịch
- **Dịch nhanh (`TranslatorView`)**: dịch nhanh và chuyển thẳng bản dịch sang hồ sơ mới.
- **Phiên bản dịch (`VersionsView`)**: lưu lịch sử `v1.0`, `v1.1`, `v2.0`, so sánh khác biệt (`diff`) và khôi phục bản chính thức.
- **Quy tắc hạn chế (`ConstraintsView`)**: quản lý từ cấm, thuật ngữ bắt buộc, độ dài tối đa, bảo toàn biến và kiểm thử nhanh.
- **Phân tích văn bản (`AnalysisView`)**: tính số từ (hỗ trợ tiếng Việt & CJK), câu, độ phức tạp, giờ dịch, biến `{{var}}`.
- **Ngôn ngữ (`LanguagesView`)**: CRUD danh mục ngôn ngữ chuẩn BCP-47 (`LTR`/`RTL`).

![Trang Dịch nhanh trong khu vực quản lý](./ảnh/anh12.png)
![Trang Quản lý và so sánh phiên bản dịch](./ảnh/anh16.png)
![Trang Quy tắc hạn chế](./ảnh/anh15.png)
![Trang Phân tích ngôn ngữ](./ảnh/anh14.png)
![Trang Quản lý ngôn ngữ](./ảnh/anh13.png)

#### Nhóm 4 — Hệ thống
- **Cộng tác viên (`CollaboratorsView`)**: quản lý ngôn ngữ/lĩnh vực chuyên môn, bảng giá và đánh giá CTV.
- **Tài khoản (`UsersView`, chỉ `admin`)**: thống kê, lọc theo vai trò/môi trường, đổi vai trò, xóa tài khoản và dọn tài khoản dùng thử.
- **Nhật ký hoạt động (`AuditLogsView`)**: tra cứu lịch sử thao tác theo thực thể, người thực hiện và từ khóa.
- **Cài đặt hệ thống (`SettingsView`)**: thông tin công ty, tiền tố mã hồ sơ/báo giá, đơn giá/VAT mặc định và **quản lý tệp cài đặt Android (.APK)** (upload trực tiếp, lưu link HTTPS, gỡ bỏ, chép URL mở PWABuilder).
- **Tài liệu & API (`ApiDocsView`)**: xem API Contract và tải Postman Collection v2.1.
- **Hồ sơ cá nhân (`ProfileView`)**: cập nhật thông tin cá nhân, đơn vị và đổi mật khẩu.

![Trang Quản lý cộng tác viên](./ảnh/anh28.png)
![Trang Quản lý tài khoản](./ảnh/anh17.png)
![Trang Nhật ký hoạt động](./ảnh/anh29.png)
![Trang Cài đặt hệ thống và tệp Android APK](./ảnh/anh30.png)
![Trang Tài liệu API và Postman](./ảnh/anh18.png)
![Trang Hồ sơ cá nhân](./ảnh/anh19.png)

### Cài đặt trên điện thoại Android / iOS (`InstallAppButton`)
![Hộp thoại Cài ứng dụng và Tải APK](./ảnh/anh20.png)

---

## 4. Cấu trúc mã nguồn

```text
dichhoso/
├─ server.ts                        # Điểm khởi chạy Express + Vite middleware / static SPA
├─ server/
│  ├─ config/database.ts            # Kết nối MongoDB Atlas & fallback JSON cục bộ
│  ├─ controllers/                  # 18 controller tách theo nghiệp vụ (MVC)
│  │  ├─ authController.ts          # Đăng nhập TK/MK, đăng ký mở rộng, quên/đặt lại MK, demo
│  │  ├─ profileController.ts       # Xem/sửa hồ sơ cá nhân, đổi mật khẩu
│  │  ├─ usersController.ts         # Quản trị tài khoản (admin)
│  │  ├─ dashboardController.ts     # Tổng hợp số liệu & biểu đồ
│  │  ├─ requestController.ts       # Yêu cầu khách hàng, tra cứu & chuyển hồ sơ
│  │  ├─ dossierController.ts       # CRUD hồ sơ, nhân bản, đổi trạng thái hàng loạt
│  │  ├─ customerController.ts      # Quản lý khách hàng & chi tiết lịch sử
│  │  ├─ quoteController.ts         # Quản lý báo giá
│  │  ├─ financeController.ts       # Thu chi & công nợ
│  │  ├─ handoverController.ts      # Quản lý bàn giao hồ sơ
│  │  ├─ operationsController.ts    # CTV, lịch công việc, khiếu nại, thông báo, audit, cài đặt
│  │  ├─ languageController.ts      # CRUD danh mục ngôn ngữ
│  │  ├─ analysisController.ts      # Phân tích ngôn ngữ
│  │  ├─ constraintController.ts    # CRUD & kiểm thử quy tắc hạn chế
│  │  ├─ versionController.ts       # CRUD, so sánh diff & khôi phục phiên bản
│  │  ├─ translateController.ts     # Proxy dịch nhanh qua Gemini API
│  │  ├─ appDownloadController.ts   # Kiểm tra, tải, upload & quản lý tệp .APK Android
│  │  └─ exportController.ts        # Xuất CSV, API contract & Postman Collection
│  ├─ middleware/
│  │  ├─ auth.ts                    # scrypt, Bearer HMAC token, requireAuth/requireRole
│  │  └─ errors.ts                  # AppError, asyncHandler, errorHandler
│  ├─ models/
│  │  ├─ types.ts                   # Kiểu dữ liệu miền (17 collections)
│  │  ├─ linguisticEngine.ts        # Bộ phân tích ngôn ngữ & kiểm định hạn chế
│  │  └─ seedData.ts                # Dữ liệu mẫu cô lập theo tài khoản
│  ├─ utils/audit.ts                # Ghi nhật ký hoạt động dùng chung
│  ├─ routes/api.ts                 # Khai báo toàn bộ 101 endpoint /api
│  └─ scripts/seedMongo.ts          # Script nạp dữ liệu mẫu lên MongoDB Atlas
├─ public/
│  ├─ icon.svg                      # Biểu tượng vector
│  ├─ pwa-192x192.png               # Icon PWA 192×192
│  ├─ pwa-512x512.png               # Icon PWA 512×512
│  ├─ pwa-maskable-512x512.png      # Icon Android adaptive/maskable
│  ├─ apple-touch-icon.png          # Icon iOS 180×180
│  └─ downloads/dichhoso.apk        # Tự tạo khi Admin tải lên .apk (hoặc đặt thủ công)
├─ src/
│  ├─ App.tsx                       # Điều phối Cổng Khách hàng / Quản lý & theme sáng/tối
│  ├─ main.tsx                      # Khởi tạo React & đăng ký Service Worker (PWA)
│  ├─ hooks/usePWAInstall.ts        # Phát hiện iframe/in-app browser, cài PWA & trạng thái mạng
│  ├─ services/api.ts               # Tầng gọi REST API & upload .APK có tiến độ % (token RAM)
│  ├─ types/domain.ts               # Kiểu dữ liệu dùng chung ở frontend
│  ├─ components/                   # 8 component: AppShell, AuthScreen, CustomerProfileModal,
│  │                                # DossierDetailDrawer, DossierFormModal, InstallAppButton,
│  │                                # Modal, OfflineIndicator
│  └─ views/                        # 22 màn hình (CustomerPortalView + 21 màn hình quản lý)
├─ data/dichhoso-db.json            # Tệp dữ liệu cục bộ (khi không dùng MongoDB)
├─ postman/                         # Postman Collection v2.1
├─ ảnh/                             # Nơi lưu ảnh minh họa README (anh1.png, anh2.png, ...)
├─ .env.example                     # Mẫu biến môi trường (không chứa khóa bí mật)
├─ DOC.md                           # Tài liệu thiết kế DB, API & kịch bản kiểm thử
├─ index.html                       # HTML gốc & thẻ meta PWA
├─ tsconfig.json                    # Cấu hình TypeScript
├─ vite.config.ts                   # Cấu hình Vite, Tailwind, PWA & copy tài nguyên
└─ package.json
```

---

## 5. Cơ sở dữ liệu (17 Collections)

| Collection | Vai trò |
| :--- | :--- |
| `users` | Tài khoản khách hàng, biên dịch viên, người duyệt, quản trị viên (mật khẩu băm `scrypt`) |
| `languages` | Danh mục ngôn ngữ chuẩn BCP-47 (`LTR`/`RTL`, mức độ trang trọng) |
| `dossiers` | Hồ sơ dịch thuật, trạng thái, ưu tiên, hạn hoàn thành, liên kết phiên bản hiện hành |
| `constraints` | Quy tắc hạn chế toàn hệ thống hoặc theo từng hồ sơ |
| `versions` | Các phiên bản bản dịch, ghi chú thay đổi và kết quả kiểm tra vi phạm |
| `analyses` | Kết quả phân tích ngôn ngữ gắn với từng hồ sơ |
| `clientRequests` | Yêu cầu dịch từ Cổng Khách hàng, mã theo dõi, báo giá & phản hồi |
| `customers` | Hồ sơ khách hàng cá nhân / doanh nghiệp, MST, liên hệ |
| `collaborators` | Cộng tác viên dịch thuật, chuyên môn, bảng giá & đánh giá |
| `quotes` | Báo giá chi tiết (đơn giá, chiết khấu, VAT, trạng thái duyệt) |
| `transactions` | Phiếu thu / chi và công nợ liên kết hồ sơ/khách hàng |
| `handovers` | Phiếu bàn giao hồ sơ, người giao/nhận và trạng thái xác nhận |
| `calendarEvents` | Lịch công việc thủ công (tự gộp với hạn hồ sơ & ngày bàn giao) |
| `tickets` | Khiếu nại và yêu cầu chỉnh sửa gắn với hồ sơ |
| `notifications` | Trung tâm thông báo nội bộ & cảnh báo quá hạn |
| `auditLogs` | Nhật ký thao tác quản trị & nghiệp vụ |
| `settings` | Cấu hình doanh nghiệp, quy tắc đánh mã, đơn giá/VAT mặc định & link tải `.APK` |

---

## 6. Nhóm RESTful API chính (101 endpoints)

| Nhóm | Tiền tố | Mô tả ngắn |
| :--- | :--- | :--- |
| Hệ thống & tài liệu | `/api/health`, `/api/docs/*` | Kiểm tra DB, API contract, tải Postman Collection |
| Ứng dụng Android (`.APK`) | `/api/app/android-info`, `/api/app/download/android.apk`, `/api/app/android-apk*` | Xem thông tin & tải `.APK`; **Admin**: upload tệp `.apk`, lưu link HTTPS, gỡ bỏ |
| Công khai & khách hàng | `/api/public/*`, `/api/customer/*` | Danh mục, gửi yêu cầu, tra cứu mã, xem & phản hồi yêu cầu |
| Dịch nhanh | `/api/translate` | Dịch văn bản qua Gemini API (giới hạn tốc độ) |
| Xác thực & hồ sơ | `/api/auth/*`, `/api/profile/*` | Đăng nhập `TK`/`MK`, đăng ký mở rộng, quên/đặt lại MK, demo, đổi MK |
| Tổng quan & xuất file | `/api/dashboard`, `/api/export/csv` | Thống kê KPI/biểu đồ và xuất CSV |
| Điều hành & biên dịch | `/api/requests/*`, `/api/dossiers/*`, `/api/languages/*`, `/api/analyses`, `/api/constraints/*`, `/api/versions/*` | CRUD, phân tích, kiểm thử quy tắc, diff & khôi phục phiên bản |
| Kinh doanh & vận hành | `/api/customers/*`, `/api/quotes/*`, `/api/finance/*`, `/api/handovers/*`, `/api/collaborators/*`, `/api/calendar/*`, `/api/tickets/*`, `/api/notifications/*`, `/api/audit-logs`, `/api/settings` | CRM, báo giá, thu chi/công nợ, bàn giao, CTV, lịch, khiếu nại, thông báo, nhật ký & cài đặt (`PUT /api/settings` chỉ `admin`) |
| Quản trị tài khoản (`admin`) | `/api/admin/users/*` | Liệt kê, lọc, đổi vai trò, xóa tài khoản và dọn tài khoản dùng thử |

---

## 7. Hướng dẫn cài đặt và chạy cục bộ

### Bước 1: Cài thư viện
```bash
npm install
```
*(Nếu gặp xung đột peer dependency ở môi trường cũ, dùng `npm install --legacy-peer-deps`.)*

### Bước 2: Cấu hình biến môi trường (tùy chọn)
Sao chép `.env.example` thành `.env` và điền các biến cần thiết (không commit tệp `.env`):

```env
GEMINI_API_KEY=your_gemini_api_key_here
APP_URL=http://localhost:3000
MONGODB_URI=
MONGODB_DB_NAME=quanlydichthuat
ADMIN_USERNAME=
ADMIN_EMAIL=
ADMIN_PASSWORD=
CUSTOMER_USERNAME=
CUSTOMER_EMAIL=
CUSTOMER_PASSWORD=
APK_DOWNLOAD_URL=
```

- Bỏ trống `MONGODB_URI` để chạy ngay bằng tệp cục bộ `data/dichhoso-db.json`.
- `GEMINI_API_KEY` chỉ dùng phía server cho tính năng **Dịch nhanh**.
- Không lưu mật khẩu thực trong mã nguồn hoặc file `README.md`.
- Tệp `.APK` Android có thể tải lên trực tiếp trong **Cài đặt hệ thống** (quyền `admin`), đặt tại `public/downloads/dichhoso.apk`, hoặc cấu hình link HTTPS qua `APK_DOWNLOAD_URL`.

### Bước 3: Chạy chương trình
```bash
npm run dev
```
Mở trình duyệt tại `http://localhost:3000`.

### Các lệnh npm
| Lệnh | Công dụng |
| :--- | :--- |
| `npm run dev` | Chạy phát triển (`tsx server.ts`, cổng `3000`) |
| `npm run lint` | Kiểm tra TypeScript (`tsc --noEmit`) |
| `npm run build` | Đóng gói production vào `dist/` |
| `npm run start` | Chạy production (`node server.ts`) |
| `npm run seed:mongo` | Nạp dữ liệu mẫu lên MongoDB Atlas (cần `MONGODB_URI` trong `.env`) |

---

## 8. Tài liệu liên quan

- `DOC.md`: Thiết kế cơ sở dữ liệu chi tiết, API Contract đầy đủ và kịch bản kiểm thử nghiệm thu.
- `postman/DossierTranslate.postman_collection.json`: Bộ Postman Collection v2.1 sẵn sàng import kiểm thử API.
