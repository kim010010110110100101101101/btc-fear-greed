import { readFileSync, writeFileSync } from 'node:fs';
import { validate } from './market.mjs';

const read = file => readFileSync('docs/' + file, 'utf8');
const data = JSON.parse(read('data/index.json'));
validate(data);
const html = read('index.html')
  .replace('<link rel="stylesheet" href="assets/style.css">', () => '<style>\n' + read('assets/style.css') + '</style>')
  .replace('<script src="assets/i18n.js"></script>', () => '<script>\n' + read('assets/i18n.js') + '</script>')
  .replace('<script src="assets/app.js"></script>', () =>
    '<script id="embedded" type="application/json">' + JSON.stringify(data).replaceAll('<', '\\u003c') +
    '</script>\n<script>\n' + read('assets/app.js') + '</script>');
writeFileSync('BTC恐慌与贪婪指数_展示页.html', html);
console.log('Validated website and built offline page for', data.asOf);
