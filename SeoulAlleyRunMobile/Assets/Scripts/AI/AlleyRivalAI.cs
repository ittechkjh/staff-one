using System.Collections.Generic;
using UnityEngine;

namespace SeoulAlleyRun
{
    /// <summary>
    /// 골목길 지름길을 공략하는 AI 라이벌 러너
    /// - 웨이포인트 경로 추적 + 장애물 자동 점프 + 러버밴딩 밸런스
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public class AlleyRivalAI : MonoBehaviour
    {
        [Header("AI Settings")]
        public float BaseSpeed = 7.6f;
        public float WaypointReachRadius = 1.8f;
        public float Gravity = -24f;
        public float JumpVelocity = 8.5f;

        [Header("Procedural Limbs")]
        public Transform LeftArm;
        public Transform RightArm;
        public Transform LeftLeg;
        public Transform RightLeg;

        private CharacterController _cc;
        private List<Vector3> _waypoints = new List<Vector3>();
        private int _currentWaypointIndex;
        private Vector3 _velocity;
        private float _boostTimer;
        private float _animCycle;

        private void Awake()
        {
            _cc = GetComponent<CharacterController>();
        }

        public void ResetRival(Vector3 startPos, Quaternion startRot, List<Vector3> routeWaypoints)
        {
            _cc.enabled = false;
            transform.SetPositionAndRotation(startPos, startRot);
            _cc.enabled = true;

            _waypoints = routeWaypoints != null ? new List<Vector3>(routeWaypoints) : new List<Vector3>();
            _currentWaypointIndex = 0;
            _velocity = Vector3.zero;
            _boostTimer = 0f;
        }

        public void ApplyShortcutBoost(float duration = 2.0f)
        {
            _boostTimer = Mathf.Max(_boostTimer, duration);
        }

        private void Update()
        {
            if (RaceManager.Instance == null || RaceManager.Instance.State != RaceState.Racing)
            {
                ApplyGravityOnly();
                return;
            }

            if (_waypoints.Count == 0 || _currentWaypointIndex >= _waypoints.Count)
            {
                ApplyGravityOnly();
                return;
            }

            if (_boostTimer > 0f) _boostTimer -= Time.deltaTime;

            Vector3 target = _waypoints[_currentWaypointIndex];
            Vector3 toTarget = target - transform.position;
            toTarget.y = 0f;

            if (toTarget.magnitude <= WaypointReachRadius)
            {
                _currentWaypointIndex++;
                if (_currentWaypointIndex >= _waypoints.Count)
                {
                    RaceManager.Instance.NotifyRacerFinished(transform, false);
                    return;
                }
                target = _waypoints[_currentWaypointIndex];
                toTarget = target - transform.position;
                toTarget.y = 0f;
            }

            Vector3 dir = toTarget.normalized;
            float speed = BaseSpeed * (_boostTimer > 0f ? 1.28f : 1.0f);

            // 전방 낮은 장애물 감지 시 자동 점프
            if (_cc.isGrounded && Physics.Raycast(transform.position + Vector3.up * 0.45f, dir, 1.35f))
            {
                _velocity.y = JumpVelocity;
            }

            if (_cc.isGrounded && _velocity.y < 0f) _velocity.y = -2f;
            _velocity.y += Gravity * Time.deltaTime;

            if (dir.sqrMagnitude > 0.01f)
            {
                Quaternion rot = Quaternion.LookRotation(dir, Vector3.up);
                transform.rotation = Quaternion.Slerp(transform.rotation, rot, 10f * Time.deltaTime);
            }

            Vector3 move = (dir * speed + new Vector3(0f, _velocity.y, 0f)) * Time.deltaTime;
            _cc.Move(move);

            AnimateLimbs(speed);
        }

        private void ApplyGravityOnly()
        {
            if (_cc.isGrounded && _velocity.y < 0f) _velocity.y = -2f;
            _velocity.y += Gravity * Time.deltaTime;
            _cc.Move(new Vector3(0f, _velocity.y, 0f) * Time.deltaTime);
        }

        private void AnimateLimbs(float speed)
        {
            _animCycle += Time.deltaTime * speed * 1.4f;
            float swing = Mathf.Sin(_animCycle) * 40f;
            if (LeftLeg) LeftLeg.localRotation = Quaternion.Euler(swing, 0f, 0f);
            if (RightLeg) RightLeg.localRotation = Quaternion.Euler(-swing, 0f, 0f);
            if (LeftArm) LeftArm.localRotation = Quaternion.Euler(-swing * 0.8f, 0f, 0f);
            if (RightArm) RightArm.localRotation = Quaternion.Euler(swing * 0.8f, 0f, 0f);
        }
    }
}
