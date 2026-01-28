/**
 * LCU Proxy - Backend que lê o lockfile/processo do League Client
 * e expõe os dados da Champ Select e Gameflow para o frontend.
 * Rode com: node server/lcu-proxy.cjs
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const PROXY_PORT = Number(process.env.LCU_PROXY_PORT) || 31337;
/** Para aceitar conexões do celular na mesma Wi‑Fi: LCU_PROXY_HOST=0.0.0.0 */
const PROXY_HOST = process.env.LCU_PROXY_HOST || '127.0.0.1';

function getCredentialsFromLockfile() {
  const possiblePaths = [
    path.join(process.env['ProgramFiles'] || 'C:\\Program Files', 'Riot Games', 'League of Legends', 'lockfile'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Riot Games', 'League of Legends', 'lockfile'),
    'C:\\Riot Games\\League of Legends\\lockfile',
    path.join(process.env.LOCALAPPDATA || '', 'Riot Games', 'Riot Client', 'Config', 'lockfile'),
  ].filter(Boolean);

  for (const filePath of possiblePaths) {
    try {
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf8').trim();
        const parts = content.split(':');
        if (parts.length >= 5) {
          const port = parseInt(parts[2], 10);
          const password = parts[3];
          if (port && password) return { port, password };
        }
      }
    } catch (_) {}
  }
  return null;
}

function getCredentialsFromProcess() {
  if (process.platform !== 'win32') return null;
  try {
    const out = execSync(
      'wmic PROCESS WHERE name="LeagueClientUx.exe" GET commandline',
      { encoding: 'utf8', maxBuffer: 2 * 1024 * 1024, windowsHide: true }
    );
    const matchPort = out.match(/--app-port=(\d+)/);
    const matchToken = out.match(/--remoting-auth-token=([\w-]+)/);
    if (matchPort && matchToken) {
      return { port: parseInt(matchPort[1], 10), password: matchToken[1] };
    }
  } catch (_) {}
  return null;
}

function getCredentials() {
  return getCredentialsFromLockfile() || getCredentialsFromProcess();
}

function lcuRequest(port, password, pathname) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: '127.0.0.1',
      port,
      path: pathname,
      method: 'GET',
      rejectUnauthorized: false,
      headers: {
        Accept: 'application/json',
        Authorization: 'Basic ' + Buffer.from('riot:' + password).toString('base64'),
      },
    };
    const req = https.request(opts, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        if (res.statusCode === 200) {
          try {
            resolve(body ? JSON.parse(body) : null);
          } catch {
            resolve(body);
          }
        } else {
          reject(new Error(`LCU ${res.statusCode}: ${body}`));
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(3000, () => { req.destroy(); reject(new Error('timeout')); });
    req.end();
  });
}

function handleCors(req, res) {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return true;
  }
  return false;
}

const server = http.createServer((req, res) => {
  if (handleCors(req, res)) return;

  const url = new URL(req.url || '', 'http://localhost');
  const base = url.pathname;

  if (base === '/api/lcu/connection' && req.method === 'GET') {
    const creds = getCredentials();
    if (!creds) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ connected: false, error: 'League client not found' }));
      return;
    }
    lcuRequest(creds.port, creds.password, '/lol-summoner/v1/current-summoner')
      .then(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ connected: true, port: creds.port }));
      })
      .catch((err) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ connected: false, error: String(err.message) }));
      });
    return;
  }

  if (base === '/api/lcu/champ-select' && req.method === 'GET') {
    const creds = getCredentials();
    if (!creds) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('null');
      return;
    }
    lcuRequest(creds.port, creds.password, '/lol-champ-select/v1/session')
      .then((data) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
      })
      .catch(() => {
        // 404 ou erro = não está em champ select; devolve null para não poluir o console
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('null');
      });
    return;
  }

  if (base === '/api/lcu/gameflow' && req.method === 'GET') {
    const creds = getCredentials();
    if (!creds) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('null');
      return;
    }
    lcuRequest(creds.port, creds.password, '/lol-gameflow/v1/session')
      .then((data) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
      })
      .catch(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('null');
      });
    return;
  }

  if (base === '/api/lcu/summoner' && req.method === 'GET') {
    const creds = getCredentials();
    if (!creds) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('null');
      return;
    }
    lcuRequest(creds.port, creds.password, '/lol-summoner/v1/current-summoner')
      .then((data) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
      })
      .catch(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('null');
      });
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PROXY_PORT, PROXY_HOST, () => {
  const addr = PROXY_HOST === '0.0.0.0' ? `http://0.0.0.0:${PROXY_PORT} (LAN)` : `http://127.0.0.1:${PROXY_PORT}`;
  console.log(`LCU Proxy listening on ${addr}`);
});
