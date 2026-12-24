# DịchHồSơ — Hệ thống quản lý hồ sơ dịch thuật

Ứng dụng web full-stack quản lý toàn trình **hồ sơ dịch thuật**, gồm hai phân hệ tách biệt rõ ràng:

- **Cổng Khách hàng**: gồm 7 trang riêng trên thanh điều hướng cố định phía trên (`Trang chủ`, `Dịch nhanh`, `Gửi yêu cầu`, `Ước tính`, `Tra cứu`, `Yêu cầu của tôi`, `Hỗ trợ`).
- **Không gian Quản lý / Biên dịch**: thanh bên thu gọn chia 3 nhóm (`Điều hành`, `Biên dịch`, `Hệ thống`), hỗ trợ tìm nhanh bằng `Ctrl+K`, quản lý yêu cầu, hồ sơ, ngôn ngữ, phân tích ngôn ngữ, quy tắc hạn chế, phiên bản dịch, tài liệu API và **Quản lý tài khoản** (chỉ dành cho Quản trị viên).

> **Lưu ý về hình ảnh trong README:** Toàn bộ ảnh minh họa được đặt trong thư mục `ảnh/` và đặt tên lần lượt là `anh1.png`, `anh2.png`, `anh3.png`, ... Nếu bạn lưu ảnh với đuôi khác (`.jpg`, `.jpeg`, `.webp`), chỉ cần đổi phần mở rộng tương ứng trong các dòng `![...](./ảnh/anhX.png)`.

---

## 1. Kiến trúc tổng thể

```text
┌──────────────────────────────────────────────────────────┐
│            FRONTEND (React 19 + Vite 8 + Tailwind)       │
│  Cổng Khách hàng (7 trang riêng)  |  Trang Quản lý (11)  │
└────────────────────────────┬─────────────────────────────┘
                             │ RESTful API (JSON + Bearer Token)
┌────────────────────────────▼─────────────────────────────┐
│             BACKEND (Node.js + Express — MVC)            │
│  server.ts  →  routes/api.ts  →  middleware  →  controllers
│             ├─ linguisticEngine.ts (phân tích & kiểm lỗi)│
│             ├─ translateController.ts (dịch nhanh API)   │
│             ├─ usersController.ts (quản trị tài khoản)   │
│             └─ appDownloadController.ts (kiểm tra & APK) │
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
4. Chế độ phát triển (`npm run dev`): gắn **Vite middleware** trực tiếp vào Express trên cùng cổng `3000` (tắt WebSocket HMR nội bộ ở chế độ middleware để tránh cảnh báo `WebSocket closed without opened` trên trình duyệt).
5. Chế độ production (`npm run build` → `npm run start`): phục vụ tệp tĩnh từ thư mục `dist/` và fallback về `dist/index.html`.

### 2.2. Luồng xác thực, đăng ký & quên mật khẩu (`server/middleware/auth.ts`, `authController.ts`)
- **Đăng nhập bằng `TK` / `MK`**: chấp nhận tên đăng nhập (`TK`) hoặc email đã đăng ký kèm mật khẩu (`MK`). Giao diện mở thẳng vào 2 tab **Đăng nhập** và **Đăng ký** (đã lược bỏ tab thiết lập ban đầu rườm rà).
- **Đăng ký mở rộng**: hỗ trợ nhập `TK`, `MK`, `Họ`, `Tên`, `SĐT`, `Email`, `Môi trường sử dụng` (Giáo viên, Học sinh / Sinh viên, Tổ chức / Doanh nghiệp, Cơ quan nhà nước, Freelance, Khác) và `Đơn vị / Trường học`.
- **Quên mật khẩu 2 bước**:
  - `POST /api/auth/forgot-password`: tạo mã xác nhận dùng 1 lần (lưu dạng băm SHA-256, hiệu lực 10 phút, giới hạn tốc độ gọi và số lần thử).
  - `POST /api/auth/reset-password`: xác thực mã bằng `timingSafeEqual` và đặt mật khẩu mới. Chặn tự đặt lại đối với tài khoản quản trị (`admin`) hoặc tài khoản cấu hình qua biến môi trường.
- **Bảo mật mật khẩu & phiên**: băm `crypto.scryptSync` kèm muối (`salt`) 16 byte ngẫu nhiên; token **Bearer** ký HMAC-SHA256 (hiệu lực 24 giờ, chỉ giữ trong bộ nhớ JS phía client và hỗ trợ thu hồi khi đăng xuất).
- **Phân quyền 3 cấp**:
  - `customer`: chỉ truy cập các route công khai, `/api/customer/*` và `/api/profile*` (gọi route quản lý trả về `403 Forbidden`).
  - `translator` / `reviewer`: truy cập không gian quản lý hồ sơ, tiếp nhận yêu cầu, phân tích, quy tắc hạn chế, phiên bản dịch và xuất báo cáo.
  - `admin`: toàn quyền quản lý như trên, cộng thêm trang **Quản lý tài khoản** (`/api/admin/users*`).

### 2.3. Luồng nghiệp vụ chính từ khách hàng đến bản dịch
1. **Khách hàng gửi yêu cầu dịch** tại trang `Gửi yêu cầu` (nhập tay hoặc tải tệp văn bản `.txt`, `.md`, `.csv`, `.json`, `.html`, `.xml`, `.srt` tối đa 500 KB) → gọi `POST /api/public/requests`, server sinh mã theo dõi (ví dụ `YC-2026-001`) và lưu vào `clientRequests`.
2. **Tra cứu tiến độ**: nhập mã tại trang `Tra cứu` (`GET /api/public/track?code=...`) hoặc đăng nhập xem trang `Yêu cầu của tôi` (`GET /api/customer/requests`).
3. **Quản lý tiếp nhận**: xem danh sách tại mục **Yêu cầu KH**, cập nhật báo giá/trạng thái (`PUT /api/requests/:id`) hoặc **Chuyển thành hồ sơ dịch** (`POST /api/requests/:id/convert`) để tạo bản ghi mới trong `dossiers`.
4. **Khách hàng phản hồi**: xác nhận báo giá, gửi ghi chú, xin dời hạn hoặc hủy yêu cầu qua `POST /api/customer/requests/:id/respond`.
5. **Biên dịch & kiểm định**:
   - Tạo/cập nhật nội dung hồ sơ (`dossiers`), phân tích số từ, câu, độ phức tạp, giờ dịch ước tính và biến giữ chỗ (`linguisticEngine.ts` → `analyses`).
   - Kiểm tra tuân thủ các quy tắc toàn hệ thống hoặc riêng hồ sơ: từ cấm, thuật ngữ bắt buộc, độ dài tối đa, bảo toàn biến `{{var}}` (`constraints`).
   - Lưu nhiều phiên bản dịch (`v1.0`, `v1.1`, `v2.0`), so sánh khác biệt theo dòng (`diff`), khôi phục bản chính thức (`versions`).
   - Khi hồ sơ có phiên bản đã duyệt, khách hàng đã đăng nhập có thể xem và tải bản dịch ngay trong mục **Yêu cầu của tôi**.

### 2.4. Luồng dịch nhanh (`POST /api/translate`)
- Nhập văn bản (tối đa 6.000 ký tự), chọn ngôn ngữ nguồn/đích và văn phong (`neutral`, `formal`, `informal`, `technical`, `legal`).
- Backend kiểm tra đầu vào bằng `zod`, giới hạn tốc độ gọi và proxy sang **Gemini API** bằng khóa `GEMINI_API_KEY` phía server (không bao giờ lộ khóa ra trình duyệt).

### 2.5. Điều hướng giao diện (`src/App.tsx`, `src/components/AppShell.tsx`)
- Mặc định mở ở phân hệ **Cổng Khách hàng** với thanh điều hướng ngang cố định trên đầu cho cả 7 trang và nút **Trang quản lý →**.
- Khi vào **Trang quản lý**, giao diện dùng thanh bên có thể thu gọn (lưu trạng thái bằng `localStorage`), chia 3 nhóm:
  - **Điều hành**: `Tổng quan`, `Yêu cầu KH`, `Hồ sơ dịch`.
  - **Biên dịch**: `Dịch nhanh`, `Ngôn ngữ`, `Phân tích`, `Hạn chế`, `Phiên bản`.
  - **Hệ thống**: `Tài khoản` *(chỉ hiện với `admin`)*, `Tài liệu API`, `Hồ sơ cá nhân`.
- Nhấn **`Ctrl+K`** (hoặc biểu tượng tìm kiếm trên thanh đầu trang) để mở bảng nhảy nhanh tới bất kỳ trang nào hoặc tìm hồ sơ tức thì.

### 2.6. Luồng cài đặt trên điện thoại Android / iOS (`InstallAppButton`)
- Cấu hình **Progressive Web App (PWA)** bằng `vite-plugin-pwa` (`manifest.webmanifest`, service worker tự cập nhật, bộ icon `192x192`, `512x512`, `maskable`, `apple-touch-icon.png`, và thanh thông báo ngoại tuyến `OfflineIndicator`).
- Bấm nút **Tải APK** ở đầu trang khách hàng, menu di động hoặc thanh bên trang quản lý:
  - Kiểm tra `GET /api/app/android-info`.
  - **Nếu đã có tệp `.apk`** (đặt tại `public/downloads/dichhoso.apk` hoặc cấu hình `APK_DOWNLOAD_URL`): tải thẳng tệp `DichHoSo.apk` qua `GET /api/app/download/android.apk`.
  - **Nếu chưa có tệp `.apk`**: mở cài đặt trực tiếp lên màn hình chính điện thoại (hỗ trợ `beforeinstallprompt` trên Android Chrome và hướng dẫn nhanh cho Android / iOS Safari).

---

## 3. Các chức năng chính & ảnh minh họa

### Phân hệ Cổng Khách hàng (`CustomerPortalView`)
- **Trang chủ**: giới thiệu quy trình, thông tin nhanh và lối vào từng chức năng.

![Trang chủ Cổng Khách hàng](./ảnh/anh1.png)

- **Dịch nhanh**: dịch văn bản trực tiếp theo cặp ngôn ngữ và văn phong.

![Trang Dịch nhanh trên Cổng Khách hàng](./ảnh/anh2.png)

- **Gửi yêu cầu**: nhập tay hoặc tải tệp văn bản, tự phát hiện biến `{{var}}`, lưu biên nhận `.txt`.

![Trang Gửi yêu cầu dịch](./ảnh/anh3.png)

- **Ước tính**: tính nhanh khối lượng từ, độ phức tạp và thời gian dự kiến.

![Trang Ước tính chi phí và thời gian dịch](./ảnh/anh4.png)

- **Tra cứu**: lưu lịch sử mã tra cứu gần đây và kiểm tra tiến độ theo mã vận đơn.

![Trang Tra cứu tiến độ theo mã](./ảnh/anh5.png)

- **Yêu cầu của tôi**: lọc/tìm kiếm, xác nhận báo giá, gửi ghi chú, chỉnh hạn, hủy yêu cầu, gửi lại yêu cầu tương tự, xem & tải bản dịch đã duyệt.

![Trang Yêu cầu của tôi](./ảnh/anh6.png)

- **Hỗ trợ**: câu hỏi thường gặp (FAQ) dạng mở rộng.

![Trang Hỗ trợ và câu hỏi thường gặp](./ảnh/anh7.png)

### Đăng nhập, đăng ký & quên mật khẩu (`AuthScreen`)
- Đăng nhập trực tiếp bằng `TK` / `MK`, đăng ký mở rộng (`Họ`, `Tên`, `SĐT`, `Email`, `Môi trường sử dụng`, `Đơn vị / Trường học`), và lấy lại mật khẩu qua 2 bước **Quên mật khẩu?**.

![Màn hình đăng nhập, đăng ký và quên mật khẩu](./ảnh/anh8.png)

### Phân hệ Quản lý & Quản trị (`AppShell` + 11 màn hình)
- **Tổng quan (`DashboardView`)**: dải 4 KPI gọn, nút thao tác nhanh (`Xuất CSV`, `Hộp thư`, `+ Tạo hồ sơ`), biểu đồ tương tác chuyển đổi chế độ (`Số từ | Phiên bản`, `Hồ sơ | Yêu cầu | Lĩnh vực`), và hàng đợi tác vụ theo tab (`Yêu cầu | Lỗi hạn chế | Hạn gần nhất | Phiên bản mới`).

![Trang Tổng quan Dashboard quản trị](./ảnh/anh9.png)

- **Yêu cầu KH (`ClientRequestsView`)**: tiếp nhận yêu cầu, xem ghi chú/xác nhận báo giá và chuyển thẳng thành hồ sơ dịch.

![Trang Tiếp nhận yêu cầu khách hàng](./ảnh/anh10.png)

- **Hồ sơ dịch (`DossiersView`)**: CRUD, nhân bản, tìm kiếm toàn văn, lọc nâng cao, cập nhật trạng thái hàng loạt và xuất CSV (đã chống chèn công thức Excel).

![Trang Danh sách và chi tiết hồ sơ dịch thuật](./ảnh/anh11.png)

- **Dịch nhanh (`TranslatorView`)**: dịch nhanh và chuyển thẳng bản dịch sang hồ sơ mới.

![Trang Dịch nhanh trong khu vực quản lý](./ảnh/anh12.png)

- **Ngôn ngữ (`LanguagesView`)**: CRUD danh mục ngôn ngữ chuẩn BCP-47 (`LTR`/`RTL`).

![Trang Quản lý ngôn ngữ](./ảnh/anh13.png)

- **Phân tích (`AnalysisView`)**: tính số từ (hỗ trợ tiếng Việt & CJK), câu, đoạn, độ phức tạp, giờ dịch ước tính, tỷ lệ độ dài, biến `{{var}}` và từ viết tắt chuyên ngành.

![Trang Phân tích ngôn ngữ hồ sơ](./ảnh/anh14.png)

- **Hạn chế (`ConstraintsView`)**: quản lý quy tắc từ cấm, thuật ngữ bắt buộc, độ dài tối đa, bảo toàn biến và công cụ **Kiểm thử nhanh**.

![Trang Quy tắc hạn chế và kiểm thử tuân thủ](./ảnh/anh15.png)

- **Phiên bản (`VersionsView`)**: lưu lịch sử `v1.0`, `v1.1`, `v2.0`, so sánh khác biệt theo dòng (`diff`) và khôi phục bản chính thức.

![Trang Quản lý và so sánh phiên bản dịch](./ảnh/anh16.png)

- **Tài khoản (`UsersView`, chỉ `admin`)**: thống kê số tài khoản, lọc theo vai trò & môi trường sử dụng, tìm kiếm trực tiếp, đổi vai trò ngay trên dòng, xóa tài khoản và dọn nhanh toàn bộ tài khoản dùng thử. Chặn tự hạ quyền / tự xóa tài khoản quản trị đang đăng nhập và không bao giờ trả về mật khẩu mã hóa.

![Trang Quản lý tài khoản dành cho quản trị viên](./ảnh/anh17.png)

- **Tài liệu API (`ApiDocsView`)**: xem toàn bộ endpoint, lược đồ dữ liệu và tải **Postman Collection v2.1**.

![Trang Tài liệu API và Postman Hub](./ảnh/anh18.png)

- **Hồ sơ cá nhân (`ProfileView`)**: cập nhật thông tin cá nhân, đơn vị/môi trường sử dụng và đổi mật khẩu.

![Trang Hồ sơ cá nhân](./ảnh/anh19.png)

### Cài đặt trên điện thoại Android / iOS (`InstallAppButton`)
- Nút **Tải APK** trên thanh đầu trang khách hàng, menu di động và thanh bên quản lý; hỗ trợ tải `.apk` trực tiếp (nếu đã cấu hình) hoặc cài đặt lên màn hình chính Android / iOS.

![Hộp thoại Tải APK và cài đặt ứng dụng](./ảnh/anh20.png)

---

## 4. Cấu trúc mã nguồn

```text
dichhoso/
├─ server.ts                        # Điểm khởi chạy Express + Vite middleware / static SPA
├─ server/
│  ├─ config/database.ts            # Kết nối MongoDB Atlas & fallback JSON cục bộ
│  ├─ controllers/                  # 13 controller tách theo nghiệp vụ (MVC)
│  │  ├─ authController.ts          # Đăng nhập TK/MK, đăng ký mở rộng, quên/đặt lại MK, demo
│  │  ├─ profileController.ts       # Xem/sửa hồ sơ, đổi mật khẩu
│  │  ├─ usersController.ts         # Quản trị tài khoản (admin): liệt kê, đổi vai trò, xóa, dọn demo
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
│  ├─ routes/api.ts                 # Khai báo toàn bộ 62 endpoint /api
│  └─ scripts/seedMongo.ts          # Script nạp dữ liệu mẫu lên MongoDB Atlas
├─ public/
│  ├─ icon.svg                      # Biểu tượng ứng dụng vector
│  ├─ pwa-192x192.png               # Icon PWA 192×192
│  ├─ pwa-512x512.png               # Icon PWA 512×512
│  ├─ pwa-maskable-512x512.png      # Icon Android adaptive/maskable
│  ├─ apple-touch-icon.png          # Icon iOS 180×180
│  └─ downloads/dichhoso.apk        # (Tùy chọn) nơi đặt tệp APK khi phát hành riêng
├─ src/
│  ├─ App.tsx                       # Điều phối Cổng Khách hàng / Quản lý & theme sáng/tối
│  ├─ main.tsx                      # Khởi tạo React & đăng ký Service Worker (PWA)
│  ├─ hooks/usePWAInstall.ts        # Hook xử lý beforeinstallprompt & trạng thái mạng
│  ├─ services/api.ts               # Tầng gọi REST API phía client (token lưu trong RAM)
│  ├─ types/domain.ts               # Kiểu dữ liệu dùng chung ở frontend
│  ├─ components/                   # 8 component: AppShell, AuthScreen, CustomerProfileModal,
│  │                                # DossierDetailDrawer, DossierFormModal, InstallAppButton,
│  │                                # Modal, OfflineIndicator
│  └─ views/                        # 12 màn hình chức năng (CustomerPortal + 11 trang quản lý)
├─ data/dichhoso-db.json            # Tệp dữ liệu cục bộ (khi không dùng MongoDB)
├─ postman/                         # Postman Collection v2.1
├─ ảnh/                             # Thư mục ảnh minh họa README (anh1.png, anh2.png, ...)
├─ .env.example                     # Mẫu biến môi trường (không chứa khóa bí mật)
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
| `users` | Tài khoản khách hàng, biên dịch viên, người duyệt, quản trị viên (`TK`, `SĐT`, `email`, `môi trường sử dụng`, mật khẩu băm `scrypt`) |
| `languages` | Danh mục ngôn ngữ chuẩn BCP-47 (`LTR`/`RTL`, mức độ trang trọng) |
| `dossiers` | Hồ sơ dịch thuật, trạng thái, ưu tiên, hạn hoàn thành, liên kết phiên bản hiện hành |
| `constraints` | Quy tắc hạn chế toàn hệ thống hoặc theo từng hồ sơ |
| `versions` | Các phiên bản bản dịch, ghi chú thay đổi và kết quả kiểm tra vi phạm |
| `analyses` | Kết quả phân tích ngôn ngữ gắn với từng hồ sơ |
| `clientRequests` | Yêu cầu dịch gửi từ Cổng Khách hàng, mã theo dõi, báo giá & phản hồi |

---

## 6. Nhóm RESTful API chính (62 endpoint)

| Nhóm | Tiền tố | Mô tả ngắn |
| :--- | :--- | :--- |
| Hệ thống & tài liệu | `/api/health`, `/api/docs/*` | Kiểm tra trạng thái DB, API contract, tải Postman Collection |
| Cài đặt Android / APK | `/api/app/android-info`, `/api/app/download/android.apk` | Kiểm tra và tải tệp cài đặt `.apk` (nếu đã cấu hình) |
| Công khai & khách hàng | `/api/public/*`, `/api/customer/*` | Danh mục, gửi yêu cầu, tra cứu mã, xem & phản hồi yêu cầu của tôi |
| Dịch nhanh | `/api/translate` | Dịch văn bản qua Gemini API (giới hạn tốc độ) |
| Xác thực & hồ sơ | `/api/auth/*`, `/api/profile/*` | Đăng nhập `TK`/`MK`, đăng ký mở rộng, quên/đặt lại mật khẩu, demo, đổi mật khẩu |
| Tổng quan & xuất file | `/api/dashboard`, `/api/export/csv` | Thống kê KPI/biểu đồ và xuất CSV |
| Quản lý nghiệp vụ | `/api/requests/*`, `/api/dossiers/*`, `/api/languages/*`, `/api/analyses`, `/api/constraints/*`, `/api/versions/*` | Toàn bộ thao tác CRUD, phân tích, kiểm thử hạn chế, diff & khôi phục phiên bản |
| Quản trị tài khoản (`admin`) | `/api/admin/users/*` | Liệt kê, lọc, đổi vai trò, xóa tài khoản và dọn tài khoản dùng thử |

---

## 7. Hướng dẫn cài đặt và chạy trên máy cục bộ

### Bước 1: Cài đặt thư viện
```bash
npm install
```
*(Nếu gặp xung đột peer dependency ở môi trường cũ, dùng `npm install --legacy-peer-deps`.)*

### Bước 2: Cấu hình biến môi trường (tùy chọn)
Sao chép `.env.example` thành `.env` và điền các biến cần thiết (không bao giờ commit tệp `.env` lên Git):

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
- Khóa `GEMINI_API_KEY` chỉ dùng phía server cho tính năng **Dịch nhanh**.
- Không lưu mật khẩu thực trong mã nguồn hoặc file README; cấu hình tài khoản khởi tạo qua `.env` (khi dùng MongoDB) hoặc quản lý trực tiếp trong giao diện.
- Muốn nút **Tải APK** tải thẳng tệp `.apk` riêng, đặt tệp tại `public/downloads/dichhoso.apk` hoặc điền đường dẫn HTTPS vào `APK_DOWNLOAD_URL`.

### Bước 3: Chạy chương trình
```bash
npm run dev
```
Mở trình duyệt tại `http://localhost:3000`.

### Các lệnh npm khác
| Lệnh | Công dụng |
| :--- | :--- |
| `npm run dev` | Chạy môi trường phát triển (`tsx server.ts`, cổng `3000`) |
| `npm run lint` | Kiểm tra kiểu dữ liệu TypeScript (`tsc --noEmit`) |
| `npm run build` | Đóng gói frontend production vào `dist/` |
| `npm run start` | Chạy server production (`node server.ts`) |
| `npm run seed:mongo` | Nạp dữ liệu mẫu lên MongoDB Atlas (yêu cầu đã cấu hình `MONGODB_URI` trong `.env`) |

---

## 8. Tài liệu liên quan

- `DOC.md`: Thiết kế cơ sở dữ liệu chi tiết, API Contract đầy đủ và kịch bản kiểm thử nghiệm thu.
- `postman/DossierTranslate.postman_collection.json`: Bộ Postman Collection v2.1 sẵn sàng import để kiểm thử API.
