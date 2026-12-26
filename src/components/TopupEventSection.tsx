import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

// Event automatically expires on January 4, 2027 at 12:59:00 a.m.
const EVENT_END_MS = new Date(2027, 0, 4, 0, 59, 0).getTime();

interface TopupEventSectionProps {
  isEN: boolean;
  isLoggedIn: boolean;
  points: number;
  claimed: boolean;
  onClaim: () => void;
  onRequireLogin: () => void;
}

const MAX_MILESTONE = 1000;

interface Milestone {
  value: number;
  label: string;
  positionPct: number;
  rewardName: string;
  qty?: string;
  kind: 'ticket' | 'token';
}

const MILESTONES: Milestone[] = [
  {
    value: 100,
    label: '100',
    positionPct: 35,
    rewardName: 'Ticket de la Suerte',
    kind: 'ticket',
  },
  {
    value: 500,
    label: '500',
    positionPct: 62.5,
    rewardName: 'Ticket de la Suerte',
    qty: 'x5',
    kind: 'ticket',
  },
  {
    value: 1000,
    label: '1,000',
    positionPct: 90,
    rewardName: 'Token Universal Arma Evo',
    qty: 'x20',
    kind: 'token',
  },
];

function computeBarPercent(points: number, isLoggedIn: boolean): number {
  if (!isLoggedIn || points <= 0) return 0;
  if (points >= MAX_MILESTONE) return 100;
  if (points <= 100) {
    return 10 + (points / 100) * 25;
  }
  if (points <= 500) {
    return 35 + ((points - 100) / 400) * 27.5;
  }
  return 62.5 + ((points - 500) / 500) * 27.5;
}

const TICKET_IMAGE_URL =
  'https://cdn-gop.garenanow.com/gop/app/0000/100/067/item/0821/160/228/logo.png';
const TOKEN_X20_IMAGE_URL =
  'https://cdn-gop.garenanow.com/gop/app/0000/100/067/item/0400/052/516/logo.png';

function TicketVoucherIcon({ cover = false }: { cover?: boolean }) {
  return (
    <img
      src={TICKET_IMAGE_URL}
      alt="Ticket de la Suerte"
      className={`pointer-events-none h-full w-full ${cover ? 'object-cover' : 'object-contain'}`}
    />
  );
}

function TokenHexIcon() {
  return (
    <img
      src={TOKEN_X20_IMAGE_URL}
      alt="Token x20"
      className="pointer-events-none h-full w-full object-contain"
    />
  );
}

function SmallDiamondIcon() {
  return (
    <img
      src="https://cdn-gop.garenanow.com/gop/app/0000/100/067/point.png"
      alt="Diamantes"
      className="ms-1 inline-block h-3.5 w-3.5 object-contain md:-mt-1 md:h-4 md:w-4"
    />
  );
}

function TierMedalBadge({ tier }: { tier: number }) {
  const palette =
    tier === 100
      ? { outer: '#9b5e2e', inner: '#c6834b', stroke: '#74431e' }
      : tier === 500
        ? { outer: '#b8bcc4', inner: '#e5e7eb', stroke: '#8c929e' }
        : { outer: '#eab308', inner: '#fde047', stroke: '#b45309' };

  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
      <path
        d="M12 1.8L14.2 3.3L16.9 3.1L17.9 5.6L20.3 6.8L19.9 9.4L21.5 11.6L19.9 13.8L20.3 16.4L17.9 17.6L16.9 20.1L14.2 19.9L12 21.4L9.8 19.9L7.1 20.1L6.1 17.6L3.7 16.4L4.1 13.8L2.5 11.6L4.1 9.4L3.7 6.8L6.1 5.6L7.1 3.1L9.8 3.3L12 1.8Z"
        fill={palette.outer}
        stroke={palette.stroke}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="11.6" r="5.6" fill={palette.inner} fillOpacity="0.8" />
    </svg>
  );
}

export default function TopupEventSection({
  isEN,
  isLoggedIn,
  points,
  claimed,
  onClaim,
  onRequireLogin,
}: TopupEventSectionProps) {
  const [showClaimedModal, setShowClaimedModal] = useState(false);
  const [showRewardsModal, setShowRewardsModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [expired, setExpired] = useState<boolean>(() => Date.now() >= EVENT_END_MS);

  useEffect(() => {
    if (expired) return;
    const checkExpiry = () => {
      if (Date.now() >= EVENT_END_MS) {
        setExpired(true);
      }
    };
    checkExpiry();
    const timer = window.setInterval(checkExpiry, 30_000);
    return () => window.clearInterval(timer);
  }, [expired]);

  if (expired) return null;

  const barPct = computeBarPercent(points, isLoggedIn);
  const effectivePoints = isLoggedIn ? points : 0;
  const nextMilestone = MILESTONES.find((m) => effectivePoints < m.value) ?? null;
  const missingPoints = nextMilestone ? nextMilestone.value - effectivePoints : 0;
  const nextRewardLabel = nextMilestone
    ? nextMilestone.qty
      ? `${nextMilestone.rewardName} ${nextMilestone.qty}`
      : nextMilestone.rewardName
    : '';

  const handleClaimClick = () => {
    if (!isLoggedIn) {
      onRequireLogin();
      return;
    }
    if (claimed) return;
    onClaim();
    setShowClaimedModal(true);
  };

  return (
    <div className="mb-7 flex flex-col gap-4">
      {/* Free Luck Ticket Card */}
      <div className="relative w-full overflow-hidden rounded-[8px] border border-[#32323d] bg-gradient-to-r from-[#2c2c38] via-[#262631] to-[#2e2e3b] px-5 py-4 md:w-[calc(50%-8px)]">
        {/* Top-left corner diagonal accent lines */}
        <svg
          aria-hidden="true"
          viewBox="0 0 36 22"
          className="pointer-events-none absolute left-0 top-0 h-[22px] w-[36px] opacity-[0.22]"
          fill="none"
        >
          <path
            d="M19 -1 L4 14 M29 -1 L18 10"
            stroke="#d4d4df"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>

        {/* Bottom-right corner diagonal accent lines */}
        <svg
          aria-hidden="true"
          viewBox="0 0 46 42"
          className="pointer-events-none absolute bottom-0 right-0 h-[42px] w-[46px] opacity-[0.22]"
          fill="none"
        >
          <path
            d="M28 24 L9 43 M47 8 L17 38 M47 26 L31 42"
            stroke="#d4d4df"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>

        {/* Stylized F watermark matching Pagostore with serrated left teeth */}
        <svg
          aria-hidden="true"
          viewBox="0 0 210 122"
          className="pointer-events-none absolute right-[74px] top-0 h-full w-auto opacity-[0.16]"
          fill="none"
        >
          {/* Outer serrated frame + double-line top bar */}
          <path
            d="M12 124 L37 107 L19 105 L43 87 L24 85 L48 67 L29 65 L53 47 L38 45 L44 19 Q46 11 55 11 L166 11 L153 24 L74 24 Q65 24 62 33 L42 124"
            stroke="#d4d4df"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Inner parallel F with rounded inner notch */}
          <path
            d="M52 124 L72 41 Q75 31 85 31 L194 31 L170 61 L107 61 Q96 61 94 69 Q92 77 103 77 L172 77 L151 103 L85 103 L80 124"
            stroke="#d4d4df"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[16px] font-bold leading-snug text-white md:text-[17px]">
              Ticket de la Suerte GRATIS
            </div>
            <div className="mt-0.5 text-[12px] text-[#b8b8c4] md:text-[13px]">
              Claim your exclusive free items
            </div>
            <button
              type="button"
              onClick={handleClaimClick}
              disabled={isLoggedIn && claimed}
              className={`mt-3.5 inline-flex h-[34px] min-w-[92px] items-center justify-center rounded-[5px] border-none px-5 text-[13px] font-bold transition-colors ${
                isLoggedIn && claimed
                  ? 'cursor-default bg-[#6f3334] text-[#b4807f]'
                  : 'cursor-pointer bg-[#e53e3e] text-white hover:bg-[#cf2f27]'
              }`}
            >
              {isLoggedIn && claimed ? 'Claimed' : 'Claim'}
            </button>
          </div>

          <div className="flex shrink-0 flex-col items-center">
            <div className="mb-2 flex h-[60px] w-[60px] items-center justify-center overflow-hidden rounded-xl border border-[#3d3d4c] bg-[#1a1b24]">
              <TicketVoucherIcon cover />
            </div>
            <div className="flex items-center text-[11px] font-medium text-[#d4d4de]">
              <span>Ticket de la Su...</span>
              <button
                type="button"
                aria-label="Info Ticket"
                onClick={() => setShowHelpModal(true)}
                className="inline-flex cursor-pointer items-center border-none bg-transparent p-0 text-[13px] text-[#8f8fa0] transition-colors hover:text-white"
              >
                <svg
                  width="1em"
                  height="1em"
                  viewBox="0 0 80 80"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="ms-0.5 inline align-bottom text-icon"
                >
                  <path
                    d="M44 26C44 23.7909 42.2091 22 40 22C37.7909 22 36 23.7909 36 26C36 28.2091 37.7909 30 40 30C42.2091 30 44 28.2091 44 26Z"
                    fill="currentColor"
                  />
                  <path
                    d="M43 54C43 55.6569 41.6569 57 40 57C38.3431 57 37 55.6569 37 54V37C37 35.3431 38.3431 34 40 34C41.6569 34 43 35.3431 43 37V54Z"
                    fill="currentColor"
                  />
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M5 25C5 13.9543 13.9543 5 25 5H55C66.0457 5 75 13.9543 75 25V55C75 66.0457 66.0457 75 55 75H25C13.9543 75 5 66.0457 5 55V25ZM25 11H55C62.732 11 69 17.268 69 25V55C69 62.732 62.732 69 55 69H25C17.268 69 11 62.732 11 55V25C11 17.268 17.268 11 25 11Z"
                    fill="currentColor"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Cumulative Top-up Progress Card */}
      <div className="w-full rounded-[8px] border border-[#32323d] bg-[#25252f] px-4 py-4 md:px-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[18px] font-bold leading-tight text-white md:text-[20px]">
                {isEN ? 'Cumulative Top-up' : 'Recarga acumulada'}
              </span>
              <button
                type="button"
                aria-label={isEN ? 'Cumulative top-up help' : 'Ayuda de recarga acumulada'}
                onClick={() => setShowHelpModal(true)}
                className="flex h-[18px] w-[18px] cursor-pointer items-center justify-center rounded-full border border-[#8e8e9d] bg-transparent p-0 text-[11px] font-semibold leading-none text-[#b0b0be] transition-colors hover:border-white hover:text-white"
              >
                ?
              </button>
            </div>

            <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[#c2c2ce] md:text-[13px]">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-[#9c9cab]">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span>23/12/2026, 1:00:00 a.m. - 4/1/2027, 12:59:00 a.m.</span>
            </div>

            {isLoggedIn && (
              <div className="mt-1.5 flex items-center gap-1.5 text-[13px] text-[#d6d6e0]">
                <span>{isEN ? 'Points earned:' : 'Puntos adquiridos:'}</span>
                <span className="font-['Inter'] font-bold text-[#e53e3e]">
                  {effectivePoints.toLocaleString('en-US')}
                </span>
                <span className="font-['Inter'] text-[#c8c8d4]">/1,000</span>
                <SmallDiamondIcon />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowRewardsModal(true)}
            className="w-fit cursor-pointer border-none bg-transparent p-0 text-left text-[13px] font-bold text-[#e53e3e] transition-opacity hover:opacity-80 sm:text-[14px]"
          >
            {isEN ? 'View available rewards' : 'Ver recompensas disponibles'}
          </button>
        </div>

        {/* Horizontal progress track + dots + reward boxes */}
        <div className={`px-0.5 ${isLoggedIn && effectivePoints === 0 ? 'mt-9' : 'mt-5'}`}>
          <div className="relative h-[10px] w-full rounded-full bg-[#dedee5]">
            {isLoggedIn && effectivePoints === 0 && (
              <div
                className="pointer-events-none absolute -top-[34px] z-[3] flex -translate-x-1/2 flex-col items-center"
                style={{ left: '10%' }}
              >
                <div className="flex items-center gap-1 rounded-full bg-[#dcdce4] px-2.5 py-0.5 text-[12px] font-bold leading-tight text-[#22222d] shadow-md">
                  <img
                    src="https://cdn-gop.garenanow.com/gop/app/0000/100/067/point.png"
                    alt=""
                    className="h-3.5 w-3.5 object-contain"
                  />
                  <span className="font-['Inter']">0</span>
                </div>
                <span
                  aria-hidden="true"
                  className="-mt-[1px] h-0 w-0 border-x-[5px] border-t-[5px] border-x-transparent border-t-[#dcdce4]"
                />
              </div>
            )}

            <div
              className="h-full rounded-full bg-[#e53e3e] transition-all duration-700 ease-out"
              style={{ width: `${barPct}%` }}
            />

            {/* Dot 0 */}
            <span
              className={`absolute top-1/2 h-[14px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3.5px] bg-white transition-colors duration-300 ${
                isLoggedIn && effectivePoints > 0 ? 'border-[#e53e3e]' : 'border-[#b4b4c0]'
              }`}
              style={{ left: '10%' }}
            />

            {MILESTONES.map((m) => {
              const reached = isLoggedIn && effectivePoints >= m.value;
              return (
                <span
                  key={m.value}
                  className={`absolute top-1/2 h-[14px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3.5px] bg-white transition-colors duration-300 ${
                    reached ? 'border-[#e53e3e]' : 'border-[#b4b4c0]'
                  }`}
                  style={{ left: `${m.positionPct}%` }}
                />
              );
            })}
          </div>

          {/* Labels & reward boxes positioned directly below each dot */}
          <div className="relative mt-3 h-[74px] w-full">
            <div
              className={`absolute top-0 -translate-x-1/2 text-center font-['Inter'] text-[12px] font-medium ${
                isLoggedIn && effectivePoints > 0 ? 'text-[#e53e3e]' : 'text-[#dedee5]'
              }`}
              style={{ left: '10%' }}
            >
              0
            </div>

            {MILESTONES.map((m) => {
              const reached = isLoggedIn && effectivePoints >= m.value;
              return (
                <div
                  key={m.value}
                  className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
                  style={{ left: `${m.positionPct}%` }}
                >
                  <div
                    className={`relative flex h-[48px] w-[48px] items-center justify-center overflow-hidden rounded-[5px] border bg-[#30303c] p-1 transition-colors ${
                      reached ? 'border-[#e53e3e]/75 shadow-[0_0_10px_rgba(229,62,62,0.22)]' : 'border-[#3d3d4a]'
                    }`}
                  >
                    {m.kind === 'ticket' ? <TicketVoucherIcon /> : <TokenHexIcon />}
                    {m.qty && (
                      <span className="absolute bottom-0.5 right-1 text-[10px] font-bold leading-none text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                        {m.qty}
                      </span>
                    )}
                  </div>
                  <span
                    className={`mt-1.5 font-['Inter'] text-[12px] font-medium ${
                      reached ? 'text-[#e53e3e]' : 'text-[#dedee5]'
                    }`}
                  >
                    {m.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {!isLoggedIn ? (
          <div className="mt-2 text-[12px] text-[#b4b4c2]">
            *{' '}
            <button
              type="button"
              onClick={onRequireLogin}
              className="cursor-pointer border-none bg-transparent p-0 font-bold text-[#dedee5] hover:underline"
            >
              {isEN ? 'Log in' : 'Inicia sesión'}
            </button>{' '}
            {isEN
              ? 'to track the cumulative progress of your top-ups'
              : 'para seguir el progreso acumulado de tus recargas'}
          </div>
        ) : nextMilestone ? (
          <div className="mt-2 text-[13px] text-[#dedee5]">
            {isEN ? (
              <>
                You need{' '}
                <span className="font-['Inter'] font-bold text-[#e53e3e]">
                  {missingPoints.toLocaleString('en-US')}
                </span>{' '}
                more to reach{' '}
                <span className="font-bold text-[#e53e3e]">+{nextRewardLabel}</span>
              </>
            ) : (
              <>
                Te faltan{' '}
                <span className="font-['Inter'] font-bold text-[#e53e3e]">
                  {missingPoints.toLocaleString('en-US')}
                </span>{' '}
                para llegar a{' '}
                <span className="font-bold text-[#e53e3e]">+{nextRewardLabel}</span>
              </>
            )}
          </div>
        ) : null}
      </div>

      {/* Successfully Claimed Modal (exact match to screenshot) */}
      {showClaimedModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[100020] flex items-center justify-center bg-black/70 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowClaimedModal(false);
            }}
          >
            <div className="w-full max-w-[350px] rounded-xl border border-[#343440] bg-[#272731] px-6 py-7 text-center shadow-2xl">
              <div className="mx-auto mb-5 flex h-[68px] w-[68px] items-center justify-center">
                <svg
                  width="68"
                  height="68"
                  viewBox="0 0 68 68"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <circle cx="34" cy="34" r="30" stroke="#22c55e" strokeWidth="4.5" />
                  <path
                    d="M21 35L30 44L47 25"
                    stroke="#22c55e"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <h3 className="mb-3 text-[21px] font-bold leading-tight text-white">
                Successfully Claimed!
              </h3>
              <p className="mb-6 text-[14px] leading-[1.5] text-[#d5d5df]">
                <span className="font-semibold text-[#e53e3e]">Ticket de la Suerte</span> ha sido
                enviado a tu bandeja de correo. Si no puedes visualizarlo por favor vuelve a iniciar
                sesión.
              </p>
              <button
                type="button"
                onClick={() => setShowClaimedModal(false)}
                className="h-[44px] w-full cursor-pointer rounded-md border-none bg-[#e53e3e] text-[15px] font-bold text-white transition-colors hover:bg-[#cf2f27]"
              >
                OK
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Cumulative Top Up Event Rewards Modal (exact match to screenshot) */}
      {showRewardsModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[100020] flex items-center justify-center bg-black/70 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowRewardsModal(false);
            }}
          >
            <div className="w-full max-w-[360px] rounded-xl border border-[#32323e] bg-[#25252f] px-6 py-6 text-white shadow-2xl">
              <h3 className="mb-5 text-center text-[18px] font-bold leading-snug text-white">
                Cumulative Top Up Event Rewards
              </h3>

              <div className="flex flex-col gap-4">
                {MILESTONES.map((m) => {
                  const fullTitle = m.qty ? `${m.rewardName} ${m.qty}` : m.rewardName;
                  return (
                    <div key={m.value}>
                      <div className="mb-2 flex items-center gap-2 text-[16px] font-bold text-white">
                        <TierMedalBadge tier={m.value} />
                        <span className="font-['Inter']">{m.label}</span>
                        <SmallDiamondIcon />
                      </div>
                      <div className="ml-4 flex items-center gap-4 rounded-lg bg-[#1e1e27] px-4 py-4">
                        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
                          {m.kind === 'ticket' ? <TicketVoucherIcon /> : <TokenHexIcon />}
                          {m.qty && (
                            <span className="absolute -bottom-0.5 -right-1 text-[9px] font-bold leading-none text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                              {m.qty}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[15px] font-bold leading-snug text-white">
                            {fullTitle}
                          </div>
                          <div className="mt-1 text-[13px] leading-snug text-[#d0d0db]">
                            {fullTitle}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowRewardsModal(false)}
                className="mt-6 h-[44px] w-full cursor-pointer rounded-md border-none bg-[#e53e3e] text-[15px] font-bold text-white transition-colors hover:bg-[#cf2f27]"
              >
                OK
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Help Info Modal */}
      {showHelpModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[100020] flex items-center justify-center bg-black/70 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowHelpModal(false);
            }}
          >
            <div className="w-full max-w-[350px] rounded-xl border border-[#343440] bg-[#272731] p-5 text-white shadow-2xl">
              <h3 className="mb-2 text-[16px] font-bold">
                {isEN ? 'Cumulative Top-up' : 'Recarga acumulada'}
              </h3>
              <p className="mb-5 text-[13px] leading-relaxed text-[#c8c8d4]">
                {isEN
                  ? 'Every top-up adds diamond points to your current player ID progress bar. Each ID tracks its own cumulative points and claim status separately.'
                  : 'Cada recarga suma puntos a la barra del ID que tengas iniciado. Cada ID guarda su propio progreso acumulado y el estado de su Ticket de la Suerte por separado.'}
              </p>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="h-[40px] w-full cursor-pointer rounded-md border-none bg-[#e53e3e] text-[14px] font-bold text-white hover:bg-[#cf2f27]"
              >
                OK
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
