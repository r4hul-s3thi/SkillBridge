import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarFile } from '../skillswap/src/services/calendar.mjs';
const session = {
  id:10, topic:'Learn React, design & CSS', status:'accepted',
  date:'2027-01-02T04:45:00+05:30', duration:60,
  participant:{ name:'Kai', email:'private@example.org' }
};
test('confirmed events preserve the instant across offsets and midnight', () => {
  const data = calendarFile(session, 0);
  assert.match(data, /DTSTART:20270101T231500Z\r\nDTEND:20270102T001500Z/);
  assert.ok(data.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!data.includes('private@example.org'));
  assert.equal(data.match(/UID:.*@skillbridge.local/)[0],calendarFile(session).match(/UID:.*@skillbridge.local/)[0]);
});
test('UTF-8 lines fold at 75 bytes and user input cannot add properties', () => {
  const data = calendarFile({...session, topic:'🌟'.repeat(25)+'\nATTENDEE:guest, A; B\\'});
  assert.ok(data.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
  assert.ok(!data.includes('\nATTENDEE'));
  assert.ok(data.replace(/\r\n /g,'').includes('🌟'.repeat(25)+' ATTENDEE:guest\\, A\\; B\\\\'));
});
test('skip pending, rejected and incomplete events', () => {
  for(const fields of [{status:'pending'},{status:'rejected'},{date:'invalid'},{duration:0}]) {
    assert.throws(()=>calendarFile({...session,...fields}));
  }
});
