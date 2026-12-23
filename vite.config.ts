import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Ổ Windows gắn vào WSL (/mnt/...) không báo khi file thay đổi, nên phải quét định kỳ.
const needsPolling = Boolean(process.env.WSL_DISTRO_NAME) && process.cwd().startsWith('/mnt/');

export default defineConfig({
  // Đường dẫn tương đối để deploy được cả ở thư mục con (ví dụ GitHub Pages).
  base: './',
  plugins: [react(), tailwindcss()],
  server: { watch: { usePolling: needsPolling, interval: 300 } },
});
