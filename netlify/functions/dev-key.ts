import crypto from 'crypto';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function getConfiguredPasscode(): string {
  return (process.env.DEVTOOLS_PASSCODE || '').trim();
}

function timingSafeMatch(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr);
  const b = Buffer.from(bStr);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const pathname = url.pathname;
  const envPass = getConfiguredPasscode();

  if (pathname.endsWith('/dev-key-status')) {
    return jsonResponse({ configured: Boolean(envPass) });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Método no permitido' }, 405);
  }

  if (pathname.endsWith('/dev-key-setup')) {
    return jsonResponse(
      {
        ok: false,
        configured: Boolean(envPass),
        error: 'Configura DEVTOOLS_PASSCODE en las variables de entorno de Netlify.',
      },
      envPass ? 409 : 400
    );
  }

  if (pathname.endsWith('/verify-dev-key')) {
    if (!envPass) {
      return jsonResponse({ ok: false, configured: false, error: 'Clave no configurada.' }, 400);
    }

    let body: { key?: unknown } | null = null;
    try {
      body = (await req.json()) as { key?: unknown };
    } catch {
      return jsonResponse({ ok: false, error: 'Solicitud inválida.' }, 400);
    }

    const candidate = typeof body?.key === 'string' ? body.key.trim() : '';
    if (!candidate) {
      return jsonResponse({ ok: false, error: 'Ingresa tu clave.' }, 400);
    }

    if (timingSafeMatch(candidate, envPass)) {
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: 'Clave incorrecta.' }, 401);
  }

  return jsonResponse({ ok: false, error: 'Ruta no encontrada.' }, 404);
}
