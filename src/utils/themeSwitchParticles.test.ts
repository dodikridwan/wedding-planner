import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSwitchParticles, evaluateSwitchParticle } from './themeSwitchParticles';

test('buildSwitchParticles creates moon, sun, and ambient burst particles inside unit bounds', () => {
  const particles = buildSwitchParticles();
  const mainParticles = particles.filter((p) => !p.ambient);
  const ambientParticles = particles.filter((p) => p.ambient);

  assert.ok(mainParticles.length >= 40);
  assert.equal(ambientParticles.length, 16);

  for (const p of particles) {
    assert.ok(p.moonX >= 0 && p.moonX <= 1);
    assert.ok(p.moonY >= 0 && p.moonY <= 1);
    assert.ok(p.sunX >= 0 && p.sunX <= 1);
    assert.ok(p.sunY >= 0 && p.sunY <= 1);
  }
});

test('evaluateSwitchParticle lands on exact moon (0) and sun (1) positions with ambient hidden at rest', () => {
  const particles = buildSwitchParticles();

  for (const p of particles) {
    const atDark = evaluateSwitchParticle(p, 0);
    const atLight = evaluateSwitchParticle(p, 1);

    if (p.ambient) {
      assert.equal(atDark.alpha, 0);
      assert.equal(atLight.alpha, 0);
    } else {
      assert.ok(Math.abs(atDark.x - p.moonX) < 1e-6);
      assert.ok(Math.abs(atDark.y - p.moonY) < 1e-6);
      assert.equal(atDark.alpha, p.moonAlpha);
      assert.ok(Math.abs(atLight.x - p.sunX) < 1e-6);
      assert.ok(Math.abs(atLight.y - p.sunY) < 1e-6);
      assert.equal(atLight.alpha, p.sunAlpha);
    }
  }
});

test('evaluateSwitchParticle scatters particles mid-flight and shows ambient sparkles', () => {
  const particles = buildSwitchParticles();
  let totalDispersion = 0;
  let visibleAmbient = 0;

  for (const p of particles) {
    const mid = evaluateSwitchParticle(p, 0.5);
    assert.ok(mid.x >= 0 && mid.x <= 1);
    assert.ok(mid.y >= 0 && mid.y <= 1);

    if (p.ambient) {
      if (mid.alpha > 0.5) visibleAmbient += 1;
    } else {
      const linearX = (p.moonX + p.sunX) / 2;
      const linearY = (p.moonY + p.sunY) / 2;
      totalDispersion += Math.hypot(mid.x - linearX, mid.y - linearY);
    }
  }

  assert.equal(visibleAmbient, 16);
  assert.ok(totalDispersion > 4);
});
