import React, { useEffect, useRef } from 'react';
import { TERMS_OF_SERVICE_EN_LINES, TERMS_OF_SERVICE_LINES } from '../data/termsText';

interface TermsOfServicePageProps {
  onClose: () => void;
}

const SECTION_HEADING_RE = /^\d+\.\s+[A-ZÁÉÍÓÚÑÜ;,.\s]+$/;
const SUB_ITEM_RE = /^\([a-z]{1,2}\)\s/;

function renderLines(lines: string[], keyPrefix: string) {
  return lines.map((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      return null;
    }

    if (SECTION_HEADING_RE.test(line)) {
      return (
        <h2
          key={`${keyPrefix}-${index}`}
          className={`${index === 0 ? 'mt-2' : 'mt-5'} mb-3 text-[15px] font-bold uppercase text-[#56544f] sm:text-[16px]`}
        >
          {line}
        </h2>
      );
    }

    const prevRaw = index > 0 ? lines[index - 1].trim() : '';
    const nextRaw = index < lines.length - 1 ? lines[index + 1].trim() : '';
    const isSubItem = SUB_ITEM_RE.test(line);
    const nextIsSubItem = SUB_ITEM_RE.test(nextRaw);
    const isClosingContinuation =
      line.startsWith('(colectivamente,') || line.startsWith('(collectively,');
    const isLastUpdated = /^(Ultima actualización:|Last updated:)/i.test(line);

    let spacingClass = 'mb-3.5';
    if (isSubItem && nextIsSubItem) {
      spacingClass = 'mb-0.5';
    } else if (isSubItem || isClosingContinuation) {
      spacingClass = 'mb-3.5';
    } else if (!prevRaw && nextIsSubItem) {
      spacingClass = 'mb-0.5';
    } else if (line.endsWith(':') && nextIsSubItem) {
      spacingClass = 'mb-0.5';
    } else if (isLastUpdated) {
      spacingClass = 'mt-4 mb-6';
    }

    return (
      <p
        key={`${keyPrefix}-${index}`}
        className={`m-0 text-[13px] leading-[1.58] text-[#6d6a64] sm:text-[13.5px] select-text ${spacingClass}`}
      >
        {line}
      </p>
    );
  });
}

export default function TermsOfServicePage({ onClose }: TermsOfServicePageProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const bodyLines = TERMS_OF_SERVICE_LINES.filter(
    (line, idx) => !(idx === 0 && line.trim() === 'TÉRMINOS DE SERVICIO')
  );

  return (
    <div
      ref={scrollRef}
      id="pantalla-terminos-condiciones"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-terminos-servicio"
      className="fixed inset-0 z-[100005] overflow-y-auto bg-[#eeebe2] text-[#66645e] select-text"
    >
      <div className="mx-auto w-full max-w-[1140px] px-5 py-7 sm:px-8 sm:py-9">
        <div className="flex items-center justify-between gap-4 border-b-2 border-[#8f1812] pb-2">
          <h1
            id="titulo-terminos-servicio"
            className="m-0 text-[20px] font-bold uppercase tracking-[0.01em] text-[#9c1914] sm:text-[22px]"
          >
            TÉRMINOS DE SERVICIO
          </h1>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 cursor-pointer rounded border border-[#c8c3b8] bg-[#e5e1d6] px-3 py-1.5 text-xs font-semibold text-[#55524d] transition-colors hover:bg-[#dad5c7] hover:text-[#222]"
          >
            ← Volver
          </button>
        </div>

        <div className="mt-3 flex flex-col">{renderLines(bodyLines, 'es')}</div>

        <div className="mt-10 border-b-2 border-[#8f1812] pb-2">
          <h2 className="m-0 text-[20px] font-bold uppercase tracking-[0.01em] text-[#9c1914] sm:text-[22px]">
            TERMS OF SERVICE
          </h2>
        </div>

        <div className="mt-3 mb-8 flex flex-col">
          {renderLines(TERMS_OF_SERVICE_EN_LINES, 'en')}
        </div>
      </div>
    </div>
  );
}
