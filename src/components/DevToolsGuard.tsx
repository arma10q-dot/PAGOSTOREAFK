import React, { useEffect, useMemo, useState } from 'react';

function buildScrambledLines(count: number): string[] {
  const chars = '01█▓▒░#@$%&*+=?<>/\\{}[]();:!~^xX9fA2bC7dE';
  const lines: string[] = [];
  for (let i = 0; i < count; i++) {
    let row = '';
    for (let j = 0; j < 96; j++) {
      row += chars[(i * 31 + j * 17 + (i ^ j) * 7) % chars.length];
    }
    lines.push(row);
  }
  return lines;
}

export default function DevToolsGuard() {
  const [promptOpen, setPromptOpen] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [lockedOut, setLockedOut] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const scrambledLines = useMemo(() => buildScrambledLines(42), []);

  const checkConfigured = async () => {
    try {
      const res = await fetch('/api/dev-key-status');
      const data = (await res.json().catch(() => null)) as { configured?: boolean } | null;
      setConfigured(Boolean(data?.configured));
    } catch {
      setConfigured(true);
    }
  };

  useEffect(() => {
    if (unlocked) return;

    let inspectAttempts = 0;
    let openHits = 0;

    const lockNow = () => {
      setPromptOpen(false);
      setLockedOut(true);
    };

    const triggerPrompt = () => {
      if (lockedOut) return;
      inspectAttempts += 1;
      if (inspectAttempts >= 3) {
        lockNow();
        return;
      }
      setPromptOpen(true);
      setErrorMsg(null);
      if (configured === null) {
        void checkConfigured();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = (e.key || '').toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      const isViewSource = ctrlOrMeta && key === 'u';
      const isSavePage = ctrlOrMeta && key === 's';
      const isF12 = e.key === 'F12';
      const isDevShortcut =
        (e.ctrlKey && e.shiftKey && ['i', 'j', 'c', 'k'].includes(key)) ||
        (e.metaKey && e.altKey && ['i', 'j', 'c', 'u'].includes(key));

      if (isViewSource || isSavePage) {
        e.preventDefault();
        e.stopPropagation();
        inspectAttempts += 1;
        if (inspectAttempts >= 3) {
          lockNow();
        }
        return;
      }

      if (isF12 || isDevShortcut) {
        e.preventDefault();
        e.stopPropagation();
        triggerPrompt();
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    // Detect docked DevTools only at top level so embedded preview iframes never false-trigger
    const isTopLevel = (() => {
      try {
        return window.self === window.top;
      } catch {
        return false;
      }
    })();

    const sizeCheckTimer = isTopLevel
      ? window.setInterval(() => {
          const widthGap = window.outerWidth - window.innerWidth;
          const heightGap = window.outerHeight - window.innerHeight;
          const looksOpen = widthGap > 220 || heightGap > 220;
          if (looksOpen) {
            openHits += 1;
            if (openHits >= 2) {
              lockNow();
            }
          } else {
            openHits = 0;
          }
        }, 1200)
      : null;

    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('dragstart', handleDragStart, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('dragstart', handleDragStart, true);
      if (sizeCheckTimer !== null) {
        window.clearInterval(sizeCheckTimer);
      }
    };
  }, [unlocked, lockedOut, configured]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || lockedOut) return;
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setErrorMsg('Ingresa tu clave.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const endpoint = configured === false ? '/api/dev-key-setup' : '/api/verify-dev-key';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: trimmed }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        configured?: boolean;
        error?: string;
      } | null;

      if (res.ok && data?.ok) {
        setConfigured(true);
        setUnlocked(true);
        setPromptOpen(false);
        setKeyInput('');
        setFailedAttempts(0);
        return;
      }

      if (data?.configured === false) {
        setConfigured(false);
        setErrorMsg('Primero configura una clave de acceso.');
        return;
      }

      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      setKeyInput('');

      if (nextFails >= 2) {
        setPromptOpen(false);
        setLockedOut(true);
      } else {
        setErrorMsg(`Clave incorrecta (${nextFails} de 2 intentos).`);
      }
    } catch {
      setErrorMsg('No se pudo verificar la clave. Intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  };

  if (lockedOut) {
    return (
      <div
        id="pantalla-bloqueo-seguridad"
        className="fixed inset-0 z-[999999] flex flex-col items-center justify-center overflow-hidden bg-black font-mono text-[#00ff66] select-none"
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-35">
          {scrambledLines.map((line, idx) => (
            <div key={idx} className="whitespace-nowrap text-[11px] leading-[1.35] tracking-wider">
              {line}
            </div>
          ))}
        </div>
        <div className="relative z-10 mx-4 max-w-[380px] rounded-xl border border-[#e4372e]/70 bg-black/95 px-7 py-6 text-center shadow-2xl">
          <div className="text-lg font-bold tracking-widest text-[#e4372e]">
            ACCESO BLOQUEADO
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-[#cbd5e1]">
            Derechos de autor reservados © CRXZ. Cierra las herramientas de desarrollador y actualiza la página para continuar.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 h-9 cursor-pointer rounded-md border border-[#e4372e]/60 bg-[#e4372e]/15 px-4 text-xs font-bold text-[#fca5a5] transition-colors hover:bg-[#e4372e] hover:text-white"
          >
            Actualizar página
          </button>
        </div>
      </div>
    );
  }

  if (!promptOpen) return null;

  return (
    <div
      id="modal-clave-desarrollador"
      className="fixed inset-0 z-[999998] flex items-center justify-center bg-black/85 p-4"
    >
      <div className="w-full max-w-[340px] rounded-xl border border-[#3f3f4e] bg-[#252531] p-6 shadow-2xl">
        <h3 className="text-center text-base font-bold text-white">
          {configured === false ? 'Configurar clave' : 'Ingresa tu clave'}
        </h3>
        <p className="mt-1.5 text-center text-xs text-[#a8a8b3]">
          {configured === false
            ? 'Define la clave que protegerá las herramientas de desarrollador.'
            : 'Tienes 2 intentos antes de bloquear la pantalla.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
          <input
            type="password"
            autoFocus
            autoComplete="off"
            placeholder="Escribe la clave"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            className={`h-11 w-full rounded-md border bg-[#353542] px-3.5 text-sm text-white placeholder:text-[#9c9ca6] outline-none ${
              errorMsg ? 'border-[#e4372e]' : 'border-[#3f3f4e]'
            }`}
          />

          {errorMsg && (
            <p className="text-xs font-medium text-[#e4372e]">{errorMsg}</p>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setPromptOpen(false);
                setKeyInput('');
              }}
              className="h-10 w-full cursor-pointer rounded-md border border-[#3f3f4e] bg-[#1b1b25] text-sm font-semibold text-[#d7d7d9] hover:bg-[#2d2d3a]"
            >
              Cerrar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 w-full cursor-pointer rounded-md border-none bg-[#e4372e] text-sm font-bold text-white hover:bg-[#cf2f27] disabled:opacity-60"
            >
              {submitting ? 'Verificando...' : configured === false ? 'Guardar' : 'Desbloquear'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
