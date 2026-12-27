import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(path, 'utf8');
const script = read('docs/assets/i18n.js');
const { messages, initialLanguage, viewURL, formatDate, axisDate } = runInNewContext(
  script + '\n({ messages, initialLanguage, viewURL, formatDate, axisDate })',
  { URL, URLSearchParams }
);

test('Chinese is the default and English links retain the view and anchor', () => {
  for (const query of ['', '?lang=zh', '?lang=unknown', '?freq=month']) {
    assert.equal(initialLanguage(query), 'zh');
  }
  const base = 'https://example.org/btc/?ref=docs#history';
  const en = new URL(viewURL(base, 'en', 'quarter', 'mean'));
  assert.equal(initialLanguage(en.search), 'en');
  assert.equal(en.searchParams.get('freq'), 'quarter');
  assert.equal(en.searchParams.get('mode'), 'mean');
  assert.equal(en.hash, '#history');
  assert.equal(viewURL(en.href, 'zh', 'day', 'last'), base);
});

test('messages, sentiment bands and CSV fields have both translations', () => {
  const {zh,en} = messages;
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
  for (const freq of ['day','week','month','quarter']) {
    assert.ok(zh.freq[freq] && en.freq[freq] && zh.windows[freq] && en.windows[freq]);
    for (const mean of [true,false]) {
      const labels = en.cardNames(freq, freq !== 'day', mean);
      assert.equal(labels.length,3);
      assert.doesNotMatch(labels.join(' ') + en.label(en.freq[freq],mean), /[\u4e00-\u9fff]|undefined/);
    }
  }
  assert.equal(en.moods.join('|'), 'Extreme Fear|Fear|Neutral|Greed|Extreme Greed');
  assert.equal(zh.moods.length,en.moods.length);
  assert.equal(zh.csv.length,12);
  assert.equal(en.csv.length,zh.csv.length);
  for (const m of [zh,en]) {
    for (const field of [...m.csv,...m.moods,...Object.values(m.freq),m.ongoing,m.complete]) {
      assert.doesNotMatch(field, /[,"\r\n]/);
    }
  }
});

test('English dates keep UTC month and quarter boundaries', () => {
  assert.equal(formatDate('2024-01-01','zh'),'2024-01-01');
  assert.equal(formatDate('2024-01-01','en'),'Jan 1, 2024');
  assert.equal(axisDate('2024-02-29','en','day',true),'Feb 29');
  assert.equal(axisDate('2024-03-31','en','quarter',false),'Q1 2024');
  assert.equal(axisDate('2024-04-01','zh','quarter',false),'2024 Q2');
});

test('both entry points embed the language control and link to both guides', () => {
  const web = read('docs/index.html');
  const offline = read('BTC恐慌与贪婪指数_展示页.html');
  for (const page of [web,offline]) {
    assert.match(page, /<html lang="zh-CN">/);
    assert.match(page, /id="language"/);
    assert.match(page, /data-en="中文">English/);
  }
  assert.ok(offline.includes(script));
  assert.ok(read('README.md').includes('](README.en.md)'));
  assert.ok(read('README.en.md').includes('](README.md)'));
  assert.ok(read('README.en.md').includes('/?lang=en'));
});
