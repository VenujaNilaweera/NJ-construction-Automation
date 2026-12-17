/* NJ BMS screens. Java (Monitor.java) sends the whole state to NJ.render(); the pages only draw it
   and call Android.* for actions. Equipment is drawn from CONFIRMED values, never from a button press.
   Each screen is built once when opened; updates only change texts and classes, so nothing flickers. */
'use strict';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DASH = '—';
const num = (v, d = 1) => (v === undefined || v === null ? DASH : (Math.abs(v) < 0.5 / 10 ** d ? 0 : v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
const unit = (v, u, d = 1) => (v === undefined || v === null ? DASH : `${num(v, d)} ${u}`);
/** Change an element only when its content changed. */
const html = (id, s) => { const el = $(id); if (el && el.__html !== s) { el.__html = s; el.innerHTML = s; } };
const text = (id, s) => { const el = $(id); if (el && el.textContent !== s) el.textContent = s; };
const chip = (tone, label) => `<span class="chip ${tone}">${esc(label)}</span>`;

const ICON = {
  energy: 'M13 2 4 14h7l-1 8 9-12h-7z',
  water: 'M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z',
  lights: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V18h6v-1.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z',
  alarms: 'M12 4 2.5 20h19zM12 10v4M12 17.2v.1',
  schedule: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4M8.5 15.5l2.5 2.5 4.5-4.5',
  history: 'M4 4v16h16M7 15l4-5 3 3 5-7',
  settings: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  bell: 'M6 9a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.3 21a2 2 0 0 0 3.4 0',
  battery: 'M3 8h15v8H3zM21 11v2M6 11v2M9 11v2',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19',
  next: 'M9 5l7 7-7 7',
  lock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3',
  fingerprint: 'M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4M14 13.12c0 2.38 0 6.38-1 8.88M17.29 21.02c.12-.6.43-2.3.5-3.02M2 12a10 10 0 0 1 18-6M2 16h.01M21.8 16c.2-2 .131-5.354 0-6M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2M8.65 22c.21-.66.45-1.32.57-2M9 6.8a6 6 0 0 1 9 5.2v2',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeoff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-3 3.9M6.6 6.6C3.7 8.5 2 12 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
  back: 'M15 5l-7 7 7 7',
  phone: 'M7 2.5h10a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1zM11 18.5h2',
  cloud: 'M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 10a4 4 0 0 1-.5 8z',
  plc: 'M4 5h16v14H4zM7 9h10M7 13h2M11 13h2M15 13h2M7 16h10',
  check: 'M5 13l4.500 4.500L19 8',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
};
const icon = (name, size = 22, w = 2) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[name]}"/></svg>`;

const bridge = window.Android;
let state = null;
/** Equipment drawing set, kept on this phone: 'classic' (WinCC style) or 'cartoon' (the earlier drawings). */
const styleKey = 'nj-equipment-style';
const equipStyle = () => { try { return localStorage.getItem(styleKey) === 'cartoon' ? 'cartoon' : 'classic'; } catch (e) { return 'classic'; } };
const art = (key) => (equipStyle() === 'cartoon' ? ART_CARTOON : ART)[key];
/** Fingerprint unlock: {available: this phone can do it, user: who it logs in ('' = not set up)}. Java owns it. */
let bio = { available: false, user: '' };
const readBio = () => { try { bio = JSON.parse(bridge.bioState()); } catch (e) { bio = { available: false, user: '' }; } };
let typed = null;  // what was typed to log in, only until the fingerprint offer has been answered
let levelWasOn;  // a tank or sump alarm was on at the last look
let screen = 'home';
let trendKey = 'ceb';
let trendHours = 24;  // how far back the History graph looks
let toastTimer;

/* ───────── touch feedback (the feels are in Haptics.java) ───────── */
const buzz = (feel) => bridge.haptic?.(feel);
const asked = {};          // equipment I just switched -> the state I asked for, until the building confirms it
let tripWasOn = null;
/** Feel the answer: the building confirmed my command, or the pump tripped while I am looking. */
function feelChanges() {
  if (!state) return;
  for (const id of Object.keys(asked)) {
    const d = state.devices?.[id];
    if (!d || d.pending) continue;
    if (live() && d.on === asked[id].on) { buzz('success'); delete asked[id]; } else if (Date.now() - asked[id].at > 20000) delete asked[id];
  }
  const trip = live() && !!state.pumpTrip;
  if (trip && tripWasOn === false) buzz('alarm');
  if (live()) tripWasOn = trip;
  const level = live() && !!(state.tankLow || state.sumpLow);
  if (level && levelWasOn === false) buzz('alarm');
  if (live()) levelWasOn = level;
}

/* ───────── state helpers ───────── */
/** May this account see a screen? Java sends no values for the others. Home, alarms and settings are for everyone. */
const AREAS = ['energy', 'water', 'lights', 'history', 'schedule'];
/** Lock times offered, in minutes. 0 = the login stays until the user logs out. */
const LOCKS = [[1, '1 min'], [5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 hour'], [480, '8 hours'], [0, 'Never']];
const maySee = (name) => !AREAS.includes(name) || !!state?.login?.see?.includes(name) || (name === 'water' && !!state?.trip);
const live = () => !!(state && state.online);
const meter = (id) => state && state.meters && state.meters.find((m) => m.id === id);
const clock = (t, seconds) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', ...(seconds && { second: '2-digit' }) });

const DEVICES = {
  pump: { on: 'Running', off: 'Off', toOn: 'Starting', toOff: 'Stopping', noOn: 'Not running', noOff: 'Still running' },
  valve: { on: 'Open', off: 'Closed', toOn: 'Opening', toOff: 'Closing', noOn: 'Not open', noOff: 'Not closed' },
  indoor: { on: 'On', off: 'Off', toOn: 'Turning on', toOff: 'Turning off', noOn: 'Did not turn on', noOff: 'Did not turn off' },
  outdoor: { on: 'On', off: 'Off', toOn: 'Turning on', toOff: 'Turning off', noOn: 'Did not turn on', noOff: 'Did not turn off' },
};
const WAIT_MS = 15000;  // the PLC needs up to 10 s to detect a pump trip
const differsSince = {};

/** What to show for one device: command and confirmed output compared, with a time limit. */
function look(id) {
  const d = state && state.devices && state.devices[id];
  const w = DEVICES[id];
  if (!d) return { label: 'No data', tone: 'off', on: false, command: null, locked: true };
  const differs = d.command !== null && d.command !== d.on;
  if (!differs) delete differsSince[id]; else if (!differsSince[id]) differsSince[id] = Date.now();
  const pending = live() && !(id === 'pump' && state.pumpTrip) && (d.pending || (differs && Date.now() - differsSince[id] < WAIT_MS));
  const r = { on: d.on, command: d.command, pending, sending: !!d.pending, locked: !live() || d.command === null || d.pending || d.may === false };
  if (id === 'pump' && state.pumpTrip) Object.assign(r, { label: 'Tripped', tone: 'bad' });
  else if (pending) Object.assign(r, { label: `${d.command ? w.toOn : w.toOff}…`, tone: 'warn' });
  else if (differs) Object.assign(r, { label: d.command ? w.noOn : w.noOff, tone: 'warn' });
  else Object.assign(r, { label: d.on ? w.on : w.off, tone: d.on ? 'good' : 'off' });
  return r;
}
/** Old values never carry a live-looking chip. */
const liveChip = (tone, label) => (live() ? chip(tone, label) : chip('off', state && state.devices ? `Last: ${label}` : 'No data'));

function setSwitch(id, r) {
  const el = $(id);
  el.setAttribute('aria-checked', String(!!r.command));
  el.classList.toggle('pending', !!r.sending);
  el.disabled = r.locked;
}

const ALARMS = [
  ['aSump', 'Water Sump Low Level', 'Water sump · low level'], ['aTank', 'Overhead Tank Low Level', 'Overhead tank · low level'],
  ['aPump', 'Water Pump Trip', 'Water pump · motor trip'], ['aSolar', 'Solar Failure', 'Solar inverter · failure'],
  ['aTemp', 'Server Room Temperature', 'Server room · temperature'],
];
const TRIP_TEXT = 'The motor can start the moment the trip switch is reset. Switch the pump command off and isolate the power before touching the motor.';
/** The alarms this phone works out itself or gets from the PLC: pump trip, tank low, sump low. Only while the data is live. */
const alarmOn = () => ({ aPump: live() && !!state.pumpTrip, aTank: live() && !!state.tankLow, aSump: live() && !!state.sumpLow });
const alarmCount = () => Object.values(alarmOn()).filter(Boolean).length;
const METERS = [['ceb', 'CEB'], ['gen', 'Generator'], ['ac', 'AC'], ['solar', 'Solar'], ['car', 'Car Charger']];

/* ───────── screens ───────── */
const SETTINGS_MENU = [
  ['YOU', [['account', 'blue', 'user', 'Account']]],
  ['BUILDING', [['connection', 'green', 'cloud', 'Connection']]],
  ['ALERTS', [['alerts', 'red', 'bell', 'Alerts'], ['phonesetup', 'amber', 'battery', 'Phone setup']]],
  ['APP', [['appearance', 'grey', 'sun', 'Appearance and touch'], ['storage', 'blue', 'history', 'History storage']]],
];
const SHUTDOWN_BUTTON = '<button class="btn wide off" data-action="shutdown">Shut down app (saves battery)</button>';
const ACCESS_NAMES = { energy: 'Energy', water: 'Water', lights: 'Lights', history: 'History', schedule: 'Schedule', pump: 'Water pump', valve: 'Garden valve' };
/** The settings list and the pages inside it. */
const inSettings = (name) => name === 'settings' || SCREENS[name]?.parent === 'settings';
const SCREENS = {
  home: {
    title: 'NJ Consultants', sub: 'Building management system',
    build: () => `<div class="tiles">${[
      ['energy', 'Energy', 'Electrical meters'], ['water', 'Water', 'Tanks, pump, valve'], ['lights', 'Lights & Shades', 'Lighting control'],
      ['alarms', 'Alarms', ''], ['schedule', 'Schedule', 'Maintenance'], ['history', 'History', 'Trends'],
    ].map(([id, name, sub]) => `<button class="tile ${id}" id="t-${id}" data-open="${id}"><span class="ic">${icon(id)}</span><span><b>${esc(name)}</b><small id="s-${id}">${sub}</small></span></button>`).join('')}</div>
      <div class="panel"><section><h2>ELECTRICITY</h2>${PANEL.slice(0, 6).map(panelRow).join('')}</section>
        <section><h2>WATER &amp; LIGHTS</h2>${PANEL.slice(6).map(panelRow).join('')}</section></div>`,
    update() {
      const active = alarmCount() > 0;
      text('s-alarms', !live() ? 'Unknown, not live' : active ? `${alarmCount()} active` : 'All normal');
      $('t-alarms').classList.toggle('alert', !!active);
      for (const id of AREAS) $(`t-${id}`).style.display = maySee(id) ? '' : 'none';
      for (const [i, [id, , value, tone]] of PANEL.entries()) {
        $(id).parentElement.style.display = maySee(i < 6 ? 'energy' : id === 'r-lights' ? 'lights' : 'water') ? '' : 'none';
        if (i === 0 || i === 6) $(id).closest('section').style.visibility = maySee(i ? 'water' : 'energy') || (i && maySee('lights')) ? '' : 'hidden';
        text(id, live() ? value() : DASH);
        $(id).className = live() && tone ? tone() : '';
      }
    },
  },

  energy: {
    title: 'Energy', sub: 'Electrical meters',
    build: () => METERS.map(([id, name]) => `<section class="card"><div class="ch"><h3>${name}</h3><span id="c-${id}"></span><span class="num live" style="margin-left:auto"><span id="kw-${id}">${DASH}</span><i>kW</i></span></div>
        <div class="fields live"><div><span>Voltage</span><b id="v-${id}">${DASH}</b><i>V</i></div><div><span>Current</span><b id="a-${id}">${DASH}</b><i>A</i></div><div><span>Frequency</span><b id="hz-${id}">${DASH}</b><i>Hz</i></div><div><span>PF</span><b id="pf-${id}">${DASH}</b></div><div><span>Apparent</span><b id="kva-${id}">${DASH}</b><i>kVA</i></div></div></section>`).join(''),
    update() {
      for (const [id] of METERS) {
        const m = meter(id) || {};
        for (const k of ['kw', 'v', 'a', 'hz', 'kva']) text(`${k}-${id}`, num(m[k]));
        text(`pf-${id}`, num(m.pf));
        html(`c-${id}`, !live() ? chip('off', 'Not live') : m.lost ? chip('bad', 'No Modbus data') : id === 'solar' ? chip(m.a > 0 ? 'good' : 'off', m.a > 0 ? 'Supplying' : 'Idle') : chip(m.a > 0 ? 'good' : 'off', m.a > 0 ? 'Active' : 'Idle'));
      }
    },
  },

  water: {
    title: 'Water', sub: 'Tanks, pump, valve and meter',
    build: () => `
      <section class="card" id="pumpCard"><div class="ch"><h3>Water pump</h3><span id="pumpChip"></span></div>
        <div class="art">${art('pump')}<div class="ctl"><span>Command<b id="pumpCmd">${DASH}</b></span><button class="sw" role="switch" aria-label="Pump command" id="pumpSw" data-switch="pump"></button></div></div>
        <p class="note" id="by-pump"></p><div class="warnbox" id="trip" hidden>${TRIP_TEXT}</div></section>
      <section class="card" id="valveCard"><div class="ch"><h3>Garden valve</h3><span id="valveChip"></span></div>
        <div class="art">${art('valve')}<div class="ctl"><span>Command<b id="valveCmd">${DASH}</b></span><button class="sw" role="switch" aria-label="Valve command" id="valveSw" data-switch="valve"></button></div></div><p class="note" id="by-valve"></p></section>
      <section class="card" id="tankCard"><div class="ch"><h3>Overhead tank</h3><span id="tankChip"></span></div>
        <div class="art tall">${art('tank')}<div><div class="num live"><span id="tankM">${DASH}</span><i>m of 1.2 m</i></div><div class="bar"><i id="tankBar"></i></div><p class="note">Temporary scale</p></div></div></section>
      <section class="card" id="sumpCard"><div class="ch"><h3>Water sump</h3><span id="sumpChip"></span></div>
        <div class="art tall">${art('sump')}<div><div class="num live"><span id="sumpPct">${DASH}</span><i>% full</i></div><div class="bar"><i id="sumpBar"></i></div><p class="note">Temporary scale</p></div></div></section>
      <section class="card" id="meterCard"><h3>Water meter · main</h3><div class="dial">${art('meter')}</div>
        <div class="figures">${[['litres', 'Cumulative'], ['month', 'This month'], ['today', 'This day'], ['yesterday', 'Yesterday']]
          .map(([id, name]) => `<div><span>${name}</span><b class="live"><span id="${id}">${DASH}</span><i>L</i></b></div>`).join('')}</div>
        <p class="note">Month and day totals need the database.</p></section>`,
    update() {
      const s = state, pump = look('pump'), valve = look('valve');
      html('pumpChip', liveChip(pump.tone, pump.label));
      text('pumpCmd', pump.command === null ? DASH : pump.command ? 'On' : 'Off');
      setSwitch('pumpSw', pump);
      $('trip').hidden = !(live() && s.pumpTrip);
      $('pumpCard').classList.toggle('alert', live() && !!s.pumpTrip);
      part('pumpCard', 'rotor')?.classList.toggle('spin', live() && pump.on && !s.pumpTrip);
      const led = part('pumpCard', 'status');
      if (led) led.style.fill = live() && s.pumpTrip ? 'var(--bad)' : live() && pump.on ? 'var(--good)' : '';

      html('valveChip', liveChip(valve.tone, valve.label));
      text('valveCmd', valve.command === null ? DASH : valve.command ? 'Open' : 'Closed');
      setSwitch('valveSw', valve);
      text('by-pump', byText('pump'));
      text('by-valve', byText('valve', 'Opened', 'Closed'));
      part('valveCard', 'handle').style.transform = `rotate(${valve.on ? 0 : 90}deg)`;
      part('valveCard', 'gate').style.transform = `translateY(${valve.on ? -42 : 0}px)`;

      const tank = s.tank || { fill: 0 }, sump = s.sump || { fill: 0 };
      html('tankChip', liveChip(tank.label === 'Low level' ? 'warn' : 'good', tank.label || ''));
      text('tankM', num(tank.metres, 2));
      level('tankCard', tank.fill, 239, 177.3, 91.26);
      $('tankBar').style.width = `${tank.fill * 100}%`;
      html('sumpChip', liveChip(sump.label === 'Low level' ? 'warn' : 'good', sump.label || ''));
      text('sumpPct', s.sump ? String(Math.round(sump.fill * 100)) : DASH);
      level('sumpCard', sump.fill, 208, 110, 120.25);
      $('sumpBar').style.width = `${sump.fill * 100}%`;
      text('litres', num(s.waterTotal, 1));
      const counter = part('meterCard', 'total');
      if (counter) counter.textContent = s.waterTotal === undefined ? '' : String(Math.floor(s.waterTotal));
    },
  },

  lights: {
    title: 'Lights & Shades', sub: 'Tap a light to switch it',
    // Same tiles as the desktop app: the whole tile is the button.
    build: () => `<div class="lamps">${[['indoor', 'Indoor lights'], ['outdoor', 'Outdoor lights']].map(([id, name]) => `<button class="lamp" role="switch" id="b-${id}" data-switch="${id}" aria-label="${name}">
        ${icon('lights', 48)}<span><b>${name}</b><span id="l-${id}">${DASH}</span></span></button>`).join('')}</div>
      <section class="card"><h3>Last command</h3><p class="note" id="by-lights"></p></section>
      <section class="card"><div class="ch"><h3>Shades</h3>${chip('off', 'Not connected')}</div></section>`,
    update() {
      for (const id of ['indoor', 'outdoor']) {
        const r = look(id), el = $(`b-${id}`);
        el.setAttribute('aria-checked', String(r.on));
        el.classList.toggle('pending', !!r.pending);
        el.disabled = r.locked;
        text(`l-${id}`, live() ? r.label : state.devices ? `Last: ${r.label}` : 'No data');
      }
      html('by-lights', [['Indoor', 'indoor'], ['Outdoor', 'outdoor']].map(([n, id]) => [n, byText(id)]).filter(([, t]) => t).map(([n, t]) => esc(`${n}: ${t}`)).join('<br>') || 'Nobody has switched the lights from an app yet.');
    },
  },

  alarms: {
    title: 'Alarms', sub: 'Active alarms and alarm log',
    // Same list as the desktop app. Pump trip, tank low and sump low are live; solar and temperature must not claim "Normal".
    build: () => `<section class="card"><div class="ch wrap"><h3>Alarm status</h3><span id="counts" class="counts"></span></div>
        ${ALARMS.map(([key, name, source]) => `<div class="alarm" id="al-${key}">${art(key)}<div><b>${name}</b><small>${source}</small></div>
          <span class="mark" id="m-${key}">${art('unknown')}${chip('off', 'Not connected')}</span></div>`).join('')}
        <div class="warnbox" id="trip2" hidden>${TRIP_TEXT}</div></section>
      <section class="card"><h3>Alarm log</h3><div id="log" class="list"></div></section>`,
    update() {
      const on = alarmOn(), trip = on.aPump, n = alarmCount();
      for (const key of ['aPump', 'aTank', 'aSump']) {
        html(`m-${key}`, !live() ? `${art('unknown')}${chip('off', 'Unknown')}` : on[key] ? `${art('bad')}${chip('bad', 'Alarm')}` : `${art('ok')}${chip('good', 'Normal')}`);
        $(`al-${key}`).classList.toggle('alert', on[key]);
      }
      html('counts', `${chip(n ? 'bad' : 'off', `${n} active`)}${chip(live() && n < 3 ? 'good' : 'off', `${live() ? 3 - n : 0} normal`)}${chip('off', '2 not connected')}`);
      $('trip2').hidden = !trip;
      html('log', state.log.map((e) => `<div class="row"><span>${esc(e.name)}<br><span class="note">${esc(when(e.t))}</span></span>${chip(e.alarm ? 'bad' : 'good', e.alarm ? 'Alarm' : 'Normal')}</div>`).join('') || '<p class="note">No alarms recorded on this phone.</p>');
    },
  },

  schedule: {
    title: 'Schedule', sub: 'Maintenance reminders',
    build: () => `<section class="card"><h3>New reminder</h3>
        <label class="field">Task<input id="task" maxlength="80" placeholder="Service the generator"></label>
        <div class="pair"><label class="field">Date<input id="date" type="date" value="${isoDate(new Date())}"></label><label class="field">Time<input id="time" type="time" value="09:00"></label></div>
        <button class="btn primary wide" data-action="addTask">Add reminder</button></section>
      <section class="card"><h3>Tasks</h3><div id="tasks" class="list"></div></section>
      <p class="note">Saved on this phone. Reminders arrive while background alerts are on.</p>`,
    update() {
      const now = `${isoDate(new Date())} ${clock(Date.now())}`;
      const tasks = [...state.tasks].sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (a.date + a.time).localeCompare(b.date + b.time));
      html('tasks', tasks.map((t) => {
        const due = !t.done && `${t.date} ${t.time}` <= now;
        return `<div class="task ${t.done ? 'done' : ''}">
          <button class="iconbtn" role="checkbox" aria-checked="${!!t.done}" data-action="done" data-id="${t.id}" data-done="${!t.done}" aria-label="${esc(t.title)} done"><span class="tick">${icon('check', 14, 3)}</span></button>
          <div><b>${esc(t.title)}</b><small class="${due ? 'due' : ''}">${esc(shortDate(t.date))}, ${esc(t.time)}${due ? ' · due' : ''}</small></div>
          <button class="iconbtn" data-action="delete" data-id="${t.id}" data-title="${esc(t.title)}" aria-label="Delete ${esc(t.title)}">${icon('trash', 18)}</button></div>`;
      }).join('') || '<p class="note">No tasks yet.</p>');
    },
  },

  history: {
    title: 'History', sub: 'Recorded on this phone',
    build: () => `<div class="seg">${Object.entries(TRENDS).map(([k, t]) => `<button data-action="trend" data-key="${k}" aria-pressed="${k === trendKey}">${t[0]}</button>`).join('')}</div>
      <div class="spans">${SPANS.map(([h, l]) => `<button data-action="span" data-key="${h}" aria-pressed="${h === trendHours}">${l}</button>`).join('')}</div>
      <section class="card"><div class="ch"><h3 id="trendName"></h3><span class="num live" id="trendNow"></span></div><div id="chart"></div></section>
      <p class="note">Recorded every 30 seconds while the app or background alerts are on. Space used: Settings, History storage.</p>`,
    update() { drawTrend(); },
  },

  settings: {
    title: 'Settings', sub: '',
    // Like a phone's own settings: a list, each entry opens its own page.
    build: () => SETTINGS_MENU.map(([group, rows]) => `<h2 class="sgl">${group}</h2><div class="sgroup">${rows.map(([id, tone, ic, name]) =>
      `<button class="srow" data-open="${id}"><span class="sic ${tone}">${icon(ic, 20)}</span><span class="st"><b>${name}</b><small id="m-${id}">${DASH}</small></span><span class="snext">${icon('next', 18)}</span></button>`).join('')}</div>`).join('') + SHUTDOWN_BUTTON,
    update() {
      const s = state;
      try { const h = JSON.parse(bridge.historyInfo()); text('m-storage', `${(h.bytes / 1048576).toFixed(1)} of ${h.limitMb} MB used`); } catch (e) { text('m-storage', DASH); }
      text('m-account', s.login?.user ? `Logged in as ${s.login.user}` : s.login?.lastUser ? `${s.login.lastUser} · locked` : 'Not logged in');
      text('m-connection', !s.configured ? 'Not set up' : live() ? 'Connected' : 'Not live');
      text('m-alerts', !s.notifications ? 'Notifications are blocked' : s.background ? 'On, also when the app is closed' : 'Only while the app is open');
      text('m-phonesetup', s.battery ? 'No restrictions' : 'Battery restricted, alerts may be late');
      text('m-appearance', `${s.theme === 'light' ? 'Light' : 'Dark'}, ${equipStyle() === 'cartoon' ? 'cartoon' : 'WinCC'} drawings, vibration ${s.haptics ? 'on' : 'off'}`);
    },
  },

  storage: {
    title: 'History storage', sub: 'The database on this phone', parent: 'settings',
    build: () => `<section class="card"><h3>Space used</h3><div class="row first"><span>Now</span><b id="dbSize">${DASH}</b></div>
        <div class="row"><span>Readings</span><b id="dbRows">${DASH}</b></div><div class="row"><span>Oldest</span><b id="dbOldest">${DASH}</b></div></section>
      <section class="card"><h3>Limit</h3><div class="seg" style="margin-top:8px">${LIMITS.map((mb) => `<button data-action="limit" data-key="${mb}">${mb} MB</button>`).join('')}</div>
        <p class="note">When the database reaches the limit, the oldest readings are deleted. 10 MB holds about two months.</p></section>
      <section class="card"><button class="btn wide off" data-action="clearHistory">Delete all history</button></section>`,
    update() {
      let info = {};
      try { info = JSON.parse(bridge.historyInfo()); } catch (e) { /* not ready */ }
      text('dbSize', info.bytes === undefined ? DASH : info.bytes < 1048576 ? `${Math.round(info.bytes / 1024)} KB` : `${(info.bytes / 1048576).toFixed(1)} MB`);
      text('dbRows', info.rows === undefined ? DASH : String(info.rows));
      text('dbOldest', info.oldest ? `${day(info.oldest)}, ${clock(info.oldest)}` : 'Nothing yet');
      document.querySelectorAll('[data-action="limit"]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.key) === info.limitMb)));
    },
  },

  account: {
    title: 'Account', sub: 'Login and what you may do', parent: 'settings',
    build: () => `<section class="card"><div class="ch"><h3>Login</h3><span id="loginChip"></span></div><p class="note">Needed to switch equipment. It locks after 5 minutes without use.</p>
        <button class="btn wide" data-action="login" id="loginBtn"></button></section>
      <section class="card"><h3>Your access</h3><div class="row"><span>Can see</span><b id="canSee"></b></div><div class="row"><span>Can control</span><b id="canControl"></b></div>
        <p class="note">An admin sets this on the server PC.</p></section>`,
    update() {
      const l = state.login || {};
      html('loginChip', l.user ? chip('good', l.user) : chip('off', l.ready ? 'Locked' : 'No logins yet'));
      text('loginBtn', l.user ? 'Log out' : 'Log in');
      const names = (list) => (list || []).map((i) => ACCESS_NAMES[i] || i).join(', ');
      text('canSee', names(l.see) || 'Alarms only');
      text('canControl', names(l.control) || 'Nothing');
    },
  },

  connection: {
    title: 'Connection', sub: 'AWS cloud', parent: 'settings',
    build: () => `<section class="card"><div class="ch"><h3>AWS connection</h3><span id="conChip"></span></div><p class="note" id="conText"></p>
        <button class="btn primary wide" data-action="import">Import connection file</button><button class="btn wide" data-action="forget" id="forget">Remove connection</button></section>`,
    update() {
      const s = state;
      html('conChip', !s.configured ? chip('warn', 'Not set up') : live() ? chip('good', 'Connected') : chip('bad', 'Not live'));
      text('conText', s.configured ? `Thing: ${s.thing}. ${s.problem || 'Receiving data.'}` : 'Get the file nj-phone.njkey from your administrator, save it on this phone, then import it.');
      $('forget').hidden = !s.configured;
    },
  },

  alerts: {
    title: 'Alerts', sub: 'Notifications', parent: 'settings',
    build: () => `<section class="card"><div class="row first"><span>Alerts when the app is closed</span><span class="ctl"><b id="bgText"></b><button class="sw" role="switch" id="bg" data-action="background" aria-label="Alerts when the app is closed"></button></span></div>
        <div class="row"><span>Notifications</span><span id="notChip"></span></div></section>
      <section class="card"><button class="btn wide first" data-action="test">Send a test notification</button><button class="btn wide" data-action="notifications">Notification settings</button></section>`,
    update() {
      const s = state;
      html('notChip', s.notifications ? chip('good', 'Allowed') : chip('bad', 'Blocked'));
      text('bgText', s.background ? 'On' : 'Off');
      $('bg').setAttribute('aria-checked', String(s.background));
    },
  },

  phonesetup: {
    title: 'Phone setup', sub: 'Keep alerts running', parent: 'settings',
    build: () => `<section class="card"><div class="row first"><span>Battery</span><span id="batChip"></span></div></section>
      <section class="card"><h3>Redmi and Xiaomi phones</h3><p class="note">Turn on Autostart, and in App info set Battery saver to No restrictions. Otherwise the phone stops the alerts.</p>
        <button class="btn wide" data-action="autostart">Autostart</button><button class="btn wide" data-action="battery">App info</button></section>`,
    update() { html('batChip', state.battery ? chip('good', 'No restrictions') : chip('warn', 'Restricted')); },
  },

  appearance: {
    title: 'Appearance', sub: 'Colours and touch', parent: 'settings',
    build: () => `<section class="card"><h3>Theme</h3><div class="seg two"><button data-action="theme" data-key="dark">Dark</button><button data-action="theme" data-key="light">Light</button></div></section>
      <section class="card"><h3>Equipment style</h3><div class="seg two"><button data-action="equip" data-key="classic">Classic WinCC</button><button data-action="equip" data-key="cartoon">Cartoon</button></div>
        <p class="note">How the pump, valves, tanks and meter are drawn on the Water and Alarms screens.</p></section>
      <section class="card" id="bioCard"><h3>Fingerprint</h3><p class="note" id="bioNote"></p><button class="btn wide" id="bioOff" data-action="bioOff" hidden>Turn off fingerprint</button></section>
      <section class="card"><h3>Lock a login after</h3><div class="seg" style="margin-top:8px">${LOCKS.map(([m, l]) => `<button data-action="lock" data-key="${m}">${l}</button>`).join('')}</div>
        <p class="note">Time without use, then the PIN is asked again before the next control. Alarms never need a login.</p></section>
      <section class="card"><div class="row first"><span>Touch vibration</span><span class="ctl"><b id="hapText"></b><button class="sw" role="switch" id="hap" data-action="haptics" aria-label="Touch vibration"></button></span></div>
        <p class="note">A different feel for on, off, confirmed and refused.</p></section>`,
    update() {
      document.querySelectorAll('[data-action="theme"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === state.theme)));
      document.querySelectorAll('[data-action="equip"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === equipStyle())));
      document.querySelectorAll('[data-action="lock"]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.key) === state.lockMin)));
      readBio();
      text('bioNote', !bio.available ? 'This phone has no fingerprint set up in Android Settings, or it is too old for this.'
        : bio.user ? `Logs in as ${bio.user}. Your rights are the same as with the PIN.` : 'Log in with your PIN and choose "Yes, use it" when you are asked.');
      $('bioOff').hidden = !bio.user;
      text('hapText', state.haptics ? 'On' : 'Off');
      $('hap').setAttribute('aria-checked', String(!!state.haptics));
    },
  },
};

/** Live status panel on the home page: the readings that matter, five a side. [id, label, value, tone] */
const kw = (id) => () => unit(meter(id)?.kw, 'kW');
const lightsOn = () => { const n = ['indoor', 'outdoor'].filter((id) => look(id).on).length; return n ? `${n} on` : 'All off'; };
const PANEL = [
  ['r-kw', 'CEB power', kw('ceb')], ['r-v', 'Voltage', () => unit(meter('ceb')?.v, 'V')],
  ['r-gen', 'Generator', kw('gen')], ['r-ac', 'AC', kw('ac')], ['r-solar', 'Solar', kw('solar')], ['r-car', 'Car charger', kw('car')],
  ['r-pump', 'Pump', () => look('pump').label, () => ({ good: 'good', bad: 'bad' }[look('pump').tone] || '')],
  ['r-valve', 'Garden valve', () => look('valve').label, () => (look('valve').tone === 'good' ? 'good' : '')],
  ['r-tank', 'Tank', () => unit(state.tank?.metres, 'm', 2)],
  ['r-total', 'Water meter', () => unit(state.waterTotal, 'L', 0)], ['r-lights', 'Lights', lightsOn, () => (lightsOn() === 'All off' ? '' : 'good')],
];
const panelRow = ([id, label]) => `<div class="r"><span>${label}</span><b id="${id}">${DASH}</b></div>`;

/* ───────── drawing helpers ───────── */
const part = (cardId, name) => $(cardId).querySelector(`[data-part="${name}"]`);
function level(cardId, fill, bottom, full, drawnY) {
  const y = bottom - full * fill;
  const water = part(cardId, 'water');
  water.style.y = `${y}px`;
  water.style.height = `${bottom - y}px`;
  part(cardId, 'surface').style.transform = `translateY(${y - drawnY}px)`;
}

const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shortDate = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });

const SPANS = [[1, '1 hour'], [6, '6 hours'], [24, '24 hours'], [168, '7 days'], [720, '30 days']];
const LIMITS = [10, 25, 50, 100, 250];  // MB the history database may use
const TRENDS = { ceb: ['CEB', 'kW', 1], gen: ['Generator', 'kW', 1], ac: ['AC', 'kW', 1], solar: ['Solar', 'kW', 1], car: ['Car Charger', 'kW', 1], tank: ['Tank', 'm', 2], water: ['Water meter', 'L', 0] };
let trendDrawn = '';
const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
/** One value over the chosen time, averaged into 60 steps: a clean line, with breaks where nothing was recorded. */
function drawTrend() {
  let data = {};
  try { data = JSON.parse(bridge.series(trendKey, trendHours)); } catch (e) { /* nothing recorded */ }
  const points = data.points || [];
  const [name, u, d] = TRENDS[trendKey];
  const last = points[points.length - 1];
  const stamp = `${trendKey}:${trendHours}:${points.length}:${last ? last.join(',') : ''}:${live()}`;
  if (stamp === trendDrawn) return;
  trendDrawn = stamp;
  text('trendName', name);
  html('trendNow', last ? `${live() ? '' : '<i>last </i>'}${num(last[1], d)}<i>${u}</i>` : DASH);
  if (!points.length) { html('chart', '<p class="note">Nothing recorded in this time yet.</p>'); return; }
  const values = points.map((p) => p[1]);
  const min = Math.min(...values), max = Math.max(...values), average = values.reduce((a, b) => a + b, 0) / values.length;
  // Power starts at zero; levels and the water counter are zoomed to what they did.
  const base = u === 'kW' ? Math.min(0, min) : min;
  const top = u === 'kW' ? Math.max(0, max) : max;
  const room = (top - base) * 0.08 || 1;
  const lo = base === 0 ? 0 : base - room, hi = top === 0 ? 0 : top + room;
  // The graph starts where the recording starts, so a short history still fills it.
  const end = Date.now(), start = Math.min(points[0][0] - data.step / 2, end - 600000);
  const x = (t) => 40 + 296 * Math.min(1, Math.max(0, (t - start) / (end - start)));
  const y = (v) => 196 - 182 * (v - lo) / (hi - lo || 1);
  const runs = [];
  for (const p of points) {
    const run = runs[runs.length - 1];
    if (run && p[0] - run[run.length - 1][0] <= data.step * 2.5) run.push(p); else runs.push([p]);
  }
  const zero = y(Math.min(Math.max(0, lo), hi));
  const shapes = runs.map((run) => {
    if (run.length === 1) return `<circle class="dot" cx="${x(run[0][0]).toFixed(1)}" cy="${y(run[0][1]).toFixed(1)}" r="3"/>`;
    const line = run.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('');
    return `<path class="area" d="${line}L${x(run[run.length - 1][0]).toFixed(1)} ${zero}L${x(run[0][0]).toFixed(1)} ${zero}Z"/><path class="line" d="${line}"/>`;
  }).join('');
  const when = (t) => (end - start > 86400000 ? day(t) : clock(t));
  html('chart', `<svg class="chart" viewBox="0 0 340 218" role="img" aria-label="${name}, ${num(min, d)} to ${num(max, d)} ${u}">
    ${[0, 1, 2, 3, 4].map((i) => lo + (hi - lo) * i / 4).map((v) => `<line class="grid" x1="40" x2="336" y1="${y(v)}" y2="${y(v)}"/><text x="34" y="${y(v) + 4}" text-anchor="end">${num(v, d)}</text>`).join('')}
    ${shapes}<text x="40" y="214">${when(start)}</text><text x="188" y="214" text-anchor="middle">${when((start + end) / 2)}</text><text x="336" y="214" text-anchor="end">now</text></svg>
    <div class="fields" style="grid-template-columns:repeat(3,1fr)">${[['Lowest', min], ['Average', average], ['Highest', max]].map(([n, v]) => `<div><span>${n}</span>${num(v, d)}<i>${u}</i></div>`).join('')}</div>`);
}

/* ───────── frame ───────── */
function buildFrame() {
  const node = (id, name) => `<span class="node" id="n-${id}">${icon(id, 16)}<span>${name}</span></span>`;
  $('top').innerHTML = `<div class="title"><button class="round" data-open="home" aria-label="Back" id="back">${icon('back')}</button><div><h1 id="h1"></h1><p id="sub"></p></div>
      <button class="round" data-open="settings" aria-label="Settings" id="gear">${icon('settings')}</button></div>
    <button id="chain" data-action="connection" aria-label="Connection status">${node('phone', 'Phone')}<span class="wire" id="w-cloud"></span>${node('cloud', 'Cloud')}<span class="wire" id="w-plc"></span>${node('plc', 'PLC')}<span id="updated"><span id="u1"></span><b id="u2"></b></span></button>`;
  $('bar').innerHTML = [['b-kw', 'CEB power'], ['b-tank', 'Tank'], ['b-pump', 'Pump'], ['b-l', 'Water meter']].map(([id, n]) => `<div><span>${n}</span><span id="${id}" style="font:inherit;color:inherit">${DASH}</span></div>`).join('');
}

function drawFrame() {
  const s = state || {};
  const on = (id, v) => $(id).classList.toggle('on', !!v);
  on('n-phone', s.phone); on('n-cloud', s.cloud); on('w-cloud', s.cloud); on('n-plc', s.online); on('w-plc', s.online);
  text('u1', live() ? 'Updated' : 'Last update');
  text('u2', !s.measuredAt ? DASH : Date.now() - s.measuredAt < 86400000 ? clock(s.measuredAt, true) : shortDate(isoDate(new Date(s.measuredAt))));

  $('app').classList.toggle('wait', !state || (s.configured && !!s.catchingUp));
  const message = !state || inSettings(screen) || (s.configured && s.catchingUp) ? '' : !s.configured ? 'Not connected yet.' : s.problem || (!s.notifications ? 'Notifications are blocked. Alarms cannot reach you.' : '');
  $('notice').hidden = !message;
  html('notice', message ? `<span>${esc(message)}</span>${!s.configured ? '<button data-open="settings">Set up</button>' : s.problem ? '' : '<button data-open="settings">Settings</button>'}` : '');

  text('b-kw', live() ? unit(meter('ceb')?.kw, 'kW') : DASH);
  text('b-tank', live() ? unit(s.tank?.metres, 'm', 2) : DASH);
  text('b-pump', live() ? look('pump').label : DASH);
  text('b-l', live() ? unit(s.waterTotal, 'L', 0) : DASH);
}

function render() {
  $('app').classList.toggle('stale', !live());
  $('app').classList.toggle('nodata', !(state && state.devices));
  if (state) drawGate();
  drawFrame();
  if (state && !maySee(screen)) { open('home'); return; }  // the admin just took this away
  if (state) SCREENS[screen].update();
  if (state && state.devices && !state.catchingUp) { void $('screen').offsetWidth; $('screen').classList.remove('fresh'); }
  feelChanges();
}

function open(name) {
  if (name === 'shutdown') { ACTIONS.shutdown(); return; }  // the button on the notification
  if (!SCREENS[name] || !maySee(name)) return;
  if (inSettings(name) && state && state.configured && !state.login?.lastUser) { askLogin(() => open(name)); return; }
  if (name === screen && $('screen').firstChild) { closeSheet(); render(); return; }  // keep typed text and scroll position
  // Slide like the phone itself: deeper pages come from the right, going back from the left.
  const depth = (n) => (n === 'home' ? 0 : SCREENS[n].parent ? 2 : 1);
  const first = !$('screen').firstChild;
  const back = depth(name) < depth(screen);
  closeSheet();
  if (first || calm || document.hidden || !document.startViewTransition) { show(name); return; }
  const root = document.documentElement;
  root.dataset.nav = back ? 'back' : 'forward';
  moving?.skipTransition();
  const mine = moving = document.startViewTransition(() => show(name));
  mine.ready.catch(() => {});
  mine.finished.catch(() => {}).then(() => { if (moving === mine) { moving = null; delete root.dataset.nav; } });
}

let moving = null;  // the page slide that is running
function show(name) {
  screen = name;
  trendDrawn = '';
  if (document.activeElement) document.activeElement.blur();
  $('app').classList.toggle('home', name === 'home');
  $('back').hidden = name === 'home';
  $('gear').hidden = inSettings(name);
  $('back').dataset.open = SCREENS[name].parent || 'home';
  text('h1', SCREENS[name].title);
  text('sub', SCREENS[name].sub);
  $('screen').classList.add('fresh');
  $('screen').innerHTML = SCREENS[name].build();
  $('screen').scrollTop = 0;
  render();
}

function toast(message) {
  text('toast', message);
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 5000);
}

/* ───────── questions ───────── */
let onYes = null;
function ask(title, body, yes, action, tone = 'primary') {
  onYes = action;
  $('sheet').innerHTML = `<div class="box" role="alertdialog" aria-label="${esc(title)}"><h3>${esc(title)}</h3><p>${esc(body)}</p>
    <button class="btn ${tone} wide" data-action="yes">${esc(yes)}</button>${action ? '<button class="btn wide" data-action="cancel" id="no">Cancel</button>' : ''}</div>`;
  $('sheet').hidden = false;
  $('no')?.focus({ preventScroll: true, focusVisible: false });
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The sheet is gone at once; a picture of it (no ids, no typed values, not touchable) slides away. */
function closeSheet() {
  const sheet = $('sheet');
  if (!sheet.hidden && !calm) {
    const ghost = sheet.cloneNode(true);
    ghost.id = 'sheetOut';
    ghost.inert = true;
    ghost.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    $('sheetOut')?.remove();
    sheet.after(ghost);
    setTimeout(() => ghost.remove(), 220);
  }
  sheet.hidden = true;
  sheet.innerHTML = '';
  onYes = null;
  afterLogin = null;
}

/* ───────── login: Java decides, this only asks for the PIN ───────── */
let afterLogin = null;
let gateShown = '';
/** A pump trip opens the app without a login. */
const gated = () => !state.login?.lastUser && !state.trip;
/** Until someone logs in, this covers the app. Java sends no values before that. */
function drawGate() {
  const kind = !state || !gated() ? '' : !state.configured ? 'setup' : !state.login?.ready ? 'wait' : 'login';
  if (kind && $('gateTrip')) $('gateTrip').hidden = !state.trip;
  $('sheet').classList.toggle('gate', !!kind);
  if (kind && !$('sheet').hidden && $('sheet').querySelector('[role=alertdialog]')) return;  // a message to read first
  if (kind === gateShown && (!kind || !$('sheet').hidden)) return;
  const was = gateShown;
  gateShown = kind;
  if (!kind) { if (was) closeSheet(); return; }
  const trip = '<div class="warnbox" id="gateTrip" hidden>Water pump tripped.</div>';
  if (kind === 'login') { askLogin(); $('loginForm').insertAdjacentHTML('afterbegin', trip); $('loginCancel').hidden = true; text('loginWhy', 'NJ Consultants · Building management system'); } else {
    $('sheet').innerHTML = `<div class="box"><h3>NJ BMS</h3>${trip}<p>${kind === 'setup' ? 'Get the connection file from your administrator, save it on this phone, then import it.' : esc((!state.cloud && state.problem) || (state.login?.oldFile ? 'This connection file is old. An admin makes a new one in the PC app, under Settings, Users.' : 'Waiting for the logins. An admin creates them in the PC app, under Settings, Users.'))}</p>
      <button class="btn primary wide" data-action="import">Import connection file</button></div>`;
    $('sheet').hidden = false;
  }
  $('gateTrip').hidden = !state.trip;
}
function askLogin(action) {
  if (!state.login?.ready) { toast('No logins received yet. Create them in the PC app, under Settings, Users.'); return; }
  closeSheet();
  afterLogin = action || null;
  readBio();
  const finger = bio.available && bio.user;
  $('sheet').innerHTML = `<form class="box login" id="loginForm" role="dialog" aria-label="Log in">
    <img class="logo" src="bms.svg" alt=""><h3>Log in</h3><p id="loginWhy" class="why">Enter your PIN to control the building.</p>
    <div class="lf"><label for="user">Username</label><span class="lf-in">${icon('user', 20)}<input id="user" maxlength="20" autocomplete="off" autocapitalize="words" value="${esc(state.login.lastUser)}"></span></div>
    <div class="lf"><label for="pin">PIN</label><span class="lf-in">${icon('lock', 20)}<input id="pin" type="password" inputmode="numeric" maxlength="12" autocomplete="off">
      <button type="button" class="lf-eye" data-action="eye" aria-label="Show PIN" aria-pressed="false">${icon('eye', 20)}</button></span></div>
    <p class="loginbad" id="loginBad" role="alert"></p>
    ${finger ? `<button type="button" class="btn wide fpbtn" data-action="bioUnlock">${icon('fingerprint', 22)}Use fingerprint</button>` : ''}
    <button class="btn primary wide" id="loginGo">Log in</button><button type="button" class="linkbtn" data-action="cancel" id="loginCancel">Cancel</button></form>`;
  $('sheet').hidden = false;
  $('loginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    $('loginGo').disabled = true;
    typed = { name: $('user').value, pin: $('pin').value };
    bridge.login($('user').value, $('pin').value);
  });
  if (finger && !calm) setTimeout(() => { if ($('loginForm')) bridge.bioUnlock(); }, 400);  // ask for the finger as soon as the box is there
  else if (finger) setTimeout(() => { if ($('loginForm')) bridge.bioUnlock(); }, 0);
  $('pin').addEventListener('input', () => buzz('key'));
  $(state.login.lastUser ? 'pin' : 'user').focus();
}
function loginResult(problem) {
  if (!$('loginForm') || $('sheet').hidden) return;
  buzz(problem ? 'error' : 'success');
  if (problem && !calm) $('loginForm').animate([0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 340, easing: 'ease-in-out' });
  if (problem) { typed = null; text('loginBad', problem); $('pin').value = ''; $('pin').focus(); $('loginGo').disabled = false; return; }
  const action = afterLogin;
  closeSheet();
  if (action) action();
  offerFingerprint();
}
/** After a PIN login that worked: offer the fingerprint, once, if the phone can do it and it is not set up. */
function offerFingerprint() {
  const t = typed; typed = null;
  if (!t) return;  // the login itself was the fingerprint
  readBio();
  if (!bio.available || bio.user) return;
  const name = state.login?.user || t.name;
  ask('Use your fingerprint next time?', `You log in as ${name} with your fingerprint instead of the PIN. Your rights stay the same, and you can turn it off in Settings.`, 'Yes, use it', () => bridge.bioEnrol(name, t.pin));
}
/** Java: the fingerprint was set up, turned off, or did not work. */
function bio_(event, message) {
  if (event === 'on') toast('Fingerprint is on');
  else if (event === 'off') toast('Fingerprint is off');
  else if (message) toast(message);
  if (event !== 'failed') render();
}

function toggle(id) {
  const r = look(id);
  if (r.locked) { buzz('blocked'); return; }
  if (!state.login?.user && !state.devices[id].free) { buzz('warning'); askLogin(() => toggle(id)); return; }
  const on = !r.command;
  const send = () => {
    buzz(on ? 'on' : 'off');
    asked[id] = { on, at: Date.now() };
    bridge.command(id, on);
    Object.assign(state.devices[id], { command: on, pending: true });  // show it at once; Java confirms or takes it back
    render();
  };
  if (on && (id === 'pump' || id === 'valve')) buzz('ask');
  if (id === 'pump' && on) ask('Start the water pump?', 'The motor starts at the building. Make sure nobody is working on it.', 'Start pump', send);
  else if (id === 'valve' && on) ask('Open the garden valve?', 'Water runs until you close the valve.', 'Open valve', send);
  else send();
}

/** "On by Venuja · OFFICE-PC · 8 Dec, 17:05" */
const byText = (id, on = 'On', off = 'Off') => {
  const b = state.devices?.[id]?.by;
  return b ? `${b.on ? on : off} by ${b.user} · ${b.device} · ${shortDate(isoDate(new Date(b.at)))}, ${clock(b.at)}${b.alarm ? ' · alarm, no PIN' : ''}` : '';
};

const ACTIONS = {
  yes: () => { const action = onYes; closeSheet(); if (action) action(); render(); },
  cancel: () => { closeSheet(); render(); },
  eye: (el) => {
    const show = $('pin').type === 'password';
    $('pin').type = show ? 'text' : 'password';
    el.innerHTML = icon(show ? 'eyeoff' : 'eye', 20);
    el.setAttribute('aria-pressed', String(show));
    el.setAttribute('aria-label', show ? 'Hide PIN' : 'Show PIN');
  },
  shutdown: () => {
    buzz('ask');
    ask('Shut down the app?', 'It stops using the battery. Pump alarms will NOT reach this phone until you open the app again.', 'Shut down', () => { buzz('delete'); bridge.shutDown(); }, 'danger');
  },
  login: () => (state.login?.user ? bridge.logout() : askLogin()),
  connection: () => toast(!state || !state.configured ? 'Not connected yet. Set it up in Settings.'
    : `Internet ${state.phone ? 'on' : 'off'}. AWS ${state.cloud ? `replied in ${state.latencyMs} ms` : 'not reached'}. PLC data ${state.ageS === null ? 'not received' : state.ageS < 100 ? `${state.ageS} s old` : `${Math.round(state.ageS / 60)} min old`}.`),
  addTask: () => {
    const title = $('task').value.trim();
    if (!title || !$('date').value || !$('time').value) { buzz('warning'); toast('Enter the task, date and time.'); return; }
    buzz('success');
    bridge.addTask(title, $('date').value, $('time').value);
    $('task').value = '';
    document.activeElement.blur();
  },
  done: (el) => { buzz(el.dataset.done === 'true' ? 'success' : 'off'); bridge.setTaskDone(el.dataset.id, el.dataset.done === 'true'); },
  delete: (el) => { buzz('ask'); ask('Delete this task?', el.dataset.title, 'Delete', () => { buzz('delete'); bridge.deleteTask(el.dataset.id); }, 'danger'); },
  span: (el) => { trendHours = Number(el.dataset.key); document.querySelectorAll('[data-action="span"]').forEach((b) => b.setAttribute('aria-pressed', String(b === el))); drawTrend(); },
  limit: (el) => { bridge.setHistoryLimit(Number(el.dataset.key)); },
  clearHistory: () => { ask('Delete all history?', 'The readings kept on this phone are removed. This cannot be undone.', 'Delete', () => bridge.clearHistory(), 'off'); },
  trend: (el) => { trendKey = el.dataset.key; document.querySelectorAll('[data-action="trend"]').forEach((b) => b.setAttribute('aria-pressed', String(b === el))); drawTrend(); },
  import: () => bridge.importKey(),
  forget: () => { buzz('ask'); ask('Remove the connection?', 'Alerts stop, and you need the connection file to connect again.', 'Remove', () => { buzz('delete'); bridge.forgetKey(); }, 'danger'); },
  background: () => { buzz(state.background ? 'off' : 'on'); state.background = !state.background; bridge.setBackground(state.background); render(); },
  test: () => bridge.testNotification(),
  notifications: () => bridge.notificationSettings(),
  autostart: () => bridge.autostartSettings(),
  battery: () => bridge.batterySettings(),
  bioUnlock: () => { readBio(); if (bio.user) bridge.bioUnlock(); },
  bioOff: () => { bridge.bioOff(); },
  lock: (el) => { bridge.setLock(Number(el.dataset.key)); },
  equip: (el) => { try { localStorage.setItem(styleKey, el.dataset.key); } catch (e) { /* storage off: stays classic */ } render(); },
  haptics: () => { state.haptics = !state.haptics; bridge.setHaptics(state.haptics); render(); },  // Java plays it
  theme: (el) => { state.theme = el.dataset.key; document.documentElement.dataset.theme = state.theme; bridge.setTheme(state.theme); render(); },
};

document.addEventListener('click', (event) => {
  if (event.target === $('sheet')) { buzz('back'); closeSheet(); return; }
  const el = event.target.closest('[data-open],[data-switch],[data-action]');
  if (!el || el.disabled) return;
  // Switches and actions with their own result are felt where they happen; these are the plain presses.
  if (el.dataset.open) buzz(el.id === 'back' ? 'back' : 'tap');
  else if (['trend', 'span', 'limit', 'theme', 'equip', 'lock'].includes(el.dataset.action)) buzz('select');
  else if (el.dataset.action === 'cancel') buzz('back');
  else if (['yes', 'eye', 'login', 'import', 'test', 'notifications', 'autostart', 'battery', 'connection'].includes(el.dataset.action)) buzz('tap');
  if (el.dataset.open) open(el.dataset.open);
  else if (el.dataset.switch) toggle(el.dataset.switch);
  else ACTIONS[el.dataset.action]?.(el);
});

// A greyed-out switch gives no click, so feel it when the finger lands on it.
document.addEventListener('pointerdown', (event) => {
  if (event.target.closest?.('[data-switch]:disabled')) buzz('blocked');
});

/** Called by Java. */
window.NJ = { loginResult, bio: bio_,
  render(next) {
    if (!next || !next.log) return;
    state = next;
    document.documentElement.dataset.theme = state.theme;
    if (state.catchingUp) $('screen').classList.add('fresh');  // back from the background: no movement from old to new values
    render();
  },
  open,
  toast,
  imported: () => ask('Connection saved', 'Now delete nj-phone.njkey from this phone. Anyone with that file can control the building.', 'OK', null),
  /** Android back button. true = handled here. */
  back() {
    if (state && gated()) return false;
    if (!$('sheet').hidden) { closeSheet(); return true; }
    if (screen !== 'home') { open(SCREENS[screen].parent || 'home'); return true; }
    return false;
  },
};

/* The readings bar makes room for the keyboard. */
let tall = innerHeight;
addEventListener('resize', () => { tall = Math.max(tall, innerHeight); document.body.classList.toggle('kb', innerHeight < tall - 150); });

buildFrame();
open('home');
