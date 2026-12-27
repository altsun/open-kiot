// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-01 11:35 PM Johnny Chu - Chu Hoàng Anh] P1-4 — web dev 127.0.0.1:5180, /api chuyển sang API :8130 (cùng gốc ⇒ không CORS).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P3-2 — cổng đổi được bằng biến môi trường: nhiều bản làm việc chạy cạnh nhau trên một máy
  server: { host: '127.0.0.1', port: Number(process.env.KIOT_WEB_PORT ?? 5180), strictPort: true, proxy: { '/api': process.env.KIOT_API_ORIGIN ?? 'http://127.0.0.1:8130' } },
});
