export type ThemeMode = 'light' | 'dark';

export type AccentId = 'maroon' | 'sage' | 'biru' | 'lavender' | 'peach' | 'blush';

export interface AppearanceSettings {
  mode: ThemeMode;
  accent: AccentId;
}

export interface AccentPalette {
  id: AccentId;
  label: string;
  primary: string;
  primaryHover: string;
  soft: string;
  softHover: string;
  onSoft: string;
}

export const APPEARANCE_STORAGE_KEY = 'wedding_planner_appearance_v1';

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  mode: 'light',
  accent: 'maroon',
};

export const ACCENT_PALETTES: AccentPalette[] = [
  {
    id: 'maroon',
    label: 'Maroon',
    primary: '#7B2A3E',
    primaryHover: '#621F2F',
    soft: '#F6E9EC',
    softHover: '#EBD4DA',
    onSoft: '#5C1B2B',
  },
  {
    id: 'sage',
    label: 'Sage',
    primary: '#4F7355',
    primaryHover: '#3E5C43',
    soft: '#B8D8BA',
    softHover: '#A3CBA6',
    onSoft: '#1F3B24',
  },
  {
    id: 'biru',
    label: 'Biru',
    primary: '#3F6C8F',
    primaryHover: '#325774',
    soft: '#BFD7EA',
    softHover: '#A8C8E2',
    onSoft: '#1B3A52',
  },
  {
    id: 'lavender',
    label: 'Lavender',
    primary: '#6A559B',
    primaryHover: '#55437E',
    soft: '#D7CDEC',
    softHover: '#C4B5E3',
    onSoft: '#322257',
  },
  {
    id: 'peach',
    label: 'Peach',
    primary: '#A4552F',
    primaryHover: '#874424',
    soft: '#FFD6BA',
    softHover: '#F8C39E',
    onSoft: '#5B2912',
  },
  {
    id: 'blush',
    label: 'Blush',
    primary: '#A8475F',
    primaryHover: '#8B384D',
    soft: '#F6C6CE',
    softHover: '#EDAFB9',
    onSoft: '#5E1C2D',
  },
];

const VALID_MODES = new Set<ThemeMode>(['light', 'dark']);
const VALID_ACCENTS = new Set<AccentId>(ACCENT_PALETTES.map((p) => p.id));

export function isValidThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && VALID_MODES.has(value as ThemeMode);
}

export function isValidAccentId(value: unknown): value is AccentId {
  return typeof value === 'string' && VALID_ACCENTS.has(value as AccentId);
}

export function parseAppearance(raw: string | null): AppearanceSettings {
  if (!raw) return { ...DEFAULT_APPEARANCE };
  try {
    const parsed = JSON.parse(raw) as Partial<AppearanceSettings>;
    return {
      mode: isValidThemeMode(parsed.mode) ? parsed.mode : DEFAULT_APPEARANCE.mode,
      accent: isValidAccentId(parsed.accent) ? parsed.accent : DEFAULT_APPEARANCE.accent,
    };
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function loadStoredAppearance(): AppearanceSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_APPEARANCE };
  try {
    return parseAppearance(window.localStorage.getItem(APPEARANCE_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function saveStoredAppearance(settings: AppearanceSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function applyAppearanceToDocument(doc: Document, settings: AppearanceSettings): void {
  const root = doc.documentElement;
  root.classList.toggle('dark', settings.mode === 'dark');
  root.dataset.accent = settings.accent;
  root.style.colorScheme = settings.mode;
}

export function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((idx) => {
    const channel = parseInt(clean.slice(idx, idx + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function computeContrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}
