// On a hall page, colour in one chair for each person coming.
const floor = document.querySelector<HTMLElement>('[data-room-size]');
const seats = Number(floor?.dataset.seats);
const field = floor?.querySelector<HTMLElement>('[data-coming]');

if (floor && seats && field) {
  const input = field.querySelector('input')!;
  const note = field.querySelector('[data-coming-note]')!;
  field.hidden = false;
  input.addEventListener('input', () => {
    const people = input.valueAsNumber;
    const usable = Number.isInteger(people) && people >= 1 && people <= 2000;
    floor.querySelectorAll('[data-room]').forEach(svg => {
      [...svg.querySelectorAll('use')].forEach((chair, i) => chair.classList.toggle('pale', usable && i >= people));
    });
    input.toggleAttribute('aria-invalid', Boolean(input.value) && !usable);
    if (input.hasAttribute('aria-invalid')) input.setAttribute('aria-invalid', 'true');
    const over = people - seats;
    note.textContent = !input.value ? '' : !usable ? 'Enter a whole number from 1 to 2,000'
      : over > 0 ? `That's ${over} more than it seats.`
      : over === 0 ? 'That fills every seat.' : `That leaves ${-over} spare.`;
  });
}
