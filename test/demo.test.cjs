const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

test('standalone demo builds as a single offline page with no external resources', () => {
  const page = require('../tools/demo.cjs');
  assert.match(page, /<!doctype html>/i);
  assert.match(page, /OpenTimetable/);
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new vm.Script(scripts[0][1]));
  assert.doesNotMatch(page, /<script[^>]+src=|<iframe|<link\b|\bfetch\(|XMLHttpRequest|sendBeacon|localStorage|UrlFetchApp/i);
});
