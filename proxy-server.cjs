/**
 * 로그인 API 프록시 (CORS 회피)
 * 실행: node proxy-server.cjs  또는  npm run proxy
 * 포트: 3002
 */
const http = require('http');
const https = require('https');

const TARGET = 'http://main.ksmartpia.kr:3001';
const PORT = 3002;

const server = http.createServer((req, res) => {
  // 디버그: 수신 경로 확인
  console.log('[프록시] 수신:', req.method, req.url, req.headers.authorization ? '(토큰 있음)' : '(토큰 없음)');

  if (!req.url?.startsWith('/gateway/')) {
    console.log('[프록시] 404: 경로가 /gateway/로 시작하지 않음');
    res.writeHead(404);
    res.end();
    return;
  }

  const targetUrl = TARGET + req.url;
  console.log('[프록시] 전달 →', targetUrl);
  const url = new URL(targetUrl);
  const isHttps = url.protocol === 'https:';
  const lib = isHttps ? https : http;
  const hasBody = ['POST', 'PUT', 'PATCH'].includes(req.method);

  const doProxy = (body) => {
    const options = {
      hostname: url.hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: url.pathname + url.search,
      method: req.method,
      headers: {
        'Content-Type': req.headers['content-type'] || 'application/json',
        ...(req.headers.authorization && { Authorization: req.headers.authorization }),
      },
    };
    if (body?.length) {
      options.headers['Content-Length'] = body.length;
    }

    const proxyReq = lib.request(options, (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    });

    proxyReq.on('error', (err) => {
      console.error('[프록시 에러]', err.message);
      res.writeHead(502);
      res.end(JSON.stringify({ error: err.message }));
    });

    if (body?.length) {
      proxyReq.write(body);
    }
    proxyReq.end();
  };

  if (hasBody) {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => doProxy(Buffer.concat(chunks)));
  } else {
    doProxy(null);
  }
});

server.listen(PORT, () => {
  console.log(`프록시 서버: http://localhost:${PORT}/gateway/ → ${TARGET}/gateway/`);
});
