import { EMPTY } from '../lib/criteria.mjs';
import { describeRate, money } from '../lib/pricing.mjs';
import { assess, withDefaults } from '../lib/search.mjs';
import { toAddress } from '../lib/address.mjs';

// Pick up to three halls from any list and see them side by side, priced for the same booking.
const MOST = 3;
const root = document.querySelector<HTMLElement>('[data-finder]');
if (root) start(root);

function start(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const rooms = new Map<string, any>(JSON.parse($('[data-rooms]').textContent!).map((room: any) => [room.id, room]));
  const tray = $('[data-tray]');
  const box = $<HTMLDialogElement>('[data-compare-box]');
  const table = $<HTMLTableElement>('[data-compare-table]');
  const ticks = [...root.querySelectorAll<HTMLInputElement>('[data-pick] input')];
  const row = (id: string) => root.querySelector<HTMLElement>(`.hall[data-id="${CSS.escape(id)}"]`)!;
  let chosen: string[] = [];
  let booking: any = null;

  const opened = new URLSearchParams(location.search);

  root.addEventListener('halls:priced', event => { booking = (event as CustomEvent).detail; });

  function refresh() {
    for (const tick of ticks) {
      tick.checked = chosen.includes(tick.value);
      tick.disabled = !tick.checked && chosen.length >= MOST;
    }
    tray.hidden = !chosen.length;
    const names = chosen.map(id => row(id).querySelector('.hall-name a')!.textContent);
    $('[data-tray-note]').textContent = chosen.length < 2 ? `${names[0] ?? ''}. Pick another to compare.` : names.join(', ');
    $<HTMLButtonElement>('[data-compare]').disabled = chosen.length < 2;
  }

  const el = (tag: string, content: (Node | string)[] | string, extra: Record<string, any> = {}) => {
    const node = Object.assign(document.createElement(tag), extra);
    node.append(...(Array.isArray(content) ? content : [content]));
    return node;
  };
  const SAYS: Record<string, string> = { yes: 'Yes', no: 'No', unknown: 'Not confirmed' };

  function fill() {
    const wanted = booking ?? EMPTY;
    const { booking: used } = withDefaults(wanted);
    const results = chosen.map(id => assess(rooms.get(id), wanted));
    // Only rooms that could take the booking can be the lowest.
    const costs = results.map(r => (r.no.length ? Infinity : r.cost?.perSession ?? Infinity));
    const least = Math.min(...costs);
    const weekly = used.hireType === 'weekly';
    $('[data-compare-basis]').textContent = `Priced for ${used.hours} ${used.hours === 1 ? 'hour' : 'hours'}${weekly ? ' a week' : ''}${wanted.people ? ` and ${wanted.people} people` : ''}. ${booking ? '' : 'Search first to price your own booking.'}`;

    const head = el('tr', [el('td', '')]);
    const line = (label: string, cell: (result: any, i: number) => Node | string) => {
      const tr = el('tr', [el('th', label, { scope: 'row' })]);
      results.forEach((result, i) => tr.append(el('td', [cell(result, i)])));
      return tr;
    };
    results.forEach(({ room }) => {
      const link = row(room.id).querySelector<HTMLAnchorElement>('.hall-name a')!;
      const where = row(room.id).querySelector('.where')!.textContent!;
      head.append(el('th', [el('a', link.textContent!, { href: link.href }), el('span', where)], { scope: 'col' }));
    });
    const body = [
      line('Size', ({ room }) => {
        const plan = row(room.id).querySelector('.hall-size')!.cloneNode(true) as HTMLElement;
        return plan;
      }),
      line(weekly ? 'Each week' : 'Your price', (result, i) => {
        const cost = result.cost;
        const price = el('div', [el('strong', cost ? `${result.room.startsFrom ? 'From ' : ''}${money(cost.perSession)}` : 'Ask')], { className: 'compare-cost' });
        if (cost && costs[i] === least && costs.filter(c => c < Infinity).length > 1 && costs.some(c => c > least)) price.append(el('span', 'Lowest', { className: 'best' }));
        return price;
      }),
      ...(weekly ? [line(`All ${used.sessions} weeks`, ({ cost }) => (cost ? money(cost.total) : 'Ask'))] : []),
      line('Step-free', ({ room }) => SAYS[room.roomAccess]),
      line('Accessible toilet', ({ room }) => SAYS[room.accessibleToilet]),
      line('Kitchen', ({ room }) => SAYS[room.kitchen]),
      line('Deposit', ({ room }) => (weekly ? 'Ask' : room.oneOffDeposit ? money(room.oneOffDeposit) : 'None published')),
      line('Other prices', ({ room }) => room.otherRates.map(describeRate).join('. ') || 'None published'),
      line('Check first', ({ no, ask }) => {
        const all = [...no.map((text: string) => `Doesn't fit: ${text.toLowerCase()}`), ...ask];
        return all.length ? el('ul', all.map(text => el('li', text))) : 'Is your date free?';
      })
    ];
    table.replaceChildren(el('thead', [head]), el('tbody', body));
  }

  function open() { fill(); box.showModal(); }

  for (const tick of ticks) {
    tick.closest<HTMLElement>('[data-pick]')!.hidden = false;
    tick.addEventListener('change', () => {
      chosen = tick.checked ? [...chosen, tick.value].slice(0, MOST) : chosen.filter(id => id !== tick.value);
      refresh();
    });
  }
  $('[data-compare]').addEventListener('click', open);
  $('[data-tray-clear]').addEventListener('click', () => { chosen = []; refresh(); });
  $('[data-close]').addEventListener('click', () => box.close());
  box.addEventListener('click', event => { if (event.target === box) box.close(); });

  const copy = $<HTMLButtonElement>('[data-copy-link]');
  copy.hidden = !navigator.clipboard;
  copy.addEventListener('click', async () => {
    const url = new URL(location.pathname, location.href);
    toAddress(booking, url.searchParams);
    url.searchParams.set('compare', chosen.join(','));
    try { await navigator.clipboard.writeText(url.href); copy.textContent = 'Copied'; } catch { copy.textContent = "Couldn't copy"; }
    setTimeout(() => { copy.textContent = 'Copy link'; }, 2000);
  });

  // A shared link opens with its halls already side by side, once the search has been read.
  const shared = [...new Set((opened.get('compare') ?? '').split(','))].filter(id => rooms.has(id)).slice(0, MOST);
  if (shared.length) { chosen = shared; refresh(); if (shared.length > 1) setTimeout(open); }
}
