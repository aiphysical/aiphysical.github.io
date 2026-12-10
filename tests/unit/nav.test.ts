import { describe, expect, it } from 'vitest';
import {
  findPageByPath,
  flattenPages,
  getLearnUnit,
  getPage,
  headerNav,
  isCurrentPage,
  isInSection,
  learnUnits,
  navTrail,
  siteMap,
} from '../../src/config/nav.ts';

/** PLAN §2.1 사이트 지도의 주소(대단원 제외). Phase 4 통합(2026-09-24)에서 대시보드(통신 실습실 아래)와 4단원 통합 실습실을, 판 1.5.0에서 키트 장치 도감(ESP32 실습실 아래)을 더했다 */
const PLAN_PATHS = [
  '/',
  '/book/',
  '/start/',
  '/start/student/',
  '/start/board/',
  '/start/parts/',
  '/start/teacher/',
  '/start/parent/',
  '/start/check/',
  '/learn/',
  '/labs/',
  '/labs/vision/',
  '/labs/esp32/',
  '/labs/esp32/check/',
  '/labs/esp32/kit/',
  '/labs/iot/',
  '/labs/iot/dashboard/',
  '/labs/unit4/',
  '/labs/gallery/',
  '/teacher/',
  '/help/',
  '/help/errors/',
  '/glossary/',
  '/settings/',
  '/credits/',
  '/search/',
  '/contribute/',
];

describe('사이트 지도(src/config/nav.ts)', () => {
  it('PLAN §2.1의 주소가 빠짐없이 한 번씩 있다', () => {
    expect(flattenPages().map((page) => page.path).sort()).toEqual([...PLAN_PATHS].sort());
    expect(siteMap[0].id).toBe('home');
  });

  it('머리글 주 메뉴는 일곱 곳이고 순서가 정해져 있다(판 1.4.0: 교과서가 따라 하기 앞, 판 1.6.0: 이름은 교과서 원문·따라 하기 — C173)', () => {
    expect(headerNav.map((page) => page.label)).toEqual(['시작하기', '교과서 원문', '따라 하기', '실습실', '교사용 자료실', '문제 해결', '용어사전']);
  });

  it('시작하기 아래에 학생용·보드 준비·부품 사전·교사용·보호자·점검이 있다(판 1.4.0: 부품 사전은 보드 준비 바로 뒤, 판 1.6.0: 보호자 안내는 교사용 바로 뒤)', () => {
    expect(getPage('start').children.map((page) => page.label)).toEqual(['학생용', '보드 준비', '부품 사전', '교사용 시작하기', '보호자 안내', '내 컴퓨터 점검']);
    expect(getPage('labs').children.map((page) => page.label)).toEqual([
      '영상 처리 실습실',
      'ESP32 실습실',
      '통신 실습실',
      '4단원 통합 실습실',
      '예제 갤러리',
    ]);
    expect(getPage('labs-iot').children.map((page) => page.label)).toEqual(['대시보드']);
    expect(getPage('labs-esp32').children.map((page) => page.label)).toEqual(['실물 점검 도우미', '키트 장치 도감']);
  });

  it('모든 링크(href)는 base가 붙고 /로 끝나며, 설명과 제목이 있다', () => {
    for (const page of [...flattenPages(), ...learnUnits]) {
      expect(page.href).toBe(`${page.path}`);
      expect(page.href.endsWith('/')).toBe(true);
      expect(page.title.length).toBeGreaterThan(0);
      expect(page.description.length).toBeGreaterThan(0);
    }
  });

  it('대단원은 I~IV 네 개이고 번호로 찾을 수 있다', () => {
    expect(learnUnits.map((unit) => [unit.unit, unit.numeral, unit.path])).toEqual([
      [1, 'I', '/learn/u1/'],
      [2, 'II', '/learn/u2/'],
      [3, 'III', '/learn/u3/'],
      [4, 'IV', '/learn/u4/'],
    ]);
    expect(getLearnUnit(3).label).toBe('III. 인공지능과 피지컬 컴퓨팅');
    expect(() => getLearnUnit(5)).toThrow(/대단원 번호 5/u);
  });

  it('현재 위치: base가 붙은 주소로도 홈에서부터 길을 찾는다', () => {
    expect(navTrail('/start/student/').map((page) => page.label)).toEqual(['홈', '시작하기', '학생용']);
    expect(navTrail('/').map((page) => page.id)).toEqual(['home']);
    expect(navTrail('/labs/esp32/check/').map((page) => page.id)).toEqual([
      'home',
      'labs',
      'labs-esp32',
      'labs-esp32-check',
    ]);
    // 키트 장치 쪽(/labs/esp32/kit/d-3-11/)은 지도에 없는 쪽이라 가장 가까운 위 쪽(키트 장치 도감)까지 찾는다
    expect(navTrail('/labs/esp32/kit/d-3-11/').map((page) => page.id)).toEqual(['home', 'labs', 'labs-esp32', 'labs-esp32-kit']);
  });

  it('사이트 지도에 없는 차시 주소는 가장 가까운 대단원까지 찾는다', () => {
    expect(navTrail('/learn/u1/1-2-1/').map((page) => page.id)).toEqual(['home', 'learn', 'learn-u1']);
    expect(navTrail('/없는-곳/').map((page) => page.id)).toEqual(['home']);
  });

  it('지금 페이지와 섹션을 구분한다', () => {
    const start = getPage('start');
    expect(isCurrentPage(start, '/start/')).toBe(true);
    expect(isInSection(start, '/start/')).toBe(false);
    expect(isInSection(start, '/start/board/')).toBe(true);
    expect(isInSection(getPage('home'), '/start/')).toBe(false);
    expect(findPageByPath('/learn/u2/')?.id).toBe('learn-u2');
  });

  it('없는 id를 찾으면 오류를 낸다', () => {
    expect(() => getPage('nowhere')).toThrow(/id "nowhere"/u);
  });

  it('차례 이름은 "1단원~4단원"(아라비아 숫자)으로 쓴다. 로마 숫자는 큰 제목 앞 번호("IV. …")로만 쓴다 (R2-037)', () => {
    const everyPage = [...flattenPages(), ...learnUnits];
    for (const page of everyPage) {
      // "IV단원"·"I단원"처럼 로마 숫자 + 단원 꼴은 라벨·설명에 없다 (알파벳 I와 헷갈리고 소리 내어 읽기도 흔들린다)
      expect(page.label, page.id).not.toMatch(/[IV]+단원/u);
      expect(page.description, page.id).not.toMatch(/[IV]+단원/u);
    }
    // 큰 제목(대단원 이름)만 "I. …"처럼 로마 숫자 + 마침표로 시작한다
    expect(learnUnits.map((unit) => unit.label.split('.')[0])).toEqual(['I', 'II', 'III', 'IV']);
    expect(getPage('labs-unit4').label).toBe('4단원 통합 실습실');
  });
});
