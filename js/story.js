// The chapters: where to stand, what to light, what to say.
const PLANET_GEARS = p => Array.from({ length: 6 }, (_, i) => `${p}-${i + 1}`).concat(`${p}-bar`);
export const TRAINS = {
  month: ['b1', 'b2', 'c1', 'c2', 'd1', 'd2', 'e2', 'e-tube', 'shaft-c', 'shaft-d', 'shaft-e-tube'],
  slot: ['e5', 'k1', 'k2', 'e6', 'e3', 'shaft-e', 'shaft-k'],
  saros: ['l1', 'l2', 'm1', 'm3', 'e3', 'e4', 'f1', 'f2', 'g1', 'b2', 'shaft-l', 'shaft-m', 'shaft-f', 'shaft-g', 'ptr-saros', 'back', 'h1', 'h2', 'g2', 'i1', 'ptr-exeligmos'],
  metonic: ['b2', 'l1', 'l2', 'm1', 'm2', 'n1', 'n2', 'o1', 'n3', 'p1', 'p2', 'q1', 'ptr-metonic', 'ptr-games', 'ptr-callippic', 'back', 'shaft-n', 'shaft-o', 'shaft-l', 'shaft-m'],
};
// view: yaw and pitch in degrees (0 = facing the front dial), distance, target.
export const CHAPTERS = [
  { id: 'wreck', title: 'Antikythera', view: { yaw: -12, pitch: 15, dist: 640, at: [0, -112, 0] }, gone: { case: 1, front: 1, cosmos: 1, planets: 1, back: 0 },
    text: ['In 1901, sponge divers searching a Roman wreck off this Greek island brought up a lump of bronze. A year later, someone noticed it had gear teeth.', 'It is often called the oldest known computer. Turn the crank to take back two thousand years.'] },
  { id: 'year', title: 'One wheel is a year', view: { yaw: -34, pitch: 15, dist: 500, at: [10, 0, 0] }, gone: { case: 1, front: 1, cosmos: 1, planets: 1 }, focus: ['a1', 'b1', 'shaft-moon'], labels: ['a1', 'b1'],
    text: ['The crank turns the big wheel, b1. One turn of it is one year, and one turn of the handle is about 79 days.', 'Every pointer on the machine is this one wheel, multiplied and divided by gear teeth. Drag the handle, or any gear you can see.'],
    sum: { parts: [['b1', 223], ['a1', 48]], pre: 'One year', out: '4.65 turns of the handle' } },
  { id: 'month', title: 'The Moon in six gears', view: { yaw: 146, pitch: 13, dist: 400, at: [4, 2, -4] }, ex: .32, gone: { case: 1, front: 1, cosmos: 1, planets: 1, plate: 1, back: 1, backdials: 1, crank: 1 }, hide: ['e3', 'e4', 'e5', 'e6', 'k1', 'k2', 'shaft-k', 'm3', 'f1', 'f2', 'g1', 'g2', 'h1', 'h2', 'i1', 'shaft-f', 'shaft-g', 'shaft-h', 'shaft-i'], focus: TRAINS.month, labels: ['b2', 'c1', 'c2', 'd1', 'd2', 'e2'],
    text: ['The Moon circles the sky 254 times in 19 years. The makers knew that number and built it as three pairs of wheels.', 'Because 127 is prime, there is no shortcut: somebody had to file a wheel with exactly 127 teeth.'],
    sum: { parts: [['b2', 64], ['c1', 38], ['c2', 48], ['d1', 24], ['d2', 127], ['e2', 32]], out: '254 ⁄ 19 months a year' } },
  { id: 'speed', title: 'The Moon changes speed', view: { yaw: 158, pitch: 9, dist: 330, at: [-18, 0, -40] }, ex: .3, gone: { case: 1, front: 1, cosmos: 1, planets: 1, plate: 1, back: 1, backdials: 1, crank: 1 }, below: true, hide: ['b1', 'b2', 'shaft-moon', 'b3', 'e1'], focus: TRAINS.slot, labels: ['pin', 'k1', 'k2', 'e5', 'e6'],
    text: ['The real Moon runs fast on one side of its orbit and slow on the other. So does this one.', 'A pin on gear k1 pushes a slot in k2. Their axles are about 1.1 mm apart, so k2 surges and lags once a month. That cuts the Moon’s typical error from 4.6° to 1.2°. The pair rides on a turntable that takes 8.9 years to go round, because the orbit itself turns.'], live: 'wobble' },
  { id: 'eclipses', title: 'It knew when eclipses would come', view: { yaw: 172, pitch: 5, dist: 440, at: [0, -78, -34] }, gone: { crank: 1 }, labels: [],
    text: ['Eclipses repeat every 223 months, so the lower back dial is a spiral of 223 cells. Some carry a warning: Σ for the Moon, Η for the Sun. Of about 51 warnings, 21 survive.', 'The missing ones here are computed from a rule published in 2014, which gives all 21 survivors correctly. Started in 205 BC, all 28 Sun warnings and 37 of 38 Moon warnings fall on a real eclipse, though ten of those Moon ones were too faint to notice.'], live: 'eclipse' },
  { id: 'games', title: 'It kept the Olympic calendar', view: { yaw: 188, pitch: 5, dist: 440, at: [0, 78, -34] }, gone: { crank: 1 }, labels: [],
    text: ['The upper spiral is a 235-month calendar, using the month names of Corinth and its colonies. After 19 years the Sun and Moon line up again and it starts over.', 'The small dial on the right tracks the four-year cycle of the games: Olympia, Delphi, Nemea, the Isthmus.'], live: 'games' },
  { id: 'planets', title: 'Five wandering stars', view: { yaw: -16, pitch: 9, dist: 455, at: [0, 0, 30] }, gone: { case: 0 }, labels: [],
    text: ['The front dial is mostly lost, but its inscriptions describe the planets. These rings and their gears follow the reconstruction Tony Freeth’s team published in 2021.', 'Crank forward and watch the red stone. Mars slows, stops, and runs backwards, as it does in the sky.'], live: 'planets' },
  { id: 'today', title: 'How wrong is it tonight?', view: { yaw: -13, pitch: 7, dist: 455, at: [0, 0, 30] }, gone: { case: 0 }, labels: ['real Sun', 'real Moon'], sky: true,
    text: ['Suppose someone set it in 205 BC and nobody has touched it since. Here it is today. The white beads on the dial mark the real Sun and Moon.'], live: 'today' },
  { id: 'birthday', title: 'The sky on your birthday', view: { yaw: -13, pitch: 7, dist: 455, at: [0, 0, 30] }, gone: { case: 0 }, labels: ['real Sun', 'real Moon'], sky: true,
    text: ['Pick a date. The machine winds to it from 205 BC, never corrected, and shows where it thinks the Sun, Moon and planets were.'], live: 'birthday' },
  { id: 'apart', title: 'Take it apart', view: { yaw: -43, pitch: 14, dist: 1060, at: [0, -6, 10] }, ex: 1, gone: { case: 1, plate: 1 }, labels: [], explore: true,
    text: ['Point at any gear to see what it does. Drag one and the rest must follow.'] },
];
// What each gear is for, in plain words.
export const ROLE = {
  a1: 'The crank’s own gear', b1: 'The main wheel: one turn is one year', b2: 'Sends the year to both back trains', b3: 'Carries the Moon to the front dial',
  c1: 'First step towards the month', c2: 'First step towards the month', d1: 'Second step towards the month', d2: 'The 127-tooth wheel, half of 254',
  e1: 'Hands the Moon’s motion forward', e2: 'Turns once per sidereal month', e3: 'Turntable for the Moon’s changing speed', e4: 'Rim of the turntable; drives the eclipse dial',
  e5: 'Brings the steady month to the pin', e6: 'Collects the uneven month from the slot', k1: 'Carries the pin', k2: 'Carries the slot; speeds up and slows down',
  f1: 'Eclipse train', f2: 'Eclipse train', g1: 'Turns the 223-month eclipse pointer', g2: 'Starts the 54-year train', h1: '54-year train', h2: '54-year train', i1: 'Turns the 54-year pointer',
  l1: 'Starts the calendar and eclipse trains', l2: 'Calendar and eclipse trains', m1: 'Feeds the calendar and the turntable', m2: 'Calendar train', m3: 'Turns the big turntable, e3',
  n1: 'Turns the 19-year calendar pointer', n2: 'Drives the games dial', n3: 'Starts the 76-year train', o1: 'Turns the games pointer', p1: '76-year train', p2: '76-year train', q1: 'Turns the 76-year pointer',
  fix51: 'Stands still while Mercury and Venus roll round it', fix56: 'Stands still while Mars, Jupiter and Saturn roll round it',
};

// The 28 surviving gears that carry these names, all in Fragment A except o1 (B), and
// the 63-tooth gear of Fragment D, which the 2021 paper places in Venus's train.
export const SURVIVES = ['a1', 'b1', 'b2', 'b3', 'c1', 'c2', 'd1', 'd2', 'e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'f1', 'f2', 'g1', 'g2', 'h1', 'h2', 'i1', 'k1', 'k2', 'l1', 'l2', 'm1', 'm2', 'o1', 'venus-4'];
// Months whose glyphs can still be read on the fragments (standard numbering).
export const GLYPHS_LEFT = new Set([8, 13, 20, 25, 26, 61, 67, 72, 73, 78, 79, 114, 119, 120, 125, 131, 137, 172, 178, 184, 190]);

// The guided tour: one idea at a time, for someone who has never heard of this.
export const TOUR = [
  { ch: 'wreck', title: 'A lump of bronze', say: 'In 1901, divers off the Greek island of Antikythera were raising statues from a Roman shipwreck. They also brought up this.' },
  { ch: 'wreck', title: 'With gears inside', say: 'It held gear wheels finer than anything known from the ancient world. Let’s take back two thousand years and see it whole.', act: 'raise' },
  { ch: 'planets', title: 'A machine for the sky', say: 'You turned a handle, and pointers showed where the Sun, Moon and planets would be on any day you chose.', act: 'run' },
  { ch: 'year', title: 'It starts with one wheel', say: 'The handle turns this big wheel. Once round is one year. Everything else is driven from it.', act: 'run' },
  { ch: 'month', title: 'Gears that do sums', say: 'Smaller wheels turn the year into other rhythms. This set sends the Moon round 254 times in 19 years, which is right.', act: 'slow' },
  { ch: 'speed', title: 'Even the wobble', say: 'The real Moon speeds up and slows down each month. A pin sliding in a slot copies that too.', act: 'slow' },
  { ch: 'eclipses', title: 'A warning of eclipses', say: 'On the back, a spiral counts 223 months. The red cell marks a month when an eclipse was possible.', act: 'eclipse' },
  { ch: 'games', title: 'And the Olympics', say: 'Another dial kept the calendar. The small one on the right tracked the great athletic games, Olympia included.', act: 'run' },
  { ch: 'planets', title: 'Planets that turn back', say: 'Watch the red stone, Mars. It slows, stops and goes backwards for a while, as it does in the night sky.', act: 'mars' },
  { ch: 'apart', title: 'What is really left', say: 'Only the bronze gears here survive, plus broken pieces of the dials. Everything white is modern reconstruction.', act: 'survives' },
  { ch: 'today', title: 'Still close, after all this time', say: 'Left running since 205 BC, its Moon would have gone round almost 30,000 times and slipped by less than a third of one turn.', act: 'today' },
  { ch: 'birthday', title: 'Now it’s yours', say: 'Pick your birthday to see what it would have shown, or take the whole thing apart.', act: 'end' },
];
