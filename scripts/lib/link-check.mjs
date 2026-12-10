// 사이트 안 링크 검사(PLAN §8.1 P1-05·P1-09·P1-10) — 빌드 결과(dist/)의 HTML·CSS가 가리키는 사이트 안 주소가 실제로 있는지 본다.
//
// 읽는 주소
// - HTML: a·area·link의 href, script·img·iframe·audio·video·source·track·embed의 src, img·source의 srcset,
//   video의 poster, object의 data, form의 action, SVG use·image의 href(xlink:href),
//   사이트 주소로 시작하는 공유 미리보기 meta(og:url·og:image·twitter:image)의 content,
//   실습실 예제 목록 JSON(<script data-lab-examples>)의 codeUrl — 고를 때 받는 예제의 코드 파일(판 1.5.0, extractLabExampleCodeUrls)
// - CSS: url(…)과 @import
// - #위치: 가리키는 페이지에 그 id(또는 a 요소의 name)가 있는지. 실습실 공유 링크의 # 뒤(#code=…)는 id가 아니라 코드라 따로 본다(share-link-invalid)
//
// 문제로 보는 것(kind)
// - base-missing       사이트 뿌리 주소(/credits/ 등)인데 base(예: /하위-경로/)가 빠졌다 → GitHub Pages에서 404(사이트 뿌리로 빌드하면 — 판 1.10.0부터 공개 사이트 — 쉰다)
//                      (전체 주소 https://…로 적힌 사이트 주소 — 대표 주소·공유 미리보기 — 는 공개 사이트의 base(publicBase)로 본다.
//                       오프라인 배포판처럼 빌드 base가 공개 사이트와 달라도 대표 주소는 공개 사이트를 가리키기 때문이다)
// - not-found          가리키는 파일·페이지가 dist/에 없다
// - no-trailing-slash  페이지 주소 끝에 /가 없다(astro.config.mjs의 trailingSlash 'always' 정책, GitHub Pages가 301로 한 번 더 이동시킴)
// - anchor-not-found   #위치가 그 페이지에 없다
// - relative-in-404    404 페이지의 상대 주소(404 페이지는 어느 깊이의 주소에서도 보이므로 상대 주소가 깨진다)
// - example-not-found  실습실 주소의 ?example=<examples/ 아래 경로> 값이 실제 예제 파일이 아니다(실습실이 조용히 다른 예제를 연다)
// - example-wrong-lab  ?example= 파일은 있는데 그 예제를 싣지 않는 실습실로 연다(영상 처리 실습실에 esp32/ 예제, ESP32 실습실에 vision/ 예제 —
//                      실습실은 목록에서 못 찾아 조용히 첫 예제를 연다. 통신 차시의 컴퓨터 쪽·보드 쪽 한 쌍에서 생기기 쉽다, P4-08·2026-09-24 통합)
// - share-link-invalid 실습실 공유 링크(#code=<압축값>&ex=…&lab=… — src/lab/controls/share-link.ts)가 실습실이 아닌 쪽을 가리키거나, code= 값에
//                      압축 글자(A-Z a-z 0-9 + - $) 밖의 글자가 있거나, lab= 값이 그 쪽의 실습실 id(data-lab-id)가 아니다
//                      (원리 체험 쪽 public/ml/의 "실습실에서 열기" 링크 — 판 1.9.0. 압축을 풀어 보는 것은 외부 패키지가 있어야 해서 하지 않는다)
// 건너뛰는 것: 다른 사이트 주소, mailto:·tel:·javascript:·data:·blob:, 자바스크립트가 실행 중에 만드는 주소(검색 결과 등),
// <script>·<style> 안의 글자와 HTML 주석
//
// Node.js가 직접 읽으므로(scripts/check-links.mjs) JavaScript(JSDoc 타입 표기)로 쓰고 외부 패키지를 쓰지 않는다.

import fs from 'node:fs';
import path from 'node:path';

/**
 * @typedef {object} SiteAddress
 * @property {string} origin 사이트 도메인(예: https://songdocomputerpark-lang.github.io)
 * @property {string} base   이번 빌드의 하위 경로, 끝에 / 없음(예: /ai-physical-computing, 사이트 뿌리면 '')
 * @property {string} [publicBase] 공개 사이트의 하위 경로(없으면 base와 같다). 전체 주소(https://…)로 적힌 사이트 주소는 이 경로로 본다
 */

/**
 * @typedef {'base-missing' | 'not-found' | 'no-trailing-slash' | 'anchor-not-found' | 'relative-in-404' | 'example-not-found' | 'example-wrong-lab' | 'share-link-invalid'} LinkProblemKind
 */

/**
 * @typedef {object} LinkProblem
 * @property {string} file   문제가 있는 파일(dist/ 기준, / 구분)
 * @property {string} ref    파일에 적힌 주소 그대로
 * @property {LinkProblemKind} kind
 * @property {string} [target] 찾아본 파일(dist/ 기준)
 */

/**
 * @typedef {object} LinkReport
 * @property {number} pages        검사한 HTML 파일 수
 * @property {number} stylesheets  검사한 CSS 파일 수
 * @property {number} internal     확인한 사이트 안 주소 수(같은 주소도 적힌 곳마다 센다)
 * @property {number} anchors      그 가운데 #위치까지 확인한 수
 * @property {number} examples     실습실 주소의 ?example= 값까지 확인한 수
 * @property {number} external     건너뛴 다른 사이트 주소 수
 * @property {LinkProblem[]} problems
 */

/**
 * 실습실 페이지(dist/ 기준) → 그 실습실이 목록에 싣는 예제 폴더(examples/ 뒤 첫 칸). 표에 없는 페이지(4단원 통합 실습실처럼
 * 두 실습실을 함께 싣는 화면)는 검사하지 않는다. 폴더 규칙은 src/lab/vision/examples.ts(VISION_EXAMPLE_DIRS)·src/lab/esp32/examples.ts와 같다.
 */
const LAB_EXAMPLE_ROOTS = new Map([
  ['labs/vision/index.html', ['vision', 'desktop']],
  ['labs/esp32/index.html', ['esp32']],
]);

/** 실습실 공유 링크의 # 뒤는 늘 code=로 시작한다(share-link.ts SHARE_CODE_KEY — 옛 링크 모양과 같게 맨 앞) */
const SHARE_HASH_PREFIX = 'code=';
/** lz-string compressToEncodedURIComponent가 쓰는 글자(src/lab/controls/compress.ts) */
const SHARE_CODE_PATTERN = /^[A-Za-z0-9+$-]+$/u;
/** 실습실 틀의 실습실 id(LabShell.astro data-lab-id) */
const LAB_ID_ATTRIBUTE_PATTERN = /\sdata-lab-id="([^"]*)"/gu;

/** 404 페이지로 쓰이는 파일(GitHub Pages는 사이트 뿌리의 404.html을 없는 주소마다 보여 준다) */
const NOT_FOUND_PAGE = '404.html';

/** 요소별로 주소가 들어가는 속성 */
const URL_ATTRIBUTES = new Map([
  ['a', ['href']],
  ['area', ['href']],
  ['link', ['href']],
  ['script', ['src']],
  ['img', ['src', 'srcset']],
  ['source', ['src', 'srcset']],
  ['iframe', ['src']],
  ['audio', ['src']],
  ['video', ['src', 'poster']],
  ['track', ['src']],
  ['embed', ['src']],
  ['object', ['data']],
  ['form', ['action']],
  ['use', ['href', 'xlink:href']],
  ['image', ['href', 'xlink:href']],
]);

/** 사이트 주소를 content에 적는 공유 미리보기 meta */
const URL_META_PROPERTIES = new Set(['og:url', 'og:image', 'twitter:image']);

const TAG_PATTERN = /<([a-z][\w:-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/giu;
const ATTRIBUTE_PATTERN = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gu;
const SKIPPED_SCHEMES = /^(?:mailto|tel|sms|javascript|data|blob|about):/iu;
const HAS_SCHEME = /^[a-z][a-z\d+.-]*:/iu;
const NAMED_CHARACTER_REFERENCES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/**
 * dist/ 안 파일을 모두 모은다(/ 구분 상대 경로).
 * @param {string} rootDir
 * @returns {string[]}
 */
export function listFiles(rootDir) {
  /** @type {string[]} */
  const files = [];
  /** @param {string} directory */
  const walk = (directory) => {
    for (const dirent of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, dirent.name);
      if (dirent.isDirectory()) {
        walk(full);
      } else if (dirent.isFile()) {
        files.push(path.relative(rootDir, full).split(path.sep).join('/'));
      }
    }
  };
  walk(rootDir);
  return files.sort();
}

/**
 * package.json의 homepage(https://songdocomputerpark-lang.github.io/ — 판 1.10.0부터 사이트 뿌리)에서 도메인과 base를 읽는다.
 * src/config/site.ts와 같은 값인지는 단위 테스트(tests/unit/link-check.test.ts)가 확인한다.
 * @param {string} homepage
 * @returns {SiteAddress}
 */
export function siteFromHomepage(homepage) {
  const url = new URL(homepage);
  return { origin: url.origin, base: url.pathname.replace(/\/+$/u, '') };
}

/**
 * @param {string} text
 * @returns {string}
 */
function decodeCharacterReferences(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/giu, (whole, body) => {
    if (body.startsWith('#')) {
      const code = body[1] === 'x' || body[1] === 'X' ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED_CHARACTER_REFERENCES[/** @type {keyof typeof NAMED_CHARACTER_REFERENCES} */ (body.toLowerCase())] ?? whole;
  });
}

/**
 * <script>·<style>·<textarea>·<title> 안의 글자와 HTML 주석을 지운다(여는 태그의 속성은 남긴다).
 * @param {string} html
 * @returns {string}
 */
function stripNonMarkup(html) {
  return html
    .replace(/<!--[\s\S]*?-->/gu, '')
    .replace(/(<(script|style|textarea|title)\b[^>]*>)[\s\S]*?(<\/\2\s*>)/giu, '$1$3');
}

/**
 * @param {string} attributeText
 * @returns {Map<string, string>}
 */
function parseAttributes(attributeText) {
  /** @type {Map<string, string>} */
  const attributes = new Map();
  for (const match of attributeText.matchAll(ATTRIBUTE_PATTERN)) {
    const name = match[1].toLowerCase();
    if (!attributes.has(name)) {
      attributes.set(name, decodeCharacterReferences(match[2] ?? match[3] ?? match[4] ?? ''));
    }
  }
  return attributes;
}

/**
 * srcset 값에서 주소만 꺼낸다. 예: "a.webp 1x, b.webp 2x" → ["a.webp", "b.webp"]
 * @param {string} value
 * @returns {string[]}
 */
function splitSrcset(value) {
  return value
    .split(',')
    .map((candidate) => candidate.trim().split(/\s+/u)[0] ?? '')
    .filter((candidate) => candidate !== '');
}

/**
 * HTML에서 주소와 id를 읽는다.
 * @param {string} html
 * @param {SiteAddress} site
 * @returns {{ refs: string[], ids: Set<string> }}
 */
export function extractHtmlReferences(html, site) {
  /** @type {string[]} */
  const refs = [];
  /** @type {Set<string>} */
  const ids = new Set();
  for (const match of stripNonMarkup(html).matchAll(TAG_PATTERN)) {
    const tag = match[1].toLowerCase();
    const attributes = parseAttributes(match[2] ?? '');
    const id = attributes.get('id');
    if (id) {
      ids.add(id);
    }
    if (tag === 'a' && attributes.get('name')) {
      ids.add(/** @type {string} */ (attributes.get('name')));
    }
    if (tag === 'meta') {
      const property = (attributes.get('property') ?? attributes.get('name') ?? '').toLowerCase();
      const content = attributes.get('content') ?? '';
      if (URL_META_PROPERTIES.has(property) && content.startsWith(`${site.origin}/`)) {
        refs.push(content);
      }
      continue;
    }
    for (const attribute of URL_ATTRIBUTES.get(tag) ?? []) {
      const value = attributes.get(attribute);
      if (value === undefined) {
        continue;
      }
      if (attribute === 'srcset') {
        refs.push(...splitSrcset(value));
      } else {
        refs.push(value);
      }
    }
  }
  return { refs, ids };
}

/**
 * 실습실 예제 목록 JSON(LabShell의 `<script type="application/json" data-lab-examples>`)에 적힌 받을 주소(codeUrl)를 읽는다.
 * 판 1.5.0부터 키트 장치 도감 예제는 코드를 HTML에 심지 않고 이 주소(빌드가 만든 JSON 파일)에서 고를 때 받는다
 * (src/lab/controls/lazy-examples.ts) — <script> 안 글자는 다른 주소처럼 읽지 않으므로 여기서 따로 꺼내 같은 검사를 한다.
 * @param {string} html
 * @returns {string[]}
 */
export function extractLabExampleCodeUrls(html) {
  /** @type {string[]} */
  const refs = [];
  for (const match of html.matchAll(/<script\b[^>]*\bdata-lab-examples\b[^>]*>([\s\S]*?)<\/script\s*>/giu)) {
    /** @type {unknown} */
    let parsed;
    try {
      parsed = JSON.parse(match[1] ?? '[]');
    } catch {
      continue;
    }
    if (!Array.isArray(parsed)) {
      continue;
    }
    for (const item of parsed) {
      const codeUrl = item && typeof item === 'object' ? /** @type {Record<string, unknown>} */ (item).codeUrl : undefined;
      if (typeof codeUrl === 'string' && codeUrl !== '') {
        refs.push(codeUrl);
      }
    }
  }
  return refs;
}

/**
 * CSS에서 url(…)과 @import 주소를 읽는다.
 * @param {string} css
 * @returns {string[]}
 */
export function extractCssReferences(css) {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//gu, '');
  /** @type {string[]} */
  const refs = [];
  for (const match of withoutComments.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")\s]+))\s*\)/giu)) {
    refs.push(match[1] ?? match[2] ?? match[3] ?? '');
  }
  for (const match of withoutComments.matchAll(/@import\s+(?:"([^"]*)"|'([^']*)')/giu)) {
    refs.push(match[1] ?? match[2] ?? '');
  }
  return refs.filter((ref) => ref.trim() !== '');
}

/**
 * dist/ 안 파일이 사이트에서 열리는 주소
 * @param {string} file dist/ 기준 경로
 * @param {SiteAddress} site
 * @returns {string}
 */
export function publicUrlOf(file, site) {
  return `${site.origin}${site.base}/${file}`;
}

/**
 * @param {string} value
 * @returns {string}
 */
function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * dist/의 HTML·CSS를 모두 읽어 사이트 안 주소를 검사한다.
 * @param {string} distDir
 * @param {SiteAddress} site
 * @returns {LinkReport}
 */
export function checkLinks(distDir, site, options = {}) {
  // ?example= 값이 가리키는 예제 파일은 dist/에 복사되지 않으므로 저장소의 examples/ 폴더에서 찾는다.
  const examplesDir = options.examplesDir ?? path.join(distDir, '..', 'examples');
  const files = listFiles(distDir);
  const fileSet = new Set(files);
  /** @type {Map<string, Set<string>>} */
  const idCache = new Map();
  /** @type {LinkReport} */
  const report = { pages: 0, stylesheets: 0, internal: 0, anchors: 0, examples: 0, external: 0, problems: [] };

  /** @type {Map<string, Set<string>>} */
  const labIdCache = new Map();
  /**
   * 그 쪽에 있는 실습실 틀의 실습실 id(없으면 빈 모음 — 실습실이 아닌 쪽)
   * @param {string} file
   */
  const labIdsOf = (file) => {
    let ids = labIdCache.get(file);
    if (!ids) {
      const html = fs.readFileSync(path.join(distDir, ...file.split('/')), 'utf8');
      ids = new Set(Array.from(html.matchAll(LAB_ID_ATTRIBUTE_PATTERN), (match) => match[1] ?? ''));
      labIdCache.set(file, ids);
    }
    return ids;
  };

  /**
   * 실습실 공유 링크(#code=…&ex=…&lab=…)가 맞는지: 실습실 쪽이고, code= 값이 압축 글자뿐이고, lab=이 있으면 그 쪽의 실습실 id다.
   * @param {string} hash # 뒤 글자(풀지 않은 그대로 — +가 빈칸으로 바뀌지 않게)
   * @param {string} target
   */
  const isValidShareHash = (hash, target) => {
    const labs = labIdsOf(target);
    if (labs.size === 0) {
      return false;
    }
    /** @type {Map<string, string>} */
    const values = new Map();
    for (const part of hash.split('&')) {
      const separator = part.indexOf('=');
      if (separator > 0) {
        values.set(part.slice(0, separator), part.slice(separator + 1));
      }
    }
    if (!SHARE_CODE_PATTERN.test(values.get('code') ?? '')) {
      return false;
    }
    const lab = values.get('lab');
    return lab === undefined || labs.has(safeDecode(lab));
  };

  /** @param {string} file */
  const idsOf = (file) => {
    let ids = idCache.get(file);
    if (!ids) {
      ids = extractHtmlReferences(fs.readFileSync(path.join(distDir, ...file.split('/')), 'utf8'), site).ids;
      idCache.set(file, ids);
    }
    return ids;
  };

  /**
   * @param {string} file
   * @param {string} ref
   */
  const checkReference = (file, ref) => {
    const value = ref.trim();
    if (value === '' || value === '#' || SKIPPED_SCHEMES.test(value)) {
      return;
    }
    if (file === NOT_FOUND_PAGE && !value.startsWith('/') && !value.startsWith('#') && !HAS_SCHEME.test(value)) {
      report.problems.push({ file, ref, kind: 'relative-in-404' });
      return;
    }
    /** @type {URL} */
    let url;
    try {
      url = new URL(value, publicUrlOf(file, site));
    } catch {
      report.problems.push({ file, ref, kind: 'not-found' });
      return;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return;
    }
    if (url.origin !== site.origin) {
      report.external += 1;
      return;
    }
    report.internal += 1;
    // 전체 주소로 적힌 사이트 주소(대표 주소·공유 미리보기)는 공개 사이트 주소다 — 빌드 base가 달라도(오프라인 배포판) 공개 사이트의 base로 본다.
    const rootBase = HAS_SCHEME.test(value) || value.startsWith('//') ? (site.publicBase ?? site.base) : site.base;
    const rootPrefix = `${rootBase}/`;
    if (url.pathname === rootBase) {
      report.problems.push({ file, ref, kind: 'no-trailing-slash', target: 'index.html' });
      return;
    }
    if (!url.pathname.startsWith(rootPrefix)) {
      report.problems.push({ file, ref, kind: 'base-missing' });
      return;
    }

    const sitePath = safeDecode(url.pathname.slice(rootPrefix.length));
    /** @type {string} */
    let target;
    if (sitePath === '' || sitePath.endsWith('/')) {
      target = `${sitePath}index.html`;
      if (!fileSet.has(target)) {
        report.problems.push({ file, ref, kind: 'not-found', target });
        return;
      }
    } else if (fileSet.has(sitePath)) {
      target = sitePath;
    } else if (fileSet.has(`${sitePath}/index.html`)) {
      report.problems.push({ file, ref, kind: 'no-trailing-slash', target: `${sitePath}/index.html` });
      return;
    } else {
      report.problems.push({ file, ref, kind: 'not-found', target: sitePath });
      return;
    }

    // 실습실 주소의 ?example=<examples/ 아래 경로>는 차시 md가 손으로 적는 값이라, 예제 파일 이름이 바뀌면
    // 링크는 200인데 학생에게 다른 예제가 열린다(lab-shell.ts는 못 찾으면 첫 예제로 대신 연다). 빌드 때 여기서 잡는다.
    const exampleRef = url.searchParams.get('example');
    if (exampleRef !== null && exampleRef !== '' && target.endsWith('.html')) {
      report.examples += 1;
      const parts = exampleRef.split('/');
      const unsafe = parts.length === 0 || parts.some((part) => part === '' || part === '.' || part === '..');
      if (unsafe || !fs.existsSync(path.join(examplesDir, ...parts))) {
        report.problems.push({ file, ref, kind: 'example-not-found', target: `examples/${exampleRef}` });
      } else {
        const roots = LAB_EXAMPLE_ROOTS.get(target);
        if (roots !== undefined && !roots.includes(parts[0] ?? '')) {
          report.problems.push({ file, ref, kind: 'example-wrong-lab', target: `examples/${exampleRef}` });
        }
      }
    }

    const anchor = safeDecode(url.hash.slice(1));
    if (anchor === '' || anchor.startsWith(':~:') || !target.endsWith('.html')) {
      return;
    }
    report.anchors += 1;
    if (url.hash.startsWith(`#${SHARE_HASH_PREFIX}`)) {
      if (!isValidShareHash(url.hash.slice(1), target)) {
        report.problems.push({ file, ref, kind: 'share-link-invalid', target });
      }
      return;
    }
    if (!idsOf(target).has(anchor)) {
      report.problems.push({ file, ref, kind: 'anchor-not-found', target });
    }
  };

  for (const file of files) {
    if (file.endsWith('.html')) {
      report.pages += 1;
      const html = fs.readFileSync(path.join(distDir, ...file.split('/')), 'utf8');
      const { refs, ids } = extractHtmlReferences(html, site);
      idCache.set(file, ids);
      for (const ref of refs) {
        checkReference(file, ref);
      }
      for (const ref of extractLabExampleCodeUrls(html)) {
        checkReference(file, ref);
      }
    } else if (file.endsWith('.css')) {
      report.stylesheets += 1;
      for (const ref of extractCssReferences(fs.readFileSync(path.join(distDir, ...file.split('/')), 'utf8'))) {
        checkReference(file, ref);
      }
    }
  }
  return report;
}

/** 문제 종류별 한국어 설명과 고치는 법 */
const PROBLEM_MESSAGES = {
  'base-missing': (/** @type {SiteAddress} */ site) =>
    `사이트 주소 앞부분(${site.base}/)이 빠졌어요. .astro 파일에서는 withBase('경로/')로 링크를 만들어요.`,
  'not-found': (/** @type {SiteAddress} */ _site, /** @type {string} */ dirLabel) =>
    `가리키는 파일이나 페이지가 빌드 결과(${dirLabel}/)에 없어요. 주소의 철자와 파일 위치를 확인해요.`,
  'no-trailing-slash': () => '페이지 주소는 끝에 /를 붙여요(사이트 규칙). 예: …/credits/',
  'anchor-not-found': () => '주소 뒤 #위치(id)가 그 페이지에 없어요. 제목의 id나 #이름의 철자를 확인해요.',
  'relative-in-404': () => '404 페이지는 어느 주소에서나 보이므로 상대 주소가 깨져요. withBase()로 만든 주소를 써요.',
  'example-not-found': () => '실습실 주소의 ?example= 값이 examples/ 아래에 없는 파일이에요. 그대로 두면 실습실이 조용히 첫 예제를 열어요 — 파일 경로를 고쳐요.',
  'example-wrong-lab': () =>
    '?example= 예제를 싣지 않는 실습실로 열어요(esp32/ 예제는 ESP32 실습실, vision/·desktop/ 예제는 영상 처리 실습실). 그대로 두면 실습실이 조용히 첫 예제를 열어요 — 링크의 실습실 주소를 고쳐요(차시는 LessonExamples가 예제 경로로 실습실을 고른다).',
  'share-link-invalid': () =>
    '실습실 공유 링크(#code=…)가 맞지 않아요. 실습실 쪽 주소이고, code= 값은 실습실의 [공유 링크]가 만든 글자 그대로이고, lab= 값은 그 쪽의 실습실 id(vision·esp32 등)인지 확인해요.',
};

/**
 * 검사 결과를 한국어 문장으로 만든다.
 * @param {LinkReport} report
 * @param {SiteAddress} site
 * @param {{ dirLabel?: string }} [options] dirLabel: 문장에 쓸 빌드 결과 폴더 이름(기본 dist — APC_OUT_DIR로 바꿨을 때)
 * @returns {string}
 */
export function formatLinkReport(report, site, options = {}) {
  const dirLabel = options.dirLabel ?? 'dist';
  const summary =
    `HTML ${report.pages}개와 CSS ${report.stylesheets}개에서 사이트 안 주소 ${report.internal}개` +
    `(#위치 ${report.anchors}개, 실습실 예제 ${report.examples}개 포함)를 확인했어요. 다른 사이트 주소 ${report.external}개는 건너뛰었어요.`;
  if (report.problems.length === 0) {
    return `[링크 검사] 통과 — ${summary}`;
  }
  const lines = [`[링크 검사] 실패 — 문제 ${report.problems.length}개. ${summary}`];
  for (const problem of report.problems) {
    const target = problem.target ? ` (찾아본 파일: ${dirLabel}/${problem.target})` : '';
    lines.push(`- ${dirLabel}/${problem.file}: "${problem.ref}"${target}`);
    lines.push(`  ${PROBLEM_MESSAGES[problem.kind](site, dirLabel)}`);
  }
  return lines.join('\n');
}
