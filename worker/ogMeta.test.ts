import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { rewriteOpenGraphUrls } from './ogMeta';

const SAMPLE_HTML = `<!doctype html>
<html lang="id">
  <head>
    <meta property="og:url" content="/" />
    <meta property="og:image" content="/og-image.png" />
    <meta property="og:image:secure_url" content="/og-image.png" />
    <meta name="twitter:image" content="/og-image.png" />
  </head>
</html>`;

test('rewriteOpenGraphUrls resolves relative og:url and og:image tags to absolute origin URLs', () => {
  const rewritten = rewriteOpenGraphUrls(SAMPLE_HTML, 'https://wedding-planner.example.workers.dev/');
  assert.ok(rewritten.includes('<meta property="og:url" content="https://wedding-planner.example.workers.dev/" />'));
  assert.ok(rewritten.includes('<meta property="og:image" content="https://wedding-planner.example.workers.dev/og-image.png" />'));
  assert.ok(rewritten.includes('<meta property="og:image:secure_url" content="https://wedding-planner.example.workers.dev/og-image.png" />'));
  assert.ok(rewritten.includes('<meta name="twitter:image" content="https://wedding-planner.example.workers.dev/og-image.png" />'));
});

test('rewriteOpenGraphUrls rewrites real index.html Open Graph tags cleanly', () => {
  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const rewritten = rewriteOpenGraphUrls(indexHtml, 'https://wedding-planner.example.workers.dev');
  assert.ok(rewritten.includes('property="og:url" content="https://wedding-planner.example.workers.dev/"'));
  assert.ok(rewritten.includes('property="og:image" content="https://wedding-planner.example.workers.dev/og-image.png"'));
  assert.ok(rewritten.includes('property="og:image:secure_url" content="https://wedding-planner.example.workers.dev/og-image.png"'));
  assert.ok(rewritten.includes('name="twitter:image" content="https://wedding-planner.example.workers.dev/og-image.png"'));
});

test('rewriteOpenGraphUrls leaves HTML unchanged for invalid origins', () => {
  assert.equal(rewriteOpenGraphUrls(SAMPLE_HTML, ''), SAMPLE_HTML);
  assert.equal(rewriteOpenGraphUrls(SAMPLE_HTML, 'javascript:alert(1)'), SAMPLE_HTML);
});
