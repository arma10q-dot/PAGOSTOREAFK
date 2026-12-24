import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { generateAccessCode } from '../firebase';
import { PRIVACY_SECTION_EN_LINES, PRIVACY_SECTION_LINES } from '../data/termsText';
import type { UserProfile } from './AccountAccessModal';

export type AccessBlockReason = 'account-blocked' | 'device-blocked' | null;

const ADMIN_WHATSAPP_DIGITS = '593979700321';
const ADMIN_WHATSAPP_DISPLAY = '+593 979700321';

function detectEmailProvider(email?: string | null): string {
  const lower = (email || '').toLowerCase();
  const domain = lower.split('@')[1] || '';
  if (domain.includes('gmail') || domain.includes('googlemail')) return 'Gmail';
  if (domain.includes('hotmail')) return 'Hotmail';
  if (domain.includes('outlook') || domain.includes('live') || domain.includes('msn')) return 'Outlook';
  if (domain.includes('yahoo')) return 'Yahoo';
  if (domain.includes('icloud') || domain.includes('me.com')) return 'iCloud';
  return 'correo electrónico';
}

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
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  const handleSignIn = async () => {
    if (!termsAccepted) return;
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  const userCode = user ? profile?.accessCode || generateAccessCode(user.uid) : '';
  const isExpired = Boolean(profile && profile.expiresAtMs > 0 && profile.expiresAtMs <= Date.now());
  const emailProvider = detectEmailProvider(user?.email);

  const headline =
    blockReason === 'account-blocked'
      ? 'Cuenta Bloqueada'
      : blockReason === 'device-blocked'
        ? 'Dispositivo Bloqueado'
        : isExpired
          ? 'VIP Finalizado'
          : 'Activación Requerida';

  const subtitleNode =
    blockReason === 'account-blocked' ? (
      <>Tu cuenta de <span className="font-semibold text-white">{emailProvider}</span> fue bloqueada por el administrador.</>
    ) : blockReason === 'device-blocked' ? (
      <>
        Este dispositivo{localDeviceLabel ? ` (${localDeviceLabel})` : ''} fue bloqueado por el administrador y no puede abrir esta cuenta.
      </>
    ) : isExpired ? (
      <>
        Has completado el <strong className="font-semibold text-white">tiempo VIP</strong> asignado a tu cuenta de{' '}
        <span className="font-semibold text-white">{emailProvider}</span>.
      </>
    ) : (
      <>
        Tu cuenta de <span className="font-semibold text-white">{emailProvider}</span> aún no cuenta con un{' '}
        <strong className="font-semibold text-white">plan VIP activo</strong>.
      </>
    );

  const waMessage = encodeURIComponent(
    `Hola administrador CRXZ, solicito la activación de mi acceso VIP.\n\nSite ID: ${userCode}\nCorreo: ${user?.email || ''}`
  );
  const waHref = `https://wa.me/${ADMIN_WHATSAPP_DIGITS}?text=${waMessage}`;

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
      className="fixed inset-0 z-[50] flex overflow-y-auto bg-[#0c0f16]/95 p-4 text-white backdrop-blur-sm"
    >
      <div className="mx-auto my-auto w-full max-w-[420px] overflow-hidden rounded-2xl border border-[#242c3c] bg-[#121620] shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        <div className="h-[3px] w-full bg-gradient-to-r from-[#e4372e] via-[#f59e0b] to-[#e4372e]" />

        <div className="px-6 py-7 sm:px-7">
          {!authReady ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2a3142] border-t-[#e4372e]" />
              <p className="text-sm text-[#9aa3b5]">Verificando acceso...</p>
            </div>
          ) : !user ? (
            <div className="flex flex-col items-center text-center">
              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#e4372e]/35 bg-[#e4372e]/12 shadow-[0_0_28px_rgba(228,55,46,0.22)]">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-7 w-7 text-[#f87171]">
                  <rect x="4" y="11" width="16" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" />
                </svg>
              </div>
              <h1 className="text-[22px] font-bold tracking-tight text-white">
                Dueño Moderator CRXZ
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#9aa3b5]">
                Inicia sesión con tu cuenta de Google para obtener tu Site ID y solicitar la activación VIP.
              </p>

              <div className="mt-4 w-full rounded-xl border border-[#283042] bg-[#161b26] px-4 py-3 text-center">
                <p className="m-0 text-[12.5px] leading-snug text-[#cbd5e1]">
                  {termsAccepted ? (
                    <span className="font-semibold text-[#4ade80]">
                      ✓ Términos y condiciones leídos y aceptados.
                    </span>
                  ) : (
                    <>
                      <span className="font-semibold text-[#f59e0b]">Aviso:</span> Debes leer y aceptar los términos y condiciones antes de iniciar sesión.
                    </>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => setShowTermsModal(true)}
                  className="mt-2.5 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#3b4760] bg-[#1f2738] px-3.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:border-[#60a5fa] hover:bg-[#263148]"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-3.5 w-3.5 text-[#60a5fa]">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" strokeLinejoin="round" />
                    <path d="M14 2v6h6M8 13h8M8 17h6" strokeLinecap="round" />
                  </svg>
                  Ver Términos y Condiciones
                </button>
              </div>

              {authError && (
                <p className="mt-4 w-full rounded-lg border border-[#e4372e]/40 bg-[#e4372e]/10 px-3 py-2 text-xs text-[#fca5a5]">
                  {authError}
                </p>
              )}

              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={!termsAccepted || signingIn}
                className={`mt-5 flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border-none text-sm font-bold transition-colors ${
                  !termsAccepted
                    ? 'cursor-not-allowed bg-[#333846] text-[#8d95a6]'
                    : signingIn
                      ? 'cursor-wait bg-[#e4372e]/70 text-white'
                      : 'cursor-pointer bg-[#e4372e] text-white hover:bg-[#cf2f27]'
                }`}
              >
                <span className={`flex h-5 w-5 items-center justify-center rounded-full bg-white ${!termsAccepted ? 'opacity-50' : ''}`}>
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
            <div className="flex flex-col items-center">
              {/* Glowing red lock icon */}
              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#e4372e]/40 bg-[#e4372e]/12 shadow-[0_0_32px_rgba(228,55,46,0.28)]">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-7 w-7 text-[#f87171]">
                  <rect x="4" y="11" width="16" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" />
                </svg>
              </div>

              <h1 className="text-center text-[22px] font-bold tracking-tight text-white">
                {headline}
              </h1>
              <p className="mt-2 max-w-[330px] text-center text-[13.5px] leading-relaxed text-[#9aa3b5]">
                {subtitleNode}
              </p>

              {authError && (
                <p className="mt-4 w-full rounded-lg border border-[#e4372e]/40 bg-[#e4372e]/10 px-3 py-2 text-center text-xs text-[#fca5a5]">
                  {authError}
                </p>
              )}

              {/* Site ID Box */}
              <div className="mt-6 w-full rounded-xl border border-[#283042] bg-[#161b26] px-4 py-3.5">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#f87171]">
                  Tu ID de sitio (Site ID):
                </div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span
                    id="codigo-activacion-usuario"
                    className="select-all truncate font-['Inter'] text-[20px] font-bold tracking-[0.06em] text-white"
                  >
                    {userCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#e4372e]/45 bg-[#2a1d24] px-3 py-1.5 text-xs font-semibold text-[#fca5a5] transition-colors hover:border-[#e4372e] hover:bg-[#e4372e] hover:text-white"
                  >
                    {copied ? 'ID copiado' : 'Copiar ID'}
                    {!copied && (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
                        <rect x="9" y="9" width="13" height="13" rx="2" />
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {/* Info Box */}
              <div className="mt-3.5 flex w-full items-start gap-3 rounded-xl border border-[#283042] bg-[#161b26] px-4 py-3.5">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#60a5fa]"
                >
                  <path d="M12 3l7 3v5c0 4.8-3 8.9-7 10-4-1.1-7-5.2-7-10V6l7-3z" strokeLinejoin="round" />
                </svg>
                <div className="text-[12.5px] leading-relaxed text-[#b4bccb]">
                  <p className="m-0">
                    Para continuar usando la tienda, envía tu{' '}
                    <strong className="font-semibold text-[#f87171]">Site ID</strong> al administrador por{' '}
                    <strong className="font-semibold text-white">WhatsApp</strong> (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[#38bdf8] underline decoration-[#38bdf8]/60 hover:text-white"
                    >
                      {ADMIN_WHATSAPP_DISPLAY}
                    </a>
                    ).
                  </p>
                  <p className="mt-1.5 mb-0 italic text-[#8e97aa]">
                    El proceso de activación lo realiza únicamente el administrador CRXZ.
                  </p>
                </div>
              </div>

              {/* WhatsApp Direct CTA */}
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="mt-5 flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#25d366]/55 bg-[#123d2e] text-[13.5px] font-bold text-white no-underline shadow-[0_0_24px_rgba(37,211,102,0.16)] transition-colors hover:bg-[#195640]"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 text-[#4ade80]">
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.12c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.38-.14-.19-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.26-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.38-.43.5-.14.14-.29.3-.13.58.17.29.75 1.23 1.61 2 1.1.98 2.03 1.29 2.32 1.43.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.26.1 1.68.79 1.97.94.29.14.48.22.55.34.07.12.07.7-.17 1.38z" />
                </svg>
                Contactar para Activación · {ADMIN_WHATSAPP_DISPLAY}
              </a>

              {/* Switch Account small link */}
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="mt-4 cursor-pointer border-none bg-transparent p-1 text-[12px] text-[#9aa3b5] underline decoration-[#9aa3b5]/50 underline-offset-2 transition-colors hover:text-white"
              >
                Iniciar sesión con otra cuenta de Google u otro correo
              </button>
            </div>
          )}
        </div>
      </div>

      {showTermsModal && (
        <div
          className="fixed inset-0 z-[100020] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowTermsModal(false);
          }}
        >
          <div className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-[#2a3346] bg-[#121620] text-white shadow-2xl">
            <div className="h-[3px] w-full bg-gradient-to-r from-[#e4372e] via-[#f59e0b] to-[#e4372e]" />
            <div className="px-6 py-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="m-0 text-[16px] font-bold text-white">
                  Términos y Condiciones · Privacidad
                </h2>
                <button
                  type="button"
                  onClick={() => setShowTermsModal(false)}
                  aria-label="Cerrar"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border-none bg-transparent text-[#9aa3b5] hover:bg-[#1f2636] hover:text-white"
                >
                  ✕
                </button>
              </div>
              <div className="max-h-[55vh] space-y-3 overflow-y-auto rounded-xl border border-[#242c3c] bg-[#161b26] p-4 text-[13px] leading-relaxed text-[#cbd5e1]">
                <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#f87171]">
                  Español
                </div>
                {PRIVACY_SECTION_LINES.slice(1).map((line) => (
                  <p key={line} className="m-0">
                    {line}
                  </p>
                ))}
                <div className="my-2 border-t border-[#283145] pt-3 text-[11px] font-bold uppercase tracking-[0.06em] text-[#60a5fa]">
                  English
                </div>
                {PRIVACY_SECTION_EN_LINES.slice(1).map((line) => (
                  <p key={line} className="m-0">
                    {line}
                  </p>
                ))}
              </div>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setTermsAccepted(true);
                    setShowTermsModal(false);
                  }}
                  className="h-10 flex-1 cursor-pointer rounded-xl border-none bg-[#e4372e] text-sm font-bold text-white transition-colors hover:bg-[#cf2f27]"
                >
                  He leído y acepto
                </button>
                <button
                  type="button"
                  onClick={() => setShowTermsModal(false)}
                  className="h-10 cursor-pointer rounded-xl border border-[#2e384e] bg-[#1a202e] px-4 text-sm font-semibold text-[#cbd5e1] transition-colors hover:bg-[#232b3e] hover:text-white"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
