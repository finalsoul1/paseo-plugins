Antigravity CLI(`agy`)의 모델군별 한도와 크레딧을 Paseo 사용량 창에 보여 주는 사용량 소스(`registerUsageSource`) 플러그인이다. 프로바이더는 등록하지 않으므로 대화는 Paseo 내장 `antigravity` 프로바이더로 한다.

사용량을 갱신할 때마다 `agy -p /usage`와 `agy -p /credits`를 실행한다. Antigravity FAQ는 consumer 플랜에서 `agy -p`를 서드파티 앱이 감싸 실행하는 것을 지원하지 않으며 계정 정지 사유가 될 수 있다고 밝힌다. 개인 Google 계정으로 로그인했다면 이 플러그인을 켜지 않는다.
