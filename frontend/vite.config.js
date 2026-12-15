import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { "/api": "http://localhost:3000" } },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // Tách thư viện lớn để trình duyệt tải song song và lưu cache
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          antd: ["antd", "@ant-design/icons"],
          vendor: ["axios", "dayjs"],
        },
      },
    },
  },
});
