import { DurableObject } from 'cloudflare:workers';
import { decide } from './limits.mjs';

/** One shared counter for the whole site, so the daily limit cannot be passed by several requests at once. */
export class Allowance extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS uses (at INTEGER NOT NULL, visitor TEXT NOT NULL)');
  }

  take(visitor, now) {
    const sql = this.ctx.storage.sql;
    const dayStart = Math.floor(now / 86400000) * 86400000;
    sql.exec('DELETE FROM uses WHERE at < ?', dayStart);
    const uses = sql.exec('SELECT at, visitor FROM uses').toArray();
    if (!decide(uses, visitor, now)) return false;
    sql.exec('INSERT INTO uses (at, visitor) VALUES (?, ?)', now, visitor);
    return true;
  }
}
