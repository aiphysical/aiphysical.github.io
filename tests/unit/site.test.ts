import { describe, expect, it } from 'vitest';
import packageJson from '../../package.json' with { type: 'json' };
import astroConfig from '../../astro.config.mjs';
import { resolveBuildSettings, siteConfig } from '../../src/config/site.ts';

describe('사이트 설정 한 곳(src/config/site.ts)', () => {
  it('사이트 이름이 "AI 피지컬 컴퓨팅 오픈랩"이다', () => {
    expect(siteConfig.name).toBe('AI 피지컬 컴퓨팅 오픈랩');
  });

  it('GitHub Pages 사용자 사이트 주소(도메인 뿌리 — base 없음)가 맞다(판 1.10.0 C247, 새 계정 판 1.11.0 C248)', () => {
    expect(siteConfig.origin).toBe('https://aiphysical.github.io');
    expect(siteConfig.previousOrigin).toBe('https://songdocomputerpark-lang.github.io');
    expect(siteConfig.base).toBe('');
    expect(siteConfig.publicBase).toBe('');
    expect(siteConfig.repositoryUrl).toBe('https://github.com/aiphysical/aiphysical.github.io');
  });

  it('판 1.9.4까지의 옛 하위 경로를 기억한다 — 옛 링크를 새 주소로 넘기는 데 쓴다(404 쪽·옛 주소 정리용 서비스 워커)', () => {
    expect(siteConfig.legacyBase).toBe('/ai-physical-computing');
    expect(siteConfig.legacyBase).not.toBe(siteConfig.publicBase);
    // 사용자 사이트 저장소 이름 = 도메인(계정 이름 + .github.io) — 이름이 다르면 GitHub Pages가 하위 경로를 붙인다
    expect(siteConfig.repositoryUrl.endsWith(`/${new URL(siteConfig.origin).hostname}`)).toBe(true);
  });

  it('astro.config.mjs가 site.ts의 도메인·base를 그대로 쓰고 끝 슬래시를 항상 붙인다', () => {
    expect(astroConfig.site).toBe(siteConfig.origin);
    // site.ts는 사이트 뿌리를 ''로, Astro는 '/'로 적는다(APC_BASE=/ — 오프라인 배포판).
    expect(astroConfig.base).toBe(siteConfig.base === '' ? '/' : siteConfig.base);
    expect(astroConfig.trailingSlash).toBe('always');
  });

  it('astro.config.mjs가 빌드 결과 폴더(APC_OUT_DIR)와 브라우저용 base(__APC_BASE__)를 site.ts에서 받는다', () => {
    expect(astroConfig.outDir).toBe(resolveBuildSettings().outDir);
    expect(astroConfig.vite?.define?.__APC_BASE__).toBe(JSON.stringify(siteConfig.base));
  });

  it('버전은 package.json에서 가져온다', () => {
    expect(siteConfig.version).toBe(packageJson.version);
  });
});
