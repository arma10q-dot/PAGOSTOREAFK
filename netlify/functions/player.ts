const SMILE_ONE_PLAYER_API = 'https://www.smile.one/mx/merchant/freefire/checkrole';
const SMILE_ONE_BR_API = 'https://www.smile.one/br/merchant/freefire/checkrole';
const DEFAULT_PUBLIC_PLAYER_API = 'https://auraffxserverinfocheckerapi.onrender.com/api/player?uid={UID}';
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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const rawUid = (url.searchParams.get('uid') || '').trim();
  const rawServer = (url.searchParams.get('server') || 'US').trim().toUpperCase();

  if (!/^\d{5,15}$/.test(rawUid)) {
    return jsonResponse({ error: 'ID numérico inválido', nickname: null }, 400);
  }

  const cachedNickname = getCachedNickname(rawUid);
  if (cachedNickname) {
    return jsonResponse({ configured: true, nickname: cachedNickname, cached: true });
  }

  const safeServer = /^[A-Z0-9]{2,6}$/.test(rawServer) ? rawServer : 'US';
  const configuredApi = (process.env.FREEFIRE_API_URL || '').trim();
  const configuredKey = (process.env.FREEFIRE_API_KEY || '').trim();
  const rapidApiKey = (process.env.RAPIDAPI_KEY || '').trim();
  const rapidApiHost = (process.env.RAPIDAPI_HOST || '').trim();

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
          return jsonResponse({ configured: true, nickname: result.nickname });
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
    return jsonResponse(
      {
        configured: true,
        error: lastErr,
        nickname: null,
      },
      errorStatus
    );
  } catch {
    return jsonResponse({ configured: true, error: 'Error consultando el servicio', nickname: null }, 502);
  }
}
