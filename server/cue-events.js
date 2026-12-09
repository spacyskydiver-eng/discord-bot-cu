// Upcoming events shown on the site. Past events are dropped automatically.
const EVENTS = [
  {
    id: 'great-war',
    title: 'The Great War',
    // Moved from December to around the Easter holidays 2027 (owner, 9 Dec 2026). No date yet: set `date` (YYYY-MM-DD) and the
    // window hours below once it's fixed, and the countdowns, war windows and calendar file come back on their own.
    date: null,
    when: 'Around Easter 2027',
    setting: '1914 Europe',
    players: 500,
    type: 'Modded event',
    status: 'Applications opening soon',
    wiki: 'wiki',
    short: 'great-war-in-2-minutes',
  },
];

// The Great War's war windows: a fixed schedule on days 3, 5, 7, 10, 12 and 14 of the two weeks, three hours each, from
// WINDOW_HOUR_UTC (meeting 2, 14 Nov). Only computed once the event has a date; the hours are still to be announced.
const WINDOW_DAYS = [3, 5, 7, 10, 12, 14], WINDOW_HOUR_UTC = 19;
function dayAt(startIso, day) { const [y, m, d] = startIso.split('-').map(Number); return Date.UTC(y, m - 1, d + day - 1, WINDOW_HOUR_UTC) / 1000; }
const gw = EVENTS.find(e => e.id === 'great-war');
if (gw.date) gw.windows = WINDOW_DAYS.map(day => { const start = dayAt(gw.date, day); return { day, start, end: start + 3 * 3600 }; });

// the windows as a calendar file, each with a reminder half an hour before
function windowsIcs() {
  const w = EVENTS.find(e => e.id === 'great-war').windows || [];
  const stamp = ts => new Date(ts * 1000).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Collective Union Events//The Great War//EN', 'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:The Great War: war windows'];
  for (const x of w) lines.push('BEGIN:VEVENT', `UID:great-war-window-day${x.day}@cuevents.xyz`, `DTSTAMP:${stamp(x.start - 30 * 86400)}`,
    `DTSTART:${stamp(x.start)}`, `DTEND:${stamp(x.end)}`, `SUMMARY:The Great War: war window (day ${x.day})`,
    'DESCRIPTION:Nodes can only be captured inside a war window. Times may change before the event: see cuevents.xyz/great-war-in-2-minutes',
    'URL:https://cuevents.xyz/great-war-in-2-minutes',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:War window in 30 minutes', 'TRIGGER:-PT30M', 'END:VALARM', 'END:VEVENT');
  lines.push('END:VCALENDAR');
  // calendar lines longer than 75 characters are folded onto continuation lines that start with a space
  const fold = l => l.length <= 75 ? l : l.match(/.{1,74}/g).join('\r\n ');
  return lines.map(fold).join('\r\n') + '\r\n';
}

module.exports = function upcomingEvents(now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  // an event with no date yet stays listed (dates to be announced), after the dated ones
  return EVENTS.filter(e => !e.date || e.date >= today).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
};
module.exports.windowsIcs = windowsIcs;
