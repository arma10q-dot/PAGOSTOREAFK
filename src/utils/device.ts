const DEVICE_ID_STORAGE_KEY = 'crxz_device_id_v1';

export interface LocalDeviceInfo {
  deviceId: string;
  label: string;
  platform: string;
  screen: string;
  timezone: string;
}

function generateSafeDeviceId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `dev-${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
    }
  } catch {
    // Fallback below
  }
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `dev-${hex}`;
}

export function getOrCreateDeviceId(): string {
  try {
    const saved = localStorage.getItem(DEVICE_ID_STORAGE_KEY) || '';
    if (/^[a-zA-Z0-9_-]{8,64}$/.test(saved)) {
      return saved;
    }
    const created = generateSafeDeviceId();
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return generateSafeDeviceId();
  }
}

function detectPlatform(ua: string): string {
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'macOS';
  if (/CrOS/i.test(ua)) return 'ChromeOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Navegador';
}

function detectBrowser(ua: string): string {
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\//i.test(ua) || /Opera/i.test(ua)) return 'Opera';
  if (/SamsungBrowser/i.test(ua)) return 'Samsung';
  if (/CriOS/i.test(ua) || /Chrome\//i.test(ua)) return 'Chrome';
  if (/FxiOS/i.test(ua) || /Firefox\//i.test(ua)) return 'Firefox';
  if (/Safari\//i.test(ua)) return 'Safari';
  return 'Web';
}

export function getLocalDeviceInfo(): LocalDeviceInfo {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const platform = detectPlatform(ua).slice(0, 40);
  const browser = detectBrowser(ua);
  const label = `${platform} · ${browser}`.slice(0, 80);

  let screenStr = '0x0';
  try {
    if (typeof window !== 'undefined' && window.screen) {
      screenStr = `${window.screen.width}x${window.screen.height}`.slice(0, 32);
    }
  } catch {
    screenStr = '0x0';
  }

  let tz = 'Desconocida';
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved) tz = resolved.slice(0, 64);
  } catch {
    tz = 'Desconocida';
  }

  return {
    deviceId: getOrCreateDeviceId(),
    label,
    platform,
    screen: screenStr,
    timezone: tz,
  };
}
