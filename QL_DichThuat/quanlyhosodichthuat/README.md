# DịchHồSơ — Hệ thống quản lý hồ sơ dịch thuật

Ứng dụng web full-stack quản lý toàn trình **hồ sơ dịch thuật**, bao gồm hai phân hệ: **Cổng Khách hàng** (gửi yêu cầu dịch, tra cứu mã vận đơn, xác nhận báo giá, tải bản dịch) và **Không gian Quản lý / Biên dịch** (tiếp nhận yêu cầu, quản lý hồ sơ, ngôn ngữ, phân tích ngôn ngữ, quy tắc hạn chế và lịch sử phiên bản dịch).

> **Lưu ý về hình ảnh trong README:** Toàn bộ ảnh minh họa được đặt trong thư mục `ảnh/` với tên tệp `anh1.png`, `anh2.png`, `anh3.png`, ... Nếu bạn lưu ảnh với đuôi khác (`.jpg`, `.jpeg`, `.webp`), chỉ cần đổi phần mở rộng tương ứng trong các dòng `![...](./ảnh/anhX.png)`.

---

## 1. Kiến trúc tổng thể

```text
┌──────────────────────────────────────────────────────────┐
│            FRONTEND (React 19 + Vite 8 + Tailwind)       │
│  Cổng Khách hàng (CustomerPortalView)  |  Trang Quản lý  │
└────────────────────────────┬─────────────────────────────┘
                             │ RESTful API (JSON + Bearer Token)
┌────────────────────────────▼─────────────────────────────┐
│             BACKEND (Node.js + Express — MVC)            │
│  server.ts  →  routes/api.ts  →  middleware  →  controllers
│             ├─ linguisticEngine.ts (phân tích & kiểm lỗi)│
│             ├─ translateController.ts (dịch nhanh API)   │
│             └─ appDownloadController.ts (kiểm tra & tải APK)
└────────────────────────────┬─────────────────────────────┘
                             │ database.ts (lớp lưu trữ kép)
        ┌────────────────────┴────────────────────┐
        ▼                                         ▼
  MongoDB Atlas (khi có MONGODB_URI)     JSON cục bộ (mặc định)
  7 collections đồng bộ tự động          data/dichhoso-db.json
```

---

## 2. Chương trình chạy như thế nào?

### 2.1. Luồng khởi động máy chủ (`server.ts`)
1. Nạp biến môi trường từ `.env` (`dotenv/config`).
2. Gọi `initDatabase()` trong `server/config/database.ts`:
   - Nếu có biến môi trường `MONGODB_URI`, kết nối tới **MongoDB Atlas** (tên DB lấy từ `MONGODB_DB_NAME`, mặc định `quanlydichthuat`) và đảm bảo đủ 7 collection.
   - Nếu chưa cấu hình `MONGODB_URI` (hoặc không kết nối được), hệ thống tự động chạy bằng tệp cục bộ `data/dichhoso-db.json` (ghi nguyên tử qua tệp `.tmp` rồi `rename`).
3. Gắn các HTTP security header cơ bản, parser JSON (giới hạn `1mb`), gắn toàn bộ route dưới `/api` và middleware xử lý lỗi `errorHandler`.
4. Chế độ phát triển (`npm run dev`): gắn **Vite middleware** trực tiếp vào Express để phục vụ React SPA trên cùng cổng `3000`.
5. Chế độ production (`npm run build` → `npm run start`): phục vụ tệp tĩnh từ thư mục `dist/` và fallback về `dist/index.html`.

### 2.2. Luồng xác thực & phân quyền (`server/middleware/auth.ts`)
- Mật khẩu được băm bằng `crypto.scryptSync` kèm muối (`salt`) ngẫu nhiên 16 byte; kiểm tra bằng `crypto.timingSafeEqual`.
- Khi đăng nhập thành công, server cấp **Bearer Token** ký HMAC-SHA256 (thời hạn 24 giờ, hỗ trợ thu hồi khi đăng xuất).
- Phân quyền hai nhóm vai trò chính:
  - `customer`: chỉ truy cập các route công khai, `/api/customer/*` và `/api/profile*`. Nếu gọi vào route quản lý sẽ nhận `403 Forbidden`.
  - `translator`, `reviewer`, `admin`: truy cập đầy đủ không gian quản lý hồ sơ, tiếp nhận yêu cầu, phân tích, hạn chế, phiên bản và xuất báo cáo.
- Lần đầu chưa có tài khoản quản trị/khách hàng, màn hình đăng nhập tự mở tab **Thiết lập đầu** để người dùng tự tạo mật khẩu cho tài khoản khởi tạo (hoặc đọc từ biến môi trường `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CUSTOMER_EMAIL`, `CUSTOMER_PASSWORD`).

### 2.3. Luồng nghiệp vụ chính từ khách hàng đến bản dịch
1. **Khách hàng gửi yêu cầu dịch** tại Cổng Khách hàng (nhập tay hoặc tải tệp văn bản `.txt`, `.md`, `.csv`, `.json`, `.html`, `.xml`, `.srt` tối đa 500 KB) → gọi `POST /api/public/requests`, server sinh mã theo dõi (ví dụ `YC-2026-001`) và lưu vào collection `clientRequests`.
2. **Tra cứu tiến độ**: khách hàng nhập mã theo dõi (`GET /api/public/track?code=...`) hoặc đăng nhập xem mục **Yêu cầu của tôi** (`GET /api/customer/requests`).
3. **Quản lý tiếp nhận**: nhân sự xem danh sách tại mục **Yêu cầu KH**, cập nhật báo giá/trạng thái (`PUT /api/requests/:id`) hoặc **Chuyển thành hồ sơ dịch** (`POST /api/requests/:id/convert`) để tạo bản ghi mới trong `dossiers`.
4. **Khách hàng phản hồi**: xác nhận báo giá, gửi ghi chú, xin dời hạn hoặc hủy yêu cầu qua `POST /api/customer/requests/:id/respond`.
5. **Biên dịch & kiểm định**:
   - Tạo/cập nhật nội dung hồ sơ (`dossiers`), phân tích số từ, câu, độ phức tạp, giờ dịch ước tính, biến giữ chỗ (`linguisticEngine.ts` → `analyses`).
   - Kiểm tra tuân thủ các quy tắc toàn hệ thống hoặc riêng hồ sơ như từ cấm, thuật ngữ bắt buộc, độ dài tối đa, bảo toàn biến `{{var}}` (`constraints`).
   - Lưu nhiều phiên bản dịch (`v1.0`, `v1.1`, `v2.0`), so sánh khác biệt theo dòng (`diff`), khôi phục bản chính thức (`versions`).
   - Khi hồ sơ có phiên bản đã duyệt, khách hàng đã đăng nhập có thể xem và tải bản dịch ngay trong mục **Yêu cầu của tôi**.

### 2.4. Luồng dịch nhanh (`POST /api/translate`)
- Người dùng nhập văn bản (tối đa 6.000 ký tự), chọn ngôn ngữ nguồn/đích và văn phong (`neutral`, `formal`, `informal`, `technical`, `legal`).
- Backend kiểm tra đầu vào bằng `zod`, giới hạn tốc độ gọi (40 lượt / 60 giây mỗi IP) và gọi **Gemini API** qua khóa `GEMINI_API_KEY` phía server (không lộ khóa ra trình duyệt).

### 2.5. Điều hướng giao diện (`src/App.tsx`)
- Mặc định mở ở phân hệ `portal = 'customer'` (`CustomerPortalView`).
- Bấm chuyển sang **Trang quản lý** sẽ đổi sang `portal = 'manager'`:
  - Chưa đăng nhập hoặc đang dùng tài khoản `customer` → hiển thị `AuthScreen`.
  - Đã đăng nhập vai trò quản lý/biên dịch → hiển thị `AppShell` kèm thanh điều hướng 10 màn hình: `dashboard`, `translator`, `requests`, `dossiers`, `languages`, `analysis`, `constraints`, `versions`, `api-docs`, `profile`.

### 2.6. Luồng cài đặt & chạy trên điện thoại Android (PWA / APK)
- Ứng dụng được cấu hình **Progressive Web App (PWA)** bằng `vite-plugin-pwa` (`manifest.webmanifest`, service worker tự cập nhật, biểu tượng PNG `192x192`, `512x512`, `maskable`, `apple-touch-icon.png` và thanh thông báo ngoại tuyến `OfflineIndicator`).
- Khi người dùng mở đường dẫn trên điện thoại Android và bấm nút **Tải APK** (`InstallAppButton` ở đầu trang khách hàng, menu di động và thanh bên trang quản lý):
  - Giao diện tự gọi `GET /api/app/android-info` để kiểm tra có tệp cài đặt `.apk` thật hay chưa.
  - **Nếu đã có `.apk`** (đặt tại `public/downloads/dichhoso.apk` hoặc cấu hình biến môi trường `APK_DOWNLOAD_URL`): hiển thị nút tải thẳng tệp `DichHoSo.apk` qua `GET /api/app/download/android.apk`.
  - **Nếu chưa có `.apk`**: cho phép cài trực tiếp ứng dụng web lên màn hình chính điện thoại Android (kích hoạt hộp thoại `beforeinstallprompt` trên Chrome hoặc hướng dẫn nhanh 3 bước cho Android/iOS) để mở toàn màn hình như ứng dụng riêng.

---

## 3. Các chức năng chính & ảnh minh họa

### 3.1. Cổng Khách hàng (`CustomerPortalView`)
- Gửi yêu cầu dịch trực tuyến, hỗ trợ tải tệp văn bản, tự phát hiện biến giữ chỗ (`{{var}}`), lưu biên nhận `.txt`.
- Lưu lịch sử mã tra cứu gần đây trên trình duyệt và tra cứu tiến độ theo mã.
- Đăng nhập/đăng ký tài khoản khách hàng (có nút hiện/ẩn mật khẩu), cập nhật hồ sơ & đổi mật khẩu (`CustomerProfileModal`).
- Mục **Yêu cầu của tôi**: lọc/tìm kiếm, xác nhận báo giá, thêm ghi chú, chỉnh hạn, hủy yêu cầu, gửi lại yêu cầu tương tự, xem & tải bản dịch đã duyệt.
- Câu hỏi thường gặp (FAQ) dạng mở rộng.

![Giao diện Cổng Khách hàng và gửi yêu cầu dịch](./ảnh/anh1.png)

![Theo dõi yêu cầu của tôi và tài khoản khách hàng](./ảnh/anh2.png)

### 3.2. Đăng nhập, đăng ký & thiết lập tài khoản đầu (`AuthScreen`)
- Tab **Thiết lập đầu** (chỉ hiện khi hệ thống chưa có đủ tài khoản quản trị/khách hàng) để tự đặt mật khẩu an toàn.
- Tab **Đăng nhập**, **Đăng ký** và **Dùng thử dữ liệu mẫu** (cô lập dữ liệu theo tài khoản).
- Tích hợp nút hiện/ẩn mật khẩu ở tất cả các ô mật khẩu.

![Màn hình đăng nhập và thiết lập lần đầu](./ảnh/anh3.png)

### 3.3. Tổng quan — Dashboard (`DashboardView`)
- Thống kê KPI tổng hợp (tổng hồ sơ, yêu cầu chờ xử lý, ngôn ngữ, hạn chế, phiên bản, vi phạm).
- Biểu đồ phân bổ hồ sơ theo trạng thái, lĩnh vực, cặp ngôn ngữ (dựng bằng `recharts`).
- Danh sách hạn hoàn thành gấp và các phiên bản mới cập nhật.

![Trang tổng quan Dashboard](./ảnh/anh4.png)

### 3.4. Dịch nhanh (`TranslatorView`)
- Dịch văn bản trực tiếp theo cặp ngôn ngữ và văn phong tùy chọn.
- Hỗ trợ chuyển nhanh bản dịch sang hồ sơ dịch thuật mới ở chế độ quản lý.

![Giao diện Dịch nhanh](./ảnh/anh5.png)

### 3.5. Tiếp nhận Yêu cầu khách hàng (`ClientRequestsView`)
- Hộp thư quản lý các yêu cầu gửi từ Cổng Khách hàng.
- Hiển thị ghi chú phản hồi và thời điểm khách hàng xác nhận báo giá.
- Chuyển trực tiếp một yêu cầu thành hồ sơ dịch thuật để bắt đầu xử lý.

![Quản lý yêu cầu khách hàng](./ảnh/anh6.png)

### 3.6. Hồ sơ dịch thuật (`DossiersView`, `DossierFormModal`, `DossierDetailDrawer`)
- Thêm, sửa, xóa, nhân bản hồ sơ dịch thuật.
- Tìm kiếm toàn văn, lọc theo trạng thái / mức ưu tiên / lĩnh vực / cặp ngôn ngữ, sắp xếp, phân trang, cập nhật trạng thái hàng loạt và xuất CSV (đã chống chèn công thức Excel).

![Danh sách và chi tiết hồ sơ dịch thuật](./ảnh/anh7.png)

### 3.7. Quản lý Ngôn ngữ (`LanguagesView`)
- CRUD danh mục ngôn ngữ theo chuẩn BCP-47, chiều văn bản (`LTR`/`RTL`), mức độ trang trọng mặc định và thống kê số hồ sơ đang sử dụng.

![Quản lý ngôn ngữ](./ảnh/anh8.png)

### 3.8. Phân tích ngôn ngữ (`AnalysisView`)
- Tự động tính số từ (hỗ trợ tiếng Việt & CJK), số câu, số đoạn, thời gian đọc, độ phức tạp, giờ dịch ước tính, tỷ lệ độ dài nguồn/đích, biến giữ chỗ (`{{var}}`) và từ viết tắt chuyên ngành.

![Phân tích ngôn ngữ hồ sơ](./ảnh/anh9.png)

### 3.9. Quy tắc hạn chế (`ConstraintsView`)
- Quản lý quy tắc toàn hệ thống hoặc riêng cho từng hồ sơ: giới hạn ký tự, độ dài dòng, từ cấm, thuật ngữ bắt buộc, văn phong, bảo toàn biến giữ chỗ.
- Có công cụ **Kiểm thử nhanh** để kiểm tra bản dịch ngay trên giao diện.

![Quản lý hạn chế và kiểm thử tuân thủ](./ảnh/anh10.png)

### 3.10. Phiên bản dịch (`VersionsView`)
- Quản lý nhiều bản nháp/chính thức (`v1.0`, `v1.1`, `v2.0`), ghi chú thay đổi và cảnh báo vi phạm.
- So sánh trực quan (`diff` theo dòng) giữa hai phiên bản bất kỳ và khôi phục bản chính thức.

![Quản lý và so sánh phiên bản dịch](./ảnh/anh11.png)

### 3.11. Tài liệu API & Postman Hub (`ApiDocsView`)
- Liệt kê các endpoint của hệ thống, mô tả lược đồ dữ liệu và nút tải về **Postman Collection v2.1**.

![Trang tài liệu API và Postman Hub](./ảnh/anh12.png)

### 3.12. Hồ sơ cá nhân & đổi mật khẩu (`ProfileView`)
- Chỉnh sửa thông tin hiển thị, đơn vị công tác, tiểu sử và đổi mật khẩu tài khoản.

![Trang hồ sơ cá nhân](./ảnh/anh13.png)

### 3.13. Cài đặt trên điện thoại Android (`InstallAppButton`)
- Nút **Tải APK** hiển thị ngay trên Cổng Khách hàng, menu di động và thanh bên trang quản lý.
- Hỗ trợ cài đặt trực tiếp dạng PWA (toàn màn hình, biểu tượng riêng, thông báo ngoại tuyến) và sẵn sàng tải thẳng tệp `.apk` khi máy chủ được gắn tệp cài đặt thật.

![Hộp thoại tải và cài đặt ứng dụng trên Android](./ảnh/anh14.png)

---

## 4. Cấu trúc mã nguồn

```text
quanlyhosodichthuat/
├─ server.ts                        # Điểm khởi chạy Express + Vite/static SPA
├─ server/
│  ├─ config/database.ts            # Kết nối MongoDB Atlas & fallback JSON cục bộ
│  ├─ controllers/                  # 12 controller tách theo nghiệp vụ (MVC)
│  │  ├─ authController.ts          # Đăng ký, đăng nhập, thiết lập đầu, demo
│  │  ├─ profileController.ts       # Xem/sửa hồ sơ, đổi mật khẩu
│  │  ├─ dashboardController.ts     # Tổng hợp số liệu & biểu đồ
│  │  ├─ requestController.ts       # Yêu cầu khách hàng, tra cứu & chuyển hồ sơ
│  │  ├─ dossierController.ts       # CRUD hồ sơ, nhân bản, đổi trạng thái hàng loạt
│  │  ├─ languageController.ts      # CRUD danh mục ngôn ngữ
│  │  ├─ analysisController.ts      # Phân tích ngôn ngữ
│  │  ├─ constraintController.ts    # CRUD & kiểm thử quy tắc hạn chế
│  │  ├─ versionController.ts       # CRUD, so sánh diff & khôi phục phiên bản
│  │  ├─ translateController.ts     # Proxy dịch nhanh qua Gemini API
│  │  ├─ appDownloadController.ts   # Kiểm tra thông tin & tải tệp APK Android
│  │  └─ exportController.ts        # Xuất CSV, API contract & Postman collection
│  ├─ middleware/
│  │  ├─ auth.ts                    # scrypt, Bearer HMAC token, requireAuth/requireRole
│  │  └─ errors.ts                  # AppError, asyncHandler, errorHandler
│  ├─ models/
│  │  ├─ types.ts                   # Kiểu dữ liệu miền (7 collections)
│  │  ├─ linguisticEngine.ts        # Bộ phân tích ngôn ngữ & kiểm định hạn chế
│  │  └─ seedData.ts                # Dữ liệu mẫu cô lập theo tài khoản
│  ├─ routes/api.ts                 # Khai báo toàn bộ route /api
│  └─ scripts/seedMongo.ts          # Script nạp dữ liệu mẫu lên MongoDB Atlas
├─ public/
│  ├─ icon.svg                      # Biểu tượng ứng dụng dạng vector
│  ├─ pwa-192x192.png               # Icon PWA 192×192
│  ├─ pwa-512x512.png               # Icon PWA 512×512
│  ├─ pwa-maskable-512x512.png      # Icon Android adaptive/maskable
│  ├─ apple-touch-icon.png          # Icon iOS 180×180
│  └─ downloads/dichhoso.apk        # (Tùy chọn) nơi đặt tệp APK khi phát hành riêng
├─ src/
│  ├─ App.tsx                       # Điều phối Cổng Khách hàng / Quản lý & theme sáng/tối
│  ├─ main.tsx                      # Khởi tạo React & đăng ký Service Worker (PWA)
│  ├─ hooks/usePWAInstall.ts        # Hook xử lý beforeinstallprompt & trạng thái mạng
│  ├─ services/api.ts               # Tầng gọi REST API phía client
│  ├─ types/domain.ts               # Kiểu dữ liệu dùng chung ở frontend
│  ├─ components/                   # AppShell, AuthScreen, InstallAppButton, OfflineIndicator, Modal...
│  └─ views/                        # 11 màn hình chức năng chính
├─ data/dichhoso-db.json            # Tệp dữ liệu cục bộ (tự tạo khi không dùng MongoDB)
├─ postman/                         # Postman Collection v2.1
├─ ảnh/                             # Thư mục chứa ảnh minh họa README (anh1, anh2, ...)
├─ .env.example                     # Mẫu biến môi trường
├─ DOC.md                           # Tài liệu thiết kế DB, API & kịch bản kiểm thử
├─ index.html                       # Trang HTML gốc & thẻ meta PWA
├─ tsconfig.json                    # Cấu hình TypeScript
├─ vite.config.ts                   # Cấu hình Vite, Tailwind, PWA & copy tài nguyên
└─ package.json
```

---

## 5. Cơ sở dữ liệu (7 Collections)

| Collection | Vai trò |
| :--- | :--- |
| `users` | Tài khoản khách hàng, biên dịch viên, người duyệt, quản trị viên (mật khẩu băm `scrypt`) |
| `languages` | Danh mục ngôn ngữ chuẩn BCP-47 (`LTR`/`RTL`, mức độ trang trọng) |
| `dossiers` | Hồ sơ dịch thuật, trạng thái, ưu tiên, hạn hoàn thành, liên kết phiên bản hiện hành |
| `constraints` | Quy tắc hạn chế toàn hệ thống hoặc theo từng hồ sơ |
| `versions` | Các phiên bản bản dịch, ghi chú thay đổi và kết quả kiểm tra vi phạm |
| `analyses` | Kết quả phân tích ngôn ngữ gắn với từng hồ sơ |
| `clientRequests` | Yêu cầu dịch gửi từ Cổng Khách hàng, mã theo dõi, báo giá & phản hồi |

---

## 6. Nhóm RESTful API chính (52 endpoint)

| Nhóm | Tiền tố | Mô tả ngắn |
| :--- | :--- | :--- |
| Hệ thống & tài liệu | `/api/health`, `/api/docs/*` | Kiểm tra trạng thái DB, API contract, tải Postman |
| Cài đặt Android / APK | `/api/app/android-info`, `/api/app/download/android.apk` | Kiểm tra và tải tệp cài đặt `.apk` (nếu đã cấu hình) |
| Công khai & khách hàng | `/api/public/*`, `/api/customer/*` | Danh mục, gửi yêu cầu, tra cứu mã, xem & phản hồi yêu cầu của tôi |
| Dịch nhanh | `/api/translate` | Dịch văn bản qua Gemini API (có giới hạn tốc độ) |
| Xác thực & hồ sơ | `/api/auth/*`, `/api/profile/*` | Thiết lập đầu, đăng ký/đăng nhập, demo, đổi mật khẩu |
| Tổng quan & xuất file | `/api/dashboard`, `/api/export/csv` | Thống kê KPI/biểu đồ và xuất CSV |
| Quản lý nghiệp vụ | `/api/requests/*`, `/api/dossiers/*`, `/api/languages/*`, `/api/analyses`, `/api/constraints/*`, `/api/versions/*` | Toàn bộ thao tác CRUD, phân tích, kiểm thử hạn chế, diff & khôi phục phiên bản |

---

## 7. Hướng dẫn cài đặt và chạy trên máy cục bộ

### Bước 1: Mở đúng thư mục dự án
Đảm bảo bạn đang đứng trong thư mục có tệp `package.json`:

```bash
cd "duong-dan-toi/quanlyhosodichthuat"
```

### Bước 2: Cài đặt thư viện
```bash
npm install --legacy-peer-deps
```
*(Nếu chạy bản cũ thiếu `react-is` cho biểu đồ `recharts`, chạy thêm `npm install react-is --legacy-peer-deps`.)*

### Bước 3: Cấu hình biến môi trường (tùy chọn)
Sao chép `.env.example` thành `.env` và điền các biến cần dùng (không commit tệp `.env` lên Git):

```env
GEMINI_API_KEY=your_gemini_api_key_here
MONGODB_URI=
MONGODB_DB_NAME=quanlydichthuat
ADMIN_EMAIL=
ADMIN_PASSWORD=
CUSTOMER_EMAIL=
CUSTOMER_PASSWORD=
APK_DOWNLOAD_URL=
```
- Bỏ trống `MONGODB_URI` để chạy ngay bằng tệp cục bộ `data/dichhoso-db.json`.
- Bỏ trống `ADMIN_PASSWORD` / `CUSTOMER_PASSWORD` để tự đặt mật khẩu trực tiếp trên giao diện **Thiết lập đầu**.
- Muốn nút **Tải APK** tải thẳng tệp `.apk` riêng, đặt tệp vào `public/downloads/dichhoso.apk` hoặc điền đường dẫn HTTPS vào `APK_DOWNLOAD_URL` (có thể đóng gói từ URL web đã xuất bản bằng **PWABuilder**, **Bubblewrap** hoặc **Capacitor**).

### Bước 4: Chạy chương trình
```bash
npm run dev
```
Mở trình duyệt tại `http://localhost:3000`.

### Các lệnh npm khác
| Lệnh | Công dụng |
| :--- | :--- |
| `npm run dev` | Chạy môi trường phát triển (Express + Vite trên cổng 3000) |
| `npm run lint` | Kiểm tra kiểu dữ liệu TypeScript (`tsc --noEmit`) |
| `npm run build` | Đóng gói frontend production vào `dist/` |
| `npm run start` | Chạy server production (`node server.ts`) |
| `npm run seed:mongo` | Nạp dữ liệu mẫu lên MongoDB Atlas (yêu cầu đã có `MONGODB_URI` trong `.env`) |

---

## 8. Tài liệu liên quan

- `DOC.md`: Thiết kế cơ sở dữ liệu chi tiết, API Contract đầy đủ và kịch bản kiểm thử nghiệm thu.
- `postman/DossierTranslate.postman_collection.json`: Bộ Postman Collection v2.1 sẵn sàng import để kiểm thử API.
