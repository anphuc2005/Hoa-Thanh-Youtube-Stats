import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveYouTubeChannels, fetchLatestVideosForChannel } from '../src/services/youtube-data.ts';

test('adding a public channel resolves totals with API key and no OAuth token', async t => {
  const oldKey = process.env.YOUTUBE_API_KEY;
  process.env.YOUTUBE_API_KEY = 'test-key';
  t.after(() => { if (oldKey === undefined) delete process.env.YOUTUBE_API_KEY; else process.env.YOUTUBE_API_KEY = oldKey; });
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = new URL(input);
    assert.equal(url.searchParams.get('key'), 'test-key');
    assert.equal(init.headers, undefined);
    return Response.json({ items: [{ id: 'UCpublic', snippet: { title: 'Public channel' }, statistics: { viewCount: '123456', videoCount: '9', subscriberCount: '1200', hiddenSubscriberCount: false } }] });
  });
  const { resolved } = await resolveYouTubeChannels([{ type: 'id', value: 'UCpublic', raw: 'UCpublic' }]);
  assert.equal(resolved[0].totalViews, 123456);
  assert.equal(resolved[0].subscriberCount, 1200);
  assert.equal(resolved[0].videoCount, 9);
  assert.equal(resolved[0].subscriberCountHidden, false);
});

test('missing subscriber count is marked unavailable instead of a measured zero', async t => {
  const oldKey = process.env.YOUTUBE_API_KEY;
  process.env.YOUTUBE_API_KEY = 'test-key';
  t.after(() => { if (oldKey === undefined) delete process.env.YOUTUBE_API_KEY; else process.env.YOUTUBE_API_KEY = oldKey; });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ items: [{ id: 'UCpublic', statistics: { viewCount: '100', videoCount: '1', hiddenSubscriberCount: true } }] }));
  const { resolved } = await resolveYouTubeChannels([{ type: 'id', value: 'UCpublic', raw: 'UCpublic' }]);
  assert.equal(resolved[0].subscriberCountHidden, true);
});

test('failed video sync is surfaced so adding a channel can report a warning', async t => {
  const oldKey = process.env.YOUTUBE_API_KEY;
  process.env.YOUTUBE_API_KEY = 'test-key';
  t.after(() => { if (oldKey === undefined) delete process.env.YOUTUBE_API_KEY; else process.env.YOUTUBE_API_KEY = oldKey; });
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 403 }));
  await assert.rejects(fetchLatestVideosForChannel('UUuploads', 'UCpublic'));
});
