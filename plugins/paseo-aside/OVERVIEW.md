# Aside 연결

Paseo 에이전트가 Aside로 브라우저를 조작하고, Aside 메모리와 Context Awareness 활동 기록을 조회하게 한다.

## 동작

에이전트가 열릴 때마다 stdio MCP 서버 두 개를 넣는다. provider 와 상관없이 모든 에이전트에 넣는다.

- `aside`: `aside mcp`를 실행한다. `exec`·`repl`·`browser_profiles` 도구로 사용자가 로그인해 쓰는 브라우저를 조작한다.
- `aside-memory`: `aside mcp --memory`를 실행한다. `memory_search`·`memory_read`·`history_search`·`history_read` 도구는 읽기만 한다.

## 준비

- Aside CLI가 `~/.local/bin/aside`에 설치되어 있어야 한다. macOS에서만 확인했다.
- `history_search`·`history_read`는 Aside 설정 Settings > Memory > Context Awareness가 켜져 있어야 동작한다.
- provider 자체 MCP 설정(Claude Code의 `~/.claude.json` 등)에 같은 이름의 서버가 있으면 이름이 겹친다. 그 provider 설정에서는 지운다.

## 데이터와 권한

- 활동 기록은 사용자 화면과 브라우저에서 캡처한 텍스트다. 에이전트가 이 도구를 호출하면 결과가 그 에이전트의 모델 컨텍스트로 넘어간다. 넘기면 안 되는 앱과 사이트는 Aside에서 수집 대상에서 뺀다.
- 브라우저 조작은 사용자가 실제로 쓰는 브라우저 세션에서 일어난다. 모든 에이전트가 로그인된 사이트를 열고 읽고 조작할 수 있다.
