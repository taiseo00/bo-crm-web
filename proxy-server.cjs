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
  if (req.method !== 'POST' || !req.url.startsWith('/gateway/')) {
    res.writeHead(404);
    res.end();
    return;
  }

  const targetUrl = TARGET + req.url;
  const url = new URL(targetUrl);
  const isHttps = url.protocol === 'https:';
  const lib = isHttps ? https : http;

  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    const options = {
      hostname: url.hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: url.pathname + url.search,
      method: 'POST',
      headers: {
        'Content-Type': req.headers['content-type'] || 'application/json',
        'Content-Length': body.length,
      },
    };

    const proxyReq = lib.request(options, (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    });

    proxyReq.on('error', (err) => {
      console.error('[프록시 에러]', err.message);
      res.writeHead(502);
      res.end(JSON.stringify({ error: err.message }));
    });

    proxyReq.write(body);
    proxyReq.end();
  });
});

server.listen(PORT, () => {
  console.log(`프록시 서버: http://localhost:${PORT}/gateway/ → ${TARGET}/gateway/`);
});
