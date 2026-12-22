import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

let claimedDevKeyHash: { salt: string; hash: string } | null = null;
const devKeyAttempts = new Map<string, { count: number; resetAt: number }>();
const playerLookupAttempts = new Map<string, { count: number; resetAt: number }>();

const BLOCKED_BOT_UA_RE =
  /GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|anthropic-ai|PerplexityBot|Bytespider|CCBot|Google-Extended|FacebookBot|Diffbot|HTTrack|WebCopier|WebStripper|SiteSucker|Scrapy|Teleport|Wget|libwww-perl|python-requests/i;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = devKeyAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    devKeyAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 10) return false;
  entry.count += 1;
  return true;
}

function checkPlayerRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = playerLookupAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    playerLookupAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

function isSameOriginRequest(req: express.Request): boolean {
  const origin = req.get('origin');
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const requestHost = (req.get('host') || '').toLowerCase();
    return Boolean(requestHost && originHost === requestHost);
  } catch {
    return false;
  }
}

function hashPasscode(code: string, salt?: string): { salt: string; hash: string } {
  const useSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(code, useSalt, 64).toString('hex');
  return { salt: useSalt, hash };
}

function verifyPasscode(candidate: string): boolean {
  const envPass = (process.env.DEVTOOLS_PASSCODE || '').trim();
  if (envPass) {
    const a = Buffer.from(candidate);
    const b = Buffer.from(envPass);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  if (claimedDevKeyHash) {
    const derived = hashPasscode(candidate, claimedDevKeyHash.salt);
    const a = Buffer.from(derived.hash, 'hex');
    const b = Buffer.from(claimedDevKeyHash.hash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  return false;
}

function isDevKeyConfigured(): boolean {
  return Boolean((process.env.DEVTOOLS_PASSCODE || '').trim() || claimedDevKeyHash);
}

function extractNickname(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;

  const direct =
    obj.nickname ??
    obj.Nickname ??
    obj.playerName ??
    obj.name ??
    obj.username;
  if (typeof direct === 'string' && direct.trim()) {
    return direct.trim();
  }

  const nestedBasic = (obj.basicInfo ?? obj.basic_info ?? obj.player ?? obj.data) as
    | Record<string, unknown>
    | undefined;
  if (nestedBasic && typeof nestedBasic === 'object') {
    const nestedNick =
      nestedBasic.nickname ??
      nestedBasic.Nickname ??
      nestedBasic.playerName ??
      nestedBasic.name;
    if (typeof nestedNick === 'string' && nestedNick.trim()) {
      return nestedNick.trim();
    }
  }

  return null;
}

const PLAYER_CACHE_TTL_MS = 30 * 60 * 1000;
const PLAYER_CACHE_MAX_ENTRIES = 500;
const playerCache = new Map<string, { nickname: string; expiresAt: number }>();

function getCachedNickname(uid: string): string | null {
  const entry = playerCache.get(uid);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    playerCache.delete(uid);
    return null;
  }
  return entry.nickname;
}

function setCachedNickname(uid: string, nickname: string) {
  if (playerCache.size >= PLAYER_CACHE_MAX_ENTRIES) {
    const oldestKey = playerCache.keys().next().value;
    if (oldestKey) playerCache.delete(oldestKey);
  }
  playerCache.set(uid, { nickname, expiresAt: Date.now() + PLAYER_CACHE_TTL_MS });
}

function isBusyOrRateLimited(status: number, errMsg: string | null): boolean {
  if (status === 429 || status === 503) return true;
  if (!errMsg) return false;
  return /busy|wait|rate|limit|too many|try again/i.test(errMsg);
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'X-Robots-Tag',
      'noindex, nofollow, noarchive, nosnippet, noimageindex, noai, noimageai'
    );

    const ua = req.get('user-agent') || '';
    if (BLOCKED_BOT_UA_RE.test(ua)) {
      res
        .status(403)
        .type('text/plain')
        .send('© CRXZ - Derechos de autor reservados. Clonación y raspado automatizado no autorizados.');
      return;
    }

    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      if (!isSameOriginRequest(req)) {
        res.status(403).json({ error: 'Acceso no autorizado' });
        return;
      }
    }

    next();
  });

  app.get('/api/dev-key-status', (_req, res) => {
    res.json({ configured: isDevKeyConfigured() });
  });

  app.post('/api/dev-key-setup', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ ok: false, error: 'Demasiados intentos. Espera un momento.' });
      return;
    }
    if (isDevKeyConfigured()) {
      res.status(409).json({ ok: false, error: 'La clave ya está configurada.' });
      return;
    }
    const key = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
    if (key.length < 4 || key.length > 64) {
      res.status(400).json({ ok: false, error: 'La clave debe tener entre 4 y 64 caracteres.' });
      return;
    }
    claimedDevKeyHash = hashPasscode(key);
    res.json({ ok: true });
  });

  app.post('/api/verify-dev-key', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ ok: false, error: 'Demasiados intentos. Espera un momento.' });
      return;
    }
    if (!isDevKeyConfigured()) {
      res.status(400).json({ ok: false, configured: false, error: 'Clave aún no configurada.' });
      return;
    }
    const key = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
    if (!key || key.length > 64) {
      res.status(401).json({ ok: false, error: 'Clave incorrecta.' });
      return;
    }
    if (verifyPasscode(key)) {
      res.json({ ok: true });
      return;
    }
    res.status(401).json({ ok: false, error: 'Clave incorrecta.' });
  });

  app.get('/api/player', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkPlayerRateLimit(ip)) {
      res.status(429).json({ error: 'Demasiadas consultas. Espera un minuto.', nickname: null });
      return;
    }

    const rawUid = typeof req.query.uid === 'string' ? req.query.uid.trim() : '';
    const rawServer = typeof req.query.server === 'string' ? req.query.server.trim().toUpperCase() : 'US';

    if (!/^\d{5,15}$/.test(rawUid)) {
      res.status(400).json({ error: 'ID numérico inválido', nickname: null });
      return;
    }

    const cachedNickname = getCachedNickname(rawUid);
    if (cachedNickname) {
      res.json({ configured: true, nickname: cachedNickname, cached: true });
      return;
    }

    const safeServer = /^[A-Z0-9]{2,6}$/.test(rawServer) ? rawServer : 'US';
    const configuredApi = (process.env.FREEFIRE_API_URL || '').trim();
    const configuredKey = (process.env.FREEFIRE_API_KEY || '').trim();
    const rapidApiKey = (process.env.RAPIDAPI_KEY || '').trim();
    const rapidApiHost = (process.env.RAPIDAPI_HOST || '').trim();

    const SMILE_ONE_PLAYER_API = 'https://www.smile.one/mx/merchant/freefire/checkrole';
    const SMILE_ONE_BR_API = 'https://www.smile.one/br/merchant/freefire/checkrole';
    const DEFAULT_PUBLIC_PLAYER_API = 'https://auraffxserverinfocheckerapi.onrender.com/api/player?uid={UID}';
    const isValidHttpUrl = (val: string) => /^https?:\/\/[^/\s]+/i.test(val);

    let customUrl = configuredApi && configuredApi !== 'MY_FREEFIRE_API_URL' && isValidHttpUrl(configuredApi)
      ? configuredApi
      : '';
    if (!customUrl && rapidApiHost && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(rapidApiHost)) {
      customUrl = `https://${rapidApiHost}/check`;
    }

    const queryEndpoint = async (endpointTemplate: string) => {
      let targetUrl: string;
      if (endpointTemplate.includes('{UID}') || endpointTemplate.includes('{REGION}')) {
        targetUrl = endpointTemplate
          .replace(/\{UID\}/g, encodeURIComponent(rawUid))
          .replace(/\{REGION\}/g, encodeURIComponent(safeServer));
      } else if (/\/checkrole\/?$/i.test(endpointTemplate) || /\/check\/?$/i.test(endpointTemplate)) {
        targetUrl = endpointTemplate;
      } else if (/\/api\//i.test(endpointTemplate) || endpointTemplate.includes('?')) {
        const sep = endpointTemplate.includes('?') ? '&' : '?';
        targetUrl = `${endpointTemplate}${sep}uid=${encodeURIComponent(rawUid)}&server=${encodeURIComponent(safeServer)}`;
      } else {
        const base = endpointTemplate.replace(/\/+$/, '');
        targetUrl = `${base}/get_player_personal_show?server=${encodeURIComponent(safeServer)}&uid=${encodeURIComponent(rawUid)}`;
      }

      const parsedHost = new URL(targetUrl).hostname;
      const isRapidApi = parsedHost.endsWith('.rapidapi.com');
      const effectiveRapidKey = rapidApiKey || configuredKey;
      const effectiveRapidHost = rapidApiHost || parsedHost;

      const headers: Record<string, string> = {
        Accept: 'application/json',
        'User-Agent': 'PagostoreCenter/1.0 (+https://pagostore.local)',
      };

      let method: 'GET' | 'POST' = 'GET';
      let body: string | undefined;

      if (isRapidApi && effectiveRapidKey) {
        headers['X-RapidAPI-Key'] = effectiveRapidKey;
        if (effectiveRapidHost) {
          headers['X-RapidAPI-Host'] = effectiveRapidHost;
        }
      } else if (!isRapidApi && configuredKey) {
        headers['X-API-Key'] = configuredKey;
      }

      if (/\/checkrole\/?$/i.test(targetUrl)) {
        method = 'POST';
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
        headers['X-Requested-With'] = 'XMLHttpRequest';
        body = new URLSearchParams({ uid: rawUid, pid: 'freefire' }).toString();
      } else if (/\/check\/?$/i.test(targetUrl)) {
        method = 'POST';
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify({ game: 'freefire', player_id: rawUid });
      }

      const retryDelays = [900, 1800];
      let lastResult = { ok: false, status: 502, nickname: null as string | null, errMsg: null as string | null };

      for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
          const upstream = await fetch(targetUrl, {
            method,
            headers,
            body,
            signal: AbortSignal.timeout(10000),
          });

          const data = (await upstream.json().catch(() => null)) as Record<string, unknown> | null;
          const nickname = upstream.ok ? extractNickname(data) : null;
          const errMsg =
            !nickname && data
              ? (typeof data.error === 'string'
                  ? data.error
                  : typeof data.message === 'string'
                    ? data.message
                    : typeof data.info === 'string'
                      ? data.info
                      : null)
              : null;

          lastResult = { ok: upstream.ok, status: upstream.status, nickname, errMsg };

          if (nickname) {
            return lastResult;
          }

          const shouldRetry =
            isBusyOrRateLimited(upstream.status, errMsg) ||
            upstream.status >= 500 ||
            (!data && upstream.ok);

          if (attempt < retryDelays.length && shouldRetry) {
            await delay(retryDelays[attempt]);
            continue;
          }

          break;
        } catch (err) {
          lastResult = {
            ok: false,
            status: 502,
            nickname: null,
            errMsg: err instanceof Error ? err.message : 'Error de red',
          };
          if (attempt < retryDelays.length) {
            await delay(retryDelays[attempt]);
            continue;
          }
          break;
        }
      }

      return lastResult;
    };

    try {
      const candidates = customUrl
        ? [customUrl, SMILE_ONE_PLAYER_API, SMILE_ONE_BR_API, DEFAULT_PUBLIC_PLAYER_API]
        : [SMILE_ONE_PLAYER_API, SMILE_ONE_BR_API, DEFAULT_PUBLIC_PLAYER_API];
      let lastErr = 'Jugador no encontrado';
      let foundNotFound = false;
      let rateLimited = false;

      for (const candidate of candidates) {
        try {
          const result = await queryEndpoint(candidate);
          if (result.nickname) {
            setCachedNickname(rawUid, result.nickname);
            res.json({ configured: true, nickname: result.nickname });
            return;
          }
          if (isBusyOrRateLimited(result.status, result.errMsg)) {
            rateLimited = true;
          }
          if (result.status === 404 || (result.errMsg && /not found|inv[aá]lido/i.test(result.errMsg))) {
            foundNotFound = true;
          }
          if (result.errMsg) {
            lastErr = result.errMsg;
          }
        } catch (err) {
          console.error('Player lookup candidate failed:', err);
        }
      }

      const errorStatus = rateLimited && !foundNotFound ? 429 : foundNotFound ? 404 : 502;
      res.status(errorStatus).json({
        configured: true,
        error: lastErr,
        nickname: null,
      });
    } catch {
      res.status(502).json({ configured: true, error: 'Error consultando el servicio', nickname: null });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
