# paseo-device-badges

워크스페이스 행에 iOS 시뮬레이터와 안드로이드 실기기(`adb reverse`)가 보는 포트를 배지로 보여 주는 Paseo 플러그인이다. 판정 규칙과 결정 근거는 `docs/specs/`에 있다.

## 구조

- `server/devices.ts`: `simctl`·`PlistBuddy`·`adb`·`lsof`를 실행해 상태를 모은다.
- `server/config.ts`: `~/.config/paseo-device-badges/config.json`에서 번들 ID·포트 키·로컬 개발 모드 키를 읽는다. 형식은 `config.example.json`에 있다. 워크스페이스의 시뮬레이터를 고르는 설정과 규칙은 `packages/paseo-sim-mapping`에 있고 시뮬레이터 패널과 같이 쓴다.
- `client/badges.tsx`: 시뮬레이터는 `resolveSimulator`로, adb는 사용 기록의 워크스페이스 id나 LISTEN 중인 서버의 cwd로 워크스페이스를 정해 행 배지를 그린다.
- `client/devices-sidebar.tsx`: 사이드바 헤더의 안드로이드 기기 줄과 팝오버.
- `client/status.ts`: 상태 query와 경로·시각 도우미.
- adb 사용 기록은 `~/.claude/hooks/adb-usage-record.sh`·`.py`(저장소 밖, 전역 PostToolUse 훅)가 `~/.cache/paseo-device-badges/adb-usage.json`에 쓴다. 형식을 바꾸면 훅과 `server/devices.ts`의 `UsageSchema`를 같이 고친다.

## 작업 규칙

- 고친 뒤 순서: `npm run typecheck` → `paseo plugin reload paseo-device-badges` → `paseo plugin ls`에서 `running` 확인 → `paseo plugin logs paseo-device-badges`. 데몬 재시작은 하지 않는다.
- 이 저장소는 공개 저장소다. 회사 앱의 번들 ID, 시뮬레이터 이름, plist 키 같은 값은 코드·문서·예시에 넣지 않고 홈 디렉터리 설정 파일에만 둔다.

## 함정

- 플러그인 서버는 cwd가 `/`이고 `import.meta.url`이 `undefined`다. 플러그인 폴더 기준 상대 경로로 파일을 읽을 수 없다.
- RPC 이름은 `/^[a-z][a-z0-9._-]*$/`만 허용된다. 대문자가 있으면 로드 단계에서 실패한다.
- 시뮬레이터를 띄우는 workspace script는 앱을 실행하고 바로 끝나서 lifecycle이 `stopped`가 된다. 시뮬레이터 상태는 스크립트가 아니라 `simctl`로 판정한다.
- 배지 글자가 길면 행 너비 때문에 잘린다. 종류는 아이콘으로 구분하고 글자에는 포트만 둔다.
- `SidebarRow`는 긴 label을 줄바꿈한다. 기기 줄 label은 직접 잘라서 넘긴다.
