import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

test('firestore.rules starts with default-deny safety net and rules_version 2', () => {
  assert.ok(rulesContent.includes("rules_version = '2';"));
  assert.ok(rulesContent.includes('match /{document=**} {\n      allow read, write: if false;\n    }'));
});

test('every collection in firebase-blueprint.json has a hardened match block in firestore.rules', () => {
  const expectedSegments = [
    'match /workspaces/{workspaceId}',
    'match /plannerOptions/{optionId}',
    'match /budgetItems/{itemId}',
    'match /seserahanItems/{itemId}',
    'match /guests/{guestId}',
    'match /kuaRequirements/{itemId}',
    'match /kuaWorkflowSteps/{stepId}',
    'match /vendors/{vendorId}',
    'match /tasks/{taskId}',
    'match /timelineEvents/{eventId}',
    'match /maharItems/{itemId}',
    'match /notificationRecipients/{recipientId}',
    'match /notificationMeta/{metaId}',
    'match /users/{userId}',
  ];
  assert.equal(Object.keys(blueprint.firestore).length, expectedSegments.length);
  for (const seg of expectedSegments) {
    assert.ok(rulesContent.includes(seg), `Missing match block: ${seg}`);
  }
});

test('Dirty Dozen security guards exist across shared couple workspace rules', () => {
  // Strict 2-account allowlist with verified email
  assert.ok(rulesContent.includes('function isAllowedCouple()'));
  assert.ok(rulesContent.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesContent.includes('request.auth.token.email.lower() in ['));
  // Fixed shared workspace guard
  assert.ok(rulesContent.includes("function isMainWorkspace(workspaceId) {\n      return workspaceId == 'main';\n    }"));
  // ID hardening
  assert.ok(rulesContent.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  // Parent master gate
  assert.ok(rulesContent.includes('parentWorkspaceExists(workspaceId)'));
  // No blanket list on workspaces or users
  assert.ok(rulesContent.includes('allow list: if false;'));
  // Strict server timestamps
  assert.ok(rulesContent.includes('incoming().createdAt == request.time'));
  assert.ok(rulesContent.includes('incoming().updatedAt == request.time'));
  // Immutable workspaceId, createdBy & createdAt on updates
  assert.ok(rulesContent.includes('incoming().workspaceId == existing().workspaceId'));
  assert.ok(rulesContent.includes('incoming().createdBy == existing().createdBy'));
  assert.ok(rulesContent.includes('incoming().createdAt == existing().createdAt'));
  // Scoped list enforcement on shared workspace
  assert.ok(rulesContent.includes('resource.data.workspaceId == workspaceId'));
  // Server-only notificationMeta locked out from client SDKs
  assert.ok(
    rulesContent.includes('match /notificationMeta/{metaId} {\n        allow read, write: if false;\n      }')
  );
  // Client cannot forge lastNotifiedDate on create
  assert.ok(rulesContent.includes("(!('lastNotifiedDate' in incoming()) || incoming().lastNotifiedDate == '')"));
  // Legacy /users/{userId} is strictly read-only for migration
  assert.ok(rulesContent.includes('allow create, update, delete: if false;'));
});
