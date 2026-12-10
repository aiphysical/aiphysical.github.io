# 사이트를 옮겼어요

**AI 피지컬 컴퓨팅 오픈랩**은 이제 **https://aiphysical.github.io/** 에 있어요.
소스와 기록, 문제 알리기는 새 저장소 **https://github.com/aiphysical/aiphysical.github.io** 에서 이어 가요.

## 이 저장소가 하는 일

예전 주소(`https://songdocomputerpark-lang.github.io/…`, 그 전의 `…/ai-physical-computing/…`)로 들어온 사람을 새 주소의 같은 쪽으로 넘겨요.
그 브라우저에 남은 이 사이트 기록(진도·저장한 코드·설정)도 함께 옮겨 줘요. 기록은 브라우저 안에서만 오가고 서버로 가지 않아요.

- `site/index.html`, `site/404.html`: 넘겨주는 쪽(두 파일은 같은 글)
- `site/bridge.js`: 기록을 모아 새 주소로 보내는 스크립트
- `site/sw.js`, `site/ai-physical-computing/sw.js`: 예전 주소에 남은 서비스 워커와 캐시를 거둬요
- `.github/workflows/deploy.yml`: `site/`를 그대로 GitHub Pages에 올려요(빌드 없음)

## 지우지 마세요

교과서·교안·QR 코드에 인쇄된 예전 주소가 이 저장소에 기대요. 이 저장소나 계정을 지우거나 이름을 바꾸면 예전 주소가 열리지 않아요.
판 1.10.x까지의 전체 커밋 기록과 출처 사본 릴리스(`license-sources-2026-09`)도 여기 그대로 남겨 둬요.

## 고치려면

원본은 새 저장소의 `bridge/old-address/`예요. 거기서 고치고 시험한 뒤, 이 저장소에 같은 파일을 올려요(새 저장소 `bridge/README.md`).
