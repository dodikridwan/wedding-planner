import { AccentId, ThemeMode } from './theme';

export const DRAG_THRESHOLD_PX = 4;

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface ThemeTokenPair {
  dark: string;
  light: string;
}

function clamp01(value: number): number {
  if (Number.isNaN(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function parseColor(input: string): Rgba {
  const trimmed = input.trim();
  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    const full =
      hex.length === 3
        ? `${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`
        : hex;
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
      a: full.length === 8 ? parseInt(full.slice(6, 8), 16) / 255 : 1,
    };
  }

  const match = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i
  );
  if (match) {
    return {
      r: Number(match[1]),
      g: Number(match[2]),
      b: Number(match[3]),
      a: match[4] !== undefined ? Number(match[4]) : 1,
    };
  }

  return { r: 0, g: 0, b: 0, a: 1 };
}

function toHexChannel(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

function formatColor(rgba: Rgba): string {
  const r = Math.max(0, Math.min(255, Math.round(rgba.r)));
  const g = Math.max(0, Math.min(255, Math.round(rgba.g)));
  const b = Math.max(0, Math.min(255, Math.round(rgba.b)));
  if (rgba.a >= 0.999) {
    return `#${toHexChannel(r)}${toHexChannel(g)}${toHexChannel(b)}`;
  }
  const alpha = Math.round(clamp01(rgba.a) * 1000) / 1000;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Mixes colorA at weightA with colorB at (1 - weightA), matching CSS color-mix(in srgb, A p%, B)
function mixSrgb(colorA: string, colorB: string, weightA: number): string {
  const a = parseColor(colorA);
  const b = parseColor(colorB);
  const w = clamp01(weightA);
  return formatColor({
    r: b.r + (a.r - b.r) * w,
    g: b.g + (a.g - b.g) * w,
    b: b.b + (a.b - b.b) * w,
    a: b.a + (a.a - b.a) * w,
  });
}

// progress: 0 = dark, 1 = light
export function interpolateColor(darkColor: string, lightColor: string, progress: number): string {
  const p = clamp01(progress);
  const d = parseColor(darkColor);
  const l = parseColor(lightColor);
  return formatColor({
    r: d.r + (l.r - d.r) * p,
    g: d.g + (l.g - d.g) * p,
    b: d.b + (l.b - d.b) * p,
    a: d.a + (l.a - d.a) * p,
  });
}

const DARK_SURFACE = '#1C191B';
const DARK_BORDER = '#322C30';

const BASE_THEME_PAIRS: Record<string, ThemeTokenPair> = {
  '--canvas': { dark: '#141213', light: '#FAF8F6' },
  '--canvas-translucent': { dark: 'rgba(20, 18, 19, 0.94)', light: 'rgba(250, 248, 246, 0.94)' },
  '--surface': { dark: DARK_SURFACE, light: '#FFFFFF' },
  '--surface-subtle': { dark: '#242023', light: '#F4F0F2' },
  '--surface-hover': { dark: '#2E292D', light: '#EFE9EC' },
  '--border': { dark: DARK_BORDER, light: '#E5DCE0' },
  '--border-strong': { dark: '#73696E', light: '#8A7F84' },
  '--backdrop': { dark: 'rgba(8, 6, 7, 0.72)', light: 'rgba(29, 25, 27, 0.48)' },
  '--ink': { dark: '#F4F0F1', light: '#1D191B' },
  '--ink-muted': { dark: '#B5ACB0', light: '#574D51' },
  '--accent-fg': { dark: '#161315', light: '#FFFFFF' },
  '--accent-fg-muted': { dark: '#2D2629', light: 'rgba(255, 255, 255, 0.88)' },
  '--status-success': { dark: '#6EE7A8', light: '#1F6B46' },
  '--status-success-bg': { dark: 'rgba(110, 231, 168, 0.14)', light: '#EBF5EF' },
  '--status-success-border': { dark: 'rgba(110, 231, 168, 0.38)', light: '#A8D4BC' },
  '--status-warning': { dark: '#F6C16E', light: '#92520E' },
  '--status-warning-bg': { dark: 'rgba(246, 193, 110, 0.14)', light: '#FDF4E7' },
  '--status-danger': { dark: '#F88F9B', light: '#B42334' },
  '--status-danger-bg': { dark: 'rgba(248, 143, 155, 0.14)', light: '#FDF1F2' },
  '--status-danger-border': { dark: 'rgba(248, 143, 155, 0.38)', light: '#E8B5BC' },
  '--status-danger-btn': { dark: '#C81E32', light: '#B42334' },
  '--status-danger-btn-hover': { dark: '#A91829', light: '#931B29' },
  '--toast-bg': { dark: '#F4F0F1', light: '#1D191B' },
  '--toast-fg': { dark: '#141213', light: '#FFFFFF' },
  '--chart-track': { dark: '#2E292D', light: '#EAE2E5' },
  '--chart-2': { dark: '#BFD7EA', light: '#3F6C8F' },
  '--chart-3': { dark: '#B8D8BA', light: '#4F7355' },
  '--chart-4': { dark: '#FFD6BA', light: '#A4552F' },
  '--chart-5': { dark: '#D7CDEC', light: '#6A559B' },
  '--chart-6': { dark: '#B5ACB0', light: '#6F6368' },
};

interface AccentTokenSpec {
  darkAccent: string;
  darkAccentHover: string;
  lightAccent: string;
  lightAccentHover: string;
  lightAccentSoft: string;
  lightAccentOnSoft: string;
  lightAccentBorder: string;
  chartOverride?: {
    key: '--chart-2' | '--chart-3' | '--chart-4' | '--chart-5';
    dark: string;
    light: string;
  };
}

const ACCENT_TOKEN_SPECS: Record<AccentId, AccentTokenSpec> = {
  maroon: {
    darkAccent: '#F6E9EC',
    darkAccentHover: '#EBD4DA',
    lightAccent: '#7B2A3E',
    lightAccentHover: '#621F2F',
    lightAccentSoft: '#F6E9EC',
    lightAccentOnSoft: '#5C1B2B',
    lightAccentBorder: '#CBB3B9',
  },
  sage: {
    darkAccent: '#B8D8BA',
    darkAccentHover: '#A3CBA6',
    lightAccent: '#4F7355',
    lightAccentHover: '#3E5C43',
    lightAccentSoft: '#B8D8BA',
    lightAccentOnSoft: '#1F3B24',
    lightAccentBorder: '#96B59A',
    chartOverride: { key: '--chart-3', dark: '#F6C6CE', light: '#7B2A3E' },
  },
  biru: {
    darkAccent: '#BFD7EA',
    darkAccentHover: '#A8C8E2',
    lightAccent: '#3F6C8F',
    lightAccentHover: '#325774',
    lightAccentSoft: '#BFD7EA',
    lightAccentOnSoft: '#1B3A52',
    lightAccentBorder: '#98B7CE',
    chartOverride: { key: '--chart-2', dark: '#F6C6CE', light: '#7B2A3E' },
  },
  lavender: {
    darkAccent: '#D7CDEC',
    darkAccentHover: '#C4B5E3',
    lightAccent: '#6A559B',
    lightAccentHover: '#55437E',
    lightAccentSoft: '#D7CDEC',
    lightAccentOnSoft: '#322257',
    lightAccentBorder: '#B3A5CF',
    chartOverride: { key: '--chart-5', dark: '#F6C6CE', light: '#7B2A3E' },
  },
  peach: {
    darkAccent: '#FFD6BA',
    darkAccentHover: '#F8C39E',
    lightAccent: '#A4552F',
    lightAccentHover: '#874424',
    lightAccentSoft: '#FFD6BA',
    lightAccentOnSoft: '#5B2912',
    lightAccentBorder: '#D9AC93',
    chartOverride: { key: '--chart-4', dark: '#F6C6CE', light: '#7B2A3E' },
  },
  blush: {
    darkAccent: '#F6C6CE',
    darkAccentHover: '#EDAFB9',
    lightAccent: '#A8475F',
    lightAccentHover: '#8B384D',
    lightAccentSoft: '#F6C6CE',
    lightAccentOnSoft: '#5E1C2D',
    lightAccentBorder: '#D6A1AE',
  },
};

export const INTERPOLATED_THEME_VAR_KEYS: readonly string[] = [
  ...Object.keys(BASE_THEME_PAIRS),
  '--accent',
  '--accent-hover',
  '--accent-soft',
  '--accent-on-soft',
  '--accent-border',
];

// Narrow foreground crossover right before 0.5 so text stays legible against mid-luminance surfaces
function foregroundCurve(progress: number): number {
  const p = clamp01(progress);
  const t = clamp01((p - 0.44) / 0.06);
  return t * t * (3 - 2 * t);
}

const FOREGROUND_KEYS = new Set<string>([
  '--ink',
  '--ink-muted',
  '--accent-fg',
  '--accent-fg-muted',
  '--toast-fg',
  '--status-success',
  '--status-warning',
  '--status-danger',
]);

export function computeInterpolatedThemeVars(
  accent: AccentId,
  progress: number
): Record<string, string> {
  const p = clamp01(progress);
  const fgP = foregroundCurve(p);
  const spec = ACCENT_TOKEN_SPECS[accent] ?? ACCENT_TOKEN_SPECS.maroon;
  const result: Record<string, string> = {};

  for (const [key, pair] of Object.entries(BASE_THEME_PAIRS)) {
    const t = FOREGROUND_KEYS.has(key) ? fgP : p;
    result[key] = interpolateColor(pair.dark, pair.light, t);
  }

  const darkAccentSoft = mixSrgb(spec.darkAccent, DARK_SURFACE, 0.16);
  const darkAccentBorder = mixSrgb(spec.darkAccent, DARK_BORDER, 0.38);

  result['--accent'] = interpolateColor(spec.darkAccent, spec.lightAccent, p);
  result['--accent-hover'] = interpolateColor(spec.darkAccentHover, spec.lightAccentHover, p);
  result['--accent-soft'] = interpolateColor(darkAccentSoft, spec.lightAccentSoft, p);
  result['--accent-on-soft'] = interpolateColor(spec.darkAccent, spec.lightAccentOnSoft, fgP);
  result['--accent-border'] = interpolateColor(darkAccentBorder, spec.lightAccentBorder, p);

  if (spec.chartOverride) {
    result[spec.chartOverride.key] = interpolateColor(
      spec.chartOverride.dark,
      spec.chartOverride.light,
      p
    );
  }

  return result;
}

export function getInterpolatedAccentColor(accent: AccentId, progress: number): string {
  const spec = ACCENT_TOKEN_SPECS[accent] ?? ACCENT_TOKEN_SPECS.maroon;
  return interpolateColor(spec.darkAccent, spec.lightAccent, progress);
}

export function applyThemeProgressToDocument(
  doc: Document,
  accent: AccentId,
  progress: number
): void {
  const root = doc.documentElement;
  const vars = computeInterpolatedThemeVars(accent, progress);
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}

export function clearThemeProgressFromDocument(doc: Document): void {
  const root = doc.documentElement;
  for (const key of INTERPOLATED_THEME_VAR_KEYS) {
    root.style.removeProperty(key);
  }
}

export function computeSwitchDragProgress(
  startProgress: number,
  deltaX: number,
  travelDistancePx: number
): number {
  if (travelDistancePx <= 0) return clamp01(startProgress);
  return clamp01(startProgress + deltaX / travelDistancePx);
}

export function resolveSwitchReleaseTarget(
  currentMode: ThemeMode,
  releaseProgress: number,
  wasDragged: boolean
): ThemeMode {
  if (!wasDragged) {
    return currentMode === 'light' ? 'dark' : 'light';
  }
  return clamp01(releaseProgress) >= 0.5 ? 'light' : 'dark';
}
