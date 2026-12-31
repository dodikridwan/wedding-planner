import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCENT_PALETTES,
  DEFAULT_APPEARANCE,
  computeContrastRatio,
  parseAppearance,
} from './theme';

test('parseAppearance returns defaults on empty or invalid input', () => {
  assert.deepEqual(parseAppearance(null), DEFAULT_APPEARANCE);
  assert.deepEqual(parseAppearance('not-json'), DEFAULT_APPEARANCE);
  assert.deepEqual(parseAppearance(JSON.stringify({ mode: 'system', accent: 'unknown' })), {
    mode: 'light',
    accent: 'maroon',
  });
});

test('parseAppearance restores valid mode and accent', () => {
  assert.deepEqual(parseAppearance(JSON.stringify({ mode: 'dark', accent: 'sage' })), {
    mode: 'dark',
    accent: 'sage',
  });
});

test('all 6 accent palettes satisfy WCAG AA (>= 4.5:1) in light and dark mode', () => {
  const lightCanvas = '#FAF8F6';
  const lightSurface = '#FFFFFF';
  const darkCanvas = '#141213';
  const darkSurface = '#1C191B';
  const darkButtonInk = '#161315';

  assert.equal(ACCENT_PALETTES.length, 6);

  for (const palette of ACCENT_PALETTES) {
    assert.ok(
      computeContrastRatio('#FFFFFF', palette.primary) >= 4.5,
      `${palette.label}: white on primary failed AA`
    );
    assert.ok(
      computeContrastRatio(palette.primary, lightSurface) >= 4.5,
      `${palette.label}: primary link on white surface failed AA`
    );
    assert.ok(
      computeContrastRatio(palette.primary, lightCanvas) >= 4.5,
      `${palette.label}: primary link on light canvas failed AA`
    );
    assert.ok(
      computeContrastRatio(palette.onSoft, palette.soft) >= 4.5,
      `${palette.label}: active menu text on soft tint failed AA`
    );
    assert.ok(
      computeContrastRatio(darkButtonInk, palette.soft) >= 4.5,
      `${palette.label}: dark button text on soft accent failed AA`
    );
    assert.ok(
      computeContrastRatio(palette.soft, darkSurface) >= 4.5,
      `${palette.label}: soft accent on dark surface failed AA`
    );
    assert.ok(
      computeContrastRatio(palette.soft, darkCanvas) >= 4.5,
      `${palette.label}: soft accent on dark canvas failed AA`
    );
  }
});

test('neutral light and dark text tokens satisfy WCAG AA', () => {
  assert.ok(computeContrastRatio('#1D191B', '#FFFFFF') >= 4.5);
  assert.ok(computeContrastRatio('#574D51', '#FFFFFF') >= 4.5);
  assert.ok(computeContrastRatio('#574D51', '#FAF8F6') >= 4.5);
  assert.ok(computeContrastRatio('#F4F0F1', '#1C191B') >= 4.5);
  assert.ok(computeContrastRatio('#B5ACB0', '#1C191B') >= 4.5);
  assert.ok(computeContrastRatio('#B5ACB0', '#141213') >= 4.5);
});
