import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AccentId,
  AppearanceSettings,
  ThemeMode,
  applyAppearanceToDocument,
  loadStoredAppearance,
  saveStoredAppearance,
} from '../utils/theme';
import { clearThemeProgressFromDocument } from '../utils/themeInterpolation';

export interface SetModeOptions {
  instant?: boolean;
}

interface ThemeContextValue {
  mode: ThemeMode;
  accent: AccentId;
  setMode: (mode: ThemeMode, options?: SetModeOptions) => void;
  setAccent: (accent: AccentId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const FALLBACK_TRANSITION_MS = 320;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [appearance, setAppearance] = useState<AppearanceSettings>(() => loadStoredAppearance());
  const appearanceRef = useRef<AppearanceSettings>(appearance);
  const fallbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    appearanceRef.current = appearance;
  }, [appearance]);

  // Ensure document matches initial state without running any transition on mount.
  useEffect(() => {
    applyAppearanceToDocument(document, appearanceRef.current);
    return () => {
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
      }
    };
  }, []);

  const commitAppearance = useCallback(
    (next: AppearanceSettings, options?: SetModeOptions) => {
      const current = appearanceRef.current;
      const unchanged = current.mode === next.mode && current.accent === next.accent;

      if (unchanged) {
        if (options?.instant && typeof document !== 'undefined') {
          clearThemeProgressFromDocument(document);
          applyAppearanceToDocument(document, next);
        }
        return;
      }

      appearanceRef.current = next;
      saveStoredAppearance(next);
      setAppearance(next);

      if (typeof document === 'undefined') return;

      const applyUpdate = () => {
        clearThemeProgressFromDocument(document);
        applyAppearanceToDocument(document, next);
      };

      if (options?.instant || prefersReducedMotion()) {
        applyUpdate();
        return;
      }

      if (typeof document.startViewTransition === 'function') {
        try {
          document.startViewTransition(applyUpdate);
          return;
        } catch {
          // Fall through to CSS transition fallback if View Transitions rejects.
        }
      }

      const root = document.documentElement;
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
      }
      root.classList.add('theme-transitioning');
      void root.offsetWidth;
      applyUpdate();
      fallbackTimerRef.current = window.setTimeout(() => {
        root.classList.remove('theme-transitioning');
        fallbackTimerRef.current = null;
      }, FALLBACK_TRANSITION_MS);
    },
    []
  );

  const setMode = useCallback(
    (mode: ThemeMode, options?: SetModeOptions) => {
      commitAppearance({ ...appearanceRef.current, mode }, options);
    },
    [commitAppearance]
  );

  const setAccent = useCallback(
    (accent: AccentId) => {
      commitAppearance({ ...appearanceRef.current, accent });
    },
    [commitAppearance]
  );

  return (
    <ThemeContext.Provider
      value={{
        mode: appearance.mode,
        accent: appearance.accent,
        setMode,
        setAccent,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme harus digunakan di dalam ThemeProvider');
  return ctx;
}
