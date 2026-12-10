import { afterEach, describe, expect, it, vi } from 'vitest';
import { siteConfig } from '../../src/config/site.ts';
import {
  BASE_PATH,
  absoluteUrl,
  isExternalHref,
  normalizePagePath,
  stripBase,
  withBase,
} from '../../src/lib/url.ts';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

// 판 1.10.0(DECISIONS C247)부터 공개 사이트는 도메인 뿌리(https://songdocomputerpark-lang.github.io/)에 있다 — 보통 실행의 base는 ''.
describe('사이트 안 주소 도우미(src/lib/url.ts) — 공개 사이트(도메인 뿌리)', () => {
  it('사이트 뿌리 주소는 base 끝에 /를 붙인 값이다', () => {
    expect(BASE_PATH).toBe(`${siteConfig.base}/`);
    expect(BASE_PATH).toBe('/');
  });

  it('페이지 경로에 끝 /를 붙인다(앞의 /는 있어도 없어도 된다)', () => {
    expect(withBase('')).toBe('/');
    expect(withBase('/')).toBe('/');
    expect(withBase('start/student/')).toBe('/start/student/');
    expect(withBase('/start/student')).toBe('/start/student/');
    expect(withBase('./glossary')).toBe('/glossary/');
  });

  it('?검색어와 #위치는 그대로 뒤에 붙인다', () => {
    expect(withBase('search/?q=픽셀')).toBe('/search/?q=픽셀');
    expect(withBase('credits#credits-third-party')).toBe('/credits/#credits-third-party');
  });

  it('파일 이름에는 끝에 /를 붙이지 않는다', () => {
    expect(withBase('fonts/pretendard/pretendardvariable-dynamic-subset.css')).toBe('/fonts/pretendard/pretendardvariable-dynamic-subset.css');
    expect(withBase('/images/site/favicon.svg')).toBe('/images/site/favicon.svg');
    expect(withBase('pagefind/')).toBe('/pagefind/');
  });

  it('사이트 밖 주소와 #으로 시작하는 주소는 바꾸지 않는다', () => {
    expect(withBase(siteConfig.repositoryUrl)).toBe(siteConfig.repositoryUrl);
    expect(withBase('#main-content')).toBe('#main-content');
    expect(isExternalHref('https://github.com/')).toBe(true);
    expect(isExternalHref('//cdn.example.com/a.js')).toBe(true);
    expect(isExternalHref('/start/')).toBe(false);
  });

  it('".."이 든 주소는 실수로 보고 오류를 낸다(base가 없으니 "이미 base가 붙은 주소"는 없다)', () => {
    expect(() => withBase('../start/')).toThrow(/".."/u);
    // 옛 하위 경로 이름도 이제는 사이트 안의 보통 경로다(옛 주소는 404 쪽이 새 주소로 넘긴다 — src/pages/404.astro)
    expect(withBase('ai-physical-computing/')).toBe('/ai-physical-computing/');
  });

  it('base를 떼고(뗄 것이 없다), 비교할 수 있게 페이지 경로를 맞춘다', () => {
    expect(stripBase('/start/')).toBe('/start/');
    expect(stripBase('/')).toBe('/');
    expect(stripBase('start/')).toBe('/start/');
    expect(normalizePagePath('/start/index.html')).toBe('/start/');
    expect(normalizePagePath('/start')).toBe('/start/');
  });

  it('검색 엔진·공유 미리보기용 전체 주소를 만든다', () => {
    expect(absoluteUrl('credits/')).toBe('https://songdocomputerpark-lang.github.io/credits/');
    expect(absoluteUrl('')).toBe('https://songdocomputerpark-lang.github.io/');
  });
});

// 하위 경로로 빌드해도(APC_BASE=/이름 — 판 1.9.4까지의 공개 사이트가 이 모양) 부르는 코드는 그대로 돈다.
describe('사이트 안 주소 도우미 — 하위 경로로 빌드할 때(APC_BASE=/ai-physical-computing)', () => {
  async function loadWithBase(base: string) {
    vi.stubEnv('APC_BASE', base);
    vi.resetModules();
    return import('../../src/lib/url.ts');
  }

  it('페이지 경로에 base를 붙이고 끝에 /를 붙인다(?검색어·#위치는 뒤에, 파일 이름에는 끝 / 없음)', async () => {
    const url = await loadWithBase('/ai-physical-computing');
    expect(url.BASE_PATH).toBe('/ai-physical-computing/');
    expect(url.withBase('')).toBe('/ai-physical-computing/');
    expect(url.withBase('/')).toBe('/ai-physical-computing/');
    expect(url.withBase('start/student/')).toBe('/ai-physical-computing/start/student/');
    expect(url.withBase('/start/student')).toBe('/ai-physical-computing/start/student/');
    expect(url.withBase('./glossary')).toBe('/ai-physical-computing/glossary/');
    expect(url.withBase('search/?q=픽셀')).toBe('/ai-physical-computing/search/?q=픽셀');
    expect(url.withBase('credits#credits-third-party')).toBe('/ai-physical-computing/credits/#credits-third-party');
    expect(url.withBase('fonts/pretendard/pretendardvariable-dynamic-subset.css')).toBe(
      '/ai-physical-computing/fonts/pretendard/pretendardvariable-dynamic-subset.css',
    );
    expect(url.withBase('/images/site/favicon.svg')).toBe('/ai-physical-computing/images/site/favicon.svg');
    expect(url.withBase('pagefind/')).toBe('/ai-physical-computing/pagefind/');
  });

  it('이미 base가 붙은 주소나 ".."이 든 주소는 실수로 보고 오류를 낸다', async () => {
    const url = await loadWithBase('/ai-physical-computing');
    expect(() => url.withBase('/ai-physical-computing/start/')).toThrow(/이미 base/u);
    expect(() => url.withBase('ai-physical-computing')).toThrow(/이미 base/u);
    expect(() => url.withBase('../start/')).toThrow(/".."/u);
    // 이름이 base로 시작할 뿐인 다른 경로는 괜찮다.
    expect(url.withBase('ai-physical-computing-notes/')).toBe('/ai-physical-computing/ai-physical-computing-notes/');
  });

  it('base를 떼고, 비교할 수 있게 페이지 경로를 맞춘다', async () => {
    const url = await loadWithBase('/ai-physical-computing');
    expect(url.stripBase('/ai-physical-computing/start/')).toBe('/start/');
    expect(url.stripBase('/ai-physical-computing/')).toBe('/');
    expect(url.stripBase('/ai-physical-computing')).toBe('/');
    expect(url.normalizePagePath('/ai-physical-computing/start/index.html')).toBe('/start/');
    expect(url.normalizePagePath('/ai-physical-computing/start')).toBe('/start/');
  });

  it('전체 주소(대표 주소·공유 미리보기)는 이번 빌드의 base와 상관없이 공개 사이트 주소다', async () => {
    const url = await loadWithBase('/ai-physical-computing');
    expect(url.absoluteUrl('credits/')).toBe('https://songdocomputerpark-lang.github.io/credits/');
    expect(url.absoluteUrl(url.stripBase('/ai-physical-computing/learn/u1/1-1-1/'))).toBe(
      'https://songdocomputerpark-lang.github.io/learn/u1/1-1-1/',
    );
  });
});
