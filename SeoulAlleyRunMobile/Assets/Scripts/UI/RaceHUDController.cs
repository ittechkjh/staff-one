using System.Collections.Generic;
using System.Text;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace SeoulAlleyRun
{
    /// <summary>
    /// 모바일 레이스 HUD (실시간 순위, 타이머, 남은 거리, 스태미나, 2D 레이더 미니맵, 로비, 우승 결과 화면)
    /// </summary>
    public class RaceHUDController : MonoBehaviour
    {
        [Header("HUD Panels")]
        public GameObject LobbyPanel;
        public GameObject GameplayHUDPanel;
        public GameObject ResultPanel;

        [Header("Buttons (Auto-wired at runtime for APK persistence)")]
        public Button Course1Button;
        public Button Course2Button;
        public Button Course3Button;
        public Button RetryButton;
        public Button LobbyButton;
        public Button JumpButton;
        public Button DashButton;

        [Header("Gameplay Texts")]
        public Text RankText;
        public Text TimerText;
        public Text DistanceText;
        public Text ShortcutText;
        public Text CountdownText;
        public Text ToastText;
        public Image StaminaFillBar;

        [Header("Result Texts")]
        public Text ResultTitleText;
        public Text ResultDetailsText;

        [Header("2D Radar Minimap")]
        public RectTransform MinimapArea;
        public RectTransform PlayerDot;
        public RectTransform GoalDot;
        public List<RectTransform> RivalDots = new List<RectTransform>();

        private float _toastTimer;

        private void Start()
        {
            var rm = RaceManager.Instance;
            if (rm != null)
            {
                if (Course1Button) Course1Button.onClick.AddListener(() => rm.SelectCourseAndStart(0));
                if (Course2Button) Course2Button.onClick.AddListener(() => rm.SelectCourseAndStart(1));
                if (Course3Button) Course3Button.onClick.AddListener(() => rm.SelectCourseAndStart(2));
                if (RetryButton) RetryButton.onClick.AddListener(rm.StartRaceSequence);
                if (LobbyButton) LobbyButton.onClick.AddListener(rm.ReturnToLobby);

                if (rm.PlayerController != null)
                {
                    if (JumpButton) JumpButton.onClick.AddListener(rm.PlayerController.TriggerMobileJump);
                    if (DashButton)
                    {
                        var trigger = DashButton.GetComponent<EventTrigger>() ?? DashButton.gameObject.AddComponent<EventTrigger>();
                        AddPointerEvent(trigger, EventTriggerType.PointerDown, () => rm.PlayerController.SetMobileDash(true));
                        AddPointerEvent(trigger, EventTriggerType.PointerUp, () => rm.PlayerController.SetMobileDash(false));
                        AddPointerEvent(trigger, EventTriggerType.PointerExit, () => rm.PlayerController.SetMobileDash(false));
                    }
                }
            }
        }

        private static void AddPointerEvent(EventTrigger trigger, EventTriggerType type, UnityEngine.Events.UnityAction action)
        {
            var entry = new EventTrigger.Entry { eventID = type };
            entry.callback.AddListener(_ => action());
            trigger.triggers.Add(entry);
        }

        public void ShowLobby(bool show)
        {
            if (LobbyPanel) LobbyPanel.SetActive(show);
            if (GameplayHUDPanel) GameplayHUDPanel.SetActive(!show);
        }

        public void ShowResult(bool show, int rank = 1, float timeSec = 0f, int shortcuts = 0, List<RacerStatus> standings = null)
        {
            if (ResultPanel) ResultPanel.SetActive(show);
            if (!show) return;

            if (ResultTitleText)
            {
                ResultTitleText.text = rank == 1 ? "🏆 1위 우승! 골목 최강자!" : $"🏁 {rank}위 완주!";
            }

            if (ResultDetailsText)
            {
                var sb = new StringBuilder();
                sb.AppendLine($"완주 기록: {FormatTime(timeSec)}   |   지름길 돌파: {shortcuts}회");
                sb.AppendLine("────────────────────────");
                if (standings != null)
                {
                    for (int i = 0; i < standings.Count; i++)
                    {
                        var s = standings[i];
                        string status = s.HasFinished ? FormatTime(s.FinishTime) : $"{Mathf.RoundToInt(s.DistanceToGoal)}m 남음";
                        sb.AppendLine($"{i + 1}위  {s.DisplayName}  —  {status}");
                    }
                }
                ResultDetailsText.text = sb.ToString();
            }
        }

        public void SetCountdownText(string text)
        {
            if (CountdownText == null) return;
            CountdownText.gameObject.SetActive(!string.IsNullOrEmpty(text));
            CountdownText.text = text;
        }

        public void ShowToast(string message, float duration = 2.4f)
        {
            if (ToastText == null) return;
            ToastText.gameObject.SetActive(true);
            ToastText.text = message;
            _toastTimer = duration;
        }

        private void Update()
        {
            if (_toastTimer > 0f)
            {
                _toastTimer -= Time.deltaTime;
                if (_toastTimer <= 0f && ToastText != null)
                {
                    ToastText.gameObject.SetActive(false);
                }
            }

            var rm = RaceManager.Instance;
            if (rm == null) return;

            if (rm.State == RaceState.Racing || rm.State == RaceState.Countdown)
            {
                if (RankText) RankText.text = $"{rm.PlayerRank}위 / {Mathf.Max(1, rm.Standings.Count)}";
                if (TimerText) TimerText.text = FormatTime(rm.ElapsedRaceTime);
                if (ShortcutText) ShortcutText.text = $"⚡ 지름길 {rm.PlayerShortcutsUsed}";

                if (rm.PlayerController != null)
                {
                    float dist = Vector3.Distance(rm.PlayerController.transform.position, rm.GoalPosition);
                    if (DistanceText) DistanceText.text = $"목표까지 {Mathf.RoundToInt(dist)}m";
                    if (StaminaFillBar) StaminaFillBar.fillAmount = rm.PlayerController.StaminaNormalized;
                }

                UpdateMinimap(rm);
            }
        }

        private void UpdateMinimap(RaceManager rm)
        {
            if (MinimapArea == null || rm.AlleyGenerator == null) return;

            Bounds b = rm.AlleyGenerator.WorldBounds;
            Vector2 size = MinimapArea.sizeDelta;

            if (GoalDot != null)
            {
                GoalDot.anchoredPosition = WorldToMinimap(rm.GoalPosition, b, size);
            }

            if (PlayerDot != null && rm.PlayerController != null)
            {
                PlayerDot.anchoredPosition = WorldToMinimap(rm.PlayerController.transform.position, b, size);
            }

            for (int i = 0; i < RivalDots.Count && i < rm.Rivals.Count; i++)
            {
                if (RivalDots[i] != null && rm.Rivals[i] != null)
                {
                    RivalDots[i].anchoredPosition = WorldToMinimap(rm.Rivals[i].transform.position, b, size);
                }
            }
        }

        private static Vector2 WorldToMinimap(Vector3 worldPos, Bounds bounds, Vector2 mapSize)
        {
            float nx = Mathf.InverseLerp(bounds.min.x, bounds.max.x, worldPos.x);
            float nz = Mathf.InverseLerp(bounds.min.z, bounds.max.z, worldPos.z);
            return new Vector2((nx - 0.5f) * (mapSize.x - 16f), (nz - 0.5f) * (mapSize.y - 16f));
        }

        private static string FormatTime(float sec)
        {
            int m = Mathf.FloorToInt(sec / 60f);
            int s = Mathf.FloorToInt(sec % 60f);
            int ms = Mathf.FloorToInt((sec * 100f) % 100f);
            return $"{m:00}:{s:00}.{ms:00}";
        }
    }
}
