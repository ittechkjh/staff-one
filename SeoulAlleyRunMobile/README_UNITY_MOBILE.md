# 서울 골목길 3D 런 (Unity URP 모바일 앱 프로젝트)

서울 동네 골목길의 **숨겨진 지름길**을 공략해 AI 라이벌 3명보다 먼저 목표 지점에 도달하는 **3인칭 모바일 3D 레이싱 게임** 프로젝트입니다.

---

## 1. 설치 준비 (최초 1회)
1. **[Unity Hub](https://unity.com/download)** 설치 후 로그인
2. Unity Hub → **Installs → Install Editor**에서 **Unity 2022.3 LTS** (또는 **Unity 6 LTS**) 선택
3. 모듈 선택 화면에서 반드시 아래 3개 체크:
   - **Android Build Support**
   - └ **OpenJDK**
   - └ **Android SDK & NDK Tools**

---

## 2. 프로젝트 열기 & 원클릭 씬 자동 생성
1. Unity Hub → **Projects → Add → Add project from disk** 클릭
2. `e:\staff\SeoulAlleyRunMobile` 폴더 선택 후 열기
3. 에디터가 열리면 상단 메뉴바에서 클릭:
   - **`Seoul Alley Run > 1. 실사풍 골목 씬 자동 생성 (Auto-Build Scene)`**
4. 상단 **▶ Play** 버튼을 누르면 PC에서 바로 테스트할 수 있습니다!
   - 이동: `W A S D` / 방향키 또는 좌측 가상 조이스틱
   - 점프: `Space` 또는 우측 `점프` 버튼
   - 대시: `Shift` 또는 우측 `대시` 버튼
   - 시점 회전: 마우스 우클릭 드래그 (모바일에서는 화면 우측 드래그)

---

## 3. Android APK 빌드 (핸드폰 설치)

### 방법 A: 개인 PC Unity 에디터에서 바로 빌드
1. 상단 메뉴바 **`Seoul Alley Run > 2. Android APK 최적화 설정 적용`** 클릭
   - ARM64 / IL2CPP / 가로모드 고정 / Android 7.0+ 자동 설정
2. 상단 메뉴바 **`Seoul Alley Run > 3. Android APK 바로 빌드 (Build APK)`** 클릭
3. 완성된 `Builds/SeoulAlleyRun3D.apk` 파일을 스마트폰으로 옮겨 설치!

### 방법 B: PC에 Unity 설치 없이 GitHub 클라우드에서 자동 APK 빌드
이 저장소에 이미 `.github/workflows/build-unity-android.yml` 워크플로우가 포함되어 있습니다.
1. GitHub 저장소 → **Settings → Secrets and variables → Actions**에서 `UNITY_LICENSE` (무료 Personal `.ulf` 파일 내용), `UNITY_EMAIL`, `UNITY_PASSWORD` 등록
2. GitHub **Actions** 탭 → **Build SeoulAlleyRun3D Android APK** → **Run workflow** 클릭
3. 빌드 완료 후 **Artifacts → `SeoulAlleyRun3D-Android-APK`** 다운로드 후 핸드폰에 설치!

---

## 주요 탑재 기능
- **PBR 프로시저럴 질감 엔진 (`SeoulTextureFactory.cs`)**: 붉은 벽돌 줄눈 노멀맵, 콘크리트, 아스팔트 텍스처를 자동 생성
- **파쿠르 더블점프 & 대시 잔상 트레일 (`AlleyRunnerController.cs`)**: 좁은 골목 장애물을 2단 점프로 넘고, 지름길/대시 시 네온 스피드 트레일 + 카메라 FOV 가속 연출

---

## 4. 도깨비풍 실사 3D 그래픽으로 업그레이드하는 방법
코드 수정 없이 인스펙터에서 실사 3D 모델만 갈아끼우면 됩니다.

1. **실사 한국 골목 건물·소품 교체**:
   - Unity Asset Store 또는 Sketchfab / Fab에서 한국·아시아 골목 3D 에셋(예: *Korean Alley*, *Japanese/Asian Street Props*, *PBR Brick & Asphalt*) 임포트
   - Hierarchy에서 `SeoulAlley_GameSystem` 선택 → `SeoulAlleyGenerator` 컴포넌트의:
     - `Custom Building Prefabs`에 실사 건물 프리팹 등록
     - `Custom Obstacle Prefabs`에 실사 파란 의자·박스·화분 등록
     - `Custom Road / Brick / Concrete Material`에 실사 PBR 머티리얼 연결
2. **실사/도깨비풍 캐릭터 교체**:
   - [Mixamo](https://www.mixamo.com/)에서 무료 Humanoid 캐릭터 + Running/Jump 애니메이션 다운로드 → Unity 임포트
   - `PlayerRunner`의 `AlleyRunnerController` 컴포넌트 → `Character Animator` 슬롯에 연결!

---

## 폴더 구조
- `Assets/Scripts/Core/RaceManager.cs` — 레이스 상태(로비·카운트다운·경기·우승), 3개 코스, 실시간 1~4위 순위
- `Assets/Scripts/Player/AlleyRunnerController.cs` — 3인칭 캐릭터 컨트롤러 (조이스틱+키보드, 점프, 대시, 스태미나, 지름길 가속)
- `Assets/Scripts/Player/ThirdPersonCameraRig.cs` — 좁은 골목 벽 충돌 방지 카메라 + 대시 FOV 속도감 연출
- `Assets/Scripts/AI/AlleyRivalAI.cs` — 지름길 공략 & 장애물 자동 점프 AI 라이벌 3명
- `Assets/Scripts/World/SeoulAlleyGenerator.cs` — 서울 3대 골목 코스 생성기 & 실사 프리팹 교체 슬롯
- `Assets/Scripts/World/AlleyTriggers.cs` — 지름길 부스트, 에너지 드링크, 장애물, 골인 트리거
- `Assets/Scripts/UI/VirtualJoystick.cs` & `RaceHUDController.cs` — 모바일 터치 조이스틱, 2D 미니맵, HUD
- `Assets/Editor/SeoulAlleyAutoSetup.cs` — 원클릭 씬 생성 및 Android APK 빌드 자동화 툴
