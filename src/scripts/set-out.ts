import { MOST_DRAWN, setOut } from '../art/chairs.mjs';
import { readQuery } from '../lib/read-query.mjs';

// The chairs on the home page follow what you type: how many, for what, and
// whether to leave a space for a wheelchair or put the urn on.
const floor = document.querySelector<HTMLElement>('[data-setout]');
const box = document.querySelector<HTMLTextAreaElement>('[data-ask] textarea');
if (floor && box) start(floor, box);

function start(floor: HTMLElement, box: HTMLTextAreaElement) {
  const note = floor.querySelector<HTMLElement>('[data-setout-note]')!;
  const rooms = [...floor.querySelectorAll<SVGSVGElement>('[data-room]')];
  const FOR: Record<string, string> = { party: 'a party', class: 'a class', meeting: 'a meeting', wedding: 'a wedding', performance: 'a performance', sport: 'sport' };
  let last = '';
  let timer = 0;

  function update() {
    const query = box.value.trim();
    const read = query ? readQuery(query) : { people: 60, event: 'party', stepFree: false, kitchen: false };
    const people = read.people ?? 40;
    const { event, stepFree, kitchen } = read;
    const key = JSON.stringify([people, event, stepFree, kitchen]);
    if (key === last) return;
    last = key;
    for (const svg of rooms) {
      const { width, height } = svg.viewBox.baseVal;
      svg.innerHTML = setOut({ people, event, stepFree, kitchen, width, height });
    }
    const what = FOR[event as string] ? `, set out for ${FOR[event as string]}` : '';
    const chairs = Math.min(people, MOST_DRAWN) - (stepFree ? 1 : 0);
    const extras = [stepFree && 'a wheelchair space', kitchen && 'the tea urn on'].filter(Boolean);
    note.textContent = !read.people ? "Tell us how many people and we'll put out the right number of chairs."
      : people > MOST_DRAWN ? `${people.toLocaleString('en-GB')} people. We ran out of floor after ${MOST_DRAWN} chairs.`
      : `${chairs} ${chairs === 1 ? 'chair' : 'chairs'}${extras.length ? `, ${extras.join(' and ')}` : ''}${what}.`;
  }

  const soon = () => { clearTimeout(timer); timer = window.setTimeout(update, 220); };
  box.addEventListener('input', soon);
  // Choosing an example fills the box without an input event.
  document.querySelectorAll('[data-example]').forEach(button => button.addEventListener('click', soon));
  if (box.value.trim()) update();
}
