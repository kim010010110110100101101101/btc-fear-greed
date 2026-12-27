import fs from 'node:fs';
import { dataset, dateOf, shift, validate } from './market.mjs';
import { getScores, getPrices } from './source.mjs';

const end = shift(dateOf(Date.now()), -1);
const [scores, prices] = await Promise.all([getScores(end), getPrices(end)]);
const data = dataset(end, scores, prices);
validate(data);
const file = 'docs/data/index.json';
fs.mkdirSync('docs/data', { recursive: true });
if (fs.existsSync(file) && JSON.parse(fs.readFileSync(file, 'utf8')).asOf > end)
  throw Error('Refusing to replace newer data');
// Only retain the four capped series. Source days outside the daily window stay in memory.
fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2) + '\n');
fs.renameSync(file + '.tmp', file);
const summary = ['BTC-USD · ' + end + ' UTC', ...Object.entries(data.series).map(
  ([freq, s]) => '- ' + freq + ': ' + s.periods.length + ' (' + s.cutoff + ' … ' + end + ')'
), 'Missing index dates: ' + (data.missingIndex.join(', ') || 'none')].join('\n');
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
