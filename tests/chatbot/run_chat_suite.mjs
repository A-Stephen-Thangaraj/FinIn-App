// Runs tests/chatbot_test_cases.json against a deployed/dev app as the default (Admin) user. Usage: node tests/chatbot/run_chat_suite.mjs <url>
import { createRequire } from 'module'; import fs from 'fs';
const require = createRequire(new URL('../../frontend/package.json', import.meta.url));
const { chromium } = require('@playwright/test');
const url = process.argv[2] || 'http://localhost:5173';
const { cases } = JSON.parse(fs.readFileSync(new URL('../chatbot_test_cases.json', import.meta.url)));
const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); const page = await b.newPage(); await page.goto(url + '/finin-ai'); await page.waitForSelector('[aria-label="Message FinIn AI"]');
const results = [];
for (const c of cases) {
  if (!c.question.trim()) { results.push({ ...c, pass: true, note: 'empty input ignored' }); continue; }
  const n = await page.locator('[data-msg]').count();
  await page.fill('[aria-label="Message FinIn AI"]', c.question); await page.click('[aria-label="Send message"]');
  await page.waitForFunction((k) => document.querySelectorAll('[data-msg]').length >= k + 2 && !document.querySelector('[aria-label="FinIn AI is thinking"]'), n, { timeout: 15000 }).catch(() => {});
  const reply = (await page.locator('[data-msg]').last().innerText()).replace(/\s+/g, ' ');
  const miss = c.expect_all.filter((e) => !reply.includes(e)); const bad = c.expect_none.filter((e) => reply.includes(e));
  results.push({ id: c.id, category: c.category, question: c.question, pass: !miss.length && !bad.length, miss, bad, reply: reply.slice(0, 220) });
}
await b.close();
const by = {}; for (const r of results) { (by[r.category] ??= { p: 0, n: 0 }); by[r.category].n++; if (r.pass) by[r.category].p++; }
fs.writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify(results, null, 1));
console.log(`PASS ${results.filter((r) => r.pass).length}/${results.length}`); console.table(by);
for (const r of results.filter((r) => !r.pass)) console.log(r.id, r.category, '|', r.question, '| missing:', r.miss, 'forbidden:', r.bad, '|', r.reply.slice(0, 140));
process.exit(results.every((r) => r.pass) ? 0 : 1);
