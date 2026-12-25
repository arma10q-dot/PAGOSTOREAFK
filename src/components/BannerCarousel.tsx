import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface BannerSlide {
  id: string;
  src: string;
  alt: string;
  href?: string;
  external?: boolean;
}

interface BannerCarouselProps {
  slides: BannerSlide[];
  activeIdx: number;
  onChangeIdx: (idx: number) => void;
}

const SLIDE_DURATION_MS = 450;
const AUTO_ADVANCE_MS = 5000;
const SLIDE_EASING = 'cubic-bezier(0.25, 1, 0.5, 1)';

export default function BannerCarousel({
  slides,
  activeIdx,
  onChangeIdx,
}: BannerCarouselProps) {
  const total = slides.length;
  const safeIdx = total > 0 ? ((activeIdx % total) + total) % total : 0;
  const slidesSignature = useMemo(() => slides.map((s) => s.id).join('|'), [slides]);

  const [hovered, setHovered] = useState(false);
  const [virtualIdx, setVirtualIdx] = useState(safeIdx);
  const [animateTrack, setAnimateTrack] = useState(true);
  const virtualIdxRef = useRef(safeIdx);
  const prevSignatureRef = useRef(slidesSignature);
  const isAnimatingRef = useRef(false);
  const unlockTimerRef = useRef<number | null>(null);

  useEffect(() => {
    virtualIdxRef.current = virtualIdx;
  }, [virtualIdx]);

  const mod = useCallback((n: number, m: number) => ((n % m) + m) % m, []);

  // Reset cleanly without animating if slide set changes (e.g. region switch)
  useEffect(() => {
    if (prevSignatureRef.current !== slidesSignature) {
      prevSignatureRef.current = slidesSignature;
      setAnimateTrack(false);
      virtualIdxRef.current = safeIdx;
      setVirtualIdx(safeIdx);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setAnimateTrack(true);
        });
      });
    }
  }, [slidesSignature, safeIdx]);

  // Keep virtualIdx aligned if parent explicitly jumps activeIdx
  useEffect(() => {
    if (total === 0) return;
    setVirtualIdx((prev) => {
      if (mod(prev, total) === safeIdx) return prev;
      let delta = safeIdx - mod(prev, total);
      if (delta > total / 2) delta -= total;
      if (delta < -total / 2) delta += total;
      return prev + delta;
    });
  }, [safeIdx, total, mod]);

  useEffect(() => {
    return () => {
      if (unlockTimerRef.current !== null) {
        window.clearTimeout(unlockTimerRef.current);
      }
    };
  }, []);

  const stepBy = useCallback(
    (delta: number) => {
      if (total <= 1 || delta === 0 || isAnimatingRef.current) return;
      isAnimatingRef.current = true;
      setAnimateTrack(true);
      const nextVirtual = virtualIdxRef.current + delta;
      virtualIdxRef.current = nextVirtual;
      setVirtualIdx(nextVirtual);
      onChangeIdx(mod(nextVirtual, total));
      if (unlockTimerRef.current !== null) {
        window.clearTimeout(unlockTimerRef.current);
      }
      unlockTimerRef.current = window.setTimeout(() => {
        unlockTimerRef.current = null;
        isAnimatingRef.current = false;
      }, SLIDE_DURATION_MS + 30);
    },
    [total, onChangeIdx, mod]
  );

  // Auto-advance infinitely while not hovered
  useEffect(() => {
    if (total <= 1 || hovered) return;
    const interval = window.setInterval(() => {
      stepBy(1);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(interval);
  }, [total, hovered, stepBy]);

  if (total === 0) return null;

  const slotIndices = [
    virtualIdx - 2,
    virtualIdx - 1,
    virtualIdx,
    virtualIdx + 1,
    virtualIdx + 2,
  ];

  return (
    <div
      className="group relative w-full overflow-hidden bg-[#1b1b25] md:py-4"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Centered reference frame matching active banner proportions */}
      <div className="relative mx-auto w-full aspect-[900/340] [--slide-gap:0px] md:w-[50.577%] md:min-w-[520px] md:max-w-[780px] md:[--slide-gap:18px]">
        {/* Sliding track using monotonic virtualIdx so images never swap src or snap back */}
        <div
          className="relative h-full w-full will-change-transform"
          style={{
            transform: `translate3d(calc(${-virtualIdx} * (100% + var(--slide-gap))), 0, 0)`,
            transition: animateTrack
              ? `transform ${SLIDE_DURATION_MS}ms ${SLIDE_EASING}`
              : 'none',
          }}
        >
          {slotIndices.map((slotIdx) => {
            const slide = slides[mod(slotIdx, total)];
            const rel = slotIdx - virtualIdx;
            const isCenter = rel === 0;
            const isSide = rel === -1 || rel === 1;

            const content = (
              <img
                fetchPriority={isCenter ? 'high' : 'auto'}
                src={slide.src}
                alt={slide.alt}
                draggable={false}
                className={`pointer-events-none block h-full w-full select-none object-cover will-change-transform md:rounded-xl ${
                  isCenter ? 'md:scale-100' : 'md:scale-[0.942]'
                }`}
                style={{
                  transition: animateTrack
                    ? `transform ${SLIDE_DURATION_MS}ms ${SLIDE_EASING}`
                    : 'none',
                }}
              />
            );

            return (
              <div
                key={slotIdx}
                className={`absolute top-0 h-full w-full overflow-hidden md:rounded-xl ${
                  isCenter ? 'z-[2] opacity-100' : 'z-[1] opacity-45 hover:opacity-60'
                } ${isSide ? 'cursor-pointer' : ''}`}
                style={{
                  left: `calc(${slotIdx} * (100% + var(--slide-gap)))`,
                  transition: animateTrack
                    ? `opacity ${SLIDE_DURATION_MS}ms ${SLIDE_EASING}`
                    : 'none',
                }}
                onClick={isSide ? () => stepBy(rel) : undefined}
              >
                {isCenter && slide.href ? (
                  <a
                    href={slide.href}
                    target={slide.external ? '_blank' : undefined}
                    rel={slide.external ? 'noreferrer' : undefined}
                    className="block h-full w-full"
                  >
                    {content}
                  </a>
                ) : (
                  content
                )}
              </div>
            );
          })}
        </div>

        {/* Pagination dots inside bottom center of the active banner */}
        <div className="pointer-events-auto absolute bottom-2.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                if (isAnimatingRef.current || idx === safeIdx) return;
                let delta = idx - safeIdx;
                if (delta > total / 2) delta -= total;
                if (delta < -total / 2) delta += total;
                stepBy(delta);
              }}
              aria-label={`Banner ${idx + 1}`}
              className={`h-2 w-2 cursor-pointer rounded-full border-0 p-0 transition-all ${
                idx === safeIdx ? 'scale-110 bg-[#e53e3e]' : 'bg-white/45 hover:bg-white/80'
              }`}
            />
          ))}
        </div>

        {/* Left arrow spaced cleanly outside the center banner edge */}
        {total > 1 && (
          <button
            type="button"
            onClick={() => stepBy(-1)}
            aria-label="Banner anterior"
            className="absolute left-2 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/75 text-white shadow-lg backdrop-blur-[2px] transition-all duration-200 hover:scale-105 hover:bg-black/90 md:-left-[64px] md:h-10 md:w-10 md:opacity-0 md:group-hover:opacity-100 max-md:opacity-75"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5 -translate-x-[1px]"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        )}

        {/* Right arrow spaced cleanly outside the center banner edge */}
        {total > 1 && (
          <button
            type="button"
            onClick={() => stepBy(1)}
            aria-label="Siguiente banner"
            className="absolute right-2 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/75 text-white shadow-lg backdrop-blur-[2px] transition-all duration-200 hover:scale-105 hover:bg-black/90 md:-right-[64px] md:h-10 md:w-10 md:opacity-0 md:group-hover:opacity-100 max-md:opacity-75"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5 translate-x-[1px]"
            >
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        )}
      </div>

      {/* Smooth dark fade vignettes on outer left & right edges */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-[5] hidden w-[14%] bg-gradient-to-r from-[#1b1b25] via-[#1b1b25]/55 to-transparent md:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-[5] hidden w-[14%] bg-gradient-to-l from-[#1b1b25] via-[#1b1b25]/55 to-transparent md:block"
      />
    </div>
  );
}
