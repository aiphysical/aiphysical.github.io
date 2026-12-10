/**
 * 예전 주소에서 쓰던 기록을 새 주소로 옮기기 — 받는 쪽(판 1.11.0, DECISIONS C248).
 *
 * 판 1.11.0에 사이트가 새 계정의 사용자 사이트(https://aiphysical.github.io/)로 옮겼다. 브라우저 저장 공간(localStorage)은
 * 출처(origin)마다 따로여서, 예전 주소(siteConfig.previousOrigin)에 남은 학생 기록(진도·자동 저장 코드·설정)이 새 주소에서는 보이지 않는다.
 * 예전 주소에는 다리만 남긴다(bridge/old-address/ — 예전 저장소가 공개한다). 학생이 예전 링크·QR로 들어오면
 *   ① 다리(bridge/old-address/site/bridge.js)가 그 브라우저의 이 사이트 기록(머리말 'ai-physical-computing:')을 모아 압축해
 *      새 주소 /move/의 주소 조각(# 뒤 — 서버로 가지 않아 GitHub 기록에도 남지 않는다)에 담아 넘기고
 *   ② /move/ 쪽(src/pages/move/index.astro)이 이 파일로 풀어 이 주소의 저장 공간에 넣은 뒤 원래 가려던 쪽으로 넘긴다.
 * 예전 주소의 기록은 지우지 않는다(그대로 남는 사본).
 *
 * 넣는 규칙 — 이 주소에 이미 있는 값은 덮지 않는다.
 * - 진도(progress:v1)는 두 쪽을 합친다(src/lib/progress.ts mergeProgress).
 * - 다른 이름은 이 주소에 없을 때만 넣는다.
 * - 이 사이트의 이름이 아니거나(머리말), 출처마다 달라 옮겨도 못 쓰는 이름(NOT_MOVED_NAMES)은 넣지 않는다.
 * - 다른 사이트가 링크 하나로 값을 심지 못하게, 예전 주소에서 넘어온 때(document.referrer — 다리가 출처를 보내게 적어 둔다)만 넣는다.
 *
 * 다리와 이 파일은 같은 약속(MOVE_PAYLOAD_PARAM·판 번호·이름 목록·압축 방식 deflate)을 쓴다. 바꿀 때는 둘을 함께 고친다
 * (tests/unit/move-records.test.ts가 다리의 bridge.js로 싸서 이 파일로 푸는 오가기를 확인한다).
 */
import { siteConfig } from '../config/site.ts';
import { hasProgress, mergeProgress, PROGRESS_STORAGE_NAME, readProgress, sanitizeProgress } from './progress.ts';
import { isOurKey, isValidStorageName, resolveStorage, STORAGE_KEY_PREFIX, writeJson, type StorageSource } from './storage.ts';

/** 주소 조각 이름: /move/#apc-move=<판><방식>.<글> (방식 z = deflate 압축, j = 압축 없음) */
export const MOVE_PAYLOAD_PARAM = 'apc-move';
/** 다리와 맞춘 약속의 판 */
export const MOVE_PAYLOAD_VERSION = 1;
/** 예전 주소에 붙이면 다리가 "이미 보냈다" 표시를 무시하고 다시 보낸다(이 쪽의 [예전 주소에서 기록 가져오기]) */
export const BRING_RECORDS_PARAM = 'bring-records';
/** 이 쪽의 경로(base 뒤) */
export const MOVE_PAGE_PATH = '/move/';

/**
 * 옮기지 않는 이름(머리말 뺀 이름) — 다리(bridge.js NOT_MOVED_NAMES)와 같다.
 * 받는 쪽이 다시 거르는 까닭: 이 주소에 들어오는 값은 여기서 마지막으로 가린다.
 */
export const NOT_MOVED_NAMES: readonly string[] = Object.freeze([
  // 미리 받기를 끝낸 판(src/lab/loader/constants.ts) — 캐시는 출처마다 따로라 새 주소에서는 아직 받지 않았다
  'module:loading:prefetched',
  // 저장 공간 점검이 잠깐 쓰는 이름(src/lib/capabilities.ts)
  'storage-test',
  // 고른 카메라의 deviceId(src/lab/vision/camera-devices.ts) — 출처마다 다른 무작위 글자라 새 주소에서는 못 쓴다
  'vision:camera',
  // 다리가 "이 기록은 보냈다"를 적어 두는 이름(예전 주소에만 쓴다)
  'moved:sent',
]);

/** 값 하나의 길이 한도(깨지거나 부풀린 값이 저장 공간을 채우지 않게 — localStorage 전체가 대개 5MB) */
export const MAX_MOVED_VALUE_LENGTH = 1_000_000;
/** 한 번에 받는 이름 수 한도 */
export const MAX_MOVED_ITEMS = 5000;
/** 넘겨 갈 주소 길이 한도 */
const MAX_TARGET_LENGTH = 2000;

/** 다리가 보낸 기록 */
export interface MovePayload {
  /** 넘겨 갈 쪽(사이트 안 경로 + ?검색 + #위치) — 쓰기 전에 safeTargetPath로 거른다 */
  readonly to: string;
  /** 옮길 값(실제 저장 이름 → 값). 이 사이트의 이름인지는 넣을 때 가린다. */
  readonly items: ReadonlyMap<string, string>;
  /** 주소 길이 한도 때문에 다리가 예전 주소에 남겨 둔 이름 수 */
  readonly left: number;
}

/** 넣은 결과 */
export interface MoveResult {
  /** 새로 넣은 이름 수 */
  readonly added: number;
  /** 진도를 합쳤으면 1 */
  readonly merged: number;
  /** 이 주소에 이미 있어 그대로 둔 수 */
  readonly kept: number;
  /** 규칙에 맞지 않아 버린 수 */
  readonly ignored: number;
  /** 넣으려다 못 넣은 수(저장 공간이 막히거나 가득 참) */
  readonly failed: number;
  /** 다리가 예전 주소에 남겨 둔 수 */
  readonly left: number;
}

/** 압축 풀기 스트림을 만드는 것(브라우저·Node의 DecompressionStream). 시험에서 없앨 수 있게 인자로 받는다. */
export type DecompressionStreamConstructor = new (format: 'deflate') => TransformStream<Uint8Array, Uint8Array>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 주소 조각(#…)에서 옮길 기록 글을 꺼낸다. 없으면 null. */
export function readPayloadText(hash: string): string | null {
  const text = typeof hash === 'string' ? hash.replace(/^#/u, '') : '';
  const head = `${MOVE_PAYLOAD_PARAM}=`;
  if (!text.startsWith(head)) {
    return null;
  }
  const value = text.slice(head.length);
  return value === '' ? null : value;
}

/** base64url 글을 바이트로. 모양이 틀리면 null. */
function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/u.test(text)) {
    return null;
  }
  const base64 = text.replace(/-/gu, '+').replace(/_/gu, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function inflate(bytes: Uint8Array, Decompression: DecompressionStreamConstructor): Promise<Uint8Array> {
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  const stream = source.pipeThrough(new Decompression('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function defaultDecompression(): DecompressionStreamConstructor | undefined {
  const holder = globalThis as { DecompressionStream?: DecompressionStreamConstructor };
  return holder.DecompressionStream;
}

/** 풀어 낸 값(어떤 모양이든)을 다리가 보낸 기록으로 바꾼다. 약속에 맞지 않으면 null. */
export function sanitizePayload(raw: unknown): MovePayload | null {
  if (!isRecord(raw) || raw.v !== MOVE_PAYLOAD_VERSION || !isRecord(raw.items)) {
    return null;
  }
  const items = new Map<string, string>();
  for (const [key, value] of Object.entries(raw.items)) {
    if (items.size >= MAX_MOVED_ITEMS) {
      break;
    }
    if (typeof value === 'string') {
      items.set(key, value);
    }
  }
  const left = typeof raw.left === 'number' && Number.isInteger(raw.left) && raw.left >= 0 ? raw.left : 0;
  return { to: typeof raw.to === 'string' ? raw.to : '', items, left };
}

/**
 * 주소 조각에서 다리가 보낸 기록을 풀어 낸다. 없거나 깨졌거나 약속 판이 다르면 null.
 * 압축 글(z)인데 이 브라우저에 압축 풀기가 없으면 null — 다리도 같은 브라우저에서 돌아 압축이 없으면 j로 보낸다.
 */
export async function decodeMovePayload(
  hash: string,
  Decompression: DecompressionStreamConstructor | null | undefined = defaultDecompression(),
): Promise<MovePayload | null> {
  const text = readPayloadText(hash);
  if (text === null) {
    return null;
  }
  const match = /^(\d+)([zj])\.([A-Za-z0-9_-]*)$/u.exec(text);
  if (!match || Number(match[1]) !== MOVE_PAYLOAD_VERSION) {
    return null;
  }
  const bytes = fromBase64Url(match[3] ?? '');
  if (bytes === null) {
    return null;
  }
  try {
    let plain: Uint8Array = bytes;
    if (match[2] === 'z') {
      if (typeof Decompression !== 'function') {
        return null;
      }
      plain = await inflate(bytes, Decompression);
    }
    return sanitizePayload(JSON.parse(new TextDecoder().decode(plain)) as unknown);
  } catch {
    return null;
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/**
 * 다리가 보낸 기록을 이 주소의 저장 공간에 넣는다(위 머리말의 규칙). 저장 공간은 인자로 바꿔 넣을 수 있다(단위 테스트).
 * 저장 공간을 못 쓰면 넣을 값은 모두 failed로 센다 — 예전 주소의 기록은 그대로 남는다.
 */
export function importMovedRecords(payload: MovePayload, source?: StorageSource): MoveResult {
  const storage = resolveStorage(source);
  let added = 0;
  let merged = 0;
  let kept = 0;
  let ignored = 0;
  let failed = 0;
  for (const [key, value] of payload.items) {
    const name = isOurKey(key) ? key.slice(STORAGE_KEY_PREFIX.length) : '';
    if (name === '' || !isValidStorageName(name) || NOT_MOVED_NAMES.includes(name) || value.length > MAX_MOVED_VALUE_LENGTH) {
      ignored += 1;
      continue;
    }
    if (storage === null) {
      failed += 1;
      continue;
    }
    if (name === PROGRESS_STORAGE_NAME) {
      const earlier = sanitizeProgress(parseJson(value));
      if (!hasProgress(earlier)) {
        ignored += 1;
        continue;
      }
      if (writeJson(PROGRESS_STORAGE_NAME, mergeProgress(earlier, readProgress(storage)), storage)) {
        merged += 1;
      } else {
        failed += 1;
      }
      continue;
    }
    let existing: string | null;
    try {
      existing = storage.getItem(key);
    } catch {
      failed += 1;
      continue;
    }
    if (existing !== null) {
      kept += 1;
      continue;
    }
    try {
      storage.setItem(key, value);
      added += 1;
    } catch {
      failed += 1;
    }
  }
  return { added, merged, kept, ignored, failed, left: payload.left };
}

/** 이 쪽으로 넘어온 곳(document.referrer)이 예전 주소인지. 다리는 출처만 보내게 적어 둔다(<meta name="referrer" content="origin">). */
export function isFromPreviousSite(referrer: string, previousOrigin: string = siteConfig.previousOrigin): boolean {
  return typeof referrer === 'string' && previousOrigin !== '' && (referrer === previousOrigin || referrer.startsWith(`${previousOrigin}/`));
}

/**
 * 넘겨 갈 쪽을 이 사이트 안의 경로로 거른다: /로 시작하고 //·\·제어 글자가 없는 것만. 아니면 fallback(사이트 첫 쪽).
 * 다른 사이트로 넘기는 통로(열린 넘겨주기)가 되지 않게 한다.
 */
export function safeTargetPath(to: unknown, fallback: string = `${siteConfig.base}/`): string {
  if (typeof to !== 'string' || to.length === 0 || to.length > MAX_TARGET_LENGTH) {
    return fallback;
  }
  // eslint-disable-next-line no-control-regex -- 제어 글자를 막는 검사다
  if (!to.startsWith('/') || to.startsWith('//') || /[\\\u0000-\u001f\u007f]/u.test(to)) {
    return fallback;
  }
  return to;
}

/** 예전 주소에 이 브라우저의 기록을 다시 보내 달라고 하는 주소(돌아올 쪽 = returnPath) */
export function bringRecordsUrl(returnPath: string = `${siteConfig.base}${MOVE_PAGE_PATH}`, previousOrigin: string = siteConfig.previousOrigin): string {
  const url = new URL(safeTargetPath(returnPath), `${previousOrigin}/`);
  url.searchParams.set(BRING_RECORDS_PARAM, '1');
  return url.href;
}

/** 넣은 결과를 사람에게 보일 한 줄로 */
export function describeMoveResult(result: MoveResult): string {
  const parts: string[] = [];
  if (result.merged > 0) {
    parts.push('진도를 합쳤어요');
  }
  if (result.added > 0) {
    parts.push(`코드·설정 ${result.added}개를 넣었어요`);
  }
  if (result.kept > 0) {
    parts.push(`이 주소에 이미 있던 ${result.kept}개는 그대로 뒀어요`);
  }
  let text = parts.length > 0 ? `예전 주소의 기록을 옮겼어요: ${parts.join(', ')}.` : '예전 주소에서 새로 옮길 기록이 없었어요.';
  if (result.failed > 0) {
    text += ` ${result.failed}개는 이 브라우저의 저장 공간이 막혔거나 가득 차서 넣지 못했어요.`;
  }
  if (result.left > 0) {
    text += ` 너무 큰 기록 ${result.left}개는 옮기지 못했어요.`;
  }
  if (result.failed > 0 || result.left > 0) {
    text += ' 예전 주소의 기록은 지우지 않고 그대로 남아 있어요.';
  }
  return text;
}

function showStatus(doc: Document, text: string): void {
  const status = doc.querySelector<HTMLElement>('[data-move-status]');
  if (status) {
    status.textContent = text;
    status.hidden = false;
  }
}

function showContinue(doc: Document, href: string): void {
  const link = doc.querySelector<HTMLAnchorElement>('[data-move-continue]');
  if (link) {
    link.href = href;
    link.hidden = false;
  }
}

/**
 * /move/ 쪽에서 돈다: 주소 조각에 다리가 보낸 기록이 있으면 풀어 넣고, 가려던 쪽으로 넘긴다.
 * 가려던 쪽이 이 쪽이면([예전 주소에서 기록 가져오기]로 돌아온 때) 넘기지 않고 결과를 보인다. 기록이 없으면 아무것도 하지 않는다(안내만 보인다).
 */
export async function runMovePage(doc: Document = document, win: Window = window): Promise<void> {
  const hash = win.location.hash;
  if (readPayloadText(hash) === null) {
    return;
  }
  // 기록 글을 주소에서 먼저 지운다(뒤로 가기·주소 복사로 다시 쓰이지 않게).
  try {
    win.history.replaceState(win.history.state, '', `${win.location.pathname}${win.location.search}`);
  } catch {
    // 주소를 못 바꿔도 옮기기는 그대로 한다.
  }
  const payload = await decodeMovePayload(hash);
  if (payload === null) {
    showStatus(doc, '예전 주소에서 넘어온 기록을 읽지 못했어요. 아래 [예전 주소에서 기록 가져오기]로 다시 해 보세요.');
    return;
  }
  const target = new URL(safeTargetPath(payload.to), win.location.origin);
  const continueHref = target.origin === win.location.origin ? target.href : `${win.location.origin}${siteConfig.base}/`;
  if (!isFromPreviousSite(doc.referrer)) {
    showStatus(doc, '예전 주소에서 넘어온 기록이 아니어서 넣지 않았어요. 예전 주소의 기록은 아래 [예전 주소에서 기록 가져오기]로 옮길 수 있어요.');
    showContinue(doc, continueHref);
    return;
  }
  const result = importMovedRecords(payload);
  const backHere = target.pathname === `${siteConfig.base}${MOVE_PAGE_PATH}`;
  if (backHere || result.failed > 0 || result.left > 0) {
    showStatus(doc, describeMoveResult(result));
    if (!backHere) {
      showContinue(doc, continueHref);
    }
    return;
  }
  win.location.replace(continueHref);
}
