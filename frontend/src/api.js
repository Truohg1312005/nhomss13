import axios from "axios";

const KEY = "hrlms_auth";

export function loadAuth() {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
export function saveAuth(auth) {
  localStorage.setItem(KEY, JSON.stringify(auth));
}
export function clearAuth() {
  localStorage.removeItem(KEY);
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "", // cùng domain với trang web (Vercel); khi chạy thử, Vite chuyển /api sang cổng 3000
});

// Gắn token vào mọi yêu cầu
api.interceptors.request.use((cfg) => {
  const auth = loadAuth();
  if (auth?.token) cfg.headers.Authorization = `Bearer ${auth.token}`;
  return cfg;
});

// Token hết hạn hoặc không hợp lệ: về màn hình đăng nhập
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err.config?.url || "";
    if (err.response?.status === 401 && !url.includes("/api/auth/login")) {
      clearAuth();
      window.location.href = "/login?expired=1";
    }
    return Promise.reject(err);
  }
);

// Lấy nội dung thông báo lỗi từ phản hồi của backend
export function errorMessage(err, fallback = "Có lỗi xảy ra, vui lòng thử lại") {
  if (err?.response?.data?.message) return err.response.data.message;
  if (!err?.response) return "Không kết nối được máy chủ, vui lòng kiểm tra backend đã chạy chưa";
  return fallback;
}
