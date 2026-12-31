import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ALLOWED_EMAILS,
  isEmailAllowed,
  isValidRecipientEmail,
  parseAllowedEmails,
} from './access';

test('parseAllowedEmails parses comma-separated emails, trims, lowercases, and deduplicates', () => {
  const parsed = parseAllowedEmails('  Andi@Example.com, NADIA@example.com , andi@example.com ');
  assert.deepEqual(parsed, ['andi@example.com', 'nadia@example.com']);
});

test('parseAllowedEmails falls back to default allowlist when unset or invalid', () => {
  assert.deepEqual(parseAllowedEmails(''), [...DEFAULT_ALLOWED_EMAILS]);
  assert.deepEqual(parseAllowedEmails('not-an-email'), [...DEFAULT_ALLOWED_EMAILS]);
});

test('isEmailAllowed requires verified email matching allowlist case-insensitively', () => {
  const allow = ['suami@gmail.com', 'istri@gmail.com'];
  assert.equal(isEmailAllowed('SUAMI@gmail.com', true, allow), true);
  assert.equal(isEmailAllowed('istri@gmail.com', true, allow), true);
  // Spoofed unverified email must be rejected
  assert.equal(isEmailAllowed('suami@gmail.com', false, allow), false);
  assert.equal(isEmailAllowed('suami@gmail.com', undefined, allow), false);
  // Additional notification recipients or strangers must be rejected
  assert.equal(isEmailAllowed('wo.tambahan@gmail.com', true, allow), false);
  assert.equal(isEmailAllowed('', true, allow), false);
});

test('isValidRecipientEmail validates standard email addresses and rejects malformed inputs', () => {
  assert.equal(isValidRecipientEmail('keluarga@gmail.com'), true);
  assert.equal(isValidRecipientEmail('  panitia.acara@domain.co.id '), true);
  assert.equal(isValidRecipientEmail('tanpa-at.com'), false);
  assert.equal(isValidRecipientEmail('spasi di@gmail.com'), false);
  assert.equal(isValidRecipientEmail('a@b'), false);
});
