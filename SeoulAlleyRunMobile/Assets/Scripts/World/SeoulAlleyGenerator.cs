using System.Collections.Generic;
using UnityEngine;

namespace SeoulAlleyRun
{
    /// <summary>
    /// 서울 동네 골목길(을지로·익선동 / 북촌·가회동 / 연남동·홍대) 3D 프로시저럴 생성기
    /// - 메인 대로(넓지만 멂) vs 숨겨진 좁은 지름길 골목(좁고 장애물 있지만 빠름) 구조
    /// - 에셋 스토어 / Fab(Quixel) 실사 한국 건물·간판·소품 프리팹을 인스펙터에 넣으면 즉시 실사판으로 교체 가능
    /// </summary>
    public class SeoulAlleyGenerator : MonoBehaviour
    {
        [Header("Grid Layout")]
        public float CellSize = 8f;
        public int GridWidth = 11;
        public int GridLength = 18;

        [Header("Optional Photorealistic Prefab Overrides (Asset Store / Fab)")]
        [Tooltip("실사 한국 건물 프리팹을 등록하면 기본 빌딩 대신 자동 배치됩니다.")]
        public GameObject[] CustomBuildingPrefabs;
        [Tooltip("실사 골목 장애물 프리팹 (파란 의자, 박스, 화분 등)")]
        public GameObject[] CustomObstaclePrefabs;
        [Tooltip("실사 아스팔트/벽돌 PBR 머티리얼")]
        public Material CustomRoadMaterial;
        public Material CustomBrickMaterial;
        public Material CustomConcreteMaterial;

        public Vector3 StartWorldPosition { get; private set; }
        public Vector3 GoalWorldPosition { get; private set; }
        public Bounds WorldBounds { get; private set; }

        private Transform _worldRoot;
        private Material _matRoad;
        private Material _matShortcutFloor;
        private Material _matBrick;
        private Material _matConcrete;
        private Material _matWood;
        private Material _matBluePlastic;
        private Material _matMetal;
        private Material _matSignWarm;
        private Material _matCyanGlow;
        private Material _matGoldGlow;

        private readonly List<Vector3> _mainRouteWaypoints = new List<Vector3>();
        private readonly List<Vector3> _shortcutRouteWaypoints = new List<Vector3>();

        public void BuildCourse(SeoulCourseType course)
        {
            EnsureMaterials(course);

            if (_worldRoot != null)
            {
                if (Application.isPlaying) Destroy(_worldRoot.gameObject);
                else DestroyImmediate(_worldRoot.gameObject);
            }

            _worldRoot = new GameObject($"SeoulAlleyWorld_{course}").transform;
            _worldRoot.SetParent(transform, false);

            // 0 = Building, 1 = Main Road, 2 = Narrow Shortcut Alley, 3 = Start Plaza, 4 = Goal Plaza
            int[,] map = GenerateCourseGrid(course);

            float totalW = GridWidth * CellSize;
            float totalL = GridLength * CellSize;
            WorldBounds = new Bounds(new Vector3(totalW * 0.5f, 0f, totalL * 0.5f), new Vector3(totalW, 20f, totalL));

            // 1. 전체 지면 아스팔트 생성
            GameObject ground = GameObject.CreatePrimitive(PrimitiveType.Cube);
            ground.name = "Seoul_Asphalt_Ground";
            ground.transform.SetParent(_worldRoot, false);
            ground.transform.position = new Vector3(totalW * 0.5f - CellSize * 0.5f, -0.5f, totalL * 0.5f - CellSize * 0.5f);
            ground.transform.localScale = new Vector3(totalW + 16f, 1f, totalL + 16f);
            ground.GetComponent<Renderer>().sharedMaterial = _matRoad;

            System.Random rng = new System.Random((int)course * 777 + 42);

            for (int z = 0; z < GridLength; z++)
            {
                for (int x = 0; x < GridWidth; x++)
                {
                    Vector3 cellCenter = GridToWorld(x, z);
                    int tile = map[x, z];

                    if (tile == 0)
                    {
                        SpawnKoreanBuilding(cellCenter, rng, course);
                    }
                    else if (tile == 2)
                    {
                        SpawnShortcutAlleyDetails(cellCenter, rng);
                    }
                    else if (tile == 1)
                    {
                        SpawnMainRoadDetails(cellCenter, rng);
                    }
                    else if (tile == 3)
                    {
                        StartWorldPosition = cellCenter;
                        SpawnStartGate(cellCenter);
                    }
                    else if (tile == 4)
                    {
                        GoalWorldPosition = cellCenter;
                        SpawnGoalBeacon(cellCenter);
                    }
                }
            }

            // 외곽 경계벽 생성 (맵 이탈 방지)
            SpawnBoundaryWalls(totalW, totalL);
            BuildWaypoints(course);
        }

        public List<Vector3> GetRivalWaypoints(int rivalIndex)
        {
            // 라이벌 0: 지름길 적극 활용, 라이벌 1: 메인+지름길 혼합, 라이벌 2: 빠른 메인 주로
            if (rivalIndex % 3 == 0 && _shortcutRouteWaypoints.Count > 0)
                return new List<Vector3>(_shortcutRouteWaypoints);
            return new List<Vector3>(_mainRouteWaypoints);
        }

        private int[,] GenerateCourseGrid(SeoulCourseType course)
        {
            int[,] grid = new int[GridWidth, GridLength];

            // 기본은 전부 건물(0)
            for (int x = 0; x < GridWidth; x++)
                for (int z = 0; z < GridLength; z++)
                    grid[x, z] = 0;

            // 메인 큰길 (S자 우회 도로 — 넓지만 거리가 김)
            for (int z = 1; z <= 5; z++) grid[2, z] = 1;
            for (int x = 2; x <= 8; x++) grid[x, 5] = 1;
            for (int z = 5; z <= 11; z++) grid[8, z] = 1;
            for (int x = 2; x <= 8; x++) grid[x, 11] = 1;
            for (int z = 11; z <= 16; z++) grid[2, z] = 1;
            for (int x = 2; x <= 5; x++) grid[x, 16] = 1;

            // 숨겨진 서울 골목 지름길 (2) — 좁지만 직선 관통!
            if (course == SeoulCourseType.EuljiroIkseon)
            {
                // 중앙 관통 직선 지름길 2개
                for (int x = 3; x <= 5; x++) grid[x, 2] = 2;
                for (int z = 2; z <= 15; z++) grid[5, z] = 2;
                for (int x = 3; x <= 7; x++) grid[x, 8] = 2;
            }
            else if (course == SeoulCourseType.BukchonGahoe)
            {
                // 대각 계단식 지름길
                for (int x = 3; x <= 6; x++) grid[x, 3] = 2;
                for (int z = 3; z <= 9; z++) grid[6, z] = 2;
                for (int x = 4; x <= 6; x++) grid[x, 9] = 2;
                for (int z = 9; z <= 16; z++) grid[4, z] = 2;
            }
            else
            {
                // 연남동 미로 다중 지름길
                for (int z = 2; z <= 15; z++) grid[4, z] = 2;
                for (int z = 5; z <= 14; z++) grid[6, z] = 2;
                for (int x = 4; x <= 6; x++) grid[x, 7] = 2;
                for (int x = 4; x <= 6; x++) grid[x, 13] = 2;
            }

            // 출발 광장 (3) & 골인 광장 (4)
            grid[2, 1] = 3;
            grid[1, 1] = 1;
            grid[3, 1] = 1;

            grid[5, 16] = 4;
            grid[4, 16] = 1;
            grid[6, 16] = 1;

            return grid;
        }

        private void BuildWaypoints(SeoulCourseType course)
        {
            _mainRouteWaypoints.Clear();
            _shortcutRouteWaypoints.Clear();

            // 메인 우회 경로
            _mainRouteWaypoints.Add(GridToWorld(2, 5));
            _mainRouteWaypoints.Add(GridToWorld(8, 5));
            _mainRouteWaypoints.Add(GridToWorld(8, 11));
            _mainRouteWaypoints.Add(GridToWorld(2, 11));
            _mainRouteWaypoints.Add(GridToWorld(2, 16));
            _mainRouteWaypoints.Add(GoalWorldPosition);

            // 지름길 공략 경로
            if (course == SeoulCourseType.EuljiroIkseon)
            {
                _shortcutRouteWaypoints.Add(GridToWorld(2, 2));
                _shortcutRouteWaypoints.Add(GridToWorld(5, 2));
                _shortcutRouteWaypoints.Add(GridToWorld(5, 9));
                _shortcutRouteWaypoints.Add(GridToWorld(5, 15));
                _shortcutRouteWaypoints.Add(GoalWorldPosition);
            }
            else if (course == SeoulCourseType.BukchonGahoe)
            {
                _shortcutRouteWaypoints.Add(GridToWorld(2, 3));
                _shortcutRouteWaypoints.Add(GridToWorld(6, 3));
                _shortcutRouteWaypoints.Add(GridToWorld(6, 9));
                _shortcutRouteWaypoints.Add(GridToWorld(4, 9));
                _shortcutRouteWaypoints.Add(GridToWorld(4, 16));
                _shortcutRouteWaypoints.Add(GoalWorldPosition);
            }
            else
            {
                _shortcutRouteWaypoints.Add(GridToWorld(2, 2));
                _shortcutRouteWaypoints.Add(GridToWorld(4, 2));
                _shortcutRouteWaypoints.Add(GridToWorld(4, 15));
                _shortcutRouteWaypoints.Add(GoalWorldPosition);
            }
        }

        private void SpawnKoreanBuilding(Vector3 center, System.Random rng, SeoulCourseType course)
        {
            if (CustomBuildingPrefabs != null && CustomBuildingPrefabs.Length > 0)
            {
                GameObject prefab = CustomBuildingPrefabs[rng.Next(CustomBuildingPrefabs.Length)];
                if (prefab != null)
                {
                    Instantiate(prefab, center, Quaternion.Euler(0f, rng.Next(4) * 90f, 0f), _worldRoot);
                    return;
                }
            }

            float height = course == SeoulCourseType.BukchonGahoe
                ? Mathf.Lerp(5.5f, 9.5f, (float)rng.NextDouble())
                : Mathf.Lerp(8.5f, 16.5f, (float)rng.NextDouble());

            float footprint = CellSize * 0.94f;

            GameObject bld = GameObject.CreatePrimitive(PrimitiveType.Cube);
            bld.name = "KoreanAlleyBuilding";
            bld.transform.SetParent(_worldRoot, false);
            bld.transform.position = new Vector3(center.x, height * 0.5f, center.z);
            bld.transform.localScale = new Vector3(footprint, height, footprint);
            bld.GetComponent<Renderer>().sharedMaterial = (rng.NextDouble() > 0.45) ? _matBrick : _matConcrete;

            // 1층 상가 간판 (사진관 / 전자오락실 / 분식 느낌)
            if (rng.NextDouble() > 0.35)
            {
                GameObject sign = GameObject.CreatePrimitive(PrimitiveType.Cube);
                sign.name = "KoreanShopSign";
                sign.transform.SetParent(bld.transform, false);
                sign.transform.localPosition = new Vector3(0f, -0.5f + (3.2f / height), 0.52f);
                sign.transform.localScale = new Vector3(0.65f, 0.95f / height, 0.06f);
                sign.GetComponent<Renderer>().sharedMaterial = _matSignWarm;
                DestroyImmediateIfExists(sign.GetComponent<Collider>());
            }

            // 한국 골목 시그니처: 2층 에어컨 실외기
            if (rng.NextDouble() > 0.4)
            {
                GameObject ac = GameObject.CreatePrimitive(PrimitiveType.Cube);
                ac.name = "AC_OutdoorUnit";
                ac.transform.SetParent(bld.transform, false);
                ac.transform.localPosition = new Vector3(0.32f, -0.5f + (4.8f / height), 0.53f);
                ac.transform.localScale = new Vector3(0.14f, 0.75f / height, 0.08f);
                ac.GetComponent<Renderer>().sharedMaterial = _matMetal;
                DestroyImmediateIfExists(ac.GetComponent<Collider>());
            }
        }

        private void SpawnShortcutAlleyDetails(Vector3 center, System.Random rng)
        {
            // 지름길 바닥 표시판 (시안색 네온 포인트)
            GameObject pad = GameObject.CreatePrimitive(PrimitiveType.Cube);
            pad.name = "ShortcutFloorStrip";
            pad.transform.SetParent(_worldRoot, false);
            pad.transform.position = new Vector3(center.x, 0.02f, center.z);
            pad.transform.localScale = new Vector3(CellSize * 0.52f, 0.04f, CellSize * 0.96f);
            pad.GetComponent<Renderer>().sharedMaterial = _matShortcutFloor;
            DestroyImmediateIfExists(pad.GetComponent<Collider>());

            // 지름길 부스트 아치 (일부 타일에 배치)
            if (rng.NextDouble() > 0.62)
            {
                GameObject arch = new GameObject("ShortcutBoostArch");
                arch.transform.SetParent(_worldRoot, false);
                arch.transform.position = center;

                var box = arch.AddComponent<BoxCollider>();
                box.isTrigger = true;
                box.size = new Vector3(CellSize * 0.65f, 3.5f, 1.5f);
                box.center = new Vector3(0f, 1.75f, 0f);
                arch.AddComponent<ShortcutZoneTrigger>();

                CreateArchPillar(arch.transform, new Vector3(-2.3f, 2f, 0f), new Vector3(0.25f, 4f, 0.25f), _matCyanGlow);
                CreateArchPillar(arch.transform, new Vector3(2.3f, 2f, 0f), new Vector3(0.25f, 4f, 0.25f), _matCyanGlow);
                CreateArchPillar(arch.transform, new Vector3(0f, 4f, 0f), new Vector3(4.9f, 0.35f, 0.3f), _matCyanGlow);
            }

            // 점프해서 넘을 수 있는 한국 골목 장애물 (파란 플라스틱 의자 / 택배 박스)
            if (rng.NextDouble() > 0.65)
            {
                SpawnObstacle(center + new Vector3((float)(rng.NextDouble() - 0.5) * 2.2f, 0f, 0f), rng);
            }

            // 공중 전선 (골목 분위기 극대화)
            if (rng.NextDouble() > 0.5)
            {
                GameObject wire = GameObject.CreatePrimitive(PrimitiveType.Cube);
                wire.name = "OverheadPowerLine";
                wire.transform.SetParent(_worldRoot, false);
                wire.transform.position = new Vector3(center.x, 5.4f, center.z);
                wire.transform.localScale = new Vector3(CellSize * 1.1f, 0.05f, 0.05f);
                wire.GetComponent<Renderer>().sharedMaterial = _matMetal;
                DestroyImmediateIfExists(wire.GetComponent<Collider>());
            }
        }

        private void SpawnMainRoadDetails(Vector3 center, System.Random rng)
        {
            if (rng.NextDouble() > 0.78)
            {
                SpawnStaminaPickup(center + new Vector3(0f, 0.9f, 0f));
            }
        }

        private void SpawnObstacle(Vector3 pos, System.Random rng)
        {
            GameObject obs;
            if (CustomObstaclePrefabs != null && CustomObstaclePrefabs.Length > 0)
            {
                obs = Instantiate(CustomObstaclePrefabs[rng.Next(CustomObstaclePrefabs.Length)], pos, Quaternion.identity, _worldRoot);
            }
            else
            {
                obs = GameObject.CreatePrimitive(PrimitiveType.Cube);
                obs.name = "AlleyBlueStoolObstacle";
                obs.transform.SetParent(_worldRoot, false);
                obs.transform.position = pos + new Vector3(0f, 0.42f, 0f);
                obs.transform.localScale = new Vector3(1.1f, 0.84f, 1.1f);
                obs.GetComponent<Renderer>().sharedMaterial = (rng.NextDouble() > 0.5) ? _matBluePlastic : _matWood;
            }

            var trigger = obs.AddComponent<BoxCollider>();
            trigger.isTrigger = true;
            trigger.size = new Vector3(1.15f, 1.05f, 1.15f);
            obs.AddComponent<ObstacleHazard>();
        }

        private void SpawnStaminaPickup(Vector3 pos)
        {
            GameObject drink = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            drink.name = "StaminaEnergyDrink";
            drink.transform.SetParent(_worldRoot, false);
            drink.transform.position = pos;
            drink.transform.localScale = new Vector3(0.45f, 0.55f, 0.45f);
            drink.GetComponent<Renderer>().sharedMaterial = _matGoldGlow;
            drink.GetComponent<Collider>().isTrigger = true;
            drink.AddComponent<StaminaPickup>();
        }

        private void SpawnStartGate(Vector3 pos)
        {
            GameObject gate = new GameObject("StartLineGate");
            gate.transform.SetParent(_worldRoot, false);
            gate.transform.position = pos;
            CreateArchPillar(gate.transform, new Vector3(-3.2f, 2.2f, 0f), new Vector3(0.35f, 4.4f, 0.35f), _matSignWarm);
            CreateArchPillar(gate.transform, new Vector3(3.2f, 2.2f, 0f), new Vector3(0.35f, 4.4f, 0.35f), _matSignWarm);
            CreateArchPillar(gate.transform, new Vector3(0f, 4.4f, 0f), new Vector3(6.8f, 0.5f, 0.4f), _matSignWarm);
        }

        private void SpawnGoalBeacon(Vector3 pos)
        {
            GameObject goal = new GameObject("GoalFinishBeacon");
            goal.transform.SetParent(_worldRoot, false);
            goal.transform.position = pos;

            var trigger = goal.AddComponent<BoxCollider>();
            trigger.isTrigger = true;
            trigger.size = new Vector3(CellSize * 0.9f, 5f, CellSize * 0.9f);
            trigger.center = new Vector3(0f, 2.5f, 0f);
            goal.AddComponent<GoalFinishTrigger>();

            // 하늘까지 솟은 골인 빛기둥
            GameObject beam = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            beam.name = "GoalSkyBeam";
            beam.transform.SetParent(goal.transform, false);
            beam.transform.localPosition = new Vector3(0f, 18f, 0f);
            beam.transform.localScale = new Vector3(2.2f, 18f, 2.2f);
            beam.GetComponent<Renderer>().sharedMaterial = _matGoldGlow;
            DestroyImmediateIfExists(beam.GetComponent<Collider>());
        }

        private void SpawnBoundaryWalls(float totalW, float totalL)
        {
            float halfW = totalW * 0.5f - CellSize * 0.5f;
            float halfL = totalL * 0.5f - CellSize * 0.5f;
            CreateInvisibleWall(new Vector3(halfW, 5f, -CellSize * 0.5f), new Vector3(totalW + 4f, 10f, 1f));
            CreateInvisibleWall(new Vector3(halfW, 5f, totalL - CellSize * 0.5f), new Vector3(totalW + 4f, 10f, 1f));
            CreateInvisibleWall(new Vector3(-CellSize * 0.5f, 5f, halfL), new Vector3(1f, 10f, totalL + 4f));
            CreateInvisibleWall(new Vector3(totalW - CellSize * 0.5f, 5f, halfL), new Vector3(1f, 10f, totalL + 4f));
        }

        private void CreateInvisibleWall(Vector3 pos, Vector3 scale)
        {
            GameObject wall = new GameObject("BoundaryWall");
            wall.transform.SetParent(_worldRoot, false);
            wall.transform.position = pos;
            var bc = wall.AddComponent<BoxCollider>();
            bc.size = scale;
        }

        private void CreateArchPillar(Transform parent, Vector3 localPos, Vector3 scale, Material mat)
        {
            GameObject p = GameObject.CreatePrimitive(PrimitiveType.Cube);
            p.transform.SetParent(parent, false);
            p.transform.localPosition = localPos;
            p.transform.localScale = scale;
            p.GetComponent<Renderer>().sharedMaterial = mat;
            DestroyImmediateIfExists(p.GetComponent<Collider>());
        }

        private Vector3 GridToWorld(int x, int z) => new Vector3(x * CellSize, 0f, z * CellSize);

        private void EnsureMaterials(SeoulCourseType course)
        {
            _matRoad = CustomRoadMaterial != null ? CustomRoadMaterial : SeoulTextureFactory.CreatePBRAsphaltMaterial();
            _matShortcutFloor = SeoulTextureFactory.CreateURPLitMaterial(new Color(0.11f, 0.28f, 0.34f), 0.45f);

            Color brickTint = course == SeoulCourseType.BukchonGahoe
                ? new Color(0.52f, 0.38f, 0.28f)
                : new Color(0.62f, 0.26f, 0.20f);
            _matBrick = CustomBrickMaterial != null ? CustomBrickMaterial : SeoulTextureFactory.CreatePBRBrickMaterial(brickTint);
            _matConcrete = CustomConcreteMaterial != null ? CustomConcreteMaterial : SeoulTextureFactory.CreatePBRConcreteMaterial();
            _matWood = SeoulTextureFactory.CreateURPLitMaterial(new Color(0.54f, 0.35f, 0.18f), 0.25f);
            _matBluePlastic = SeoulTextureFactory.CreateURPLitMaterial(new Color(0.12f, 0.46f, 0.88f), 0.55f);
            _matMetal = SeoulTextureFactory.CreateURPLitMaterial(new Color(0.28f, 0.30f, 0.33f), 0.6f);
            _matSignWarm = SeoulTextureFactory.CreateURPLitMaterial(new Color(0.95f, 0.56f, 0.15f), 0.5f, true);
            _matCyanGlow = SeoulTextureFactory.CreateURPLitMaterial(new Color(0.10f, 0.90f, 1.0f), 0.7f, true);
            _matGoldGlow = SeoulTextureFactory.CreateURPLitMaterial(new Color(1.0f, 0.80f, 0.15f), 0.8f, true);
        }

        private static Material CreateMat(Color color, float smoothness, bool emissive = false)
        {
            Shader shader = Shader.Find("Universal Render Pipeline/Lit");
            if (shader == null) shader = Shader.Find("Standard");

            Material m = new Material(shader);
            if (m.HasProperty("_BaseColor")) m.SetColor("_BaseColor", color);
            else m.color = color;

            if (m.HasProperty("_Smoothness")) m.SetFloat("_Smoothness", smoothness);
            if (emissive && m.HasProperty("_EmissionColor"))
            {
                m.EnableKeyword("_EMISSION");
                m.SetColor("_EmissionColor", color * 1.4f);
            }
            return m;
        }

        private static void DestroyImmediateIfExists(Object obj)
        {
            if (obj == null) return;
            if (Application.isPlaying) Destroy(obj);
            else DestroyImmediate(obj);
        }
    }
}
