using System;
using System.Collections.Generic;
using UnityEngine;

namespace SeoulAlleyRun
{
    public enum RaceState
    {
        Lobby,
        Countdown,
        Racing,
        Finished
    }

    public enum SeoulCourseType
    {
        EuljiroIkseon = 0, // 을지로·익선동 레트로 골목
        BukchonGahoe = 1,  // 북촌·가회동 한옥 언덕 골목
        YeonnamHongdae = 2 // 연남동·홍대 미로 골목
    }

    [Serializable]
    public class RacerStatus
    {
        public string DisplayName;
        public bool IsPlayer;
        public Transform TransformRef;
        public Color MarkerColor;
        public float DistanceToGoal;
        public bool HasFinished;
        public float FinishTime;
        public int ShortcutsUsed;
    }

    /// <summary>
    /// 서울 골목길 지름길 레이스 전체 상태 및 순위 관리자
    /// </summary>
    public class RaceManager : MonoBehaviour
    {
        public static RaceManager Instance { get; private set; }

        [Header("References")]
        public SeoulAlleyGenerator AlleyGenerator;
        public AlleyRunnerController PlayerController;
        public List<AlleyRivalAI> Rivals = new List<AlleyRivalAI>();
        public RaceHUDController HUD;

        [Header("Course Settings")]
        public SeoulCourseType CurrentCourse = SeoulCourseType.EuljiroIkseon;
        public float CountdownDuration = 3.0f;

        public RaceState State { get; private set; } = RaceState.Lobby;
        public float ElapsedRaceTime { get; private set; }
        public float CountdownRemaining { get; private set; }
        public int PlayerRank { get; private set; } = 1;
        public int PlayerShortcutsUsed { get; private set; }

        public List<RacerStatus> Standings { get; private set; } = new List<RacerStatus>();
        public Vector3 GoalPosition => AlleyGenerator != null ? AlleyGenerator.GoalWorldPosition : new Vector3(0, 0, 120f);

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
            Application.targetFrameRate = 60;
        }

        private void Start()
        {
            if (AlleyGenerator != null)
            {
                AlleyGenerator.BuildCourse(CurrentCourse);
            }
            ResetRacersToStart();
            State = RaceState.Lobby;
            if (HUD != null)
            {
                HUD.ShowLobby(true);
                HUD.ShowResult(false);
            }
        }

        public void SelectCourseAndStart(int courseIndex)
        {
            CurrentCourse = (SeoulCourseType)Mathf.Clamp(courseIndex, 0, 2);
            if (AlleyGenerator != null)
            {
                AlleyGenerator.BuildCourse(CurrentCourse);
            }
            StartRaceSequence();
        }

        public void StartRaceSequence()
        {
            ResetRacersToStart();
            ElapsedRaceTime = 0f;
            CountdownRemaining = CountdownDuration;
            PlayerShortcutsUsed = 0;
            State = RaceState.Countdown;

            if (HUD != null)
            {
                HUD.ShowLobby(false);
                HUD.ShowResult(false);
                HUD.ShowToast("준비! 골목 지름길을 선점하세요!");
            }
        }

        public void ReturnToLobby()
        {
            State = RaceState.Lobby;
            ResetRacersToStart();
            if (HUD != null)
            {
                HUD.ShowLobby(true);
                HUD.ShowResult(false);
            }
        }

        private void ResetRacersToStart()
        {
            Standings.Clear();
            Vector3 startPos = AlleyGenerator != null ? AlleyGenerator.StartWorldPosition : Vector3.zero;
            Quaternion startRot = Quaternion.identity;

            if (PlayerController != null)
            {
                PlayerController.ResetRunner(startPos + new Vector3(-1.2f, 0.2f, 0f), startRot);
                Standings.Add(new RacerStatus
                {
                    DisplayName = "나 (Player)",
                    IsPlayer = true,
                    TransformRef = PlayerController.transform,
                    MarkerColor = new Color(0.15f, 0.85f, 1f)
                });
            }

            string[] rivalNames = { "골목대장 민수", "퀵배달 지훈", "지름길 수진" };
            Color[] rivalColors =
            {
                new Color(1f, 0.35f, 0.35f),
                new Color(1f, 0.78f, 0.2f),
                new Color(0.75f, 0.45f, 1f)
            };
            float[] xOffsets = { 1.2f, -2.4f, 2.4f };

            for (int i = 0; i < Rivals.Count; i++)
            {
                var rival = Rivals[i];
                if (rival == null) continue;
                Vector3 pos = startPos + new Vector3(xOffsets[i % xOffsets.Length], 0.2f, -1.2f * (i / 2));
                rival.ResetRival(pos, startRot, AlleyGenerator != null ? AlleyGenerator.GetRivalWaypoints(i) : null);

                Standings.Add(new RacerStatus
                {
                    DisplayName = rivalNames[i % rivalNames.Length],
                    IsPlayer = false,
                    TransformRef = rival.transform,
                    MarkerColor = rivalColors[i % rivalColors.Length]
                });
            }
        }

        private void Update()
        {
            if (State == RaceState.Countdown)
            {
                CountdownRemaining -= Time.deltaTime;
                if (HUD != null)
                {
                    int sec = Mathf.CeilToInt(CountdownRemaining);
                    HUD.SetCountdownText(sec > 0 ? sec.ToString() : "GO!");
                }

                if (CountdownRemaining <= 0f)
                {
                    State = RaceState.Racing;
                    if (HUD != null)
                    {
                        HUD.SetCountdownText(string.Empty);
                        HUD.ShowToast("출발! 좁은 지름길 아치를 찾아 달리세요!");
                    }
                }
                return;
            }

            if (State == RaceState.Racing)
            {
                ElapsedRaceTime += Time.deltaTime;
                UpdateStandings();
            }
        }

        private void UpdateStandings()
        {
            Vector3 goal = GoalPosition;
            for (int i = 0; i < Standings.Count; i++)
            {
                var s = Standings[i];
                if (s.TransformRef != null && !s.HasFinished)
                {
                    s.DistanceToGoal = Vector3.Distance(s.TransformRef.position, goal);
                }
            }

            Standings.Sort((a, b) =>
            {
                if (a.HasFinished && b.HasFinished) return a.FinishTime.CompareTo(b.FinishTime);
                if (a.HasFinished) return -1;
                if (b.HasFinished) return 1;
                return a.DistanceToGoal.CompareTo(b.DistanceToGoal);
            });

            for (int i = 0; i < Standings.Count; i++)
            {
                if (Standings[i].IsPlayer)
                {
                    PlayerRank = i + 1;
                    break;
                }
            }
        }

        public void RegisterShortcutUsed(bool isPlayer, Transform racerTransform)
        {
            if (State != RaceState.Racing) return;

            if (isPlayer)
            {
                PlayerShortcutsUsed++;
                if (HUD != null)
                {
                    HUD.ShowToast($"⚡ 지름길 돌파! (+35% 가속 / 누적 {PlayerShortcutsUsed}회)");
                }
            }

            foreach (var s in Standings)
            {
                if (s.TransformRef == racerTransform)
                {
                    s.ShortcutsUsed++;
                    break;
                }
            }
        }

        public void NotifyRacerFinished(Transform racerTransform, bool isPlayer)
        {
            if (State != RaceState.Racing) return;

            foreach (var s in Standings)
            {
                if (s.TransformRef == racerTransform && !s.HasFinished)
                {
                    s.HasFinished = true;
                    s.FinishTime = ElapsedRaceTime;
                    s.DistanceToGoal = 0f;
                    break;
                }
            }

            UpdateStandings();

            if (isPlayer)
            {
                State = RaceState.Finished;
                if (HUD != null)
                {
                    HUD.ShowResult(true, PlayerRank, ElapsedRaceTime, PlayerShortcutsUsed, Standings);
                }
            }
        }
    }
}
