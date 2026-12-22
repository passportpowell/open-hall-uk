// What the visitor last searched for, kept for this tab only, so a hall page can start from it.
const KEY = 'booking';

export function remember(booking: Record<string, any> | null) {
  try {
    if (booking) sessionStorage.setItem(KEY, JSON.stringify(booking));
    else sessionStorage.removeItem(KEY);
  } catch { /* Private windows can refuse storage. The page works without it. */ }
}

export function recall(): Record<string, any> | null {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { return null; }
}
