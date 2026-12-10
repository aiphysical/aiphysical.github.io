import { markdownConfigDefaults, unified } from '@astrojs/markdown-remark';
import remarkDirective from 'remark-directive';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addImageZoomLinks,
  addLazyImageLoading,
  CONCEPT_FOLD_ATTR,
  CONCEPT_FOLD_MIN_TOPICS,
  decodeHtmlEntities,
  foldConceptHtml,
  markLinkOnlyLines,
  markRowHeaderTables,
  planLessonBody,
  rewriteRootRelativeUrls,
  sectionKeyFromHeading,
  splitHtmlSections,
  topLevelH3Headings,
  type LessonBodyOptions,
  type LessonBodyPlan,
} from '../../../src/components/lesson/lesson-html.ts';
import remarkBoxes from '../../../src/lib/remark-boxes.mjs';
import remarkGlossary from '../../../src/lib/remark-glossary.mjs';
import { BASE_PATH, withBase } from '../../../src/lib/url.ts';

/** astro.config.mjs와 같은 플러그인 순서로 마크다운을 HTML로 바꾼다(차시 페이지가 받는 entry.rendered.html과 같은 모양). */
async function render(markdown: string): Promise<string> {
  const processor = unified({ remarkPlugins: [remarkDirective, remarkGlossary, remarkBoxes] as never });
  const renderer = await processor.createRenderer({ ...markdownConfigDefaults, syntaxHighlight: false });
  return (await renderer.render(markdown)).code;
}

interface FixtureOptions {
  exampleMarker?: boolean;
  quizMarker?: boolean;
  omit?: string[];
  followBody?: string;
  teacherBody?: string;
  quizBeforeTeacher?: boolean;
}

/** 8칸 차시 마크다운 */
function lessonMarkdown(options: FixtureOptions = {}): string {
  const { exampleMarker = true, quizMarker = true, omit = [], quizBeforeTeacher = true } = options;
  const quiz: [string, string] = ['확인 퀴즈', ['안내', quizMarker ? '::퀴즈' : ''].filter(Boolean).join('\n\n')];
  const teacher: [string, string] = ['교사용', options.teacherBody ?? ':::교사용\n### 지도안 요약\n요약\n:::'];
  const blocks: [string, string][] = [
    ['학습목표', '- 목표'],
    ['왜 배울까', '까닭'],
    ['핵심 개념', '개념'],
    ['따라하기', options.followBody ?? ['앞 글', exampleMarker ? '::예제' : '', ':::왜그럴까\n이유\n:::'].filter(Boolean).join('\n\n')],
    ['바꿔보기', ':::바꿔보기\n1. 하나\n:::'],
    ['도전 과제', '::::도전\n과제\n\n:::힌트\n힌트\n:::\n::::'],
    ...(quizBeforeTeacher ? [quiz, teacher] : [teacher, quiz]),
  ];
  return blocks
    .filter(([title]) => !omit.includes(title))
    .map(([title, body]) => `## ${title}\n\n${body}`)
    .join('\n\n');
}

const FULL: LessonBodyOptions = { exampleCount: 1, quizCount: 3, checkTemplate: true };

/** 칸마다 조각 모양만 뽑아 비교하기 쉽게 한다. */
function shape(plan: LessonBodyPlan): string[] {
  return plan.sections.map(
    (section) => `${section.key ?? '?'}[${section.parts.map((part) => (part.type === 'slot' ? part.slot : 'html')).join(',')}]`,
  );
}

function html(plan: LessonBodyPlan): string {
  return [...plan.intro, ...plan.sections.flatMap((section) => section.parts)]
    .map((part) => (part.type === 'html' ? part.html : `[${part.slot}]`))
    .join('');
}

describe('차시 틀 칸 이름(sectionKeyFromHeading)', () => {
  it('띄어쓰기·앞 번호가 달라도 8칸을 알아본다', () => {
    expect(sectionKeyFromHeading('학습 목표')).toBe('goals');
    expect(sectionKeyFromHeading('학습목표')).toBe('goals');
    expect(sectionKeyFromHeading('1. 왜 배울까')).toBe('why');
    expect(sectionKeyFromHeading('핵심개념')).toBe('concepts');
    expect(sectionKeyFromHeading('⑦ 확인 퀴즈')).toBe('quiz');
    expect(sectionKeyFromHeading('교사용 안내')).toBe('teacher');
    expect(sectionKeyFromHeading('참고 자료')).toBeUndefined();
  });
});

describe('자리 표시(::예제, ::퀴즈)와 마크다운 처리기의 약속', () => {
  it('처리하는 플러그인이 없는 ::예제·::퀴즈 줄은 <p> 글자로 남는다(remark-boxes가 되돌림)', async () => {
    expect(await render('::예제')).toContain('<p>::예제</p>');
    expect(await render('::퀴즈')).toContain('<p>::퀴즈</p>');
  });
});

describe('차시 본문 나누기(planLessonBody)', () => {
  it('8칸을 순서대로 나누고, ::예제·::퀴즈 자리에 예제·퀴즈를 넣는다(경고 없음)', async () => {
    const plan = planLessonBody(await render(lessonMarkdown()), FULL);
    expect(shape(plan)).toEqual([
      'goals[html]',
      'why[html]',
      'concepts[html]',
      'follow[html,examples,html]',
      'try[html]',
      'challenge[html]',
      'quiz[html,quiz]',
      'teacher[html]',
    ]);
    expect(plan.warnings).toEqual([]);
    expect(plan.sections.map((section) => section.id)).toEqual([
      '학습목표',
      '왜-배울까',
      '핵심-개념',
      '따라하기',
      '바꿔보기',
      '도전-과제',
      '확인-퀴즈',
      '교사용',
    ]);

    const follow = plan.sections[3];
    const [before, , after] = follow?.parts ?? [];
    expect(before?.type === 'html' && before.html).toContain('앞 글');
    expect(after?.type === 'html' && after.html).toContain('box--why');
    expect(html(plan)).not.toContain('::예제');
    expect(html(plan)).not.toContain('::퀴즈');
  });

  it('자리 표시가 없으면 따라하기·확인 퀴즈 칸 끝에 붙인다', async () => {
    const plan = planLessonBody(await render(lessonMarkdown({ exampleMarker: false, quizMarker: false })), FULL);
    expect(shape(plan)).toContain('follow[html,examples]');
    expect(shape(plan)).toContain('quiz[html,quiz]');
    expect(plan.warnings).toEqual([]);
  });

  it('칸이 없으면 틀 순서에 맞는 자리에 칸을 만들고 경고한다', async () => {
    const plan = planLessonBody(await render(lessonMarkdown({ omit: ['따라하기', '확인 퀴즈'] })), FULL);
    expect(shape(plan)).toEqual([
      'goals[html]',
      'why[html]',
      'concepts[html]',
      'follow[html,examples]',
      'try[html]',
      'challenge[html]',
      'quiz[html,quiz]',
      'teacher[html]',
    ]);
    const generated = plan.sections.filter((section) => section.generated);
    expect(generated.map((section) => [section.id, section.title])).toEqual([
      ['따라-하기', '따라 하기'],
      ['확인-퀴즈', '확인 퀴즈'],
    ]);
    expect(plan.warnings.join('\n')).toContain('"따라 하기" 칸');
    expect(plan.warnings.join('\n')).toContain('"확인 퀴즈" 칸');
  });

  it('상자 안의 ::예제는 쓰지 않고 지운 뒤 칸 끝에 붙이고 경고한다', async () => {
    const plan = planLessonBody(await render(lessonMarkdown({ followBody: '앞 글\n\n:::참고\n::예제\n:::' })), FULL);
    expect(shape(plan)).toContain('follow[html,examples]');
    expect(html(plan)).not.toContain('::예제');
    expect(plan.warnings.some((warning) => warning.includes('상자·목록 밖'))).toBe(true);
  });

  it('::예제를 두 번 쓰면 두 번째를 지우고, examples가 비었으면 표시 줄을 지운다', async () => {
    const twice = planLessonBody(await render(lessonMarkdown({ followBody: '::예제\n\n가운데\n\n::예제' })), FULL);
    expect(shape(twice)).toContain('follow[html,examples,html]');
    expect(twice.warnings.some((warning) => warning.includes('한 번만'))).toBe(true);

    const none = planLessonBody(await render(lessonMarkdown()), { ...FULL, exampleCount: 0 });
    expect(shape(none)).toContain('follow[html]');
    expect(html(none)).not.toContain('::예제');
    expect(none.warnings.some((warning) => warning.includes('frontmatter examples'))).toBe(true);
  });

  it('::예제[n]은 예제마다 자리를 따로 정하고(코드 읽기 바로 아래), 번호 없는 ::예제는 남은 예제를 받는다(Phase 5 검토 중요 1)', async () => {
    const examples = (plan: LessonBodyPlan) =>
      plan.sections.flatMap((section) => section.parts.flatMap((part) => (part.type === 'slot' && part.slot === 'examples' ? [part.examples] : [])));
    const each = planLessonBody(
      await render(lessonMarkdown({ followBody: '예제 1 읽기\n\n::예제[1]\n\n예제 2 읽기\n\n::예제[2]\n\n:::왜그럴까\n이유\n:::' })),
      { ...FULL, exampleCount: 2 },
    );
    expect(shape(each)).toContain('follow[html,examples,html,examples,html]');
    expect(examples(each)).toEqual([[0], [1]]);
    expect(each.warnings).toEqual([]);
    expect(html(each)).not.toContain('::예제');

    const rest = planLessonBody(await render(lessonMarkdown({ followBody: '::예제[2]\n\n가운데\n\n::예제' })), { ...FULL, exampleCount: 3 });
    expect(examples(rest)).toEqual([[1], [0, 2]]);
    expect(rest.warnings).toEqual([]);

    const together = planLessonBody(await render(lessonMarkdown({ followBody: '::예제[2, 3]\n\n::예제[1]' })), { ...FULL, exampleCount: 3 });
    expect(examples(together)).toEqual([[1, 2], [0]]);
  });

  it('::예제[n]의 잘못된 번호·겹친 번호·빠진 예제를 경고하고, 빠진 예제는 따라하기 칸 끝에 붙인다', async () => {
    const plan = planLessonBody(
      await render(lessonMarkdown({ followBody: '::예제[1]\n\n::예제[1]\n\n::예제[5]\n\n::예제[가]\n\n:::왜그럴까\n이유\n:::' })),
      { ...FULL, exampleCount: 3 },
    );
    const text = plan.warnings.join('\n');
    expect(text).toContain('두 번 적었어요');
    expect(text).toContain('5번 예제가 없어요');
    expect(text).toContain('예제 번호(1부터)만');
    expect(text).toContain('예제 2, 3번의 자리 표시');
    const follow = plan.sections.find((section) => section.key === 'follow');
    const last = follow?.parts.at(-1);
    expect(last?.type === 'slot' && last.slot === 'examples' ? last.examples : undefined).toEqual([1, 2]);
    expect(html(plan)).not.toContain('::예제');
  });

  it('상자 안의 ## 제목은 칸을 나누지 않는다', async () => {
    const plan = planLessonBody(
      await render(lessonMarkdown({ teacherBody: ':::교사용\n## 안쪽 제목\n요약\n:::' })),
      FULL,
    );
    expect(plan.sections).toHaveLength(8);
    expect(plan.warnings).toEqual([]);
  });

  it('빠진 칸·순서·교사용 상자·퀴즈 문항 수를 경고하고, checkTemplate가 false면 틀 경고를 하지 않는다', async () => {
    const markdown = lessonMarkdown({ omit: ['도전 과제'], quizBeforeTeacher: false, teacherBody: '접지 않은 글' });
    const plan = planLessonBody(await render(markdown), { ...FULL, quizCount: 2 });
    const text = plan.warnings.join('\n');
    expect(text).toContain('빠진 칸이 있어요: 도전 과제');
    expect(text).toContain('칸 순서가 틀과 달라요');
    expect(text).toContain(':::교사용 상자');
    expect(text).toContain('3문항');

    const reading = planLessonBody(await render(markdown), { exampleCount: 0, quizCount: 0, checkTemplate: false });
    expect(reading.warnings.filter((warning) => !warning.includes('frontmatter'))).toEqual([]);
  });

  it('teacherInfo를 켜면 :::교사용 상자 맨 끝(</details> 앞)에 teacher 자리를 넣는다(P5-02 "이 차시의 원고와 자료")', async () => {
    const plan = planLessonBody(
      await render(lessonMarkdown({ teacherBody: ':::교사용\n### 지도안 요약\n요약\n\n:::힌트\n안쪽 접기\n:::\n:::' })),
      { ...FULL, teacherInfo: true },
    );
    // 판 1.6.0(C175): 접기 제목 줄 바로 뒤에 요약 줄(teacher-summary) 자리도 함께 넣는다.
    expect(shape(plan).at(-1)).toBe('teacher[html,teacher-summary,html,teacher,html]');
    const teacher = plan.sections.at(-1);
    const [opening, summary, before, , after] = teacher?.parts ?? [];
    // 안쪽 접기(힌트)가 끝난 뒤, 교사용 상자의 닫는 태그 바로 앞이다.
    expect(before?.type === 'html' && before.html).toContain('안쪽 접기');
    expect(before?.type === 'html' && before.html.trimEnd().endsWith('</details>')).toBe(true);
    expect(after?.type === 'html' && after.html.startsWith('</details>')).toBe(true);
    // 요약 줄 자리는 제목 줄(</summary>) 바로 뒤이고, 접기 안 ### 제목을 바로 가기 후보로 들고 있다.
    expect(opening?.type === 'html' && opening.html.trimEnd().endsWith('</summary>')).toBe(true);
    expect(summary?.type === 'slot' && summary.slot).toBe('teacher-summary');
    expect(summary?.type === 'slot' && summary.headings?.map((heading) => heading.title)).toEqual(['지도안 요약']);

    const noBox = planLessonBody(await render(lessonMarkdown({ teacherBody: '접지 않은 글' })), { ...FULL, teacherInfo: true });
    expect(shape(noBox).at(-1)).toBe('teacher[html,teacher]');
    // 켜지 않으면(기본) 자리를 넣지 않는다.
    expect(shape(planLessonBody(await render(lessonMarkdown()), FULL)).at(-1)).toBe('teacher[html]');
  });

  it('첫 ## 제목 앞의 글은 intro로 남는다', async () => {
    const plan = planLessonBody(await render(`:::참고[틀만 있어요]\n안내\n:::\n\n${lessonMarkdown()}`), FULL);
    expect(plan.intro).toHaveLength(1);
    expect(html({ ...plan, sections: [] })).toContain('box--note');
  });
});

describe('주소·그림 도우미', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('사이트 뿌리 주소(/…)에만 base를 붙이고 바깥 주소·이미 붙은 주소는 그대로 둔다', () => {
    const source = [
      '<img src="/images/lessons/u1/a.webp" alt="a">',
      '<a href="/glossary/">용어사전</a>',
      '<a href="/search/?q=a&amp;b=1#top">검색</a>',
      '<a href="//example.com/x">x</a>',
      '<a href="https://example.com/">바깥</a>',
      '<a href="#위치">안</a>',
      `<a href="${withBase('credits/')}">출처</a>`,
    ].join('');
    const { html: result, warnings } = rewriteRootRelativeUrls(source);
    expect(result).toContain(`src="${withBase('images/lessons/u1/a.webp')}"`);
    expect(result).toContain(`href="${withBase('glossary/')}"`);
    expect(result).toContain(`href="${BASE_PATH}search/?q=a&amp;b=1#top"`);
    expect(result).toContain('href="//example.com/x"');
    expect(result).toContain('href="https://example.com/"');
    expect(result).toContain('href="#위치"');
    expect(result).toContain(`href="${withBase('credits/')}"`);
    expect(result).not.toContain('/ai-physical-computing/ai-physical-computing/');
    expect(warnings).toEqual([]);
  });

  it('사이트 뿌리로 빌드해도(공개 사이트 — 판 1.10.0, C247) 쪽 주소 끝 /를 맞추고 ?·#는 그대로 둔다', () => {
    const { html: result, warnings } = rewriteRootRelativeUrls('<a href="/glossary">용어</a><a href="/learn/u1/1-1-1?from=qr#top">차시</a><img src="/images/a.webp" alt="">');
    expect(result).toBe(
      `<a href="${withBase('glossary/')}">용어</a><a href="${withBase('learn/u1/1-1-1/?from=qr#top')}">차시</a><img src="${withBase('images/a.webp')}" alt="">`,
    );
    expect(warnings).toEqual([]);
  });

  it('하위 경로로 빌드하면(APC_BASE=/ai-physical-computing) base를 붙이고, 이미 붙은 주소에는 두 번 붙이지 않는다', async () => {
    vi.stubEnv('APC_BASE', '/ai-physical-computing');
    vi.resetModules();
    const sub = await import('../../../src/components/lesson/lesson-html.ts');
    const source = [
      '<img src="/images/lessons/u1/a.webp" alt="a">',
      '<a href="/search/?q=a&amp;b=1#top">검색</a>',
      '<a href="/ai-physical-computing/credits/">출처</a>',
      '<a href="/ai-physical-computing">홈</a>',
      '<a href="//example.com/x">x</a>',
    ].join('');
    const { html: result, warnings } = sub.rewriteRootRelativeUrls(source);
    expect(result).toBe(
      [
        '<img src="/ai-physical-computing/images/lessons/u1/a.webp" alt="a">',
        '<a href="/ai-physical-computing/search/?q=a&amp;b=1#top">검색</a>',
        '<a href="/ai-physical-computing/credits/">출처</a>',
        '<a href="/ai-physical-computing">홈</a>',
        '<a href="//example.com/x">x</a>',
      ].join(''),
    );
    expect(warnings).toEqual([]);
  });

  it('".."이 든 주소는 고치지 않고 경고로 알린다', () => {
    const { html: result, warnings } = rewriteRootRelativeUrls('<a href="/../x/">x</a>');
    expect(result).toBe('<a href="/../x/">x</a>');
    expect(warnings).toHaveLength(1);
  });

  it('글줄에 링크 하나뿐인 문단·목록 칸의 링크에만 클래스를 붙인다(R2-018)', () => {
    expect(markLinkOnlyLines('<p><a href="/help/errors/">오류 사전</a></p>')).toBe(
      '<p><a href="/help/errors/" class="lesson-link-line">오류 사전</a></p>',
    );
    expect(markLinkOnlyLines('<ul>\n<li><a href="/x/" class="foo">풀이 보기</a></li>\n</ul>')).toBe(
      '<ul>\n<li><a href="/x/" class="foo lesson-link-line">풀이 보기</a></li>\n</ul>',
    );
    // 글 속에 낀 링크·링크가 둘인 줄·용어 링크·그림 크게 보기는 그대로
    for (const same of [
      '<p>뜻은 <a href="/x/">오류 사전</a>에서 찾아요.</p>',
      '<p><a href="/a/">가</a> <a href="/b/">나</a></p>',
      '<p><a class="glossary-term__link" href="/g/">패턴</a></p>',
      '<p><a class="figure-zoom" href="/i.webp">그림 크게 보기</a></p>',
    ]) {
      expect(markLinkOnlyLines(same)).toBe(same);
    }
    // 두 번 불러도 한 번만
    const once = markLinkOnlyLines('<p><a href="/x/">가</a></p>');
    expect(markLinkOnlyLines(once)).toBe(once);
  });

  it('본문 그림(figure·문단 하나의 그림)에 [그림 크게 보기] 링크를 붙이고, 표 안 그림에는 붙이지 않는다(Phase 5 검토 사소 10)', () => {
    const figure = ['<figure>', '<img src="/images/a.svg" alt="가">', '<figcaption>설명</figcaption>', '</figure>'].join('\n');
    // 화면 글은 "그림 크게 보기", 화면 낭독기에는 그림의 대체 글을 덧붙인다(숨긴 글 — Phase 6 접근성 점검, WCAG 2.4.4)
    expect(addImageZoomLinks(figure)).toContain(
      '<figcaption>설명 <a class="figure-zoom" href="/images/a.svg" data-pagefind-ignore>그림 크게 보기<span class="visually-hidden">: 가</span></a></figcaption>',
    );
    expect(addImageZoomLinks('<p><img src="/images/b.webp" alt="나"></p>')).toBe(
      '<p><img src="/images/b.webp" alt="나"><a class="figure-zoom" href="/images/b.webp" data-pagefind-ignore>그림 크게 보기<span class="visually-hidden">: 나</span></a></p>',
    );
    // 대체 글이 빈 꾸밈 그림은 덧붙이지 않는다
    expect(addImageZoomLinks('<p><img src="/images/d.webp" alt=""></p>')).toBe(
      '<p><img src="/images/d.webp" alt=""><a class="figure-zoom" href="/images/d.webp" data-pagefind-ignore>그림 크게 보기</a></p>',
    );
    const inTable = '<table><tr><td><img src="/images/c.webp" alt="다"> 글</td></tr></table>';
    expect(addImageZoomLinks(inTable)).toBe(inTable);
    // 두 번 불러도 한 번만
    expect(addImageZoomLinks(addImageZoomLinks(figure)).match(/figure-zoom/gu)).toHaveLength(1);
  });

  it('맨 위 왼쪽 머리 칸이 빈 두 방향 표는 빈 칸을 <td>로, 줄마다 첫 칸을 줄 머리(<th scope="row">)로 바꾼다(Phase 6 접근성 점검)', async () => {
    const html = await render(['| | 가 | 나 |', '| --- | --- | --- |', '| 쓰는 점 | 입 | 눈 |', '| 판단 | **크면** | 작으면 |'].join('\n'));
    const marked = markRowHeaderTables(html);
    expect(marked).not.toMatch(/<th[^>]*>\s*<\/th>/u);
    expect(marked).toMatch(/<thead>\s*<tr>\s*<td><\/td>\s*<th>가<\/th>/u);
    expect(marked).toContain('<th scope="row">쓰는 점</th>');
    expect(marked).toContain('<th scope="row">판단</th>');
    // 줄 머리 뒤의 보통 칸은 그대로
    expect(marked).toContain('<td><strong>크면</strong></td>');
    // 첫 머리 칸에 글이 있는 보통 표는 건드리지 않는다
    const plain = await render(['| 이름 | 값 |', '| --- | --- |', '| a | 1 |'].join('\n'));
    expect(markRowHeaderTables(plain)).toBe(plain);
    // 차시 본문 처리(planLessonBody)에도 들어 있다
    const plan = planLessonBody(`<h2 id="학습목표">학습목표</h2>${html}`, { exampleCount: 0, quizCount: 0, checkTemplate: false });
    const part = plan.sections[0]?.parts[0];
    expect(part?.type === 'html' ? part.html : '').toContain('<th scope="row">쓰는 점</th>');
  });

  it('본문 그림에 느린 받기(loading="lazy")를 한 번만 붙인다', () => {
    expect(addLazyImageLoading('<img src="a.webp"><img loading="eager" src="b.webp">')).toBe(
      '<img loading="lazy" decoding="async" src="a.webp"><img loading="eager" src="b.webp">',
    );
  });

  it('칸 제목 글자의 문자 참조를 되돌리고, 제목 앞 글은 intro로 나눈다', () => {
    const { intro, sections } = splitHtmlSections('<p>머리말</p><h2 id="a">R&amp;D <code>x</code></h2><p>본문</p>');
    expect(intro).toBe('<p>머리말</p>');
    expect(sections).toEqual([{ key: undefined, id: 'a', title: 'R&D x', html: '<h2 id="a">R&amp;D <code>x</code></h2><p>본문</p>' }]);
    expect(decodeHtmlEntities('&lt;p&gt; &#39;a&#x27; &quot;b&quot; &unknown;')).toBe(`<p> 'a' "b" &unknown;`);
  });
});

describe('핵심 개념 접기(판 1.6.0 C174)', () => {
  const topic = (id: string, title: string) => `<h3 id="${id}">${title}</h3>\n<p>${title} 설명</p>\n`;

  it('소제목(###)이 3개 이상이면 둘째부터 끝까지를 <details class="more">로 감싼다 — 첫째 소제목은 그대로 보인다', () => {
    expect(CONCEPT_FOLD_MIN_TOPICS).toBe(3);
    const section = `<h2 id="핵심-개념">핵심 개념</h2>\n${topic('a', '첫째')}${topic('b', '둘째')}${topic('c', '셋째')}`;
    const result = foldConceptHtml(section);
    expect(result.topics).toBe(3);
    expect(result.folded).toBe(true);
    const open = result.html.indexOf(`<details class="more concepts-fold" ${CONCEPT_FOLD_ATTR}>`);
    expect(open).toBeGreaterThan(result.html.indexOf('첫째 설명'));
    expect(open).toBeLessThan(result.html.indexOf('<h3 id="b">'));
    expect(result.html).toContain('<summary>개념 2가지 더 읽기: 둘째 · 셋째</summary>');
    expect(result.html.trimEnd().endsWith('</details>')).toBe(true);
    // 제목 id는 그대로라 #링크가 접기 안의 제목을 가리킬 수 있다.
    expect(result.html).toContain('<h3 id="c">');
    // 글은 하나도 지워지지 않는다(상자 껍데기와 제목 줄만 빼면 원래 글과 같다).
    const stripped = result.html.replace(/<details[^>]*>|<summary>[^<]*<\/summary>\n?|<\/details>\n?/gu, '');
    expect(stripped).toBe(section);
  });

  it('소제목이 2개 이하면 접지 않는다(개수만 센다)', () => {
    const two = `<h2 id="x">핵심 개념</h2>\n${topic('a', '첫째')}${topic('b', '둘째')}`;
    expect(foldConceptHtml(two)).toEqual({ html: two, topics: 2, folded: false });
    const none = '<h2 id="x">핵심 개념</h2>\n<p>글</p>';
    expect(foldConceptHtml(none)).toEqual({ html: none, topics: 0, folded: false });
  });

  it('상자 안의 ###은 소제목으로 세지 않는다', () => {
    const boxed = `<h2 id="x">핵심 개념</h2>\n${topic('a', '첫째')}<details class="box box--note"><summary>참고</summary><h3 id="in1">안쪽 1</h3><h3 id="in2">안쪽 2</h3></details>\n${topic('b', '둘째')}`;
    const result = foldConceptHtml(boxed);
    expect(result.topics).toBe(2);
    expect(result.folded).toBe(false);
  });

  it('제목 글자의 HTML 글자 참조는 풀어 쓰고 다시 안전하게 적는다', () => {
    const section = `<h2 id="x">핵심 개념</h2>\n${topic('a', '첫째')}${topic('b', 'A &amp; B &lt;c&gt;')}${topic('c', '셋째')}`;
    const result = foldConceptHtml(section);
    expect(result.html).toContain('<summary>개념 2가지 더 읽기: A &amp; B &lt;c&gt; · 셋째</summary>');
  });

  it('planLessonBody는 핵심 개념 칸만 접고 소제목 수를 알려 준다 — foldConcepts: false면 그대로', async () => {
    const markdown = lessonMarkdown().replace('## 핵심 개념\n\n개념', '## 핵심 개념\n\n### 하나\n\n글 하나\n\n### 둘\n\n글 둘\n\n### 셋\n\n글 셋');
    const plan = planLessonBody(await render(markdown), FULL);
    expect(plan.conceptTopics).toBe(3);
    expect(plan.conceptsFolded).toBe(true);
    const concepts = plan.sections.find((section) => section.key === 'concepts');
    expect(concepts?.parts).toHaveLength(1);
    const text = concepts?.parts[0]?.type === 'html' ? concepts.parts[0].html : '';
    expect(text).toContain('data-concepts-fold');
    expect(text).toContain('개념 2가지 더 읽기: 둘 · 셋');
    // 다른 칸은 건드리지 않는다.
    expect(html({ ...plan, sections: plan.sections.filter((section) => section.key !== 'concepts') })).not.toContain('data-concepts-fold');

    const plain = planLessonBody(await render(markdown), { ...FULL, foldConcepts: false });
    expect(plain.conceptsFolded).toBe(false);
    expect(html(plain)).not.toContain('data-concepts-fold');
  });

  it('교사용 접기의 ### 제목은 맨 위 단계 것만 id와 함께 읽는다', () => {
    const inner =
      '<h3 id="a">지도안 요약(50분)</h3><p>x</p><details class="box"><h3 id="in">안쪽</h3></details><h3>id 없는 제목</h3><h3 id="c">평가 &amp; 점검</h3>';
    expect(topLevelH3Headings(inner)).toEqual([
      { id: 'a', title: '지도안 요약(50분)' },
      { id: 'c', title: '평가 & 점검' },
    ]);
  });
});
