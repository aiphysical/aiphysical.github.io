// 교사용 자료실(PLAN §8.5 P5-14) — 첫 화면(/teacher/)과 아래 페이지 다섯 가지(지도 요약·성취기준과 평가·원고 정정·진짜 PC에서 돌리기·자주 묻는 질문).
// 모음 페이지는 차시 md를 고치면 따라 바뀌므로 기대값을 손으로 적지 않는다: 차시 목록은 배우기 페이지(/learn/)에서, 정정·평가 표는
// content/teacher/*.yaml에서, 질문 수는 content/help/faq-teacher.md에서, 편집본이 있는지는 public/ 파일에서 읽는다.
// 주소는 baseURL 기준 상대 경로('./teacher/')로 연다(앞에 /만 붙이면 base가 빠진다 — pages.spec.ts 머리말).
import fs from 'node:fs';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { HANDOUT_DOCS, type HandoutDocId } from '../../src/components/lesson/handouts.ts';
import { parseAssessment, parseCorrections } from '../../src/components/teacher/teacher-data-schema.ts';
import { guidesUnitPath, standardAnchor, TEACHER_PATHS } from '../../src/components/teacher/teacher-lessons.ts';
import { TEACHER_PAGES } from '../../src/components/teacher/teacher-pages.ts';
import { getPage, learnUnits } from '../../src/config/nav.ts';
import { siteConfig } from '../../src/config/site.ts';
import { CURRICULUM_SOURCE, STANDARDS } from '../../src/config/standards.ts';
import { STORAGE_KEY_PREFIX } from '../../src/lib/storage.ts';
import { withBase } from '../../src/lib/url.ts';

/** 사이트 뿌리 경로(/teacher/)를 baseURL 기준 상대 주소로 */
const at = (path: string): string => `.${path}`;

/** 자료실의 모든 페이지: 주소, 제목(h1·탭), 자료실 메뉴에서 현재 위치로 보일 이름 */
const TEACHER_ROOM = [
  { path: TEACHER_PATHS.home, title: getPage('teacher').title, current: '자료실 첫 화면' },
  ...TEACHER_PAGES.map((item) => ({ path: item.path, title: item.title, current: item.label })),
  // 대단원 지도 요약 제목은 "2단원 피지컬 컴퓨팅 지도 요약"(판 1.6.0 — C127, 걷기 B-50)
  ...learnUnits.map((unit) => ({ path: guidesUnitPath(unit.unit), title: `${unit.unit}단원 ${unit.label.replace(/^[IVX]+\.\s*/u, '')} 지도 요약`, current: '지도 요약' })),
];

const readText = (file: string): string => fs.readFileSync(file, 'utf8');

/** 같은 id가 두 번 이상 있는 것(모음 페이지는 차시마다 같은 제목이 되풀이되어 id 앞머리를 붙인다 — teacher-guides.ts) */
async function duplicateIds(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const counts = new Map<string, number>();
    for (const element of document.querySelectorAll('[id]')) {
      counts.set(element.id, (counts.get(element.id) ?? 0) + 1);
    }
    return [...counts].filter(([, count]) => count > 1).map(([id]) => id);
  });
}

/** 같은 페이지 안 #링크 가운데 가리키는 id가 없는 것 */
async function brokenHashLinks(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLAnchorElement>('main a[href^="#"]')]
      .map((link) => link.getAttribute('href') ?? '')
      .filter((href) => href.length > 1 && !document.getElementById(decodeURIComponent(href.slice(1)))),
  );
}

/** 배우기 페이지(/learn/)에 실린 차시 주소(base 포함, 대단원 번호별) — 자료실 모음이 따라야 하는 목록 */
async function publishedLessons(request: APIRequestContext): Promise<Map<number, string[]>> {
  const html = await (await request.get(at('/learn/'))).text();
  const pattern = new RegExp(`href="(${withBase('/learn/')}u(\\d)/[^"/#]+/)"`, 'gu');
  const byUnit = new Map<number, string[]>();
  for (const match of html.matchAll(pattern)) {
    const href = match[1] ?? '';
    const unit = Number(match[2]);
    const list = byUnit.get(unit) ?? [];
    if (!list.includes(href)) {
      list.push(href);
    }
    byUnit.set(unit, list);
  }
  return byUnit;
}

/** 페이지 HTML의 id 모음(요청 결과 재사용) */
function createIdLookup(request: APIRequestContext): (href: string) => Promise<{ status: number; ids: Set<string> }> {
  const cache = new Map<string, Promise<{ status: number; ids: Set<string> }>>();
  return (href) => {
    const pathname = new URL(href, 'https://site.invalid').pathname;
    if (!cache.has(pathname)) {
      cache.set(
        pathname,
        request.get(pathname).then(async (response) => ({
          status: response.status(),
          ids: new Set([...(await response.text()).matchAll(/\sid="([^"]+)"/gu)].map((match) => (match[1] ?? '').replaceAll('&amp;', '&'))),
        })),
      );
    }
    return cache.get(pathname) as Promise<{ status: number; ids: Set<string> }>;
  };
}

test.describe('교사용 자료실', () => {
  test.skip(({ isMobile }) => isMobile, '페이지 내용은 화면 크기와 상관없어 데스크톱에서 한 번만 확인한다(모바일은 아래 넘침 검사)');

  for (const room of TEACHER_ROOM) {
    test(`${room.path} — 제목 하나, 탭 제목, 자료실 메뉴의 현재 위치, 겹치는 id 없음`, async ({ page }) => {
      const response = await page.goto(at(room.path));
      expect(response?.status(), room.path).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(room.title);
      await expect(page).toHaveTitle(`${room.title} | ${siteConfig.name}`);
      const menu = page.getByRole('navigation', { name: '교사용 자료실 메뉴' });
      await expect(menu.locator('[aria-current="page"]')).toHaveText(room.current);
      await expect(menu.getByRole('link')).toHaveCount(TEACHER_PAGES.length + 1);
      // 현재 위치(빵부스러기)는 홈 › 교사용 자료실 › …
      const crumbs = page.getByRole('navigation', { name: '현재 위치' });
      if (room.path !== TEACHER_PATHS.home) {
        await expect(crumbs.getByRole('link', { name: getPage('teacher').label, exact: true })).toHaveAttribute('href', getPage('teacher').href);
      }
      expect(await duplicateIds(page), room.path).toEqual([]);
      expect(await brokenHashLinks(page), room.path).toEqual([]);
      // 준비 중 상자는 검색 색인에서 뺀다(pages.spec.ts와 같은 규칙: 상자를 품은 요소에 data-pagefind-ignore)
      const comingSoon = page.locator('.coming-soon');
      for (let index = 0; index < (await comingSoon.count()); index += 1) {
        await expect(comingSoon.nth(index).locator('xpath=ancestor::*[@data-pagefind-ignore]')).not.toHaveCount(0);
      }
    });
  }

  test('첫 화면은 아래 페이지 카드와 편집본 상태, 공용 PC 확인표를 보인다', async ({ page, request }) => {
    await page.goto(at(TEACHER_PATHS.home));
    for (const item of TEACHER_PAGES) {
      const card = page.locator(`[data-teacher-card="${item.id}"]`);
      await expect(card.getByRole('link', { name: item.title, exact: true })).toHaveAttribute('href', item.href);
      await expect(card.locator('.teacher-card__count')).toHaveText(/\d/u);
    }

    // 가린 편집본: public/에 파일이 있으면 [편집본 열기], 없으면 준비 중(파일 이름은 handouts.ts 한 곳)
    for (const doc of Object.keys(HANDOUT_DOCS) as HandoutDocId[]) {
      const exists = fs.existsSync(`public/${HANDOUT_DOCS[doc].file}`);
      const item = page.locator(`[data-handout-doc="${doc}"]`);
      await expect(item).toHaveAttribute('data-handout-state', exists ? 'ready' : 'pending');
      await expect(item.getByRole('heading', { level: 3 })).toHaveText(HANDOUT_DOCS[doc].title);
      if (exists) {
        const link = item.getByRole('link', { name: /^편집본 열기/u });
        await expect(link).toHaveAttribute('href', withBase(`/${HANDOUT_DOCS[doc].file}`));
        const response = await request.get(withBase(`/${HANDOUT_DOCS[doc].file}`));
        expect(response.status(), doc).toBe(200);
        // 차시가 쓰는 쪽으로 바로 가는 링크는 같은 파일의 #page=쪽. 눈에는 "PDF 열기"이고 낭독기 이름에는 차시와 쪽이 붙어 12개가 서로 다르게 읽힌다(R1-039)
        for (const pageLink of await item.getByRole('link', { name: /^PDF 열기\(/u }).all()) {
          await expect(pageLink).toHaveAttribute('href', new RegExp(`^${withBase(`/${HANDOUT_DOCS[doc].file}`).replaceAll('.', '\\.')}#page=\\d+$`, 'u'));
          await expect(pageLink).toHaveAccessibleName(/^PDF 열기\(.+ \d.*쪽\)$/u);
        }
      } else {
        await expect(item).toContainText('준비 중이에요');
        await expect(page.locator('[aria-labelledby="teacher-planned"]')).toContainText(`${HANDOUT_DOCS[doc].title} PDF`);
      }
    }
    await expect(page.getByRole('main')).toContainText('원본 파일(PDF, PPTX)은 사이트에 올리지 않아요');

    // 공용 PC: 확인표와 기록 지우기 단추(이 사이트 이름만 지운다)
    const shared = page.locator('section[aria-labelledby="shared-pc"]');
    await expect(shared.getByRole('heading', { level: 2 })).toHaveText('여러 사람이 쓰는 컴퓨터(공용 PC)에서');
    await expect(shared.locator('[data-shared-pc-checklist] > li')).toHaveCount(5);
    await page.evaluate((prefix) => {
      localStorage.setItem(`${prefix}teacher-spec`, '1');
      localStorage.setItem('other-site:teacher-spec', '1');
    }, STORAGE_KEY_PREFIX);
    const clear = shared.locator('[data-clear-records]');
    await clear.locator('[data-clear-records-open]').click();
    await clear.locator('[data-clear-records-confirm]').click();
    await expect(clear).toHaveAttribute('data-state', 'done');
    expect(await page.evaluate((prefix) => localStorage.getItem(`${prefix}teacher-spec`), STORAGE_KEY_PREFIX)).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('other-site:teacher-spec'))).toBe('1');
  });

  test('지도 요약: 배우기에 실린 차시가 모두 대단원 페이지에 들어오고, 교사용 접기가 있으면 그 글이 보인다', async ({ page, request }) => {
    const lessons = await publishedLessons(request);
    let total = 0;
    for (const unit of learnUnits) {
      const hrefs = lessons.get(unit.unit) ?? [];
      expect(hrefs.length, `${unit.label}의 차시`).toBeGreaterThan(0);
      total += hrefs.length;
      await page.goto(at(guidesUnitPath(unit.unit)));
      await expect(page.locator('article[data-guide-lesson]')).toHaveCount(hrefs.length);
      for (const href of hrefs) {
        const lessonHtml = await (await request.get(href)).text();
        const hasGuide = /class="[^"]*\bbox--teacher\b/u.test(lessonHtml);
        const article = page.locator('article[data-guide-lesson]', { has: page.locator(`a[href="${href}#교사용"]`) });
        await expect(article, href).toHaveCount(1);
        await expect(article.locator(hasGuide ? '[data-guide-body]' : '[data-guide-empty]'), href).toHaveCount(1);
        // 대단원 마무리의 교사용 안내에는 정답 표가 있어 사이트 검색 색인에서 뺀다. 다른 차시의 안내는 색인한다.
        if (hasGuide) {
          const review = /-마무리$/u.test((await article.getAttribute('data-guide-lesson')) ?? '');
          if (review) {
            await expect(article.locator('[data-guide-body]'), href).toHaveAttribute('data-pagefind-ignore', '');
          } else {
            await expect(article.locator('[data-guide-body]'), href).not.toHaveAttribute('data-pagefind-ignore', /.*/u);
          }
        }
      }
    }

    // 모음 첫 화면: 대단원마다 같은 수, 바로 가기는 대단원 페이지의 있는 id로 간다
    await page.goto(at(TEACHER_PATHS.guides));
    await expect(page.locator('[data-guide-index]')).toHaveCount(total);
    for (const unit of learnUnits) {
      await expect(page.locator(`[data-guide-unit="${unit.unit}"] [data-guide-index]`)).toHaveCount(lessons.get(unit.unit)?.length ?? 0);
    }
    const idsOf = createIdLookup(request);
    const jumps = await page.locator('.guide-index__jumps a, .guide-index__title a').evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
    expect(jumps.length).toBeGreaterThan(total);
    for (const href of jumps) {
      const url = new URL(href, 'https://site.invalid');
      const target = await idsOf(href);
      expect(target.status, href).toBe(200);
      expect(target.ids.has(decodeURIComponent(url.hash.slice(1))), href).toBe(true);
    }
  });

  // 파일 링크(PDF·.py 등)는 여기서 보지 않는다 — 빌드 결과의 모든 링크는 npm run check:links가 본다.
  test('지도 요약의 페이지 링크는 차시 페이지의 있는 자리로 간다(꺼낸 글 밖을 가리키던 #링크 포함)', async ({ page, request }) => {
    const idsOf = createIdLookup(request);
    for (const unit of learnUnits) {
      await page.goto(at(guidesUnitPath(unit.unit)));
      const hrefs = await page
        .locator('[data-guide-body] a[href^="/"], .guide__links a[href^="/"]')
        .evaluateAll((links) => [...new Set(links.map((link) => link.getAttribute('href') ?? ''))]);
      for (const href of hrefs.filter((candidate) => !/\.[a-z\d]+(?:#|$)/iu.test(candidate))) {
        const url = new URL(href, 'https://site.invalid');
        const target = await idsOf(href);
        expect(target.status, href).toBe(200);
        if (url.hash) {
          expect(target.ids.has(decodeURIComponent(url.hash.slice(1))), href).toBe(true);
        }
      }
    }
  });

  test('성취기준 표: 15개 줄마다 자리 이름·평가할 때 볼 것이 있고, 생성형 AI 과제는 그 상자 근처로 간다', async ({ page, request }) => {
    const assessment = parseAssessment(readText('content/teacher/assessment.yaml'));
    await page.goto(at(TEACHER_PATHS.standards));
    const rows = page.locator('[role="table"] [role="row"][id^="std-"]');
    await expect(rows).toHaveCount(STANDARDS.length);
    for (const standard of STANDARDS) {
      const row = page.locator(`[id="${standardAnchor(standard.code)}"]`);
      await expect(row, standard.code).toContainText(standard.code);
      const look = assessment.standards[standard.code]?.look;
      expect(look, `assessment.yaml standards ${standard.code}`).toBeTruthy();
      await expect(row).toContainText((look ?? '').replaceAll('`', ''));
      // 좁은 화면 카드 모양에서 칸 이름으로 쓰는 data-label
      for (const cell of await row.locator('[role="cell"]').all()) {
        await expect(cell).toHaveAttribute('data-label', /\S/u);
      }
    }
    // 근거 게시물(인천광역시교육청 교육감승인과목)과 과목 목록 게시물로 가는 링크
    await expect(page.locator(`a[href="${CURRICULUM_SOURCE.url}"]`).first()).toBeVisible();
    await expect(page.locator(`a[href="${assessment.subjectList.url}"]`).first()).toBeVisible();

    const idsOf = createIdLookup(request);
    const genai = await page.locator('[data-genai-list] a').evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
    expect(genai.length).toBeGreaterThan(0);
    for (const href of genai) {
      const url = new URL(href, 'https://site.invalid');
      const target = await idsOf(href);
      expect(target.status, href).toBe(200);
      if (url.hash) {
        expect(target.ids.has(decodeURIComponent(url.hash.slice(1))), href).toBe(true);
      }
    }
    await expect(page.locator('[data-unmapped]').first()).toContainText('—');
  });

  test('원고 정정: 데이터 파일의 묶음·항목이 모두 보이고, 차시별 모음은 단원마다 접혀 있다가 #위치로 오면 펼친다', async ({ page }) => {
    const corrections = parseCorrections(readText('content/teacher/corrections.yaml'));
    await page.goto(at(TEACHER_PATHS.corrections));
    await expect(page.locator('[data-corrections-part]')).toHaveCount(corrections.parts.length);
    for (const part of corrections.parts) {
      const section = page.locator(`[data-corrections-part="${part.id}"]`);
      await expect(section.getByRole('heading', { level: 2 })).toHaveText(part.title);
      await expect(section.locator('.corr-item')).toHaveCount(part.items.length);
    }
    await expect(page.locator('[data-correction-code]')).toHaveCount(corrections.codeFiles.length);
    await expect(page.locator('main')).toContainText(`원고에서 고쳐 읽을 곳은 지금 ${corrections.parts.reduce((sum, part) => sum + part.items.length, 0)}곳`);

    const units = page.locator('details[data-change-unit]');
    expect(await units.count()).toBeGreaterThan(0);
    for (const unit of await units.all()) {
      await expect(unit).not.toHaveAttribute('open', /.*/u);
    }
    const firstChange = page.locator('article[data-lesson-change] h4[id]').first();
    const changeId = (await firstChange.getAttribute('id')) ?? '';
    expect(changeId).not.toBe('');
    await page.goto(at(`${TEACHER_PATHS.corrections}#${changeId}`));
    await expect(page.locator('details[data-change-unit]', { has: page.locator(`[id="${changeId}"]`) })).toHaveAttribute('open', '');
    await expect(page.locator(`[id="${changeId}"]`)).toBeInViewport();
  });

  test('진짜 PC에서 돌리기: 목차가 모든 절로 가고, 사이트 밖 주소는 공식 누리집뿐이다', async ({ page }) => {
    await page.goto(at(TEACHER_PATHS.realPc));
    const markdown = readText('content/teacher/real-pc.md');
    const sectionCount = markdown.split('\n').filter((line) => line.startsWith('## ')).length;
    const toc = page.getByRole('navigation', { name: '이 페이지의 내용' });
    await expect(toc.getByRole('link')).toHaveCount(sectionCount);
    for (const link of await toc.getByRole('link').all()) {
      const id = decodeURIComponent(((await link.getAttribute('href')) ?? '').slice(1));
      await expect(page.locator(`h2[id="${id}"]`)).toHaveText(await link.innerText());
    }
    // 설치 파일을 재배포하지 않고 공식 주소만 적는다(SPEC 원칙 1, PLAN §9.4 D). 판 1.8.0: MediaPipe 모델 파일의 공식 저장소·안내도 공식 주소다.
    const official =
      /^https:\/\/(?:www\.python\.org|thonny\.org|github\.com\/(?:thonny|micropython|aiphysical)\/|pypi\.org\/project\/|www\.wch-ic\.com|www\.silabs\.com|storage\.googleapis\.com\/mediapipe-models\/|ai\.google\.dev\/edge\/mediapipe\/)/u;
    const external = await page.locator('main a[href^="http"]').evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
    expect(external.length).toBeGreaterThan(0);
    for (const href of external) {
      expect(href, href).toMatch(official);
    }
    // 판 1.8.0: 토니 5.0 + mediapipe 1.2.0 기준(모델 파일 받는 절이 있다)
    await expect(page.getByRole('main')).toContainText('mediapipe 1.2.0');
    await expect(page.locator('h3[id="모델-파일-받기"]')).toHaveText('모델 파일 받기');
  });

  test('자주 묻는 질문: 질문 목록이 파일의 묶음·질문과 같고 모두 그 질문으로 간다', async ({ page }) => {
    await page.goto(at(TEACHER_PATHS.faq));
    const lines = readText('content/help/faq-teacher.md').split('\n');
    const groups = lines.filter((line) => line.startsWith('## ')).length;
    const questions = lines.filter((line) => line.startsWith('### ')).length;
    const index = page.getByRole('navigation', { name: '질문 목록' });
    await expect(index.locator('.faq-index__group')).toHaveCount(groups);
    await expect(index.locator('ol > li a')).toHaveCount(questions);
    for (const link of await index.locator('ol > li a').all()) {
      const id = decodeURIComponent(((await link.getAttribute('href')) ?? '').slice(1));
      await expect(page.locator(`h3[id="${id}"]`)).toHaveText(await link.innerText());
    }
    await expect(page.getByRole('main').getByRole('link', { name: getPage('help').title, exact: true }).first()).toHaveAttribute('href', getPage('help').href);
  });
});

test.describe('교사용 자료실 — 좁은 화면(375px)', () => {
  test.skip(({ isMobile }) => !isMobile, '모바일 화면에서만 확인한다');

  test('자료실 페이지가 화면보다 넓어지지 않는다(성취기준 표는 줄마다 카드로)', async ({ page }) => {
    for (const room of TEACHER_ROOM) {
      await page.goto(at(room.path));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, room.path).toBeLessThanOrEqual(0);
    }
    await page.goto(at(TEACHER_PATHS.standards));
    const firstRow = page.locator('[role="table"] [role="row"][id^="std-"]').first();
    // 판 1.7.0(Z3, B-47): 좁은 화면에서는 영역 네 칸이 모두 접혀 있다 — 첫 영역을 펴야 표 줄이 보인다
    await page.locator('#std-area-1').click();
    await expect(firstRow).toBeVisible();
    const display = await firstRow.evaluate((element) => getComputedStyle(element).display);
    expect(display).not.toBe('table-row');
  });

  test('성취기준 쪽: 영역 네 칸은 접혀 있고, 맨 위 차례의 영역 링크가 그 칸을 펴며, 넓히면 모두 펴진다(판 1.7.0 Z3, B-47)', async ({ page }) => {
    await page.goto(at(TEACHER_PATHS.standards));
    const areas = page.locator('details[data-std-area-details]');
    await expect(areas).toHaveCount(4);
    for (let index = 0; index < 4; index += 1) {
      await expect(areas.nth(index), `영역 ${index + 1}`).not.toHaveAttribute('open', '');
    }
    // 접힌 칸의 제목 줄에 성취기준 개수가 보인다
    await expect(page.locator('#std-area-1')).toContainText('성취기준');
    // 쪽이 짧아졌다: 접힌 네 칸이 한 화면 남짓(옛 약 15,000px)
    const areaTop = await page.locator('[data-standard-area="1"]').evaluate((element) => element.getBoundingClientRect().top + window.scrollY);
    const areaBottom = await page.locator('[data-standard-area="4"]').evaluate((element) => element.getBoundingClientRect().bottom + window.scrollY);
    expect(areaBottom - areaTop, '접힌 영역 네 칸의 높이').toBeLessThan(700);
    // 차례의 영역 링크가 그 칸을 편다
    await page.getByRole('navigation', { name: '이 쪽의 차례' }).getByRole('link', { name: /^성취기준 \(3\)/u }).click();
    await expect(areas.nth(2)).toHaveAttribute('open', '');
    await expect(page.locator('#std-area-3')).toBeInViewport();
    await expect(areas.nth(0)).not.toHaveAttribute('open', '');
    // 주소의 #std-… 위치(차시 쪽의 성취기준 칩이 오는 길)도 그 칸을 편다
    await page.goto(`${at(TEACHER_PATHS.standards)}#${standardAnchor(STANDARDS[0]?.code ?? '')}`);
    await expect(areas.nth(0)).toHaveAttribute('open', '');
    // 넓히면 모두 펴진다
    await page.setViewportSize({ width: 1200, height: 800 });
    for (let index = 0; index < 4; index += 1) {
      await expect(areas.nth(index), `넓힌 뒤 영역 ${index + 1}`).toHaveAttribute('open', '');
    }
  });
});

test.describe('성취기준 쪽 — 넓은 화면(판 1.7.0 Z3)', () => {
  test.skip(({ isMobile }) => isMobile, '데스크톱에서만 확인한다');

  test('영역 네 칸이 모두 펴져 있다', async ({ page }) => {
    await page.goto(at(TEACHER_PATHS.standards));
    const areas = page.locator('details[data-std-area-details]');
    await expect(areas).toHaveCount(4);
    for (let index = 0; index < 4; index += 1) {
      await expect(areas.nth(index), `영역 ${index + 1}`).toHaveAttribute('open', '');
    }
    await expect(page.locator('[role="table"] [role="row"][id^="std-"]').first()).toBeVisible();
  });
});

// ── 판 1.3.0: 교사용 자료실 첫 화면의 "수업 준비 3단계"와 개인정보 문장 ──
test.describe('교사용 자료실 첫 화면 새 모양(판 1.3.0)', () => {
  test('수업 준비 4단계(점검 → 차시 지도 요약 → 수업 화면 → 평가·과제 받는 법)가 번호 순서대로 눌리는 카드로 있다', async ({ page }) => {
    await page.goto(at(TEACHER_PATHS.home));
    const prep = page.locator('[data-teacher-prep]');
    await expect(prep.getByRole('heading', { level: 2, name: '수업 준비 4단계' })).toBeVisible();
    const steps = prep.locator('[data-teacher-prep-step]');
    await expect(steps).toHaveCount(4);
    await expect(steps.nth(0).locator('a')).toHaveAttribute('href', getPage('start-check').href);
    await expect(steps.nth(1).locator('a')).toHaveAttribute('href', withBase(TEACHER_PATHS.guides));
    // 판 1.3.0 검수 R1-034: 3단계는 설명 글이 아니라 수업 화면을 직접 해 볼 차시(1-1-1)로 간다(이름은 판 1.6.0 C173).
    // 판 1.7.0(Z3, 걷기 N3): 그냥 차시 쪽이 아니라 수업 화면이 바로 켜지는 주소(?view=slide, C133)로 간다
    await expect(steps.nth(2).locator('a')).toHaveAttribute('href', /\/learn\/u1\/1-1-1\/\?view=slide$/u);
    await expect(steps.nth(2)).toContainText('[수업 화면]');
    // 판 1.6.0(C175, 걷기 B-45): 4단계 "평가·과제 받는 법"은 이 쪽의 평가 자료 상자(편집본 PDF 목록 위)로 간다
    await expect(steps.nth(3).locator('a')).toHaveAttribute('href', '#teacher-assessment');
    const assessment = page.locator('[data-teacher-assessment]');
    await expect(assessment.getByRole('heading', { level: 2, name: '평가 자료' })).toBeVisible();
    await expect(assessment).toContainText('채점 기준');
    await expect(assessment).toContainText('[공유 링크]');
    // 판 1.7.0(Z3, 미해결 258): 첫 줄이 "학생용 평가지는 아직 없어요 — 대신 정답표·채점 기준 표"이고 예시 차시(2-1-2)의 선생님용 칸으로 가는 링크가 있다
    const first = assessment.locator('[data-teacher-assessment-first]');
    await expect(first).toContainText('평가지(학습지·문항지)는 아직 없어요');
    await expect(first).toContainText('확인 퀴즈와 정답표');
    await expect(first).toContainText('채점 기준 표');
    await expect(first.locator('[data-teacher-assessment-example]')).toHaveAttribute('href', /\/learn\/u2\/2-1-2\/#/u);
    await expect(assessment.locator('[data-teacher-assessment-tools]')).toContainText('[표 인쇄]');
    await expect(assessment.locator('[data-teacher-assessment-tools]')).toContainText('[표 복사]');
    const firstBox = await first.boundingBox();
    const headingBox = await assessment.getByRole('heading', { level: 2, name: '평가 자료' }).boundingBox();
    expect(firstBox && headingBox && firstBox.y - headingBox.y < 80, '평가지 안내는 평가 자료 제목 바로 아래 첫 줄').toBe(true);
    const assessmentBox = await assessment.boundingBox();
    const handoutsBox = await page.locator('[data-teacher-handouts]').boundingBox();
    expect(assessmentBox && handoutsBox && assessmentBox.y < handoutsBox.y, '평가 자료 상자가 편집본 PDF 목록보다 위').toBe(true);
    await steps.nth(3).locator('a').click();
    await expect(assessment.getByRole('heading', { level: 2, name: '평가 자료' })).toBeInViewport();
    await page.goto(at(TEACHER_PATHS.home));
    await page.goto(await steps.nth(2).locator('a').getAttribute('href') ?? '');
    await expect(page.locator('html')).toHaveAttribute('data-presenting', '');
    // 처음 오신 선생님은 단계 위의 안내 줄로 교사용 시작하기에 간다(그 쪽 #presentation에는 쓰는 법이 있다)
    await page.goto(at(TEACHER_PATHS.home));
    await expect(page.locator('[data-teacher-first] a')).toHaveAttribute('href', getPage('start-teacher').href);
    await page.goto(`${getPage('start-teacher').href}#presentation`);
    await expect(page.locator('h2#presentation')).toBeVisible();
  });

  test('편집본 PDF 목록이 가린 까닭 설명보다 앞에 오고, 까닭은 접혀 있다(R1-038)', async ({ page }) => {
    await page.goto(at(TEACHER_PATHS.home));
    const list = page.locator('[data-teacher-handouts] .handout-list');
    const why = page.locator('[data-handout-why]');
    await expect(why).not.toHaveAttribute('open', '');
    const listBox = await list.boundingBox();
    const whyBox = await why.boundingBox();
    expect(listBox && whyBox && listBox.y < whyBox.y).toBe(true);
    await why.locator('summary').click();
    await expect(why).toContainText('원본 파일(PDF, PPTX)은 사이트에 올리지 않아요');
  });

  test('성취기준과 평가 쪽에 한 학기 배치 제안(사이트 제안) 표가 있다(R1-035)', async ({ page }) => {
    await page.goto(at(TEACHER_PATHS.standards));
    const table = page.locator('table[data-semester-plan]');
    await expect(table.locator('tbody tr')).toHaveCount(learnUnits.length + 1);
    await expect(page.locator('h3#semester')).toContainText('사이트 제안');
    await expect(page.locator('[data-semester-list] > li')).toHaveCount(2);
    await expect(page.locator('[data-semester-list]')).toContainText('3학점');
    await expect(page.locator('[data-semester-list]')).toContainText('4학점');
  });

  test('성취기준과 평가 쪽 맨 위에 "이 쪽의 차례" 알약 링크가 있고, 영역 링크는 그 영역 표로 간다(판 1.6.0 B-46)', async ({ page }) => {
    await page.goto(at(TEACHER_PATHS.standards));
    const jump = page.getByRole('navigation', { name: '이 쪽의 차례' });
    await expect(jump).toBeVisible();
    for (const name of ['과목 정보', '평가 방법', '고려 사항', '생성형 AI 활용 탐구 과제', '한 학기 배치']) {
      await expect(jump.getByRole('link', { name }), name).toBeVisible();
    }
    // 차례는 표보다 위에 있다
    const jumpBox = await jump.boundingBox();
    const firstTable = await page.locator('[data-standard-area="1"]').boundingBox();
    expect(jumpBox && firstTable && jumpBox.y < firstTable.y).toBe(true);
    await jump.getByRole('link', { name: /^성취기준 \(3\)/u }).click();
    await expect(page.locator('#std-area-3')).toBeInViewport();
    await jump.scrollIntoViewIfNeeded();
    await jump.getByRole('link', { name: '평가 방법' }).click();
    await expect(page.locator('h2#methods')).toBeInViewport();
  });

  test('지도 요약 맨 위에 대단원 바로 가기 칩과 차시 번호 찾기가 있다(R1-036)', async ({ page }) => {
    await page.goto(at(TEACHER_PATHS.guides));
    const jumps = page.getByRole('navigation', { name: '대단원으로 이동' });
    await expect(jumps.getByRole('link')).toHaveCount(learnUnits.length);
    for (const unit of learnUnits) {
      await expect(jumps.locator(`a[href="#guide-unit-u${unit.unit}"]`)).toBeVisible();
    }
    const form = page.getByRole('form', { name: '차시 번호로 찾기' });
    await form.getByLabel('차시 번호', { exact: true }).fill('1-2-3');
    await form.getByRole('button', { name: '찾아가기' }).click();
    const target = page.locator('[data-guide-index="1-2-3"]');
    await expect(target).toBeInViewport();
    await expect(target.locator('a').first()).toBeFocused();
    await form.getByLabel('차시 번호', { exact: true }).fill('9-9-9');
    await form.getByRole('button', { name: '찾아가기' }).click();
    await expect(form.locator('[data-guide-find-message]')).toContainText('찾지 못했어요');
  });

  test('자료 카드는 아이콘이 있고 카드 어디를 눌러도 열린다', async ({ page }) => {
    await page.goto(at(TEACHER_PATHS.home));
    const first = TEACHER_PAGES[0];
    const card = page.locator(`[data-teacher-card="${first.id}"]`);
    await expect(card.locator('svg[data-icon]')).toHaveCount(1);
    await card.locator('.teacher-card__description').click({ force: true });
    await expect(page).toHaveURL(new RegExp(`${first.href}$`, 'u'));
  });

  test('공용 PC 확인표(다섯 줄)와 교사용 시작하기·설정에 본 차시와 "다 했어요" 표시가 남는 곳이 적혀 있다', async ({ page }) => {
    await page.goto(at(TEACHER_PATHS.home));
    const shared = page.locator('section[aria-labelledby="shared-pc"]');
    await expect(shared.locator('[data-shared-pc-checklist] > li')).toHaveCount(5);
    await expect(shared).toContainText('본 차시와 "다 했어요" 표시');
    await page.goto(getPage('start-teacher').href);
    await expect(page.locator('h2#shared-pc + ul')).toContainText('본 차시와 "다 했어요" 표시');
    await page.goto(getPage('settings').href);
    await expect(page.getByRole('main')).toContainText('본 차시와 "다 했어요" 표시');
  });
});

// ── 판 1.7.0(Z3, 미해결 258): 채점 기준 표만 인쇄하거나 복사한다 ──
test.describe('채점 기준 표 인쇄·복사(판 1.7.0 Z3)', () => {
  test.skip(({ isMobile, browserName }) => isMobile || browserName !== 'chromium', '데스크톱 Chromium에서만 확인한다(클립보드 권한)');

  /** 차시 쪽에서 교사용 접기를 연다 */
  async function openTeacherBox(page: Page) {
    const box = page.locator('details.box--teacher').first();
    await box.locator('summary').first().click();
    await expect(box).toHaveAttribute('open', '');
    return box;
  }

  test('차시 교사용 칸 맨 위(한눈에 보기)에 [표 인쇄]·[표 복사]가 있고, 복사하면 탭으로 나눈 표가 클립보드에 들어간다', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(at('/learn/u2/2-1-2/'));
    const box = await openTeacherBox(page);
    const tools = box.locator('[data-rubric-tools]');
    await expect(tools).toBeVisible();
    await expect(tools.getByRole('button', { name: '표 인쇄' })).toBeVisible();
    // 단추는 한눈에 보기 상자 안에 있다
    await expect(box.locator('[data-lesson-teacher-summary] [data-rubric-tools]')).toHaveCount(1);
    await tools.getByRole('button', { name: '표 복사' }).click();
    await expect(tools.locator('[data-rubric-status]')).toContainText('표를 복사했어요');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    // Windows의 클립보드는 줄바꿈을 \r\n으로 바꿔 돌려준다(붙여 넣는 프로그램은 둘 다 받는다)
    const lines = copied.split(/\r?\n/u);
    expect(lines[0]).toBe(['관찰 항목', '잘함', '보통', '노력 요함'].join('\t'));
    expect(lines.length, '머리 줄 + 관찰 항목 2~3줄').toBeGreaterThanOrEqual(3);
    expect(lines.length).toBeLessThanOrEqual(4);
    for (const line of lines) {
      expect(line.split('\t'), line).toHaveLength(4);
    }
    // 화면의 표와 같은 글이다
    const firstCell = (await box.locator('h3:has-text("채점 기준") ~ table').first().locator('tbody tr').first().locator('td, th').first().innerText()).trim();
    expect(lines[1]?.split('\t')[0]).toBe(firstCell.replace(/\s+/gu, ' '));
  });

  test('[표 인쇄]는 이 표만 담은 인쇄 상자를 붙이고, 인쇄 화면에서는 쪽의 나머지를 숨기며, 인쇄가 끝나면 치운다', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __printed: unknown[] }).__printed = [];
      window.print = () => {
        const root = document.querySelector('[data-rubric-print-root]');
        (window as unknown as { __printed: unknown[] }).__printed.push({
          attribute: document.documentElement.hasAttribute('data-rubric-printing'),
          heading: root?.querySelector('h1')?.textContent ?? '',
          rows: root?.querySelectorAll('tr').length ?? 0,
          ids: root?.querySelectorAll('[id]').length ?? 0,
        });
      };
    });
    await page.goto(at('/learn/u2/2-1-2/'));
    const box = await openTeacherBox(page);
    await box.locator('[data-rubric-tools]').getByRole('button', { name: '표 인쇄' }).click();
    const printed = await page.evaluate(() => (window as unknown as { __printed: Record<string, unknown>[] }).__printed);
    expect(printed).toHaveLength(1);
    expect(printed[0]?.attribute).toBe(true);
    expect(String(printed[0]?.heading)).toMatch(/2-1-2.*채점 기준$/u);
    expect(Number(printed[0]?.rows)).toBeGreaterThanOrEqual(3);
    expect(printed[0]?.ids, '복사본에는 id가 없다').toBe(0);
    // 인쇄 화면(print 미디어)에서는 인쇄 상자만 보인다
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('[data-rubric-print-root]')).toBeVisible();
    await expect(page.locator('main#main-content')).toBeHidden();
    await expect(page.locator('header').first()).toBeHidden();
    await expect(page.locator('[data-rubric-print-root] table tbody tr').first()).toBeVisible();
    // 인쇄가 끝났다는 신호가 오면 상자와 표시를 치운다 — 그 뒤의 일반 인쇄는 쪽 전체다
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(page.locator('[data-rubric-print-root]')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-rubric-printing');
    await expect(page.locator('main#main-content')).toBeVisible();
    await page.emulateMedia({ media: 'screen' });
  });

  test('지도 요약 쪽(/teacher/guides/uN/)은 채점 기준 표가 있는 차시마다 단추 줄이 있고, 단추가 가리키는 제목과 표가 있다', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    for (const unit of learnUnits) {
      await page.goto(at(guidesUnitPath(unit.unit)));
      const bars = page.locator('[data-rubric-tools]');
      const headings = page.locator('.guide__body h3', { hasText: '채점 기준' });
      await expect(bars, `${unit.unit}단원 단추 줄`).toHaveCount(await headings.count());
      for (const bar of await bars.all()) {
        const id = (await bar.getAttribute('data-rubric-target')) ?? '';
        expect(id, '표 제목 id').not.toBe('');
        await expect(page.locator(`h3[id="${id}"]`), id).toHaveCount(1);
        await expect(bar).toBeVisible();
        // 이 단추 줄이 가리키는 제목 다음에 표가 있다
        expect(await page.locator(`h3[id="${id}"] ~ table`).count(), id).toBeGreaterThan(0);
      }
    }
    // 2단원: 단추 이름에 차시 이름이 들어 있어 낭독기에서 어느 차시의 표인지 알 수 있다
    await page.goto(at(guidesUnitPath(2)));
    const second = page.getByRole('button', { name: /^2-1-3 .*채점 기준 표 복사$/u });
    await second.scrollIntoViewIfNeeded();
    await second.click();
    const bar = page.locator('[data-rubric-tools]', { has: second });
    await expect(bar.locator('[data-rubric-status]')).toContainText('표를 복사했어요');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.split(/\r?\n/u)[0]).toBe(['관찰 항목', '잘함', '보통', '노력 요함'].join('\t'));
  });

  test('채점 기준 표가 없는 차시(대단원 마무리)에는 단추 줄이 없다', async ({ page }) => {
    await page.goto(at('/learn/u2/review/'));
    await expect(page.locator('[data-rubric-tools]')).toHaveCount(0);
  });
});
