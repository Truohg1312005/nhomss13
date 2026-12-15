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
