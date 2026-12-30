import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const [html, css, js] = await Promise.all([
  readFile(new URL('../admin/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../admin/admin-observatory.css', import.meta.url), 'utf8'),
  readFile(new URL('../admin/admin.js', import.meta.url), 'utf8'),
]);

assert.match(html, /id="support-alert-bar"/);
assert.match(html, /id="support-notify-button"[^>]+aria-controls="support-inbox-dialog"/);
assert.match(html, /id="support-notify-pill"/);
assert.match(html, /id="support-notify-preview"/);
assert.match(html, /id="nav-support-badge"/);
assert.match(html, /<dialog[^>]+id="support-inbox-dialog"[^>]+aria-labelledby="support-inbox-title"/);
assert.match(html, /id="support-inbox-list"/);
assert.match(html, /data-support-inbox-filter="open"/);
assert.match(html, /data-support-inbox-filter="all"/);
assert.match(html, /support_inbox=20261230-1/);

assert.match(css, /\.observatory \.support-notify-button/);
assert.match(css, /\.observatory \.support-notify-button\.has-open/);
assert.match(css, /\.observatory \.support-notify-button\.has-overdue/);
assert.match(css, /\.observatory \.support-inbox-dialog/);
assert.match(css, /\.observatory \.support-inbox-message/);

assert.doesNotMatch(html, /wallyesteban1993@gmail\.com/i);
assert.doesNotMatch(js, /wallyesteban1993@gmail\.com/i);
assert.doesNotMatch(css, /wallyesteban1993@gmail\.com/i);

const newCssBlock = css.slice(css.indexOf('/* Prominent Support Inquiries notification button'));
assert.ok(newCssBlock.length > 200);
assert.doesNotMatch(newCssBlock, /[\u2014\u2013\u00A7]/);
assert.doesNotMatch(newCssBlock, /background:\s*(?:white|#fff(?:fff)?)/i);

const newJsStart = js.indexOf('function isSupportCaseOpen(');
const newJsEnd = js.indexOf('\n  function bindDynamic()', newJsStart);
assert.ok(newJsStart > 0 && newJsEnd > newJsStart);
const newJsBlock = js.slice(newJsStart, newJsEnd);
assert.doesNotMatch(newJsBlock, /[\u2014\u2013\u00A7]/);
assert.doesNotMatch(newJsBlock, /row\.display_name\s*\|\|\s*row\.account_claimed_name/);
assert.match(newJsBlock, /escapeHtml\(item\?\.message \|\| 'No message text provided\.'\)/);

function extractFn(source, name) {
  const signature = `function ${name}(`;
  const start = source.indexOf(signature);
  assert.notEqual(start, -1, `${name} must exist`);
  const bodyStart = source.indexOf('{', start);
  let depth = 0;
  for (let i = bodyStart; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`Could not extract ${name}`);
}

const sandbox = vm.createContext({});
vm.runInContext(
  [
    extractFn(js, 'isSupportCaseOpen'),
    extractFn(js, 'sortSupportInboxItems'),
    extractFn(js, 'supportSnippet'),
  ].join('\n\n'),
  sandbox,
);

assert.equal(sandbox.isSupportCaseOpen({ status: 'pending' }), true);
assert.equal(sandbox.isSupportCaseOpen({ status: 'in_progress' }), true);
assert.equal(sandbox.isSupportCaseOpen({ status: 'waiting_for_student' }), true);
assert.equal(sandbox.isSupportCaseOpen({ status: 'resolved' }), false);
assert.equal(sandbox.isSupportCaseOpen({ status: 'closed' }), false);

const sorted = sandbox.sortSupportInboxItems([
  { id: 'closed-new', status: 'resolved', overdue_24h: false, created_at: '2026-12-30T02:00:00Z' },
  { id: 'open-old', status: 'pending', overdue_24h: false, created_at: '2026-12-29T01:00:00Z' },
  { id: 'open-new', status: 'in_progress', overdue_24h: false, created_at: '2026-12-30T01:00:00Z' },
  { id: 'open-overdue', status: 'pending', overdue_24h: true, created_at: '2026-12-28T01:00:00Z' },
]);
assert.deepEqual(
  Array.from(sorted, (item) => item.id),
  ['open-overdue', 'open-new', 'open-old', 'closed-new'],
);

assert.equal(sandbox.supportSnippet('   Hello\n\nworld   ', 20), 'Hello world');
assert.equal(sandbox.supportSnippet('abcdefghij', 8), 'abcde...');
assert.equal(sandbox.supportSnippet('', 20), 'No message body provided.');

console.log('Admin Support notification button and message inbox tests passed.');
