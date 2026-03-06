import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/cms/',
  build: {
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,  //배포시 console.log 제거
        drop_debugger: true,
      },
    },
  },
  server: {
    proxy: {
      '/api': {
        // cms-test: target을 cms-test 서버 URL로 변경 가능
        target: 'http://192.168.20.51:9000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req) => {
            // Authorization 헤더 전달 확인 (디버깅)
            if (req.headers.authorization) {
              proxyReq.setHeader('Authorization', req.headers.authorization);
            }
          });
        },
      },
      '/gateway': {
        target: 'http://localhost:3002',
        changeOrigin: true,
      },
    },
    // 모든 요청을 index.html로 리다이렉트하여 React Router가 처리하도록 함
    fallback: true,
  },

})
