// Geometría de la vista: lo que se ve en pantalla es exactamente lo que se analiza.
// Sin DOM. Cámara en vivo: cover. Video subido: contain.

export const FOV_DEG = 64;
export const FOV_HALF = FOV_DEG / 2 * Math.PI / 180;
export const BALL_DIAMETER_M = 0.04267;
export const ANALYSIS_LONG = 640;
export const ANALYSIS_LONG_SLOW = 480;

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// vw, vh: tamaño del video. boxW, boxH: caja en pantalla. fit: 'cover' | 'contain'.
export function createView({ vw, vh, boxW, boxH, fit = 'cover', mirror = false, longSide = ANALYSIS_LONG }) {
  vw = Math.max(1, vw);
  vh = Math.max(1, vh);
  boxW = Math.max(1, boxW);
  boxH = Math.max(1, boxH);
  longSide = Math.max(32, longSide);
  const contain = fit === 'contain';
  const scale = contain ? Math.min(boxW / vw, boxH / vh) : Math.max(boxW / vw, boxH / vh);

  let src;
  if (contain) src = { x: 0, y: 0, w: vw, h: vh };
  else {
    const visW = Math.min(vw, boxW / scale);
    const visH = Math.min(vh, boxH / scale);
    src = { x: (vw - visW) / 2, y: (vh - visH) / 2, w: visW, h: visH };
  }

  const srcLong = Math.max(src.w, src.h);
  const k = Math.min(1, longSide / srcLong);
  const aw = Math.max(1, Math.round(src.w * k));
  const ah = Math.max(1, Math.round(src.h * k));

  // Dónde cae el video (o el recorte visible) dentro de la caja.
  const drawW = contain ? vw * scale : boxW;
  const drawH = contain ? vh * scale : boxH;
  const originX = contain ? (boxW - drawW) / 2 : 0;
  const originY = contain ? (boxH - drawH) / 2 : 0;

  function videoFromAnalysis(p) {
    let x = src.x + (p.x / aw) * src.w;
    const y = src.y + (p.y / ah) * src.h;
    if (mirror) x = vw - x;
    return { x, y };
  }
  function analysisFromVideo(p) {
    let x = p.x;
    if (mirror) x = vw - x;
    return { x: (x - src.x) / src.w * aw, y: (p.y - src.y) / src.h * ah };
  }
  function screenFromVideo(p) {
    let x = p.x;
    if (mirror) x = vw - x;
    if (contain) return { x: originX + x * scale, y: originY + p.y * scale };
    return { x: (x - src.x) / src.w * boxW, y: (p.y - src.y) / src.h * boxH };
  }
  function videoFromScreen(p) {
    let x, y;
    if (contain) {
      x = (p.x - originX) / scale;
      y = (p.y - originY) / scale;
    } else {
      x = src.x + p.x / boxW * src.w;
      y = src.y + p.y / boxH * src.h;
    }
    if (mirror) x = vw - x;
    return { x, y };
  }

  return {
    src,
    aw,
    ah,
    scale,
    fit: contain ? 'contain' : 'cover',
    mirror: !!mirror,
    boxW,
    boxH,
    vw,
    vh,
    originX,
    originY,
    drawW,
    drawH,
    toScreen(p) { return screenFromVideo(videoFromAnalysis(p)); },
    toAnalysis(p) { return analysisFromVideo(videoFromScreen(p)); },
    toVideo: videoFromAnalysis,
    fromVideo: analysisFromVideo,
    // 64° se aplican al lado largo del video original; luego se pasa a píxeles de análisis.
    pxPerMeter(dist) {
      const meters = 2 * clamp(dist || 2, 0.5, 6) * Math.tan(FOV_HALF);
      const long = Math.max(vw, vh);
      return (long / meters) * (aw / src.w);
    },
    expectedBallPx(dist) { return BALL_DIAMETER_M * this.pxPerMeter(dist); }
  };
}

export function clampAim(aim) {
  if (!aim || typeof aim !== 'object') return { ...DEFAULT_AIM };
  const x = Number(aim.x);
  const y = Number(aim.y);
  return {
    x: Number.isFinite(x) ? clamp(x, 0.08, 0.92) : DEFAULT_AIM.x,
    y: Number.isFinite(y) ? clamp(y, 0.08, 0.92) : DEFAULT_AIM.y
  };
}

export const DEFAULT_AIM = { x: 0.5, y: 0.78 };
