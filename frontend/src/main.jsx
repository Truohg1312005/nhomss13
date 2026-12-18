import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { message } from "antd";
import "antd/dist/reset.css";
import "./styles.css";
import App from "./App.jsx";
import { AuthProvider } from "./auth.jsx";
import { ThemeModeProvider } from "./themeMode.jsx";

// Thông báo nổi (toast): góc phải trên, tối đa 3 cái, tự tắt sau 3 giây (không nhận chuột để không bị giữ lại khi con trỏ đang ở đó)
message.config({ top: 76, duration: 3, maxCount: 3 });

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeModeProvider>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </ThemeModeProvider>
  </React.StrictMode>
);
