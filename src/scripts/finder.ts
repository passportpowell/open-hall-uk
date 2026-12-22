import { EMPTY, cleanCriteria } from '../lib/criteria.mjs';
import { readQuery } from '../lib/read-query.mjs';
import { findHalls } from '../lib/search.mjs';
import { describeRate, money } from '../lib/pricing.mjs';

type Criteria = typeof EMPTY & Record<string, any>;
const FIRST_SHOWN = 12;
const CITY: Record<string, string> = { london: 'London', bristol: 'Bristol', manchester: 'Manchester', birmingham: 'Birmingham', edinburgh: 'Edinburgh', leeds: 'Leeds', glasgow: 'Glasgow', newcastle: 'Newcastle', sheffield: 'Sheffield', cardiff: 'Cardiff' };
const WHEN: Record<string, string> = { weekday: 'on a weekday', evening: 'on a weekday evening', saturday: 'on a Saturday', 'saturday-evening': 'on a Saturday evening', weekend: 'at a weekend' };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

const root = document.querySelector<HTMLElement>('[data-finder]');
if (root) start(root);

function start(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const rooms = JSON.parse($('[data-rooms]').textContent!);
  const rows = new Map([...root.querySelectorAll<HTMLElement>('.hall')].map(el => [el.dataset.id!, el]));
  const original = new Map([...rows].map(([id, el]) => [id, el.querySelector('[data-cost]')!.innerHTML]));
  const form = $<HTMLFormElement>('[data-filters]');
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | null;
  const { city: fixedCity, lock } = root.dataset;

  // What the visitor told us in words but has no control in the form.
  let extra: Partial<Criteria> = {};
  let assumed = new Set<string>();
  let touched = false;
  let expanded = false;
  let applying = false;

  function criteria(): Criteria {
    const data = new FormData(form);
    const num = (name: string) => (data.get(name) ? Number(data.get(name)) : null);
    const wanted = cleanCriteria({
      city: fixedCity || data.get('city'),
      people: num('people'),
      hireType: data.get('hireType'),
      hours: num('hours'),
      sessions: num('sessions'),
      budgetPounds: num('budget'),
      budgetPer: data.get('budgetPer'),
      budgetExclusive: extra.budgetExclusive,
      stepFree: lock === 'access' || data.has('stepFree'),
      accessibleToilet: lock === 'access' || data.has('accessibleToilet'),
      kitchen: data.has('kitchen'),
      when: data.get('when'),
      event: extra.event
    });
    return wanted as Criteria;
  }

  function flagAssumptions() {
    form.querySelectorAll('.assumed').forEach(el => el.remove());
    for (const name of assumed) {
      const control = field(name);
      const label = control && form.querySelector(`label[for="${control.id}"]`);
      if (label) label.insertAdjacentHTML('beforeend', '<span class="assumed">our guess</span>');
    }
  }

  function fill(row: HTMLElement, result: any, booking: any) {
    const cost = row.querySelector<HTMLElement>('[data-cost]')!;
    const [strong, span] = [cost.querySelector('strong')!, cost.querySelector('span')!];
    cost.classList.toggle('none', !result.cost);
    if (!result.cost) {
      strong.textContent = 'Ask for a price';
      span.textContent = booking.hireType === 'weekly' ? 'No weekly rate published' : 'No rate published for this';
    } else {
      const { cost: c } = result;
      strong.textContent = money(c.perSession);
      const each = c.hourly ? `${plural(c.billedHours, 'hour')} at ${money(c.hourly)}` : 'set price';
      span.textContent = booking.hireType === 'weekly'
        ? `a week. ${money(c.total)} for ${plural(booking.sessions, 'week')}`
        : `for ${each}`;
    }
    const asks = row.querySelector<HTMLElement>('[data-asks]')!;
    asks.replaceChildren(...result.ask.map((text: string) => Object.assign(document.createElement('li'), { textContent: text })));
    asks.hidden = result.ask.length === 0;
    const notes = row.querySelector<HTMLElement>('[data-notes]')!;
    notes.textContent = result.notes.join('. ');
    notes.hidden = result.notes.length === 0;
  }

  function basis(c: Criteria, booking: any) {
    const time = booking.when === 'any' ? '' : ` ${WHEN[booking.when]}`;
    return booking.hireType === 'weekly'
      ? `Prices are for ${plural(booking.hours, 'hour')} a week${time}, for ${plural(booking.sessions, 'week')}.`
      : `Prices are for a one-off booking of ${plural(booking.hours, 'hour')}${time}.`;
  }

  function render() {
    const c = criteria();
    $('[data-weeks]').hidden = c.hireType !== 'weekly';
    flagAssumptions();

    if (!touched) {
      // Nothing asked for yet: show the plain list with published hourly rates.
      for (const room of rooms) {
        const row = rows.get(room.id)!;
        row.querySelector('[data-cost]')!.innerHTML = original.get(room.id)!;
        row.querySelector('[data-cost]')!.classList.toggle('none', room.oneOff == null && room.weekly == null);
        row.querySelector<HTMLElement>('[data-asks]')!.hidden = true;
        const notes = row.querySelector<HTMLElement>('[data-notes]')!;
        notes.textContent = room.otherRates.map(describeRate).join('. ');
        notes.hidden = !room.otherRates.length;
        $(`[data-group="${room.listing === 'service' ? 'services' : 'fits'}"] .halls`).append(row);
      }
      const ids = (listing: string) => rooms.filter((r: any) => r.listing === listing).map((r: any) => r.id);
      show([['fits', ids('room')], ['ask', []], ['services', ids('service')]]);
      $('[data-group="fits"] [data-title]').hidden = true;
      $('[data-count]').textContent = `${plural(ids('room').length, 'room')} to hire`;
      $('[data-basis]').textContent = 'Published hourly rates. Check the price with the hall before you book.';
      return;
    }

    const result = findHalls(rooms, c);
    const groups: [string, any[]][] = [['fits', result.fits], ['ask', result.ask], ['services', result.services]];
    for (const [name, items] of groups) {
      const target = $(`[data-group="${name}"] .halls`);
      for (const item of items) {
        const row = rows.get(item.room.id)!;
        fill(row, item, result.booking);
        target.append(row);
      }
    }
    show(groups.map(([name, items]) => [name, items.map(i => i.room.id)]));
    $('[data-group="fits"] [data-title]').hidden = result.fits.length === 0;

    const total = result.fits.length + result.ask.length;
    $('[data-count]').textContent = result.fits.length
      ? `${plural(result.fits.length, 'room')} ${result.fits.length === 1 ? 'fits' : 'fit'}${result.ask.length ? `, ${result.ask.length} more to ask` : ''}`
      : total ? `Nothing certain, but ${plural(total, 'room')} to ask` : 'No rooms fit all of that';
    $('[data-basis]').textContent = total
      ? `${basis(c, result.booking)} Cheapest first.`
      : 'Try a bigger budget, fewer people, or take off one of the things you must have.';
  }

  function show(groups: [string, string[]][]) {
    const visible = new Set(groups.flatMap(([, ids]) => ids));
    let left = expanded ? Infinity : FIRST_SHOWN;
    for (const [name, ids] of groups) {
      let shown = 0;
      for (const id of ids) {
        const on = left > 0;
        rows.get(id)!.hidden = !on;
        if (on) { left -= 1; shown += 1; }
      }
      $(`[data-group="${name}"]`).hidden = shown === 0;
    }
    for (const [id, row] of rows) if (!visible.has(id)) row.hidden = true;
    const more = $<HTMLButtonElement>('[data-more]');
    more.hidden = visible.size <= FIRST_SHOWN || expanded;
    more.textContent = 'Show all';
  }

  /** Put what we understood into the form, so the visitor can see it and change it. */
  function apply(read: Criteria) {
    applying = true;
    form.reset();
    applying = false;
    const set = (name: string, value: any) => { const el = field(name); if (el && value != null) el.value = String(value); };
    const tick = (name: string, on: boolean) => { const el = field(name); if (el) el.checked = on; };
    const weekly = read.hireType === 'weekly';
    set('city', read.city ?? '');
    set('people', read.people);
    set('hireType', read.hireType ?? 'oneOff');
    set('hours', read.hours ?? (weekly ? 2 : 4));
    set('sessions', read.sessions ?? 12);
    set('when', read.when ?? 'any');
    set('budget', read.budgetPence ? read.budgetPence / 100 : null);
    set('budgetPer', read.budgetPer ?? 'total');
    tick('stepFree', read.stepFree);
    tick('accessibleToilet', read.accessibleToilet);
    tick('kitchen', read.kitchen);
    extra = { budgetExclusive: read.budgetExclusive, event: read.event };
    assumed = new Set([
      ...(read.hireType ? [] : ['hireType']),
      ...(read.hours ? [] : ['hours']),
      ...(weekly && !read.sessions ? ['sessions'] : [])
    ]);
    touched = true;
    expanded = false;
    render();
  }

  function explain(read: Criteria, how: string) {
    const parts = [
      read.event && read.event !== 'other' ? (read.event === 'sport' ? 'sport' : `a ${read.event}`) : 'a room',
      read.people && `for ${plural(read.people, 'person', 'people')}`,
      read.city && `in ${CITY[read.city]}`,
      read.when && WHEN[read.when],
      read.hireType === 'weekly' && 'every week'
    ].filter(Boolean).join(' ');
    const must = [read.stepFree && 'step-free access', read.accessibleToilet && 'an accessible toilet', read.kitchen && 'a kitchen'].filter(Boolean) as string[];
    const per = { total: '', session: ' a session', hour: ' an hour' }[read.budgetPer as string] ?? '';
    const budget = read.budgetPence ? `${read.budgetExclusive ? 'under' : 'up to'} ${money(read.budgetPence)}${per}` : '';

    const lines = [`We read that as ${parts}${must.length ? `, with ${list(must)}` : ''}${budget ? `, ${budget}` : ''}.`];
    if (read.otherPlace) lines.push(`We don't have halls in ${read.otherPlace} yet, so these are from the ten cities we cover.`);
    if (!read.hours) lines.push(`You didn't say how long, so we've priced ${read.hireType === 'weekly' ? '2 hours a week' : '4 hours'}.`);
    if (read.cannotCheck.length) lines.push(`We don't have details on ${list(read.cannotCheck)}. Ask the hall.`);
    if (['party', 'wedding', 'performance'].includes(read.event)) lines.push(`Not every hall takes ${{ party: 'parties', wedding: 'weddings', performance: 'performances' }[read.event as string]}, so check that first.`);

    const box = $('[data-reading]');
    box.replaceChildren(...lines.map(text => Object.assign(document.createElement('p'), { textContent: text })),
      Object.assign(document.createElement('p'), { textContent: how, className: 'how' }));
    box.hidden = false;
  }

  form.addEventListener('input', event => {
    const name = (event.target as HTMLInputElement).name;
    if (name === 'budget') extra.budgetExclusive = false;
    if (name === 'hireType' && (assumed.has('hours') || !touched)) field('hours')!.value = field('hireType')!.value === 'weekly' ? '2' : '4';
    assumed.delete(name);
    touched = true;
    render();
  });
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('reset', () => {
    // A search also resets the form before filling it in. That is not a "clear".
    if (applying) return;
    // The browser empties the fields after this event, so wait for it.
    setTimeout(() => {
      touched = false; expanded = false; extra = {}; assumed.clear();
      $('[data-reading]').hidden = true;
      render();
    });
  });
  $('[data-more]').addEventListener('click', () => { expanded = true; render(); });

  let searching = false;
  const ask = document.querySelector<HTMLFormElement>('[data-ask]');
  const box = ask?.querySelector('textarea');
  const submit = ask?.querySelector<HTMLButtonElement>('button');

  async function read(query: string): Promise<{ read: Criteria; how: string }> {
    const api = root.dataset.api;
    const rules = () => readQuery(query) as Criteria;
    if (!api) return { read: rules(), how: 'If we got something wrong, change it in the filters.' };
    try {
      const response = await fetch(api, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query }),
        signal: AbortSignal.timeout(12000)
      });
      const reply = await response.json();
      if (response.ok) return { read: reply.criteria as Criteria, how: 'Read by AI. If it got something wrong, change it in the filters.' };
      const why = reply.error === 'limit' ? "The free AI search has reached its limit for now" : "The AI search isn't answering";
      return { read: rules(), how: `${why}, so we used a simpler reader. Check the filters are right.` };
    } catch {
      return { read: rules(), how: "The AI search isn't answering, so we used a simpler reader. Check the filters are right." };
    }
  }

  async function search(query: string) {
    if (searching || !query.trim()) { box?.focus(); return; }
    searching = true;
    submit!.disabled = true;
    submit!.textContent = 'Reading…';
    try {
      const { read: result, how } = await read(query.trim().slice(0, 300));
      apply(result);
      explain(result, how);
      const heading = $('[data-count]');
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      root.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
      heading.focus({ preventScroll: true });
    } finally {
      submit!.disabled = false;
      submit!.textContent = 'Find halls';
      searching = false;
    }
  }

  ask?.addEventListener('submit', event => { event.preventDefault(); void search(box!.value); });
  box?.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); ask!.requestSubmit(); }
  });
  document.querySelectorAll<HTMLButtonElement>('[data-example]').forEach(button => {
    button.addEventListener('click', () => { box!.value = button.textContent!.trim(); void search(box!.value); });
  });

  const wide = matchMedia('(min-width: 60.01rem)');
  const fold = () => { $<HTMLDetailsElement>('[data-filters-box]').open = wide.matches; };
  wide.addEventListener('change', fold);
  fold();
  form.hidden = false;
  render();
}
