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
        target: 'http://192.168.20.51:9000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req) => {
            if (req.headers.authorization) {
              proxyReq.setHeader('Authorization', req.headers.authorization);
            }
          });
        },
      },
      '/upload': {
        target: 'http://192.168.20.51:9000',
        changeOrigin: true,
      },
      '/gateway': {
        target: 'http://localhost:3002',
        changeOrigin: true,
      },
      '/bo-sscm-service': {
        target: 'http://main.ksmartpia.kr:8001',
        changeOrigin: true,
      },
    },
  },

})
