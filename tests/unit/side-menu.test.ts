// 왼쪽 메뉴판(판 1.9.0, DECISIONS C239) — 묶음 자료(src/layouts/partials/side-menu.ts)와 브라우저 쪽 순수 함수(side-menu-client.ts) 검사.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getPage, headerNav } from '../../src/config/nav.ts';
import {
  SIDE_MENU_PLAN,
  SIDE_MENU_STORAGE_NAME,
  SIDE_MENU_WIDE_STORAGE_NAME,
  sideMenuGroups,
  sideMenuPageIds,
} from '../../src/layouts/partials/side-menu.ts';
import { fractionText, sideMenuStartsOpen, sideMenuStorageName } from '../../src/layouts/partials/side-menu-client.ts';
import { STORAGE_KEY_PREFIX, isValidStorageName } from '../../src/lib/storage.ts';

const BASE = '/';

function flat(pathname: string) {
  return sideMenuGroups(pathname).flatMap((group) => group.links.flatMap((link) => [link, ...link.children]));
}

describe('메뉴판 묶음(SIDE_MENU_PLAN)', () => {
  it('묶음 다섯 개가 정해진 차례다', () => {
    expect(SIDE_MENU_PLAN.map((group) => group.title)).toEqual(['처음이라면', '배우기', '실습하기', '도움받기', '선생님']);
  });

  it('모든 id가 사이트 지도에 있고(대단원 포함), 한 쪽은 메뉴판에 한 번만 나온다', () => {
    const ids = sideMenuPageIds();
    for (const id of ids) {
      expect(() => getPage(id), id).not.toThrow();
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('예전 머리글 주 메뉴 일곱 곳(headerNav)과 실습실 네 곳·키트 도감·부품 사전·오류 사전이 모두 있다', () => {
    const ids = sideMenuPageIds();
    for (const page of headerNav) {
      expect(ids, page.id).toContain(page.id);
    }
    for (const id of ['labs-vision', 'labs-esp32', 'labs-iot', 'labs-unit4', 'labs-gallery', 'labs-esp32-kit', 'start-parts', 'help-errors', 'learn-u1', 'learn-u4']) {
      expect(ids).toContain(id);
    }
  });
});

describe('지금 쪽 표시(sideMenuGroups)', () => {
  it('홈에서는 홈만 지금 쪽이고, 시작하기 아래 줄은 접혀 있다', () => {
    const links = flat(BASE);
    expect(links.filter((link) => link.current).map((link) => link.id)).toEqual(['home']);
    expect(links.some((link) => link.active)).toBe(false);
    expect(links.map((link) => link.id)).not.toContain('start-student');
  });

  it('차시 쪽(/learn/u1/1-1-2/)에서는 따라 하기와 1단원이 "이 아래에 있어요"이고 지금 쪽은 없다', () => {
    const links = flat(`${BASE}learn/u1/1-1-2/`);
    expect(links.filter((link) => link.active).map((link) => link.id)).toEqual(['learn', 'learn-u1']);
    expect(links.filter((link) => link.current)).toEqual([]);
  });

  it('단원 줄은 "1단원 영상 처리 인공지능" 꼴 이름과 단원 번호를 가진다', () => {
    const unit = flat(BASE).find((link) => link.id === 'learn-u1');
    expect(unit?.label).toBe('1단원 영상 처리 인공지능');
    expect(unit?.unit).toBe(1);
    expect(unit?.depth).toBe(1);
  });

  it('실습실 쪽(/labs/vision/)은 지금 쪽, 실습실 모아 보기는 "이 아래"', () => {
    const links = flat(`${BASE}labs/vision/`);
    expect(links.find((link) => link.id === 'labs-vision')?.current).toBe(true);
    expect(links.find((link) => link.id === 'labs')?.active).toBe(true);
    expect(links.find((link) => link.id === 'labs')?.label).toBe('실습실 모아 보기');
  });

  it('지금 있는 곳은 가장 꼭 맞는 줄 하나와 그 메뉴판 위 줄뿐이다(키트 장치 쪽·부품 사전·실물 점검 도우미)', () => {
    const marked = (path: string) => flat(path).filter((link) => link.current || link.active).map((link) => link.id);
    // 키트 장치 쪽: 주소가 /labs/·/labs/esp32/로도 시작하지만 키트 장치 도감 줄 하나만
    expect(marked(`${BASE}labs/esp32/kit/d-3-11/`)).toEqual(['labs-esp32-kit']);
    // 부품 사전(/start/parts/)은 실습하기 묶음의 줄 — 시작하기는 칠하지 않고 그 아래 줄도 펼치지 않는다
    expect(marked(`${BASE}start/parts/`)).toEqual(['start-parts']);
    expect(flat(`${BASE}start/parts/`).map((link) => link.id)).not.toContain('start-student');
    expect(marked(`${BASE}start/teacher/`)).toEqual(['start-teacher']);
    // 메뉴판에 없는 아래 쪽(실물 점검 도우미)은 가장 가까운 줄(ESP32 실습실)과 그 위 줄
    expect(marked(`${BASE}labs/esp32/check/`)).toEqual(['labs', 'labs-esp32']);
    expect(flat(`${BASE}labs/esp32/check/`).find((link) => link.id === 'labs-esp32')?.active).toBe(true);
    // 오류 사전은 문제 해결 줄과 따로다
    expect(marked(`${BASE}help/errors/`)).toEqual(['help-errors']);
    // 메뉴판에 없는 쪽(설정)은 아무 줄도 칠하지 않는다
    expect(marked(`${BASE}settings/`)).toEqual([]);
  });

  it('시작하기 아래 줄(학생용·보호자 안내·보드 준비·내 컴퓨터 점검)은 시작하기 안에 있을 때만 펼친다', () => {
    const ids = flat(`${BASE}start/board/`).map((link) => link.id);
    expect(ids).toEqual(expect.arrayContaining(['start-student', 'start-parent', 'start-board', 'start-check']));
    expect(flat(`${BASE}start/board/`).find((link) => link.id === 'start-board')?.current).toBe(true);
    expect(flat(`${BASE}glossary/`).map((link) => link.id)).not.toContain('start-board');
  });
});

describe('저장 이름과 첫 그리기 전 스크립트', () => {
  it('저장 이름은 storage.ts 규칙에 맞고, BaseLayout의 인라인 스크립트가 머리말을 붙인 같은 키를 읽는다(넓게 쓰는 쪽은 따로)', () => {
    expect(isValidStorageName(SIDE_MENU_STORAGE_NAME)).toBe(true);
    expect(isValidStorageName(SIDE_MENU_WIDE_STORAGE_NAME)).toBe(true);
    const layout = readFileSync('src/layouts/BaseLayout.astro', 'utf8');
    expect(layout).toContain(`localStorage.getItem('${STORAGE_KEY_PREFIX}${SIDE_MENU_STORAGE_NAME}') === 'closed'`);
    expect(layout).toContain(`localStorage.getItem('${STORAGE_KEY_PREFIX}${SIDE_MENU_WIDE_STORAGE_NAME}') !== 'open'`);
    expect(layout).toMatch(/<html lang="ko" data-page-width=\{width\}>/u);
  });

  it('처음 펴짐: 보통 쪽은 접었다고 저장했을 때만 접고, 넓게 쓰는 쪽(실습실)은 폈다고 저장했을 때만 편다 — 저장 이름도 따로', () => {
    expect(sideMenuStartsOpen('default', null)).toBe(true);
    expect(sideMenuStartsOpen('narrow', 'closed')).toBe(false);
    expect(sideMenuStartsOpen('wide', null)).toBe(false);
    expect(sideMenuStartsOpen('wide', 'closed')).toBe(false);
    expect(sideMenuStartsOpen('wide', 'open')).toBe(true);
    expect(sideMenuStorageName('wide')).toBe(SIDE_MENU_WIDE_STORAGE_NAME);
    expect(sideMenuStorageName('default')).toBe(SIDE_MENU_STORAGE_NAME);
  });

  it('메뉴판 마크업: id site-menu·이름 "주 메뉴"이고, 머리글 [메뉴]가 aria-controls로 잇는다', () => {
    const menu = readFileSync('src/layouts/partials/SideMenu.astro', 'utf8');
    const header = readFileSync('src/layouts/partials/SiteHeader.astro', 'utf8');
    expect(menu).toMatch(/id="site-menu"/u);
    expect(menu).toMatch(/aria-label="주 메뉴"/u);
    expect(header).toMatch(/aria-controls="site-menu"/u);
    expect(header).not.toMatch(/<nav\b/u);
  });
});

describe('브라우저 쪽 순수 함수', () => {
  it('단원 줄 끝 글: 다 한 차시가 있을 때만 "다 한 수/전체"', () => {
    expect(fractionText({ total: 18, done: 0 })).toBe('');
    expect(fractionText({ total: 18, done: 3 })).toBe('3/18');
    expect(fractionText({ total: 0, done: 0 })).toBe('');
  });

  it('맨 위 "내 학습" 칸(이어서 하기 링크·전체 진도)은 판 1.9.2에서 뺐다(운영자 요청 — DECISIONS C243)', () => {
    const menu = readFileSync('src/layouts/partials/SideMenu.astro', 'utf8');
    const markup = menu.slice(menu.indexOf('<nav'), menu.indexOf('</nav>'));
    expect(markup).not.toMatch(/내 학습|data-side-resume|side-menu__me/u);
    // 단원 줄 끝 "3/18"은 그대로 둔다
    expect(markup).toMatch(/data-progress-fraction/u);
  });
});
