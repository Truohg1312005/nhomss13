import { createContext, useContext, useState } from "react";
import { api, loadAuth, saveAuth, clearAuth } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(loadAuth());

  // Lưu token và thông tin người dùng sau khi đăng nhập hoặc đổi mật khẩu
  const apply = (data) => {
    const next = { token: data.token, user: data.user };
    saveAuth(next);
    setAuth(next);
  };

  const login = async (username, password) => {
    const { data } = await api.post("/api/auth/login", { username, password });
    apply(data);
    return data.user;
  };

  const logout = () => {
    clearAuth();
    setAuth(null);
  };

  return (
    <AuthContext.Provider value={{ user: auth?.user ?? null, login, logout, apply }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
