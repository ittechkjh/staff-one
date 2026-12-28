using UnityEngine;

namespace SeoulAlleyRun
{
    /// <summary>
    /// 외부 에셋을 아직 임포트하지 않았을 때도 실사 질감(PBR Albedo + Normal Map)을
    /// 즉시 렌더링하는 서울 골목 프로시저럴 텍스처 생성기
    /// </summary>
    public static class SeoulTextureFactory
    {
        public static Material CreatePBRBrickMaterial(Color baseTint)
        {
            const int size = 256;
            Texture2D albedo = new Texture2D(size, size, TextureFormat.RGBA32, true);
            Texture2D normal = new Texture2D(size, size, TextureFormat.RGBA32, true, true);

            int brickH = 16;
            int brickW = 32;
            int mortar = 2;

            for (int y = 0; y < size; y++)
            {
                int row = y / brickH;
                int offsetX = (row % 2 == 0) ? 0 : brickW / 2;
                int ly = y % brickH;

                for (int x = 0; x < size; x++)
                {
                    int lx = (x + offsetX) % brickW;
                    bool isMortar = ly < mortar || lx < mortar;

                    float n = HashNoise(x, y);
                    if (isMortar)
                    {
                        Color mCol = new Color(0.58f, 0.56f, 0.53f) * (0.9f + n * 0.18f);
                        albedo.SetPixel(x, y, mCol);
                        normal.SetPixel(x, y, new Color(0.5f, 0.5f, 0.75f, 1f));
                    }
                    else
                    {
                        int bx = (x + offsetX) / brickW;
                        float brickVar = 0.82f + HashNoise(bx * 13, row * 29) * 0.32f;
                        Color bCol = baseTint * brickVar * (0.92f + n * 0.14f);
                        bCol.a = 1f;
                        albedo.SetPixel(x, y, bCol);

                        float nx = lx < mortar + 2 ? 0.35f : (lx > brickW - 2 ? 0.65f : 0.5f);
                        float ny = ly < mortar + 2 ? 0.35f : (ly > brickH - 2 ? 0.65f : 0.5f);
                        normal.SetPixel(x, y, new Color(nx, ny, 1f, 1f));
                    }
                }
            }

            albedo.Apply();
            normal.Apply();
            albedo.wrapMode = TextureWrapMode.Repeat;
            normal.wrapMode = TextureWrapMode.Repeat;

            Material mat = CreateURPLitMaterial(Color.white, 0.22f);
            SetMaterialTextures(mat, albedo, normal, new Vector2(2.5f, 3.5f));
            return mat;
        }

        public static Material CreatePBRConcreteMaterial()
        {
            const int size = 256;
            Texture2D albedo = new Texture2D(size, size, TextureFormat.RGBA32, true);
            Texture2D normal = new Texture2D(size, size, TextureFormat.RGBA32, true, true);

            for (int y = 0; y < size; y++)
            {
                bool seam = (y % 64 < 2);
                for (int x = 0; x < size; x++)
                {
                    float coarse = Mathf.PerlinNoise(x * 0.04f, y * 0.04f);
                    float fine = HashNoise(x, y);
                    float v = (seam ? 0.38f : 0.52f) + (coarse - 0.5f) * 0.16f + (fine - 0.5f) * 0.07f;
                    albedo.SetPixel(x, y, new Color(v, v * 0.99f, v * 0.96f, 1f));
                    normal.SetPixel(x, y, new Color(0.5f + (fine - 0.5f) * 0.12f, seam ? 0.35f : 0.5f, 1f, 1f));
                }
            }

            albedo.Apply();
            normal.Apply();
            albedo.wrapMode = TextureWrapMode.Repeat;
            normal.wrapMode = TextureWrapMode.Repeat;

            Material mat = CreateURPLitMaterial(Color.white, 0.16f);
            SetMaterialTextures(mat, albedo, normal, new Vector2(2f, 3f));
            return mat;
        }

        public static Material CreatePBRAsphaltMaterial()
        {
            const int size = 256;
            Texture2D albedo = new Texture2D(size, size, TextureFormat.RGBA32, true);
            Texture2D normal = new Texture2D(size, size, TextureFormat.RGBA32, true, true);

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float grain = HashNoise(x, y);
                    float patch = Mathf.PerlinNoise(x * 0.03f, y * 0.03f);
                    float v = 0.14f + grain * 0.09f + patch * 0.06f;
                    albedo.SetPixel(x, y, new Color(v, v * 1.02f, v * 1.08f, 1f));
                    normal.SetPixel(x, y, new Color(0.5f + (grain - 0.5f) * 0.25f, 0.5f + (patch - 0.5f) * 0.2f, 1f, 1f));
                }
            }

            albedo.Apply();
            normal.Apply();
            albedo.wrapMode = TextureWrapMode.Repeat;
            normal.wrapMode = TextureWrapMode.Repeat;

            Material mat = CreateURPLitMaterial(Color.white, 0.35f);
            SetMaterialTextures(mat, albedo, normal, new Vector2(18f, 28f));
            return mat;
        }

        public static Material CreateURPLitMaterial(Color color, float smoothness, bool emissive = false)
        {
            Shader shader = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
            Material m = new Material(shader);
            if (m.HasProperty("_BaseColor")) m.SetColor("_BaseColor", color);
            else m.color = color;

            if (m.HasProperty("_Smoothness")) m.SetFloat("_Smoothness", smoothness);
            if (emissive && m.HasProperty("_EmissionColor"))
            {
                m.EnableKeyword("_EMISSION");
                m.SetColor("_EmissionColor", color * 1.5f);
            }
            return m;
        }

        private static void SetMaterialTextures(Material mat, Texture2D albedo, Texture2D normal, Vector2 tiling)
        {
            if (mat.HasProperty("_BaseMap"))
            {
                mat.SetTexture("_BaseMap", albedo);
                mat.SetTextureScale("_BaseMap", tiling);
            }
            else
            {
                mat.mainTexture = albedo;
                mat.mainTextureScale = tiling;
            }

            if (mat.HasProperty("_BumpMap"))
            {
                mat.EnableKeyword("_NORMALMAP");
                mat.SetTexture("_BumpMap", normal);
                mat.SetTextureScale("_BumpMap", tiling);
                if (mat.HasProperty("_BumpScale")) mat.SetFloat("_BumpScale", 0.7f);
            }
        }

        private static float HashNoise(int x, int y)
        {
            int n = x * 374761393 + y * 668265263;
            n = (n ^ (n >> 13)) * 1274126177;
            return ((n ^ (n >> 16)) & 0x7fffffff) / (float)0x7fffffff;
        }
    }
}
