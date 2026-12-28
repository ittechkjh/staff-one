/**
 * Procedural Realistic Korean Alley Textures (Canvas2D -> THREE.CanvasTexture)
 * Generates weathered Korean red brick, concrete walls, cracked alley asphalt,
 * wooden shopfronts, and authentic Korean signboards (사진관, 전자오락실, 분식, 세탁소, 슈퍼).
 */

window.AlleyTextures = (function () {
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function createBrickWallTexture(baseColor = '#8c4a38', mortarColor = '#5c4b43') {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = mortarColor;
    ctx.fillRect(0, 0, 256, 256);

    const rows = 12;
    const cols = 6;
    const bh = 256 / rows;
    const bw = 256 / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw / 2);
      for (let col = -1; col <= cols; col++) {
        const shade = (Math.random() - 0.5) * 24;
        ctx.fillStyle = shiftColor(baseColor, shade);
        ctx.fillRect(col * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }
    // Weathering grime gradient at bottom
    const grad = ctx.createLinearGradient(0, 140, 0, 256);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(18,16,14,0.45)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 140, 256, 116);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createConcreteWallTexture(base = '#948e84') {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle plaster noise & vertical rain streaks
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const a = Math.random() * 0.08;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(20,18,15,${a})`;
      ctx.fillRect(x, y, 3, 3);
    }
    // Windows (2nd floor Korean aluminum sash windows)
    const drawWin = (x, y, w, h) => {
      ctx.fillStyle = '#26323d';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.strokeRect(x, y, w, h);
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w / 2, y + h);
      ctx.stroke();
      // Warm interior glow reflection
      ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
      ctx.fillRect(x + 4, y + 4, w / 2 - 6, h - 8);
    };
    drawWin(34, 38, 76, 66);
    drawWin(146, 38, 76, 66);

    // Ground floor dark wooden/metal storefront door
    ctx.fillStyle = '#2d241e';
    ctx.fillRect(24, 152, 92, 104);
    ctx.strokeStyle = '#785a40';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 152, 92, 104);
    ctx.fillStyle = 'rgba(255, 220, 150, 0.35)';
    ctx.fillRect(34, 162, 32, 54);
    ctx.fillRect(74, 162, 32, 54);

    // Concrete horizontal ledge
    ctx.fillStyle = '#6b665e';
    ctx.fillRect(0, 128, 256, 12);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createAsphaltTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#474a50';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 2500; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const g = 55 + Math.floor(Math.random() * 42);
      ctx.fillStyle = `rgb(${g},${g},${g + 3})`;
      ctx.fillRect(x, y, 2, 2);
    }
    // Concrete sidewalk seams / cracks
    ctx.strokeStyle = 'rgba(25,25,28,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 36);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createKoreanSignTexture(text, bg = '#fff7ed', fg = '#c2410c', sub = '') {
    const c = makeCanvas(256, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 112);

    ctx.fillStyle = fg;
    ctx.font = '900 44px Pretendard, Malgun Gothic, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, sub ? 52 : 64);

    if (sub) {
      ctx.font = '700 20px Pretendard, Malgun Gothic, sans-serif';
      ctx.fillText(sub, 128, 96);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function shiftColor(hex, delta) {
    const num = parseInt(hex.replace('#', ''), 16);
    const r = Math.min(255, Math.max(0, (num >> 16) + delta));
    const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + delta));
    const b = Math.min(255, Math.max(0, (num & 0xff) + delta));
    return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
  }

  return {
    createBrickWallTexture,
    createConcreteWallTexture,
    createAsphaltTexture,
    createKoreanSignTexture
  };
})();
