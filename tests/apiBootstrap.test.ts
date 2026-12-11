import test from 'node:test';
import assert from 'node:assert/strict';
import type { WorkspaceSnapshot } from '../shared/types.ts';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    }
  };
}

function makeSnapshot(markerTitle: string): WorkspaceSnapshot {
  return {
    lists: [{ id: 'list_1', name: 'Trabalho', color: '#2563eb', position: 0 }],
    kanbanColumns: [{ id: 'col_1', name: 'A Fazer', color: '#475569', position: 0, showInTracking: true }],
    items: [
      {
        id: 'item_1',
        title: markerTitle,
        description: '',
        isProject: false,
        completed: false,
        starred: false,
        reminderEnabled: false,
        reminderAt: '',
        listId: 'list_1',
        kanbanColumnId: 'col_1',
        kanbanPosition: 0,
        checklists: [],
        comments: [],
        createdAt: '2026-12-10T10:00:00.000Z'
      }
    ],
    events: []
  };
}

test('api.bootstrap retries transient failure, disables HTTP cache, and connects to D1', async () => {
  (globalThis as unknown as { localStorage: ReturnType<typeof createMemoryStorage> }).localStorage = createMemoryStorage();
  const seenInits: Array<RequestInit | undefined> = [];
  let calls = 0;

  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    seenInits.push(init);
    calls += 1;
    if (calls === 1) {
      return new Response('temporary error', { status: 503 });
    }
    return new Response(JSON.stringify(makeSnapshot('From D1 after retry')), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }) as typeof fetch;

  const { api, getBackendMode } = await import(`../src/services/api.ts?case=retry-${Date.now()}`);
  const snapshot = await api.bootstrap();

  assert.equal(calls, 2);
  assert.equal(getBackendMode(), 'd1');
  assert.equal(snapshot.items[0]?.title, 'From D1 after retry');
  assert.equal(seenInits[0]?.cache, 'no-store');
  assert.equal(seenInits[0]?.redirect, 'manual');
});

test('api.bootstrap falls back to local after retries fail and recovers to D1 on subsequent bootstrap', async () => {
  (globalThis as unknown as { localStorage: ReturnType<typeof createMemoryStorage> }).localStorage = createMemoryStorage();
  let shouldSucceed = false;

  globalThis.fetch = (async () => {
    if (!shouldSucceed) {
      throw new Error('Network unreachable');
    }
    return new Response(JSON.stringify(makeSnapshot('Recovered D1')), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }) as typeof fetch;

  const { api, getBackendMode, getLastBootstrapError } = await import(`../src/services/api.ts?case=recover-${Date.now()}`);

  const localSnap = await api.bootstrap();
  assert.equal(getBackendMode(), 'local');
  assert.ok(localSnap.items.length > 0);
  assert.match(getLastBootstrapError() || '', /Network unreachable/);

  shouldSucceed = true;
  const d1Snap = await api.bootstrap();
  assert.equal(getBackendMode(), 'd1');
  assert.equal(getLastBootstrapError(), null);
  assert.equal(d1Snap.items[0]?.title, 'Recovered D1');
});

test('api.bootstrap detects Cloudflare Access opaqueredirect without retrying and clears flag once authenticated', async () => {
  (globalThis as unknown as { localStorage: ReturnType<typeof createMemoryStorage> }).localStorage = createMemoryStorage();
  let calls = 0;
  let authed = false;

  globalThis.fetch = (async () => {
    calls += 1;
    if (!authed) {
      return {
        type: 'opaqueredirect',
        ok: false,
        status: 0,
        json: async () => ({})
      } as unknown as Response;
    }
    return new Response(JSON.stringify(makeSnapshot('Authenticated D1')), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }) as typeof fetch;

  const { api, getBackendMode, isBootstrapAuthRequired } = await import(`../src/services/api.ts?case=access-${Date.now()}`);

  await api.bootstrap();
  assert.equal(calls, 1);
  assert.equal(getBackendMode(), 'local');
  assert.equal(isBootstrapAuthRequired(), true);

  authed = true;
  const d1Snap = await api.bootstrap();
  assert.equal(getBackendMode(), 'd1');
  assert.equal(isBootstrapAuthRequired(), false);
  assert.equal(d1Snap.items[0]?.title, 'Authenticated D1');
});
