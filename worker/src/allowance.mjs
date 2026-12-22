import { DurableObject } from 'cloudflare:workers';
import { DAY, decide } from './limits.mjs';

/** One shared counter for the whole site, so the daily limit cannot be passed by several requests at once. */
export class Allowance extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS uses (at INTEGER NOT NULL, visitor TEXT NOT NULL)');
  }

  /**
   * `codes` is the visitor's code for today, then yesterday's, so midnight does not reset their limit.
   * The time is read here, not passed in, so a slow request cannot be counted against an earlier day.
   */
  take(codes) {
    const now = Date.now();
    const sql = this.ctx.storage.sql;
    sql.exec('DELETE FROM uses WHERE at <= ?', now - DAY);
    const uses = sql.exec('SELECT at, visitor FROM uses').toArray();
    if (!decide(uses, codes, now)) return false;
    sql.exec('INSERT INTO uses (at, visitor) VALUES (?, ?)', now, codes[0]);
    return true;
  }
}
