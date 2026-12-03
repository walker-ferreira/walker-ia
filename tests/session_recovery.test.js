import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { saveSession, loadSession, clearSession, listSessions } from '../core/session_recovery.js';

test('saveSession + loadSession roundtrip', () => {
  const s = saveSession({ mode: 'code', model: 'gemini', lastMessage: 'teste' });
  assert.equal(s.ok, true);
  const l = loadSession();
  assert.equal(l.ok, true);
  assert.equal(l.session.mode, 'code');
  assert.equal(l.session.model, 'gemini');
});

test('clearSession remove arquivo', () => {
  saveSession({ mode: 'x' });
  const c = clearSession();
  assert.equal(c.ok, true);
  const l = loadSession();
  assert.equal(l.ok, false);
});

test('listSessions retorna array', () => {
  saveSession({ mode: 'y' });
  const list = listSessions();
  assert.ok(Array.isArray(list));
  assert.ok(list.length >= 1);
  clearSession();
});