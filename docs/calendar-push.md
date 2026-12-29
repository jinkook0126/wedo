# 일정 푸시 알림

EAS 프로젝트는 `@jinqook/wedo`이며 앱 식별자는 iOS와 Android 모두 `com.ddodak.wedo`다.
신규·기존 회원 모두 로그인 후 홈에 처음 진입하면 아직 결정하지 않은 알림 권한을 요청한다.
허용하면 일정 알림을 켜고 현재 로그인 세션에 Expo 푸시 토큰을 연결한다. 거부하면 자동으로 다시 묻지 않는다.
설정에서 **일정 알림**을 직접 끈 계정은 홈에 다시 진입해도 꺼진 상태를 유지한다. 수신 설정은 사용자 단위이며, 각 기기의 알림 권한도 필요하다.
로그아웃으로 서버 세션이 삭제되면 연결된 토큰도 삭제된다.

## 실기기 준비

- iOS는 Apple Developer Program 가입 후 `npx eas-cli@latest credentials -p ios`에서 해당 팀의 APNs 키를 연결한다. Push Notifications 기능이 포함된 새 프로비저닝 프로파일로 빌드한다.
- Android는 Firebase에 같은 패키지 이름으로 앱을 등록한다. 프로젝트 루트의 `google-services.json`은 Git에 포함하며, `app.json`의 `android.googleServicesFile`로 연결해 로컬 빌드와 EAS 빌드가 같은 파일을 사용한다. FCM v1 서비스 계정 키는 EAS Credentials에 별도로 등록한다.
- 개발 빌드에는 expo-notifications가 포함되어야 한다. APNs 키와 서비스 계정 비공개 키는 앱 코드나 저장소에 넣지 않는다.
- [Expo 푸시 설정](https://docs.expo.dev/push-notifications/push-notifications-setup/)과 [FCM v1 인증](https://docs.expo.dev/push-notifications/fcm-credentials/)을 참고한다.

## 서버

마이그레이션에서 Vault에 무작위 `calendar_push_key`를 만들고 Cron에 `wedo-calendar-push`를 등록한다.
Edge Function `calendar-push` 배포 후 Vault의 `calendar_push_url`에 해당 프로젝트의 HTTPS 함수 주소를 설정한다.
운영 프로젝트에는 모두 적용했다. JWT 검증 대신 함수가 DB의 서비스 역할 전용 RPC로 Vault 키를 확인한다.
요청 본문으로 수신자나 알림 내용을 지정할 수 없다.

매분 수신 동의한 기기가 있을 때만 함수를 호출한다. 일정의 담당자와 현재 커플 관계, 일정 공유 설정을 확인한다.
함께하는 일정은 두 사람에게 각각 발송하며 디데이로 연결해도 일정 한 건으로 처리한다.
기존 일정은 한국 시간, 새 일정은 저장 시점의 기기 시간대를 사용한다. 매월·매년 반복 시 해당 날짜가 없는 달은 건너뛴다.
최근 5분 이내에 예정된 알림을 한 번에 최대 100건 처리한다. 중복 방지를 위해 같은 일정·기기·회차는 한 번만 발송을 시도한다.
네트워크 장애로 발송 결과가 불명확할 때는 자동 재전송하지 않는다.

15분 뒤부터 Expo 영수증을 조회한다. `delivered_to_provider`는 APNs 또는 FCM의 수락을 의미하며 기기에서 열람했다는 뜻은 아니다.
`DeviceNotRegistered` 응답을 받으면 해당 토큰을 제거한다. 운영 상태는 토큰이나 제목을 출력하지 않고 확인한다.

```sql
select status, count(*) from private.calendar_deliveries group by status;
select start_time, status from cron.job_run_details
where jobid=(select jobid from cron.job where jobname='wedo-calendar-push')
order by start_time desc limit 10;
```

## 검증

1. `supabase/tests/calendar_push.sql`로 알림 시각과 권한 검사를 실행한다.
2. 테스트 기기 두 대에서 각각 수신을 허용하고 일정 공유를 켠다. 3분 후 정각 알림을 설정해 담당자 한 명에게만 도착하는지 확인한다.
3. 함께, 수신 거부, 알림 없음, 일정 삭제 및 시간 변경을 각각 확인한다.
4. 알림을 눌러 해당 날짜가 열리는지 앱 실행 중과 종료 상태에서 확인한다. 반복 일정은 해당 회차를 표시하며 수정은 전체 시리즈에 적용된다.
