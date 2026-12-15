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

// Token hết hạn: về màn hình đăng nhập. Lỗi mạng/máy chủ vừa "thức dậy": tự thử lại yêu cầu đọc (GET) tối đa 2 lần
api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const cfg = err.config;
    const url = cfg?.url || "";
    if (err.response?.status === 401 && !url.includes("/api/auth/login")) {
      clearAuth();
      window.location.href = "/login?expired=1";
      return Promise.reject(err);
    }
    const transient = !err.response || [502, 503, 504].includes(err.response.status);
    if (cfg && cfg.method === "get" && transient && (cfg.__retry ?? 0) < 2) {
      cfg.__retry = (cfg.__retry ?? 0) + 1;
      await new Promise((r) => setTimeout(r, 1200 * cfg.__retry));
      return api.request(cfg);
    }
    return Promise.reject(err);
  }
);

// Tải tệp Excel từ API; lỗi trả về dạng blob thì đọc nội dung ra chữ
export async function downloadFile(url, params, fileName) {
  try {
    const res = await api.get(url, { params, responseType: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(res.data);
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(a.href);
    return null;
  } catch (err) {
    const d = err?.response?.data;
    if (d instanceof Blob) {
      try { return JSON.parse(await d.text()).message; } catch { /* bỏ qua */ }
    }
    return errorMessage(err);
  }
}

// Lấy nội dung thông báo lỗi từ phản hồi của backend
export function errorMessage(err, fallback = "Có lỗi xảy ra, vui lòng thử lại") {
  if (err?.response?.data?.message) return err.response.data.message;
  if (!err?.response) return "Không kết nối được máy chủ, vui lòng kiểm tra mạng và thử lại";
  return fallback;
}
