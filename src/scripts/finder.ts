import { EMPTY, cleanCriteria } from '../lib/criteria.mjs';
import { combine } from '../lib/combine.mjs';
import { readQuery } from '../lib/read-query.mjs';
import { findHalls } from '../lib/search.mjs';
import { describeRate, money } from '../lib/pricing.mjs';
import { fromAddress, toAddress } from '../lib/address.mjs';
import { toSentence } from '../lib/sentence.mjs';
import { block } from '../art/chairs.mjs';
import { remember } from './booking';

type Criteria = typeof EMPTY & Record<string, any>;
const FIRST_SHOWN = 12;
const CITY: Record<string, string> = { london: 'London', bristol: 'Bristol', manchester: 'Manchester', birmingham: 'Birmingham', edinburgh: 'Edinburgh', leeds: 'Leeds', glasgow: 'Glasgow', newcastle: 'Newcastle', sheffield: 'Sheffield', cardiff: 'Cardiff' };
const WHEN: Record<string, string> = { weekday: 'on a weekday', evening: 'on a weekday evening', saturday: 'on a Saturday', 'saturday-evening': 'on a Saturday evening', 'sunday-evening': 'on a Sunday evening', weekend: 'at a weekend' };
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
  const ask = document.querySelector<HTMLFormElement>('[data-ask]');
  const box = ask?.querySelector('textarea');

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
    return { ...wanted, otherPlace: wanted.city ? null : extra.otherPlace ?? null, cannotCheck: extra.cannotCheck ?? [] } as Criteria;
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
      strong.textContent = `${result.room.startsFrom ? 'From ' : ''}${money(c.perSession)}`;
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

  /** Colour in one seat for each person coming, and leave the spare ones pale. */
  function seat(row: HTMLElement, seats: number | null, people: number | null) {
    const plan = row.querySelector<SVGElement>('[data-cols]');
    if (!plan || !seats) return;
    const taken = people && people < seats ? people : seats;
    plan.querySelector('[data-mine]')!.setAttribute('d', block(taken, Number(plan.dataset.cols)));
    row.querySelector('[data-seats]')!.textContent = people ? `${people} of ${seats} seats` : `Seats ${seats}`;
  }

  function basis(c: Criteria, booking: any) {
    const time = booking.when === 'any' ? '' : ` ${WHEN[booking.when]}`;
    return booking.hireType === 'weekly'
      ? `Prices are for ${plural(booking.hours, 'hour')} a week${time}, for ${plural(booking.sessions, 'week')}.`
      : `Prices are for a one-off booking of ${plural(booking.hours, 'hour')}${time}.`;
  }

  /** Say what is wrong with a number instead of quietly searching without it. */
  function checkNumbers() {
    let bad = false;
    for (const input of form.querySelectorAll<HTMLInputElement>('input[type="number"]')) {
      const hidden = Boolean(input.closest('[hidden]'));
      const wrong = !hidden && !input.validity.valid;
      const id = `${input.id}-problem`;
      document.getElementById(id)?.remove();
      input.toggleAttribute('aria-invalid', wrong);
      if (wrong) {
        const message = input.validity.stepMismatch ? (input.step === '0.5' ? 'Use whole or half hours' : 'Use a whole number')
          : `Enter ${input.min} to ${Number(input.max).toLocaleString('en-GB')}`;
        input.closest('.field')!.append(Object.assign(document.createElement('p'), { id, className: 'problem', textContent: message }));
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', id);
        bad = true;
      } else input.removeAttribute('aria-describedby');
    }
    return !bad;
  }

  /** Keep the search in the page address, so Back returns to it and it can be shared. */
  function keep(c: Criteria | null) {
    // Leave out our own guesses, so nobody is told they asked for them.
    const said = c && { ...c, ...Object.fromEntries([...assumed].map(name => [name, null])) } as Criteria | null;
    if (said && said.hireType !== 'weekly') said.sessions = null;
    root.dispatchEvent(new CustomEvent('halls:priced', { detail: said }));
    document.dispatchEvent(new CustomEvent('hall:asked', { detail: said }));
    remember(said);
    const url = new URL(location.href);
    toAddress(said, url.searchParams);
    if (touched) { url.searchParams.delete('q'); url.searchParams.delete('compare'); }
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }

  function render() {
    $('[data-weeks]').hidden = field('hireType')!.value !== 'weekly';
    if (touched && !checkNumbers()) {
      $('[data-count]').textContent = 'Check the numbers in your filters';
      $('[data-basis]').textContent = 'The list below is from before that change.';
      return;
    }
    const c = criteria();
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
        seat(row, room.seats, null);
        $(`[data-group="${room.listing === 'service' ? 'services' : 'fits'}"] .halls`).append(row);
      }
      const ids = (listing: string) => rooms.filter((r: any) => r.listing === listing).map((r: any) => r.id);
      show([['fits', ids('room')], ['ask', []], ['services', ids('service')]]);
      $('[data-group="fits"] [data-title]').hidden = true;
      $('[data-count]').textContent = `${plural(ids('room').length, 'room')} to hire`;
      $('[data-basis]').textContent = 'Published hourly rates. Check the price with the hall before you book.';
      keep(null);
      return;
    }

    keep(c);
    const result = findHalls(rooms, c);
    const groups: [string, any[]][] = [['fits', result.fits], ['ask', result.ask], ['services', result.services]];
    for (const [name, items] of groups) {
      const target = $(`[data-group="${name}"] .halls`);
      for (const item of items) {
        const row = rows.get(item.room.id)!;
        fill(row, item, result.booking);
        seat(row, item.room.seats, c.people);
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
    extra = { budgetExclusive: read.budgetExclusive, event: read.event, otherPlace: read.otherPlace, cannotCheck: read.cannotCheck };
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
    const limits: Record<string, string> = { people: 'more than 2,000 people', hours: 'a booking that long', sessions: 'more than 52 weeks', budget: 'that budget' };
    if (read.outOfRange.length) lines.push(`We can't search for ${list(read.outOfRange.map((name: string) => limits[name]))}, so we left that out.`);
    if (read.cannotCheck.length) lines.push(`We don't have details on ${list(read.cannotCheck)}. Ask the hall.`);
    if (['party', 'wedding', 'performance'].includes(read.event)) lines.push(`Not every hall takes ${{ party: 'parties', wedding: 'weddings', performance: 'performances' }[read.event as string]}, so check that first.`);

    const box = $('[data-reading]');
    box.replaceChildren(...lines.map(text => Object.assign(document.createElement('p'), { textContent: text })),
      Object.assign(document.createElement('p'), { textContent: how, className: 'how' }));
    box.hidden = false;
  }

  form.addEventListener('input', event => {
    const name = (event.target as HTMLInputElement).name;
    stopChecking();
    $('[data-reading]').hidden = true;
    if (name === 'budget') extra.budgetExclusive = false;
    if (name === 'city') extra.otherPlace = null;
    if (name === 'hireType' && (assumed.has('hours') || !touched)) field('hours')!.value = field('hireType')!.value === 'weekly' ? '2' : '4';
    assumed.delete(name);
    touched = true;
    render();
  });
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('reset', () => {
    // A search also resets the form before filling it in. That is not a "clear".
    if (applying) return;
    stopChecking();
    // The browser empties the fields after this event, so wait for it.
    setTimeout(() => {
      touched = false; expanded = false; extra = {}; assumed.clear();
      $('[data-reading]').hidden = true;
      render();
    });
  });
  $('[data-more]').addEventListener('click', () => { expanded = true; render(); });


  /** Anything the visitor does after a search makes a late AI answer out of date, so drop it. */
  let checking: AbortController | null = null;
  function stopChecking() {
    checking?.abort();
    checking = null;
  }

  async function askAI(api: string, query: string, signal: AbortSignal): Promise<{ criteria?: Criteria; problem?: string }> {
    try {
      const response = await fetch(api, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(55000)])
      });
      const reply = await response.json();
      if (response.ok) return { criteria: reply.criteria };
      return { problem: reply.error === 'limit' ? 'The free AI check has reached its limit for now' : "The AI check isn't answering" };
    } catch {
      return { problem: "The AI check isn't answering" };
    }
  }

  const NAMES: Record<string, string> = { city: 'city', otherPlace: 'place', people: 'number of people', hireType: 'type of booking', hours: 'hours', sessions: 'number of weeks', budgetPence: 'budget', budgetPer: 'budget', stepFree: 'step-free access', accessibleToilet: 'accessible toilet', kitchen: 'kitchen', when: 'day', event: 'type of event', cannotCheck: 'extras' };
  const differences = (before: Criteria, after: Criteria) => [...new Set(Object.keys(NAMES)
    .filter(key => JSON.stringify(before[key as keyof Criteria]) !== JSON.stringify(after[key as keyof Criteria]))
    .map(key => NAMES[key]))];

  async function search(text: string) {
    const query = text.trim().slice(0, 300);
    if (!query) { box?.focus(); return; }
    stopChecking();

    // Show an answer straight away from fixed rules, then let the AI check the reading.
    const first = readQuery(query) as Criteria;
    const api = root.dataset.api;
    apply(first);
    explain(first, api ? 'The AI is checking we read that right. It can take up to a minute.' : 'If we got something wrong, change it in the filters.');
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    $('[data-count]').focus({ preventScroll: true });
    if (!api) return;

    const mine = checking = new AbortController();
    const { criteria: ai, problem } = await askAI(api, query, mine.signal);
    if (checking !== mine) return;
    checking = null;
    if (!ai) { explain(first, `${problem}, so check the filters are right.`); return; }
    const second = combine(first, ai, query) as Criteria;
    const changed = differences(first, second);
    if (changed.length) apply(second);
    explain(second, changed.length
      ? `The AI has checked this and corrected the ${list(changed)}. If that's wrong, change it in the filters.`
      : 'The AI has checked this and found nothing to change.');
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
  // A search from the address was already checked, or came from a friend. Don't spend an AI check on it.
  const params = new URLSearchParams(location.search);
  const typed = params.get('q')?.slice(0, 300);
  const shared = (fromAddress(params) ?? (typed ? readQuery(typed) : null)) as Criteria | null;
  if (shared) {
    if (box) box.value = typed ?? toSentence(shared);
    apply(shared);
    explain(shared, 'If we got something wrong, change it in the filters.');
  } else render();
}
