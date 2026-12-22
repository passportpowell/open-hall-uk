/**
 * Score how well a search is turned into filters.
 *
 *   npm run evaluate                              the fixed rules, no key needed
 *   npm run evaluate -- --ai --keep replies.json  ask the AI too, and keep its replies
 *   npm run evaluate -- --replay replies.json     score kept replies again, with no new requests
 *   npm run evaluate -- --split held-out          only the cases not used while building
 *
 * With --ai or --replay it scores three readers: the fixed rules, the AI alone,
 * and the two combined, which is what the site uses. A question the AI did not
 * answer counts as wrong for the AI alone. The site falls back to the rules.
 *
 * Wrong answers are printed for the "dev" cases only, so nobody tunes to the held-out ones.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { combine } from '../src/lib/combine.mjs';
import { cleanCriteria } from '../src/lib/criteria.mjs';
import { readQuery } from '../src/lib/read-query.mjs';
import { askModel, DEFAULT_MODELS } from '../worker/src/ask-model.mjs';

const option = name => { const at = process.argv.indexOf(`--${name}`); return at < 0 ? null : process.argv[at + 1]; };
const live = process.argv.includes('--ai');
const splits = option('split') ? [option('split')] : ['dev', 'held-out'];
const cases = JSON.parse(await readFile(new URL('../test/search-cases.json', import.meta.url)))
  .filter(item => splits.includes(item.split));
const env = { OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY, MODELS: process.env.MODELS || DEFAULT_MODELS };
if (live && !env.OPENROUTER_API_KEY) {
  console.error('Set OPENROUTER_API_KEY to score the AI.');
  process.exit(1);
}

let replies = option('replay') ? JSON.parse(await readFile(option('replay'))) : null;
if (live) {
  // Free models allow 20 requests a minute, so start one every few seconds and let slow ones overlap.
  replies = Object.fromEntries(await Promise.all(cases.map(async (item, i) => {
    await new Promise(done => setTimeout(done, i * 3200));
    const started = performance.now();
    let model;
    try {
      const form = await askModel(item.query, env, { onModel: name => { model = name; } });
      return [item.id, { form, model, seconds: (performance.now() - started) / 1000 }];
    } catch (error) { return [item.id, { problem: error.kind ?? 'error' }]; }
  })));
  if (option('keep')) await writeFile(option('keep'), `${JSON.stringify(replies, null, 2)}\n`);
}

const normal = value => (Array.isArray(value) ? value.map(v => v.toLowerCase()).sort().join('|') : typeof value === 'string' ? value.toLowerCase() : value);
const actual = (criteria, field) => (field === 'budgetPounds' ? criteria.budgetPence && criteria.budgetPence / 100 : criteria[field]);
const wrongFields = (criteria, expect) => Object.entries(expect).filter(([field, value]) => !criteria || normal(actual(criteria, field)) !== normal(value));

const report = { date: new Date().toISOString().slice(0, 10) };
for (const split of splits) {
  const readers = replies ? ['rules', 'ai', 'combined'] : ['rules'];
  const tally = Object.fromEntries(readers.map(name => [name, { casesRight: 0, fieldsRight: 0 }]));
  const mine = cases.filter(item => item.split === split);
  for (const item of mine) {
    const rules = readQuery(item.query);
    const reply = replies?.[item.id];
    const ai = reply?.form ? cleanCriteria(reply.form, item.query) : null;
    const answers = { rules, ai, combined: ai ? combine(rules, ai, item.query) : rules };
    for (const name of readers) {
      const wrong = wrongFields(answers[name], item.expect);
      tally[name].fieldsRight += Object.keys(item.expect).length - wrong.length;
      if (!wrong.length) tally[name].casesRight += 1;
      else if (split === 'dev') console.log(`${name}, ${item.id}: "${item.query}"\n  ${answers[name] ? wrong.map(([f, v]) => `${f} expected ${JSON.stringify(v)}, got ${JSON.stringify(actual(answers[name], f))}`).join('\n  ') : `no answer (${reply?.problem ?? 'not asked'})`}`);
    }
  }
  report[split] = { cases: mine.length, fields: mine.reduce((n, item) => n + Object.keys(item.expect).length, 0), ...tally };
}
if (replies) {
  const answered = Object.values(replies).filter(reply => reply.form);
  const times = answered.map(reply => reply.seconds).sort((a, b) => a - b);
  report.ai = { answered: answered.length, asked: Object.keys(replies).length, typicalSeconds: Number(times[Math.floor(times.length / 2)]?.toFixed(1)), slowestSeconds: Number(times.at(-1)?.toFixed(1)), models: Object.fromEntries([...new Set(answered.map(r => r.model))].map(name => [name, answered.filter(r => r.model === name).length])) };
}
console.log(JSON.stringify(report, null, 2));
