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
  rewardName: string;
  qty?: string;
  imageUrl: string;
  kind: 'ticket' | 'token';
}

const TICKET_IMAGE_URL =
  'https://cdn-gop.garenanow.com/gop/app/0000/100/067/item/0821/160/228/logo.png';
const TICKET_X5_IMAGE_URL =
  'https://cdn-gop.garenanow.com/gop/app/0000/100/067/item/0400/052/525/logo.png';
const TOKEN_X20_IMAGE_URL =
  'https://cdn-gop.garenanow.com/gop/app/0000/100/067/item/0400/052/516/logo.png';

const MILESTONES: Milestone[] = [
  {
    value: 100,
    label: '100',
    rewardName: 'Ticket de la Suerte',
    imageUrl: TICKET_IMAGE_URL,
    kind: 'ticket',
  },
  {
    value: 500,
    label: '500',
    rewardName: 'Ticket de la Suerte',
    qty: 'x5',
    imageUrl: TICKET_X5_IMAGE_URL,
    kind: 'ticket',
  },
  {
    value: 1000,
    label: '1,000',
    rewardName: 'Token Universal Arma Evo',
    qty: 'x20',
    imageUrl: TOKEN_X20_IMAGE_URL,
    kind: 'token',
  },
];

function computeBarPercent(points: number, isLoggedIn: boolean): number {
  if (!isLoggedIn || points <= 0) return 0;
  if (points >= MAX_MILESTONE) return 100;
  if (points <= 100) {
    return (points / 100) * (100 / 3);
  }
  if (points <= 500) {
    return 100 / 3 + ((points - 100) / 400) * (100 / 3);
  }
  return 200 / 3 + ((points - 500) / 500) * (100 / 3);
}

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
      <div className="relative mb-2 md:mb-3 md:max-w-[464px]">
        <div
          aria-hidden="true"
          className="absolute h-full w-full rounded-md bg-[url('https://assets.garena.com/gop/mshop/www/live/assets/freefire-freeitem-bg-dark-78f12f2c.png')] bg-cover bg-right-top bg-no-repeat"
        />
        <div className="relative flex h-full w-full justify-between px-[18px] py-4">
          <div className="flex flex-col items-start justify-center">
            <div className="mb-0.5 text-base/none font-bold text-text-title">
              Ticket de la Suerte GRATIS
            </div>
            <div className="mb-3 text-xs/4 text-text-secondary">
              Claim your exclusive free items
            </div>
            <button
              type="button"
              onClick={handleClaimClick}
              disabled={isLoggedIn && claimed}
              className={`inline-flex h-7 min-w-[80px] items-center justify-center gap-1.5 rounded-md border-0 px-3 py-1 text-center text-xs font-medium leading-none transition-colors ${
                isLoggedIn && claimed
                  ? 'cursor-default bg-[#6f3334] text-[#b4807f]'
                  : 'cursor-pointer bg-primary-red text-white hover:bg-primary-red-hover'
              }`}
            >
              {isLoggedIn && claimed ? 'Claimed' : 'Claim'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            className="flex cursor-pointer flex-col items-center justify-center border-none bg-transparent p-0"
          >
            <div className="mb-2 flex h-[60px] w-[60px] items-center justify-center overflow-hidden rounded-xl border-0 bg-bg-base">
              <TicketVoucherIcon cover />
            </div>
            <div className="flex items-center text-2xs/none">
              <div className="max-w-20 truncate font-medium text-[#d4d4de]">
                Ticket de la Suerte
              </div>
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
            </div>
          </button>
        </div>
      </div>

      {/* Cumulative Top-up Progress Card */}
      <div className="flex flex-col gap-3 rounded-[5px] bg-bg-panel p-3 outline outline-1 -outline-offset-1 outline-line">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1">
            <div className="text-base/none font-bold text-text-title md:text-xl/none">
              {isEN ? 'Cumulative Top-up' : 'Recarga acumulada'}
            </div>
            <button
              type="button"
              aria-label={isEN ? 'terms and conditions' : 'términos y condiciones'}
              onClick={() => setShowHelpModal(true)}
              className="block cursor-pointer rounded-full border-0 bg-transparent p-0 text-sm text-icon transition-opacity hover:opacity-70 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-0 focus-visible:outline-box-border-focus"
            >
              <svg width="1em" height="1em" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                <g clipPath="url(#clip0_topup_help)">
                  <path d="M4.8999 5.39848C4.89981 4.44579 5.67209 3.67344 6.62478 3.67344H7.37471C8.33038 3.67344 9.09977 4.45392 9.09971 5.40371C9.09967 6.05546 8.73195 6.65677 8.14619 6.94967L7.57416 7.23571C7.49793 7.27382 7.44978 7.35173 7.44978 7.43695V7.49844C7.44978 7.78839 7.21473 8.02344 6.92478 8.02344C6.63483 8.02344 6.39978 7.78839 6.39978 7.49844V7.43695C6.39978 6.95403 6.67262 6.51255 7.10456 6.29657L7.6766 6.01053C7.90385 5.8969 8.0497 5.66087 8.04971 5.40365C8.04973 5.0279 7.74459 4.72344 7.37471 4.72344H6.62478C6.25203 4.72344 5.94987 5.02563 5.9499 5.39838C5.94993 5.68833 5.7149 5.9234 5.42495 5.92343C5.135 5.92346 4.89993 5.68843 4.8999 5.39848Z" fill="currentColor" />
                  <path d="M6.9999 10.1484C7.3865 10.1484 7.6999 9.83504 7.6999 9.44844C7.6999 9.06184 7.3865 8.74844 6.9999 8.74844C6.6133 8.74844 6.2999 9.06184 6.2999 9.44844C6.2999 9.83504 6.6133 10.1484 6.9999 10.1484Z" fill="currentColor" />
                  <path fillRule="evenodd" clipRule="evenodd" d="M0.524902 6.99844C0.524902 3.42239 3.42386 0.523438 6.9999 0.523438C10.5759 0.523438 13.4749 3.42239 13.4749 6.99844C13.4749 10.5745 10.5759 13.4734 6.9999 13.4734C3.42386 13.4734 0.524902 10.5745 0.524902 6.99844ZM6.9999 1.57344C4.00376 1.57344 1.5749 4.00229 1.5749 6.99844C1.5749 9.99458 4.00376 12.4234 6.9999 12.4234C9.99605 12.4234 12.4249 9.99458 12.4249 6.99844C12.4249 4.00229 9.99605 1.57344 6.9999 1.57344Z" fill="currentColor" />
                </g>
                <defs>
                  <clipPath id="clip0_topup_help">
                    <rect width="14" height="14" fill="currentColor" />
                  </clipPath>
                </defs>
              </svg>
            </button>
            <div className="grow" />
            <button
              type="button"
              onClick={() => setShowRewardsModal(true)}
              className="cursor-pointer border-0 bg-transparent p-0 text-end text-sm/none font-bold text-primary-red transition-opacity hover:opacity-80 md:text-base/none"
            >
              {isEN ? 'View available rewards' : 'Ver recompensas disponibles'}
            </button>
          </div>

          <div className="flex items-center text-xs/none text-text-secondary md:text-sm/none">
            <svg width="1em" height="1em" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg" className="me-1 shrink-0">
              <path d="M3.90005 5.85005C3.65152 5.85005 3.45005 6.05152 3.45005 6.30005C3.45005 6.54858 3.65152 6.75005 3.90005 6.75005L8.10005 6.75005C8.34858 6.75005 8.55005 6.54858 8.55005 6.30005C8.55005 6.05152 8.34858 5.85005 8.10005 5.85005L3.90005 5.85005Z" fill="currentColor" />
              <path d="M3.90005 7.95005C3.65152 7.95005 3.45005 8.15152 3.45005 8.40005C3.45005 8.64858 3.65152 8.85005 3.90005 8.85005H6.00005C6.24858 8.85005 6.45005 8.64858 6.45005 8.40005C6.45005 8.15152 6.24858 7.95005 6.00005 7.95005H3.90005Z" fill="currentColor" />
              <path fillRule="evenodd" clipRule="evenodd" d="M4.20005 0.599976C4.44858 0.599976 4.65005 0.801447 4.65005 1.04998V1.20005H7.35005V1.04998C7.35005 0.801447 7.55152 0.599976 7.80005 0.599976C8.04858 0.599976 8.25005 0.801447 8.25005 1.04998V1.20005H9.60005C10.3456 1.20005 10.95 1.80446 10.95 2.55005V9.15005C10.95 10.227 10.077 11.1 9.00005 11.1H3.00005C1.92309 11.1 1.05005 10.227 1.05005 9.15005V2.55005C1.05005 1.80446 1.65446 1.20005 2.40005 1.20005H3.75005V1.04998C3.75005 0.801447 3.95152 0.599976 4.20005 0.599976ZM7.35005 2.10005V2.24998C7.35005 2.4985 7.55152 2.69998 7.80005 2.69998C8.04858 2.69998 8.25005 2.4985 8.25005 2.24998V2.10005H9.60005C9.84858 2.10005 10.05 2.30152 10.05 2.55005V3.6002H1.95005V2.55005C1.95005 2.30152 2.15152 2.10005 2.40005 2.10005H3.75005V2.24998C3.75005 2.4985 3.95152 2.69998 4.20005 2.69998C4.44858 2.69998 4.65005 2.4985 4.65005 2.24998V2.10005H7.35005ZM10.05 4.5002H1.95005V9.15005C1.95005 9.72995 2.42015 10.2 3.00005 10.2H9.00005C9.57995 10.2 10.05 9.72995 10.05 9.15005V4.5002Z" fill="currentColor" />
            </svg>
            <span>23/12/2026, 1:00:00 a.m. - 4/1/2027, 12:59:00 a.m.</span>
          </div>

          {isLoggedIn && (
            <div className="flex items-center text-xs/none text-text-primary md:text-base/none">
              <span className="me-0.5 md:font-medium">
                {isEN ? 'Points earned:' : 'Puntos adquiridos:'}
              </span>
              <span className="font-['Inter'] font-medium text-primary-red">
                {effectivePoints.toLocaleString('en-US')}
              </span>
              <span className="font-['Inter'] font-medium text-text-primary">/1,000</span>
              <img
                className="ms-1 h-3.5 w-3.5 md:-mt-1 md:h-4 md:w-4"
                src="https://cdn-gop.garenanow.com/gop/app/0000/100/067/point.png"
                alt=""
              />
            </div>
          )}
        </div>

        {/* Progress Track */}
        <div
          className={`overflow-x-auto pb-4 [scrollbar-width:thin] ${
            isLoggedIn && effectivePoints === 0 ? 'pt-7' : 'pt-2'
          }`}
        >
          <div className="relative flex w-max min-w-full items-start justify-between gap-2 md:gap-[100px] md:px-[78px]">
            {isLoggedIn && effectivePoints === 0 && (
              <div className="pointer-events-none absolute inset-x-[22px] top-0 z-[3] md:inset-x-[100px]">
                <div className="relative w-0">
                  <div className="absolute left-0 top-0 -translate-x-1/2 -translate-y-[28px]">
                    <svg
                      className="pointer-events-none absolute left-1/2 top-full -translate-x-1/2 fill-text-primary"
                      aria-hidden="true"
                      width="8"
                      height="8"
                      viewBox="0 0 8 8"
                    >
                      <path stroke="none" d="M0,0 H8 L4,4 Q4,4 4,4 Z" />
                    </svg>
                    <div className="flex items-center gap-1 rounded-full bg-text-primary px-2 py-1 text-xs/none font-medium text-bg-base">
                      <img
                        className="h-3 w-3"
                        src="https://cdn-gop.garenanow.com/gop/app/0000/100/067/point.png"
                        alt=""
                      />
                      <span className="font-['Inter']">0</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="absolute inset-x-0 top-0.5 flex h-2.5 rounded-full bg-[#D9D9D9]">
              <div
                className={`h-full w-[22px] rounded-s-full transition-colors duration-300 md:w-[100px] ${
                  isLoggedIn && effectivePoints > 0 ? 'bg-primary-red' : ''
                }`}
              />
              <div className="flex-1">
                <div
                  className={`h-full bg-primary-red transition-all duration-700 ease-out ${
                    barPct >= 100 ? '' : 'rounded-e-full'
                  }`}
                  style={{ width: `${barPct}%` }}
                />
              </div>
              <div
                className={`h-full w-[22px] rounded-e-full transition-colors duration-300 md:w-[100px] ${
                  isLoggedIn && effectivePoints >= MAX_MILESTONE ? 'bg-primary-red' : ''
                }`}
              />
            </div>

            {/* Dot 0 */}
            <div className="relative z-[1] flex w-11 shrink-0 flex-col items-center gap-3">
              <div className="relative h-3.5 w-3.5 shrink-0">
                <div
                  className={`absolute h-3.5 w-3.5 rounded-full transition-colors duration-300 ${
                    isLoggedIn && effectivePoints > 0 ? 'bg-primary-red' : 'bg-[#D9D9D9]'
                  }`}
                />
                <div className="absolute inset-1 h-1.5 w-1.5 rounded-full bg-white" />
              </div>
              <div
                className={`font-['Inter'] text-2xs md:text-xs/none ${
                  isLoggedIn && effectivePoints > 0 ? 'text-primary-red' : 'text-text-primary'
                }`}
              >
                0
              </div>
            </div>

            {MILESTONES.map((m) => {
              const reached = isLoggedIn && effectivePoints >= m.value;
              return (
                <div key={m.value} className="relative z-[1] flex w-11 shrink-0 flex-col items-center gap-1">
                  <div className="relative h-3.5 w-3.5 shrink-0">
                    <div
                      className={`absolute h-3.5 w-3.5 rounded-full transition-colors duration-300 ${
                        reached ? 'bg-primary-red' : 'bg-[#D9D9D9]'
                      }`}
                    />
                    <div className="absolute inset-1 h-1.5 w-1.5 rounded-full bg-white" />
                  </div>
                  <div>
                    <div
                      className={`relative h-11 w-11 shrink-0 overflow-hidden rounded bg-bg-popup p-1.5 outline outline-1 -outline-offset-1 transition-colors ${
                        reached ? 'outline-primary-red' : 'outline-line'
                      }`}
                    >
                      <img
                        src={m.imageUrl}
                        alt={m.qty ? `${m.rewardName} ${m.qty}` : m.rewardName}
                        className="h-full w-full object-contain"
                      />
                    </div>
                  </div>
                  <div
                    className={`font-['Inter'] text-2xs md:text-xs/none ${
                      reached ? 'text-primary-red' : 'text-text-primary'
                    }`}
                  >
                    {m.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {!isLoggedIn ? (
          <div className="text-xs/none text-text-secondary md:text-sm/none">
            *{' '}
            <button
              type="button"
              onClick={onRequireLogin}
              className="cursor-pointer border-0 bg-transparent p-0 font-bold text-text-primary hover:underline"
            >
              {isEN ? 'Log in' : 'Inicia sesión'}
            </button>{' '}
            {isEN
              ? 'to track the cumulative progress of your top-ups'
              : 'para seguir el progreso acumulado de tus recargas'}
          </div>
        ) : nextMilestone ? (
          <div className="text-xs/none text-text-primary md:text-sm/none">
            {isEN ? (
              <>
                <span>You need </span>
                <strong className="font-['Inter'] font-medium text-primary-red">
                  <span>{missingPoints.toLocaleString('en-US')}</span>
                </strong>
                <span> more to reach </span>
                <span className="font-medium text-primary-red">
                  <span>+{nextRewardLabel}</span>
                </span>
              </>
            ) : (
              <>
                <span>Te faltan </span>
                <strong className="font-['Inter'] font-medium text-primary-red">
                  <span>{missingPoints.toLocaleString('en-US')}</span>
                </strong>
                <span> para llegar a </span>
                <span className="font-medium text-primary-red">
                  <span>+{nextRewardLabel}</span>
                </span>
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
