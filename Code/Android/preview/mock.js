// Pretend Java side for the PC preview. ?case=trip | offline | setup | blocked, ?theme=light
const q = new URLSearchParams(location.search);
const kind = q.get('case');
const fakeMeter = (name, kw, v, a) => ({ id: { CEB: 'ceb', Generator: 'gen', AC: 'ac', Solar: 'solar' }[name], name, kw, v, a, hz: 50.1, pf: 0.9, kva: Math.abs(kw) / 0.9 });
const RIGHTS = q.get('rights') === 'guard' ? { see: ['water', 'lights'], control: ['lights'] } : { see: ['energy', 'water', 'lights', 'history', 'schedule'], control: ['pump', 'valve', 'lights'] };
const fake = {
  configured: true, thing: 'NJ-S7-1200', online: true, cloud: true, problem: null, latencyMs: 214, ageS: 3, phone: true, battery: false, measuredAt: Date.now() - 3000, catchingUp: false,
  login: kind === 'gate' ? { ready: true, user: null, lastUser: '' } : kind === 'setup' ? { ready: false, user: null, lastUser: '' } : kind === 'locked' ? { ready: true, user: null, lastUser: 'Venuja' } : { ready: true, user: 'Venuja', lastUser: 'Venuja' },
  background: true, notifications: true, haptics: true, theme: q.get('theme') || 'dark',
  log: [{ t: Date.now() - 3600e3, name: 'Water pump trip', alarm: false }, { t: Date.now() - 3700e3, name: 'Water pump trip', alarm: true }],
  tasks: [{ id: 1, title: 'Service the generator and check the fuel filter', date: '2026-12-12', time: '09:00' }, { id: 2, title: 'Lift inspection', date: '2026-12-02', time: '10:00' }, { id: 3, title: 'Clean AC filters', date: '2026-11-28', time: '14:00', done: true }],
  devices: { pump: { on: true, command: true, pending: false, by: { user: 'Venuja', device: 'OFFICE-PC', on: true, alarm: false, at: Date.now() - 600000 } }, valve: { on: false, command: false, pending: false }, indoor: { on: true, command: true, pending: false }, outdoor: { on: false, command: false, pending: false } },
  pumpTrip: false,
  meters: [fakeMeter('CEB', 15.7, 420.3, 24), fakeMeter('Generator', 0.3, 397.9, 0.6), fakeMeter('AC', 5.8, 419.1, 8), fakeMeter('Solar', -1.8, 418.6, 2.5)],
  waterTotal: 1264, tank: { fill: 0.55, metres: 0.66, label: 'Medium level' }, sump: { fill: 0.8, label: 'High level' },
};
if (kind === 'trip') { fake.pumpTrip = fake.trip = true; if (q.get('who') === 'nobody') fake.login = { ready: true, user: null, lastUser: '', see: [], control: [] }; fake.devices.pump = { on: false, command: true, pending: false }; }
if (kind === 'offline') Object.assign(fake, { online: false, ageS: 840, measuredAt: Date.now() - 840000, problem: 'The PLC has stopped sending data.' });
if (kind === 'phone') Object.assign(fake, { phone: false, cloud: false, online: false, ageS: 95, measuredAt: Date.now() - 95000, problem: 'This phone has no internet.' });
if (kind === 'blocked') fake.notifications = false;
if (kind === 'setup') {
  for (const k of ['devices', 'meters', 'tank', 'sump', 'waterTotal', 'pumpTrip']) delete fake[k];
  Object.assign(fake, { configured: false, thing: '', online: false, cloud: false, ageS: null, measuredAt: null, problem: 'Not set up. Import the connection file in Settings.', log: [], tasks: [] });
}
if (q.get('who') !== 'nobody') Object.assign(fake.login, RIGHTS);
if (q.get('rights') === 'guard') { delete fake.meters; fake.devices.pump.may = fake.devices.valve.may = false; }
const mock = { push: () => window.NJ.render(JSON.parse(JSON.stringify(fake))), calls: [] };
window.Android = new Proxy({}, {
  get: (_, name) => (...args) => {
    mock.calls.push([name, ...args]);
    if (name === 'trend') return JSON.stringify(Array.from({ length: 60 }, (_, i) => ({ t: Date.now() - (60 - i) * 30000, ceb: 14 + 4 * Math.sin(i / 7), gen: 0.3, ac: 5 + Math.sin(i / 5), solar: -2, tank: 0.6 + 0.1 * Math.sin(i / 9), water: 1200 + i })));
    if (name === 'series') {  // pretend: two stretches of recording, like a phone that was closed in between
      const [key, hours] = args, step = Math.max(30000, hours * 3600000 / 60), from = Date.now() - hours * 3600000;
      const base = { ceb: 14, gen: 0.3, ac: 5, solar: -2, car: 5, tank: 0.6, water: 100 }[key];
      const points = [...Array(60).keys()].filter((i) => i < 12 || i > 30).map((i) => [from + i * step + step / 2,
        Math.round((key === 'water' ? base + i * 5 : base * (1 + 0.25 * Math.sin(i / 5))) * 100) / 100]);
      return JSON.stringify({ from, step, points });
    }
    if (name === 'historyInfo') return JSON.stringify({ bytes: 3400000, rows: 21400, oldest: Date.now() - 8 * 86400000, limitMb: 25 });
    if (name === 'login') setTimeout(() => { const ok = args[1] === '482915'; if (ok) fake.login.user = fake.login.lastUser = args[0]; mock.push(); window.NJ.loginResult(ok ? null : 'Wrong username or PIN.'); }, 300);
    if (name === 'logout') { fake.login.user = null; fake.login.lastUser = ''; mock.push(); }
    if (name === 'command') { fake.devices[args[0]] = { on: fake.devices[args[0]].on, command: args[1], pending: true }; mock.push(); setTimeout(() => { fake.devices[args[0]] = { on: args[1], command: args[1], pending: false }; mock.push(); }, 1500); }
    if (name === 'setTheme') { fake.theme = args[0]; mock.push(); }
    return undefined;
  },
});
