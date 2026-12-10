// 예전 주소(https://songdocomputerpark-lang.github.io/)에 등록돼 있던 이 사이트의 서비스 워커를 거둔다(판 1.11.0, DECISIONS C248).
// 사이트는 https://aiphysical.github.io/ 로 옮겼다. 예전 주소로 들어온 브라우저가 등록된 워커를 새로 확인하면 이 글을 받아 설치하고,
// 활성화하면서 이 사이트가 쓰던 캐시(이름 apc-…)만 지운 뒤 등록을 스스로 푼다. 요청은 가로채지 않는다(fetch 처리기 없음).
// 같은 주소를 쓰는 다른 사이트(/songdo-ox-quiz/ 등)의 캐시·저장 공간은 건드리지 않는다. 학생 기록(localStorage)도 지우지 않는다.
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        for (const name of await caches.keys()) {
          if (name.indexOf('apc-') === 0) {
            await caches.delete(name);
          }
        }
      } catch {
        // 캐시를 못 지워도 등록은 푼다.
      }
      await self.registration.unregister();
    })(),
  );
});
