import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface HistoryPlayerItem {
  id: string;
  nickname: string;
}

interface PlayerHistoryDropdownProps {
  open: boolean;
  isEN: boolean;
  iconSrc: string;
  items: HistoryPlayerItem[];
  onSelect: (item: HistoryPlayerItem) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  dropdownId?: string;
}

function TrashIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

export default function PlayerHistoryDropdown({
  open,
  isEN,
  iconSrc,
  items,
  onSelect,
  onDelete,
  onClose,
  dropdownId,
}: PlayerHistoryDropdownProps) {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const visibleItems = items.slice(0, 3);

  const listContent =
    visibleItems.length === 0 ? (
      <div className="px-4 py-6 text-center text-sm text-[#9c9ca6]">
        {isEN ? 'No recent lookups yet.' : 'No hay consultas recientes todavía.'}
      </div>
    ) : (
      <div className="divide-y divide-[#3a3a47]">
        {visibleItems.map((item) => (
          <div
            key={item.id}
            role="button"
            tabIndex={0}
            onClick={() => onSelect(item)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(item);
              }
            }}
            className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-white/5"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <img
                src={iconSrc}
                alt="Free Fire"
                className="h-11 w-11 shrink-0 rounded-full object-cover"
              />
              <div className="min-w-0 text-left">
                <div className="truncate text-[14px] font-bold leading-snug text-white">
                  {isEN ? 'Username:' : 'Nombre de usuario:'} {item.nickname}
                </div>
                <div className="mt-0.5 text-[12px] text-[#b0b0b8]">
                  {isEN ? 'Player ID:' : 'ID de Jugador:'} <span className="font-['Inter']">{item.id}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              aria-label={`Eliminar ${item.id}`}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(item.id);
              }}
              className="shrink-0 cursor-pointer rounded p-1.5 text-[#9c9ca6] transition-colors hover:text-[#e53e3e]"
            >
              <TrashIcon />
            </button>
          </div>
        ))}
      </div>
    );

  if (isMobile) {
    return createPortal(
      <div
        data-history-sheet="true"
        className="fixed inset-0 z-[100005] flex items-end justify-center bg-black/60"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          id={dropdownId}
          className="flex w-full flex-col overflow-hidden rounded-t-2xl border-t border-[#3a3a47] bg-[#272731] shadow-2xl"
        >
          <div className="relative flex shrink-0 items-center justify-center border-b border-[#3a3a47] px-4 py-3.5">
            <button
              type="button"
              onClick={onClose}
              aria-label={isEN ? 'Close' : 'Cerrar'}
              className="absolute left-3.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border-none bg-transparent text-[#c8c8d2] transition-colors hover:bg-[#353542] hover:text-white"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
            <span className="text-[16px] font-bold text-white">Select Player ID</span>
          </div>
          <div className="max-h-[60vh] overflow-y-auto pb-2">{listContent}</div>
        </div>
      </div>,
      document.body
    );
  }

  return (
    <div
      id={dropdownId}
      className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-lg border border-[#3a3a45]/80 bg-[#25252f] shadow-2xl"
    >
      {visibleItems.length === 0 ? (
        <div className="px-4 py-4 text-center text-xs text-text-secondary">
          {isEN ? 'No recent lookups yet.' : 'No hay consultas recientes todavía.'}
        </div>
      ) : (
        <div className="divide-y divide-[#333340]/70 py-1">
          {visibleItems.map((item) => (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(item);
                }
              }}
              className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-white/5"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <img
                  src={iconSrc}
                  alt="Free Fire"
                  className="h-11 w-11 shrink-0 rounded-full object-cover"
                />
                <div className="min-w-0 text-left">
                  <div className="text-[14px] font-semibold leading-snug text-white">
                    {isEN ? 'Username:' : 'Nombre de usuario:'}
                  </div>
                  <div className="truncate text-[14px] font-semibold leading-snug text-white">
                    {item.nickname}
                  </div>
                  <div className="mt-0.5 text-xs text-[#b0b0b8]">
                    {isEN ? 'Player ID:' : 'ID de Jugador:'} {item.id}
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label={`Eliminar ${item.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(item.id);
                }}
                className="shrink-0 cursor-pointer rounded p-1.5 text-[#8e8e9c] transition-colors hover:text-[#e53e3e]"
              >
                <TrashIcon />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
