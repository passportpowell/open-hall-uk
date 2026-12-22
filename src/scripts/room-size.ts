import type { Hall, Setup } from './hall-3d';
import { openHall } from './hall-view';
import { recall } from './booking';

// On a hall page: one chair for each seat, coloured in for the people coming.
const floor = document.querySelector<HTMLElement>('[data-room-size]');
const seats = Number(floor?.dataset.seats);
const field = floor?.querySelector<HTMLElement>('[data-coming]');

if (floor && seats && field) {
  const input = field.querySelector('input')!;
  const note = field.querySelector('[data-coming-note]')!;
  const layouts = floor.querySelector<HTMLFieldSetElement>('[data-layouts]')!;
  let hall: Hall | null = null;

  const people = () => {
    const n = input.valueAsNumber;
    return Number.isInteger(n) && n >= 1 && n <= 2000 ? n : null;
  };
  const setup = (): Setup => {
    const event = layouts.querySelector<HTMLInputElement>(':checked')?.value || null;
    const coming = people();
    // Rows show every seat, with the spare ones white. Other layouts only put out what's needed.
    return { people: event && coming ? Math.min(coming, seats) : seats, event, coming: event ? null : coming, stepFree: false, kitchen: false, evening: false };
  };

  function update() {
    const coming = people();
    if (hall) hall.set(setup());
    else floor!.querySelectorAll('[data-room]').forEach(svg => {
      [...svg.querySelectorAll('use')].forEach((chair, i) => chair.classList.toggle('pale', coming != null && i >= coming));
    });
    const wrong = Boolean(input.value) && coming == null;
    if (wrong) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    const over = (coming ?? 0) - seats;
    note.textContent = !input.value ? '' : wrong ? 'Enter a whole number from 1 to 2,000'
      : over > 0 ? `That's ${over} more than it seats.`
      : over === 0 ? 'That fills every seat.' : `That leaves ${-over} spare.`;
  }

  const search = recall();
  if (search?.people) input.value = String(search.people);
  field.hidden = false;
  update();
  input.addEventListener('input', update);
  layouts.addEventListener('change', update);
  openHall(floor, setup(), () => { hall = null; layouts.hidden = true; update(); }).then(opened => { hall = opened; layouts.hidden = !hall; if (hall) update(); });
}
