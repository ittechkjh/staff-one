using System.Collections.Generic;
using UnityEngine;

namespace SeoulAlleyRun
{
    /// <summary>
    /// 지름길 아치 통과 시 속도 부스트 + 지름길 카운트 기록
    /// </summary>
    public class ShortcutZoneTrigger : MonoBehaviour
    {
        public float BoostDuration = 2.4f;
        private readonly HashSet<int> _triggeredRacers = new HashSet<int>();

        public void ResetTrigger() => _triggeredRacers.Clear();

        private void OnTriggerEnter(Collider other)
        {
            int id = other.transform.root.GetInstanceID();
            if (_triggeredRacers.Contains(id)) return;

            var player = other.GetComponentInParent<AlleyRunnerController>();
            if (player != null)
            {
                _triggeredRacers.Add(id);
                player.ApplyShortcutBoost(BoostDuration);
                RaceManager.Instance?.RegisterShortcutUsed(true, player.transform);
                return;
            }

            var rival = other.GetComponentInParent<AlleyRivalAI>();
            if (rival != null)
            {
                _triggeredRacers.Add(id);
                rival.ApplyShortcutBoost(BoostDuration * 0.85f);
                RaceManager.Instance?.RegisterShortcutUsed(false, rival.transform);
            }
        }
    }

    /// <summary>
    /// 골목길 에너지 드링크(스태미나 회복) 아이템
    /// </summary>
    public class StaminaPickup : MonoBehaviour
    {
        public float StaminaAmount = 45f;
        public float RespawnSeconds = 8f;
        private float _respawnTimer;
        private Renderer[] _renderers;
        private Collider _collider;

        private void Awake()
        {
            _renderers = GetComponentsInChildren<Renderer>();
            _collider = GetComponent<Collider>();
        }

        private void Update()
        {
            transform.Rotate(0f, 95f * Time.deltaTime, 0f);
            if (_respawnTimer > 0f)
            {
                _respawnTimer -= Time.deltaTime;
                if (_respawnTimer <= 0f) SetPickupActive(true);
            }
        }

        private void OnTriggerEnter(Collider other)
        {
            var player = other.GetComponentInParent<AlleyRunnerController>();
            if (player != null)
            {
                player.RefillStamina(StaminaAmount);
                RaceManager.Instance?.HUD?.ShowToast("⚡ 에너지 드링크 획득! 스태미나 회복");
                SetPickupActive(false);
                _respawnTimer = RespawnSeconds;
            }
        }

        private void SetPickupActive(bool active)
        {
            if (_collider) _collider.enabled = active;
            if (_renderers != null)
            {
                foreach (var r in _renderers) r.enabled = active;
            }
        }
    }

    /// <summary>
    /// 골목길 장애물 (파란 플라스틱 의자, 택배 박스 등 — 점프로 넘지 못하면 잠시 감속)
    /// </summary>
    public class ObstacleHazard : MonoBehaviour
    {
        private void OnTriggerEnter(Collider other)
        {
            var player = other.GetComponentInParent<AlleyRunnerController>();
            if (player != null)
            {
                player.ApplyObstacleStagger(0.45f);
            }
        }
    }

    /// <summary>
    /// 목표 지점(골인 광장) 도착 트리거
    /// </summary>
    public class GoalFinishTrigger : MonoBehaviour
    {
        private void OnTriggerEnter(Collider other)
        {
            var player = other.GetComponentInParent<AlleyRunnerController>();
            if (player != null)
            {
                RaceManager.Instance?.NotifyRacerFinished(player.transform, true);
                return;
            }

            var rival = other.GetComponentInParent<AlleyRivalAI>();
            if (rival != null)
            {
                RaceManager.Instance?.NotifyRacerFinished(rival.transform, false);
            }
        }
    }
}
