// 예전 주소에서 쓰던 기록 옮기기(판 1.11.0, DECISIONS C248) 브라우저 시험.
// 브라우저가 예전 주소(siteConfig.previousOrigin)와 새 주소(siteConfig.origin)를 진짜 두 출처로 보게 요청을 가로챈다.
//   예전 주소 → 저장소의 bridge/old-address/site/ 파일(없는 경로는 404.html을 404 응답으로 — GitHub Pages와 같다)
//   새 주소   → 이 시험의 사이트(baseURL — 미리 보기 서버)에서 받아 그대로 돌려준다(baseURL이 이미 새 주소면 가로채지 않는다)
// 가로챈 출처에 서비스 워커가 깔리지 않게 워커는 막는다.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';
import { encodePayload } from '../../bridge/old-address/site/bridge.js';
import { siteConfig } from '../../src/config/site.ts';
import { PROGRESS_STORAGE_NAME } from '../../src/lib/progress.ts';
import { storageKey } from '../../src/lib/storage.ts';

test.use({ serviceWorkers: 'block' });

const BRIDGE_DIR = path.resolve('bridge/old-address/site');
const OLD = siteConfig.previousOrigin;
const NEW = siteConfig.origin;
/** 예전 주소에서 저장 공간을 채우려고 여는 빈 쪽(다리가 돌지 않는다) */
const SEED_PATH = '/__seed__/';

const CODE_KEY = storageKey('editor:vision:code');
const PROGRESS_KEY = storageKey(PROGRESS_STORAGE_NAME);
const CAMERA_KEY = storageKey('vision:camera');
const SENT_KEY = storageKey('moved:sent');

function bridgeFile(name: string): Buffer {
  return readFileSync(path.join(BRIDGE_DIR, name));
}

async function serveOldSite(route: Route): Promise<void> {
  const { pathname } = new URL(route.request().url());
  if (pathname === SEED_PATH) {
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>seed</title>' });
    return;
  }
  const files: Record<string, [string, string]> = {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/bridge.js': ['bridge.js', 'text/javascript; charset=utf-8'],
    '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  };
  const found = files[pathname];
  if (found) {
    await route.fulfill({ status: 200, contentType: found[1], body: bridgeFile(found[0]) });
    return;
  }
  await route.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: bridgeFile('404.html') });
}

async function routeBothSites(context: BrowserContext, baseURL: string | undefined): Promise<void> {
  await context.route((url) => url.origin === OLD, serveOldSite);
  const site = new URL(baseURL ?? NEW);
  if (site.origin !== NEW) {
    await context.route(
      (url) => url.origin === NEW,
      async (route) => {
        const { pathname, search } = new URL(route.request().url());
        const response = await route.fetch({ url: `${site.origin}${pathname}${search}` });
        await route.fulfill({ response });
      },
    );
  }
}

async function seedOldSite(page: Page, items: Record<string, string>): Promise<void> {
  await page.goto(`${OLD}${SEED_PATH}`);
  await page.evaluate((entries) => {
    for (const [key, value] of Object.entries(entries)) {
      localStorage.setItem(key, value);
    }
  }, items);
}

async function readStorage(page: Page, keys: readonly string[]): Promise<Record<string, string | null>> {
  return page.evaluate((names) => Object.fromEntries(names.map((name) => [name, localStorage.getItem(name)])), [...keys]);
}

test.describe('예전 주소의 기록 옮기기(C248)', () => {
  test('예전 링크로 들어오면 기록을 들고 새 주소의 같은 쪽으로 가고, 다음부터는 기록 없이 바로 간다', async ({ page, context, baseURL }) => {
    await routeBothSites(context, baseURL);
    await seedOldSite(page, {
      [CODE_KEY]: 'print("예전 코드")',
      [PROGRESS_KEY]: JSON.stringify({ version: 1, seen: ['u1/1-1-1'], done: ['u1/1-1-1'], last: null, lastLab: null }),
      [CAMERA_KEY]: 'old-device-id',
      'songdo-ox-quiz:score': '7',
    });

    const visited: string[] = [];
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) {
        visited.push(frame.url());
      }
    });
    await page.goto(`${OLD}/ai-physical-computing/learn/u1/1-1-1/?from=qr#check`);
    await page.waitForURL(`${NEW}/learn/u1/1-1-1/?from=qr#check`);
    expect(visited.some((url) => url.startsWith(`${NEW}/move/`))).toBe(true);

    const moved = await readStorage(page, [CODE_KEY, PROGRESS_KEY, CAMERA_KEY, 'songdo-ox-quiz:score']);
    expect(moved[CODE_KEY]).toBe('print("예전 코드")');
    expect(JSON.parse(moved[PROGRESS_KEY] ?? '{}').done).toContain('u1/1-1-1');
    expect(moved[CAMERA_KEY]).toBeNull();
    expect(moved['songdo-ox-quiz:score']).toBeNull();

    // 예전 주소의 기록은 그대로 남고, 보냈다는 표시가 생긴다.
    await page.goto(`${OLD}${SEED_PATH}`);
    const old = await readStorage(page, [CODE_KEY, SENT_KEY, 'songdo-ox-quiz:score']);
    expect(old[CODE_KEY]).toBe('print("예전 코드")');
    expect(old[SENT_KEY]).not.toBeNull();
    expect(old['songdo-ox-quiz:score']).toBe('7');

    visited.length = 0;
    await page.goto(`${OLD}/labs/?tab=1`);
    await page.waitForURL(`${NEW}/labs/?tab=1`);
    expect(visited.some((url) => url.startsWith(`${NEW}/move/`))).toBe(false);
  });

  test('기록이 없는 브라우저는 /move/를 거치지 않고 새 주소로 간다(판 1.9.4까지의 하위 경로 포함)', async ({ page, context, baseURL }) => {
    await routeBothSites(context, baseURL);
    await page.goto(`${OLD}/ai-physical-computing/`);
    await page.waitForURL(`${NEW}/`);
    await page.goto(`${OLD}/book/2-1-2/`);
    await page.waitForURL(`${NEW}/book/2-1-2/`);
  });

  test('[예전 주소에서 기록 가져오기]는 예전 주소에 들렀다가 기록을 들고 돌아와 결과를 보인다', async ({ page, context, baseURL }) => {
    await routeBothSites(context, baseURL);
    await seedOldSite(page, { [CODE_KEY]: 'print("가져올 코드")', [SENT_KEY]: 'already-sent' });

    await page.goto(`${NEW}/move/`);
    await expect(page.getByRole('heading', { level: 1, name: '예전 주소의 기록 옮기기' })).toBeVisible();
    const bring = page.locator('[data-move-bring]');
    await expect(bring).toHaveAttribute('href', `${OLD}/move/?bring-records=1`);
    await bring.click();
    await expect(page.locator('[data-move-status]')).toContainText('예전 주소의 기록을 옮겼어요');
    expect(page.url()).toBe(`${NEW}/move/`);
    expect((await readStorage(page, [CODE_KEY]))[CODE_KEY]).toBe('print("가져올 코드")');
  });

  test('예전 주소에서 넘어온 것이 아니면 주소에 담긴 기록을 넣지 않는다', async ({ page, context, baseURL }) => {
    await routeBothSites(context, baseURL);
    const planted = storageKey('editor:planted:code');
    const encoded = await encodePayload({ v: 1, to: '/', items: { [planted]: 'print("심은 코드")' }, left: 0 });
    await page.goto(`${NEW}/move/#apc-move=${encoded}`);
    await expect(page.locator('[data-move-status]')).toContainText('예전 주소에서 넘어온 기록이 아니어서 넣지 않았어요');
    expect(page.url()).toBe(`${NEW}/move/`);
    expect((await readStorage(page, [planted]))[planted]).toBeNull();
  });
});
