import test from 'node:test';
import assert from 'node:assert/strict';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ALLOWED_PLATFORMS = ['Instagram', 'YouTube', 'LinkedIn', 'X / Twitter', 'TikTok', 'Facebook', 'Google Search', 'Referral'] as const;
const ALLOWED_STATUSES = ['New', 'Contacted', 'Qualified', 'Converted'] as const;

function validateLeadPayload(payload: Record<string, unknown>, authUid: string): { ok: boolean; reason?: string } {
  const requiredKeys = ['name', 'phone', 'email', 'socialPlatform', 'status', 'ownerId'];
  const allowedKeys = [...requiredKeys, 'notes'];
  const keys = Object.keys(payload);
  for (const req of requiredKeys) {
    if (!keys.includes(req)) return { ok: false, reason: `Missing required key: ${req}` };
  }
  for (const k of keys) {
    if (!allowedKeys.includes(k)) return { ok: false, reason: `Shadow field rejected: ${k}` };
  }
  if (payload.ownerId !== authUid) return { ok: false, reason: 'Identity spoofing rejected' };
  if (typeof payload.ownerId !== 'string' || payload.ownerId.length > 128 || !VALID_ID_REGEX.test(payload.ownerId)) {
    return { ok: false, reason: 'Invalid ownerId' };
  }
  if (typeof payload.name !== 'string' || payload.name.length < 1 || payload.name.length > 120) {
    return { ok: false, reason: 'Invalid name' };
  }
  if (typeof payload.phone !== 'string' || payload.phone.length < 3 || payload.phone.length > 40) {
    return { ok: false, reason: 'Invalid phone' };
  }
  if (typeof payload.email !== 'string' || payload.email.length > 160 || !VALID_EMAIL_REGEX.test(payload.email)) {
    return { ok: false, reason: 'Invalid email' };
  }
  if (!ALLOWED_PLATFORMS.includes(payload.socialPlatform as (typeof ALLOWED_PLATFORMS)[number])) {
    return { ok: false, reason: 'Invalid socialPlatform' };
  }
  if (!ALLOWED_STATUSES.includes(payload.status as (typeof ALLOWED_STATUSES)[number])) {
    return { ok: false, reason: 'Invalid status' };
  }
  if (payload.notes !== undefined && (typeof payload.notes !== 'string' || payload.notes.length > 500)) {
    return { ok: false, reason: 'Invalid notes' };
  }
  return { ok: true };
}

test('Dirty Dozen: rejects shadow fields such as isAdmin', () => {
  const res = validateLeadPayload(
    { name: 'Alex', phone: '555-0100', email: 'alex@example.com', socialPlatform: 'Instagram', status: 'New', ownerId: 'user1', isAdmin: true },
    'user1'
  );
  assert.equal(res.ok, false);
});

test('Dirty Dozen: rejects identity spoofing on ownerId', () => {
  const res = validateLeadPayload(
    { name: 'Alex', phone: '555-0100', email: 'alex@example.com', socialPlatform: 'Instagram', status: 'New', ownerId: 'victim_uid' },
    'attacker_uid'
  );
  assert.equal(res.ok, false);
});

test('Dirty Dozen: rejects invalid status enum and oversized notes', () => {
  const badStatus = validateLeadPayload(
    { name: 'Alex', phone: '555-0100', email: 'alex@example.com', socialPlatform: 'YouTube', status: 'Hacked', ownerId: 'user1' },
    'user1'
  );
  assert.equal(badStatus.ok, false);

  const hugeNotes = validateLeadPayload(
    { name: 'Alex', phone: '555-0100', email: 'alex@example.com', socialPlatform: 'YouTube', status: 'New', ownerId: 'user1', notes: 'x'.repeat(501) },
    'user1'
  );
  assert.equal(hugeNotes.ok, false);
});

test('Valid lead payload passes schema checks', () => {
  const res = validateLeadPayload(
    { name: 'Maya Lin', phone: '+1 415 555 0199', email: 'maya@studio.io', socialPlatform: 'LinkedIn', status: 'New', ownerId: 'user1', notes: 'Interested in Ebook Bundle' },
    'user1'
  );
  assert.equal(res.ok, true);
});
