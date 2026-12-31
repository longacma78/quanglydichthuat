# Tài liệu kỹ thuật — DịchHồSơ

## 1. Thiết kế cơ sở dữ liệu (6 Collections)

Mọi bản ghi nghiệp vụ đều gắn trường `ownerId` để đảm bảo cô lập dữ liệu giữa các tài khoản.

| Collection | Mục đích | Trường chính |
| --- | --- | --- |
| `users` | Tài khoản người dùng | `id`, `email`, `fullName`, `role`, `title`, `organization`, `passwordHash`, `passwordSalt` |
| `languages` | Danh mục ngôn ngữ | `id`, `ownerId`, `code` (BCP-47), `name`, `nativeName`, `direction`, `defaultFormality`, `scriptNote` |
| `dossiers` | Hồ sơ cần dịch | `id`, `ownerId`, `code`, `title`, `domain`, `sourceLangId`, `targetLangId`, `sourceText`, `status`, `priority`, `deadline`, `activeVersionId` |
| `constraints` | Quy tắc hạn chế | `id`, `ownerId`, `dossierId` (`null` = toàn cục), `title`, `type`, `severity`, `value`, `isActive` |
| `versions` | Phiên bản dịch | `id`, `ownerId`, `dossierId`, `versionNumber`, `major`, `minor`, `translatedText`, `changeNote`, `status`, `compliancePassed`, `violations` |
| `analyses` | Kết quả phân tích | `id`, `ownerId`, `dossierId`, `versionId`, `sourceWordCount`, `sourceSentenceCount`, `complexityLevel`, `estimatedHours`, `lengthRatio`, `terminologyNotes` |

## 2. API Contract (RESTful JSON)

Mọi endpoint được bảo vệ yêu cầu header:
```http
Authorization: Bearer <token>
```

Định dạng lỗi thống nhất:
```json
{
  "success": false,
  "code": "ERROR_CODE",
  "message": "Thông báo lỗi tiếng Việt rõ ràng"
}
```

### Xác thực & Hồ sơ cá nhân
- `POST /api/auth/register` — Đăng ký tài khoản (hash `scrypt` + salt ngẫu nhiên 16 byte).
- `POST /api/auth/login` — Đăng nhập, trả `{ token, user }`.
- `POST /api/auth/demo` — Tạo không gian dùng thử cô lập kèm dữ liệu mẫu.
- `POST /api/auth/logout` — Thu hồi token phía máy chủ.
- `GET /api/auth/me` — Kiểm tra phiên hiện tại.
- `GET /api/profile` — Xem hồ sơ cá nhân kèm thống kê.
- `PUT /api/profile` — Cập nhật thông tin hồ sơ.
- `PUT /api/profile/password` — Đổi mật khẩu.

### Dashboard & Xuất dữ liệu
- `GET /api/dashboard` — KPI tổng hợp, biểu đồ theo trạng thái/lĩnh vực/cặp ngôn ngữ, hạn sắp tới.
- `GET /api/export/csv` — Xuất danh sách hồ sơ ra CSV (an toàn trước formula injection).
- `GET /api/docs/contract` — Trả lược đồ CSDL và danh sách endpoint JSON.
- `GET /api/docs/postman` — Tải Postman Collection v2.1 JSON.

### Ngôn ngữ
- `GET /api/languages` — Danh sách (hỗ trợ `?search=&direction=&formality=`).
- `POST /api/languages` — Thêm ngôn ngữ mới.
- `GET /api/languages/:id` — Chi tiết ngôn ngữ.
- `PUT /api/languages/:id` — Cập nhật ngôn ngữ.
- `DELETE /api/languages/:id` — Xóa ngôn ngữ (chặn nếu đang gắn hồ sơ → `409`).

### Hồ sơ cần dịch & Phân tích
- `GET /api/dossiers` — Danh sách (`?search=&status=&priority=&domain=&sourceLangId=&targetLangId=&sort=&page=&limit=`).
- `POST /api/dossiers` — Tạo hồ sơ mới và tự động chạy phân tích ban đầu.
- `GET /api/dossiers/:id` — Chi tiết hồ sơ kèm ngôn ngữ, phân tích, hạn chế và lịch sử phiên bản.
- `PUT /api/dossiers/:id` — Cập nhật hồ sơ (tự đánh giá lại phiên bản khi sửa `sourceText`).
- `DELETE /api/dossiers/:id` — Xóa hồ sơ và dữ liệu liên quan.
- `GET /api/analyses` — Danh sách tóm tắt phân tích toàn bộ hồ sơ.
- `GET /api/dossiers/:id/analysis` — Lịch sử phân tích của một hồ sơ.
- `POST /api/dossiers/:id/analyze` — Chạy lại phân tích văn bản và kiểm tra hạn chế.

### Hạn chế dịch thuật
- `GET /api/constraints` — Danh sách quy tắc (`?search=&type=&severity=&scope=&dossierId=`).
- `POST /api/constraints` — Tạo quy tắc và đánh giá lại các bản dịch chịu ảnh hưởng.
- `GET /api/constraints/:id` — Chi tiết quy tắc.
- `PUT /api/constraints/:id` — Cập nhật quy tắc.
- `DELETE /api/constraints/:id` — Xóa quy tắc.
- `POST /api/constraints/test` — Kiểm thử nhanh văn bản dịch với toàn bộ quy tắc đang bật.

### Phiên bản dịch
- `GET /api/versions` — Danh sách phiên bản (`?dossierId=&status=&search=`).
- `POST /api/dossiers/:id/versions` — Tạo phiên bản mới (`bumpType`: `minor` / `major`).
- `GET /api/versions/compare?baseId=...&targetId=...` — So sánh diff theo dòng.
- `GET /api/versions/:id` — Chi tiết phiên bản.
- `PUT /api/versions/:id` — Chỉnh sửa nội dung / duyệt trạng thái.
- `DELETE /api/versions/:id` — Xóa phiên bản.
- `POST /api/versions/:id/restore` — Đặt làm phiên bản chính thức của hồ sơ.

## 3. Kịch bản kiểm thử nghiệm thu

1. **Đăng nhập trên web & ứng dụng di động**: Cùng gọi `POST /api/auth/login`, dùng Bearer token trên các request tiếp theo.
2. **Thêm dữ liệu trên web → di động nhận ngay**: Tạo hồ sơ tại `POST /api/dossiers`, di động gọi `GET /api/dossiers` sẽ nhận đúng bản ghi mới.
3. **Sửa/xóa trên di động → web cập nhật**: Gọi `PUT/DELETE /api/dossiers/:id`, tải lại danh sách web sẽ phản ánh tức thì.
4. **Dữ liệu thiếu hoặc ID sai**: Backend kiểm tra qua Zod trả `400 Bad Request` kèm thông báo cụ thể; ID không tồn tại trả `404 Not Found`.
5. **Truy cập trái phép tài khoản khác**: Backend kiểm tra `ownerId` trên mọi thao tác, trả `403 Forbidden`.
6. **Thiếu/sai token**: Trả `401 Unauthorized` với mã `UNAUTHORIZED` / `INVALID_TOKEN`.
