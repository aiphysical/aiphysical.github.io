// 예전 주소의 다리 — 판 1.11.0(DECISIONS C248). 예전 저장소(songdocomputerpark-lang/songdocomputerpark-lang.github.io)가 공개한다.
//
// 사이트는 https://aiphysical.github.io/ 로 옮겼다. 예전 주소(https://songdocomputerpark-lang.github.io/…, 그 전의 …/ai-physical-computing/…)로
// 들어온 사람을 새 주소의 같은 쪽으로 넘긴다(?검색어·#위치 그대로, location.replace라 뒤로 가기 기록에 남지 않는다).
// 이 브라우저에 이 사이트 기록(머리말 'ai-physical-computing:' — 진도·자동 저장 코드·설정)이 있으면 압축해 새 주소 /move/의 주소 조각(# 뒤 —
// 서버로 가지 않는다)에 담아 함께 보내고, 받는 쪽(새 저장소 src/lib/move-records.ts)이 새 주소의 저장 공간에 넣은 뒤 가려던 쪽으로 넘긴다.
// - 같은 주소를 쓰는 다른 사이트(/songdo-ox-quiz/ 등)의 기록은 건드리지도 보내지도 않는다(머리말로 가린다).
// - 예전 주소의 기록은 지우지 않는다. 한 번 보낸 기록은 표시(moved:sent)를 남겨, 바뀌지 않았으면 다음부터는 기록 없이 넘긴다.
//   주소 끝에 ?bring-records 가 붙으면(새 주소 /move/의 [예전 주소에서 기록 가져오기]) 표시와 상관없이 다시 보낸다.
// - 약속(조각 이름·판·이름 목록·압축 방식 deflate)은 받는 쪽과 같다. 바꾸면 둘을 함께 고친다(새 저장소 tests/unit/move-records.test.ts).
// 모듈 스크립트를 못 도는 브라우저는 쪽에 적힌 새 주소 링크로 간다(index.html·404.html).

/** 새 주소(출처) */
export const NEW_ORIGIN = 'https://aiphysical.github.io';
/** 이 사이트가 브라우저 저장 공간에 쓰는 이름의 머리말(새 저장소 src/lib/storage.ts STORAGE_KEY_PREFIX) */
export const KEY_PREFIX = 'ai-physical-computing:';
/** 판 1.9.4까지 사이트가 있던 하위 경로(새 저장소 src/config/site.ts legacyBase) */
export const LEGACY_BASE = '/ai-physical-computing';
/** 기록을 받는 새 주소의 쪽 */
export const MOVE_PATH = '/move/';
/** 주소 조각 이름 */
export const PAYLOAD_PARAM = 'apc-move';
/** 약속의 판 */
export const PAYLOAD_VERSION = 1;
/** 붙으면 "보냈다" 표시를 무시하고 다시 보낸다 */
export const BRING_PARAM = 'bring-records';
/** "이 기록은 보냈다" 표시(머리말 뺀 이름) — 값은 보낸 기록의 지문 */
export const SENT_NAME = 'moved:sent';
/** 옮기지 않는 이름(머리말 뺀 이름) — 새 저장소 src/lib/move-records.ts NOT_MOVED_NAMES와 같다 */
export const NOT_MOVED_NAMES = Object.freeze(['module:loading:prefetched', 'storage-test', 'vision:camera', SENT_NAME]);
/** 진도 이름 — 주소 길이 한도에 걸려 덜어 낼 때도 끝까지 남긴다 */
export const PROGRESS_NAME = 'progress:v1';
/** 새 주소로 넘기는 주소 전체의 길이 한도(Firefox가 받는 주소 길이 안쪽) */
export const MAX_URL_LENGTH = 1000000;

/**
 * 예전 주소의 경로를 새 주소의 경로로: 판 1.9.4까지의 하위 경로(/ai-physical-computing)는 뗀다.
 * 뒤 글자가 영문·숫자·'-'면(…/ai-physical-computing-notes 같은 다른 이름) 떼지 않는다(새 저장소 src/pages/404.astro와 같은 규칙).
 * @param {string} pathname
 * @returns {string}
 */
export function mapPath(pathname) {
  const path = typeof pathname === 'string' && pathname.charAt(0) === '/' ? pathname : '/';
  if (path.indexOf(LEGACY_BASE) !== 0 || /[A-Za-z0-9-]/.test(path.charAt(LEGACY_BASE.length))) {
    return path;
  }
  const rest = path.slice(LEGACY_BASE.length);
  return rest.charAt(0) === '/' ? rest : `/${rest}`;
}

/**
 * ?검색어에서 bring-records만 뗀다. 없으면 글자 그대로 둔다(다시 쓰면 인코딩이 바뀔 수 있어서).
 * @param {string} search
 * @returns {{ search: string, bring: boolean }}
 */
export function splitSearch(search) {
  const text = typeof search === 'string' ? search : '';
  const params = new URLSearchParams(text);
  if (!params.has(BRING_PARAM)) {
    return { search: text, bring: false };
  }
  params.delete(BRING_PARAM);
  const rest = params.toString();
  return { search: rest === '' ? '' : `?${rest}`, bring: true };
}

/**
 * 이 사이트의 기록만 모은다(머리말로 시작하고 옮기는 이름). 저장 공간을 못 쓰면 빈 모음.
 * @param {Storage | null | undefined} storage
 * @returns {Record<string, string>}
 */
export function collectRecords(storage) {
  /** @type {Record<string, string>} */
  const items = Object.create(null);
  if (!storage) {
    return items;
  }
  let length = 0;
  try {
    length = storage.length;
  } catch {
    return items;
  }
  for (let index = 0; index < length; index += 1) {
    let key = null;
    let value = null;
    try {
      key = storage.key(index);
      value = key === null ? null : storage.getItem(key);
    } catch {
      continue;
    }
    if (typeof key !== 'string' || typeof value !== 'string' || key.indexOf(KEY_PREFIX) !== 0 || key.length === KEY_PREFIX.length) {
      continue;
    }
    if (NOT_MOVED_NAMES.indexOf(key.slice(KEY_PREFIX.length)) !== -1) {
      continue;
    }
    items[key] = value;
  }
  return items;
}

/**
 * 기록의 지문(FNV-1a 32비트 + 개수). 같은 기록을 다시 보내지 않으려고 쓴다.
 * @param {Record<string, string>} items
 * @returns {string}
 */
export function fingerprint(items) {
  const keys = Object.keys(items).sort();
  let hash = 0x811c9dc5;
  for (const key of keys) {
    const text = `${key}\u0000${items[key]}\u0001`;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
  }
  return `${keys.length}-${hash.toString(16).padStart(8, '0')}`;
}

/**
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function toBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(index, index + chunk)));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/u, '');
}

/**
 * 보낼 값을 주소 조각 글로: deflate로 압축할 수 있으면 '1z.'+base64url, 아니면 '1j.'+base64url(JSON).
 * @param {unknown} data
 * @param {any} [Compression] 압축 스트림을 만드는 것(시험에서 null로 없앨 수 있게 인자로 받는다)
 * @returns {Promise<string>}
 */
export async function encodePayload(data, Compression = globalThis.CompressionStream) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  if (typeof Compression === 'function') {
    try {
      const source = new ReadableStream({
        start(controller) {
          controller.enqueue(bytes);
          controller.close();
        },
      });
      const packed = new Uint8Array(await new Response(source.pipeThrough(new Compression('deflate'))).arrayBuffer());
      return `${PAYLOAD_VERSION}z.${toBase64Url(packed)}`;
    } catch {
      // 압축이 안 되면 그대로 보낸다.
    }
  }
  return `${PAYLOAD_VERSION}j.${toBase64Url(bytes)}`;
}

/**
 * 어디로 넘길지 정한다.
 * @param {{ pathname: string, search: string, hash: string }} where 지금 주소(location)
 * @param {Storage | null | undefined} storage 이 주소의 localStorage
 * @param {{ Compression?: any, maxUrlLength?: number }} [options]
 * @returns {Promise<{ url: string, sent: string | null, moved: number, left: number }>}
 *   url: 넘길 주소, sent: 보낸 기록의 지문(보내지 않으면 null), moved·left: 담은·남긴 이름 수
 */
export async function planMove(where, storage, options = {}) {
  const { search, bring } = splitSearch(where.search);
  const to = `${mapPath(where.pathname)}${search}${typeof where.hash === 'string' ? where.hash : ''}`;
  const plain = { url: `${NEW_ORIGIN}${to}`, sent: null, moved: 0, left: 0 };
  const items = collectRecords(storage);
  const keys = Object.keys(items);
  if (keys.length === 0) {
    return plain;
  }
  const print = fingerprint(items);
  let previous = null;
  try {
    previous = storage ? storage.getItem(`${KEY_PREFIX}${SENT_NAME}`) : null;
  } catch {
    previous = null;
  }
  if (!bring && previous === print) {
    return plain;
  }
  // 주소 길이 한도를 넘으면 큰 값부터 덜어 낸다(진도는 끝까지 남긴다). 덜어 낸 기록은 예전 주소에 그대로 있다.
  const progressKey = `${KEY_PREFIX}${PROGRESS_NAME}`;
  const order = keys.sort((a, b) => {
    if (a === progressKey || b === progressKey) {
      return a === progressKey ? -1 : 1;
    }
    return items[a].length - items[b].length;
  });
  const maxUrlLength = options.maxUrlLength ?? MAX_URL_LENGTH;
  for (let count = order.length; count >= 1; count -= 1) {
    /** @type {Record<string, string>} */
    const chosen = {};
    for (const key of order.slice(0, count)) {
      chosen[key] = items[key];
    }
    const left = order.length - count;
    const encoded = await encodePayload({ v: PAYLOAD_VERSION, to, items: chosen, left }, options.Compression);
    const url = `${NEW_ORIGIN}${MOVE_PATH}#${PAYLOAD_PARAM}=${encoded}`;
    if (url.length <= maxUrlLength) {
      return { url, sent: print, moved: count, left };
    }
  }
  return plain;
}

/**
 * 쪽이 열리면 돈다: 넘길 주소를 정하고, 기록을 보냈으면 표시를 남긴 뒤 넘긴다. 무엇이 틀려도 새 주소로는 넘긴다.
 * @param {Window} [win]
 * @returns {Promise<void>}
 */
export async function run(win = window) {
  const where = win.location;
  let storage = null;
  try {
    storage = win.localStorage;
  } catch {
    storage = null;
  }
  let plan;
  try {
    plan = await planMove(where, storage);
  } catch {
    plan = { url: `${NEW_ORIGIN}${mapPath(where.pathname)}${splitSearch(where.search).search}${where.hash}`, sent: null, moved: 0, left: 0 };
  }
  if (plan.sent !== null && storage) {
    try {
      storage.setItem(`${KEY_PREFIX}${SENT_NAME}`, plan.sent);
    } catch {
      // 표시를 못 남기면 다음에 한 번 더 보낼 뿐이다(받는 쪽은 이미 있는 값을 덮지 않는다).
    }
  }
  win.location.replace(plan.url);
}
