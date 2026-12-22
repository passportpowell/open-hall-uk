// Draws stacking chairs. The same code runs when the site is built and in the
// browser, so the chairs are there without JavaScript and can move with it.
// Everything is measured in metres, then flattened to an oblique view.

const DEPTH = 0.82;
const HEIGHT = 0.62;
const TURNS = 16;
const round = n => Math.round(n * 10) / 10;

function spin([x, y, z], angle) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [x * c - y * s, x * s + y * c, z];
}
const flat = ([x, y, z], size) => [round(x * size), round((y * DEPTH - z * HEIGHT) * size)];
const path = (points, angle, size) => `M${points.map(p => flat(spin(p, angle), size).join(' ')).join('L')}`;

/** One chair, 100 units to the metre, turned to one of 16 directions. 0 faces away from us. */
function chair(turn) {
  const a = (turn / TURNS) * Math.PI * 2;
  const seat = [[-.2, -.22, .45], [.2, -.22, .45], [.19, .19, .43], [-.19, .19, .43]];
  const back = [[-.19, .2, .47], [.19, .2, .47], [.2, .29, .84], [-.2, .29, .84]];
  const slot = [[-.06, .275, .74], [.06, .275, .74]];
  const legs = [[-.17, -.17], [.17, -.17], [.17, .16], [-.17, .16]].map(([x, y]) => path([[x, y, .43], [x * 1.3, y * 1.35, 0]], a, 100)).join('');
  const seatPath = `<path class="seat" d="${path(seat, a, 100)}Z"/>`;
  const seenFromBehind = Math.cos(a) > .01;
  const backPath = `<path class="${seenFromBehind ? 'rear' : 'front'}" d="${path(back, a, 100)}Z"/><path class="slot" d="${path(slot, a, 100)}"/>`;
  return `<ellipse class="shade" cx="3" cy="3" rx="33" ry="22"/><path class="legs" d="${legs}"/>${seenFromBehind ? seatPath + backPath : backPath + seatPath}`;
}

export const chairSymbols = Array.from({ length: TURNS }, (_, i) => `<symbol id="c${i}" overflow="visible">${chair(i)}</symbol>`).join('');

/** Move `cols` a little if that makes every row full, so no chair is left on its own. */
function evenRows(n, cols, most = Infinity) {
  for (const by of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
    if (cols + by > 2 && cols + by <= most && n % (cols + by) === 0) return cols + by;
  }
  return cols;
}

const turnOf = angle => ((Math.round((angle / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS;

/* Ways to set out a room. Each returns places in metres. Angle 0 faces the stage. */

function rows(n, shape, { aisle = false, curved = false } = {}) {
  const across = .66, deep = 1.02;
  const cols = evenRows(n, Math.max(1, Math.min(n, Math.round(Math.sqrt((n * shape * deep * DEPTH) / across)))));
  const lines = Math.ceil(n / cols);
  const places = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols), inRow = row === lines - 1 ? n - row * cols : cols;
    let x = (i % cols - (inRow - 1) / 2) * across;
    if (aisle) x += i % cols < inRow / 2 ? -.6 : .6;
    const bend = curved ? (x / (cols * across)) ** 2 * 3.2 : 0;
    places.push({ x, y: row * deep - bend, a: curved ? -(x / (cols * across)) * .9 : 0 });
  }
  return { places, tables: [] };
}

function roundTables(n, shape) {
  const seats = 8, count = Math.ceil(n / seats);
  const lines = Math.max(1, Math.round(Math.sqrt((count * 3) / (shape * 2.9 * DEPTH))));
  const spots = [];
  // Spread the tables evenly, with each row of tables sitting in the gaps of the last.
  for (let row = 0, left = count; row < lines; row++) {
    const inRow = Math.ceil(left / (lines - row));
    const even = count % lines === 0 && lines > 1;
    for (let i = 0; i < inRow; i++) spots.push({ x: (i - (inRow - 1) / 2) * 3 + (even ? (row % 2 ? .75 : -.75) : 0), y: row * 2.9 });
    left -= inRow;
  }
  const places = [], tables = [];
  for (let t = 0; t < count; t++) {
    const { x, y } = spots[t];
    tables.push({ x, y, r: .74 });
    // Share people out so nobody ends up alone at the last table.
    const here = Math.floor(n / count) + (t < n % count ? 1 : 0);
    for (let i = 0; i < here; i++) {
      const a = (i / here) * Math.PI * 2 + (t % 2 ? .2 : 0);
      places.push({ x: x + Math.sin(a) * 1.1, y: y + Math.cos(a) * 1.1, a: -a, tx: x });
    }
  }
  return { places, tables };
}

function circle(n) {
  const places = [];
  let left = n, r = Math.max(1.1, Math.min(n, 30) * .74 / (Math.PI * 2));
  while (left > 0) {
    const here = Math.min(left, Math.floor((Math.PI * 2 * r) / .72));
    for (let i = 0; i < here; i++) {
      const a = (i / here) * Math.PI * 2;
      places.push({ x: Math.sin(a) * r, y: Math.cos(a) * r, a: -a });
    }
    left -= here; r += 1;
  }
  return { places, tables: [] };
}

function boardroom(n) {
  const ends = n > 5 ? 2 : 0, top = Math.ceil((n - ends) / 2), bottom = n - ends - top;
  const half = top * .72 / 2;
  const places = [];
  for (let i = 0; i < top; i++) places.push({ x: (i - (top - 1) / 2) * .72, y: -.95, a: Math.PI });
  for (let i = 0; i < bottom; i++) places.push({ x: (i - (bottom - 1) / 2) * .72, y: .95, a: 0 });
  if (ends) places.push({ x: -half - .55, y: 0, a: Math.PI / 2 }, { x: half + .55, y: 0, a: -Math.PI / 2 });
  return { places, tables: [{ x: 0, y: 0, w: half, d: .55 }] };
}

function sidelines(n) {
  const side = Math.ceil(n / 2), long = Math.min(side, 26), places = [];
  for (let i = 0; i < n; i++) {
    const left = i % 2 === 0, k = Math.floor(i / 2);
    places.push({ x: (k % long - (Math.min(side, long) - 1) / 2) * .7, y: (left ? -1.9 : 1.9) + (left ? -1 : 1) * Math.floor(k / long) * 1, a: left ? Math.PI : 0 });
  }
  return { places, tables: [] };
}

export const MOST_DRAWN = 240;

/** Places for `n` chairs, in metres. Shared by the drawings and the 3D hall. */
export function plan(n, event, shape) {
  if (event === 'party') return roundTables(n, shape);
  if (event === 'class') return n <= 60 ? circle(n) : rows(n, shape);
  if (event === 'meeting') return n <= 40 ? boardroom(n) : rows(n, shape);
  if (event === 'wedding') return rows(n, shape, { aisle: true });
  if (event === 'performance') return rows(n, shape, { curved: true });
  if (event === 'sport') return sidelines(n);
  return rows(n, shape);
}

function drawTable(t, s) {
  const y = t.y * DEPTH * s, lift = .72 * HEIGHT * s;
  if (t.r) {
    const [rx, ry, x] = [round(t.r * s), round(t.r * DEPTH * s), round(t.x * s)];
    const [top, hem] = [round(y - lift), round(y - lift * .62)];
    return `<ellipse class="shade" cx="${x}" cy="${round(y)}" rx="${rx}" ry="${ry}"/><path class="hem" d="M${x - rx} ${top}V${hem}A${rx} ${ry} 0 0 0 ${x + rx} ${hem}V${top}"/><ellipse class="cloth" cx="${x}" cy="${top}" rx="${rx}" ry="${ry}"/>`;
  }
  const [x, w, top, h] = [round((t.x - t.w) * s), round(t.w * 2 * s), round((t.y - t.d) * DEPTH * s - lift), round(t.d * 2 * DEPTH * s)];
  return `<path class="legs" stroke-width="${round(.04 * s)}" d="M${x + 6} ${top + h}v${round(lift)}M${round(x + w - 6)} ${top + h}v${round(lift)}"/><rect class="hem" x="${x}" y="${round(top + h - 2)}" width="${w}" height="${round(.09 * s)}"/><rect class="cloth" x="${x}" y="${top}" width="${w}" height="${h}" rx="2"/>`;
}

/** A space left in the row for someone who uses a wheelchair, painted on the floor. */
function drawBay(p, s) {
  const [x, y, w, h] = [round((p.x - .38) * s), round((p.y - .4) * DEPTH * s), round(.76 * s), round(.76 * DEPTH * s)];
  const k = round(.0235 * s * 10) / 10;
  return `<g class="bay"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/><g transform="translate(${round(p.x * s)} ${round(p.y * DEPTH * s)}) scale(${k} ${round(k * 8) / 10})"><circle cx="-1.5" cy="-9" r="2"/><path d="M-1.5-5.5V2H5l3 6.5M-1.5-2H4M-4.5-1A6 6 0 1 0 4 6"/></g></g>`;
}

function drawUrn(x, y, s) {
  const p = (dx, z) => `${round(x + dx * s)} ${round(y - z * HEIGHT * s)}`;
  return `${drawTable({ x: x / s, y: y / s / DEPTH, w: .75, d: .32 }, s)}<g class="urn"><path d="M${p(-.5, .78)}L${p(-.5, 1.3)}L${p(-.16, 1.3)}L${p(-.16, .78)}Z"/><path d="M${p(-.42, 1.3)}L${p(-.38, 1.4)}L${p(-.28, 1.4)}L${p(-.24, 1.3)}Z"/><path class="tap" d="M${p(-.33, .92)}L${p(-.33, .84)}"/><path class="cup" d="M${p(.06, .92)}L${p(.08, .8)}L${p(.18, .8)}L${p(.2, .92)}ZM${p(.34, .92)}L${p(.36, .8)}L${p(.46, .8)}L${p(.48, .92)}Z"/></g>`;
}

/** Set out chairs in a box `width` by `height`. */
export function setOut({ people, event = null, width, height, largest = 118, stepFree = false, kitchen = false }) {
  const n = Math.max(1, Math.min(MOST_DRAWN, people));
  const room = kitchen ? width - 190 : width;
  const { places, tables } = plan(n, event, room / height);
  const xs = places.map(p => p.x), ys = places.map(p => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs) - .45, Math.max(...xs) + .45, Math.min(...ys), Math.max(...ys)];
  const tall = (y1 - y0) * DEPTH + 1.05;
  const s = Math.min(largest, room / (x1 - x0), height / tall);
  // Use the full width of the floor by moving the tables apart.
  const spread = tables.length > 1 && tables[0].r ? Math.min(1.45, (room / s - 2.9) / (x1 - x0 - 2.9)) - 1 : 0;
  if (spread > 0) {
    for (const p of places) p.x += p.tx * spread;
    for (const t of tables) t.x += t.x * spread;
  }
  const ox = round(room / 2 - ((x0 + x1) / 2) * (1 + Math.max(0, spread)) * s);
  const oy = round((height - tall * s) / 2 + (.72 - y0 * DEPTH) * s);
  if (stepFree) {
    // The end of the front row, or the nearest place at a table: easy to get to.
    const spot = tables.length ? places.reduce((a, b) => (b.y + b.x * .01 > a.y + a.x * .01 ? b : a)) : places.reduce((a, b) => (b.y < a.y - .01 || (Math.abs(b.y - a.y) < .01 && b.x > a.x) ? b : a));
    spot.bay = true;
  }
  const things = [
    ...places.map((p, i) => ({ ...p, i, order: p.bay ? p.y - 9 : p.y })),
    ...tables.map(t => ({ ...t, table: true, order: t.y }))
  ].sort((a, b) => a.order - b.order);
  const size = round(s) / 100;
  let step = 0;
  const drawn = things.map(p => {
    if (p.table) return drawTable(p, s);
    if (p.bay) return drawBay(p, s);
    return `<use href="#c${turnOf(p.a)}" x="${round(p.x * 100)}" y="${round(p.y * DEPTH * 100)}" transform="scale(${size})" style="--i:${step++}"/>`;
  }).join('');
  const urn = kitchen ? drawUrn(width - 95, height * .55, Math.min(s, 95)) : '';
  return `<g transform="translate(${ox} ${oy})" style="--pace:${round(Math.min(14, 600 / n))}ms">${drawn}</g>${urn}`;
}

/** Stacks of chairs, put away against the wall. */
export function stacks(heights, { gap = 92, size = .9, turns = [6, 7, 9, 10] } = {}) {
  return heights.map((high, s) => Array.from({ length: high }, (_, i) =>
    `<use href="#c${turns[s % turns.length]}" x="${round(s * gap / size + 50 + i * .8)}" y="${round(-i * 10.5)}" transform="scale(${size})"${i ? ` class="up${i % 2 ? ' odd' : ''}"` : ''}/>`).join('')).join('');
}

/* The small seating plans in lists: one mark for each seat, always the same size, so rooms can be compared. */

export const SEAT = { w: 10, h: 11 };
export const columnsFor = seats => evenRows(seats, Math.min(20, Math.max(4, Math.ceil(Math.sqrt(seats * 1.7)))), 20);

/** The outline of the first `n` seats in a block that is `cols` wide. */
export function block(n, cols) {
  const { w, h } = SEAT, full = Math.floor(n / cols), rest = n % cols;
  return `M0 0H${(full ? cols : rest) * w}V${(full || 1) * h}${full && rest ? `H${rest * w}V${(full + 1) * h}` : ''}H0Z`;
}
