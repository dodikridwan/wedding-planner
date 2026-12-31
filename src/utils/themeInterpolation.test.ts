import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeInterpolatedThemeVars,
  computeSwitchDragProgress,
  interpolateColor,
  resolveSwitchReleaseTarget,
} from './themeInterpolation';
import { ACCENT_PALETTES, computeContrastRatio } from './theme';

test('interpolateColor returns exact endpoints and smooth midpoints for hex and rgba', () => {
  assert.equal(interpolateColor('#000000', '#FFFFFF', 0), '#000000');
  assert.equal(interpolateColor('#000000', '#FFFFFF', 1), '#FFFFFF');
  assert.equal(interpolateColor('#000000', '#FFFFFF', 0.5), '#808080');
  assert.equal(interpolateColor('#000000', '#FFFFFF', -0.4), '#000000');
  assert.equal(interpolateColor('#000000', '#FFFFFF', 1.8), '#FFFFFF');

  const blendedRgba = interpolateColor('rgba(0, 0, 0, 0.2)', 'rgba(100, 200, 50, 0.8)', 0.5);
  assert.equal(blendedRgba, 'rgba(50, 100, 25, 0.5)');
});

test('computeInterpolatedThemeVars matches exact dark and light tokens across all accents', () => {
  for (const palette of ACCENT_PALETTES) {
    const darkVars = computeInterpolatedThemeVars(palette.id, 0);
    const midVars = computeInterpolatedThemeVars(palette.id, 0.5);
    const lightVars = computeInterpolatedThemeVars(palette.id, 1);

    assert.equal(darkVars['--canvas'], '#141213');
    assert.equal(lightVars['--canvas'], '#FAF8F6');
    assert.notEqual(midVars['--canvas'], darkVars['--canvas']);
    assert.notEqual(midVars['--canvas'], lightVars['--canvas']);
    assert.ok(computeContrastRatio(midVars['--ink'], midVars['--surface']) >= 4.5);

    assert.equal(lightVars['--accent'], palette.primary.toUpperCase());
    assert.equal(lightVars['--accent-soft'], palette.soft.toUpperCase());
    assert.equal(darkVars['--ink'], '#F4F0F1');
    assert.equal(lightVars['--ink'], '#1D191B');
  }
});

test('computeSwitchDragProgress maps horizontal drag into [0, 1] and clamps at track edges', () => {
  assert.equal(computeSwitchDragProgress(1, -18, 36), 0.5);
  assert.equal(computeSwitchDragProgress(1, -36, 36), 0);
  assert.equal(computeSwitchDragProgress(1, -80, 36), 0);
  assert.equal(computeSwitchDragProgress(0, 18, 36), 0.5);
  assert.equal(computeSwitchDragProgress(0, 90, 36), 1);
  assert.equal(computeSwitchDragProgress(0.5, 0, 0), 0.5);
});

test('resolveSwitchReleaseTarget toggles on click and snaps by 0.5 threshold on drag', () => {
  assert.equal(resolveSwitchReleaseTarget('light', 1, false), 'dark');
  assert.equal(resolveSwitchReleaseTarget('dark', 0, false), 'light');

  assert.equal(resolveSwitchReleaseTarget('light', 0.49, true), 'dark');
  assert.equal(resolveSwitchReleaseTarget('light', 0.5, true), 'light');
  assert.equal(resolveSwitchReleaseTarget('light', 0.72, true), 'light');
  assert.equal(resolveSwitchReleaseTarget('dark', 0.51, true), 'light');
  assert.equal(resolveSwitchReleaseTarget('dark', 0.3, true), 'dark');
});
