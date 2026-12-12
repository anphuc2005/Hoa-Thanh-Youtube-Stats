import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchChannelDailyAnalytics, fetchAuthorizedChannelIds } from '../src/services/youtube-analytics.ts';

const basic = { rows: [['2026-12-10', 100, 50, 30, 5, 1], ['2026-12-11', 150, 80, 32, 4, 2]] };
test('revenue lag does not remove the latest basic metrics and never switches to MINE', async t => {
  const urls = [];
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input); urls.push(url);
    const money = url.searchParams.get('metrics').includes('estimatedRevenue');
    return Response.json(money ? { rows: [['2026-12-10', 100, 50, 30, 5, 1, 0]] } : basic);
  });
  const rows = await fetchChannelDailyAnalytics('test-token', 'UCtarget', '2026-12-01', '2026-12-12');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].revenueUsd, 0);
  assert.equal(rows[1].revenueUsd, null);
  assert.ok(urls.every(url => url.searchParams.get('ids') === 'channel==UCtarget'));
});
test('denied monetary scope keeps basic metrics, without fake zero revenue', async t => {
  t.mock.method(globalThis, 'fetch', async input => new URL(input).searchParams.get('metrics').includes('estimatedRevenue') ? new Response('', { status: 403 }) : Response.json(basic));
  const rows = await fetchChannelDailyAnalytics('test-token', 'UCtarget', '2026-12-01', '2026-12-12');
  assert.ok(rows.every(row => row.revenueUsd === null));
});
test('wrong channel access fails without a fallback to a different channel', async t => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls++; return new Response('', { status: 403 }); });
  await assert.rejects(fetchChannelDailyAnalytics('test-token', 'UCwrong', '2026-12-01', '2026-12-12'));
  assert.equal(calls, 1);
});
test('failed ownership verification fails closed', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 401 }));
  await assert.rejects(fetchAuthorizedChannelIds('test-token'));
});

test('a monetary network failure does not discard successful views and watch time', async t => {
  t.mock.method(globalThis, 'fetch', async input => {
    if (new URL(input).searchParams.get('metrics').includes('estimatedRevenue')) throw new TypeError('fetch failed');
    return Response.json(basic);
  });
  const rows = await fetchChannelDailyAnalytics('test-token', 'UCtarget', '2026-12-01', '2026-12-12');
  assert.deepEqual(rows.map(r => [r.views, r.watchTimeMinutes, r.revenueUsd]), [[100, 50, null], [150, 80, null]]);
});
