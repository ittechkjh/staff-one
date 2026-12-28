using UnityEngine;
using UnityEngine.EventSystems;

namespace SeoulAlleyRun
{
    /// <summary>
    /// 모바일 터치 화면용 가상 조이스틱 (좌측 하단)
    /// </summary>
    public class VirtualJoystick : MonoBehaviour, IPointerDownHandler, IDragHandler, IPointerUpHandler
    {
        public RectTransform Background;
        public RectTransform Handle;
        public float HandleRange = 1f;
        public float DeadZone = 0.08f;

        public Vector2 Direction { get; private set; }

        private Canvas _canvas;
        private Camera _uiCamera;

        private void Awake()
        {
            _canvas = GetComponentInParent<Canvas>();
            if (Background == null) Background = GetComponent<RectTransform>();
            if (_canvas != null && _canvas.renderMode == RenderMode.ScreenSpaceCamera)
            {
                _uiCamera = _canvas.worldCamera;
            }
        }

        public void OnPointerDown(PointerEventData eventData)
        {
            OnDrag(eventData);
        }

        public void OnDrag(PointerEventData eventData)
        {
            if (Background == null) return;

            Vector2 localPoint;
            if (!RectTransformUtility.ScreenPointToLocalPointInRectangle(Background, eventData.position, _uiCamera, out localPoint))
            {
                return;
            }

            Vector2 radius = Background.sizeDelta * 0.5f;
            if (radius.x <= 0.01f || radius.y <= 0.01f) return;

            Vector2 normalized = new Vector2(localPoint.x / radius.x, localPoint.y / radius.y);
            if (normalized.magnitude > 1f) normalized.Normalize();

            Direction = normalized.magnitude < DeadZone ? Vector2.zero : normalized;

            if (Handle != null)
            {
                Handle.anchoredPosition = Direction * radius * HandleRange;
            }
        }

        public void OnPointerUp(PointerEventData eventData)
        {
            Direction = Vector2.zero;
            if (Handle != null) Handle.anchoredPosition = Vector2.zero;
        }
    }
}
