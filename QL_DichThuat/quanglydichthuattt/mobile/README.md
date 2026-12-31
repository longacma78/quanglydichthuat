# DịchHồSơ Mobile — React Native (Expo)

Ứng dụng Android kết nối trực tiếp tới cùng backend REST API của Website (`https://quanglydichthuat.onrender.com`). Không kết nối trực tiếp MongoDB.

## Tính năng đáp ứng môn Lập trình di động
- **7 màn hình đầy đủ + điều hướng Stack & Bottom Tabs:** `LoginScreen`, `DashboardScreen`, `DossiersScreen`, `DossierDetailScreen`, `DossierFormScreen`, `RequestsScreen`, `ProfileScreen`.
- **Phân quyền thông minh theo vai trò:** `customer` chỉ xem **Yêu cầu của tôi** và **Cá nhân**; `translator` / `reviewer` / `admin` quản lý toàn bộ KPI và CRUD hồ sơ.
- **Lưu token an toàn:** dùng `expo-secure-store`.
- **Đầy đủ 4 trạng thái UI:** đang tải, dữ liệu rỗng, lỗi mạng (`OfflineBanner` + `ErrorRetryView` không văng app), thông báo thành công/thất bại.
- **3 tính năng thiết bị Android tích hợp thật:**
  1. **Thông báo cục bộ (`expo-notifications`)** — đặt lịch nhắc hạn hồ sơ.
  2. **Camera & Thư viện ảnh (`expo-image-picker`)** — chụp/chọn ảnh tài liệu tham chiếu.
  3. **Kiểm tra mạng (`expo-network`)** — tự cảnh báo khi tắt Wi-Fi/4G.

## 1. Chạy thử trên điện thoại bằng Expo Go (Windows)
```powershell
cd mobile
npm install
npx expo start
```
Mở app **Expo Go** trên điện thoại Android và quét mã QR hiện trên Terminal.

*(Khi muốn test với backend chạy local thay vì Render, bấm dòng **"Cấu hình địa chỉ máy chủ API"** trên màn hình đăng nhập và nhập `http://<IP-máy-tính>:3000`.)*

## 2. Build file `.APK` thật bằng EAS Build
```powershell
npm install -g eas-cli
eas login
eas build -p android --profile preview
```
Sau khi EAS build xong, tải file `.apk` về điện thoại để cài trực tiếp **hoặc** đăng nhập tài khoản `admin` trên Website → **Cài đặt hệ thống → Tệp cài đặt Android (.APK)** để gắn file tải trực tiếp trên web.

## 3. Kiểm thử nhanh 6 kịch bản nghiệm thu
1. Đăng nhập cùng tài khoản trên Website và Android.
2. Tạo hồ sơ trên Website → kéo làm mới tab **Hồ sơ** trên Android.
3. Đổi trạng thái / sửa / xóa hồ sơ trên Android → tải lại Website thấy cập nhật.
4. Gửi dữ liệu thiếu/sai → app hiển thị hộp thoại lỗi rõ ràng từ backend.
5. Truy cập dữ liệu tài khoản khác → backend chặn `403`.
6. Tắt Wi-Fi/4G trên Android → hiện thanh đỏ **`Không có kết nối mạng`**, app không bị thoát đột ngột.
