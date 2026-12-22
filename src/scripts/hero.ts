import { MOST_DRAWN, setOut } from '../art/chairs.mjs';
import { fromAddress } from '../lib/address.mjs';
import { EMPTY } from '../lib/criteria.mjs';
import { readQuery } from '../lib/read-query.mjs';
import { findHalls } from '../lib/search.mjs';
import { toSentence } from '../lib/sentence.mjs';
import type { Hall, Setup } from './hall-3d';
import { openHall } from './hall-view';

// The search box, the controls and the hall all describe one booking.
// Change any of them and the other two follow.
const hero = document.querySelector<HTMLElement>('[data-hero]');
if (hero) start(hero);

function start(hero: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(selector: string) => hero.querySelector<T>(selector)!;
  const box = $<HTMLTextAreaElement>('[data-ask] textarea');
  const dock = $<HTMLFormElement>('[data-dock]');
  const slider = $<HTMLInputElement>('#d-people');
  const note = $('[data-setout-note]');
  const drawings = [...hero.querySelectorAll<SVGSVGElement>('[data-room]')];
  const rooms = JSON.parse(document.querySelector('[data-rooms]')!.textContent!);
  const FOR: Record<string, string> = { party: 'a party', class: 'a class', meeting: 'a meeting', wedding: 'a wedding', performance: 'a show', sport: 'sport' };
  const START = { ...EMPTY, people: 60, event: 'party', hireType: 'oneOff' } as any;
  let booking = START;
  let hall: Hall | null = null;
  let last = '', timer = 0;

  const isEvening = () => /evening/.test(booking.when ?? '');
  const setup = (): Setup => ({ people: booking.people ?? 40, event: booking.event, stepFree: booking.stepFree, kitchen: booking.kitchen, evening: isEvening() });

  function show() {
    const now = setup(), { people, event, stepFree, kitchen } = now;
    const key = JSON.stringify(now);
    if (key !== last) {
      last = key;
      hall?.set(now);
      if (!hall) for (const svg of drawings) {
        const { width, height } = svg.viewBox.baseVal;
        svg.innerHTML = setOut({ people, event, stepFree, kitchen, width, height });
      }
    }
    const what = FOR[event as string] ? `, set out for ${FOR[event as string]}` : '';
    const chairs = Math.min(people, MOST_DRAWN) - (stepFree ? 1 : 0);
    const extras = [stepFree && 'a wheelchair space', kitchen && 'the tea urn on'].filter(Boolean);
    note.textContent = !booking.people ? "Tell us how many people and we'll put out the right number of chairs."
      : people > MOST_DRAWN ? `${people.toLocaleString('en-GB')} people. We ran out of floor after ${MOST_DRAWN} chairs.`
      : `${chairs} ${chairs === 1 ? 'chair' : 'chairs'}${extras.length ? `, ${extras.join(' and ')}` : ''}${what}.`;

    for (const radio of dock.querySelectorAll<HTMLInputElement>('[name=event]')) radio.checked = radio.value === event;
    slider.value = String(people);
    slider.style.setProperty('--at', `${((Number(slider.value) - 5) / 235) * 100}%`);
    $('[data-people]').textContent = people.toLocaleString('en-GB');
    for (const name of ['stepFree', 'kitchen']) (dock.elements.namedItem(name) as HTMLInputElement).checked = booking[name];
    (dock.elements.namedItem('evening') as HTMLInputElement).checked = isEvening();
    const { fits, ask } = findHalls(rooms, booking);
    $('[data-dock-go]').textContent = fits.length ? `See ${fits.length} ${fits.length === 1 ? 'room that fits' : 'rooms that fit'}`
      : ask.length ? `See ${ask.length} ${ask.length === 1 ? 'room' : 'rooms'} to ask` : 'No rooms fit this';
  }

  const parse = () => { clearTimeout(timer); timer = 0; booking = box.value.trim() ? readQuery(box.value) : START; };
  const read = () => { parse(); show(); };
  box.addEventListener('input', () => { rewrote.hidden = true; clearTimeout(timer); timer = window.setTimeout(read, 220); });
  // A search, or a change in the filters, is the newest version of the booking.
  document.addEventListener('hall:asked', event => {
    const asked = (event as CustomEvent).detail;
    if (asked) { booking = asked; show(); } else read();
  });

  // Moving a control rewrites the sentence. Keep the visitor's own words so they can have them back.
  const rewrote = $('[data-rewrote]');
  let own = '', written = '';
  $('[data-own-words]').addEventListener('click', () => { box.value = own; rewrote.hidden = true; read(); box.focus(); });
  function write() {
    if (box.value.trim() && box.value !== written) { own = box.value; rewrote.hidden = false; }
    box.value = written = toSentence(booking);
  }

  dock.addEventListener('input', event => {
    const field = event.target as HTMLInputElement;
    // Take in anything typed a moment ago before changing it.
    if (timer) parse();
    const next = { ...booking };
    if (field.name === 'people') next.people = Number(field.value);
    else if (field.name === 'event') next.event = field.value;
    else if (field.name === 'evening') {
      const day = { saturday: 'saturday-evening', weekend: 'saturday-evening' }[booking.when as string] ?? 'evening';
      const back = { 'saturday-evening': 'saturday', 'sunday-evening': 'weekend' }[booking.when as string] ?? null;
      next.when = field.checked ? day : back;
    } else next[field.name] = field.checked;
    next.people ??= 40;
    next.hireType ??= 'oneOff';
    booking = next;
    write();
    show();
  });
  dock.addEventListener('submit', event => {
    event.preventDefault();
    if (!box.value.trim()) box.value = toSentence(booking);
    $<HTMLFormElement>('[data-ask]').requestSubmit();
  });

  dock.hidden = false;
  const shared = fromAddress(new URLSearchParams(location.search));
  if (shared) { booking = shared; show(); } else read();
  openHall(hero, setup(), () => { hall = null; last = ''; show(); }).then(opened => { hall = opened; if (hall) { last = ''; show(); } });
}
