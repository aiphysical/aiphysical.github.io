// 도메인 뿌리에 있는 공개 사이트(판 1.10.0 — DECISIONS C247). 서비스 워커 범위가 /라서 같은 계정의 다른 GitHub Pages 프로젝트 사이트
// (/다른-저장소/…)도 범위·같은 출처다. 설정의 topLevel(빌드 결과 폴더 바로 아래 이름)으로 시작하는 주소만 맡고 나머지는 건드리지 않는지 본다.
// 맡지 않는다 = fetch 처리기가 respondWith를 부르지 않는다(브라우저가 그대로 네트워크에서 받는다) — 시험 도구의 request()가 null이다.
import { describe, expect, it } from 'vitest';
import { BASE_PATH } from '../../../src/lib/url.ts';
import { ORIGIN, SITE, startServiceWorker } from './helpers/sw-sandbox.ts';

/** 빌드 결과 맨 위 이름 보기(실제 목록은 scripts/build-sw.mjs가 dist/를 읽어 만든다) */
const TOP_LEVEL = ['404.html', '_astro', 'fonts', 'images', 'index.html', 'labs', 'learn', 'pagefind', 'vendor'];

/** 같은 계정의 다른 GitHub Pages 프로젝트 사이트 주소(2026-12-10 실제로 켜져 있는 것 가운데 둘) */
const OTHER_SITES = [`${ORIGIN}/songdo-ox-quiz/`, `${ORIGIN}/songdo-ox-quiz/app.js`, `${ORIGIN}/songdo-campus-tour/images/map.png`];

describe('도메인 뿌리 사이트의 서비스 워커는 이 사이트 주소만 맡는다(판 1.10.0 — C247)', () => {
  it('설정에 topLevel이 있으면 같은 출처의 다른 사이트 쪽·파일은 맡지 않는다', () => {
    const sandbox = startServiceWorker({ topLevel: TOP_LEVEL });
    for (const url of OTHER_SITES) {
      expect(sandbox.request(url), url).toBeNull();
    }
    // 이 사이트에 없는 맨 위 이름(옛 하위 경로 포함 — 그 주소는 404 쪽이 새 주소로 넘긴다)도 맡지 않는다
    expect(sandbox.request(new URL('ai-physical-computing/learn/u1/1-1-1/', SITE).href)).toBeNull();
  });

  it('이 사이트의 홈·쪽·자산·검색 파일은 그대로 맡는다', () => {
    const sandbox = startServiceWorker({ topLevel: TOP_LEVEL });
    for (const path of ['', 'index.html', 'learn/u1/1-1-1/', 'labs/vision/?example=f001', '_astro/url.abc123.js', 'fonts/a.woff2', 'pagefind/pagefind.js', 'images/a.webp']) {
      const url = new URL(path, SITE).href;
      expect(sandbox.request(url), url).not.toBeNull();
    }
  });

  it.runIf(BASE_PATH === '/')('topLevel이 없으면(전과 같은 설정) 뿌리 범위의 다른 사이트 쪽까지 맡았다 — 이 칸이 있어야 하는 까닭', () => {
    const sandbox = startServiceWorker();
    expect(sandbox.config).not.toHaveProperty('topLevel');
    expect(sandbox.request(`${ORIGIN}/songdo-ox-quiz/`)).not.toBeNull();
  });
});
