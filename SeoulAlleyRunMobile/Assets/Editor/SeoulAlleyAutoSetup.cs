#if UNITY_EDITOR
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;
using SeoulAlleyRun;

namespace SeoulAlleyRun.EditorTools
{
    /// <summary>
    /// Unity 에디터 상단 메뉴 원클릭 자동화 툴:
    /// 1. 실사풍 서울 골목 씬 + 모바일 터치 HUD + 라이벌 AI 자동 생성
    /// 2. Android APK 최적화 빌드 세팅 자동 적용
    /// 3. Android APK 원클릭 빌드
    /// </summary>
    public static class SeoulAlleyAutoSetup
    {
        private const string ScenePath = "Assets/Scenes/SeoulAlleyRace.unity";

        /// <summary>
        /// GitHub Actions / CLI 헤드리스 자동 APK 빌드 엔트리포인트 (팝업 창 없이 실행)
        /// </summary>
        public static void BuildAndroidFromCI()
        {
            BuildCompleteSceneInternal(showDialog: false);
            ApplyAndroidSettingsInternal(showDialog: false);

            string buildDir = "Builds";
            if (!Directory.Exists(buildDir)) Directory.CreateDirectory(buildDir);
            string apkPath = Path.Combine(buildDir, "SeoulAlleyRun3D.apk");

            BuildPlayerOptions opts = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = apkPath,
                target = BuildTarget.Android,
                options = BuildOptions.None
            };

            var report = BuildPipeline.BuildPlayer(opts);
            if (report.summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded)
            {
                throw new System.Exception($"Android CI APK Build failed: {report.summary.result}");
            }
            Debug.Log($"[CI] Android APK build succeeded: {Path.GetFullPath(apkPath)}");
        }

        [MenuItem("Seoul Alley Run/1. 실사풍 골목 씬 자동 생성 (Auto-Build Scene)")]
        public static void BuildCompleteScene() => BuildCompleteSceneInternal(showDialog: true);

        private static void BuildCompleteSceneInternal(bool showDialog)
        {
            if (!Directory.Exists("Assets/Scenes"))
            {
                Directory.CreateDirectory("Assets/Scenes");
            }

            var scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);

            // 1. 노을빛 한국 골목 조명 (Golden Hour Directional Light)
            Light sun = Object.FindObjectOfType<Light>();
            if (sun != null)
            {
                sun.type = LightType.Directional;
                sun.color = new Color(1.0f, 0.83f, 0.62f);
                sun.intensity = 1.35f;
                sun.shadows = LightShadows.Soft;
                sun.transform.rotation = Quaternion.Euler(36f, -42f, 0f);
            }
            RenderSettings.ambientLight = new Color(0.32f, 0.34f, 0.42f);
            RenderSettings.fog = true;
            RenderSettings.fogColor = new Color(0.86f, 0.72f, 0.58f);
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogStartDistance = 28f;
            RenderSettings.fogEndDistance = 125f;

            // 2. 월드 생성기 + 레이스 매니저
            GameObject gameSystem = new GameObject("SeoulAlley_GameSystem");
            var generator = gameSystem.AddComponent<SeoulAlleyGenerator>();
            var raceManager = gameSystem.AddComponent<RaceManager>();
            raceManager.AlleyGenerator = generator;

            // 3. 플레이어 러너 생성
            GameObject playerObj = CreateHumanRunner("PlayerRunner", new Color(0.12f, 0.76f, 0.98f), out Transform pLA, out Transform pRA, out Transform pLL, out Transform pRL, out Transform pTorso);
            var playerCtrl = playerObj.AddComponent<AlleyRunnerController>();
            playerCtrl.LeftArm = pLA;
            playerCtrl.RightArm = pRA;
            playerCtrl.LeftLeg = pLL;
            playerCtrl.RightLeg = pRL;
            playerCtrl.Torso = pTorso;
            raceManager.PlayerController = playerCtrl;

            // 4. AI 라이벌 3명 생성
            Color[] rivalColors =
            {
                new Color(0.95f, 0.28f, 0.28f),
                new Color(0.98f, 0.72f, 0.15f),
                new Color(0.68f, 0.36f, 0.96f)
            };
            float[] rivalSpeeds = { 7.8f, 7.5f, 7.2f };

            for (int i = 0; i < 3; i++)
            {
                GameObject rivalObj = CreateHumanRunner($"RivalRunner_{i + 1}", rivalColors[i], out Transform rLA, out Transform rRA, out Transform rLL, out Transform rRL, out _);
                var ai = rivalObj.AddComponent<AlleyRivalAI>();
                ai.BaseSpeed = rivalSpeeds[i];
                ai.LeftArm = rLA;
                ai.RightArm = rRA;
                ai.LeftLeg = rLL;
                ai.RightLeg = rRL;
                raceManager.Rivals.Add(ai);
            }

            // 5. 3인칭 다이내믹 카메라 연결
            Camera mainCam = Camera.main;
            if (mainCam != null)
            {
                var rig = mainCam.gameObject.AddComponent<ThirdPersonCameraRig>();
                rig.Target = playerObj.transform;
                rig.PlayerController = playerCtrl;
                playerCtrl.CameraTransform = mainCam.transform;
            }

            // 6. 모바일 터치 HUD + 조이스틱 + 로비 + 결과 화면 생성
            BuildMobileUI(raceManager, playerCtrl);

            // 7. 에디터 미리보기용 기본 골목 1회 빌드
            generator.BuildCourse(SeoulCourseType.EuljiroIkseon);

            EditorSceneManager.SaveScene(scene, ScenePath);
            AssetDatabase.Refresh();

            if (showDialog)
            {
                EditorUtility.DisplayDialog(
                    "서울 골목길 3D 모바일 씬 생성 완료!",
                    "Assets/Scenes/SeoulAlleyRace.unity 씬이 생성되었습니다.\n\n▶ 상단 Play 버튼을 눌러 바로 테스트하거나,\n상단 메뉴 [Seoul Alley Run > 2. Android APK 최적화 설정 적용] 후 APK로 빌드하세요!",
                    "확인"
                );
            }
        }

        [MenuItem("Seoul Alley Run/2. Android APK 최적화 설정 적용")]
        public static void ApplyAndroidSettings() => ApplyAndroidSettingsInternal(showDialog: true);

        private static void ApplyAndroidSettingsInternal(bool showDialog)
        {
            PlayerSettings.companyName = "SeoulAlleyStudio";
            PlayerSettings.productName = "서울 골목길 3D 런";
            PlayerSettings.SetApplicationIdentifier(BuildTargetGroup.Android, "com.seoulalley.run3d");
            PlayerSettings.bundleVersion = "1.0.0";
            PlayerSettings.Android.bundleVersionCode = 1;

            PlayerSettings.defaultInterfaceOrientation = UIOrientation.AutoRotation;
            PlayerSettings.allowedAutorotateToLandscapeLeft = true;
            PlayerSettings.allowedAutorotateToLandscapeRight = true;
            PlayerSettings.allowedAutorotateToPortrait = false;
            PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;

            PlayerSettings.SetScriptingBackend(BuildTargetGroup.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel24;

            // Build Settings에 씬 등록
            if (File.Exists(ScenePath))
            {
                EditorBuildSettings.scenes = new[]
                {
                    new EditorBuildSettingsScene(ScenePath, true)
                };
            }

            if (showDialog)
            {
                EditorUtility.DisplayDialog(
                    "Android 최적화 설정 완료",
                    "패키지명: com.seoulalley.run3d\n아키텍처: ARM64 (IL2CPP)\n화면 방향: 가로(Landscape) 고정\n최소 Android 버전: Android 7.0 (API 24)\n\n이제 [3. Android APK 바로 빌드]를 실행할 수 있습니다!",
                    "확인"
                );
            }
        }

        [MenuItem("Seoul Alley Run/3. Android APK 바로 빌드 (Build APK)")]
        public static void BuildAndroidAPK()
        {
            if (!File.Exists(ScenePath))
            {
                BuildCompleteScene();
            }
            ApplyAndroidSettings();

            string buildDir = "Builds";
            if (!Directory.Exists(buildDir)) Directory.CreateDirectory(buildDir);
            string apkPath = Path.Combine(buildDir, "SeoulAlleyRun3D.apk");

            BuildPlayerOptions opts = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = apkPath,
                target = BuildTarget.Android,
                options = BuildOptions.None
            };

            var report = BuildPipeline.BuildPlayer(opts);
            if (report.summary.result == UnityEditor.Build.Reporting.BuildResult.Succeeded)
            {
                EditorUtility.DisplayDialog("APK 빌드 성공!", $"빌드 파일 위치:\n{Path.GetFullPath(apkPath)}\n\n핸드폰으로 옮겨 설치하세요!", "확인");
                EditorUtility.RevealInFinder(apkPath);
            }
            else
            {
                EditorUtility.DisplayDialog("APK 빌드 실패", "Unity Hub에서 'Android Build Support (SDK & NDK, OpenJDK)' 모듈이 설치되어 있는지 확인해 주세요.", "확인");
            }
        }

        private static GameObject CreateHumanRunner(string name, Color jerseyColor, out Transform la, out Transform ra, out Transform ll, out Transform rl, out Transform torso)
        {
            GameObject root = new GameObject(name);
            var cc = root.AddComponent<CharacterController>();
            cc.height = 1.8f;
            cc.radius = 0.36f;
            cc.center = new Vector3(0f, 0.9f, 0f);

            Material jersey = MakeMat(jerseyColor);
            Material skin = MakeMat(new Color(0.95f, 0.80f, 0.68f));
            Material pants = MakeMat(new Color(0.16f, 0.19f, 0.26f));

            GameObject torsoObj = MakePart("Torso", PrimitiveType.Cube, root.transform, new Vector3(0f, 1.05f, 0f), new Vector3(0.5f, 0.62f, 0.28f), jersey);
            torso = torsoObj.transform;

            MakePart("Head", PrimitiveType.Sphere, torso, new Vector3(0f, 0.68f, 0f), new Vector3(0.68f, 0.56f, 1.15f), skin);

            la = MakePart("LeftArm", PrimitiveType.Cube, torso, new Vector3(-0.68f, 0.05f, 0f), new Vector3(0.32f, 0.88f, 0.55f), jersey).transform;
            ra = MakePart("RightArm", PrimitiveType.Cube, torso, new Vector3(0.68f, 0.05f, 0f), new Vector3(0.32f, 0.88f, 0.55f), jersey).transform;

            ll = MakePart("LeftLeg", PrimitiveType.Cube, root.transform, new Vector3(-0.14f, 0.38f, 0f), new Vector3(0.18f, 0.72f, 0.2f), pants).transform;
            rl = MakePart("RightLeg", PrimitiveType.Cube, root.transform, new Vector3(0.14f, 0.38f, 0f), new Vector3(0.18f, 0.72f, 0.2f), pants).transform;

            return root;
        }

        private static GameObject MakePart(string name, PrimitiveType type, Transform parent, Vector3 localPos, Vector3 scale, Material mat)
        {
            GameObject obj = GameObject.CreatePrimitive(type);
            obj.name = name;
            obj.transform.SetParent(parent, false);
            obj.transform.localPosition = localPos;
            obj.transform.localScale = scale;
            obj.GetComponent<Renderer>().sharedMaterial = mat;
            Object.DestroyImmediate(obj.GetComponent<Collider>());
            return obj;
        }

        private static Material MakeMat(Color c)
        {
            Shader s = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
            Material m = new Material(s);
            if (m.HasProperty("_BaseColor")) m.SetColor("_BaseColor", c);
            else m.color = c;
            return m;
        }

        private static void BuildMobileUI(RaceManager rm, AlleyRunnerController player)
        {
            if (Object.FindObjectOfType<EventSystem>() == null)
            {
                GameObject es = new GameObject("EventSystem");
                es.AddComponent<EventSystem>();
                es.AddComponent<StandaloneInputModule>();
            }

            GameObject canvasObj = new GameObject("MobileHUD_Canvas");
            Canvas canvas = canvasObj.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var scaler = canvasObj.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920f, 1080f);
            scaler.matchWidthOrHeight = 0.5f;
            canvasObj.AddComponent<GraphicRaycaster>();

            var hud = canvasObj.AddComponent<RaceHUDController>();
            rm.HUD = hud;

            Font font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            if (font == null) font = Resources.GetBuiltinResource<Font>("Arial.ttf");

            // === Gameplay HUD Panel ===
            GameObject gamePanel = CreatePanel("GameplayHUDPanel", canvasObj.transform, Vector2.zero, Vector2.one, Color.clear);
            hud.GameplayHUDPanel = gamePanel;

            // Top Status Bar
            GameObject topBar = CreatePanel("TopBar", gamePanel.transform, new Vector2(0.02f, 0.87f), new Vector2(0.72f, 0.97f), new Color(0.05f, 0.08f, 0.14f, 0.72f));
            hud.RankText = CreateText("RankText", topBar.transform, font, "1위 / 4", 36, TextAnchor.MiddleLeft, new Vector2(0.03f, 0f), new Vector2(0.25f, 1f), new Color(1f, 0.84f, 0.2f));
            hud.TimerText = CreateText("TimerText", topBar.transform, font, "00:00.00", 34, TextAnchor.MiddleCenter, new Vector2(0.25f, 0f), new Vector2(0.50f, 1f), Color.white);
            hud.DistanceText = CreateText("DistanceText", topBar.transform, font, "목표까지 120m", 30, TextAnchor.MiddleCenter, new Vector2(0.50f, 0f), new Vector2(0.78f, 1f), new Color(0.45f, 0.92f, 1f));
            hud.ShortcutText = CreateText("ShortcutText", topBar.transform, font, "⚡ 지름길 0", 28, TextAnchor.MiddleRight, new Vector2(0.78f, 0f), new Vector2(0.97f, 1f), new Color(0.3f, 1f, 0.65f));

            // Stamina Bar
            GameObject stamBg = CreatePanel("StaminaBarBG", gamePanel.transform, new Vector2(0.02f, 0.82f), new Vector2(0.30f, 0.855f), new Color(0f, 0f, 0f, 0.6f));
            GameObject stamFillObj = CreatePanel("StaminaFill", stamBg.transform, Vector2.zero, Vector2.one, new Color(0.15f, 0.88f, 0.62f, 1f));
            Image stamImg = stamFillObj.GetComponent<Image>();
            stamImg.type = Image.Type.Filled;
            stamImg.fillMethod = Image.FillMethod.Horizontal;
            hud.StaminaFillBar = stamImg;

            // Countdown & Toast
            hud.CountdownText = CreateText("CountdownText", gamePanel.transform, font, "", 120, TextAnchor.MiddleCenter, new Vector2(0.3f, 0.4f), new Vector2(0.7f, 0.7f), new Color(1f, 0.85f, 0.2f));
            hud.ToastText = CreateText("ToastText", gamePanel.transform, font, "", 34, TextAnchor.MiddleCenter, new Vector2(0.2f, 0.72f), new Vector2(0.8f, 0.80f), new Color(0.25f, 0.95f, 1f));

            // Minimap (Top Right)
            GameObject mapBox = CreatePanel("MinimapArea", gamePanel.transform, new Vector2(0.80f, 0.68f), new Vector2(0.98f, 0.97f), new Color(0.06f, 0.10f, 0.16f, 0.78f));
            hud.MinimapArea = mapBox.GetComponent<RectTransform>();
            hud.GoalDot = CreateDot("GoalDot", mapBox.transform, 16f, new Color(1f, 0.85f, 0.1f));
            hud.PlayerDot = CreateDot("PlayerDot", mapBox.transform, 14f, new Color(0.1f, 0.9f, 1f));
            for (int i = 0; i < 3; i++)
            {
                hud.RivalDots.Add(CreateDot($"RivalDot_{i}", mapBox.transform, 12f, new Color(1f, 0.35f, 0.35f)));
            }

            // Virtual Joystick (Bottom Left)
            GameObject joyBg = CreatePanel("VirtualJoystickBG", gamePanel.transform, new Vector2(0.05f, 0.08f), new Vector2(0.21f, 0.36f), new Color(1f, 1f, 1f, 0.18f));
            GameObject joyHandle = CreatePanel("JoystickHandle", joyBg.transform, new Vector2(0.3f, 0.3f), new Vector2(0.7f, 0.7f), new Color(0.2f, 0.88f, 1f, 0.85f));
            var joy = joyBg.AddComponent<VirtualJoystick>();
            joy.Background = joyBg.GetComponent<RectTransform>();
            joy.Handle = joyHandle.GetComponent<RectTransform>();
            player.MobileJoystick = joy;

            // Jump & Dash Buttons (Bottom Right)
            hud.JumpButton = CreateButton("JumpButton", gamePanel.transform, font, "점프\nJUMP", new Vector2(0.82f, 0.10f), new Vector2(0.95f, 0.28f), new Color(0.12f, 0.62f, 0.96f, 0.88f));
            hud.DashButton = CreateButton("DashButton", gamePanel.transform, font, "대시\nDASH", new Vector2(0.67f, 0.10f), new Vector2(0.80f, 0.28f), new Color(0.95f, 0.48f, 0.12f, 0.88f));

            // === Lobby Panel ===
            GameObject lobby = CreatePanel("LobbyPanel", canvasObj.transform, Vector2.zero, Vector2.one, new Color(0.04f, 0.06f, 0.10f, 0.88f));
            hud.LobbyPanel = lobby;
            CreateText("LobbyTitle", lobby.transform, font, "서울 골목길 3D 런 (MOBILE)", 64, TextAnchor.MiddleCenter, new Vector2(0.1f, 0.74f), new Vector2(0.9f, 0.88f), Color.white);
            CreateText("LobbySub", lobby.transform, font, "동네 골목 지름길을 찾아 목표 지점까지 먼저 도착하세요!", 30, TextAnchor.MiddleCenter, new Vector2(0.1f, 0.65f), new Vector2(0.9f, 0.73f), new Color(0.75f, 0.85f, 1f));

            hud.Course1Button = CreateButton("Course1Btn", lobby.transform, font, "을지로·익선동 레트로 골목 출발", new Vector2(0.28f, 0.48f), new Vector2(0.72f, 0.59f), new Color(0.14f, 0.56f, 0.96f));
            hud.Course2Button = CreateButton("Course2Btn", lobby.transform, font, "북촌·가회동 한옥 언덕 출발", new Vector2(0.28f, 0.34f), new Vector2(0.72f, 0.45f), new Color(0.85f, 0.44f, 0.18f));
            hud.Course3Button = CreateButton("Course3Btn", lobby.transform, font, "연남동·홍대 미로 골목 출발", new Vector2(0.28f, 0.20f), new Vector2(0.72f, 0.31f), new Color(0.55f, 0.28f, 0.88f));

            // === Result Panel ===
            GameObject result = CreatePanel("ResultPanel", canvasObj.transform, new Vector2(0.18f, 0.15f), new Vector2(0.82f, 0.85f), new Color(0.06f, 0.09f, 0.15f, 0.94f));
            hud.ResultPanel = result;
            hud.ResultTitleText = CreateText("ResultTitle", result.transform, font, "🏆 1위 우승!", 52, TextAnchor.MiddleCenter, new Vector2(0.05f, 0.76f), new Vector2(0.95f, 0.94f), new Color(1f, 0.86f, 0.22f));
            hud.ResultDetailsText = CreateText("ResultDetails", result.transform, font, "", 30, TextAnchor.MiddleCenter, new Vector2(0.08f, 0.26f), new Vector2(0.92f, 0.74f), Color.white);

            hud.RetryButton = CreateButton("RetryBtn", result.transform, font, "다시 달리기", new Vector2(0.12f, 0.08f), new Vector2(0.46f, 0.21f), new Color(0.15f, 0.72f, 0.45f));
            hud.LobbyButton = CreateButton("LobbyBtn", result.transform, font, "코스 선택으로", new Vector2(0.54f, 0.08f), new Vector2(0.88f, 0.21f), new Color(0.32f, 0.38f, 0.48f));
            result.SetActive(false);
        }

        private static GameObject CreatePanel(string name, Transform parent, Vector2 anchorMin, Vector2 anchorMax, Color color)
        {
            GameObject obj = new GameObject(name);
            obj.transform.SetParent(parent, false);
            var rt = obj.AddComponent<RectTransform>();
            rt.anchorMin = anchorMin;
            rt.anchorMax = anchorMax;
            rt.offsetMin = Vector2.zero;
            rt.offsetMax = Vector2.zero;
            var img = obj.AddComponent<Image>();
            img.color = color;
            return obj;
        }

        private static Text CreateText(string name, Transform parent, Font font, string content, int size, TextAnchor align, Vector2 min, Vector2 max, Color color)
        {
            GameObject obj = new GameObject(name);
            obj.transform.SetParent(parent, false);
            var rt = obj.AddComponent<RectTransform>();
            rt.anchorMin = min;
            rt.anchorMax = max;
            rt.offsetMin = Vector2.zero;
            rt.offsetMax = Vector2.zero;
            Text t = obj.AddComponent<Text>();
            t.font = font;
            t.text = content;
            t.fontSize = size;
            t.alignment = align;
            t.color = color;
            return t;
        }

        private static Button CreateButton(string name, Transform parent, Font font, string label, Vector2 min, Vector2 max, Color bg)
        {
            GameObject obj = CreatePanel(name, parent, min, max, bg);
            Button btn = obj.AddComponent<Button>();
            CreateText("Label", obj.transform, font, label, 30, TextAnchor.MiddleCenter, Vector2.zero, Vector2.one, Color.white);
            return btn;
        }

        private static RectTransform CreateDot(string name, Transform parent, float px, Color color)
        {
            GameObject obj = new GameObject(name);
            obj.transform.SetParent(parent, false);
            var rt = obj.AddComponent<RectTransform>();
            rt.anchorMin = new Vector2(0.5f, 0.5f);
            rt.anchorMax = new Vector2(0.5f, 0.5f);
            rt.sizeDelta = new Vector2(px, px);
            var img = obj.AddComponent<Image>();
            img.color = color;
            return rt;
        }
    }
}
#endif
