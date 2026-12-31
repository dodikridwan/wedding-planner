import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { ThemeMode } from '../../utils/theme';
import {
  buildSwitchParticles,
  evaluateSwitchParticle,
  GRID_SIZE,
} from '../../utils/themeSwitchParticles';
import {
  applyThemeProgressToDocument,
  clearThemeProgressFromDocument,
  computeSwitchDragProgress,
  DRAG_THRESHOLD_PX,
  getInterpolatedAccentColor,
  resolveSwitchReleaseTarget,
} from '../../utils/themeInterpolation';

const CLICK_DURATION_MS = 280;
const SNAP_MIN_DURATION_MS = 120;
const SNAP_MAX_DURATION_MS = 240;
const SUPPRESS_CLICK_MS = 350;
const CANVAS_CSS_SIZE = 22;
const DEFAULT_TRAVEL_PX = 36;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

interface PointerDragState {
  pointerId: number;
  startX: number;
  startProgress: number;
  travelPx: number;
  hasDragged: boolean;
  effectiveStartMode: ThemeMode;
}

export const ThemeSwitch: React.FC = () => {
  const { mode, accent, setMode } = useTheme();
  const isLight = mode === 'light';

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const trackRef = useRef<HTMLSpanElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particles = useMemo(() => buildSwitchParticles(), []);

  const progressRef = useRef<number>(isLight ? 1 : 0);
  const rafRef = useRef<number | null>(null);
  const activeTargetModeRef = useRef<ThemeMode | null>(null);
  const dragRef = useRef<PointerDragState | null>(null);
  const suppressClickRef = useRef<boolean>(false);
  const suppressTimerRef = useRef<number | null>(null);
  const accentRef = useRef(accent);
  const modeRef = useRef<ThemeMode>(mode);

  accentRef.current = accent;
  modeRef.current = mode;

  const cancelAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    activeTargetModeRef.current = null;
  }, []);

  const clearSuppressTimer = useCallback(() => {
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
  }, []);

  const measureTravelPx = useCallback((): number => {
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!track || !thumb) return DEFAULT_TRAVEL_PX;
    const trackRect = track.getBoundingClientRect();
    const thumbRect = thumb.getBoundingClientRect();
    const style = window.getComputedStyle(track);
    const padLeft = parseFloat(style.paddingLeft) || 0;
    const padRight = parseFloat(style.paddingRight) || 0;
    const borderLeft = parseFloat(style.borderLeftWidth) || 0;
    const borderRight = parseFloat(style.borderRightWidth) || 0;
    const innerWidth = trackRect.width - padLeft - padRight - borderLeft - borderRight;
    const travel = innerWidth - thumbRect.width;
    return travel > 8 ? travel : DEFAULT_TRAVEL_PX;
  }, []);

  const syncTrackTravel = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const travel = measureTravelPx();
    track.style.setProperty('--switch-travel', `${travel}px`);
  }, [measureTravelPx]);

  const drawParticles = useCallback(
    (progress: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelSize = Math.round(CANVAS_CSS_SIZE * dpr);
      if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
        canvas.width = pixelSize;
        canvas.height = pixelSize;
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, CANVAS_CSS_SIZE, CANVAS_CSS_SIZE);

      const cell = CANVAS_CSS_SIZE / GRID_SIZE;
      const baseDot = Math.max(1.25, cell * 0.78);
      ctx.fillStyle = getInterpolatedAccentColor(accentRef.current, progress);

      for (let i = 0; i < particles.length; i += 1) {
        const pt = evaluateSwitchParticle(particles[i], progress);
        if (pt.alpha <= 0.02) continue;
        const size = baseDot * pt.scale;
        const cx = pt.x * CANVAS_CSS_SIZE;
        const cy = pt.y * CANVAS_CSS_SIZE;
        ctx.globalAlpha = pt.alpha;
        ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
      }
      ctx.restore();
    },
    [particles]
  );

  const renderProgress = useCallback(
    (progress: number, syncDocumentTheme: boolean) => {
      progressRef.current = progress;
      const track = trackRef.current;
      if (track) {
        track.style.setProperty('--switch-p', progress.toFixed(4));
      }
      const button = buttonRef.current;
      if (button) {
        button.dataset.progress = progress.toFixed(2);
      }
      drawParticles(progress);
      if (syncDocumentTheme && typeof document !== 'undefined') {
        applyThemeProgressToDocument(document, accentRef.current, progress);
      }
    },
    [drawParticles]
  );

  const animateToMode = useCallback(
    (targetMode: ThemeMode, fromDragRelease: boolean) => {
      cancelAnimation();
      const targetProgress = targetMode === 'light' ? 1 : 0;
      const startProgress = progressRef.current;
      const distance = Math.abs(targetProgress - startProgress);

      if (distance < 0.002 || prefersReducedMotion()) {
        renderProgress(targetProgress, false);
        setMode(targetMode, { instant: true });
        return;
      }

      activeTargetModeRef.current = targetMode;
      const duration = fromDragRelease
        ? Math.max(
            SNAP_MIN_DURATION_MS,
            Math.min(SNAP_MAX_DURATION_MS, Math.round(distance * CLICK_DURATION_MS))
          )
        : CLICK_DURATION_MS;
      const startTime = performance.now();

      const tick = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / duration);
        const easedT = easeOutCubic(rawT);
        const current = startProgress + (targetProgress - startProgress) * easedT;

        if (rawT < 1) {
          renderProgress(current, true);
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          activeTargetModeRef.current = null;
          renderProgress(targetProgress, false);
          setMode(targetMode, { instant: true });
        }
      };

      rafRef.current = window.requestAnimationFrame(tick);
    },
    [cancelAnimation, renderProgress, setMode]
  );

  useEffect(() => {
    if (dragRef.current || rafRef.current !== null) return;
    const resting = isLight ? 1 : 0;
    syncTrackTravel();
    renderProgress(resting, false);
  }, [isLight, accent, syncTrackTravel, renderProgress]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    syncTrackTravel();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        syncTrackTravel();
      });
      observer.observe(track);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', syncTrackTravel);
    return () => window.removeEventListener('resize', syncTrackTravel);
  }, [syncTrackTravel]);

  useEffect(() => {
    return () => {
      cancelAnimation();
      clearSuppressTimer();
      if (typeof document !== 'undefined') {
        clearThemeProgressFromDocument(document);
      }
    };
  }, [cancelAnimation, clearSuppressTimer]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const effectiveStartMode = activeTargetModeRef.current ?? modeRef.current;
    cancelAnimation();
    const travelPx = measureTravelPx();
    if (trackRef.current) {
      trackRef.current.style.setProperty('--switch-travel', `${travelPx}px`);
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic events in tests may not support pointer capture
    }

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startProgress: progressRef.current,
      travelPx,
      hasDragged: false,
      effectiveStartMode,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const deltaX = e.clientX - drag.startX;
    if (!drag.hasDragged && Math.abs(deltaX) >= DRAG_THRESHOLD_PX) {
      drag.hasDragged = true;
      e.currentTarget.dataset.dragging = 'true';
    }

    if (!drag.hasDragged) return;

    const nextProgress = computeSwitchDragProgress(
      drag.startProgress,
      deltaX,
      drag.travelPx
    );
    renderProgress(nextProgress, true);
  };

  const releaseDragPointer = (e: React.PointerEvent<HTMLButtonElement>): PointerDragState | null => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return null;

    dragRef.current = null;
    delete e.currentTarget.dataset.dragging;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if pointer capture was not active
    }

    return drag;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = releaseDragPointer(e);
    if (!drag) return;

    // Suppress the trailing compatibility click event (including delayed touch clicks on mobile)
    suppressClickRef.current = true;
    clearSuppressTimer();
    suppressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressTimerRef.current = null;
    }, SUPPRESS_CLICK_MS);

    const targetMode = resolveSwitchReleaseTarget(
      drag.effectiveStartMode,
      progressRef.current,
      drag.hasDragged
    );
    animateToMode(targetMode, drag.hasDragged);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = releaseDragPointer(e);
    if (!drag) return;
    // Gesture cancelled by browser/OS: snap back to current committed mode without toggling
    animateToMode(modeRef.current, true);
  };

  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      clearSuppressTimer();
      return;
    }
    const effectiveMode = activeTargetModeRef.current ?? modeRef.current;
    const targetMode: ThemeMode = effectiveMode === 'light' ? 'dark' : 'light';
    animateToMode(targetMode, false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const effectiveMode = activeTargetModeRef.current ?? modeRef.current;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (effectiveMode !== 'dark') animateToMode('dark', false);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (effectiveMode !== 'light') animateToMode('light', false);
    }
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      role="switch"
      aria-checked={!isLight}
      aria-label="Mode gelap"
      title={
        isLight
          ? 'Mode terang (klik atau geser ke kiri untuk mode gelap)'
          : 'Mode gelap (klik atau geser ke kanan untuk mode terang)'
      }
      data-testid="theme-switch"
      data-mode={mode}
      data-progress={isLight ? '1.00' : '0.00'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className="theme-switch-trigger group relative inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] rounded-[14px] shrink-0 select-none touch-none focus-visible:outline-none"
    >
      <span
        ref={trackRef}
        className="theme-switch-track relative inline-flex items-center w-[64px] h-[34px] sm:w-[72px] sm:h-[36px] p-[3px] rounded-[12px] group-focus-visible:outline-2 group-focus-visible:outline-[var(--accent)] group-focus-visible:outline-offset-2"
      >
        <span
          aria-hidden="true"
          className="theme-switch-ambient pointer-events-none absolute inset-0 rounded-[12px]"
        />
        <span
          ref={thumbRef}
          aria-hidden="true"
          className="theme-switch-thumb relative z-10 flex items-center justify-center w-[26px] h-[26px] sm:w-[28px] sm:h-[28px] rounded-[9px] pointer-events-none"
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_CSS_SIZE}
            height={CANVAS_CSS_SIZE}
            className="block w-[20px] h-[20px] sm:w-[22px] sm:h-[22px] pointer-events-none"
          />
        </span>
      </span>
    </button>
  );
};
