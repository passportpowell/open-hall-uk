import type { Hall, Setup } from './hall-3d';

/** Put the 3D hall behind an element. Resolves to null, leaving the drawing in place, if this device can't show it. */
export async function openHall(root: HTMLElement, first: Setup, onLost = () => {}): Promise<Hall | null> {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-hall-canvas]');
  const tools = root.querySelector<HTMLElement>('[data-seat-tools]');
  if (!canvas || !tools) return null;
  const saving = (navigator as any).connection?.saveData;
  const probe = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (saving || !probe) return null;
  probe.getExtension('WEBGL_lose_context')?.loseContext();

  const { createHall } = await import('./hall-3d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sitButton = tools.querySelector<HTMLButtonElement>('[data-sit]')!;
  const words = root.querySelector<HTMLElement>('[data-stage]');
  const hall = createHall(canvas, {
    calm,
    onLook: on => root.classList.toggle('looking', on),
    onSeat: seat => {
      const down = seat != null;
      root.classList.toggle('seated', down);
      if (words) words.inert = down;
      sitButton.textContent = down ? 'Stand up' : 'Take a seat';
    }
  });

  const measure = () => {
    const all = canvas.parentElement!.getBoundingClientRect();
    const drawing = [...root.querySelectorAll<SVGElement>('[data-room]')].find(svg => svg.getBoundingClientRect().width > 0);
    const left = drawing?.getBoundingClientRect();
    if (!all.width || !left?.width) return;
    const place = (r: DOMRect) => ({ x: r.x - all.x, y: r.y - all.y, width: r.width, height: r.height });
    hall.resize(all.width, all.height, place(left), text());

    /** The box around the words that sit straight on the curtain. */
    function text() {
      const lines = [...(words?.querySelectorAll('h1, .lead') ?? [])].map(el => { const range = document.createRange(); range.selectNodeContents(el); return place(range.getBoundingClientRect()); });
      if (!lines.length) return null;
      const x = Math.min(...lines.map(l => l.x)), y = lines[0].y;
      return { x, y, width: Math.max(...lines.map(l => l.x + l.width)) - x, height: 1 };
    }
  };
  measure();
  hall.set(first);
  new ResizeObserver(measure).observe(canvas.parentElement!);
  new IntersectionObserver(([entry]) => hall.show(entry.isIntersecting)).observe(canvas);
  // If the graphics stop, go back to the drawing and make sure nothing is left hidden.
  canvas.addEventListener('webglcontextlost', () => {
    const focused = tools.contains(document.activeElement);
    hall.stand();
    hall.show(false);
    root.classList.remove('live', 'seated', 'looking');
    if (words) words.inert = false;
    tools.hidden = true;
    if (focused) root.querySelector<HTMLElement>('textarea, input')?.focus();
    onLost();
  });

  sitButton.addEventListener('click', () => (root.classList.contains('seated') ? hall.stand() : hall.sit()));
  tools.querySelectorAll<HTMLButtonElement>('[data-look]').forEach(button => button.addEventListener('click', () => hall.look(Number(button.dataset.look))));
  root.addEventListener('keydown', event => { if (event.key === 'Escape' && root.classList.contains('seated')) hall.stand(); });
  tools.hidden = false;
  requestAnimationFrame(() => root.classList.add('live'));
  return hall;
}
