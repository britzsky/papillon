import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      output: {
        // pdf.js 워커(.mjs)를 .js로 내보낸다. nginx 기본 mime.types에 mjs가 없어
        // application/octet-stream으로 내려가면 브라우저가 모듈 워커를 거부한다.
        assetFileNames: (asset) =>
          (asset.names ?? []).some((name) => name.endsWith('.mjs'))
            ? 'assets/[name]-[hash].js'
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
})
