import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isProtectedOrganizerView,
  ORGANIZER_PIN_LENGTH,
  sanitizePinInput,
  verifyOrganizerPin,
} from './accessGate';

test('isProtectedOrganizerView protects control, proyeccion, and qr while keeping invitado public', () => {
  assert.equal(isProtectedOrganizerView('control'), true);
  assert.equal(isProtectedOrganizerView('proyeccion'), true);
  assert.equal(isProtectedOrganizerView('qr'), true);
  assert.equal(isProtectedOrganizerView('invitado'), false);
});

test('sanitizePinInput strips non-digits and clamps to 4 numeric characters', () => {
  assert.equal(sanitizePinInput('01a20b99'), '0120');
  assert.equal(sanitizePinInput('  12-3456'), '1234');
  assert.equal(ORGANIZER_PIN_LENGTH, 4);
});

test('verifyOrganizerPin accepts only exact code 0120 and rejects invalid codes', () => {
  assert.equal(verifyOrganizerPin('0120'), true);
  assert.equal(verifyOrganizerPin('120'), false);
  assert.equal(verifyOrganizerPin('0121'), false);
  assert.equal(verifyOrganizerPin('0000'), false);
  assert.equal(verifyOrganizerPin(''), false);
});
