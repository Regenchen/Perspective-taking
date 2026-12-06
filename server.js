/* ============================================================================
 * Tiny server for the study (no dependencies; needs Node 18+).
 *   - serves the study page (index.html, experiment.js, text.js)
 *   - accepts uploads at  POST /upload?filename=<name>  (raw file as the body)
 *     and saves them into UPLOAD_DIR (point this at your Box Drive folder).
 *
 * Run:
 *   UPLOAD_DIR="$HOME/Library/CloudStorage/Box-Box/<your folder>" node server.js
 *
 * Uploads are write-only: nobody can list or download what has been saved.
 * ========================================================================== */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 3000);
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');
const MAX_BYTES = Number(process.env.MAX_MB || 500) * 1024 * 1024;
const ALLOWED_EXT = new Set(['.webm', '.mp4', '.json', '.zip']);
const STATIC = {
  '/': 'index.html', '/index.html': 'index.html',
  '/experiment.js': 'experiment.js', '/text.js': 'text.js',
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Pick a name that doesn't exist yet, so nothing is ever overwritten.
function freeName(name) {
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  let candidate = name, n = 1;
  while (fs.existsSync(path.join(UPLOAD_DIR, candidate))) candidate = `${stem}-dup${n++}${ext}`;
  return candidate;
}

function handleUpload(req, res, url) {
  const name = url.searchParams.get('filename') || '';
  const ext = path.extname(name).toLowerCase();
  if (!/^[A-Za-z0-9._-]{1,200}$/.test(name) || name.startsWith('.') || !ALLOWED_EXT.has(ext)) {
    res.writeHead(400).end('bad filename');
    return;
  }
  const declared = Number(req.headers['content-length'] || 0);
  if (declared > MAX_BYTES) { res.writeHead(413).end('too large'); return; }

  const finalName = freeName(name);
  const tmpPath = path.join(UPLOAD_DIR, `.${finalName}.part`); // hidden temp name until the upload is complete
  const out = fs.createWriteStream(tmpPath);
  let received = 0, aborted = false;

  const abort = (code, msg) => {
    if (aborted) return;
    aborted = true;
    out.destroy();
    fs.unlink(tmpPath, () => {});
    if (!res.headersSent) res.writeHead(code).end(msg);
  };

  req.on('data', (chunk) => {
    received += chunk.length;
    if (received > MAX_BYTES) { abort(413, 'too large'); req.destroy(); }
  });
  req.on('aborted', () => abort(400, 'aborted'));
  req.on('error', () => abort(400, 'error'));
  out.on('error', (e) => { console.error('write error', e); abort(500, 'write error'); });
  out.on('finish', () => {
    if (aborted) return;
    fs.rename(tmpPath, path.join(UPLOAD_DIR, finalName), (err) => {
      if (err) { console.error(err); res.writeHead(500).end('rename error'); return; }
      console.log(new Date().toISOString(), 'saved', finalName, `${(received / 1e6).toFixed(1)} MB`);
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ saved: finalName }));
    });
  });
  req.pipe(out);
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'POST' && url.pathname === '/upload') return handleUpload(req, res, url);
  if (req.method === 'GET' && STATIC[url.pathname]) {
    const file = STATIC[url.pathname];
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)], 'Cache-Control': 'no-cache' });
    return fs.createReadStream(path.join(__dirname, file)).pipe(res);
  }
  res.writeHead(404).end('not found');
}).listen(PORT, () => {
  console.log(`Study:   http://localhost:${PORT}`);
  console.log(`Uploads: ${UPLOAD_DIR}`);
});
