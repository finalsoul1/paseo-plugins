# paseo-workspace-title

첫 응답 뒤와 ⌘K 메뉴에서 워크스페이스 제목을 대화 내용으로 다시 짓는 Paseo 플러그인이다. 동작 규칙과 결정 근거는 `docs/specs/`에 있다.

## 구조

- `index.server.ts`: 갱신 대기 표시를 남기는 `workspace.create.after`, 첫 응답 뒤 갱신하는 `agent.turn.after`, 메뉴가 부르는 RPC.
- `server/conversation.ts`: timeline 에서 첫 질문과 최근 turn 을 읽는다.
- `server/generate.ts`: `claude -p` 로 제목을 짓고 티켓 접두사를 붙인다.
- `index.client.ts`: ⌘K 항목.

## 작업 규칙

- 고친 뒤 순서: `npm run typecheck` → `paseo plugin reload paseo-workspace-title` → `paseo plugin ls`에서 `running` 확인 → `paseo plugin logs paseo-workspace-title`. 데몬 재시작은 하지 않는다.
- 메뉴 동작은 RPC `workspace-title.refresh` 를 `@getpaseo/client/internal/daemon-client` 의 `invokePluginRpc` 로 직접 불러 확인할 수 있다. 이 저장소는 공개 저장소라 실측에 쓴 회사 워크스페이스 제목과 티켓 키는 문서에 넣지 않는다.

## 함정

- `claude --bare` 는 로그인 정보를 읽지 않아 `Not logged in` 으로 실패한다.
- CLI·MCP 로 첫 프롬프트를 넣어 만든 에이전트는 그 프롬프트가 timeline 에 `user_message` 로 남지 않는다.
- `paseo agent run` 으로 만든 에이전트에는 `paseo.parent-agent-id` label 이 붙는다. 다른 워크스페이스에서 위임한 에이전트도 그렇다.
- timeline `refetch` 에는 `head` 방향이 없다. 처음부터 읽을 때는 cursor 없이 `direction: "after"` 를 쓴다.
