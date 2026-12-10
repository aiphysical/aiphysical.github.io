# 예전 주소의 다리(bridge/)

판 1.11.0(DECISIONS C248)에 사이트가 `https://songdocomputerpark-lang.github.io/`에서 새 계정의 `https://aiphysical.github.io/`로 옮겼다.
예전 주소는 예전 저장소(`songdocomputerpark-lang/songdocomputerpark-lang.github.io`)가 계속 공개하고, 그 저장소에는 이 폴더의
`old-address/`만 올린다. 교과서·교안·QR 코드에 인쇄된 예전 주소가 그 저장소에 기대므로 **예전 저장소·계정은 지우지 않는다.**

## 하는 일

1. 예전 주소의 어느 쪽으로 들어와도(GitHub Pages가 `404.html`을 보여 준다) `site/bridge.js`가 새 주소의 같은 쪽을 정한다
   (판 1.9.4까지의 `/ai-physical-computing` 하위 경로는 뗀다, `?검색어`·`#위치` 그대로).
2. 그 브라우저에 이 사이트 기록(머리말 `ai-physical-computing:`)이 있으면 압축해 새 주소 `/move/#apc-move=…`로 보낸다.
   받는 쪽 `src/lib/move-records.ts`가 새 주소에 넣고(있는 값은 덮지 않음, 진도는 합침) 가려던 쪽으로 넘긴다.
3. 보낸 기록은 지문을 `ai-physical-computing:moved:sent`에 적어, 바뀌지 않았으면 다음부터 기록 없이 넘긴다.
   새 주소 `/move/`의 [예전 주소에서 기록 가져오기]는 `?bring-records=1`을 붙여 다시 보내게 한다.
4. `site/sw.js`가 예전 주소에 남은 서비스 워커를 거두고 이 사이트 캐시(`apc-…`)만 지운다.

약속(조각 이름·판·옮기지 않는 이름·압축 방식)은 `site/bridge.js`와 `src/lib/move-records.ts`가 같이 지킨다.
`tests/unit/move-records.test.ts`(싸고 풀기 오가기)와 `tests/e2e/move-records.spec.ts`(두 출처를 가로챈 브라우저 시험)가 확인한다.

## 예전 저장소에 올리는 법

예전 저장소 main의 내용은 `old-address/`와 같다(뿌리에 `README.md`·`site/`, 워크플로는 `old-address/deploy.yml` → `.github/workflows/deploy.yml`).

```bash
git clone https://github.com/songdocomputerpark-lang/songdocomputerpark-lang.github.io.git old-site
cp -r bridge/old-address/site bridge/old-address/README.md old-site/
cp bridge/old-address/deploy.yml old-site/.github/workflows/deploy.yml
cd old-site && git add -A && git commit -m "다리: …" && git push   # 학교 계정(songdocomputerpark-lang)으로
```

push하면 예전 저장소의 "예전 주소 다리 배포"가 `site/`를 그대로 올린다(1분 안팎). 올린 뒤 예전 주소 몇 곳이 새 주소로 넘어가는지 본다.
