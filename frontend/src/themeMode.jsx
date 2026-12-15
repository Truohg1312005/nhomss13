import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { ConfigProvider } from "antd";
import viVN from "antd/locale/vi_VN";
import { darkTheme, lightTheme } from "./theme.js";

const KEY = "hrlms-theme";
const Ctx = createContext({ dark: false, toggle: () => {} });
export const useThemeMode = () => useContext(Ctx);

function readSaved() {
  try {
    const v = localStorage.getItem(KEY);
    if (v) return v === "dark";
  } catch { /* trình duyệt chặn lưu trữ: bỏ qua */ }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

// Bọc toàn ứng dụng: nhớ chế độ sáng/tối và áp dụng cho Ant Design và CSS chung
export function ThemeModeProvider({ children }) {
  const [dark, setDark] = useState(readSaved);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try { localStorage.setItem(KEY, dark ? "dark" : "light"); } catch { /* bỏ qua */ }
  }, [dark]);

  const value = useMemo(() => ({ dark, toggle: () => setDark((d) => !d) }), [dark]);
  return (
    <Ctx.Provider value={value}>
      <ConfigProvider locale={viVN} theme={dark ? darkTheme : lightTheme}>{children}</ConfigProvider>
    </Ctx.Provider>
  );
}
