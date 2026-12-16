# HRLMS bản Vercel – Hệ thống quản lý nhân sự và nghỉ phép

Giao diện giữ nguyên (React + Vite + Ant Design). Phần backend viết lại bằng Node.js chạy dạng serverless function của Vercel, dữ liệu lưu trên PostgreSQL online (Neon hoặc Supabase, miễn phí).

## Cấu trúc

| Thư mục / file | Nội dung |
|---|---|
| `frontend/` | Giao diện React |
| `api/[...path].js` | Điểm vào của Vercel, mọi đường dẫn `/api/...` đều đi qua đây |
| `lib/routes/` | Các chức năng API (đăng nhập, tài khoản, nhân viên, đơn nghỉ...) |
| `lib/schema.sql`, `lib/seed.js` | 14 bảng và dữ liệu mẫu, tự tạo ở lần gọi đầu tiên |
| `vercel.json` | Cấu hình build + chuyển hướng trang |

## Triển khai lên Vercel

1. Tạo database miễn phí tại https://neon.tech (hoặc Supabase), sao chép chuỗi kết nối `postgresql://...`.
2. Đẩy thư mục này lên một repo GitHub.
3. Vào https://vercel.com → Add New → Project → chọn repo. Để nguyên Root Directory (thư mục gốc), không cần chỉnh Build Settings.
4. Mục Environment Variables thêm `DATABASE_URL` = chuỗi kết nối ở bước 1, rồi Deploy.
5. Mở trang web, đăng nhập. Lần đầu hệ thống tự tạo bảng và nạp dữ liệu mẫu (mất vài giây).

## Chạy thử trên máy

```
npm install
cd frontend && npm install && cd ..
copy .env.example .env      (rồi điền DATABASE_URL)
npm run dev                 (API tại cổng 3000)
npm run dev:web             (mở terminal khác, giao diện tại http://localhost:5173)
```

## Tài khoản mẫu (mật khẩu chung `Test@1234`)

| Tên đăng nhập | Vai trò | Ghi chú |
|---|---|---|
| `admin01` | Quản trị | Lần đầu dùng mật khẩu tạm `Tam@12345`, hệ thống buộc đổi |
| `admin02` | Quản trị | |
| `ql.cuong`, `ql.dung` | Quản lý | Phụ trách phòng Kỹ thuật, Kinh doanh |
| `nv.em`, `nv.phuong`, `nv.giang`, `nv.ha` | Nhân viên | |

Muốn xóa sạch dữ liệu để nạp lại: xóa các bảng trong database (hoặc tạo database mới), lần gọi API kế tiếp sẽ tự tạo lại.

## Đợt 15: Quên mật khẩu, 2FA, làm thêm giờ

- **Quên mật khẩu** (`/quen-mat-khau`): không có email service thì hệ thống báo cho quản trị viên để "Cấp MK tạm". Có `RESEND_API_KEY` thì gửi liên kết đặt lại (hiệu lực 30 phút) qua email.
- **Xác thực hai lớp** (`/bao-mat`): TOTP (Google/Microsoft Authenticator), có 8 mã dự phòng; Quản trị có thể tắt 2FA của người khác ở mục Tài khoản.
- **Giới hạn số lần gọi**: đăng nhập, mã 2FA, quên mật khẩu (lưu trong database).
- **Làm thêm giờ, nghỉ bù**: nhân viên đăng ký (4–12 giờ), quản lý trực tiếp/quản trị duyệt; mỗi 4 giờ = 0,5 ngày cộng vào loại nghỉ "Nghỉ bù".

## Đợt 16: Chấm công

- **Chấm công của tôi** (`/cham-cong-cua-toi`): nhân viên bấm Vào ca / Ra ca, giờ do máy chủ ghi.
- **Tổng hợp công tháng** (`/tong-hop-cong`, Quản lý và Quản trị): công thực tế, nghỉ phép, vắng, đi muộn, về sớm, thiếu giờ ra; xác nhận hoặc sửa ngày bất thường; xuất Excel; Quản trị chốt hoặc mở khóa tháng.
- **Nhập từ Excel/CSV** (Quản lý chấm công, Quản trị): cột Mã NV, Ngày, Giờ vào, Giờ ra (hoặc một cột Giờ), có xem trước lỗi trước khi nhập.
