import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateRange, reportingDate, fillMetricDays, publicDelta, summarizeMetrics } from '../src/lib/metrics.ts';

const sample = (totalViews, hour, subscribers = 1000) => ({ totalViews, subscribers, observedAt: new Date(`2026-12-12T${hour}:00:00Z`) });
const row = (overrides = {}) => ({ metricDate: '2026-12-10', source: 'analytics_api_v2', views: 100,
  watchTimeMinutes: 100, subscribersGained: 2, subscribersLost: 5, revenueUsd: '1', avgViewDurationSec: 60, ...overrides });

test('28/90 day ranges are inclusive calendar days and validate custom inputs', () => {
  assert.deepEqual(dateRange('28d', null, null, '2026-12-12'), { from: '2026-11-15', to: '2026-12-12' });
  const range = dateRange('90d', null, null, '2026-12-12');
  assert.equal((Date.parse(range.to) - Date.parse(range.from)) / 86400000 + 1, 90);
  assert.throws(() => dateRange('custom', '2026-02-30', '2026-03-03', '2026-12-12'));
  assert.throws(() => dateRange('custom', '2026-12-13', '2026-12-12', '2026-12-12'));
  assert.throws(() => dateRange('custom', '2026-12-01', '2027-01-01', '2026-12-12'));
});
test('reporting date follows Pacific rather than server time, across DST', () => {
  assert.equal(reportingDate(new Date('2026-12-12T02:00:00Z')), '2026-12-11');
  assert.equal(reportingDate(new Date('2026-07-01T07:00:00Z')), '2026-07-01');
});
test('repeated observations use a stable baseline: 100 then 50 more yields 150', () => {
  const baseline = sample(1000, '08');
  assert.equal(publicDelta(baseline, sample(1100, '09')).views, 100);
  assert.equal(publicDelta(baseline, sample(1150, '10')).views, 150);
  assert.equal(publicDelta(sample(0, '08'), sample(15, '09')).views, 15);
});
test('first observation, stale samples, corrections and multi-day gaps are unknown', () => {
  assert.equal(publicDelta(sample(100, '08'), sample(100, '08')), null);
  assert.equal(publicDelta(sample(100, '09'), sample(150, '08')), null);
  assert.equal(publicDelta(sample(100, '08'), sample(90, '09')), null);
  assert.equal(publicDelta(sample(100, '08'), { ...sample(200, '09'), observedAt: new Date('2026-12-15T09:00:00Z') }), null);
});
test('hidden subscribers are unknown, decreases remain negative', () => {
  assert.equal(publicDelta(sample(100, '08', null), sample(200, '09')).subscribersNet, null);
  assert.equal(publicDelta(sample(100, '08', 1000), sample(200, '09', 900)).subscribersNet, -100);
});
test('missing data differs from a measured zero and legacy metrics are excluded', () => {
  assert.equal(summarizeMetrics([], true, 25000).kpis.views, null);
  assert.equal(summarizeMetrics([row({ source: 'data_api_snapshot' })], true, 25000).kpis.views, null);
  assert.equal(summarizeMetrics([row({ views: 0, revenueUsd: '0' })], true, 25000).kpis.revenueUsd, 0);
});
test('public snapshots never fabricate watch time, revenue or RPM', () => {
  const result = summarizeMetrics([row({ source: 'public_snapshot_v2' })], true, 25000);
  assert.equal(result.kpis.views, 100);
  assert.equal(result.kpis.revenueUsd, null);
  assert.equal(result.kpis.watchTimeMinutes, null);
  assert.equal(result.kpis.rpmVnd, null);
  assert.equal(result.estimated, true);
});
test('revenue permissions remove both totals and series; basic analytics have no money', () => {
  for (const result of [summarizeMetrics([row()], false, 25000), summarizeMetrics([row({ source: 'analytics_api_basic', revenueUsd: null })], true, 25000)]) {
    assert.equal(result.kpis.revenueVnd, null);
    assert.equal(result.series[0].revenueUsd, null);
    assert.equal(result.revenueDays, 0);
  }
});
test('RPM uses only revenue-covered days and average duration is view-weighted', () => {
  const result = summarizeMetrics([row(), row({ metricDate: '2026-12-11', source: 'analytics_api_basic', views: 900, avgViewDurationSec: 120, revenueUsd: null })], true, 25000);
  assert.equal(result.kpis.views, 1000);
  assert.equal(result.kpis.rpmVnd, 250000);
  assert.equal(result.kpis.avgViewDurationSec, 114);
  assert.equal(result.kpis.subscribersNet, -6);
  assert.equal(result.coverageDays, 2);
  assert.equal(result.revenueDays, 1);
});

test('missing calendar days stay null so charts do not join through gaps', () => {
  const series = fillMetricDays([{ metricDate: '2026-12-10', views: 0 }, { metricDate: '2026-12-12', views: 20 }], '2026-12-10', '2026-12-12');
  assert.deepEqual(series.map(r => r.views), [0, null, 20]);
});
