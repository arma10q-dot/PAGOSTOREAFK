import React, { useEffect, useLayoutEffect, useState } from 'react';

export interface RegionItem {
  id: string;
  name: string;
}

export const REGIONS: RegionItem[] = [
  { id: 'AR', name: 'Argentina' },
  { id: 'BO', name: 'Bolivia' },
  { id: 'CL', name: 'Chile' },
  { id: 'CO', name: 'Colombia' },
  { id: 'CR', name: 'Costa Rica' },
  { id: 'DO', name: 'República Dominicana' },
  { id: 'EC', name: 'Ecuador' },
  { id: 'SV', name: 'El Salvador' },
  { id: 'GT', name: 'Guatemala' },
  { id: 'MX', name: 'México' },
  { id: 'NI', name: 'Nicaragua' },
  { id: 'PA', name: 'Panamá' },
  { id: 'PY', name: 'Paraguay' },
  { id: 'PE', name: 'Perú' },
  { id: 'LATAM', name: 'Resto de LATAM' },
  { id: 'UY', name: 'Uruguay' },
];

export function LocationPinIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path
        d="M12 21.25C12 21.25 18.5 15.65 18.5 10.25C18.5 6.66015 15.5899 3.75 12 3.75C8.41015 3.75 5.5 6.66015 5.5 10.25C5.5 15.65 12 21.25 12 21.25Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="10" r="2.5" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

export function RegionFlag({ regionId, className = 'w-5 h-3.5 shrink-0' }: { regionId: string; className?: string }) {
  switch (regionId) {
    case 'LATAM':
      return <LocationPinIcon className="h-4 w-4 shrink-0 text-[#b0b0b8]" />;
    case 'AR':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="24" height="16" fill="#74ACDF" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="1.7" fill="#F6B40E" />
        </svg>
      );
    case 'BO':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="24" height="5.33" fill="#D52B1E" />
          <rect y="5.33" width="24" height="5.34" fill="#F9E300" />
          <rect y="10.67" width="24" height="5.33" fill="#007934" />
        </svg>
      );
    case 'CL':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="24" height="8" fill="#FFFFFF" />
          <rect y="8" width="24" height="8" fill="#D52B1E" />
          <rect width="8.5" height="8" fill="#0039A6" />
          <polygon points="4.25,2 4.8,3.6 6.4,3.6 5.1,4.5 5.6,6.1 4.25,5.1 2.9,6.1 3.4,4.5 2.1,3.6 3.7,3.6" fill="#FFFFFF" />
        </svg>
      );
    case 'CO':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="24" height="8" fill="#FCD116" />
          <rect y="8" width="24" height="4" fill="#003893" />
          <rect y="12" width="24" height="4" fill="#CE1126" />
        </svg>
      );
    case 'CR':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="24" height="16" fill="#002B7F" />
          <rect y="2.6" width="24" height="10.8" fill="#FFFFFF" />
          <rect y="5.2" width="24" height="5.6" fill="#CE1126" />
        </svg>
      );
    case 'DO':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect width="10" height="6.5" fill="#002D62" />
          <rect x="14" width="10" height="6.5" fill="#CE1126" />
          <rect y="9.5" width="10" height="6.5" fill="#CE1126" />
          <rect x="14" y="9.5" width="10" height="6.5" fill="#002D62" />
          <rect x="11" y="7" width="2" height="2" fill="#006847" />
        </svg>
      );
    case 'EC':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="24" height="8" fill="#FFD100" />
          <rect y="8" width="24" height="4" fill="#0033A0" />
          <rect y="12" width="24" height="4" fill="#EF3340" />
          <circle cx="12" cy="8" r="1.5" fill="#8C6239" />
        </svg>
      );
    case 'SV':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="24" height="5.33" fill="#0F47AF" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#0F47AF" />
          <circle cx="12" cy="8" r="1.4" fill="#D4AF37" />
        </svg>
      );
    case 'GT':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="8" height="16" fill="#4997D0" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#4997D0" />
          <circle cx="12" cy="8" r="1.6" fill="#749E48" />
        </svg>
      );
    case 'MX':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="8" height="16" fill="#006847" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#CE1126" />
          <circle cx="12" cy="8" r="1.7" fill="#7E522B" />
        </svg>
      );
    case 'NI':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="24" height="5.33" fill="#0067C6" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#0067C6" />
          <polygon points="12,6.6 13.4,9.2 10.6,9.2" fill="#E5C100" />
        </svg>
      );
    case 'PA':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="12" height="8" fill="#FFFFFF" />
          <rect x="12" width="12" height="8" fill="#D21034" />
          <rect y="8" width="12" height="8" fill="#005293" />
          <rect x="12" y="8" width="12" height="8" fill="#FFFFFF" />
          <circle cx="6" cy="4" r="1.4" fill="#005293" />
          <circle cx="18" cy="12" r="1.4" fill="#D21034" />
        </svg>
      );
    case 'PY':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="24" height="5.33" fill="#D52B1E" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#0038A8" />
          <circle cx="12" cy="8" r="1.4" fill="#E6B800" />
        </svg>
      );
    case 'PE':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="8" height="16" fill="#D91023" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#D91023" />
        </svg>
      );
    case 'UY':
      return (
        <svg viewBox="0 0 24 16" className={`${className} rounded-[2px]`}>
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect y="2" width="24" height="1.8" fill="#0038A8" />
          <rect y="5.6" width="24" height="1.8" fill="#0038A8" />
          <rect y="9.2" width="24" height="1.8" fill="#0038A8" />
          <rect y="12.8" width="24" height="1.8" fill="#0038A8" />
          <rect width="9" height="8" fill="#FFFFFF" />
          <circle cx="4.5" cy="4" r="2" fill="#FCD116" />
        </svg>
      );
    default:
      return <LocationPinIcon className="h-4 w-4 shrink-0 text-[#b0b0b8]" />;
  }
}

interface RegionModalProps {
  open: boolean;
  anchorRef?: React.RefObject<HTMLButtonElement | null>;
  currentRegion: RegionItem;
  currentLang: 'ES' | 'EN';
  onClose: () => void;
  onSave: (region: RegionItem, lang: 'ES' | 'EN') => void;
}

export default function RegionModal({
  open,
  anchorRef,
  currentRegion,
  currentLang,
  onClose,
  onSave,
}: RegionModalProps) {
  const [draftRegion, setDraftRegion] = useState<RegionItem>(currentRegion);
  const [draftLang, setDraftLang] = useState<'ES' | 'EN'>(currentLang);
  const [desktopPos, setDesktopPos] = useState<{ top: number; right: number } | null>(null);

  useEffect(() => {
    if (open) {
      setDraftRegion(currentRegion);
      setDraftLang(currentLang);
    }
  }, [open, currentRegion, currentLang]);

  useLayoutEffect(() => {
    if (!open) {
      setDesktopPos(null);
      return;
    }

    const updatePosition = () => {
      if (window.innerWidth < 640 || !anchorRef?.current) {
        setDesktopPos(null);
        return;
      }
      const rect = anchorRef.current.getBoundingClientRect();
      setDesktopPos({
        top: Math.round(rect.bottom + 8),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, anchorRef]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isEN = draftLang === 'EN';

  return (
    <div
      className="fixed inset-0 z-[100002] flex items-end justify-center bg-black/60 sm:block sm:bg-transparent"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={
          desktopPos
            ? {
                position: 'fixed',
                top: `${desktopPos.top}px`,
                right: `${desktopPos.right}px`,
              }
            : undefined
        }
        className="flex w-full max-w-none flex-col overflow-hidden rounded-t-2xl border-t border-[#3a3a47] bg-[#272731] shadow-2xl sm:fixed sm:right-14 sm:top-14 sm:w-[360px] sm:max-w-[calc(100vw-24px)] sm:rounded-xl sm:border"
      >
        <div className="relative flex shrink-0 items-center justify-center border-b border-[#353542] px-4 py-3.5 sm:hidden">
          <button
            type="button"
            onClick={onClose}
            aria-label={isEN ? 'Close' : 'Cerrar'}
            className="absolute left-3.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border-none bg-transparent text-[#c8c8d2] transition-colors hover:bg-[#353542] hover:text-white"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
          <span className="text-[15px] font-bold text-white">
            {isEN ? 'Language/Region' : 'Idioma/Región'}
          </span>
        </div>

        <div className="max-h-[min(365px,55vh)] overflow-y-scroll p-5 pb-3 sm:max-h-[min(336px,60vh)]">
          <div className="mb-2.5 text-sm font-bold text-white">{isEN ? 'Language' : 'Idioma'}</div>
          <div className="mb-4 grid grid-cols-2 gap-2.5">
            {(['ES', 'EN'] as const).map((lang) => {
              const active = draftLang === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setDraftLang(lang)}
                  className={`flex h-11 cursor-pointer items-center rounded-lg px-3.5 text-sm font-medium text-white transition-colors ${
                    active
                      ? 'border border-[#e53e3e] bg-[#2d232b]'
                      : 'border border-[#454552] bg-[#353542] hover:border-[#5a5a68]'
                  }`}
                >
                  {lang}
                </button>
              );
            })}
          </div>

          <div className="mb-2.5 text-sm font-bold text-white">{isEN ? 'Region' : 'Región'}</div>
          <div className="grid grid-cols-2 gap-2.5">
            {REGIONS.map((region) => {
              const active = draftRegion.id === region.id;
              const displayName =
                region.id === 'LATAM' && isEN ? 'Rest of LATAM' : region.name;
              return (
                <button
                  key={region.id}
                  type="button"
                  onClick={() => setDraftRegion(region)}
                  className={`flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] leading-tight font-medium text-white transition-colors ${
                    active
                      ? 'border border-[#e53e3e] bg-[#2d232b]'
                      : 'border border-[#454552] bg-[#353542] hover:border-[#5a5a68]'
                  }`}
                >
                  <RegionFlag regionId={region.id} />
                  <span className="break-words">{displayName}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="shrink-0 bg-[#272731] px-5 pb-4 pt-3">
          <button
            type="button"
            onClick={() => onSave(draftRegion, draftLang)}
            className="w-full cursor-pointer rounded-lg border-none bg-[#e53e3e] py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#c53030]"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
