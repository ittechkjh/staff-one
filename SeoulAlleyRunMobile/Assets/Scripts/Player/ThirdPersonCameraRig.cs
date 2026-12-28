using UnityEngine;

namespace SeoulAlleyRun
{
    /// <summary>
    /// 좁은 한국 골목길에서도 벽에 가리지 않는 3인칭 다이내믹 카메라 리그
    /// - 대시/지름길 가속 시 시야각(FOV) 확장 (도깨비풍 속도감)
    /// - SphereCast 벽 충돌 방지 (골목 벽 뚫림 방지)
    /// - 화면 우측 터치 드래그 / 마우스 우클릭 드래그로 카메라 각도 조절
    /// </summary>
    public class ThirdPersonCameraRig : MonoBehaviour
    {
        [Header("Target")]
        public Transform Target;
        public AlleyRunnerController PlayerController;
        public Vector3 PivotOffset = new Vector3(0f, 1.85f, 0f);

        [Header("Distance & Angles")]
        public float DefaultDistance = 5.4f;
        public float MinDistance = 1.6f;
        public float Pitch = 18f;
        public float MinPitch = 5f;
        public float MaxPitch = 45f;
        public float Yaw = 0f;
        public float TouchSensitivity = 0.22f;
        public float PositionSmooth = 12f;

        [Header("Dynamic Speed FOV")]
        public float BaseFOV = 62f;
        public float DashFOV = 74f;
        public float FovLerpSpeed = 6f;

        [Header("Collision")]
        public LayerMask CollisionMask = ~0;
        public float CollisionRadius = 0.28f;

        private Camera _cam;

        private void Awake()
        {
            _cam = GetComponent<Camera>();
            if (_cam == null) _cam = Camera.main;
        }

        private void LateUpdate()
        {
            if (Target == null) return;

            HandleCameraOrbitInput();

            Quaternion rot = Quaternion.Euler(Pitch, Yaw, 0f);
            Vector3 pivot = Target.position + PivotOffset;
            Vector3 desiredPos = pivot - (rot * Vector3.forward) * DefaultDistance;

            // 좁은 골목길 벽 충돌 보정
            Vector3 dir = desiredPos - pivot;
            float dist = dir.magnitude;
            if (dist > 0.01f)
            {
                if (Physics.SphereCast(pivot, CollisionRadius, dir.normalized, out RaycastHit hit, dist, CollisionMask, QueryTriggerInteraction.Ignore))
                {
                    if (hit.transform != Target && !hit.transform.IsChildOf(Target))
                    {
                        float safeDist = Mathf.Max(MinDistance, hit.distance - 0.15f);
                        desiredPos = pivot + dir.normalized * safeDist;
                    }
                }
            }

            transform.position = Vector3.Lerp(transform.position, desiredPos, PositionSmooth * Time.deltaTime);
            transform.LookAt(pivot + Vector3.up * 0.2f);

            // 대시 / 지름길 가속 시 다이내믹 FOV
            if (_cam != null && PlayerController != null)
            {
                float targetFov = (PlayerController.IsDashing || PlayerController.IsShortcutBoosted) ? DashFOV : BaseFOV;
                _cam.fieldOfView = Mathf.Lerp(_cam.fieldOfView, targetFov, FovLerpSpeed * Time.deltaTime);
            }
        }

        private void HandleCameraOrbitInput()
        {
            // PC 에디터 테스트: 마우스 우클릭 드래그
            if (Input.GetMouseButton(1))
            {
                Yaw += Input.GetAxis("Mouse X") * 3.5f;
                Pitch = Mathf.Clamp(Pitch - Input.GetAxis("Mouse Y") * 2.5f, MinPitch, MaxPitch);
            }

            // 모바일: 화면 우측 절반 터치 드래그로 시점 회전
            for (int i = 0; i < Input.touchCount; i++)
            {
                Touch t = Input.GetTouch(i);
                if (t.position.x > Screen.width * 0.45f && t.phase == TouchPhase.Moved)
                {
                    Yaw += t.deltaPosition.x * TouchSensitivity;
                    Pitch = Mathf.Clamp(Pitch - t.deltaPosition.y * TouchSensitivity * 0.7f, MinPitch, MaxPitch);
                }
            }
        }
    }
}
