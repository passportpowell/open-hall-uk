/**
 * Score how well a search is turned into filters.
 *
 *   npm run evaluate                      fixed rules, no key needed
 *   npm run evaluate -- --ai              the live model, needs OPENROUTER_API_KEY
 *   npm run evaluate -- --split held-out  cases not used while building
 *
 * Wrong answers are printed for the "dev" cases only, so nobody tunes to the held-out ones.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { cleanCriteria } from '../src/lib/criteria.mjs';
import { readQuery } from '../src/lib/read-query.mjs';

const flag = name => process.argv.includes(`--${name}`);
const option = name => process.argv[process.argv.indexOf(`--${name}`) + 1];
const splits = flag('split') ? [option('split')] : ['dev', 'held-out'];
const cases = JSON.parse(await readFile(new URL('../test/search-cases.json', import.meta.url)));

const { askModel, DEFAULT_MODEL } = await import('../worker/src/ask-model.mjs');
const env = { OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY, MODEL: process.env.MODEL || DEFAULT_MODEL };
if (flag('ai') && !env.OPENROUTER_API_KEY) {
  console.error('Set OPENROUTER_API_KEY to score the AI.');
  process.exit(1);
}

const normal = value => (Array.isArray(value) ? value.map(v => v.toLowerCase()).sort().join('|') : typeof value === 'string' ? value.toLowerCase() : value);
const actual = (criteria, field) => (field === 'budgetPounds' ? criteria.budgetPence && criteria.budgetPence / 100 : criteria[field]);

async function read(query) {
  if (!flag('ai')) return readQuery(query);
  return cleanCriteria(await askModel(query, env), query);
}

const report = { reader: flag('ai') ? env.MODEL : 'fixed rules', date: new Date().toISOString().slice(0, 10), splits: {} };
for (const split of splits) {
  const tally = { cases: 0, casesRight: 0, fields: 0, fieldsRight: 0, failedCalls: 0 };
  const times = [];
  for (const item of cases.filter(c => c.split === split)) {
    tally.cases += 1;
    const started = performance.now();
    let criteria;
    try { criteria = await read(item.query); } catch (error) {
      tally.failedCalls += 1;
      tally.fields += Object.keys(item.expect).length;
      console.log(`${split === 'dev' ? item.id : 'held-out case'}: no answer (${error.kind ?? error.message})`);
      if (error.kind === 'limit') break;
      continue;
    }
    times.push(performance.now() - started);
    const wrong = Object.entries(item.expect).filter(([field, value]) => normal(actual(criteria, field)) !== normal(value));
    tally.fields += Object.keys(item.expect).length;
    tally.fieldsRight += Object.keys(item.expect).length - wrong.length;
    if (!wrong.length) tally.casesRight += 1;
    else if (split === 'dev') console.log(`${item.id}: "${item.query}"\n  ${wrong.map(([f, v]) => `${f} expected ${JSON.stringify(v)}, got ${JSON.stringify(actual(criteria, f))}`).join('\n  ')}`);
    // Free models allow 20 requests a minute.
    if (flag('ai')) await new Promise(done => setTimeout(done, Math.max(0, 3200 - (performance.now() - started))));
  }
  times.sort((a, b) => a - b);
  if (flag('ai') && times.length) tally.typicalSeconds = Number((times[Math.floor(times.length / 2)] / 1000).toFixed(1));
  report.splits[split] = tally;
}
console.log(JSON.stringify(report, null, 2));
if (flag('save')) await writeFile(option('save'), `${JSON.stringify(report, null, 2)}\n`);
