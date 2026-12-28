using UnityEngine;

namespace SeoulAlleyRun
{
    /// <summary>
    /// 모바일 터치 조이스틱 + PC 키보드 겸용 3인칭 골목 러너 컨트롤러
    /// - 대시(스태미나), 점프(코요테 타임), 지름길 부스트, 장애물 경직 처리
    /// - 기본 프로시저럴 팔다리 애니메이션 포함 + Mixamo Humanoid Animator 교체 지원
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public class AlleyRunnerController : MonoBehaviour
    {
        [Header("Movement Settings")]
        public float BaseRunSpeed = 8.2f;
        public float DashSpeedMultiplier = 1.48f;
        public float ShortcutBoostMultiplier = 1.35f;
        public float RotationSmoothSpeed = 12f;
        public float JumpHeight = 2.1f;
        public float DoubleJumpHeight = 1.75f;
        public float Gravity = -24f;

        [Header("Parkour & Visual Juice")]
        public bool EnableDoubleJump = true;
        public TrailRenderer DashTrail;

        [Header("Stamina Settings")]
        public float MaxStamina = 100f;
        public float StaminaDrainPerSec = 28f;
        public float StaminaRegenPerSec = 18f;

        [Header("Input References")]
        public VirtualJoystick MobileJoystick;
        public Transform CameraTransform;

        [Header("Optional Humanoid Animator (Mixamo / Asset Store)")]
        public Animator CharacterAnimator;

        [Header("Procedural Fallback Limbs (Auto-wired)")]
        public Transform LeftArm;
        public Transform RightArm;
        public Transform LeftLeg;
        public Transform RightLeg;
        public Transform Torso;

        public float CurrentStamina { get; private set; }
        public float StaminaNormalized => MaxStamina > 0f ? CurrentStamina / MaxStamina : 0f;
        public bool IsDashing { get; private set; }
        public bool IsShortcutBoosted => _shortcutBoostTimer > 0f;
        public float CurrentHorizontalSpeed { get; private set; }

        private CharacterController _cc;
        private Vector3 _velocity;
        private float _coyoteTimer;
        private bool _canDoubleJump;
        private float _shortcutBoostTimer;
        private float _staggerTimer;
        private float _animCycle;

        private bool _mobileDashHeld;
        private bool _mobileJumpQueued;

        private void Awake()
        {
            _cc = GetComponent<CharacterController>();
            CurrentStamina = MaxStamina;
            if (CameraTransform == null && Camera.main != null)
            {
                CameraTransform = Camera.main.transform;
            }
            SetupDashTrail();
        }

        private void SetupDashTrail()
        {
            if (DashTrail != null) return;
            GameObject trailObj = new GameObject("DashSpeedTrail");
            trailObj.transform.SetParent(transform, false);
            trailObj.transform.localPosition = new Vector3(0f, 1.0f, -0.25f);
            DashTrail = trailObj.AddComponent<TrailRenderer>();
            DashTrail.time = 0.28f;
            DashTrail.startWidth = 0.36f;
            DashTrail.endWidth = 0.02f;
            DashTrail.emitting = false;
            Shader s = Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Sprites/Default");
            Material m = new Material(s);
            m.color = new Color(0.15f, 0.92f, 1f, 0.75f);
            DashTrail.sharedMaterial = m;
        }

        public void ResetRunner(Vector3 position, Quaternion rotation)
        {
            _cc.enabled = false;
            transform.SetPositionAndRotation(position, rotation);
            _cc.enabled = true;

            _velocity = Vector3.zero;
            CurrentStamina = MaxStamina;
            _shortcutBoostTimer = 0f;
            _staggerTimer = 0f;
            IsDashing = false;
            _mobileDashHeld = false;
            _mobileJumpQueued = false;
        }

        public void SetMobileDash(bool held) => _mobileDashHeld = held;
        public void TriggerMobileJump() => _mobileJumpQueued = true;

        public void ApplyShortcutBoost(float duration = 2.4f)
        {
            _shortcutBoostTimer = Mathf.Max(_shortcutBoostTimer, duration);
            CurrentStamina = Mathf.Min(MaxStamina, CurrentStamina + 25f);
        }

        public void RefillStamina(float amount = 45f)
        {
            CurrentStamina = Mathf.Min(MaxStamina, CurrentStamina + amount);
        }

        public void ApplyObstacleStagger(float duration = 0.45f)
        {
            if (_staggerTimer > 0f) return;
            _staggerTimer = duration;
        }

        private void Update()
        {
            if (RaceManager.Instance != null && RaceManager.Instance.State != RaceState.Racing)
            {
                ApplyGravityOnly();
                AnimateCharacter(0f, false);
                return;
            }

            if (_shortcutBoostTimer > 0f) _shortcutBoostTimer -= Time.deltaTime;
            if (_staggerTimer > 0f) _staggerTimer -= Time.deltaTime;

            // 1. 입력 수집 (모바일 조이스틱 + PC 키보드)
            Vector2 input = Vector2.zero;
            if (MobileJoystick != null)
            {
                input += MobileJoystick.Direction;
            }
            input.x += Input.GetAxisRaw("Horizontal");
            input.y += Input.GetAxisRaw("Vertical");
            if (input.sqrMagnitude > 1f) input.Normalize();

            bool wantsDash = _mobileDashHeld || Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift);
            bool wantsJump = _mobileJumpQueued || Input.GetButtonDown("Jump");
            _mobileJumpQueued = false;

            // 2. 카메라 기준 이동 방향 계산
            Vector3 moveDir = Vector3.zero;
            if (input.sqrMagnitude > 0.01f)
            {
                Vector3 camForward = CameraTransform != null ? CameraTransform.forward : Vector3.forward;
                Vector3 camRight = CameraTransform != null ? CameraTransform.right : Vector3.right;
                camForward.y = 0f;
                camRight.y = 0f;
                camForward.Normalize();
                camRight.Normalize();
                moveDir = (camForward * input.y + camRight * input.x).normalized;
            }

            // 3. 스태미나 및 속도 계산
            bool moving = moveDir.sqrMagnitude > 0.01f;
            if (wantsDash && moving && CurrentStamina > 5f && _staggerTimer <= 0f)
            {
                IsDashing = true;
                CurrentStamina = Mathf.Max(0f, CurrentStamina - StaminaDrainPerSec * Time.deltaTime);
            }
            else
            {
                IsDashing = false;
                CurrentStamina = Mathf.Min(MaxStamina, CurrentStamina + StaminaRegenPerSec * Time.deltaTime);
            }

            float targetSpeed = BaseRunSpeed;
            if (IsDashing) targetSpeed *= DashSpeedMultiplier;
            if (_shortcutBoostTimer > 0f) targetSpeed *= ShortcutBoostMultiplier;
            if (_staggerTimer > 0f) targetSpeed *= 0.45f;

            Vector3 horizontalMove = moveDir * (moving ? targetSpeed : 0f);
            CurrentHorizontalSpeed = horizontalMove.magnitude;

            // 4. 캐릭터 회전
            if (moving)
            {
                Quaternion targetRot = Quaternion.LookRotation(moveDir, Vector3.up);
                transform.rotation = Quaternion.Slerp(transform.rotation, targetRot, RotationSmoothSpeed * Time.deltaTime);
            }

            // 5. 점프, 파쿠르 더블점프 & 벽차기 (코요테 타임 적용)
            if (_cc.isGrounded)
            {
                _coyoteTimer = 0.14f;
                _canDoubleJump = EnableDoubleJump;
                if (_velocity.y < 0f) _velocity.y = -2f;
            }
            else
            {
                _coyoteTimer -= Time.deltaTime;
            }

            if (wantsJump)
            {
                if (_coyoteTimer > 0f)
                {
                    _velocity.y = Mathf.Sqrt(JumpHeight * -2f * Gravity);
                    _coyoteTimer = 0f;
                }
                else if (_canDoubleJump)
                {
                    _velocity.y = Mathf.Sqrt(DoubleJumpHeight * -2f * Gravity);
                    _canDoubleJump = false;
                    CurrentStamina = Mathf.Max(0f, CurrentStamina - 8f);
                }
            }

            if (DashTrail != null)
            {
                DashTrail.emitting = IsDashing || IsShortcutBoosted;
            }

            _velocity.y += Gravity * Time.deltaTime;

            // 6. 이동 실행 (CharacterController가 벽 슬라이딩 자동 처리)
            Vector3 finalMove = (horizontalMove + new Vector3(0f, _velocity.y, 0f)) * Time.deltaTime;
            _cc.Move(finalMove);

            AnimateCharacter(CurrentHorizontalSpeed, !_cc.isGrounded);
        }

        private void ApplyGravityOnly()
        {
            if (_cc.isGrounded && _velocity.y < 0f) _velocity.y = -2f;
            _velocity.y += Gravity * Time.deltaTime;
            _cc.Move(new Vector3(0f, _velocity.y, 0f) * Time.deltaTime);
        }

        private void AnimateCharacter(float speed, bool inAir)
        {
            if (CharacterAnimator != null)
            {
                CharacterAnimator.SetFloat("Speed", speed);
                CharacterAnimator.SetBool("IsGrounded", !inAir);
                return;
            }

            // 프로시저럴 러너 애니메이션
            if (speed > 0.3f && !inAir)
            {
                _animCycle += Time.deltaTime * (speed * 1.45f);
                float swing = Mathf.Sin(_animCycle) * 42f;
                if (LeftLeg) LeftLeg.localRotation = Quaternion.Euler(swing, 0f, 0f);
                if (RightLeg) RightLeg.localRotation = Quaternion.Euler(-swing, 0f, 0f);
                if (LeftArm) LeftArm.localRotation = Quaternion.Euler(-swing * 0.85f, 0f, 0f);
                if (RightArm) RightArm.localRotation = Quaternion.Euler(swing * 0.85f, 0f, 0f);
                if (Torso) Torso.localRotation = Quaternion.Euler(IsDashing ? 16f : 8f, 0f, 0f);
            }
            else if (inAir)
            {
                if (LeftLeg) LeftLeg.localRotation = Quaternion.Euler(-28f, 0f, 0f);
                if (RightLeg) RightLeg.localRotation = Quaternion.Euler(22f, 0f, 0f);
                if (LeftArm) LeftArm.localRotation = Quaternion.Euler(-45f, 0f, 0f);
                if (RightArm) RightArm.localRotation = Quaternion.Euler(-45f, 0f, 0f);
            }
            else
            {
                if (LeftLeg) LeftLeg.localRotation = Quaternion.Slerp(LeftLeg.localRotation, Quaternion.identity, Time.deltaTime * 10f);
                if (RightLeg) RightLeg.localRotation = Quaternion.Slerp(RightLeg.localRotation, Quaternion.identity, Time.deltaTime * 10f);
                if (LeftArm) LeftArm.localRotation = Quaternion.Slerp(LeftArm.localRotation, Quaternion.identity, Time.deltaTime * 10f);
                if (RightArm) RightArm.localRotation = Quaternion.Slerp(RightArm.localRotation, Quaternion.identity, Time.deltaTime * 10f);
                if (Torso) Torso.localRotation = Quaternion.Slerp(Torso.localRotation, Quaternion.identity, Time.deltaTime * 10f);
            }
        }
    }
}
