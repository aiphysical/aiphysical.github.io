// 서비스 워커 만들기(scripts/build-sw.mjs)와 원본(src/sw/sw.js)의 약속 검사 — P2-05, PD-11.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  buildConfig,
  checkPrecacheBudget,
  legacyDirName,
  renderLegacyServiceWorker,
  renderServiceWorker,
  shellAssetsFromHtml,
  siteTopLevel,
} from '../../../scripts/build-sw.mjs';
import { siteConfig } from '../../../src/config/site.ts';
import {
  CACHE_PREFIX,
  PRECACHE_BUDGET_BYTES,
  PRECACHE_MAX_FILE_BYTES,
  SW_CONFIG_PLACEHOLDER,
  SW_MESSAGE,
  pyodideCacheName,
} from '../../../src/lab/loader/constants.ts';
import { PYODIDE_FALLBACK_FILES, PYODIDE_OFFLINE_FILES, PYODIDE_VERSION } from '../../../src/lab/loader/pyodide-files.ts';
import { BASE_PATH } from '../../../src/lib/url.ts';

const rootDir = path.resolve(import.meta.dirname, '..', '..', '..');
const swSource = fs.readFileSync(path.join(rootDir, 'src', 'sw', 'sw.js'), 'utf8');

const SAMPLE_HTML = `<!doctype html><html><head>
<link rel="stylesheet" href="${BASE_PATH}_astro/index.ABC123.css" />
<link rel="stylesheet" href="${BASE_PATH}fonts/pretendard/pretendardvariable-dynamic-subset.css" />
<script type="module" src="${BASE_PATH}_astro/header.DEF456.js"></script>
<link rel="modulepreload" href="${BASE_PATH}_astro/shared.GHI789.js" />
<link rel="icon" href="${BASE_PATH}favicon.svg" />
</head><body>
<a href="${BASE_PATH}start/">시작하기</a>
<img src="${BASE_PATH}images/site/flow.svg" alt="" />
<script src="https://example.test/outside.js"></script>
</body></html>`;

describe('셸 고르기(shellAssetsFromHtml)', () => {
  it('홈 페이지가 받는 같은 사이트 CSS·JS·글꼴 규칙·아이콘을 고른다', () => {
    expect(shellAssetsFromHtml(SAMPLE_HTML, BASE_PATH)).toEqual([
      '_astro/header.DEF456.js',
      '_astro/index.ABC123.css',
      '_astro/shared.GHI789.js',
      'favicon.svg',
      'fonts/pretendard/pretendardvariable-dynamic-subset.css',
    ]);
  });

  it('사이트 밖 주소·그림·페이지 링크는 넣지 않는다', () => {
    const shell = shellAssetsFromHtml(SAMPLE_HTML, BASE_PATH);
    expect(shell.some((file) => file.includes('outside'))).toBe(false);
    expect(shell.some((file) => file.includes('images/site/flow'))).toBe(false);
    expect(shell.some((file) => file === 'start/')).toBe(false);
  });

  it('글꼴 조각(woff2)은 넣지 않는다 — PD-11 "셸만"(런타임 캐시가 맡는다)', () => {
    const html = `<link rel="preload" as="font" href="${BASE_PATH}fonts/pretendard/woff2/x.woff2" />`;
    expect(shellAssetsFromHtml(html, BASE_PATH)).toEqual([]);
  });

  it('검색어가 붙어 있어도 파일 이름만 남긴다', () => {
    expect(shellAssetsFromHtml(`<link rel="stylesheet" href="${BASE_PATH}_astro/a.css?v=1" />`, BASE_PATH)).toEqual(['_astro/a.css']);
  });
});

describe('사전 캐시 예산(PD-11: 셸만, 수백 KB)', () => {
  it('예산 안이면 문제가 없다', () => {
    const { problems, total } = checkPrecacheBudget([
      { url: '/a.css', size: 40_000 },
      { url: '/b.js', size: 120_000 },
    ]);
    expect(problems).toEqual([]);
    expect(total).toBe(160_000);
  });

  it('큰 파일 하나(실습실 청크 407KB 같은 것)가 들어오면 막는다', () => {
    const { problems } = checkPrecacheBudget([{ url: '/lab.js', size: 407 * 1024 }]);
    expect(problems.join(' ')).toContain('파일 하나 상한');
  });

  it('전체 예산을 넘으면 막는다', () => {
    const many = Array.from({ length: 10 }, (_, index) => ({ url: `/${index}.js`, size: 150_000 }));
    const { problems } = checkPrecacheBudget(many);
    expect(problems.join(' ')).toContain('사전 캐시 전체');
  });

  it('상한 값이 PD-11 범위(수백 KB)를 벗어나지 않는다', () => {
    expect(PRECACHE_BUDGET_BYTES).toBeLessThanOrEqual(1024 * 1024);
    expect(PRECACHE_MAX_FILE_BYTES).toBeLessThan(PRECACHE_BUDGET_BYTES);
  });
});

describe('서비스 워커 설정 새기기', () => {
  const config = buildConfig([{ url: `${BASE_PATH}_astro/a.css`, revision: null }]);

  it('캐시 이름·Pyodide 표·메시지 이름이 한 곳(constants.ts)에서 온다', () => {
    expect(config.cachePrefix).toBe(CACHE_PREFIX);
    expect(config.pyodide.cacheName).toBe(pyodideCacheName(PYODIDE_VERSION));
    expect(Object.keys(config.pyodide.sizes)).toHaveLength(PYODIDE_FALLBACK_FILES.length);
    // 서비스 워커가 받은 파이썬 엔진 파일을 크기뿐 아니라 SHA-256으로도 대조한다(빌드 스크립트와 같은 표, 2026-09-17 검토 반영).
    expect(config.pyodide.hashes).toEqual(Object.fromEntries(PYODIDE_FALLBACK_FILES.map((file) => [file.name, file.sha256])));
    for (const hash of Object.values(config.pyodide.hashes as Record<string, string>)) {
      expect(hash).toMatch(/^[0-9a-f]{64}$/u);
    }
    expect(swSource).toContain("reason: 'hash'");
    expect(config.messages).toEqual({ ...SW_MESSAGE });
    expect(config.base).toBe(BASE_PATH);
    // 용량 정리 때 코어 파일은 마지막까지 남긴다.
    expect(config.pyodide.keepPaths).toHaveLength(5);
  });

  it('설정이 바뀌면 판 번호(buildId)가 바뀐다 — 브라우저가 새 서비스 워커를 알아챈다', () => {
    const other = buildConfig([{ url: `${BASE_PATH}_astro/b.css`, revision: null }]);
    expect(config.buildId).not.toBe(other.buildId);
    expect(config.buildId).toHaveLength(12);
  });

  it('설정 대입문만 JSON으로 바꾼다(머리말 설명은 그대로 둔다)', () => {
    const output = renderServiceWorker(swSource, config);
    expect(output).not.toContain(`const CONFIG = ${SW_CONFIG_PLACEHOLDER};`);
    const line = (output as string).split('\n').find((text: string) => text.startsWith('const CONFIG = '))!;
    const json = line.replace('const CONFIG = ', '').replace(/;$/u, '');
    expect(JSON.parse(json).buildId).toBe(config.buildId);
    // 머리말 설명에 남은 글자는 코드가 아니므로 그대로 둔다.
    expect(output).toContain(SW_CONFIG_PLACEHOLDER);
  });

  it('설정 대입문이 없으면 오류로 알린다', () => {
    expect(() => renderServiceWorker('const CONFIG = {};', config)).toThrow(/줄이 없어요/u);
  });
});

describe('서비스 워커 원본(src/sw/sw.js)', () => {
  it('설정 자리를 갖고 있다', () => {
    expect(swSource).toContain(SW_CONFIG_PLACEHOLDER);
  });

  it('메시지 이름을 직접 적지 않고 설정에서 읽는다(두 곳에 같은 글자를 두지 않으려고)', () => {
    for (const name of Object.values(SW_MESSAGE)) {
      expect(swSource.includes(`'${name}'`), `${name}을(를) sw.js에 직접 적었어요`).toBe(false);
    }
    for (const key of Object.keys(SW_MESSAGE)) {
      expect(swSource, `MESSAGE.${key}을(를) 쓰지 않아요`).toContain(`MESSAGE.${key}`);
    }
  });

  it('GET이 아닌 요청과 다른 사이트 요청은 건드리지 않는다', () => {
    expect(swSource).toContain("request.method !== 'GET'");
    expect(swSource).toContain('url.origin !== self.location.origin');
  });

  it('캐시에 넣을 때 압축 머리말을 지운다(다시 풀다 깨지지 않게)', () => {
    expect(swSource).toContain("lower === 'content-encoding'");
  });

  it('다른 사이트(jsDelivr) 응답의 Content-Length를 전체 크기로 믿지 않는다(압축된 크기라서)', () => {
    expect(swSource).toContain('url.startsWith(self.location.origin)');
  });
});

describe('오프라인 배포판 설정(build-sw --offline — PLAN §5.6, P6-07)', () => {
  const precache = [{ url: `${BASE_PATH}_astro/a.css`, revision: null }];

  it('보통 설정에는 offline 칸이 없다 — 온라인 sw.js의 설정·판 번호가 전과 같다', () => {
    const online = buildConfig(precache);
    expect(online).not.toHaveProperty('offline');
    expect(buildConfig(precache, {})).toEqual(online);
    expect(buildConfig(precache, { offline: false })).toEqual(online);
    expect(Object.keys(online.pyodide.sizes)).toEqual(PYODIDE_FALLBACK_FILES.map((file) => file.name));
  });

  it('오프라인 설정에는 offline: true와 오프라인 표(예비본 7개 + 오프라인판에서만 더 넣는 휠)의 크기·SHA-256이 들어간다', () => {
    const online = buildConfig(precache);
    const offline = buildConfig(precache, { offline: true });
    expect(offline).toHaveProperty('offline', true);
    expect(Object.keys(offline.pyodide.sizes)).toEqual(PYODIDE_OFFLINE_FILES.map((file) => file.name));
    expect(offline.pyodide.hashes).toEqual(Object.fromEntries(PYODIDE_OFFLINE_FILES.map((file) => [file.name, file.sha256])));
    expect(offline.pyodide.keepPaths).toEqual(online.pyodide.keepPaths);
    expect(offline.buildId).not.toBe(online.buildId);
    const rendered = renderServiceWorker(swSource, offline) as string;
    expect(rendered).toContain('"offline":true');
  });

  it('서비스 워커는 offline 설정이면 Pyodide를 같은 사이트에서만 받고(CDN으로 바꾸지 않음), 서버가 꺼졌다고 알린다', () => {
    expect(swSource).toContain('const OFFLINE = CONFIG.offline === true;');
    expect(swSource).toMatch(/const first = OFFLINE \|\| info\.from === 'site'/u);
    expect(swSource).toContain('const second = OFFLINE ? null :');
    expect(swSource).toContain('if (!outcome.ok && second)');
    expect(swSource).toContain('if (!outcome.ok && !OFFLINE)');
    expect(swSource).toContain('이 컴퓨터의 작은 서버가 꺼져 있어요');
  });

  it('연결이 없을 때 한 번도 안 연 쪽은 홈이 아니라 안내 쪽(홈으로 가는 링크)이고, 홈 주소일 때만 받아 둔 홈을 준다(2026-09-26 Phase 6 사용성 검토 지적 3)', () => {
    expect(swSource).toMatch(/if \(isHomePath\(new URL\(request\.url\)\.pathname\)\) \{/u);
    expect(swSource).not.toMatch(/return home \|\| offlinePage\(\)/u);
    expect(swSource).toContain('홈으로 가기');
    // isHomePath만 떼어 BASE를 넣어 돌려 본다(서비스 워커 파일은 모듈이 아니라 혼자 도는 코드라 함수 글자를 꺼내 쓴다)
    const source = /function isHomePath\(pathname\) \{[\s\S]*?\n\}/u.exec(swSource)?.[0];
    expect(source).toBeTruthy();
    const make = (base: string) =>
      new Function('BASE', 'self', `${source}\nreturn isHomePath;`)(base, { location: { href: `https://example.test${base}sw.js` } }) as (path: string) => boolean;
    const online = make('/ai-physical-computing/');
    expect(online('/ai-physical-computing/')).toBe(true);
    expect(online('/ai-physical-computing')).toBe(true);
    expect(online('/ai-physical-computing/index.html')).toBe(true);
    expect(online('/ai-physical-computing/learn/u2/2-1-1/')).toBe(false);
    expect(online('/ai-physical-computing/labs/esp32/')).toBe(false);
    const offline = make('/');
    expect(offline('/')).toBe(true);
    expect(offline('/index.html')).toBe(true);
    expect(offline('/learn/u2/2-1-1/')).toBe(false);
  });
});


describe('도메인 뿌리에 있는 공개 사이트(판 1.10.0 — DECISIONS C247)', () => {
  it('siteTopLevel: 맨 위 이름을 글자 차례로 한 번씩 늘어놓고, 옛 경로 폴더·서비스 워커 파일·빈 이름은 뺀다', () => {
    expect(siteTopLevel(['learn', 'sw.js', '_astro', 'ai-physical-computing', 'index.html', 'learn', ''], '/ai-physical-computing')).toEqual([
      '_astro',
      'index.html',
      'learn',
    ]);
    // 다시 만들어도(이미 sw.js·정리용 워커 폴더가 있는 dist) 같은 목록 = 같은 판 번호
    expect(siteTopLevel(['learn', '_astro', 'index.html'], '/ai-physical-computing')).toEqual(siteTopLevel(['index.html', 'sw.js', 'ai-physical-computing', '_astro', 'learn']));
  });

  it('legacyDirName: 옛 하위 경로의 앞뒤 /를 뗀 폴더 이름(없으면 빈 글자)', () => {
    expect(legacyDirName('/ai-physical-computing')).toBe('ai-physical-computing');
    expect(legacyDirName('/ai-physical-computing/')).toBe('ai-physical-computing');
    expect(legacyDirName('')).toBe('');
    expect(legacyDirName(siteConfig.legacyBase)).toBe('ai-physical-computing');
  });

  it('buildConfig: topLevel은 줄 때만 설정에 넣고(하위 경로 빌드·오프라인판 설정은 전과 같다), 그 목록도 판 번호에 들어간다', () => {
    const plain = buildConfig([{ url: BASE_PATH, revision: 'a' }]) as Record<string, unknown>;
    expect(plain).not.toHaveProperty('topLevel');
    const rooted = buildConfig([{ url: BASE_PATH, revision: 'a' }], { topLevel: ['_astro', 'learn'] }) as Record<string, unknown>;
    expect(rooted.topLevel).toEqual(['_astro', 'learn']);
    expect(rooted.buildId).not.toBe(plain.buildId);
    expect((buildConfig([{ url: BASE_PATH, revision: 'a' }], { offline: true }) as Record<string, unknown>).topLevel).toBeUndefined();
  });

  it('옛 주소 정리용 워커: 설치하면 곧바로 활성화하고 활성화하면서 등록을 푼다 — 요청을 가로채지 않고 캐시를 건드리지 않는다', async () => {
    const code = renderLegacyServiceWorker('/ai-physical-computing');
    expect(code).toContain('/ai-physical-computing/');
    const listeners = new Map<string, (event: Record<string, unknown>) => void>();
    const calls: string[] = [];
    const waits: Promise<unknown>[] = [];
    const sandbox: Record<string, unknown> = {
      addEventListener: (type: string, listener: (event: Record<string, unknown>) => void) => listeners.set(type, listener),
      skipWaiting: () => {
        calls.push('skipWaiting');
        return Promise.resolve();
      },
      registration: {
        unregister: () => {
          calls.push('unregister');
          return Promise.resolve(true);
        },
      },
      // caches·fetch·clients는 일부러 두지 않는다 — 쓰면 ReferenceError로 시험이 실패한다
    };
    sandbox.self = sandbox;
    vm.runInNewContext(code, sandbox, { filename: 'legacy-sw.js' });
    expect([...listeners.keys()].sort()).toEqual(['activate', 'install']);
    listeners.get('install')?.({ waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
    listeners.get('activate')?.({ waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
    await Promise.all(waits);
    expect(calls).toEqual(['skipWaiting', 'unregister']);
  });

  it('서비스 워커는 topLevel이 있으면 그 이름으로 시작하는 주소만 다룬다(routeFor 맨 앞)', () => {
    expect(swSource).toMatch(/const TOP_LEVEL = Array\.isArray\(CONFIG\.topLevel\)/u);
    expect(swSource).toMatch(/if \(TOP_LEVEL && rest !== '' && !TOP_LEVEL\.has\(rest\.split\('\/'\)\[0\]\)\) \{\s*return null;/u);
  });
});
