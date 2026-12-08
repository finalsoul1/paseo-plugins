# paseo-sim-mapping

워크스페이스와 iOS 시뮬레이터를 잇는 판정 규칙을 담은 라이브러리다. 기기 배지(`plugins/paseo-device-badges`)와 시뮬레이터 패널(`plugins/paseo-simulator-panel`)이 같이 쓴다. 규칙과 근거는 `docs/specs/`에 있다.

- `src/shared.ts`: `resolveSimulator`(순수 함수, 클라이언트·서버 공용), 이름 규칙
- `src/server/index.ts`: 공통 설정(`~/.config/paseo-sim-mapping/config.json`)과 매핑 파일 읽기, `simctl` 기기 목록, 보관된 워크스페이스의 시뮬레이터 삭제(`deleteMappedSimulator`, 시뮬레이터 패널의 `workspace.archive.after`에서만 부른다)

## 작업 규칙

- 회사 앱의 이름 접두사·번들 ID 같은 값은 넣지 않는다. 저장소가 GitHub에 공개된다.
- 고친 뒤에는 두 플러그인 모두 `npm run typecheck` → `paseo plugin reload <id>` → `paseo plugin ls`에서 `running`을 확인한다.
- `./server`는 `node:` 모듈을 쓰므로 클라이언트 코드에서는 `./shared`만 import한다.

## 함정

- 쓰는 쪽 tsconfig에 `"preserveSymlinks": true`가 있어야 `zod`·`@getpaseo/plugin`이 쓰는 쪽 `node_modules`에서 풀린다. 이 패키지에는 `node_modules`를 두지 않는다.
