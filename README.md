# paseo-plugins

[Paseo](https://paseo.sh)용 개인 플러그인 모음이다.

## 기능

| 디렉터리 | 내용 |
| --- | --- |
| `plugins/paseo-agent-history` | 검색, 보관, 상태, 프로젝트, 기간 등으로 거를 수 있는 에이전트 기록 화면. 사이드바, ⌘K, ⌘Y로 연다. |
| `plugins/searchable-html-viewer` | `.html`·`.htm` 파일을 렌더링하고 ⌘F로 문서 안을 찾는 파일 패널. Paseo 내장 HTML 뷰어에는 찾기 기능이 없다. |
| `plugins/paseo-device-badges` | 워크스페이스 행에 iOS 시뮬레이터와 안드로이드 실기기(`adb reverse`)가 보는 dev 서버 포트를 배지로 보여 주고, 사이드바 헤더에 안드로이드 기기를 마지막으로 쓴 워크스페이스를 보여 준다. 시뮬레이터 배지는 `~/.config/paseo-device-badges/config.json` 설정이, 최근 사용 표시는 adb 사용을 기록하는 Claude Code 훅이 필요하다. |
| `plugins/paseo-simulator-panel` | Explorer 「시뮬레이터」 탭에 워크스페이스의 iOS 시뮬레이터 화면을 실시간으로 띄우고 클릭·드래그·키보드로 조작한다. 켜진 시뮬레이터가 있는 워크스페이스에는 탭을 자동으로 연다. [serve-sim](https://github.com/EvanBacon/serve-sim)을 처음 쓸 때 설치해 탭이 열려 있는 동안 실행하고, `~/.config/paseo-simulator-panel/config.json`에 시뮬레이터 이름 접두사가 있어야 한다. Mac 데스크톱 앱 전용. |
| `plugins/paseo-workspace-title` | 첫 응답이 끝나면 워크스페이스 제목을 대화 내용에 맞게 한국어로 다시 짓고, ⌘K 「워크스페이스 제목 갱신」으로 지금 워크스페이스의 제목을 다시 짓는다. 로그인된 `claude` CLI가 있어야 한다. |
| `plugins/paseo-quick-archive` | 에이전트에게 워크스페이스를 보관하라는 메시지를 보낸다. 「마무리」(버튼, ⌘⌥A, ⌘K)는 하던 일을 마치고 열린 MR 을 머지한 뒤에, 「그대로 보관」(버튼, ⌘K)은 남은 일을 확인하지 않고 보관하게 한다. 확인 기준을 담은 `workspace-archive` 스킬이 함께 들어 있고, 플러그인이 에이전트에 그 위치를 알려 준다. |
| `plugins/paseo-aside` | 모든 에이전트에 Aside MCP 서버 두 개를 넣는다. `aside`는 사용자 브라우저 조작, `aside-memory`는 Aside 메모리와 Context Awareness 활동 기록 조회(읽기 전용)다. `~/.local/bin/aside`에 Aside CLI가 있어야 하고, provider 자체 MCP 설정에 같은 이름의 서버가 있으면 지워야 한다. |
| `plugins/paseo-appearance` | `client/appearance.json`에 적어 둔 글꼴·크기 등 모양 설정을 앱 로드 시 맞춘다. 파일을 고치면 `paseo plugin reload paseo-appearance`로 반영한다. |
| `plugins/korean-search` | ⌘K 검색창에서 한글 조합이 끝나기 전에도 글자마다 바로 검색하고, 초성(「ㅅㅈ」 → 「설정」)과 자모 단위로도 찾는다. 초성·자모 검색은 앱 내부 함수를 바꿔 끼우는 방식이라 Paseo 업데이트 뒤 꺼질 수 있다. |
| `packages/paseo-ui-kit` | 플러그인들이 같이 쓰는 client UI와 웹 단축키. 단독으로 설치하는 플러그인이 아니다. |
| `packages/paseo-workspace-context` | 워크스페이스 대화에 나온 티켓·링크와 워크스페이스의 티켓, 지금 보는 세션의 상태, 에이전트가 쓴 문서를 Explorer 「참조」 패널에 모아 보여 주는 라이브러리. 검색과 새 워크스페이스에서 자동으로 열기를 포함한다. 참조 종류와 조회 방법은 쓰는 플러그인이 어댑터로 정한다. 단독으로 설치하는 플러그인이 아니다. |

## 테마

모두 라이트 테마이고, 설치하면 Settings → Appearance에 나온다.

| 디렉터리 | 내용 |
| --- | --- |
| `themes/paseo-catppuccin-latte` | Catppuccin 공식 팔레트의 Latte 색을 옮겼다. |
| `themes/paseo-github-light` | GitHub Primer의 라이트 색을 옮겼다. |
| `themes/paseo-gruvbox-light` | gruvbox의 라이트(중간 대비) 색을 옮겼다. |
| `themes/paseo-gruvbox-paper` | `paseo-gruvbox-light`에서 출발해 배경의 채도를 절반으로 낮춰 덜 노랗게 만들었다. 글자와 강조색은 같다. |
| `themes/paseo-one-light` | Zed의 One Light 색을 옮겼다. |
| `themes/paseo-quiet-light` | VS Code의 Quiet Light 색을 옮겼다. |
| `themes/paseo-rose-pine-dawn` | Rosé Pine의 Dawn 색을 옮겼다. |
| `themes/paseo-solar-paper` | `paseo-solarized-light`에서 출발해 배경을 흰색 쪽으로 옅게 하고, 글자와 테두리는 더 진하게 만들었다. |
| `themes/paseo-solarized-light` | Solarized Light 색을 옮겼다. 배경 톤이 모자라 두 색은 섞어서 만들었다. |

## 설치

```sh
git clone <이 저장소 URL> paseo-plugins
cd paseo-plugins/plugins/paseo-agent-history
npm install
paseo plugin install "$PWD"
```

다른 플러그인과 테마도 그 디렉터리에서 같은 방법으로 설치한다. 기능 플러그인은 `plugins/`, 테마는 `themes/`, 여러 플러그인이 같이 쓰는 라이브러리는 `packages/`에 있다. `paseo-agent-history`, `searchable-html-viewer`, `paseo-simulator-panel`은 `"paseo-ui-kit": "file:../../packages/paseo-ui-kit"`로 키트를 참조하므로, 저장소를 통째로 받아 디렉터리 구조를 유지해야 한다.
