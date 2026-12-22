// Point at a city on the map or in the table and the other one lights up too.
const pair = document.querySelector<HTMLElement>('[data-city-pair]');
if (pair) {
  const light = (event: Event) => {
    const target = event.target as Element;
    const slug = event.type === 'pointerout' || event.type === 'focusout' ? null : target.closest<HTMLElement | SVGElement>('[data-city]')?.dataset.city;
    pair.querySelectorAll('[data-city]').forEach(el => el.classList.toggle('on', (el as HTMLElement).dataset.city === slug));
  };
  for (const type of ['pointerover', 'pointerout', 'focusin', 'focusout']) pair.addEventListener(type, light);
}
