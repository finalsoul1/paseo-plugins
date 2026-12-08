# 기기 배지

사이드바의 워크스페이스 행에 iOS 시뮬레이터와 안드로이드 실기기가 연결된 dev 서버 포트를 배지로 보여 준다.

## 동작

- iOS 시뮬레이터: 시뮬레이터 패널과 같은 규칙(`packages/paseo-sim-mapping`)으로 워크스페이스의 시뮬레이터를 찾는다. 켜져 있으면 설치된 앱의 plist에서 포트를 읽는다. 그 포트를 LISTEN 중인 프로세스가 없으면 경고 색으로 표시한다.
- 안드로이드: `adb reverse --list`의 Mac 포트를 LISTEN 중인 프로세스의 cwd가 워크스페이스 디렉터리이거나 그 아래이면 표시한다. 폴더 종류(directory) 워크스페이스에는 붙이지 않고, 겹치면 가장 깊은 워크스페이스에 붙인다.
- 시뮬레이터 앱의 로컬 개발 모드가 꺼져 있으면(원격 서버) 아이콘만 흐린 색으로 표시한다.
- 안드로이드 최근 사용: 에이전트가 `adb`를 실행할 때 별도 Claude Code 훅이 `~/.cache/paseo-device-badges/adb-usage.json`에 세션 폴더와 시각을 남기면, 그 워크스페이스 행에 30분 동안 배지를 붙인다. 사이드바 헤더에는 기기마다 마지막으로 사용한 워크스페이스와 시각을 한 줄로 보여 주고, 누르면 기기 정보와 reverse 목록을 팝오버로 보여 준다. 훅은 이 플러그인에 포함되어 있지 않다.
- 5초마다 다시 조회한다. 사이드바 Show 메뉴에서 두 행 배지를 따로 끌 수 있다.

## 설정

시뮬레이터 배지는 `~/.config/paseo-device-badges/config.json`과 공통 설정 `~/.config/paseo-sim-mapping/config.json`이 모두 있어야 표시된다. 형식은 각각 `config.example.json`, `packages/paseo-sim-mapping/config.example.json`과 같다. 배지 설정을 고치면 플러그인을 다시 로드하고, 공통 설정은 다음 조회 때 반영된다. 안드로이드 배지는 설정 없이 동작하고, `adb`가 PATH나 Homebrew 경로에 있어야 한다.

macOS 전용이다. 외부로 보내는 데이터는 없다.
