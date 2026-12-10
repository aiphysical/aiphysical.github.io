/**
 * 차시 본문 HTML(마크다운을 바꾼 결과)을 SPEC §7.2 차시 틀 8칸으로 나누고,
 * 예제 코드와 확인 퀴즈가 들어갈 자리를 정한다(PLAN §2.6·§8.1 P1-06). 순수 함수라 Vitest로 검사한다.
 *
 * 마크다운을 쓰는 사람의 약속
 * - 8칸은 ## 제목으로 이 순서대로 쓴다: 학습목표 · 왜 배울까 · 핵심 개념 · 따라 하기 · 바꿔 보기 · 도전 과제 · 확인 퀴즈 · 교사용
 *   띄어쓰기는 달라도 된다("학습 목표"도 학습목표). 빠지거나 순서가 다르면 빌드 로그에 경고만 남긴다(PD-35).
 * - frontmatter examples의 예제 코드가 들어갈 자리에 ::예제 를 한 줄로 따로 적는다. 적지 않으면 따라하기 칸 끝에 붙는다.
 *   예제가 여럿이면 ::예제[1] ::예제[2]처럼 번호(examples의 차례, 1부터)를 붙여 예제마다 자리를 따로 정할 수 있다 —
 *   "코드 읽기(예제 n) → 예제 n 코드"처럼 설명 바로 아래에 그 코드가 오게 한다(2026-09-25 Phase 5 검토 중요 1: 코드 읽기 목록과
 *   코드가 다섯 화면 넘게 떨어져 있었다). ::예제[2,3]처럼 여럿을 한자리에, 번호 없는 ::예제는 "아직 자리를 정하지 않은 나머지 모두"다.
 *   번호로 자리를 정하지 않은 예제가 남았는데 번호 없는 ::예제가 없으면 따라하기 칸 끝에 붙이고 경고한다.
 * - frontmatter quiz의 퀴즈가 들어갈 자리에 ::퀴즈 를 한 줄로 따로 적는다. 적지 않으면 확인 퀴즈 칸 끝에 붙는다.
 *   (두 표시는 어떤 remark 플러그인도 처리하지 않는 지시문이라 remark-boxes가 <p>::예제</p> 글자로 되돌려 둔다.
 *    상자·목록 안에 적은 표시는 쓰지 않고 지운다.)
 * - 그림·링크 주소는 사이트 뿌리부터 적는다: ![설명](/images/lessons/u1/그림.webp), [용어사전](/glossary/)
 *   이 파일이 base를 붙인다(하위 경로로 빌드했을 때 — 공개 사이트는 판 1.10.0부터 도메인 뿌리라 붙는 것이 없다). base는 src/config/site.ts 한 곳에서만 정한다(DECISIONS C7).
 * - "핵심 개념" 칸에 ### 소제목이 3개 이상이면 둘째부터 이 파일이 빌드 때 <details class="more concepts-fold">로 감싼다(판 1.6.0 C174 — 마크다운은 그대로).
 *   소제목 id는 그대로라 #링크로 오면 상자가 저절로 열리고(details.ts), 수업 화면(present.ts)은 상자를 펼친 채 ###마다 한 장씩 보여 준다.
 * - 교사용 접기(:::교사용) 제목 줄 바로 아래에는 "한눈에 보기" 요약 줄 자리(teacher-summary), 맨 끝에는 "이 차시의 원고와 자료" 자리(teacher)가 저절로 들어간다.
 */
import { BASE_PATH, withBase } from '../../lib/url.ts';

/** 차시 틀 8칸(SPEC §7.2). 적힌 순서가 틀의 순서다. */
export const LESSON_SECTIONS = [
  { key: 'goals', title: '학습목표' },
  { key: 'why', title: '왜 배울까' },
  { key: 'concepts', title: '핵심 개념' },
  { key: 'follow', title: '따라 하기' },
  { key: 'try', title: '바꿔 보기' },
  { key: 'challenge', title: '도전 과제' },
  { key: 'quiz', title: '확인 퀴즈' },
  { key: 'teacher', title: '교사용' },
] as const;

export type LessonSectionKey = (typeof LESSON_SECTIONS)[number]['key'];
export type LessonSlot = 'examples' | 'quiz';
/**
 * 본문 조각의 자리 종류. examples·quiz는 마크다운 표시 줄(::예제·::퀴즈)로 정하고,
 * teacher는 이 파일이 교사용 접기(:::교사용 상자) 맨 끝에 저절로 넣는다(원고·성취기준·원본 안내 — LessonTeacherInfo.astro, P5-02).
 * teacher-summary는 같은 접기 맨 위(제목 줄 바로 아래)에 저절로 넣는 "한눈에 보기" 줄이다(퀴즈 정답·바로 가기 — LessonTeacherSummary.astro, 판 1.6.0 C175).
 */
export type LessonPartSlot = LessonSlot | 'teacher' | 'teacher-summary';

/** 마크다운에 한 줄로 적는 자리 표시 */
export const LESSON_MARKERS: Readonly<Record<LessonSlot, string>> = Object.freeze({ examples: '::예제', quiz: '::퀴즈' });

/** 자리 표시가 없을 때 붙는 칸 */
const SLOT_SECTION: Readonly<Record<LessonSlot, LessonSectionKey>> = Object.freeze({ examples: 'follow', quiz: 'quiz' });
const SLOT_FIELD: Readonly<Record<LessonSlot, string>> = Object.freeze({ examples: 'examples', quiz: 'quiz' });

export type LessonBodyPart =
  | { readonly type: 'html'; readonly html: string }
  | {
      readonly type: 'slot';
      readonly slot: LessonPartSlot;
      /** examples 자리에서 그릴 예제의 차례(0부터, frontmatter examples 기준). 적힌 순서대로 그린다 */
      readonly examples?: readonly number[];
      /** teacher-summary 자리에서 바로 가기로 보일 교사용 ### 제목들(id가 있는 것만) */
      readonly headings?: readonly TeacherHeading[];
    };

/** 교사용 접기 안의 ### 제목 하나(요약 줄의 바로 가기) */
export interface TeacherHeading {
  readonly id: string;
  readonly title: string;
}

export interface LessonBodySection {
  readonly key?: LessonSectionKey;
  /** ## 제목의 id(목차 링크에 쓴다) */
  readonly id?: string;
  readonly title: string;
  /** 마크다운에 없어서 이 파일이 만든 칸인지 */
  readonly generated: boolean;
  readonly parts: readonly LessonBodyPart[];
}

export interface LessonBodyPlan {
  /** 첫 ## 제목 앞의 글 */
  readonly intro: readonly LessonBodyPart[];
  readonly sections: readonly LessonBodySection[];
  /** 빌드 로그에 남길 경고(차시 파일 경로는 부르는 쪽이 붙인다) */
  readonly warnings: readonly string[];
  /** "핵심 개념" 칸의 ### 소제목 수(접기 전 기준 — "이 차시에서 할 일" 카드의 "개념 n가지"). 칸이 없으면 0. 교과서 쪽(book-html.ts)은 채우지 않는다 */
  readonly conceptTopics?: number;
  /** 핵심 개념 칸에서 둘째 ### 이후를 접었는지(판 1.6.0 C174) */
  readonly conceptsFolded?: boolean;
}

export interface LessonBodyOptions {
  /** frontmatter examples 개수 */
  readonly exampleCount: number;
  /** frontmatter quiz 문항 수 */
  readonly quizCount: number;
  /** 8칸 틀 검사(빠진 칸·순서·퀴즈 3문항·교사용 상자)를 할지. 읽기 자료·대단원 마무리는 false */
  readonly checkTemplate: boolean;
  /**
   * 교사용 접기 끝에 teacher 자리(원고·성취기준·원본 안내)를 넣을지(차시 페이지는 true).
   * :::교사용 상자가 없으면 교사용 칸 끝에, 교사용 칸도 없으면 넣지 않는다.
   */
  readonly teacherInfo?: boolean;
  /**
   * "핵심 개념" 칸에서 둘째 ### 이후를 접을지(기본 true — 판 1.6.0 C174). false면 칸을 그대로 두고 소제목 수도 세지 않는다.
   * 차시 틀 검사(lesson-rules.ts)가 접지 않은 원래 HTML을 볼 때 쓴다.
   */
  readonly foldConcepts?: boolean;
}

function squash(text: string): string {
  return text.normalize('NFC').replace(/\s+/gu, '');
}

/** ## 제목 글자로 8칸 가운데 어느 칸인지 찾는다. "학습 목표", "1. 학습목표", "교사용 안내"도 알아본다. */
export function sectionKeyFromHeading(text: string): LessonSectionKey | undefined {
  const plain = squash(text).replace(/^(?:\d+[.)]|[①-⑧])/u, '');
  if (plain.startsWith('교사용')) {
    return 'teacher';
  }
  return LESSON_SECTIONS.find((section) => squash(section.title) === plain)?.key;
}

function sectionIndex(key: LessonSectionKey): number {
  return LESSON_SECTIONS.findIndex((section) => section.key === key);
}

function sectionTitle(key: LessonSectionKey): string {
  return LESSON_SECTIONS[sectionIndex(key)]?.title ?? key;
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = Object.freeze({
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
});

/** 제목·속성 글자에 흔히 나오는 HTML 문자 참조를 글자로 되돌린다. */
export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/giu, (whole: string, decimal?: string, hex?: string, name?: string) => {
    if (decimal) {
      return String.fromCodePoint(Number(decimal));
    }
    if (hex) {
      return String.fromCodePoint(Number.parseInt(hex, 16));
    }
    return (name && NAMED_ENTITIES[name.toLowerCase()]) ?? whole;
  });
}

function escapeHtml(text: string): string {
  return text.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

/** 상자(div·details)·목록·표·코드 블록처럼 안에 다른 글을 품는 태그 */
const NESTING_TAG = /<(\/?)(div|details|section|article|aside|blockquote|figure|nav|ul|ol|table|pre)\b[^>]*>/giu;

interface Match {
  readonly index: number;
  readonly text: string;
  /** 감싸는 태그 밖(맨 위 단계)에 있는지 */
  readonly topLevel: boolean;
}

/** html에서 pattern과 맞는 곳을 찾고, 감싸는 태그 밖인지 함께 알려 준다. */
export function findMatches(html: string, pattern: RegExp): Match[] {
  const ends: [number, number][] = [];
  let depth = 0;
  for (const tag of html.matchAll(new RegExp(NESTING_TAG.source, 'giu'))) {
    depth = Math.max(0, depth + (tag[1] === '/' ? -1 : 1));
    ends.push([(tag.index ?? 0) + tag[0].length, depth]);
  }
  const depthAt = (index: number): number => {
    let current = 0;
    for (const [end, value] of ends) {
      if (end > index) {
        break;
      }
      current = value;
    }
    return current;
  };
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  return [...html.matchAll(new RegExp(pattern.source, flags))].map((match) => ({
    index: match.index ?? 0,
    text: match[0],
    topLevel: depthAt(match.index ?? 0) === 0,
  }));
}

export interface HtmlSection {
  readonly key?: LessonSectionKey;
  readonly id?: string;
  readonly title: string;
  /** ## 제목(<h2>)부터 다음 ## 제목 앞까지 */
  readonly html: string;
}

/** 맨 위 단계의 <h2>마다 칸을 나눈다. 상자 안의 h2는 칸을 나누지 않는다. */
export function splitHtmlSections(html: string): { intro: string; sections: HtmlSection[] } {
  const starts = findMatches(html, /<h2\b[^>]*>/iu)
    .filter((match) => match.topLevel)
    .map((match) => match.index);
  if (starts.length === 0) {
    return { intro: html, sections: [] };
  }
  const sections = starts.map((start, position) => {
    const chunk = html.slice(start, starts[position + 1] ?? html.length);
    const open = /^<h2\b([^>]*)>/iu.exec(chunk);
    const closeIndex = chunk.search(/<\/h2>/iu);
    const inner = open && closeIndex >= 0 ? chunk.slice(open[0].length, closeIndex) : '';
    const title = decodeHtmlEntities(inner.replace(/<[^>]*>/gu, ''))
      .replace(/\s+/gu, ' ')
      .trim();
    const idMatch = /\sid="([^"]*)"/iu.exec(open?.[1] ?? '');
    return {
      key: sectionKeyFromHeading(title),
      id: idMatch?.[1] ? decodeHtmlEntities(idMatch[1]) : undefined,
      title,
      html: chunk,
    };
  });
  return { intro: html.slice(0, starts[0]), sections };
}

/** src·href·poster의 사이트 뿌리 주소(/로 시작, //는 제외)에 base를 붙인다. 이미 base가 붙은 주소는 그대로 둔다. */
export function rewriteRootRelativeUrls(html: string): { html: string; warnings: string[] } {
  const warnings: string[] = [];
  const baseWithoutSlash = BASE_PATH.slice(0, -1);
  const rewritten = html.replace(
    /(\s(?:src|href|poster)=")(\/(?!\/)[^"]*)"/giu,
    (whole: string, prefix: string, url: string) => {
      // 이미 base가 붙은 주소는 그대로 둔다. 사이트 뿌리로 빌드하면(공개 사이트 — 판 1.10.0, C247) 붙일 것이 없지만, 그래도 withBase()를 거쳐
      // 하위 경로 빌드와 같은 모양(쪽 주소 끝 /)을 내고 ".."이 든 주소를 경고로 알린다(차시 틀 검사가 오류로 본다 — lesson-rules.ts).
      if (BASE_PATH !== '/' && (url.startsWith(BASE_PATH) || url === baseWithoutSlash)) {
        return whole;
      }
      try {
        return `${prefix}${withBase(decodeHtmlEntities(url)).replace(/&/gu, '&amp;')}"`;
      } catch (error) {
        warnings.push(`주소 "${url}"에 사이트 base를 붙이지 못했어요: ${error instanceof Error ? error.message : String(error)}`);
        return whole;
      }
    },
  );
  return { html: rewritten, warnings };
}

/** [그림 크게 보기] 링크(좁은 화면에서만 보인다 — LessonBody.astro 스타일) */
const ZOOM_LINK_CLASS = 'figure-zoom';

/**
 * 링크 글은 화면에 "그림 크게 보기"만 보이고, 화면 낭독기에는 그림의 대체 글을 덧붙여 읽힌다(숨긴 글 — global.css의 .visually-hidden).
 * 그림이 여럿인 차시에서 링크 목록으로 다니는 학생이 "그림 크게 보기"만 여러 번 듣고 어느 그림인지 모르던 것을 막는다
 * (WCAG 2.4.4 링크 목적, 2026-09-26 Phase 6 접근성 점검). 대체 글이 비었으면(꾸밈 그림) 덧붙이지 않는다.
 * 회로 그림(src/components/circuits/circuit-html.ts)도 이 링크를 그대로 쓴다 — 그래서 export한다(판 1.4.0 C5).
 */
export function zoomLink(src: string, alt: string | undefined): string {
  const name = alt?.trim() ? `<span class="visually-hidden">: ${alt.trim()}</span>` : '';
  return `<a class="${ZOOM_LINK_CLASS}" href="${src}" data-pagefind-ignore>그림 크게 보기${name}</a>`;
}

/** <img …> 태그의 alt 값(속성에 적힌 그대로 — 이미 HTML 글자 참조로 적혀 있어 글 자리에 그대로 넣어도 된다) */
function altOf(imageTag: string): string | undefined {
  return /\salt="([^"]*)"/iu.exec(imageTag)?.[1];
}

/**
 * 본문 그림(<figure>의 그림, 문단 하나에 그림 하나만 있는 마크다운 그림)에 [그림 크게 보기] 링크를 붙인다.
 * 휴대폰에서 폭 640 그림이 절반쯤으로 줄어 그림 속 글자가 8px 안팎이 되는데 확대할 방법이 없었다(2026-09-25 Phase 5 검토 사소 10).
 * 링크는 그림 파일 자체를 연다(브라우저가 원래 크기로 보이고 손가락으로 키울 수 있다). 넓은 화면에서는 숨긴다.
 * 사이트가 그린 SVG 그림은 자바스크립트가 있으면 파일 대신 이 쪽 안의 크게 보기 창으로 연다 — SVG 파일은 휴대폰 기본 창 폭(980px)으로
 * 그려져 본문보다 작게 보였다(figure-zoom.ts, 1.1.0 검토 반영). 링크 주소는 그대로 원래 그림이다(자바스크립트가 없으면 전처럼 파일).
 */
export function addImageZoomLinks(html: string): string {
  const withFigures = html.replace(/<figure>([\s\S]*?)<\/figure>/gu, (whole: string, inner: string) => {
    const image = /<img\b[^>]*>/iu.exec(inner)?.[0];
    const src = image ? /\ssrc="([^"]+)"/iu.exec(image)?.[1] : undefined;
    if (!image || !src || inner.includes(ZOOM_LINK_CLASS)) {
      return whole;
    }
    const link = zoomLink(src, altOf(image));
    return inner.includes('</figcaption>')
      ? `<figure>${inner.replace('</figcaption>', ` ${link}</figcaption>`)}</figure>`
      : `<figure>${inner}${link}</figure>`;
  });
  return withFigures.replace(
    /<p>(<img\b[^>]*\ssrc="([^"]+)"[^>]*>)<\/p>/giu,
    (_whole: string, image: string, src: string) => `<p>${image}${zoomLink(src, altOf(image))}</p>`,
  );
}

/**
 * 두 방향 표(맨 위 왼쪽 머리 칸이 빈 표 — 마크다운 `| | 가 | 나 |`)를 화면 낭독기가 읽기 좋게 고친다:
 * 빈 머리 칸은 보통 칸(<td>)으로, 몸통의 줄마다 첫 칸은 줄 머리(<th scope="row">)로. 그래야 칸마다 "줄 이름 + 열 이름"이 함께 읽힌다
 * (WCAG 1.3.1 — 마크다운 표는 줄 머리를 적을 방법이 없고, 빈 <th>는 이름 없는 머리 칸이 된다: axe empty-table-header,
 * 2026-09-26 Phase 6 접근성 점검에서 1-3-2의 MAR·EAR 비교 표로 찾음). 첫 머리 칸에 글이 있는 표는 그대로 둔다.
 */
export function markRowHeaderTables(html: string): string {
  return html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/giu, (table: string) => {
    const emptyCorner = /(<thead\b[^>]*>\s*<tr\b[^>]*>\s*)<th\b([^>]*)>\s*<\/th>/iu;
    if (!emptyCorner.test(table)) {
      return table;
    }
    const withCorner = table.replace(emptyCorner, (_whole: string, before: string, attrs: string) => `${before}<td${attrs}></td>`);
    return withCorner.replace(/<tbody\b[^>]*>[\s\S]*?<\/tbody>/iu, (body: string) =>
      body.replace(
        /(<tr\b[^>]*>\s*)<td\b([^>]*)>([\s\S]*?)<\/td>/giu,
        (_whole: string, before: string, attrs: string, content: string) => `${before}<th scope="row"${attrs}>${content}</th>`,
      ),
    );
  });
}

/** 글줄에 혼자 있는 링크에 붙는 클래스(LessonBody.astro가 눌리는 높이를 키운다) */
export const LINK_LINE_CLASS = 'lesson-link-line';

/**
 * 문단(<p>)이나 목록 칸(<li>)에 링크 하나뿐인 줄(앞뒤에 다른 글이 없는 링크)에 클래스를 붙인다(R2-018).
 * 이런 링크는 글줄 사이에 끼지 않고 혼자 한 줄이라 높이를 손가락 크기(44px)에 가깝게 키워도 앞뒤 줄을 가리지 않는다.
 * 글 속에 낀 링크("…은 [오류 사전]에서 찾아봐요")는 줄 간격 때문에 키울 수 없어 대신 CSS ::after로 눌리는 면만 넓힌다.
 * 용어 링크·[그림 크게 보기]·이미 클래스를 붙인 링크는 건드리지 않는다. 여러 번 불러도 같은 결과다.
 */
export function markLinkOnlyLines(html: string): string {
  return html.replace(
    /<(p|li)>(\s*)<a\b([^>]*)>((?:(?!<\/?a\b)[\s\S])*?)<\/a>(\s*)<\/\1>/gu,
    (whole: string, tag: string, before: string, attrs: string, inner: string, after: string) => {
      if (/glossary-term|figure-zoom|lesson-link-line/u.test(attrs)) {
        return whole;
      }
      const withClass = /\sclass="([^"]*)"/u.test(attrs)
        ? attrs.replace(/\sclass="([^"]*)"/u, (_m: string, names: string) => ` class="${names} ${LINK_LINE_CLASS}"`)
        : `${attrs} class="${LINK_LINE_CLASS}"`;
      return `<${tag}>${before}<a${withClass}>${inner}</a>${after}</${tag}>`;
    },
  );
}

/** 본문 그림은 화면에 가까워질 때 받는다(학습 페이지 속도, SPEC §9). */
export function addLazyImageLoading(html: string): string {
  return html.replace(/<img\b(?![^>]*\sloading=)/giu, '<img loading="lazy" decoding="async"');
}

/** github-slugger와 같은 방식의 간단한 제목 id(칸을 새로 만들 때만 쓴다) */
function headingId(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/gu, '-');
}

interface WorkingSection {
  key?: LessonSectionKey;
  id?: string;
  title: string;
  generated: boolean;
  intro: boolean;
  parts: LessonBodyPart[];
}

/** 이웃한 html 조각을 하나로 잇고 빈 조각을 뺀다(표시 줄을 지운 자리에서 조각이 쪼개지므로). */
function mergeHtmlParts(parts: readonly LessonBodyPart[]): LessonBodyPart[] {
  const merged: LessonBodyPart[] = [];
  for (const part of parts) {
    const last = merged[merged.length - 1];
    if (part.type === 'html' && last?.type === 'html') {
      merged[merged.length - 1] = { type: 'html', html: last.html + part.html };
    } else {
      merged.push(part);
    }
  }
  return merged.filter((part) => part.type !== 'html' || part.html !== '');
}

function placeSlot(blocks: WorkingSection[], slot: LessonSlot, enabled: boolean, warnings: string[]): void {
  const marker = LESSON_MARKERS[slot];
  const pattern = new RegExp(`<p>\\s*${escapeRegExp(marker)}\\s*</p>\\n?`, 'u');
  let placed = false;
  let found = 0;
  let duplicates = 0;
  let nested = 0;

  for (const block of blocks) {
    block.parts = block.parts.flatMap((part): LessonBodyPart[] => {
      if (part.type !== 'html') {
        return [part];
      }
      const matches = findMatches(part.html, pattern);
      if (matches.length === 0) {
        return [part];
      }
      const pieces: LessonBodyPart[] = [];
      let cursor = 0;
      for (const match of matches) {
        found += 1;
        pieces.push({ type: 'html', html: part.html.slice(cursor, match.index) });
        cursor = match.index + match.text.length;
        if (!enabled) {
          continue;
        }
        if (!match.topLevel) {
          nested += 1;
        } else if (placed) {
          duplicates += 1;
        } else {
          pieces.push({ type: 'slot', slot });
          placed = true;
        }
      }
      pieces.push({ type: 'html', html: part.html.slice(cursor) });
      return pieces;
    });
    block.parts = mergeHtmlParts(block.parts);
  }

  if (!enabled) {
    if (found > 0) {
      warnings.push(`${marker} 줄이 있지만 frontmatter ${SLOT_FIELD[slot]}가 비어 있어 그 줄을 지웠어요.`);
    }
    return;
  }
  if (duplicates > 0) {
    warnings.push(`${marker} 줄은 한 번만 적어요. 두 번째부터는 지웠어요.`);
  }
  if (nested > 0) {
    warnings.push(`${marker} 줄은 상자·목록 밖에 한 줄로 따로 적어요. 안에 적은 줄은 지웠어요.`);
  }
  if (placed) {
    return;
  }

  const targetKey = SLOT_SECTION[slot];
  const target = blocks.find((block) => !block.intro && block.key === targetKey);
  if (target) {
    target.parts.push({ type: 'slot', slot });
    return;
  }

  const title = sectionTitle(targetKey);
  const usedIds = new Set(blocks.map((block) => block.id));
  let id = headingId(title);
  for (let suffix = 1; usedIds.has(id); suffix += 1) {
    id = `${headingId(title)}-${suffix}`;
  }
  const generated: WorkingSection = {
    key: targetKey,
    id,
    title,
    generated: true,
    intro: false,
    parts: [
      { type: 'html', html: `<h2 id="${escapeHtml(id)}">${escapeHtml(title)}</h2>\n` },
      { type: 'slot', slot },
    ],
  };
  const order = sectionIndex(targetKey);
  const insertAt = blocks.findIndex((block) => !block.intro && block.key !== undefined && sectionIndex(block.key) > order);
  blocks.splice(insertAt < 0 ? blocks.length : insertAt, 0, generated);
  warnings.push(`"${title}" 칸(## ${title})이 없어서 칸을 만들어 넣었어요.`);
}

/** ::예제 / ::예제[1] / ::예제[2,3] 표시 줄(remark-boxes가 <p> 글자로 되돌려 둔 것) */
const EXAMPLE_MARKER = /<p>\s*::예제(?:\[([^\]<]*)\])?\s*<\/p>\n?/u;

/** "1", "2, 3" → [0], [1, 2](0부터). 숫자가 아닌 조각이 있으면 undefined */
function parseExampleNumbers(label: string): number[] | undefined {
  const pieces = label
    .split(/[,\s]+/u)
    .map((piece) => piece.trim())
    .filter((piece) => piece !== '');
  if (pieces.length === 0 || pieces.some((piece) => !/^\d+$/u.test(piece))) {
    return undefined;
  }
  return pieces.map((piece) => Number(piece) - 1);
}

/**
 * 예제 자리를 정한다(::예제·::예제[n]). placeSlot과 같은 약속(상자·목록 안의 표시는 지우고 경고, examples가 비면 표시를 지움)에
 * 번호 자리를 더했다 — 파일 머리말 "마크다운을 쓰는 사람의 약속" 참고.
 */
function placeExampleSlots(blocks: WorkingSection[], exampleCount: number, warnings: string[]): void {
  const marker = LESSON_MARKERS.examples;
  const enabled = exampleCount > 0;
  const placed = new Set<number>();
  // 번호 없는 ::예제 자리(나머지 모두). 콜백 안에서 채우므로 객체에 담는다(let은 TypeScript 흐름 분석이 undefined로 좁혀 버린다).
  const rest: { part?: { type: 'slot'; slot: 'examples'; examples: number[] } } = {};
  let found = 0;
  let nested = 0;
  let duplicates = 0;
  const problems: string[] = [];

  for (const block of blocks) {
    block.parts = block.parts.flatMap((part): LessonBodyPart[] => {
      if (part.type !== 'html') {
        return [part];
      }
      const matches = findMatches(part.html, EXAMPLE_MARKER);
      if (matches.length === 0) {
        return [part];
      }
      const pieces: LessonBodyPart[] = [];
      let cursor = 0;
      for (const match of matches) {
        found += 1;
        pieces.push({ type: 'html', html: part.html.slice(cursor, match.index) });
        cursor = match.index + match.text.length;
        if (!enabled) {
          continue;
        }
        if (!match.topLevel) {
          nested += 1;
          continue;
        }
        const label = EXAMPLE_MARKER.exec(match.text)?.[1];
        if (label === undefined) {
          if (rest.part) {
            duplicates += 1;
            continue;
          }
          rest.part = { type: 'slot', slot: 'examples', examples: [] };
          pieces.push(rest.part);
          continue;
        }
        const numbers = parseExampleNumbers(decodeHtmlEntities(label));
        if (!numbers) {
          problems.push(`${marker}[${label}]의 대괄호에는 예제 번호(1부터)만 적어요. 예: ${marker}[1], ${marker}[2,3]`);
          continue;
        }
        const indexes: number[] = [];
        for (const index of numbers) {
          if (index < 0 || index >= exampleCount) {
            problems.push(`${marker}[${index + 1}] — frontmatter examples에는 예제가 ${exampleCount}개라 ${index + 1}번 예제가 없어요.`);
          } else if (placed.has(index)) {
            problems.push(`${index + 1}번 예제의 자리(${marker}[${index + 1}])를 두 번 적었어요. 한 번만 적어요.`);
          } else {
            placed.add(index);
            indexes.push(index);
          }
        }
        if (indexes.length > 0) {
          pieces.push({ type: 'slot', slot: 'examples', examples: indexes });
        }
      }
      pieces.push({ type: 'html', html: part.html.slice(cursor) });
      return pieces;
    });
    block.parts = mergeHtmlParts(block.parts);
  }

  if (!enabled) {
    if (found > 0) {
      warnings.push(`${marker} 줄이 있지만 frontmatter examples가 비어 있어 그 줄을 지웠어요.`);
    }
    return;
  }
  warnings.push(...problems);
  if (duplicates > 0) {
    warnings.push(`번호 없는 ${marker} 줄은 한 번만 적어요. 두 번째부터는 지웠어요.`);
  }
  if (nested > 0) {
    warnings.push(`${marker} 줄은 상자·목록 밖에 한 줄로 따로 적어요. 안에 적은 줄은 지웠어요.`);
  }

  const remaining = Array.from({ length: exampleCount }, (_, index) => index).filter((index) => !placed.has(index));
  const restPart = rest.part;
  if (restPart) {
    restPart.examples.push(...remaining);
    if (remaining.length === 0) {
      // 번호 없는 ::예제가 남은 예제 없이 비었다 — 그 자리는 그리지 않는다.
      for (const block of blocks) {
        block.parts = mergeHtmlParts(block.parts.filter((part) => part !== restPart));
      }
    }
    return;
  }
  if (remaining.length === 0) {
    return;
  }
  if (placed.size > 0) {
    warnings.push(
      `예제 ${remaining.map((index) => index + 1).join(', ')}번의 자리 표시(${marker}[번호])가 없어서 따라 하기 칸 끝에 붙였어요. 설명 바로 아래에 ${marker}[${(remaining[0] ?? 0) + 1}]처럼 적어요.`,
    );
  }
  const target = blocks.find((block) => !block.intro && block.key === 'follow');
  if (target) {
    target.parts.push({ type: 'slot', slot: 'examples', examples: remaining });
    return;
  }
  const title = sectionTitle('follow');
  const usedIds = new Set(blocks.map((block) => block.id));
  let id = headingId(title);
  for (let suffix = 1; usedIds.has(id); suffix += 1) {
    id = `${headingId(title)}-${suffix}`;
  }
  const order = sectionIndex('follow');
  const insertAt = blocks.findIndex((block) => !block.intro && block.key !== undefined && sectionIndex(block.key) > order);
  blocks.splice(insertAt < 0 ? blocks.length : insertAt, 0, {
    key: 'follow',
    id,
    title,
    generated: true,
    intro: false,
    parts: [
      { type: 'html', html: `<h2 id="${escapeHtml(id)}">${escapeHtml(title)}</h2>\n` },
      { type: 'slot', slot: 'examples', examples: remaining },
    ],
  });
  warnings.push(`"${title}" 칸(## ${title})이 없어서 칸을 만들어 넣었어요.`);
}

/** html에서 index에 있는 여는 태그(상자·목록 등)와 짝이 맞는 닫는 태그의 시작 위치. 못 찾으면 -1 */
function matchingCloseIndex(html: string, openIndex: number): number {
  let depth = 0;
  for (const tag of html.slice(openIndex).matchAll(new RegExp(NESTING_TAG.source, 'giu'))) {
    depth += tag[1] === '/' ? -1 : 1;
    if (depth === 0) {
      return openIndex + (tag.index ?? 0);
    }
  }
  return -1;
}

/** 맨 위 단계 <h3>의 제목(id가 있는 것만)을 차례대로 읽는다 — 교사용 접기 요약 줄의 바로 가기에 쓴다 */
export function topLevelH3Headings(html: string): TeacherHeading[] {
  const starts = findMatches(html, /<h3\b[^>]*>/iu).filter((match) => match.topLevel);
  const headings: TeacherHeading[] = [];
  for (const match of starts) {
    const chunk = html.slice(match.index);
    const open = /^<h3\b([^>]*)>/iu.exec(chunk);
    const closeIndex = chunk.search(/<\/h3>/iu);
    const id = /\sid="([^"]*)"/iu.exec(open?.[1] ?? '')?.[1];
    if (!open || closeIndex < 0 || !id) {
      continue;
    }
    const title = decodeHtmlEntities(chunk.slice(open[0].length, closeIndex).replace(/<[^>]*>/gu, ''))
      .replace(/\s+/gu, ' ')
      .trim();
    headings.push({ id: decodeHtmlEntities(id), title });
  }
  return headings;
}

/**
 * 교사용 칸의 :::교사용 상자 맨 끝(</details> 앞)에 teacher 자리를, 맨 위(제목 줄 </summary> 바로 뒤)에 teacher-summary 자리를 넣는다.
 * 요약 줄(판 1.6.0 C175)은 교사가 접기를 열자마자 퀴즈 정답과 평가·채점·지도안으로 가는 길을 한눈에 보게 하려는 것이다.
 */
function placeTeacherInfo(blocks: WorkingSection[]): void {
  const teacher = blocks.find((block) => !block.intro && block.key === 'teacher');
  if (!teacher) {
    return;
  }
  for (let index = teacher.parts.length - 1; index >= 0; index -= 1) {
    const part = teacher.parts[index];
    if (part?.type !== 'html') {
      continue;
    }
    const opens = findMatches(part.html, /<details\b[^>]*\bclass="(?:[^"]*\s)?box--teacher(?:\s[^"]*)?"[^>]*>/iu).filter(
      (match) => match.topLevel,
    );
    const last = opens[opens.length - 1];
    if (!last) {
      continue;
    }
    const close = matchingCloseIndex(part.html, last.index);
    if (close < 0) {
      continue;
    }
    // 제목 줄(<summary>…</summary>) 바로 뒤. 제목 줄이 없으면 여는 태그 바로 뒤.
    const afterOpen = last.index + last.text.length;
    const summary = /^\s*<summary\b[^>]*>[\s\S]*?<\/summary>/iu.exec(part.html.slice(afterOpen, close));
    const topAt = afterOpen + (summary ? summary[0].length : 0);
    const headings = topLevelH3Headings(part.html.slice(topAt, close));
    teacher.parts.splice(
      index,
      1,
      { type: 'html', html: part.html.slice(0, topAt) },
      { type: 'slot', slot: 'teacher-summary', headings },
      { type: 'html', html: part.html.slice(topAt, close) },
      { type: 'slot', slot: 'teacher' },
      { type: 'html', html: part.html.slice(close) },
    );
    return;
  }
  teacher.parts.push({ type: 'slot', slot: 'teacher' });
}

/** 핵심 개념 칸에서 이 수 이상의 ### 소제목이 있으면 둘째부터 접는다(판 1.6.0 C174) */
export const CONCEPT_FOLD_MIN_TOPICS = 3;

/** 접힌 상자를 가리키는 표시(발표 모드가 펼쳐 한 단계씩 나누고, 시험이 찾는다) */
export const CONCEPT_FOLD_ATTR = 'data-concepts-fold';

export interface ConceptFold {
  readonly html: string;
  /** 맨 위 단계 ### 소제목 수(접기 전) */
  readonly topics: number;
  readonly folded: boolean;
}

/**
 * "핵심 개념" 칸 HTML(## 제목부터 칸 끝까지)에서 둘째 ### 소제목부터 끝까지를 `<details class="more">`로 감싼다.
 * 소제목이 3개 미만이면 그대로 둔다. 제목의 id는 그대로라 #링크로 오면 접기를 펼치고 그 자리로 간다(details.ts openDetailsFor).
 * 상자(.box) 안의 ###은 소제목으로 세지 않는다(맨 위 단계 것만). 순수 함수 — lesson-html.test.ts가 검사한다.
 */
export function foldConceptHtml(html: string): ConceptFold {
  const starts = findMatches(html, /<h3\b[^>]*>/iu)
    .filter((match) => match.topLevel)
    .map((match) => match.index);
  if (starts.length < CONCEPT_FOLD_MIN_TOPICS) {
    return { html, topics: starts.length, folded: false };
  }
  const titles = topLevelH3Headings(html.slice(starts[1] ?? 0)).map((heading) => heading.title);
  const hiddenCount = starts.length - 1;
  const names = titles.length > 0 ? `: ${titles.map(escapeHtml).join(' · ')}` : '';
  const summary = `<summary>개념 ${hiddenCount}가지 더 읽기${names}</summary>`;
  const at = starts[1] ?? html.length;
  return {
    html: `${html.slice(0, at)}<details class="more concepts-fold" ${CONCEPT_FOLD_ATTR}>${summary}\n${html.slice(at)}</details>\n`,
    topics: starts.length,
    folded: true,
  };
}

/** 핵심 개념 칸을 접는다. 칸 안에 자리 표시(예제·퀴즈)가 섞여 있으면 건드리지 않는다. */
function foldConceptSection(blocks: WorkingSection[]): { topics: number; folded: boolean } {
  const concepts = blocks.find((block) => !block.intro && block.key === 'concepts');
  if (!concepts || concepts.parts.length === 0 || !concepts.parts.every((part) => part.type === 'html')) {
    return { topics: 0, folded: false };
  }
  const joined = concepts.parts.map((part) => (part.type === 'html' ? part.html : '')).join('');
  const result = foldConceptHtml(joined);
  if (result.folded) {
    concepts.parts = [{ type: 'html', html: result.html }];
  }
  return { topics: result.topics, folded: result.folded };
}

function templateWarnings(blocks: readonly WorkingSection[], options: LessonBodyOptions): string[] {
  const warnings: string[] = [];
  const keyed = blocks.filter((block): block is WorkingSection & { key: LessonSectionKey } => !block.intro && block.key !== undefined);

  const present = new Set(keyed.map((block) => block.key));
  const missing = LESSON_SECTIONS.filter((section) => !present.has(section.key)).map((section) => section.title);
  if (missing.length > 0) {
    warnings.push(`빠진 칸이 있어요: ${missing.join(', ')} (차시 틀 8칸, SPEC §7.2)`);
  }

  const repeated = [...new Set(keyed.map((block) => block.key).filter((key, index, keys) => keys.indexOf(key) !== index))];
  if (repeated.length > 0) {
    warnings.push(`같은 칸이 두 번 있어요: ${repeated.map(sectionTitle).join(', ')}`);
  }

  const indexes = keyed.map((block) => sectionIndex(block.key));
  if (indexes.some((value, position) => position > 0 && value < (indexes[position - 1] ?? value))) {
    warnings.push(`칸 순서가 틀과 달라요. 순서: ${LESSON_SECTIONS.map((section) => section.title).join(' → ')}`);
  }

  const teacher = keyed.find((block) => block.key === 'teacher');
  if (teacher && !teacher.parts.some((part) => part.type === 'html' && /class="box box--teacher"/u.test(part.html))) {
    warnings.push('교사용 칸의 내용은 :::교사용 상자 안에 적어 접히게 해요.');
  }

  if (options.quizCount !== 3) {
    warnings.push(`확인 퀴즈는 3문항으로 적어요(지금 ${options.quizCount}문항).`);
  }
  return warnings;
}

/**
 * 차시 본문 HTML을 칸으로 나누고 예제·퀴즈 자리를 정한다.
 * 페이지는 intro → sections 순서로 html은 그대로, slot은 예제·퀴즈 컴포넌트로 그린다.
 */
export function planLessonBody(html: string, options: LessonBodyOptions): LessonBodyPlan {
  const warnings: string[] = [];
  const rewritten = rewriteRootRelativeUrls(markLinkOnlyLines(markRowHeaderTables(addImageZoomLinks(addLazyImageLoading(html)))));
  warnings.push(...rewritten.warnings);

  const { intro, sections } = splitHtmlSections(rewritten.html);
  const blocks: WorkingSection[] = [
    { title: '', generated: false, intro: true, parts: intro.trim() === '' ? [] : [{ type: 'html', html: intro }] },
    ...sections.map((section) => ({
      key: section.key,
      id: section.id,
      title: section.title,
      generated: false,
      intro: false,
      parts: [{ type: 'html', html: section.html } as LessonBodyPart],
    })),
  ];

  placeExampleSlots(blocks, options.exampleCount, warnings);
  placeSlot(blocks, 'quiz', options.quizCount > 0, warnings);
  if (options.teacherInfo) {
    placeTeacherInfo(blocks);
  }
  if (options.checkTemplate) {
    warnings.push(...templateWarnings(blocks, options));
  }
  const concepts = options.foldConcepts === false ? { topics: 0, folded: false } : foldConceptSection(blocks);

  const [introBlock, ...rest] = blocks;
  return {
    intro: introBlock?.parts ?? [],
    sections: rest.map(({ key, id, title, generated, parts }) => ({ key, id, title, generated, parts })),
    warnings,
    conceptTopics: concepts.topics,
    conceptsFolded: concepts.folded,
  };
}
