import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'web',
  // 可以从任意路径下的静态目录提供服务
  base: './',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
});
