import { createProxyMiddleware } from 'http-proxy-middleware';
import type { Plugin } from 'vite';

/** POST 요청도 처리하는 /gateway 프록시 */
export default function gatewayProxy(): Plugin {
  return {
    name: 'gateway-proxy',
    enforce: 'pre',
    configureServer(server) {
      // 모든 요청 로그 (디버깅)
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/gateway')) {
          console.log('[Vite] /gateway 요청:', req.method, req.url);
        }
        next();
      });
      server.middlewares.use(
        '/gateway',
        createProxyMiddleware({
          target: 'http://localhost:3002',
          changeOrigin: true,
          // Connect가 /gateway를 제거하므로 /sis-api-op/... → /gateway/sis-api-op/... 복원
          pathRewrite: { '^/': '/gateway/' },
          onProxyReq: () => console.log('[Vite→프록시] 전달됨'),
          onError: (err, req, res) => console.error('[Vite→프록시] 에러:', err.message),
        })
      );
    },
  };
}
