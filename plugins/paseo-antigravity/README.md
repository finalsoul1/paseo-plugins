# paseo-antigravity

[Paseo](https://paseo.sh)의 사용량 창에 Google Antigravity CLI(`agy`)의 모델군별 한도와 크레딧을 보여 주는 사용량 소스 플러그인입니다. 대화용 프로바이더는 등록하지 않습니다. Antigravity와 대화할 때는 Paseo 내장 `antigravity` 프로바이더를 씁니다.

## 계정 정지 위험

사용량을 갱신할 때마다 `agy -p /usage`와 `agy -p /credits`를 백그라운드에서 실행합니다. [Antigravity FAQ](https://antigravity.google/docs/faq)는 consumer 플랜에서 `agy -p`를 서드파티 앱이 감싸 실행하는 것을 지원하지 않으며, 계정 정지나 해지로 이어질 수 있다고 밝힙니다. 토큰을 쓰지 않는 조회여도 실행 방식 자체가 규정 대상입니다. Paseo도 같은 이유로 내장 사용량 소스를 제거했습니다([getpaseo/paseo#10953](https://github.com/getpaseo/paseo/pull/10953)).

개인 Google 계정으로 로그인했다면 이 플러그인을 켜지 않습니다. 회사 계정(Workspace)이나 API 키 인증일 때만 켭니다.

## 동작

- `~/.gemini/antigravity-cli/antigravity-oauth-token`이 있을 때만 계정을 찾습니다. `ANTIGRAVITY_CLI_HOME`으로 위치를 바꿀 수 있습니다.
- `agy` 경로는 `~/.paseo/config.json`의 `agents.providers.antigravity.command`, `PATH`, 일반 설치 경로 순서로 찾습니다.
- `/usage` 출력에서 모델군별 5시간, 일간, 주간 한도를 읽고, `/credits` 출력에서 잔여 크레딧을 읽습니다.
- macOS에서 프로세스 그룹을 종료할 때 생기는 `EPERM`은 `server/internal/signals.ts`에서 무시해 daemon이 종료되지 않게 합니다.

## 켜고 끄기

```bash
paseo plugin enable paseo-antigravity
paseo plugin disable paseo-antigravity
```

## 라이선스

`getpaseo/paseo` 기반 코드를 포함하므로 Apache-2.0을 따릅니다. `LICENSE`와 `NOTICE`를 참고하세요.
