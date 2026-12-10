/**
 * 예전 주소에서 쓰던 기록 옮기기(판 1.11.0, DECISIONS C248): 예전 주소의 다리(bridge/old-address/site/bridge.js)가 싸고
 * 새 주소의 받는 쪽(src/lib/move-records.ts)이 푸는 오가기, 넣는 규칙, 두 쪽 약속이 같은지 확인한다.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as bridge from '../../bridge/old-address/site/bridge.js';
import { siteConfig } from '../../src/config/site.ts';
import {
  BRING_RECORDS_PARAM,
  bringRecordsUrl,
  decodeMovePayload,
  describeMoveResult,
  importMovedRecords,
  isFromPreviousSite,
  MOVE_PAGE_PATH,
  MOVE_PAYLOAD_PARAM,
  MOVE_PAYLOAD_VERSION,
  NOT_MOVED_NAMES,
  safeTargetPath,
  type MovePayload,
} from '../../src/lib/move-records.ts';
import { emptyProgress, mergeProgress, PROGRESS_STORAGE_NAME, readProgress, sanitizeProgress } from '../../src/lib/progress.ts';
import { STORAGE_KEY_PREFIX, type KeyedStorageLike } from '../../src/lib/storage.ts';

/** 브라우저 localStorage와 같은 모양의 가짜 저장 공간 */
class MemoryStorage implements KeyedStorageLike {
  private readonly map = new Map<string, string>();
  constructor(entries: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(entries)) {
      this.map.set(key, value);
    }
  }
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  toObject(): Record<string, string> {
    return Object.fromEntries(this.map);
  }
}

const P = STORAGE_KEY_PREFIX;
const OLD_PROGRESS = JSON.stringify({
  version: 1,
  seen: ['u1/1-1-1', 'u1/1-1-2'],
  done: ['u1/1-1-1'],
  last: { id: 'u1/1-1-2', href: '/ai-physical-computing/learn/u1/1-1-2/', label: '1-1-2', title: '예전 차시', at: 100 },
  lastLab: null,
});

function oldSiteStorage(extra: Record<string, string> = {}): MemoryStorage {
  return new MemoryStorage({
    [`${P}progress:v1`]: OLD_PROGRESS,
    [`${P}editor:vision:code`]: 'print("예전 코드")',
    [`${P}editor:font-size`]: '18',
    [`${P}module:loading:prefetched`]: '1.10.0',
    [`${P}vision:camera`]: 'abcdef0123',
    [`${P}storage-test`]: 'x',
    'songdo-ox-quiz:score': '7',
    unrelated: 'other site',
    ...extra,
  });
}

function where(pathname: string, search = '', hash = '') {
  return { pathname, search, hash };
}

describe('다리와 받는 쪽의 약속', () => {
  it('주소·머리말·이름·판이 같다', () => {
    expect(bridge.NEW_ORIGIN).toBe(siteConfig.origin);
    expect(siteConfig.previousOrigin).toBe('https://songdocomputerpark-lang.github.io');
    expect(siteConfig.origin).not.toBe(siteConfig.previousOrigin);
    expect(bridge.KEY_PREFIX).toBe(STORAGE_KEY_PREFIX);
    expect(bridge.LEGACY_BASE).toBe(siteConfig.legacyBase);
    expect(bridge.PAYLOAD_PARAM).toBe(MOVE_PAYLOAD_PARAM);
    expect(bridge.PAYLOAD_VERSION).toBe(MOVE_PAYLOAD_VERSION);
    expect(bridge.BRING_PARAM).toBe(BRING_RECORDS_PARAM);
    expect(bridge.MOVE_PATH).toBe(MOVE_PAGE_PATH);
    expect(bridge.PROGRESS_NAME).toBe(PROGRESS_STORAGE_NAME);
    expect([...bridge.NOT_MOVED_NAMES]).toEqual([...NOT_MOVED_NAMES]);
  });

  it('다리의 index.html과 404.html은 같은 글이고, 출처만 보내며 새 주소를 가리킨다', () => {
    const index = readFileSync('bridge/old-address/site/index.html', 'utf8');
    const notFound = readFileSync('bridge/old-address/site/404.html', 'utf8');
    expect(index).toBe(notFound);
    expect(index).toContain('<meta name="referrer" content="origin" />');
    expect(index).toContain('<meta name="robots" content="noindex" />');
    expect(index).toContain("import { run } from '/bridge.js';");
    expect(index).toContain(`${siteConfig.origin}/`);
    expect(index).toContain(`var legacy = '${siteConfig.legacyBase}';`);
  });

  it('다리의 서비스 워커 두 개는 같은 글이고, 이 사이트 캐시만 지운 뒤 등록을 푼다', () => {
    const root = readFileSync('bridge/old-address/site/sw.js', 'utf8');
    const legacy = readFileSync('bridge/old-address/site/ai-physical-computing/sw.js', 'utf8');
    expect(legacy).toBe(root);
    expect(root).toContain("name.indexOf('apc-') === 0");
    expect(root).toContain('self.registration.unregister()');
    expect(root).not.toContain("addEventListener('fetch'");
    expect(root).not.toMatch(/localStorage\s*\./u);
  });
});

describe('다리: 경로와 기록 모으기', () => {
  it('판 1.9.4까지의 하위 경로를 떼고, 다른 이름은 그대로 둔다', () => {
    expect(bridge.mapPath('/ai-physical-computing/learn/u1/1-1-1/')).toBe('/learn/u1/1-1-1/');
    expect(bridge.mapPath('/ai-physical-computing/')).toBe('/');
    expect(bridge.mapPath('/ai-physical-computing')).toBe('/');
    expect(bridge.mapPath('/ai-physical-computing-notes/')).toBe('/ai-physical-computing-notes/');
    expect(bridge.mapPath('/learn/')).toBe('/learn/');
    expect(bridge.mapPath('')).toBe('/');
  });

  it('?bring-records만 떼고, 없으면 검색어 글자를 그대로 둔다', () => {
    expect(bridge.splitSearch('?q=%EC%B4%88%EC%9D%8C%ED%8C%8C')).toEqual({ search: '?q=%EC%B4%88%EC%9D%8C%ED%8C%8C', bring: false });
    expect(bridge.splitSearch('?bring-records=1')).toEqual({ search: '', bring: true });
    expect(bridge.splitSearch('?x=1&bring-records')).toEqual({ search: '?x=1', bring: true });
    expect(bridge.splitSearch('')).toEqual({ search: '', bring: false });
  });

  it('이 사이트 기록만 모으고, 다른 사이트 값과 옮기지 않는 이름은 뺀다', () => {
    const items = bridge.collectRecords(oldSiteStorage() as unknown as Storage);
    expect(Object.keys(items).sort()).toEqual([`${P}editor:font-size`, `${P}editor:vision:code`, `${P}progress:v1`]);
    expect(bridge.collectRecords(null)).toEqual({});
  });

  it('기록이 없으면 기록 없이 새 주소의 같은 쪽으로 넘긴다', async () => {
    const plan = await bridge.planMove(where('/ai-physical-computing/labs/vision/', '?a=1', '#run'), new MemoryStorage({ other: '1' }) as unknown as Storage);
    expect(plan).toEqual({ url: 'https://aiphysical.github.io/labs/vision/?a=1#run', sent: null, moved: 0, left: 0 });
  });
});

describe('싸고 풀기 오가기', () => {
  it('압축해 보낸 기록을 새 주소가 풀어 넣는다(있는 값은 두고, 진도는 합친다)', async () => {
    const old = oldSiteStorage();
    const plan = await bridge.planMove(where('/ai-physical-computing/learn/u1/1-1-2/', '?from=qr', '#check'), old as unknown as Storage);
    expect(plan.url.startsWith(`${siteConfig.origin}/move/#${MOVE_PAYLOAD_PARAM}=1z.`)).toBe(true);
    expect(plan.moved).toBe(3);
    expect(plan.left).toBe(0);
    expect(plan.sent).toBe(bridge.fingerprint(bridge.collectRecords(old as unknown as Storage)));

    const payload = await decodeMovePayload(new URL(plan.url).hash);
    expect(payload).not.toBeNull();
    expect(payload?.to).toBe('/learn/u1/1-1-2/?from=qr#check');
    expect([...(payload?.items.keys() ?? [])].sort()).toEqual([`${P}editor:font-size`, `${P}editor:vision:code`, `${P}progress:v1`]);

    const fresh = new MemoryStorage({
      [`${P}editor:font-size`]: '22',
      [`${P}progress:v1`]: JSON.stringify({
        version: 1,
        seen: ['u2/2-1-1'],
        done: [],
        last: { id: 'u2/2-1-1', href: '/learn/u2/2-1-1/', label: '2-1-1', title: '새 차시', at: 200 },
        lastLab: null,
      }),
    });
    const result = importMovedRecords(payload as MovePayload, fresh);
    expect(result).toEqual({ added: 1, merged: 1, kept: 1, ignored: 0, failed: 0, left: 0 });
    expect(fresh.getItem(`${P}editor:vision:code`)).toBe('print("예전 코드")');
    expect(fresh.getItem(`${P}editor:font-size`)).toBe('22');
    const progress = readProgress(fresh);
    expect(progress.seen).toEqual(['u1/1-1-1', 'u1/1-1-2', 'u2/2-1-1']);
    expect(progress.done).toEqual(['u1/1-1-1']);
    expect(progress.last?.id).toBe('u2/2-1-1');
  });

  it('압축이 없는 브라우저는 압축 없이 보내고, 풀 때도 압축 풀기가 없어도 된다', async () => {
    const plan = await bridge.planMove(where('/'), oldSiteStorage() as unknown as Storage, { Compression: null });
    expect(plan.url.startsWith(`${siteConfig.origin}/move/#${MOVE_PAYLOAD_PARAM}=1j.`)).toBe(true);
    const payload = await decodeMovePayload(new URL(plan.url).hash, null);
    expect(payload?.items.size).toBe(3);
    expect(payload?.to).toBe('/');
  });

  it('한 번 보낸 기록은 바뀌지 않았으면 다시 보내지 않고, ?bring-records면 다시 보낸다', async () => {
    const old = oldSiteStorage();
    const first = await bridge.planMove(where('/learn/'), old as unknown as Storage);
    old.setItem(`${P}${bridge.SENT_NAME}`, first.sent ?? '');
    const again = await bridge.planMove(where('/learn/'), old as unknown as Storage);
    expect(again).toEqual({ url: `${siteConfig.origin}/learn/`, sent: null, moved: 0, left: 0 });
    const bring = await bridge.planMove(where('/move/', '?bring-records=1'), old as unknown as Storage);
    expect(bring.sent).toBe(first.sent);
    const payload = await decodeMovePayload(new URL(bring.url).hash);
    expect(payload?.to).toBe('/move/');
    old.setItem(`${P}editor:vision:code`, 'print("바뀐 코드")');
    const changed = await bridge.planMove(where('/learn/'), old as unknown as Storage);
    expect(changed.sent).not.toBe(first.sent);
  });

  it('주소 길이 한도를 넘으면 큰 값부터 덜어 내고 진도는 남긴다', async () => {
    const old = oldSiteStorage({ [`${P}editor:big:code`]: 'x'.repeat(4000) });
    const plan = await bridge.planMove(where('/'), old as unknown as Storage, { Compression: null, maxUrlLength: 2000 });
    expect(plan.left).toBe(1);
    const payload = await decodeMovePayload(new URL(plan.url).hash, null);
    expect(payload?.items.has(`${P}progress:v1`)).toBe(true);
    expect(payload?.items.has(`${P}editor:big:code`)).toBe(false);
    expect(payload?.left).toBe(1);
  });

  it('run()은 기록을 보냈다는 표시를 남기고 location.replace로 넘긴다', async () => {
    const storage = oldSiteStorage();
    const replaced: string[] = [];
    const win = {
      location: { pathname: '/ai-physical-computing/', search: '', hash: '', replace: (url: string) => replaced.push(url) },
      localStorage: storage,
    };
    await bridge.run(win as unknown as Window);
    expect(replaced).toHaveLength(1);
    expect(replaced[0]?.startsWith(`${siteConfig.origin}/move/#`)).toBe(true);
    expect(storage.getItem(`${P}${bridge.SENT_NAME}`)).toBe(bridge.fingerprint(bridge.collectRecords(storage as unknown as Storage)));
    expect(storage.getItem('songdo-ox-quiz:score')).toBe('7');
  });
});

describe('받는 쪽 규칙', () => {
  function payloadOf(items: Record<string, string>, to = '/'): MovePayload {
    return { to, items: new Map(Object.entries(items)), left: 0 };
  }

  it('이 사이트 이름이 아니거나, 옮기지 않는 이름이거나, 너무 큰 값은 버린다', () => {
    const storage = new MemoryStorage();
    const result = importMovedRecords(
      payloadOf({
        'songdo-ox-quiz:score': '9',
        [`${P}vision:camera`]: 'id',
        [`${P}moved:sent`]: '1-0',
        [`${P}Bad Name`]: 'x',
        [`${P}editor:huge:code`]: 'x'.repeat(1_000_001),
        [`${P}ui:side-menu`]: 'closed',
      }),
      storage,
    );
    expect(result).toMatchObject({ added: 1, ignored: 5 });
    expect(storage.toObject()).toEqual({ [`${P}ui:side-menu`]: 'closed' });
  });

  it('저장 공간을 못 쓰면 넣을 값을 failed로 센다', () => {
    const result = importMovedRecords(payloadOf({ [`${P}ui:side-menu`]: 'closed' }), null);
    expect(result).toMatchObject({ added: 0, failed: 1 });
  });

  it('깨진 조각·다른 판·다른 이름은 풀지 않는다', async () => {
    expect(await decodeMovePayload('')).toBeNull();
    expect(await decodeMovePayload('#other=1j.e30')).toBeNull();
    expect(await decodeMovePayload(`#${MOVE_PAYLOAD_PARAM}=2j.e30`)).toBeNull();
    expect(await decodeMovePayload(`#${MOVE_PAYLOAD_PARAM}=1j.@@@`)).toBeNull();
    expect(await decodeMovePayload(`#${MOVE_PAYLOAD_PARAM}=1j.e30`)).toBeNull(); // {} — v·items 없음
    expect(await decodeMovePayload(`#${MOVE_PAYLOAD_PARAM}=1z.e30`)).toBeNull(); // 압축 글이 아님
  });

  it('넘겨 갈 곳은 이 사이트 안의 경로만 받는다', () => {
    expect(safeTargetPath('/learn/u1/1-1-1/?q=1#a')).toBe('/learn/u1/1-1-1/?q=1#a');
    for (const bad of ['//evil.example/x', 'https://evil.example/', '/\\evil.example', 'javascript:alert(1)', '', `/${'a'.repeat(2001)}`, '/a\nb', 42]) {
      expect(safeTargetPath(bad)).toBe('/');
    }
  });

  it('예전 주소에서 넘어온 때만 넣는다', () => {
    expect(isFromPreviousSite('https://songdocomputerpark-lang.github.io/')).toBe(true);
    expect(isFromPreviousSite('https://songdocomputerpark-lang.github.io/learn/')).toBe(true);
    expect(isFromPreviousSite('https://songdocomputerpark-lang.github.io.evil.example/')).toBe(false);
    expect(isFromPreviousSite('https://aiphysical.github.io/')).toBe(false);
    expect(isFromPreviousSite('')).toBe(false);
  });

  it('[예전 주소에서 기록 가져오기]는 예전 주소의 /move/로 가서 다시 보내 달라고 한다', () => {
    expect(bringRecordsUrl()).toBe('https://songdocomputerpark-lang.github.io/move/?bring-records=1');
    expect(bringRecordsUrl('//evil.example/')).toBe('https://songdocomputerpark-lang.github.io/?bring-records=1');
  });

  it('결과 한 줄', () => {
    expect(describeMoveResult({ added: 2, merged: 1, kept: 1, ignored: 0, failed: 0, left: 0 })).toBe(
      '예전 주소의 기록을 옮겼어요: 진도를 합쳤어요, 코드·설정 2개를 넣었어요, 이 주소에 이미 있던 1개는 그대로 뒀어요.',
    );
    expect(describeMoveResult({ added: 0, merged: 0, kept: 0, ignored: 0, failed: 1, left: 1 })).toContain('그대로 남아 있어요');
  });
});

describe('진도 합치기', () => {
  it('열어 본·끝낸 차시는 합집합, 마지막 차시는 나중 것, 예전 주소의 옛 하위 경로는 지금 경로로', () => {
    const earlier = sanitizeProgress(JSON.parse(OLD_PROGRESS) as unknown);
    expect(earlier.last?.href).toBe('/learn/u1/1-1-2/');
    const current = sanitizeProgress({ version: 1, seen: ['u1/1-1-1', 'u3/3-1-1'], done: ['u3/3-1-1'], last: null, lastLab: null });
    const merged = mergeProgress(earlier, current);
    expect(merged.seen).toEqual(['u1/1-1-2', 'u1/1-1-1', 'u3/3-1-1']);
    expect(merged.done).toEqual(['u1/1-1-1', 'u3/3-1-1']);
    expect(merged.last?.id).toBe('u1/1-1-2');
    expect(mergeProgress(emptyProgress(), emptyProgress())).toEqual(emptyProgress());
  });
});
