import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { generateAccessCode } from '../firebase';
import type { UserProfile } from './AccountAccessModal';

export type AccessBlockReason = 'account-blocked' | 'device-blocked' | 'device-mismatch' | null;

interface AccessGateProps {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  authError: string | null;
  blockReason?: AccessBlockReason;
  localDeviceLabel?: string;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export default function AccessGate({
  authReady,
  user,
  profile,
  authError,
  blockReason = null,
  localDeviceLabel,
  onSignIn,
  onSignOut,
}: AccessGateProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  const userCode = user ? profile?.accessCode || generateAccessCode(user.uid) : '';
  const isExpired = Boolean(profile && profile.expiresAtMs > 0 && profile.expiresAtMs <= Date.now());

  const badgeLabel =
    blockReason === 'account-blocked'
      ? 'Bloqueado'
      : blockReason === 'device-blocked'
        ? 'Dispositivo bloqueado'
        : blockReason === 'device-mismatch'
          ? 'Otro dispositivo'
          : isExpired
            ? 'Expirado'
            : 'Sin activar';

  const isDangerBadge = Boolean(blockReason) || isExpired;

  const statusMessage =
    blockReason === 'account-blocked'
      ? 'Tu cuenta fue bloqueada por el dueño. Comunícate con él para revisar tu acceso.'
      : blockReason === 'device-blocked'
        ? 'Este dispositivo fue bloqueado por el dueño y no puede abrir la cuenta.'
        : blockReason === 'device-mismatch'
          ? 'Esta cuenta ya está vinculada a otro dispositivo. Si cambiaste de teléfono o PC, pide al dueño liberar el dispositivo anterior.'
          : 'Envía este código al dueño para activar tu tiempo. La página se desbloqueará automáticamente cuando tu cuenta sea activada.';

  const handleCopyCode = async () => {
    if (!userCode) return;
    try {
      await navigator.clipboard.writeText(userCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      id="pantalla-acceso-requerido"
      className="fixed inset-0 z-[50] flex overflow-y-auto bg-[#18181e] p-4 text-white"
    >
      <div className="mx-auto my-auto w-full max-w-[400px] overflow-hidden rounded-xl border border-[#3f3f4e] bg-[#252531] shadow-2xl">
        <div className="border-b border-[#3a3a47] bg-[#1f1f2a] px-6 py-5 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#464554]">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Usuario'}
                className="h-full w-full rounded-full object-cover"
              />
            ) : (
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-8 w-8 text-[#7b7a8a]">
                <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
              </svg>
            )}
          </div>
          <h1 className="text-[19px] font-bold tracking-tight text-white">
            Dueño Moderator CRXZ
          </h1>
          <p className="mt-1 text-xs text-[#a8a8b3]">
            Acceso privado protegido
          </p>
        </div>

        <div className="px-6 py-6">
          {!authReady ? (
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#3f3f4e] border-t-[#e4372e]" />
              <p className="text-sm text-[#a8a8b3]">Verificando acceso...</p>
            </div>
          ) : !user ? (
            <div className="flex flex-col items-center text-center">
              <p className="text-sm leading-relaxed text-[#d7d7d9]">
                Inicia sesión con tu cuenta de Google para obtener tu código de activación y acceder.
              </p>

              {authError && (
                <p className="mt-4 w-full rounded-md border border-[#e4372e]/40 bg-[#e4372e]/10 px-3 py-2 text-xs text-[#fca5a5]">
                  {authError}
                </p>
              )}

              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={signingIn}
                className="mt-6 flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-md border-none bg-[#e4372e] text-sm font-bold text-white transition-colors hover:bg-[#cf2f27] disabled:opacity-60"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white">
                  <svg viewBox="0 0 28 28" className="h-4 w-4">
                    <path d="M8.18376 14.0001C8.18376 13.3651 8.29209 12.756 8.48376 12.1851L5.11876 9.66846C4.44268 11.0122 4.09159 12.4959 4.09376 14.0001C4.09376 15.5568 4.46209 17.0251 5.11709 18.3285L8.48043 15.8076C8.28432 15.2252 8.18412 14.6147 8.18376 14.0001Z" fill="#FBBC05" />
                    <path d="M14.0922 8.22266C15.5005 8.22266 16.773 8.71099 17.773 9.51099L20.6822 6.66682C18.9097 5.15599 16.6372 4.22266 14.0922 4.22266C10.1405 4.22266 6.74385 6.43516 5.11719 9.66849L8.48385 12.1852C9.25885 9.88016 11.4689 8.22266 14.0922 8.22266Z" fill="#EA4335" />
                    <path d="M14.0922 19.7774C11.468 19.7774 9.25802 18.1199 8.48219 15.8149L5.11719 18.3316C6.74302 21.5649 10.1397 23.7774 14.0922 23.7774C16.5305 23.7774 18.8589 22.9299 20.6072 21.3408L17.4122 18.9224C16.5114 19.4783 15.3764 19.7774 14.0914 19.7774" fill="#34A853" />
                    <path d="M23.6396 14.0002C23.6396 13.4227 23.5479 12.8002 23.4121 12.2227H14.0938V16.0002H19.4571C19.1896 17.2885 18.4596 18.2785 17.4154 18.9227L20.6096 21.341C22.4454 19.6727 23.6396 17.1877 23.6396 14.0002Z" fill="#4285F4" />
                  </svg>
                </span>
                {signingIn ? 'Conectando...' : 'Iniciar sesión con Google'}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#3a3a47] bg-[#1e1e26] px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">
                    {user.displayName || profile?.displayName || 'Usuario'}
                  </div>
                  <div className="truncate text-[11px] text-[#a8a8b3]">{user.email}</div>
                </div>
                <span
                  className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold ${
                    isDangerBadge
                      ? 'border-[#e4372e]/40 bg-[#e4372e]/10 text-[#fca5a5]'
                      : 'border-[#3f3f4e] bg-[#2a2a36] text-[#d7d7d9]'
                  }`}
                >
                  {badgeLabel}
                </span>
              </div>

              {blockReason && (
                <div className="rounded-lg border border-[#e4372e]/40 bg-[#e4372e]/10 px-3.5 py-3 text-xs leading-relaxed text-[#fca5a5]">
                  {blockReason === 'device-mismatch' && profile?.activeDeviceLabel && (
                    <div className="mb-1 text-white">
                      Dispositivo autorizado:{' '}
                      <strong className="font-semibold">{profile.activeDeviceLabel}</strong>
                    </div>
                  )}
                  {localDeviceLabel && (
                    <div className="text-[#d7d7d9]">
                      Este equipo: <strong className="text-white">{localDeviceLabel}</strong>
                    </div>
                  )}
                </div>
              )}

              {authError && (
                <p className="rounded-md border border-[#e4372e]/40 bg-[#e4372e]/10 px-3 py-2 text-xs text-[#fca5a5]">
                  {authError}
                </p>
              )}

              <div className="rounded-lg border border-[#3f3f4e] bg-[#1b1b25] p-4 text-center">
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#a8a8b3]">
                  Tu código de activación
                </div>
                <div
                  id="codigo-activacion-usuario"
                  className="mt-2 select-all text-2xl font-bold tracking-[0.14em] text-white"
                >
                  {userCode}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="mt-3.5 h-9 w-full cursor-pointer rounded-md border-none bg-[#e4372e] text-xs font-bold text-white transition-colors hover:bg-[#cf2f27]"
                >
                  {copied ? 'Código copiado' : 'Copiar código'}
                </button>
              </div>

              <p className="text-center text-xs leading-relaxed text-[#a8a8b3]">
                {statusMessage}
              </p>

              <button
                type="button"
                onClick={() => void onSignOut()}
                className="h-10 w-full cursor-pointer rounded-md border border-[#3f3f4e] bg-[#1e1e26] text-xs font-semibold text-[#d7d7d9] transition-colors hover:bg-[#353542]"
              >
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
