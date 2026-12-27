import fs from 'node:fs';
import { marketSnapshot, dateOf, shift, validateSnapshot } from './market.mjs';
import { getScores, getCandles } from './source.mjs';

const end = shift(dateOf(Date.now()), -1);
const [scores, bars] = await Promise.all([getScores(end), getCandles(end)]);
const data = marketSnapshot(end, scores, bars);
validateSnapshot(data);
const file = 'docs/data/index.json';
fs.mkdirSync('docs/data', { recursive: true });
if (fs.existsSync(file) && JSON.parse(fs.readFileSync(file, 'utf8')).asOf > end)
  throw Error('Refusing to replace newer data');
// One candle per line keeps the daily update diff small.
const snapshot = JSON.stringify(data, null, 2).replace(/\[\s+"\d{4}-\d{2}-\d{2}",[^\]]+\]/g,
  row => JSON.stringify(JSON.parse(row)));
fs.writeFileSync(file + '.tmp', snapshot + '\n');
fs.renameSync(file + '.tmp', file);
const summary = [data.indexSource + ' · BTC-USD · ' + end + ' UTC', ...Object.entries(data.series).map(
  ([freq, s]) => '- ' + freq + ': ' + s.periods.length + ' (' + s.cutoff + ' … ' + end + ')'
), 'Paired daily observations: ' + scores.size].join('\n');
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
