# DịchHồSơ — Hệ thống quản lý công ty & hồ sơ dịch thuật

- **Họ và tên:** Nguyễn Thành Long
- **Lớp:** CĐ-CNTT18B
- **MSSV:** CĐ-CNTT18B17
- **Môn học:** NodeJS và Lập trình di động (React Native)
- **Hình thức:** Bài tập dự án cuối môn — một sản phẩm gồm website, ứng dụng Android và backend dùng chung

---

## 1. Giới thiệu

DịchHồSơ là hệ thống hỗ trợ quản lý công ty dịch thuật, từ khâu tiếp nhận yêu cầu của khách hàng, lập báo giá, quản lý hồ sơ dịch và phiên bản bản dịch, đến thu chi và bàn giao. Sản phẩm gồm:

- **Website** (HTML/CSS/JavaScript, React + Vite): cổng khách hàng và không gian quản lý.
- **Ứng dụng Android** (React Native, Expo): đăng nhập bằng cùng tài khoản, thao tác hồ sơ và yêu cầu trên điện thoại.
- **Backend** (Node.js, Express, MVC): RESTful API dùng chung cho cả website và Android, lưu dữ liệu ở MongoDB (có thể chạy bằng tệp JSON cục bộ khi chưa cấu hình MongoDB).

## 2. Liên kết

| Hạng mục | Liên kết |
| :--- | :--- |
| Website | https://quanglydichthuat.onrender.com |
| RESTful API (gốc) | https://quanglydichthuat.onrender.com/api |
| Kiểm tra sức khỏe máy chủ | https://quanglydichthuat.onrender.com/api/health |
| Tài liệu API (Postman collection) | https://quanglydichthuat.onrender.com/api/docs/postman |
| Ứng dụng Android (APK) | [LINK TẢI APK] |
| Mã nguồn GitHub | https://github.com/[TÀI KHOẢN]/FinalExam |
| Video demo | [LINK VIDEO] |

> Máy chủ đặt trên gói miễn phí của Render nên có thể mất khoảng 30–60 giây để khởi động lại sau một thời gian không có truy cập. Hãy mở liên kết `/api/health` trước khi sử dụng hoặc demo.

## 3. Chức năng chính

**Website — Cổng khách hàng (công khai):** xem danh mục dịch vụ, gửi yêu cầu dịch, ước tính chi phí và thời gian, tra cứu tiến độ theo mã yêu cầu, và xem yêu cầu của mình sau khi đăng nhập.

**Website — Quản lý (đăng nhập):**
- Tổng quan (dashboard) với các chỉ số và thống kê.
- Quản lý hồ sơ dịch: tạo, sửa, xóa, nhân bản, tìm kiếm và lọc theo trạng thái, ưu tiên, lĩnh vực, ngôn ngữ.
- Quản lý phiên bản bản dịch: so sánh, khôi phục.
- Quy tắc hạn chế và phân tích ngôn ngữ cho bản dịch.
- Khách hàng (CRM), yêu cầu khách hàng, báo giá, thu chi và công nợ, bàn giao hồ sơ.
- Kanban, lịch công việc, khiếu nại, cộng tác viên, nhật ký thao tác, cài đặt hệ thống.
- Quản trị tài khoản và phân quyền theo vai trò (admin, translator, customer).

**Ứng dụng Android:**
- 7 màn hình: Đăng nhập, Tổng quan, Danh sách hồ sơ, Chi tiết hồ sơ, Tạo/sửa hồ sơ, Yêu cầu, Cá nhân.
- Đăng nhập bằng tài khoản dùng chung với website; token được lưu bằng `expo-secure-store`.
- Tạo, sửa, đổi trạng thái và xóa hồ sơ thông qua API.
- Xử lý trạng thái đang tải, danh sách rỗng, lỗi mạng và thông báo thành công/thất bại.
- Tính năng thiết bị: chọn/chụp ảnh tài liệu (`expo-image-picker`), thông báo cục bộ nhắc hạn (`expo-notifications`), kiểm tra kết nối mạng (`expo-network`).

## 4. Kiến trúc hệ thống

```text
┌──────────────────────┐          ┌──────────────────────────┐
│  Website (React)     │          │  Android (React Native)  │
│  Cổng KH + Quản lý   │          │  Expo, 7 màn hình        │
└──────────┬───────────┘          └────────────┬─────────────┘
           │   RESTful API (JSON, Bearer Token, HTTPS)     │
           └───────────────────┬────────────────────────────┘
                               ▼
              ┌──────────────────────────────────┐
              │  Backend (Node.js + Express)     │
              │  routes → controllers → models   │
              │  middleware: xác thực, phân quyền│
              └────────────────┬─────────────────┘
                               ▼
              ┌──────────────────────────────────┐
              │  MongoDB Atlas (MONGODB_URI)     │
              │  (dự phòng: data/*.json cục bộ)  │
              └──────────────────────────────────┘
```

Website và Android gọi cùng một backend và cùng một cơ sở dữ liệu. Ứng dụng Android không kết nối trực tiếp tới MongoDB.

## 5. Công nghệ sử dụng

| Thành phần | Công nghệ |
| :--- | :--- |
| Backend | Node.js, Express 4, TypeScript (tsx), Zod (kiểm tra đầu vào) |
| Cơ sở dữ liệu | MongoDB (driver `mongodb`), tệp JSON cục bộ khi không cấu hình MongoDB |
| Website | React 19, Vite 8, Tailwind CSS 4, Recharts, PWA |
| Android | React Native 0.76, Expo SDK 52, React Navigation, Axios |
| Xác thực | Bearer token, mật khẩu băm bằng scrypt kèm salt |
| Kiểm thử | Postman collection, Newman, GitHub Actions |

## 6. Cấu trúc thư mục

```text
FinalExam/
├── README.md              # Tài liệu này
├── DOC.md                 # Thiết kế CSDL, API Contract, kịch bản nghiệm thu
├── backend/               # Backend Node.js/Express + giao diện website
│   ├── server.ts          # Điểm khởi chạy
│   ├── server/
│   │   ├── config/        # Kết nối cơ sở dữ liệu
│   │   ├── routes/        # Định nghĩa API
│   │   ├── controllers/   # Xử lý nghiệp vụ
│   │   ├── models/        # Kiểu dữ liệu, dữ liệu mẫu
│   │   └── middleware/    # Xác thực, phân quyền, xử lý lỗi
│   ├── src/               # Mã nguồn website (React)
│   ├── postman/           # Postman collection
│   ├── public/            # Tài nguyên tĩnh, tệp APK (nếu tải lên trực tiếp)
│   └── .env.example       # Mẫu biến môi trường
├── mobile/                # Ứng dụng Android (Expo)
│   ├── App.tsx
│   ├── src/               # components, screens, services, config
│   └── eas.json           # Cấu hình build APK
└── ảnh/                   # Ảnh minh họa cho README
```

## 7. Hướng dẫn cài đặt và chạy

### 7.1. Backend và website

```bash
cd backend
npm install
cp .env.example .env        # Điền các biến cần thiết (xem bảng dưới)
npm run dev                 # Chạy tại http://localhost:3000
```

Các lệnh khác: `npm run build` (đóng gói production), `npm run start` (chạy production), `npm run lint` (kiểm tra TypeScript), `npm run seed:mongo` (nạp dữ liệu mẫu lên MongoDB).

| Biến môi trường | Ý nghĩa |
| :--- | :--- |
| `MONGODB_URI` | Chuỗi kết nối MongoDB Atlas. Để trống sẽ dùng tệp `data/dichhoso-db.json` |
| `MONGODB_DB_NAME` | Tên cơ sở dữ liệu (mặc định `quanlydichthuat`) |
| `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Tài khoản quản trị ban đầu |
| `CUSTOMER_USERNAME`, `CUSTOMER_EMAIL`, `CUSTOMER_PASSWORD` | Tài khoản khách hàng ban đầu |
| `APK_DOWNLOAD_URL` | Liên kết HTTPS tới tệp APK (nếu không tải lên trực tiếp) |
| `GEMINI_API_KEY` | Khóa API cho tính năng Dịch nhanh (tùy chọn, chỉ dùng phía server) |

Không commit tệp `.env` và không ghi mật khẩu thực vào mã nguồn.

### 7.2. Ứng dụng Android

Yêu cầu: Node.js, ứng dụng **Expo Go** trên điện thoại Android (để chạy thử).

```bash
cd mobile
npm install
npx expo start             # Quét mã QR bằng Expo Go
```

Để trỏ app tới backend chạy cục bộ, bấm **"Cấu hình địa chỉ máy chủ API"** trên màn hình đăng nhập và nhập `http://<IP-máy-tính>:3000`. Mặc định app dùng `https://quanglydichthuat.onrender.com`.

**Build file APK:**

```bash
npm install -g eas-cli
eas login
eas build -p android --profile preview
```

Tải file `.apk` từ kết quả build, cài trực tiếp trên điện thoại. Có thể đăng nhập tài khoản admin trên website, vào **Cài đặt hệ thống → Tệp cài đặt Android (.APK)** để tải file lên, khi đó nút tải APK trên website sẽ hoạt động.

## 8. Tài khoản trình diễn

Dữ liệu trong hệ thống là dữ liệu giả lập, dùng cho mục đích trình diễn.

| Vai trò | Tên đăng nhập | Mật khẩu |
| :--- | :--- | :--- |
| Quản trị (admin) | admin1234 | [MẬT KHẨU ADMIN] |
| Khách hàng (customer) | khach1234 | [MẬT KHẨU KHÁCH] |

Tài khoản dùng chung cho website và Android. Tài khoản admin có toàn quyền, còn khách hàng chỉ xem được yêu cầu của mình.

## 9. Kiểm thử API

Postman collection nằm tại `backend/postman/DossierTranslate.postman_collection.json`, gồm 99 request và 102 kiểm tra cho 16 nhóm chức năng (bao gồm các trường hợp 401, 403, 404).

Chạy trên máy chủ đang hoạt động:

```bash
npx newman run backend/postman/DossierTranslate.postman_collection.json --env-var "baseUrl=https://quanglydichthuat.onrender.com"
```

Kết quả gần nhất: 99/99 request đạt, 102/102 kiểm tra đạt, thời gian phản hồi trung bình khoảng 318ms.

Mỗi lần push lên nhánh `main`, GitHub Actions (`.github/workflows/postman-api-test.yml`) tự động chạy bộ kiểm thử này.

## 10. Ảnh minh chứng

Ảnh chụp các màn hình chính được lưu trong thư mục `ảnh/`:

- `ảnh/web-dashboard.png`: Tổng quan trên website
- `ảnh/web-dossiers.png`: Danh sách hồ sơ dịch
- `ảnh/web-cong-khach-hang.png`: Cổng khách hàng
- `ảnh/android-login.png`: Màn hình đăng nhập trên Android
- `ảnh/android-dossiers.png`: Danh sách hồ sơ trên Android
- `ảnh/android-offline.png`: Thông báo mất kết nối mạng
- `ảnh/postman-result.png`: Kết quả chạy Postman

## 11. Tài liệu liên quan

- `DOC.md`: thiết kế cơ sở dữ liệu chi tiết, API Contract, và kịch bản nghiệm thu 6 tình huống tích hợp giữa website và Android.
- `mobile/README.md`: hướng dẫn riêng cho ứng dụng Android.

---

**MỘT SINH VIÊN – MỘT HỆ THỐNG – HAI NỀN TẢNG**
