// A local iCalendar file. No account identifiers, attendee addresses or invitations.
function calendarText(value) {
  return String(value).replace(/[\x00-\x1F\x7F]/g, ' ').replace(/[\\,;]/g, '\\$&');
}

// Fold at a Unicode code point boundary. RFC 5545 counts octets, including the continuation space.
const encoding = new TextEncoder();
function fold(line) {
  let out = '', width = 0;
  for (const char of line) {
    const bytes = encoding.encode(char).length;
    if (width + bytes > 75) {
      out += '\r\n ';
      width = 1;
    }
    out += char;
    width += bytes;
  }
  return out;
}

function utc(t) {
  return new Date(t).toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z';
}

export function calendarFile(session, exported = Date.now()) {
  const start = Date.parse(session.date);
  if (session.status !== 'accepted' || !Number.isSafeInteger(session.id) || session.id < 1 ||
      !Number.isFinite(start) || !Number.isInteger(session.duration) || session.duration < 1 || session.duration > 1440)
    throw new Error('Choose a confirmed session with a valid date and duration.');

  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SkillBridge//Peer sessions//EN',
    'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    'UID:session-' + session.id + '-' + start + '@skillbridge.local',
    'DTSTAMP:' + utc(exported), 'DTSTART:' + utc(start), 'DTEND:' + utc(start + session.duration * 60000),
    'SUMMARY:' + calendarText(session.topic),
    'DESCRIPTION:SkillBridge session with ' + calendarText(session.participant.name),
    'STATUS:CONFIRMED', 'CLASS:PRIVATE', 'END:VEVENT', 'END:VCALENDAR', ''
  ].map(fold).join('\r\n');
}

export function downloadCalendar(session) {
  const url = URL.createObjectURL(new Blob([calendarFile(session)], { type:'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.download = 'SkillBridge-' + session.id + '.ics';
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
