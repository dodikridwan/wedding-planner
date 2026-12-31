export interface SwitchParticle {
  id: number;
  moonX: number;
  moonY: number;
  sunX: number;
  sunY: number;
  scatterX: number;
  scatterY: number;
  delay: number;
  moonAlpha: number;
  sunAlpha: number;
  ambient: boolean;
}

export interface RenderedParticle {
  x: number;
  y: number;
  alpha: number;
  scale: number;
}

export const GRID_SIZE = 13;

const MOON_BITMAP = [
  '.............',
  '....###......',
  '...###...#...',
  '..###........',
  '.###......#..',
  '.###.........',
  '.###.........',
  '.###.........',
  '..###.....#..',
  '..####...##..',
  '...#######...',
  '....#####....',
  '.............',
];

const SUN_BITMAP = [
  '......#......',
  '......#......',
  '..#...#...#..',
  '...#.....#...',
  '.....###.....',
  '....#####....',
  '###.#####.###',
  '....#####....',
  '.....###.....',
  '...#.....#...',
  '..#...#...#..',
  '......#......',
  '......#......',
];

function extractGridPoints(bitmap: readonly string[]): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  for (let row = 0; row < bitmap.length; row += 1) {
    const line = bitmap[row];
    for (let col = 0; col < line.length; col += 1) {
      if (line[col] === '#') {
        points.push({
          x: (col + 0.5) / GRID_SIZE,
          y: (row + 0.5) / GRID_SIZE,
        });
      }
    }
  }
  return points;
}

function deterministicUnit(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function buildSwitchParticles(): SwitchParticle[] {
  const moonPoints = extractGridPoints(MOON_BITMAP);
  const sunPoints = extractGridPoints(SUN_BITMAP);
  const count = Math.max(moonPoints.length, sunPoints.length);
  const particles: SwitchParticle[] = [];

  for (let i = 0; i < count; i += 1) {
    const hasMoon = i < moonPoints.length;
    const hasSun = i < sunPoints.length;
    const moon = hasMoon ? moonPoints[i] : moonPoints[i % moonPoints.length];
    const sun = hasSun ? sunPoints[i] : sunPoints[i % sunPoints.length];

    const angle = deterministicUnit(i + 1) * Math.PI * 2;
    const radius = 0.14 + deterministicUnit(i + 73) * 0.28;
    const delay = deterministicUnit(i + 151) * 0.22;

    particles.push({
      id: i,
      moonX: moon.x,
      moonY: moon.y,
      sunX: sun.x,
      sunY: sun.y,
      scatterX: Math.cos(angle) * radius,
      scatterY: Math.sin(angle) * radius,
      delay,
      moonAlpha: hasMoon ? 1 : 0,
      sunAlpha: hasSun ? 1 : 0,
      ambient: false,
    });
  }

  const ambientCount = 16;
  for (let j = 0; j < ambientCount; j += 1) {
    const idx = count + j;
    const angle = deterministicUnit(idx + 37) * Math.PI * 2;
    const radius = 0.2 + deterministicUnit(idx + 113) * 0.3;
    const startX = 0.35 + deterministicUnit(idx + 19) * 0.3;
    const startY = 0.35 + deterministicUnit(idx + 29) * 0.3;

    particles.push({
      id: idx,
      moonX: startX,
      moonY: startY,
      sunX: 1 - startX,
      sunY: 1 - startY,
      scatterX: Math.cos(angle) * radius,
      scatterY: Math.sin(angle) * radius,
      delay: deterministicUnit(idx + 211) * 0.2,
      moonAlpha: 0,
      sunAlpha: 0,
      ambient: true,
    });
  }

  return particles;
}

// progress: 0 = dark (moon), 1 = light (sun)
export function evaluateSwitchParticle(
  particle: SwitchParticle,
  progress: number
): RenderedParticle {
  const clamped = clamp01(progress);
  const span = 1 - particle.delay;
  const localT = span > 0 ? clamp01((clamped - particle.delay * 0.5) / (1 - particle.delay * 0.5)) : clamped;
  const eased = easeInOutCubic(localT);
  const burst = clamped <= 0 || clamped >= 1 ? 0 : Math.sin(Math.PI * clamped);
  const burstPeak = Math.pow(burst, 1.15);

  const baseX = particle.moonX + (particle.sunX - particle.moonX) * eased;
  const baseY = particle.moonY + (particle.sunY - particle.moonY) * eased;

  const x = clamp01(baseX + particle.scatterX * burstPeak);
  const y = clamp01(baseY + particle.scatterY * burstPeak);

  if (particle.ambient) {
    return {
      x,
      y,
      alpha: burst * 0.85,
      scale: 0.55 + burst * 0.45,
    };
  }

  const baseAlpha = particle.moonAlpha + (particle.sunAlpha - particle.moonAlpha) * eased;
  const alpha = clamp01(Math.max(baseAlpha, burst * 0.72));
  const scale = 1 - burst * 0.24;

  return { x, y, alpha, scale };
}
