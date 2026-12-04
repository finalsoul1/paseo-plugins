# paseo-simulator-panel

Explorer 「시뮬레이터」 탭에 워크스페이스의 iOS 시뮬레이터 화면을 띄우고 조작하는 Paseo 플러그인이다. 동작 요약은 `OVERVIEW.md`에 있다.

## 구조

- `server/serve-sim.ts`: serve-sim 설치(`~/.cache/paseo-simulator-panel/serve-sim-<버전>`), 실행, 준비 확인, 남은 프로세스 정리(pid 기록 파일).
- `server/sessions.ts`: 시뮬레이터마다 serve-sim 하나를 패널들이 참조 수로 나눠 쓴다. 보는 패널이 없어지면 SIGTERM, 3초 뒤 SIGKILL. 끄는 중인 serve-sim이 끝나야 같은 시뮬레이터로 새로 띄운다.
- `server/ws-proxy.ts`: 입력 WebSocket 중계. Origin을 빼고 serve-sim `/helper/<udid>/ws`로 넘긴다.
- `server/watch.ts`: 패널 구독(`simulator-panel.watch`) 처리. 시뮬레이터 상태를 보내고 꺼져 있으면 3초마다 다시 본다. serve-sim이 연달아 실패하면 간격을 최대 60초까지 늘린다.
- `server/auto-open.ts`·`client/auto-open.ts`: 켜진 시뮬레이터가 있는 워크스페이스에 탭을 한 번 열고 Explorer를 펼친다. 연 워크스페이스는 `~/.cache/paseo-simulator-panel/auto-opened.json`에 기록한다.
- `server/simulator-app.ts`: 스트림 시작 전에 Simulator.app을 창 없이 실행하고, `hideSimulatorApp`이면 숨긴다. 숨기기는 `NSRunningApplication.hide`(JXA)라 손쉬운 사용 권한이 필요 없다.
- `client/panel.tsx`: 상태 구독(마운트돼 있는 동안 유지), 상태별 문구, 보일 때만 화면 스트림, 홈 버튼.
- `client/web.ts`: `<img>` 스트림, 클릭 좌표 계산, 키보드·붙여넣기 이벤트, 표시 여부 확인. DOM 코드는 이 파일에만 둔다.
- `client/keyboard.ts`: `KeyboardEvent.code`를 HID usage로 바꾸는 표. ⌘(GUI) 키는 Paseo 단축키용으로 일부러 뺐다.
- `client/socket.ts`·`client/protocol.ts`: 입력 메시지 전송과 형식.

## 작업 규칙

- 고친 뒤 순서: `npm run typecheck` → `paseo plugin reload paseo-simulator-panel` → `paseo plugin ls`에서 `running` 확인 → `paseo plugin logs paseo-simulator-panel`. 데몬 재시작은 하지 않는다.
- 정리 동작은 `pgrep -f serve-sim.js`로 확인한다. reload·disable 뒤에는 0개여야 한다.
- 모바일 호환 audit: `rg -n "document\.|window\.|localStorage|navigator\.|<[a-z]+[ >]|className=|onClick=" client/`. `client/web.ts` 밖에서 걸리면 버그다.
- 이 저장소는 공개 저장소다. 시뮬레이터 접두사 실제 값과 회사 앱 정보는 코드·문서·예시에 넣지 않는다.
- 사용자가 쓰는 시뮬레이터에는 입력을 보내지 않는다. 조작 시험은 따로 만든 시뮬레이터에서 하고, 끝나면 지운다.
- serve-sim 버전(`SERVE_SIM_VERSION`)을 올리면 `/helper/<udid>/stream.mjpeg`·`/ws` 경로와 `client/protocol.ts`의 메시지 형식을 serve-sim 소스(`src/middleware.ts`, `src/device-session.ts`)에서 다시 확인한다.

## 함정

- serve-sim을 플러그인 프로세스의 `process.execPath`(Electron을 node로 실행한 것)로 띄우면 native 모듈이 시뮬레이터 세션을 열지 못해 `/helper/<udid>/config`가 404를 낸다. PATH의 `node`로 띄운다.
- serve-sim은 대상 시뮬레이터가 꺼져 있으면 직접 부팅하고 Simulator.app을 연다. 실행 직전에 `simctl`로 Booted인지 다시 확인한다.
- serve-sim은 Origin이 자기 주소가 아닌 WebSocket을 403으로 막는다. Paseo 앱의 Origin은 `paseo://app`이라 직접 붙지 못한다. 화면(`<img>`)은 Origin 검사가 없어 직접 받는다.
- serve-sim은 스트림 요청이 와야 캡처를 시작하고, 그 전에는 config의 width·height가 0이다. 화면 크기를 ws config 메시지로 기다리면 서로 기다리다 멈춘다.
- Paseo 창이 가려져 있으면 `onLayout`이 오지 않는다. 패널 크기를 재지 않고 `object-fit: contain`으로 그린 뒤 여백을 빼고 좌표를 계산한다.
- Paseo는 다른 워크스페이스로 옮기거나 다른 탭을 골라도 패널을 언마운트하지 않는다. 그래서 `offsetParent`와 `document.visibilityState`를 1초마다 확인해 보일 때만 `<img>` 스트림을 붙인다. 구독과 serve-sim은 마운트돼 있는 동안 유지한다(다시 띄우는 데 2초쯤 걸려서).
- 창이 가려져 있으면 `screencapture -l` 결과가 갱신되지 않는다. 화면 확인은 창이 보일 때 한다.
- HID 키는 물리 키라서 글자가 시뮬레이터 키보드 언어를 따른다(한국어면 a가 ㅁ으로 들어간다). Mac에서 보이는 글 그대로 넣는 경로는 붙여넣기뿐이다. `simctl pbcopy`로 시뮬레이터 클립보드에 넣은 뒤 HID로 ⌘V를 보낸다.
- 플러그인 서버는 cwd가 `/`이고 `import.meta.url`이 `undefined`다. 경로는 홈 디렉터리 기준으로 만든다.
