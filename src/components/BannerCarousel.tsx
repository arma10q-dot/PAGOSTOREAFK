import React, { useCallback, useEffect, useRef, useState } from 'react';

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

const SLIDE_DURATION_MS = 420;
const AUTO_ADVANCE_MS = 5000;

export default function BannerCarousel({
  slides,
  activeIdx,
  onChangeIdx,
}: BannerCarouselProps) {
  const total = slides.length;
  const safeIdx = total > 0 ? ((activeIdx % total) + total) % total : 0;

  const [hovered, setHovered] = useState(false);
  const [slideOffset, setSlideOffset] = useState<-1 | 0 | 1>(0);
  const [animateTrack, setAnimateTrack] = useState(false);
  const isAnimatingRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const clearPendingTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearPendingTimer();
  }, []);

  const stepCarousel = useCallback(
    (dir: 1 | -1) => {
      if (total <= 1 || isAnimatingRef.current) return;
      isAnimatingRef.current = true;
      setAnimateTrack(true);
      setSlideOffset(dir === 1 ? -1 : 1);

      clearPendingTimer();
      timerRef.current = window.setTimeout(() => {
        const nextIndex = (safeIdx + dir + total) % total;
        setAnimateTrack(false);
        setSlideOffset(0);
        onChangeIdx(nextIndex);
        // Allow next animation on the following frame after snapping cleanly back to 0
        window.requestAnimationFrame(() => {
          isAnimatingRef.current = false;
        });
      }, SLIDE_DURATION_MS);
    },
    [onChangeIdx, safeIdx, total]
  );

  // Auto-advance infinitely while not hovered
  useEffect(() => {
    if (total <= 1 || hovered) return;
    const interval = window.setInterval(() => {
      stepCarousel(1);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(interval);
  }, [total, hovered, stepCarousel]);

  if (total === 0) return null;

  const getSlideAt = (relativeOffset: number) => {
    const idx = ((safeIdx + relativeOffset) % total + total) % total;
    return slides[idx];
  };

  const slots = [-2, -1, 0, 1, 2] as const;

  return (
    <div
      className="group relative w-full overflow-hidden bg-[#1b1b25] md:py-4"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Centered reference frame: exact width of the main active banner */}
      <div className="relative mx-auto w-full aspect-[900/340] [--slide-gap:0px] md:w-[70vw] md:max-w-[920px] md:[--slide-gap:16px]">
        {/* Sliding 5-slot infinite track */}
        <div
          className="relative h-full w-full"
          style={{
            transform: `translateX(calc(${slideOffset} * (100% + var(--slide-gap))))`,
            transition: animateTrack
              ? `transform ${SLIDE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
              : 'none',
          }}
        >
          {slots.map((rel) => {
            const slide = getSlideAt(rel);
            const targetRel = rel + slideOffset;
            const isCenterNow = targetRel === 0;
            const isClickableSide = rel === -1 || rel === 1;

            const content = (
              <img
                fetchPriority={rel === 0 ? 'high' : 'auto'}
                src={slide.src}
                alt={slide.alt}
                draggable={false}
                className="pointer-events-none block h-full w-full select-none object-cover md:rounded-xl"
              />
            );

            return (
              <div
                key={`slot-${rel}`}
                className={`absolute top-0 h-full w-full overflow-hidden md:rounded-xl ${
                  animateTrack ? 'transition-opacity duration-[420ms] ease-out' : ''
                } ${
                  isCenterNow
                    ? 'opacity-100 z-[2]'
                    : 'opacity-40 z-[1] hover:opacity-55'
                } ${isClickableSide ? 'cursor-pointer' : ''}`}
                style={{
                  left: `calc(${rel} * (100% + var(--slide-gap)))`,
                }}
                onClick={
                  rel === -1
                    ? () => stepCarousel(-1)
                    : rel === 1
                      ? () => stepCarousel(1)
                      : undefined
                }
              >
                {rel === 0 && slide.href ? (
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

        {/* Pagination dots anchored inside bottom center of the active banner */}
        <div className="pointer-events-auto absolute bottom-2.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                if (!isAnimatingRef.current && idx !== safeIdx) {
                  onChangeIdx(idx);
                }
              }}
              aria-label={`Banner ${idx + 1}`}
              className={`h-2 w-2 cursor-pointer rounded-full border-0 p-0 transition-all ${
                idx === safeIdx ? 'scale-110 bg-[#e53e3e]' : 'bg-white/45 hover:bg-white/80'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Hover-revealed Left Arrow */}
      {total > 1 && (
        <button
          type="button"
          onClick={() => stepCarousel(-1)}
          aria-label="Banner anterior"
          className="absolute left-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-black/60 text-white shadow-lg backdrop-blur-[2px] transition-all duration-200 hover:scale-105 hover:bg-black/85 md:left-[6%] md:h-11 md:w-11 md:opacity-0 md:group-hover:opacity-100 max-md:opacity-75"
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

      {/* Hover-revealed Right Arrow */}
      {total > 1 && (
        <button
          type="button"
          onClick={() => stepCarousel(1)}
          aria-label="Siguiente banner"
          className="absolute right-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-black/60 text-white shadow-lg backdrop-blur-[2px] transition-all duration-200 hover:scale-105 hover:bg-black/85 md:right-[6%] md:h-11 md:w-11 md:opacity-0 md:group-hover:opacity-100 max-md:opacity-75"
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
  );
}
