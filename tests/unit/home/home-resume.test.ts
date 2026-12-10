// @vitest-environment jsdom
// 홈 진도 부분(src/components/home/home-resume.ts) — 이어서 하기 띠, 표지의 첫 번째 큰 단추(판 1.4.0), 단원 카드 단추를 진짜 DOM(jsdom)에서 확인한다.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyMapProgress, applyResume, installHomeProgress, lessonHrefFromId } from '../../../src/components/home/home-resume.ts';
import { emptyProgress, markSeen, rememberLab, setDone, type ProgressState } from '../../../src/lib/progress.ts';

const BASE = '/learn/';
const IDS = ['u1/1-1-1', 'u1/1-1-2', 'u1/1-1-3'];
const LAB = '/labs/vision/';
/** 홈 단원 카드의 처음 모습 주소: 단원 목록 쪽(판 1.6.0) */
const UNIT_HREF = `${BASE}u1/`;
/** 쪽에 실리는 "지금 있는 차시·실습실" 목록(HomeResume.astro)과 같은 모양. 2단원 차시 둘이 더 있다. */
type IndexRow = readonly [string, string, string] | readonly [string, string, string, string | null];
const INDEX: { lessons: readonly IndexRow[]; labs: readonly string[] } = {
  lessons: [
    ['u1/1-1-1', '1-1-1', '카메라란 무엇일까'],
    ['u1/1-1-2', '1-1-2', '영상은 숫자예요'],
    ['u1/1-1-3', '1-1-3', '밝기를 바꿔 봐요'],
    ['u2/2-1-1', '2-1-1', '영상 처리 기초'],
    ['u2/2-1-2', '2-1-2', 'LED 켜기'],
  ],
  labs: [LAB, '/labs/esp32/'],
};

function mount(withIndex = true, index: { lessons: readonly IndexRow[]; labs: readonly string[] } = INDEX): void {
  document.body.innerHTML = `
    <a href="${BASE}u1/1-1-1/" data-cover-start data-first-href="${BASE}u1/1-1-1/" data-start-label="1단원부터 시작" data-resume-label="이어서 하기"><span data-cover-start-label>1단원부터 시작</span> <span data-cover-start-name hidden></span></a>
    <section data-home-resume hidden>
      ${withIndex ? `<script type="application/json" data-home-index>${JSON.stringify(index)}</script>` : ''}
      <ul>
        <li data-resume-lesson data-go-open="이어서 하기" data-go-done="다시 보기" hidden><p data-resume-kicker>지난번에 열어 본 차시</p><a data-resume-link href="#"><span data-resume-name></span> <span data-resume-go>이어서 하기</span></a></li>
        <li data-resume-next hidden><p data-resume-kicker>다음에 볼 차시</p><a data-resume-link href="#"><span data-resume-name></span> <span>시작하기</span></a></li>
        <li data-resume-lab hidden><p data-resume-kicker>마지막으로 연 실습실</p><a data-resume-link href="#"><span data-resume-name></span> <span>다시 열기</span></a></li>
      </ul>
    </section>
    <section data-home-units data-learn-base="${BASE}" data-start-label="열기" data-resume-label="이어서 하기" data-replay-label="다시 보기">
      <div data-home-unit data-progress-unit="${IDS.join(',')}">
        <p data-progress-count></p>
        <div class="progress-bar" data-progress-bar aria-hidden="true"></div>
        <a data-unit-start data-first-href="${UNIT_HREF}" data-unit-name="1단원" href="${UNIT_HREF}"><span data-unit-start-label>1단원 열기</span></a>
      </div>
    </section>`;
}

const q = (selector: string): HTMLElement => document.querySelector(selector) as HTMLElement;

function withLast(): ProgressState {
  return {
    ...emptyProgress(),
    seen: ['u1/1-1-1'],
    last: { id: 'u1/1-1-1', href: `${BASE}u1/1-1-1/`, label: '1-1-1', title: '카메라란 무엇일까', at: 1 },
  };
}

beforeEach(() => {
  localStorage.clear();
  mount();
});

afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
});

describe('이어서 하기 띠', () => {
  it('진도가 없으면 띠가 계속 숨어 있다(처음 온 사람에게는 아무것도 안 보인다)', () => {
    applyResume(document, emptyProgress());
    expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(true);
    expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(true);
    expect(q('[data-resume-lab]').hasAttribute('hidden')).toBe(true);
  });

  it('지난번에 본 차시가 있으면 띠와 차시 칸이 보이고, 링크·이름이 채워진다(표지의 큰 단추가 없는 쪽 — 큰 단추가 있으면 아래 "같은 안내는 한 번만")', () => {
    q('[data-cover-start]').remove();
    applyResume(document, withLast());
    expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(false);
    expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(false);
    expect(q('[data-resume-lab]').hasAttribute('hidden')).toBe(true);
    expect(q('[data-resume-lesson] [data-resume-link]').getAttribute('href')).toBe(`${BASE}u1/1-1-1/`);
    expect(q('[data-resume-lesson] [data-resume-name]').textContent).toBe('1-1-1 카메라란 무엇일까');
  });

  it('마지막 실습실만 있어도 띠가 보인다', () => {
    applyResume(document, { ...emptyProgress(), lastLab: { path: LAB, title: '영상 처리 실습실', at: 2 } });
    expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(false);
    expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(true);
    expect(q('[data-resume-lab]').hasAttribute('hidden')).toBe(false);
    expect(q('[data-resume-lab] [data-resume-link]').getAttribute('href')).toBe(LAB);
    expect(q('[data-resume-lab] [data-resume-name]').textContent).toBe('영상 처리 실습실');
  });

  it('저장된 글은 마크업이 아니라 글자로만 들어간다(목록이 없는 쪽에서 저장된 값을 쓰는 경우)', () => {
    mount(false);
    const state = withLast();
    state.last!.title = '<img src=x onerror=alert(1)>';
    applyResume(document, state);
    expect(q('[data-resume-lesson] [data-resume-name]').querySelector('img')).toBeNull();
    expect(q('[data-resume-lesson] [data-resume-name]').textContent).toContain('<img');
  });

  it('진도를 지우면 다시 숨는다', () => {
    applyResume(document, withLast());
    applyResume(document, emptyProgress());
    expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(true);
  });

  // 판 1.7.0 미해결 264 #22: 안 끝낸 차시는 큰 단추("이어서 하기 + 차시 이름")와 띠의 "지난번에 열어 본 차시"가 같은 말·같은 주소로 두 번 보였다(걷기 walk-a11y-keyboard #16, walk-kit-user #22).
  describe('같은 안내는 한 번만(큰 단추가 이어 주는 칸은 띠에서 숨는다)', () => {
    it('안 끝낸 차시: 큰 단추가 그 차시로 이어 주면 띠의 지난번 차시 칸은 숨고, 띠에는 실습실 칸만 남는다', () => {
      applyResume(document, { ...withLast(), lastLab: { path: LAB, title: '영상 처리 실습실', at: 2 } });
      expect(q('[data-cover-start-label]').textContent).toBe('이어서 하기');
      expect(q('[data-cover-start]').getAttribute('href')).toBe(`${BASE}u1/1-1-1/`);
      expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(true);
      expect(q('[data-resume-next]').hasAttribute('hidden')).toBe(true);
      expect(q('[data-resume-lab]').hasAttribute('hidden')).toBe(false);
      expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(false);
    });

    it('안 끝낸 차시뿐이고 실습실이 없으면 띠가 통째로 숨는다(큰 단추 하나만 남는다)', () => {
      applyResume(document, withLast());
      expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(true);
      expect(q('[data-cover-start]').hasAttribute('data-resuming')).toBe(true);
    });

    it('큰 단추가 없는 쪽에서는 띠가 지난번 차시를 보인다(안내가 사라지지 않는다)', () => {
      q('[data-cover-start]').remove();
      applyResume(document, withLast());
      expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(false);
      expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(false);
    });

    it('끝낸 차시: 큰 단추는 다음 차시, 띠는 "다시 보기" 칸이라 서로 다른 안내다(둘 다 보인다)', () => {
      applyResume(document, {
        ...emptyProgress(),
        seen: ['u2/2-1-1'],
        done: ['u2/2-1-1'],
        last: { id: 'u2/2-1-1', href: `${BASE}u2/2-1-1/`, label: '2-1-1', title: '영상 처리 기초', at: 5 },
      });
      expect(q('[data-cover-start]').getAttribute('href')).toBe(`${BASE}u2/2-1-2/`);
      expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(false);
      expect(q('[data-resume-go]').textContent).toBe('다시 보기');
      expect(q('[data-resume-next]').hasAttribute('hidden')).toBe(true);
    });

    it('단원을 다 열어 다음 차시가 없으면 큰 단추가 지난번 차시를 "다시 보기"로 이으므로 띠의 같은 칸은 숨는다', () => {
      applyResume(document, {
        ...emptyProgress(),
        seen: ['u2/2-1-1', 'u2/2-1-2'],
        done: ['u2/2-1-1', 'u2/2-1-2'],
        last: { id: 'u2/2-1-2', href: `${BASE}u2/2-1-2/`, label: '2-1-2', title: 'LED 켜기', at: 5 },
      });
      expect(q('[data-cover-start-label]').textContent).toBe('다시 보기');
      expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(true);
      expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(true);
    });

    it('다시 그려도 같은 결과다(진도를 지웠다가 다시 쌓아도 칸이 되살아나지 않고, 큰 단추가 못 이으면 되돌아온다)', () => {
      applyResume(document, withLast());
      applyResume(document, withLast());
      expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(true);
      applyResume(document, emptyProgress());
      expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(true);
      applyResume(document, withLast());
      expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(true);
    });
  });

  it('안 끝낸 차시면 동작 글은 "이어서 하기"이고 "다음에 볼 차시" 칸은 숨어 있다', () => {
    applyResume(document, withLast());
    expect(q('[data-resume-go]').textContent).toBe('이어서 하기');
    expect(q('[data-resume-next]').hasAttribute('hidden')).toBe(true);
  });

  // R1-030: 끝낸 차시가 "이어서 하기"에 그대로 남던 문제
  describe('지난번 차시를 이미 끝냈으면', () => {
    const doneLast = (): ProgressState => ({
      ...emptyProgress(),
      seen: ['u1/1-1-1', 'u2/2-1-1'],
      done: ['u1/1-1-1', 'u2/2-1-1'],
      last: { id: 'u2/2-1-1', href: `${BASE}u2/2-1-1/`, label: '2-1-1', title: '영상 처리 기초', at: 5 },
    });

    // R3-007: 표지의 큰 단추가 "다음에 볼 차시"로 이어 주면 띠에서는 같은 칸을 숨긴다(같은 안내는 한 번만).
    it('그 칸은 "다시 보기"로 바뀌고, 같은 대단원의 안 연 첫 차시는 표지의 큰 단추가 "이어서 하기"로 이어 준다(띠에서는 숨김)', () => {
      applyResume(document, doneLast());
      expect(q('[data-resume-go]').textContent).toBe('다시 보기');
      expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(false);
      expect(q('[data-resume-lesson] [data-resume-link]').getAttribute('href')).toBe(`${BASE}u2/2-1-1/`);
      expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(false);
      expect(q('[data-cover-start]').hasAttribute('data-resuming')).toBe(true);
      expect(q('[data-cover-start]').getAttribute('href')).toBe(`${BASE}u2/2-1-2/`);
      expect(q('[data-cover-start-label]').textContent).toBe('이어서 하기');
      expect(q('[data-cover-start-name]').textContent).toBe('2-1-2 LED 켜기');
      expect(q('[data-resume-next]').hasAttribute('hidden')).toBe(true);
    });

    it('표지의 큰 단추가 없는 쪽에서는 띠가 "다음에 볼 차시" 칸을 보인다(안내가 사라지지 않는다)', () => {
      q('[data-cover-start]').remove();
      applyResume(document, doneLast());
      expect(q('[data-resume-next]').hasAttribute('hidden')).toBe(false);
      expect(q('[data-resume-next] [data-resume-link]').getAttribute('href')).toBe(`${BASE}u2/2-1-2/`);
      expect(q('[data-resume-next] [data-resume-name]').textContent).toBe('2-1-2 LED 켜기');
    });

    it('다시 그려도 같은 결과다(다음 칸은 숨은 채, 끝냄을 풀면 큰 단추가 지난번 차시로 바뀐다)', () => {
      applyResume(document, doneLast());
      applyResume(document, doneLast());
      expect(q('[data-resume-next]').hasAttribute('hidden')).toBe(true);
      applyResume(document, { ...doneLast(), done: ['u1/1-1-1'] });
      expect(q('[data-cover-start-name]').textContent).toBe('2-1-1 영상 처리 기초');
      expect(q('[data-cover-start]').getAttribute('href')).toBe(`${BASE}u2/2-1-1/`);
    });

    it('대단원을 다 열었으면 다음 칸은 없고, "다시 보기"만 남는다', () => {
      const state = doneLast();
      state.seen.push('u2/2-1-2');
      applyResume(document, state);
      expect(q('[data-resume-go]').textContent).toBe('다시 보기');
      expect(q('[data-resume-next]').hasAttribute('hidden')).toBe(true);
    });

    it('끝냄 표시를 풀면 다시 "이어서 하기"로 돌아오고 다음 칸은 숨는다', () => {
      applyResume(document, doneLast());
      applyResume(document, { ...doneLast(), done: ['u1/1-1-1'] });
      expect(q('[data-resume-go]').textContent).toBe('이어서 하기');
      expect(q('[data-resume-next]').hasAttribute('hidden')).toBe(true);
    });

    // R2-021: 1-1-2를 끝냈는데 안 본 앞 차시(1-1-1)로 되돌려 보내던 문제 — 배우기 쪽과 같은 규칙(nextUnseen)
    it('다음에 볼 차시는 지난번 차시 바로 뒤의 안 본 차시다(안 본 앞 차시로 되돌리지 않음)', () => {
      applyResume(document, {
        ...emptyProgress(),
        seen: ['u1/1-1-2'],
        done: ['u1/1-1-2'],
        last: { id: 'u1/1-1-2', href: `${BASE}u1/1-1-2/`, label: '1-1-2', title: '영상은 숫자예요', at: 5 },
      });
      expect(q('[data-cover-start]').getAttribute('href')).toBe(`${BASE}u1/1-1-3/`);
      expect(q('[data-resume-next] [data-resume-link]').getAttribute('href')).toBe(`${BASE}u1/1-1-3/`);
    });
  });

  // R1-031: 없는 차시·실습실 id가 진도에 있으면 404 링크 카드가 나오던 문제
  describe('사이트에 없는 차시·실습실이 진도에 있으면', () => {
    const stale = (): ProgressState => ({
      ...emptyProgress(),
      seen: ['u1/9-9-9'],
      last: { id: 'u1/9-9-9', href: `${BASE}u1/9-9-9/`, label: '9-9-9', title: '없는 차시', at: 1 },
      lastLab: { path: '/labs/nonexistent/', title: '없는 실습실', at: 2 },
    });

    it('두 칸 모두 숨기고 띠도 보이지 않는다', () => {
      applyResume(document, stale());
      expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(true);
      expect(q('[data-resume-lab]').hasAttribute('hidden')).toBe(true);
      expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(true);
    });

    it('있는 쪽만 남긴다(없는 차시 + 있는 실습실)', () => {
      applyResume(document, { ...stale(), lastLab: { path: LAB, title: '영상 처리 실습실', at: 2 } });
      expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(true);
      expect(q('[data-resume-lab]').hasAttribute('hidden')).toBe(false);
      expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(false);
    });

    it('실습실 주소는 끝의 / 유무와 상관없이 맞춰 본다', () => {
      applyResume(document, { ...emptyProgress(), lastLab: { path: '/labs/vision', title: '영상 처리 실습실', at: 2 } });
      expect(q('[data-resume-lab]').hasAttribute('hidden')).toBe(false);
    });

    it('있는 차시는 저장된 옛 번호·제목·주소가 아니라 지금 사이트의 것으로 보인다', () => {
      const state = withLast();
      state.last!.title = '옛 제목';
      state.last!.href = '/old-base/learn/u1/1-1-1/';
      applyResume(document, state);
      expect(q('[data-resume-lesson] [data-resume-name]').textContent).toBe('1-1-1 카메라란 무엇일까');
      expect(q('[data-resume-lesson] [data-resume-link]').getAttribute('href')).toBe(`${BASE}u1/1-1-1/`);
    });

    it('목록(JSON)이 없는 쪽에서는 거르지 않고 저장된 값을 그대로 쓴다', () => {
      mount(false);
      q('[data-cover-start]').remove();
      applyResume(document, stale());
      expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(false);
      expect(q('[data-resume-lab]').hasAttribute('hidden')).toBe(false);
    });
  });
});

// R2-029(판 1.4.0 표지): 돌아온 학생은 첫 화면의 첫 번째 큰 단추가 "1단원부터 시작" 대신 "이어서 하기"가 된다
describe('표지의 첫 번째 큰 단추', () => {
  const start = (): HTMLElement => q('[data-cover-start]');
  const label = (): string | null => q('[data-cover-start-label]').textContent;
  const name = (): HTMLElement => q('[data-cover-start-name]');

  it('진도가 없으면 처음 모습 — "1단원부터 시작", 차시 이름은 숨어 있다', () => {
    applyResume(document, emptyProgress());
    expect(label()).toBe('1단원부터 시작');
    expect(start().getAttribute('href')).toBe(`${BASE}u1/1-1-1/`);
    expect(name().hasAttribute('hidden')).toBe(true);
    expect(start().hasAttribute('data-resuming')).toBe(false);
  });

  it('지난번에 본 차시가 있으면 "이어서 하기" + 그 차시 이름으로 바뀐다', () => {
    applyResume(document, withLast());
    expect(label()).toBe('이어서 하기');
    expect(start().getAttribute('href')).toBe(`${BASE}u1/1-1-1/`);
    expect(name().hasAttribute('hidden')).toBe(false);
    expect(name().textContent).toBe('1-1-1 카메라란 무엇일까');
    expect(start().hasAttribute('data-resuming')).toBe(true);
  });

  it('지난번 차시를 끝냈으면 "다음에 볼 차시"로 이어진다', () => {
    applyResume(document, {
      ...emptyProgress(),
      seen: ['u2/2-1-1'],
      done: ['u2/2-1-1'],
      last: { id: 'u2/2-1-1', href: `${BASE}u2/2-1-1/`, label: '2-1-1', title: '영상 처리 기초', at: 5 },
    });
    expect(start().getAttribute('href')).toBe(`${BASE}u2/2-1-2/`);
    expect(label()).toBe('이어서 하기');
    expect(name().textContent).toBe('2-1-2 LED 켜기');
  });

  it('단원을 다 열어서 다음 차시가 없으면 지난번 차시를 "다시 보기"로 연다', () => {
    applyResume(document, {
      ...emptyProgress(),
      seen: ['u2/2-1-1', 'u2/2-1-2'],
      done: ['u2/2-1-1', 'u2/2-1-2'],
      last: { id: 'u2/2-1-2', href: `${BASE}u2/2-1-2/`, label: '2-1-2', title: 'LED 켜기', at: 5 },
    });
    expect(label()).toBe('다시 보기');
    expect(start().getAttribute('href')).toBe(`${BASE}u2/2-1-2/`);
  });

  it('실습실만 열었으면 큰 단추는 그대로다(실습실은 띠에서 다시 연다)', () => {
    applyResume(document, { ...emptyProgress(), lastLab: { path: LAB, title: '영상 처리 실습실', at: 2 } });
    expect(label()).toBe('1단원부터 시작');
    expect(start().getAttribute('href')).toBe(`${BASE}u1/1-1-1/`);
    expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(false);
  });

  it('사이트에 없는 차시뿐이면 처음 모습으로 둔다', () => {
    applyResume(document, { ...emptyProgress(), last: { id: 'u1/9-9-9', href: `${BASE}u1/9-9-9/`, label: '9-9-9', title: '없는 차시', at: 1 } });
    expect(label()).toBe('1단원부터 시작');
    expect(start().hasAttribute('data-resuming')).toBe(false);
  });

  it('진도를 지우면 처음 모습으로 돌아온다', () => {
    applyResume(document, withLast());
    applyResume(document, emptyProgress());
    expect(label()).toBe('1단원부터 시작');
    expect(start().getAttribute('href')).toBe(`${BASE}u1/1-1-1/`);
    expect(name().hasAttribute('hidden')).toBe(true);
  });

  it('저장된 글은 마크업이 아니라 글자로만 들어간다', () => {
    mount(false);
    const state = withLast();
    state.last!.title = '<img src=x onerror=alert(1)>';
    applyResume(document, state);
    expect(name().querySelector('img')).toBeNull();
    expect(name().textContent).toContain('<img');
  });
});

// 판 1.6.0(C173): "다음에 볼 차시"는 늘 따라 하기 쪽(/learn/)으로 간다 — 짝 교과서 쪽(차시 목록 JSON의 네 번째 칸)이 있어도.
// 교과서 쪽으로 돌려보내는 것은 지난번에 연 곳이 바로 그 교과서 쪽이었을 때뿐이다(걷기 조사: 학생이 글만 있는 쪽에 떨어져 실습이 없다고 느꼈다).
describe('짝 교과서 쪽이 있는 차시', () => {
  const BOOK_212 = '/book/2-1-2/';
  const withBook = (): void =>
    mount(true, {
      ...INDEX,
      lessons: INDEX.lessons.map((row): IndexRow => (row[0] === 'u2/2-1-2' ? [row[0], row[1], row[2], BOOK_212] : row)),
    });
  const doneFirst = (): ProgressState => ({
    ...emptyProgress(),
    seen: ['u2/2-1-1'],
    done: ['u2/2-1-1'],
    last: { id: 'u2/2-1-1', href: `${BASE}u2/2-1-1/`, label: '2-1-1', title: '영상 처리 기초', at: 5 },
  });

  it('다음에 볼 차시는 짝 교과서 쪽이 있어도 따라 하기 쪽으로 이어진다(큰 단추도 같은 곳 — C173)', () => {
    withBook();
    applyResume(document, doneFirst());
    expect(q('[data-cover-start]').getAttribute('href')).toBe(`${BASE}u2/2-1-2/`);
  });

  it('큰 단추가 없으면 띠의 "다음에 볼 차시" 칸도 따라 하기 쪽으로 간다', () => {
    withBook();
    q('[data-cover-start]').remove();
    applyResume(document, doneFirst());
    expect(q('[data-resume-next] [data-resume-link]').getAttribute('href')).toBe(`${BASE}u2/2-1-2/`);
  });

  it('지난번에 연 곳이 그 교과서 쪽이면 거기로 돌아가고, 웹 차시였으면 웹 차시로 간다', () => {
    withBook();
    const onBook: ProgressState = {
      ...emptyProgress(),
      seen: ['u2/2-1-2'],
      last: { id: 'u2/2-1-2', href: BOOK_212, label: '2-1-2', title: 'LED 켜기', at: 5 },
    };
    applyResume(document, onBook);
    expect(q('[data-resume-lesson] [data-resume-link]').getAttribute('href')).toBe(BOOK_212);
    applyResume(document, { ...onBook, last: { ...onBook.last!, href: `${BASE}u2/2-1-2/` } });
    expect(q('[data-resume-lesson] [data-resume-link]').getAttribute('href')).toBe(`${BASE}u2/2-1-2/`);
  });

  it('교과서 쪽이 없는 차시는 늘 웹 차시다(네 번째 칸이 null이어도 같다)', () => {
    mount(true, { ...INDEX, lessons: INDEX.lessons.map((row): IndexRow => [row[0], row[1], row[2], null]) });
    applyResume(document, doneFirst());
    expect(q('[data-cover-start]').getAttribute('href')).toBe(`${BASE}u2/2-1-2/`);
  });

  it('사이트 밖 주소 모양(/로 시작하지 않는 글)은 쓰지 않는다', () => {
    mount(true, {
      ...INDEX,
      lessons: INDEX.lessons.map((row): IndexRow => (row[0] === 'u2/2-1-2' ? [row[0], row[1], row[2], 'https://evil.example/x'] : row)),
    });
    applyResume(document, doneFirst());
    expect(q('[data-cover-start]').getAttribute('href')).toBe(`${BASE}u2/2-1-2/`);
  });
});

describe('단원 카드 단추 — 쪽 전체 마크업 안에서', () => {
  const start = (): HTMLElement => q('[data-unit-start]');
  const label = (): string | null => q('[data-unit-start-label]').textContent;

  // R1-027: 단추 글에 단원이 들어 있어 머리글 메뉴 [시작하기]와 겹치지 않는다(이어 하는 단추는 띠와 같은 말 [이어서 하기], R3-006). 보이는 글이 곧 접근 이름이라 aria-label은 없다.
  it('본 차시가 없으면 [1단원 열기] → 단원 목록 쪽(처음 모습)', () => {
    applyMapProgress(document, emptyProgress());
    expect(label()).toBe('1단원 열기');
    expect(start().getAttribute('href')).toBe(UNIT_HREF);
    expect(start().hasAttribute('aria-label')).toBe(false);
  });

  it('일부를 봤으면 [1단원 이어서 하기] → 안 본 첫 차시', () => {
    applyMapProgress(document, { ...emptyProgress(), seen: ['u1/1-1-1'] });
    expect(label()).toBe('1단원 이어서 하기');
    expect(start().getAttribute('href')).toBe(`${BASE}u1/1-1-2/`);
    expect(start().hasAttribute('aria-label')).toBe(false);
  });

  it('끝낸 차시도 본 것으로 센다', () => {
    applyMapProgress(document, { ...emptyProgress(), seen: ['u1/1-1-1', 'u1/1-1-2'], done: ['u1/1-1-1', 'u1/1-1-2'] });
    expect(start().getAttribute('href')).toBe(`${BASE}u1/1-1-3/`);
  });

  it('모두 봤으면 [1단원 다시 보기] → 단원 목록 쪽', () => {
    applyMapProgress(document, { ...emptyProgress(), seen: [...IDS] });
    expect(label()).toBe('1단원 다시 보기');
    expect(start().getAttribute('href')).toBe(UNIT_HREF);
  });

  it('진도가 지워지면 처음 모습으로 돌아온다', () => {
    applyMapProgress(document, { ...emptyProgress(), seen: ['u1/1-1-1'] });
    applyMapProgress(document, emptyProgress());
    expect(label()).toBe('1단원 열기');
    expect(start().getAttribute('href')).toBe(UNIT_HREF);
  });

  it('마크업에 단추 글이 없으면 기본 글 "열기"를 쓴다(옛 "배우기"가 아니다 — 판 1.7.0)', () => {
    q('[data-home-units]').removeAttribute('data-start-label');
    applyMapProgress(document, emptyProgress());
    expect(label()).toBe('1단원 열기');
  });
});

// 판 1.6.0: 홈의 단원 4장 카드(HomeUnits.astro)는 [data-home-units]. 처음 모습은 단원 목록 쪽(/learn/u1/) "1단원 열기".
describe('홈 단원 카드 단추(data-home-units)', () => {
  const UNIT_HREF = `${BASE}u1/`;
  const mountUnits = (): void => {
    document.body.innerHTML = `
    <section data-home-units data-learn-base="${BASE}" data-start-label="열기" data-resume-label="이어서 하기" data-replay-label="다시 보기">
      <div data-home-unit data-progress-unit="${IDS.join(',')}">
        <p data-progress-count></p>
        <div class="progress-bar" data-progress-bar aria-hidden="true"></div>
        <a data-unit-start data-first-href="${UNIT_HREF}" data-unit-name="1단원" href="${UNIT_HREF}"><span data-unit-start-label>1단원 열기</span></a>
      </div>
    </section>`;
  };
  const start = (): HTMLElement => q('[data-unit-start]');
  const label = (): string | null => q('[data-unit-start-label]').textContent;

  it('본 차시가 없으면 [1단원 열기] → 단원 목록 쪽(처음 모습)', () => {
    mountUnits();
    applyMapProgress(document, emptyProgress());
    expect(label()).toBe('1단원 열기');
    expect(start().getAttribute('href')).toBe(UNIT_HREF);
  });

  it('일부를 봤으면 [1단원 이어서 하기] → 안 본 첫 차시(따라 하기 쪽)', () => {
    mountUnits();
    applyMapProgress(document, { ...emptyProgress(), seen: ['u1/1-1-1'] });
    expect(label()).toBe('1단원 이어서 하기');
    expect(start().getAttribute('href')).toBe(`${BASE}u1/1-1-2/`);
  });

  it('모두 봤으면 [1단원 다시 보기], 진도가 지워지면 처음 모습으로 돌아와 단원 목록 쪽으로 간다', () => {
    mountUnits();
    applyMapProgress(document, { ...emptyProgress(), seen: [...IDS] });
    expect(label()).toBe('1단원 다시 보기');
    applyMapProgress(document, emptyProgress());
    expect(label()).toBe('1단원 열기');
    expect(start().getAttribute('href')).toBe(UNIT_HREF);
  });
});

describe('installHomeProgress(저장소와 이벤트)', () => {
  it('처음에는 아무것도 안 보이고, 차시를 보면 띠가 생기고 지도 단추가 바뀐다', () => {
    const stop = installHomeProgress();
    try {
      expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(true);
      expect(q('[data-unit-start-label]').textContent).toBe('1단원 열기');

      markSeen({ id: 'u1/1-1-1', href: `${BASE}u1/1-1-1/`, label: '1-1-1', title: '카메라란 무엇일까' });
      // 표지의 큰 단추가 지난번 차시를 "이어서 하기"로 이으므로 띠의 같은 칸은 숨고, 띠에 보일 칸이 없으니 띠도 숨는다(판 1.7.0, 미해결 264 #22)
      expect(q('[data-cover-start-label]').textContent).toBe('이어서 하기');
      expect(q('[data-cover-start-name]').textContent).toBe('1-1-1 카메라란 무엇일까');
      expect(q('[data-resume-lesson]').hasAttribute('hidden')).toBe(true);
      expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(true);
      expect(q('[data-resume-lesson] [data-resume-name]').textContent).toBe('1-1-1 카메라란 무엇일까');
      expect(q('[data-unit-start-label]').textContent).toBe('1단원 이어서 하기');
      // 단원 진도 글은 progress-paint가 칠한다
      expect(q('[data-progress-count]').textContent).toBe('3차시 중 1차시를 열어 봤어요');
      expect(document.documentElement.hasAttribute('data-progress-has')).toBe(true);

      setDone('u1/1-1-1', true);
      expect(q('[data-progress-count]').textContent).toBe('3차시 중 1차시를 다 했어요');

      rememberLab({ path: '/labs/esp32/', title: 'ESP32 실습실' });
      expect(q('[data-home-resume]').hasAttribute('hidden')).toBe(false);
      expect(q('[data-resume-lab]').hasAttribute('hidden')).toBe(false);
      // 끝낸 차시를 마지막으로 보았으니 동작 글은 "다시 보기"다(1-1-2가 남아 있어 다음 칸도 나온다)
      expect(q('[data-resume-go]').textContent).toBe('다시 보기');
      // 표지의 큰 단추가 같은 "다음에 볼 차시"로 이어 주므로 띠의 같은 칸은 숨는다(R3-007)
      expect(q('[data-cover-start]').getAttribute('href')).toBe(`${BASE}u1/1-1-2/`);
      expect(q('[data-resume-next]').hasAttribute('hidden')).toBe(true);
    } finally {
      stop();
    }
  });
});

describe('lessonHrefFromId', () => {
  it('id("u1/1-2-1")를 /learn/ 주소 뒤에 이어 차시 주소를 만든다(끝의 /는 한 번만)', () => {
    expect(lessonHrefFromId('/learn/', 'u1/1-2-1')).toBe('/learn/u1/1-2-1/');
    expect(lessonHrefFromId('/learn', 'u2/2-1-r')).toBe('/learn/u2/2-1-r/');
  });
});
