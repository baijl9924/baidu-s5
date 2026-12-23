(function (global) {
  'use strict';

  const Caotai = global.Caotai || (global.Caotai = {});

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerpColor(c1, c2, t) {
    const k = clamp(t, 0, 1);
    const r = Math.round(lerp(c1[0], c2[0], k));
    const g = Math.round(lerp(c1[1], c2[1], k));
    const b = Math.round(lerp(c1[2], c2[2], k));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function seededRand(seed) {
    const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  // Altitude sky keyframes: [meters, topRGB, bottomRGB]
  const SKY_STAGES = [
    { m: 0,  top: [234, 223, 202], bot: [224, 202, 169] }, // 0-20m Morning courtyard
    { m: 22, top: [226, 174, 123], bot: [210, 135, 110] }, // 20-50m Sunset rooftop
    { m: 54, top: [84,  106, 140], bot: [141, 138, 163] }, // 50-85m Urban twilight
    { m: 88, top: [28,  43,  70],  bot: [54,  78,  112] }, // 85m+ Stratosphere
  ];

  function sampleSkyColors(meters) {
    if (meters <= SKY_STAGES[0].m) {
      return {
        top: lerpColor(SKY_STAGES[0].top, SKY_STAGES[0].top, 0),
        bot: lerpColor(SKY_STAGES[0].bot, SKY_STAGES[0].bot, 0),
      };
    }
    for (let i = 0; i < SKY_STAGES.length - 1; i++) {
      const a = SKY_STAGES[i];
      const b = SKY_STAGES[i + 1];
      if (meters <= b.m) {
        const t = (meters - a.m) / (b.m - a.m);
        return {
          top: lerpColor(a.top, b.top, t),
          bot: lerpColor(a.bot, b.bot, t),
        };
      }
    }
    const last = SKY_STAGES[SKY_STAGES.length - 1];
    return {
      top: lerpColor(last.top, last.top, 0),
      bot: lerpColor(last.bot, last.bot, 0),
    };
  }

  function createRenderer(canvas) {
    const ctx = canvas.getContext('2d', { alpha: false });
    const view = {
      left: 0,
      top: 0,
      cssW: 390,
      cssH: 844,
      dpr: 1,
      scale: 1,
      originX: 195,
      playTop: 58,
      playBottom: 684,
      groundScreenY: 670,
      playH: 626,
      isDesktop: false,
      isLandscapePhone: false,
      isWide: false,
      worldSpanY: 580,
      craneAnchorWorldY: 360,
    };

    // ======================== 1. Seamless Cold-Press Watercolor Paper & Cached Sky ========================
    let paperPattern = null;
    const skyCacheCanvas = document.createElement('canvas');
    const skyCacheCtx = skyCacheCanvas.getContext('2d', { alpha: false });
    let skyCacheW = 0;
    let skyCacheH = 0;
    let skyCacheAlt = -999;

    function bakePaperPattern() {
      const tile = document.createElement('canvas');
      tile.width = 256;
      tile.height = 256;
      const pctx = tile.getContext('2d');
      pctx.fillStyle = '#F2E9D8';
      pctx.fillRect(0, 0, 256, 256);

      // Toroidal wrapping ensures 100% seamless watercolor wash with zero tiling seams
      for (let i = 0; i < 160; i++) {
        const x = seededRand(i * 3.1) * 256;
        const y = seededRand(i * 7.3) * 256;
        const r = 8 + seededRand(i * 11.7) * 24;
        pctx.fillStyle = i % 2 === 0 ? 'rgba(166, 142, 108, 0.08)' : 'rgba(255, 252, 245, 0.12)';
        for (let ox = -256; ox <= 256; ox += 256) {
          for (let oy = -256; oy <= 256; oy += 256) {
            if (x + ox + r < 0 || x + ox - r > 256 || y + oy + r < 0 || y + oy - r > 256) continue;
            pctx.beginPath();
            pctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
            pctx.fill();
          }
        }
      }
      pctx.lineWidth = 0.8;
      for (let i = 0; i < 380; i++) {
        const x = seededRand(i * 5.9 + 10) * 256;
        const y = seededRand(i * 9.7 + 20) * 256;
        const a = seededRand(i * 13.3) * Math.PI * 2;
        const len = 2 + seededRand(i * 17.1) * 3.5;
        pctx.strokeStyle = i % 3 === 0 ? 'rgba(118, 96, 70, 0.14)' : 'rgba(255, 250, 240, 0.20)';
        pctx.beginPath();
        pctx.moveTo(x, y);
        pctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
        pctx.stroke();
      }
      paperPattern = skyCacheCtx.createPattern(tile, 'repeat');
    }

    function ensureSkyCache(bufW, bufH, dpr, altMeters) {
      if (skyCacheW === bufW && skyCacheH === bufH && Math.abs(altMeters - skyCacheAlt) < 0.7) {
        return;
      }
      skyCacheW = bufW;
      skyCacheH = bufH;
      skyCacheAlt = altMeters;
      if (skyCacheCanvas.width !== bufW || skyCacheCanvas.height !== bufH) {
        skyCacheCanvas.width = bufW;
        skyCacheCanvas.height = bufH;
      }
      const w = bufW / dpr;
      const h = bufH / dpr;
      skyCacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sky = sampleSkyColors(altMeters);
      const grad = skyCacheCtx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, sky.top);
      grad.addColorStop(1, sky.bot);
      skyCacheCtx.fillStyle = grad;
      skyCacheCtx.fillRect(0, 0, w, h);

      if (paperPattern) {
        skyCacheCtx.save();
        skyCacheCtx.globalAlpha = altMeters > 65 ? 0.08 : 0.16;
        skyCacheCtx.fillStyle = paperPattern;
        skyCacheCtx.fillRect(0, 0, w, h);
        skyCacheCtx.restore();
      }
    }

    // ======================== 2. High-DPR Offscreen-Baked Material Sprites ========================
    const materialSprites = {};
    const SPRITE_PAD = 6;
    const SPRITE_DPR = 2;

    function bakeMaterialSprite(type) {
      const mat = Caotai.MATERIALS[type];
      const cw = Math.round((mat.w + SPRITE_PAD * 2) * SPRITE_DPR);
      const ch = Math.round((mat.h + SPRITE_PAD * 2) * SPRITE_DPR);
      const off = document.createElement('canvas');
      off.width = cw;
      off.height = ch;
      const g = off.getContext('2d');
      g.setTransform(SPRITE_DPR, 0, 0, SPRITE_DPR, SPRITE_PAD * SPRITE_DPR, SPRITE_PAD * SPRITE_DPR);

      const w = mat.w;
      const h = mat.h;
      g.lineJoin = 'round';
      g.lineCap = 'round';

      if (type === 'STOOL') {
        const seatH = 12;
        const legTopY = seatH - 2;
        const legBotY = h;

        // Recessed rear legs
        g.fillStyle = '#871910';
        g.beginPath();
        g.moveTo(19, legTopY);
        g.lineTo(29, legTopY);
        g.lineTo(26, legBotY - 2);
        g.lineTo(15, legBotY - 2);
        g.closePath();
        g.moveTo(w - 29, legTopY);
        g.lineTo(w - 19, legTopY);
        g.lineTo(w - 15, legBotY - 2);
        g.lineTo(w - 26, legBotY - 2);
        g.closePath();
        g.fill();

        // Dark underside cavity arch
        g.fillStyle = '#5E110B';
        g.fillRect(14, legTopY, w - 28, 6);

        // Front molded flared plastic legs with iconic cutout arch
        g.fillStyle = '#C42B1E';
        g.strokeStyle = '#241B16';
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(7, legTopY);
        g.lineTo(w - 7, legTopY);
        g.lineTo(w - 2, legBotY);
        g.lineTo(w - 14, legBotY);
        g.lineTo(w - 19, legTopY + 7);
        g.quadraticCurveTo(w * 0.5, legTopY + 3, 19, legTopY + 7);
        g.lineTo(14, legBotY);
        g.lineTo(2, legBotY);
        g.closePath();
        g.fill();
        g.stroke();

        // Vertical molded specular rib on outer legs
        g.strokeStyle = '#F26656';
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(9, legTopY + 3);
        g.lineTo(5, legBotY - 3);
        g.moveTo(w - 9, legTopY + 3);
        g.lineTo(w - 5, legBotY - 3);
        g.stroke();

        // Molded seat cap with rounded shoulders
        g.fillStyle = '#D93829';
        g.strokeStyle = '#241B16';
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(5, 0);
        g.lineTo(w - 5, 0);
        g.quadraticCurveTo(w, 0, w, 5);
        g.lineTo(w, seatH);
        g.lineTo(0, seatH);
        g.lineTo(0, 5);
        g.quadraticCurveTo(0, 0, 5, 0);
        g.closePath();
        g.fill();
        g.stroke();

        // Glossy plastic rim highlight
        g.fillStyle = '#F36857';
        g.fillRect(4, 2, w - 8, 3.5);
        g.fillStyle = 'rgba(255, 236, 228, 0.78)';
        g.fillRect(9, 2.2, w * 0.34, 1.5);
        g.fillRect(w * 0.62, 2.2, w * 0.16, 1.5);

        // Central molded finger-hole
        g.fillStyle = '#241714';
        g.beginPath();
        g.ellipse(w * 0.5, seatH * 0.56, 7.6, 3.2, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#9E1F14';
        g.lineWidth = 1.1;
        g.stroke();
      } else if (type === 'BRICK') {
        g.fillStyle = '#C44D30';
        g.strokeStyle = '#241B16';
        g.lineWidth = 1.8;
        g.fillRect(0, 0, w, h);

        g.fillStyle = '#E27A5A';
        g.fillRect(1.5, 1.5, w - 3, 4);
        g.fillStyle = '#8F2F19';
        g.fillRect(1.5, h - 4.5, w - 3, 3.5);

        for (let i = 0; i < 36; i++) {
          const sx = 4 + seededRand(i * 4.3 + 2) * (w - 8);
          const sy = 4 + seededRand(i * 8.1 + 5) * (h - 8);
          g.fillStyle = i % 2 === 0 ? 'rgba(235, 140, 106, 0.55)' : 'rgba(84, 24, 12, 0.36)';
          g.fillRect(sx, sy, 2, 1.5);
        }

        // 3 perforated kiln holes with chamfer catchlight
        const holeXs = [w * 0.24, w * 0.50, w * 0.76];
        for (let i = 0; i < holeXs.length; i++) {
          const hx = holeXs[i];
          const hy = h * 0.53;
          g.fillStyle = '#381710';
          g.beginPath();
          g.arc(hx, hy, 5.4, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = '#E5805E';
          g.lineWidth = 1.1;
          g.beginPath();
          g.arc(hx, hy, 5.4, 0.25, Math.PI - 0.25);
          g.stroke();
        }

        g.strokeStyle = '#241B16';
        g.lineWidth = 1.8;
        g.strokeRect(0, 0, w, h);
      } else if (type === 'TAPE') {
        const r = 4;
        g.fillStyle = '#E8AA22';
        g.strokeStyle = '#241B16';
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(r, 0);
        g.lineTo(w - r, 0);
        g.quadraticCurveTo(w, 0, w, r);
        g.lineTo(w, h - r);
        g.quadraticCurveTo(w, h, w - r, h);
        g.lineTo(r, h);
        g.quadraticCurveTo(0, h, 0, h - r);
        g.lineTo(0, r);
        g.quadraticCurveTo(0, 0, r, 0);
        g.closePath();
        g.fill();

        g.fillStyle = '#FFD766';
        g.fillRect(2, 2, w - 4, 6);
        g.fillStyle = 'rgba(255, 252, 232, 0.72)';
        g.fillRect(7, 3.2, w - 18, 2);
        g.fillStyle = '#C78610';
        g.fillRect(2, h - 6, w - 4, 4.5);

        // Kraft cardboard core window
        g.fillStyle = '#8C6239';
        g.fillRect(w * 0.22, 9, w * 0.56, h - 17);
        g.strokeStyle = '#5E3E1F';
        g.lineWidth = 1;
        g.strokeRect(w * 0.22, 9, w * 0.56, h - 17);
        g.fillStyle = '#A6784B';
        g.fillRect(w * 0.24, 10.5, w * 0.52, 2.5);

        // Glossy cellophane sheen bands
        g.fillStyle = 'rgba(255, 250, 224, 0.42)';
        g.beginPath();
        g.moveTo(14, 1); g.lineTo(24, 1); g.lineTo(15, h - 1); g.lineTo(5, h - 1); g.closePath();
        g.moveTo(w - 22, 1); g.lineTo(w - 15, 1); g.lineTo(w - 24, h - 1); g.lineTo(w - 31, h - 1); g.closePath();
        g.fill();

        g.strokeStyle = '#241B16';
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(r, 0);
        g.lineTo(w - r, 0);
        g.quadraticCurveTo(w, 0, w, r);
        g.lineTo(w, h - r);
        g.quadraticCurveTo(w, h, w - r, h);
        g.lineTo(r, h);
        g.quadraticCurveTo(0, h, 0, h - r);
        g.lineTo(0, r);
        g.quadraticCurveTo(0, 0, r, 0);
        g.closePath();
        g.stroke();

        // Curled peeled tape tab
        g.fillStyle = '#F7C948';
        g.beginPath();
        g.moveTo(w, 4);
        g.lineTo(w + 5, 1);
        g.lineTo(w + 4, 11);
        g.lineTo(w, 13);
        g.closePath();
        g.fill();
        g.stroke();
      } else if (type === 'SPRING') {
        // Upgraded blue-white striped ticking & 5 gleaming multi-layer gold coils
        const padH = 9;
        g.fillStyle = '#241D19';
        g.fillRect(4, padH - 1, w - 8, h - padH * 2 + 2);

        const coilCount = 5;
        const margin = 12;
        const span = (w - margin * 2) / (coilCount - 1);
        for (let i = 0; i < coilCount; i++) {
          const cx = margin + i * span;
          g.strokeStyle = '#6B460B';
          g.lineWidth = 3.8;
          g.beginPath();
          g.moveTo(cx - 5.5, padH);
          g.lineTo(cx + 5.5, padH + 4.5);
          g.lineTo(cx - 5.5, padH + 9);
          g.lineTo(cx + 5.5, h - padH);
          g.stroke();

          g.strokeStyle = '#E5AA2A';
          g.lineWidth = 2.2;
          g.stroke();

          g.strokeStyle = '#FFF0B8';
          g.lineWidth = 0.95;
          g.beginPath();
          g.moveTo(cx - 4.2, padH + 0.5);
          g.lineTo(cx + 4.2, padH + 4.5);
          g.lineTo(cx - 4.2, padH + 9);
          g.stroke();
        }

        const drawTicking = (y0) => {
          g.save();
          g.beginPath();
          g.rect(0, y0, w, padH);
          g.clip();
          g.fillStyle = '#F7F1E2';
          g.fillRect(0, y0, w, padH);
          g.fillStyle = '#2A638F';
          for (let sx = -4; sx < w; sx += 9.5) {
            g.fillRect(sx, y0, 4.4, padH);
          }
          g.fillStyle = 'rgba(255, 255, 255, 0.35)';
          g.fillRect(0, y0 + 1, w, 2);
          g.restore();

          g.strokeStyle = '#241B16';
          g.lineWidth = 1.7;
          g.strokeRect(0, y0, w, padH);

          // Gleaming brass tufting buttons
          g.fillStyle = '#F0C04A';
          g.strokeStyle = '#5C3C0E';
          g.lineWidth = 0.8;
          const bXs = [13, w * 0.5, w - 13];
          for (let b = 0; b < bXs.length; b++) {
            g.beginPath();
            g.arc(bXs[b], y0 + padH * 0.5, 2.0, 0, Math.PI * 2);
            g.fill();
            g.stroke();
          }
        };
        drawTicking(0);
        drawTicking(h - padH);
      }

      materialSprites[type] = { canvas: off, w, h, pad: SPRITE_PAD };
    }

    function initSprites() {
      bakePaperPattern();
      bakeMaterialSprite('STOOL');
      bakeMaterialSprite('BRICK');
      bakeMaterialSprite('TAPE');
      bakeMaterialSprite('SPRING');
    }

    function drawMaterialSprite(targetCtx, type, cx, cy, angle, scaleX, scaleY) {
      const sp = materialSprites[type];
      if (!sp) return;
      targetCtx.save();
      targetCtx.translate(cx, cy);
      if (angle) targetCtx.rotate(angle);
      if ((scaleX !== undefined && scaleX !== 1) || (scaleY !== undefined && scaleY !== 1)) {
        targetCtx.scale(scaleX || 1, scaleY || 1);
      }
      targetCtx.drawImage(
        sp.canvas,
        -(sp.w * 0.5 + sp.pad),
        -(sp.h * 0.5 + sp.pad),
        sp.w + sp.pad * 2,
        sp.h + sp.pad * 2
      );
      targetCtx.restore();
    }

    // Thick glossy X-wrapped yellow packing tape helper (used both live and inside torn cutaways!)
    function drawGlossyXTrap(g, cx, cy, w, h, lineW) {
      const hw = w * 0.43;
      const hh = h * 0.44;
      const lw = lineW || 5.4;

      g.save();
      g.translate(cx, cy);
      g.lineCap = 'butt';

      const drawBand = (x1, y1, x2, y2) => {
        // Dark ink backing for unmistakable silhouette
        g.strokeStyle = 'rgba(42, 28, 10, 0.72)';
        g.lineWidth = lw + 1.8;
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();

        // Translucent glossy amber packing tape core
        g.strokeStyle = 'rgba(244, 190, 44, 0.92)';
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();

        // Crisp plastic cellophane catchlight
        g.strokeStyle = 'rgba(255, 248, 212, 0.78)';
        g.lineWidth = Math.max(1.1, lw * 0.28);
        g.beginPath();
        g.moveTo(x1, y1 - lw * 0.18);
        g.lineTo(x2, y2 - lw * 0.18);
        g.stroke();
      };

      drawBand(-hw, -hh, hw, hh);
      drawBand(hw, -hh, -hw, hh);
      g.restore();
    }

    // Compact diagonal yellow packing-tape patch for cutaway interior density
    function drawCornerTapePatch(g, x1, y1, x2, y2, lw) {
      g.save();
      g.lineCap = 'butt';
      g.strokeStyle = 'rgba(42, 28, 10, 0.72)';
      g.lineWidth = lw + 1.4;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
      g.strokeStyle = 'rgba(244, 190, 44, 0.92)';
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
      g.strokeStyle = 'rgba(255, 248, 212, 0.76)';
      g.lineWidth = Math.max(1.0, lw * 0.28);
      g.beginPath();
      g.moveTo(x1, y1 - lw * 0.16);
      g.lineTo(x2, y2 - lw * 0.16);
      g.stroke();
      g.restore();
    }

    // Pre-allocated zero-GC active layer render transform buffer
    const layerRenderPos = [];
    for (let i = 0; i < 32; i++) {
      layerRenderPos.push({ x: 0, y: 0, w: 0, h: 0, angle: 0 });
    }

    // ======================== 3. On-Seal Baked Museum Luxury Facade + Torn-Kraft Cutaway ========================
    const bakedTiers = [];
    const TIER_BODY_W = 144;
    const TIER_CANVAS_W = 166;
    const TIER_BAKE_DPR = 2;

    function buildTearPolygon(corner, bodyX, bodyY, bodyW, bodyH, seed) {
      const cutW = bodyW * 0.52;
      const cutH = bodyH * 0.75;
      const pts = [];
      const steps = 10;

      if (corner === 'BR') {
        const rightX = bodyX + bodyW;
        const botY = bodyY + bodyH;
        const topStartY = botY - cutH;
        const leftEndX = rightX - cutW;
        pts.push({ x: rightX + 1, y: topStartY });
        for (let i = 1; i < steps; i++) {
          const t = i / steps;
          const bx = lerp(rightX, leftEndX, t);
          const by = lerp(topStartY, botY, t);
          const jag = (seededRand(seed * 19 + i * 7.1) - 0.45) * 9.5;
          const jagY = (seededRand(seed * 23 + i * 5.3) - 0.5) * 6.5;
          pts.push({ x: bx + jag, y: by + jagY });
        }
        pts.push({ x: leftEndX, y: botY + 1 });
        pts.push({ x: rightX + 1, y: botY + 1 });
      } else {
        const leftX = bodyX;
        const botY = bodyY + bodyH;
        const topStartY = botY - cutH;
        const rightEndX = leftX + cutW;
        pts.push({ x: leftX - 1, y: topStartY });
        for (let i = 1; i < steps; i++) {
          const t = i / steps;
          const bx = lerp(leftX, rightEndX, t);
          const by = lerp(topStartY, botY, t);
          const jag = (seededRand(seed * 17 + i * 6.7) - 0.55) * 9.5;
          const jagY = (seededRand(seed * 29 + i * 4.9) - 0.5) * 6.5;
          pts.push({ x: bx + jag, y: by + jagY });
        }
        pts.push({ x: rightEndX, y: botY + 1 });
        pts.push({ x: leftX - 1, y: botY + 1 });
      }
      return pts;
    }

    function bakeSealedTier(tierRecord) {
      const idx = tierRecord.tierIndex - 1;
      const th = tierRecord.tierHeight;
      const padX = (TIER_CANVAS_W - TIER_BODY_W) * 0.5;
      const padTop = 6;
      const padBot = 4;
      const totalH = th + padTop + padBot;

      let slot = bakedTiers[idx];
      if (!slot) {
        slot = { canvas: document.createElement('canvas'), w: TIER_CANVAS_W, h: totalH, tierIndex: tierRecord.tierIndex };
        bakedTiers[idx] = slot;
      }
      slot.w = TIER_CANVAS_W;
      slot.h = totalH;
      slot.tierIndex = tierRecord.tierIndex;
      slot.canvas.width = Math.round(TIER_CANVAS_W * TIER_BAKE_DPR);
      slot.canvas.height = Math.round(totalH * TIER_BAKE_DPR);

      const g = slot.canvas.getContext('2d');
      g.setTransform(TIER_BAKE_DPR, 0, 0, TIER_BAKE_DPR, 0, 0);
      g.clearRect(0, 0, TIER_CANVAS_W, totalH);

      const bx = padX;
      const by = padTop;
      const bw = TIER_BODY_W;
      const bh = th;
      const style = tierRecord.facadeStyle;

      // ---------- A. 4 Museum-Grade Luxury Architectural Facades ----------
      if (style === 'BAROQUE_IVORY') {
        // 象牙巴洛克阁: Fluted Roman pilasters, arched French windows, dentil gold cornice
        g.fillStyle = '#F5EFE3';
        g.fillRect(bx, by, bw, bh);

        const pilXs = [bx + 7, bx + 44, bx + bw - 56, bx + bw - 19];
        for (let i = 0; i < pilXs.length; i++) {
          const px = pilXs[i];
          g.fillStyle = '#E8DFCD';
          g.fillRect(px, by + 12, 12, bh - 18);
          g.strokeStyle = '#C9BC9F';
          g.lineWidth = 0.9;
          g.beginPath();
          g.moveTo(px + 3.5, by + 14); g.lineTo(px + 3.5, by + bh - 8);
          g.moveTo(px + 8.5, by + 14); g.lineTo(px + 8.5, by + bh - 8);
          g.stroke();
          // Sculpted capital & base plinth
          g.fillStyle = '#D9C395';
          g.fillRect(px - 2, by + 9, 16, 4.5);
          g.fillRect(px - 1, by + bh - 9, 14, 3);
        }

        // 3 Arched French windows with fine muntins & sky sheen
        const winCenters = [bx + 31.5, bx + bw * 0.5, bx + bw - 31.5];
        for (let i = 0; i < winCenters.length; i++) {
          const wx = winCenters[i];
          const wy = by + 23;
          const ww = 16;
          const wh = Math.min(35, bh - 34);
          g.fillStyle = '#DAE5EB';
          g.beginPath();
          g.arc(wx, wy + ww * 0.5, ww * 0.5, Math.PI, 0);
          g.lineTo(wx + ww * 0.5, wy + wh);
          g.lineTo(wx - ww * 0.5, wy + wh);
          g.closePath();
          g.fill();
          g.fillStyle = 'rgba(255, 255, 255, 0.45)';
          g.fillRect(wx - ww * 0.3, wy + 5, 4, wh - 9);
          g.strokeStyle = '#B3A286';
          g.lineWidth = 1.1;
          g.stroke();
          g.beginPath();
          g.moveTo(wx, wy); g.lineTo(wx, wy + wh);
          g.moveTo(wx - ww * 0.5, wy + wh * 0.52); g.lineTo(wx + ww * 0.5, wy + wh * 0.52);
          g.stroke();
        }
        // Dentil frieze & matte gold cornice
        g.fillStyle = '#D9C395';
        g.fillRect(bx - 4, by, bw + 8, 9);
        g.fillStyle = '#FAF5E8';
        for (let dx = bx - 2; dx < bx + bw; dx += 8) {
          g.fillRect(dx, by + 6, 4, 2);
        }
        g.fillStyle = '#E7DFCE';
        g.fillRect(bx - 2, by + bh - 6, bw + 4, 6);
      } else if (style === 'MIST_GALLERY') {
        // 雾白美术馆: Fair-faced museum concrete seams, tie-rod dimples, ribbon clerestory
        g.fillStyle = '#EEF0F2';
        g.fillRect(bx, by, bw, bh);

        g.strokeStyle = '#D2D8DF';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(bx, by + bh * 0.52); g.lineTo(bx + bw, by + bh * 0.52);
        g.moveTo(bx + bw * 0.33, by + 8); g.lineTo(bx + bw * 0.33, by + bh - 5);
        g.moveTo(bx + bw * 0.67, by + 8); g.lineTo(bx + bw * 0.67, by + bh - 5);
        g.stroke();

        g.fillStyle = '#B3BCC6';
        const pinXs = [bx + 15, bx + 38, bx + 61, bx + 85, bx + 109, bx + 131];
        for (let i = 0; i < pinXs.length; i++) {
          g.beginPath();
          g.arc(pinXs[i], by + 17, 1.3, 0, Math.PI * 2);
          g.arc(pinXs[i], by + bh - 14, 1.3, 0, Math.PI * 2);
          g.fill();
        }

        // Gallery clerestory window with subtle glass reflection
        g.fillStyle = '#DCE6EC';
        g.fillRect(bx + 12, by + 26, bw - 24, 19);
        g.fillStyle = 'rgba(255, 255, 255, 0.48)';
        g.beginPath();
        g.moveTo(bx + 24, by + 26); g.lineTo(bx + 44, by + 26);
        g.lineTo(bx + 32, by + 45); g.lineTo(bx + 12, by + 45);
        g.closePath();
        g.fill();
        g.strokeStyle = '#9AA4B0';
        g.lineWidth = 1.1;
        g.strokeRect(bx + 12, by + 26, bw - 24, 19);

        g.fillStyle = '#D9C99C';
        g.fillRect(bx - 3, by, bw + 6, 8);
        g.fillStyle = '#DDE1E6';
        g.fillRect(bx - 1, by + bh - 5, bw + 2, 5);
      } else if (style === 'CHAMPAGNE_CURTAIN') {
        // 香槟玻璃幕: Pale sky curtain-wall bays, 45-deg crisp white glass sheen, champagne mullions
        g.fillStyle = '#F5EFE1';
        g.fillRect(bx, by, bw, bh);

        g.fillStyle = '#E4ECF0';
        g.fillRect(bx + 6, by + 11, bw - 12, bh - 18);

        g.save();
        g.beginPath();
        g.rect(bx + 6, by + 11, bw - 12, bh - 18);
        g.clip();
        g.fillStyle = 'rgba(255, 255, 255, 0.46)';
        for (let sx = -20; sx < bw + 30; sx += 34) {
          g.beginPath();
          g.moveTo(bx + sx, by + 11);
          g.lineTo(bx + sx + 14, by + 11);
          g.lineTo(bx + sx - 16, by + bh);
          g.lineTo(bx + sx - 30, by + bh);
          g.closePath();
          g.fill();
        }
        g.restore();

        g.strokeStyle = '#C7B286';
        g.lineWidth = 1.6;
        for (let i = 1; i <= 4; i++) {
          const mx = bx + 6 + ((bw - 12) / 5) * i;
          g.beginPath();
          g.moveTo(mx, by + 11);
          g.lineTo(mx, by + bh - 7);
          g.stroke();
        }
        g.beginPath();
        g.moveTo(bx + 6, by + bh * 0.52);
        g.lineTo(bx + bw - 6, by + bh * 0.52);
        g.stroke();

        g.fillStyle = '#DFCFA9';
        g.fillRect(bx - 4, by, bw + 8, 9);
        g.fillStyle = '#E8DEC7';
        g.fillRect(bx - 2, by + bh - 6, bw + 4, 6);
      } else {
        // 云端暖玉轩: Sedimentary travertine stone + twin Roman loggia arches & bronze balustrade
        g.fillStyle = '#F6F1E7';
        g.fillRect(bx, by, bw, bh);

        g.fillStyle = '#E6DCC8';
        for (let i = 0; i < 26; i++) {
          const px = bx + 6 + seededRand(i * 6.3 + tierRecord.tierIndex) * (bw - 18);
          const py = by + 12 + seededRand(i * 9.1 + tierRecord.tierIndex) * (bh - 22);
          g.fillRect(px, py, 6 + seededRand(i) * 9, 1.5);
        }

        const archXs = [bx + bw * 0.31, bx + bw * 0.69];
        for (let i = 0; i < archXs.length; i++) {
          const ax = archXs[i];
          const aw = 34;
          const ay = by + 20;
          const ah = Math.min(44, bh - 28);
          g.fillStyle = '#E3E9EC';
          g.beginPath();
          g.arc(ax, ay + aw * 0.5, aw * 0.5, Math.PI, 0);
          g.lineTo(ax + aw * 0.5, ay + ah);
          g.lineTo(ax - aw * 0.5, ay + ah);
          g.closePath();
          g.fill();
          g.strokeStyle = '#B8AA92';
          g.lineWidth = 1.2;
          g.stroke();
          // Fine bronze loggia balustrade
          g.strokeStyle = '#A08B66';
          g.lineWidth = 1;
          const railY = ay + ah - 10;
          g.beginPath();
          g.moveTo(ax - aw * 0.5, railY);
          g.lineTo(ax + aw * 0.5, railY);
          for (let rx = ax - aw * 0.35; rx <= ax + aw * 0.35; rx += 6) {
            g.moveTo(rx, railY);
            g.lineTo(rx, ay + ah);
          }
          g.stroke();
        }
        g.fillStyle = '#E9E0CF';
        g.fillRect(bx - 4, by, bw + 8, 9);
        g.fillStyle = '#E2D6BE';
        g.fillRect(bx - 2, by + bh - 6, bw + 4, 6);
      }

      // Crisp architectural ink border & pure-Chinese brass floor plaque on opposite side of cutaway
      g.strokeStyle = '#6E6254';
      g.lineWidth = 1.5;
      g.strokeRect(bx, by, bw, bh);
      g.strokeRect(bx - 4, by, bw + 8, 9);

      const badgeX = tierRecord.cutawayCorner === 'BR' ? bx + 10 : bx + bw - 38;
      g.fillStyle = 'rgba(251, 246, 236, 0.94)';
      g.fillRect(badgeX, by + 13, 28, 13);
      g.strokeStyle = '#9E8B6B';
      g.lineWidth = 1;
      g.strokeRect(badgeX, by + 13, 28, 13);
      g.fillStyle = '#524435';
      g.font = 'bold 8.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(Caotai.toTierBadge(tierRecord.tierIndex), badgeX + 14, by + 19.8);

      // ---------- B. Jagged Torn-Kraft Cutaway Revealing Player's REAL Crooked Stack ----------
      const tearPts = buildTearPolygon(tierRecord.cutawayCorner, bx, by, bw, bh, tierRecord.tierIndex * 11 + 3);

      g.save();
      g.beginPath();
      g.moveTo(tearPts[0].x, tearPts[0].y);
      for (let i = 1; i < tearPts.length; i++) {
        g.lineTo(tearPts[i].x, tearPts[i].y);
      }
      g.closePath();
      g.clip();

      // Deep charcoal-umber inner cavity (#25201D) for unmistakable pop
      g.fillStyle = '#25201D';
      g.fillRect(bx - 2, by - 2, bw + 4, bh + 4);

      // Architectural cross-hatching inside dark cavity
      g.strokeStyle = 'rgba(176, 198, 214, 0.09)';
      g.lineWidth = 0.8;
      for (let hx = bx - bh; hx < bx + bw + bh; hx += 10) {
        g.beginPath();
        g.moveTo(hx, by);
        g.lineTo(hx + bh, by + bh);
        g.stroke();
      }

      // Render player's exact crooked snapshotLayers inside cavity with rich visible density!
      const snaps = tierRecord.snapshotLayers || [];
      let rawStackH = 0;
      for (let i = 0; i < snaps.length; i++) rawStackH += snaps[i].h;
      const innerScale = Math.min(0.76, (bh - 8) / Math.max(54, rawStackH));
      const isBR = tierRecord.cutawayCorner === 'BR';
      const cavCenterX = isBR ? (bx + bw * 0.74) : (bx + bw * 0.26);
      let cursorY = by + bh - 3;
      let anyWelded = false;

      // Grounded soft floor shadow inside dark cavity
      const floorGrad = g.createLinearGradient(0, by + bh - 13, 0, by + bh + 2);
      floorGrad.addColorStop(0, 'rgba(10, 7, 5, 0)');
      floorGrad.addColorStop(1, 'rgba(10, 7, 5, 0.62)');
      g.fillStyle = floorGrad;
      g.fillRect(bx - 2, by + bh - 13, bw + 4, 15);

      for (let i = 0; i < snaps.length; i++) {
        const L = snaps[i];
        const sh = L.h * innerScale;
        const cx = cavCenterX + L.localX * innerScale * 0.85;
        const cy = cursorY - sh * 0.5;
        drawMaterialSprite(g, L.type, cx, cy, L.frozenAngle * 1.4, innerScale, innerScale);

        if (L.welded) {
          anyWelded = true;
          g.save();
          g.translate(cx, cy);
          g.rotate(L.frozenAngle * 1.4);
          drawGlossyXTrap(g, 0, 0, L.w * innerScale, sh, 3.4);
          g.restore();
        }
        cursorY -= sh;
      }

      // Even without tape heavy-slam, show a crisp diagonal corner tape strip patching the exposed stool/brick seam!
      if (!anyWelded && snaps.length > 0) {
        const patchX = isBR ? (bx + bw - 34) : (bx + 12);
        const patchY = by + bh - 24;
        drawCornerTapePatch(g, patchX, patchY, patchX + 22, patchY + 18, 3.6);
      }

      // 3px crisp offset inner cavity shadow (no blur)
      const shOffX = tierRecord.cutawayCorner === 'BR' ? -3.2 : 3.2;
      const shOffY = 3.2;
      g.strokeStyle = 'rgba(12, 8, 6, 0.62)';
      g.lineWidth = 5.2;
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(tearPts[0].x + shOffX, tearPts[0].y + shOffY);
      for (let i = 1; i <= 10; i++) {
        g.lineTo(tearPts[i].x + shOffX, tearPts[i].y + shOffY);
      }
      g.stroke();
      g.restore();

      // ---------- C. Physical Multi-Layer Torn Paper Edge + Folded Dog-Ear Flap ----------
      const kraftOffX = tierRecord.cutawayCorner === 'BR' ? -1.4 : 1.4;
      g.lineJoin = 'miter';
      g.lineCap = 'round';

      // Fibrous kraft paper backing layer
      g.strokeStyle = '#C79E6B';
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(tearPts[0].x + kraftOffX, tearPts[0].y - 0.8);
      for (let i = 1; i <= 10; i++) {
        g.lineTo(tearPts[i].x + kraftOffX, tearPts[i].y - 0.8);
      }
      g.stroke();

      // Crisp torn white paper pulp core
      g.strokeStyle = '#FBF6EC';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(tearPts[0].x, tearPts[0].y);
      for (let i = 1; i <= 10; i++) {
        g.lineTo(tearPts[i].x, tearPts[i].y);
      }
      g.stroke();

      // Folded dog-ear paper flap with underside kraft shadow
      const midPt = tearPts[4];
      const flapDir = tierRecord.cutawayCorner === 'BR' ? -1 : 1;
      g.fillStyle = '#D9B98C';
      g.strokeStyle = '#8F6C42';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(midPt.x, midPt.y);
      g.lineTo(midPt.x + flapDir * 10, midPt.y - 5);
      g.lineTo(midPt.x + flapDir * 3.5, midPt.y - 13);
      g.closePath();
      g.fill();
      g.stroke();

      return slot;
    }

    function clearBakedTiers() {
      bakedTiers.length = 0;
    }

    // ======================== 4. Full-Bleed Altitude Background, Sun Halo, Clouds & Courtyard ========================
    function drawFullBleedBackground(world, state, beatState) {
      const w = view.cssW;
      const h = view.cssH;
      const altMeters = Math.max(0, world.cameraY * 0.11);

      ensureSkyCache(canvas.width, canvas.height, view.dpr, altMeters);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(skyCacheCanvas, 0, 0);
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

      const t = world.elapsedTime;
      const camPx = world.cameraY * view.scale;

      // --- Editorial Warm Sun Halo (morning/sunset) / Pale Moon Halo (twilight/stratosphere) ---
      const sunX = view.isWide ? w * 0.72 : w * 0.78;
      const sunY = (view.isWide ? h * 0.24 : h * 0.26) + Math.min(90, altMeters * 0.8);
      const isNight = altMeters > 58;
      ctx.save();
      ctx.fillStyle = isNight ? 'rgba(244, 246, 255, 0.10)' : 'rgba(255, 245, 214, 0.34)';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 52 * view.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isNight ? 'rgba(252, 250, 238, 0.24)' : 'rgba(255, 249, 228, 0.56)';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 32 * view.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isNight ? 'rgba(255, 253, 244, 0.72)' : 'rgba(255, 252, 240, 0.86)';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 19 * view.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // --- Delicate Translucent Watercolor Cloud Wisps ---
      const cloudAlpha = clamp(1 - (altMeters - 52) / 36, 0.14, 0.62);
      ctx.save();
      ctx.fillStyle = isNight
        ? 'rgba(220, 230, 245, ' + (cloudAlpha * 0.35).toFixed(2) + ')'
        : 'rgba(255, 251, 242, ' + cloudAlpha.toFixed(2) + ')';
      for (let c = 0; c < 4; c++) {
        const speed = 5 + c * 2.2;
        const cx = ((t * speed + c * 155) % (w + 180)) - 90;
        const cy = h * (0.19 + c * 0.11) + Math.sin(t * 0.4 + c) * 4;
        const cw = (44 + c * 11) * view.scale;
        const ch = (11 + (c % 2) * 4) * view.scale;
        ctx.beginPath();
        ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + cw * 0.42, cy + 2 * view.scale, cw * 0.62, ch * 0.78, 0, 0, Math.PI * 2);
        ctx.ellipse(cx - cw * 0.44, cy + 3 * view.scale, cw * 0.55, ch * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // --- Stage 4 (85m+): Stratosphere Stars & Vintage Striped Hot-Air Balloons ---
      const starAlpha = clamp((altMeters - 48) / 36, 0, 0.9);
      if (starAlpha > 0.02) {
        ctx.save();
        for (let i = 0; i < 28; i++) {
          const sx = seededRand(i * 11.3 + 2) * w;
          const sy = seededRand(i * 19.7 + 5) * (h * 0.65);
          const tw = 0.55 + 0.45 * Math.sin(t * 2.2 + i * 1.7);
          ctx.fillStyle = 'rgba(255, 250, 234, ' + (starAlpha * tw).toFixed(3) + ')';
          const sz = i % 4 === 0 ? 2.2 : 1.3;
          ctx.fillRect(sx, sy, sz, sz);
        }
        ctx.restore();
      }

      const balloonAlpha = clamp((altMeters - 60) / 24, 0, 1);
      if (balloonAlpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = balloonAlpha * 0.9;
        const balloons = [
          { x: w * 0.16 + Math.sin(t * 0.25) * 18, y: h * 0.28 + Math.cos(t * 0.4) * 8, r: 16, c1: '#D94F38', c2: '#F6E8CC' },
          { x: w * 0.84 + Math.cos(t * 0.2) * 16, y: h * 0.36 + Math.sin(t * 0.35) * 9, r: 13, c1: '#E2A73B', c2: '#F5EFE1' },
        ];
        for (let i = 0; i < balloons.length; i++) {
          const b = balloons[i];
          ctx.fillStyle = b.c1;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = b.c2;
          ctx.beginPath();
          ctx.ellipse(b.x, b.y, b.r * 0.48, b.r, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#241B16';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(b.x - 4, b.y + b.r); ctx.lineTo(b.x - 3, b.y + b.r + 7);
          ctx.moveTo(b.x + 4, b.y + b.r); ctx.lineTo(b.x + 3, b.y + b.r + 7);
          ctx.stroke();
          ctx.fillStyle = '#9C7244';
          ctx.fillRect(b.x - 4.5, b.y + b.r + 7, 9, 6);
        }
        ctx.restore();
      }

      // --- Stage 3 (50-85m): Urban Twilight Architectural Skyline ---
      const skyLineOffset = view.groundScreenY + camPx * 0.14 - 220 * view.scale;
      const cityAlpha = clamp((altMeters - 26) / 24, 0, 1) * clamp(1 - (altMeters - 78) / 26, 0.15, 1);
      if (cityAlpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = cityAlpha * 0.55;
        const baseY = clamp(skyLineOffset + 340, h * 0.38, h + 60);
        ctx.fillStyle = '#3B4D6B';
        const colW = 34;
        const cols = Math.ceil(w / colW) + 1;
        for (let i = 0; i < cols; i++) {
          const bh = 42 + seededRand(i * 9.3 + 4) * 110;
          const bx = i * colW;
          ctx.fillRect(bx, baseY - bh, colW - 3, bh + 120);
          ctx.fillStyle = 'rgba(255, 220, 148, 0.55)';
          for (let wy = baseY - bh + 8; wy < baseY - 12; wy += 12) {
            if (seededRand(i * 31 + wy) > 0.45) ctx.fillRect(bx + 5, wy, 5, 6);
            if (seededRand(i * 47 + wy) > 0.5) ctx.fillRect(bx + 16, wy, 5, 6);
          }
          ctx.fillStyle = '#3B4D6B';
        }
        ctx.restore();
      }

      // --- Stage 2 (20-50m): Rooftop Water Tower & Soaring White Pigeons ---
      const roofAlpha = clamp((altMeters - 8) / 14, 0, 1) * clamp(1 - (altMeters - 46) / 20, 0, 1);
      if (roofAlpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = roofAlpha * 0.72;
        const rtY = view.groundScreenY + camPx * 0.28 - 170 * view.scale;
        const wtX = view.isDesktop
          ? view.originX + 245
          : (view.isLandscapePhone ? view.originX + Math.round(190 * view.scale) : w - 58);
        ctx.strokeStyle = '#6E4C3E';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(wtX - 14, rtY + 54); ctx.lineTo(wtX - 8, rtY + 18);
        ctx.moveTo(wtX + 14, rtY + 54); ctx.lineTo(wtX + 8, rtY + 18);
        ctx.moveTo(wtX - 11, rtY + 38); ctx.lineTo(wtX + 11, rtY + 38);
        ctx.stroke();
        ctx.fillStyle = '#8F6351';
        ctx.fillRect(wtX - 13, rtY, 26, 20);
        ctx.beginPath();
        ctx.moveTo(wtX - 15, rtY); ctx.lineTo(wtX, rtY - 11); ctx.lineTo(wtX + 15, rtY);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#FBF6EC';
        ctx.lineWidth = 1.8;
        for (let p = 0; p < 4; p++) {
          const px = ((t * (18 + p * 4) + p * 115) % (w + 60)) - 30;
          const py = h * (0.22 + p * 0.08) + Math.sin(t * 2.4 + p) * 6;
          const flap = Math.sin(t * 7.5 + p * 2.1) * 4;
          ctx.beginPath();
          ctx.moveTo(px - 7, py + flap);
          ctx.quadraticCurveTo(px - 3, py - 3, px, py);
          ctx.quadraticCurveTo(px + 3, py - 3, px + 7, py + flap);
          ctx.stroke();
        }
        ctx.restore();
      }

      // --- Stage 1 (0-20m): Distant Tower Crane Silhouette, Courtyard Wall, Laundry & 112 BPM Orange Cat ---
      const groundLineY = view.groundScreenY + camPx;
      if (groundLineY < h + 180) {
        const wallY = groundLineY - 58 * view.scale;
        ctx.save();

        // Twin symmetrical atmospheric distant construction tower cranes at 0m horizon
        const dcBaseY = wallY;
        const dcRightX = view.isDesktop
          ? view.originX + 270
          : (view.isLandscapePhone ? view.originX + Math.round(215 * view.scale) : w - 42);
        const dcRightH = 128 * view.scale;
        ctx.strokeStyle = 'rgba(138, 114, 88, 0.30)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        // Right tower crane mast, jib & tension stays
        ctx.moveTo(dcRightX - 4 * view.scale, dcBaseY);
        ctx.lineTo(dcRightX - 2.5 * view.scale, dcBaseY - dcRightH);
        ctx.moveTo(dcRightX + 4 * view.scale, dcBaseY);
        ctx.lineTo(dcRightX + 2.5 * view.scale, dcBaseY - dcRightH);
        ctx.moveTo(dcRightX - 58 * view.scale, dcBaseY - dcRightH + 14 * view.scale);
        ctx.lineTo(dcRightX + 24 * view.scale, dcBaseY - dcRightH + 14 * view.scale);
        ctx.moveTo(dcRightX, dcBaseY - dcRightH - 8 * view.scale);
        ctx.lineTo(dcRightX - 54 * view.scale, dcBaseY - dcRightH + 14 * view.scale);
        ctx.moveTo(dcRightX, dcBaseY - dcRightH - 8 * view.scale);
        ctx.lineTo(dcRightX + 22 * view.scale, dcBaseY - dcRightH + 14 * view.scale);
        ctx.stroke();

        // Companion left tower crane silhouette (balanced skyline depth)
        const dcLeftX = view.isDesktop
          ? view.originX - 274
          : (view.isLandscapePhone ? view.originX - Math.round(215 * view.scale) : 52);
        const dcLeftH = 104 * view.scale;
        ctx.strokeStyle = 'rgba(138, 114, 88, 0.24)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(dcLeftX - 3.5 * view.scale, dcBaseY);
        ctx.lineTo(dcLeftX - 2.2 * view.scale, dcBaseY - dcLeftH);
        ctx.moveTo(dcLeftX + 3.5 * view.scale, dcBaseY);
        ctx.lineTo(dcLeftX + 2.2 * view.scale, dcBaseY - dcLeftH);
        ctx.moveTo(dcLeftX - 20 * view.scale, dcBaseY - dcLeftH + 12 * view.scale);
        ctx.lineTo(dcLeftX + 50 * view.scale, dcBaseY - dcLeftH + 12 * view.scale);
        ctx.moveTo(dcLeftX, dcBaseY - dcLeftH - 7 * view.scale);
        ctx.lineTo(dcLeftX - 18 * view.scale, dcBaseY - dcLeftH + 12 * view.scale);
        ctx.moveTo(dcLeftX, dcBaseY - dcLeftH - 7 * view.scale);
        ctx.lineTo(dcLeftX + 46 * view.scale, dcBaseY - dcLeftH + 12 * view.scale);
        ctx.stroke();

        // Warm morning courtyard terracotta brick wall across full width
        ctx.fillStyle = '#D7BE9D';
        ctx.fillRect(0, wallY, w, groundLineY - wallY + 4);
        ctx.fillStyle = '#C5A680';
        ctx.fillRect(0, wallY, w, 6.5 * view.scale);
        ctx.strokeStyle = 'rgba(116, 86, 58, 0.34)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, wallY);
        ctx.lineTo(w, wallY);
        const rowH = Math.max(9, 12 * view.scale);
        const brickW = Math.max(24, 30 * view.scale);
        let rowIdx = 0;
        for (let ry = wallY + rowH; ry < groundLineY; ry += rowH) {
          ctx.moveTo(0, ry);
          ctx.lineTo(w, ry);
          const off = (rowIdx % 2) * (brickW * 0.5);
          for (let bx = off; bx < w; bx += brickW) {
            ctx.moveTo(bx, ry - rowH);
            ctx.lineTo(bx, ry);
          }
          rowIdx += 1;
        }
        ctx.stroke();

        // Wooden clothesline pole & swaying linen garments on left flank (shifted cleanly clear of elevation ruler!)
        const activeRulerX = getRulerX();
        const lineX1 = view.isDesktop
          ? activeRulerX - 102
          : (view.isLandscapePhone ? activeRulerX - 68 : 32);
        const lineX2 = view.isDesktop
          ? activeRulerX - 20
          : (view.isLandscapePhone ? activeRulerX - 12 : Math.min(126, w * 0.34));
        const poleTop = wallY - 46 * view.scale;
        ctx.strokeStyle = '#6E553D';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lineX1, wallY); ctx.lineTo(lineX1, poleTop);
        ctx.moveTo(lineX2, wallY); ctx.lineTo(lineX2, poleTop + 4);
        ctx.stroke();
        ctx.strokeStyle = '#8F7A64';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(lineX1, poleTop + 5);
        ctx.quadraticCurveTo((lineX1 + lineX2) * 0.5, poleTop + 14, lineX2, poleTop + 9);
        ctx.stroke();

        const sway = Math.sin(t * 2.1) * 3 + world.windPreview * 0.016;
        const clothColors = ['#F5EFE1', '#7FA1B8', '#E3B878'];
        for (let c = 0; c < 3; c++) {
          const cx = lerp(lineX1 + 12, lineX2 - 14, c / 2);
          const cy = poleTop + 10 + (c === 1 ? 3 : 0);
          ctx.fillStyle = clothColors[c];
          ctx.strokeStyle = 'rgba(36, 27, 22, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx - 6, cy);
          ctx.lineTo(cx + 6, cy);
          ctx.lineTo(cx + 7 + sway, cy + 16 * view.scale);
          ctx.lineTo(cx - 5 + sway, cy + 16 * view.scale);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Napping striped orange tabby cat on right courtyard wall (tail synchronized to 112 BPM!)
        const catX = view.isDesktop
          ? view.originX + 188
          : (view.isLandscapePhone ? view.originX + Math.round(165 * view.scale) : w - 50);
        const catY = wallY;
        const catS = view.scale;
        const breathe = Math.sin(t * 2.4) * 0.8 * catS;
        ctx.fillStyle = '#DE8435';
        ctx.strokeStyle = '#241B16';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(catX, catY - 5 * catS, 14 * catS, 7.5 * catS + breathe, 0, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Tabby stripes
        ctx.strokeStyle = '#A85216';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(catX - 5 * catS, catY - 12 * catS); ctx.lineTo(catX - 4 * catS, catY - 6 * catS);
        ctx.moveTo(catX, catY - 12.5 * catS); ctx.lineTo(catX + 1 * catS, catY - 6 * catS);
        ctx.moveTo(catX + 5 * catS, catY - 11 * catS); ctx.lineTo(catX + 6 * catS, catY - 6 * catS);
        ctx.stroke();

        // Cat head & ears
        ctx.fillStyle = '#E59142';
        ctx.strokeStyle = '#241B16';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(catX - 11 * catS, catY - 6 * catS, 5.6 * catS, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const earTwitch = beatState && beatState.beatPulse > 0.72 ? 1.4 : 0;
        ctx.beginPath();
        ctx.moveTo(catX - 14 * catS, catY - 10 * catS);
        ctx.lineTo(catX - 15 * catS, catY - (15 + earTwitch) * catS);
        ctx.lineTo(catX - 10 * catS, catY - 11 * catS);
        ctx.fill();
        ctx.stroke();

        // Hanging tail wagging strictly on 112 BPM groove!
        const bp = beatState ? beatState.beatPhase : ((t * (112 / 60)) % 1);
        const bIdx = beatState ? beatState.beatIndex : Math.floor(t * (112 / 60));
        const tailDir = (bIdx % 2 === 0) ? 1 : -1;
        const tailWag = Math.sin(bp * Math.PI) * 4.5 * tailDir * catS;
        ctx.strokeStyle = '#DE8435';
        ctx.lineWidth = 3 * catS;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(catX + 12 * catS, catY - 2 * catS);
        ctx.quadraticCurveTo(catX + 18 * catS + tailWag, catY + 8 * catS, catX + 14 * catS + tailWag * 1.2, catY + 15 * catS);
        ctx.stroke();

        // Seamless workshop flagstone floor extending all the way through bottom safe zone!
        ctx.fillStyle = '#CEBDA0';
        ctx.fillRect(0, groundLineY, w, h - groundLineY + 12);
        ctx.fillStyle = '#B8A280';
        ctx.fillRect(0, groundLineY, w, 4);
        ctx.strokeStyle = 'rgba(72, 56, 40, 0.22)';
        ctx.lineWidth = 1;
        for (let gx = (view.originX % 64) - 64; gx < w + 64; gx += 64) {
          ctx.beginPath();
          ctx.moveTo(gx, groundLineY + 4);
          ctx.lineTo(gx - 22, h);
          ctx.stroke();
        }
        ctx.restore();
      }

      // --- Chalk Wind Ribbons across playfield (0.8s preview of wind shifts!) ---
      const preview = world.windPreview;
      if (state.phase === 'playing' && Math.abs(preview) > 12) {
        ctx.save();
        const dir = Math.sign(preview);
        const mag = clamp(Math.abs(preview) / 280, 0.15, 1);
        ctx.strokeStyle = altMeters > 50
          ? 'rgba(250, 246, 236, ' + (0.24 + mag * 0.34).toFixed(2) + ')'
          : 'rgba(255, 252, 244, ' + (0.30 + mag * 0.38).toFixed(2) + ')';
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        const ribbonCount = 5;
        for (let i = 0; i < ribbonCount; i++) {
          const speed = (65 + mag * 155 + i * 18) * dir;
          const rawX = (t * speed + i * 137) % (w + 160);
          const rx = rawX < -80 ? rawX + w + 160 : rawX;
          const ry = view.playTop + 42 + i * ((view.playH - 80) / ribbonCount);
          const len = 38 + mag * 54;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.quadraticCurveTo(
            rx + dir * len * 0.5,
            ry - 6 * Math.sin(t * 4 + i),
            rx + dir * len,
            ry + 3 * Math.cos(t * 3 + i)
          );
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // ======================== 5. Hand-Penciled Left Elevation Ruler (Hidden in Title State!) ========================
    function getRulerX() {
      if (view.isDesktop) return Math.max(306, view.originX - 216);
      if (view.isLandscapePhone) return Math.max(214, Math.round(view.originX - 172 * view.scale - 38));
      return 10;
    }

    function drawElevationRuler(world, state) {
      const rulerX = getRulerX();
      const topY = view.playTop + 8;
      const botY = view.groundScreenY - 6;
      const altMeters = Math.max(0, world.cameraY * 0.11);
      const isDarkSky = altMeters > 55;
      const inkCol = isDarkSky ? 'rgba(244, 236, 220, 0.56)' : 'rgba(62, 50, 38, 0.48)';
      const boldCol = isDarkSky ? 'rgba(252, 245, 228, 0.85)' : 'rgba(46, 36, 28, 0.72)';

      const coachActive = !!(
        state &&
        state.phase === 'playing' &&
        !world.ending.active &&
        !world.sealing.active &&
        !state.hasSealedOnce &&
        state.sealedTiers.length === 0 &&
        world.playerDropCount < 4
      );
      const showWindBadge = !view.isWide && !coachActive;
      const windCenterY = topY + 12;
      const windBadgeBot = windCenterY + 9;
      // Keep ticks and labels strictly below wind badge bottom + >=8px padding so e.g. 60m NEVER overlaps wind badge!
      const tickTopY = showWindBadge ? (windBadgeBot + 6) : topY;
      const labelSafeTopY = showWindBadge ? (windBadgeBot + 14) : (topY + 4);

      ctx.save();
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rulerX, tickTopY);
      ctx.lineTo(rulerX, botY);
      ctx.stroke();

      const minWorldY = world.cameraY;
      const maxWorldY = world.cameraY + view.playH / view.scale;
      const minM = Math.max(0, Math.floor((minWorldY - 26) * 0.11 / 5) * 5);
      const maxM = Math.ceil((maxWorldY - 26) * 0.11 / 5) * 5;

      ctx.font = '700 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      for (let m = minM; m <= maxM; m += 5) {
        const wy = 26 + m / 0.11;
        const sy = view.groundScreenY - (wy - world.cameraY) * view.scale;
        if (sy < tickTopY || sy > botY) continue;
        const isMajor = m % 15 === 0;
        ctx.strokeStyle = isMajor ? boldCol : inkCol;
        ctx.beginPath();
        ctx.moveTo(rulerX, sy);
        ctx.lineTo(rulerX + (isMajor ? 11 : 6), sy);
        ctx.stroke();
        if (isMajor && sy >= labelSafeTopY) {
          ctx.fillStyle = boldCol;
          ctx.fillText(m + 'm', rulerX + 14, sy);
        }
      }

      // Live draftsman height marker triangle
      const curTopY = world.getStackTopY();
      const curSy = clamp(view.groundScreenY - (curTopY - world.cameraY) * view.scale, tickTopY + 4, botY - 6);
      ctx.fillStyle = '#C43628';
      ctx.beginPath();
      ctx.moveTo(rulerX + 1, curSy);
      ctx.lineTo(rulerX - 6, curSy - 4);
      ctx.lineTo(rulerX - 6, curSy + 4);
      ctx.closePath();
      ctx.fill();

      // Compact hand-inked wind pennant on mobile portrait
      if (showWindBadge) {
        const dir = world.windPreview > 12 ? '→' : (world.windPreview < -12 ? '←' : '·');
        const label = world.windLevel === 0 ? '微风' : (dir + ' ' + world.windLevel + '级风');
        ctx.fillStyle = isDarkSky ? 'rgba(28, 42, 68, 0.72)' : 'rgba(251, 246, 236, 0.86)';
        ctx.strokeStyle = boldCol;
        ctx.lineWidth = 1;
        ctx.fillRect(rulerX + 4, windCenterY - 9, 54, 18);
        ctx.strokeRect(rulerX + 4, windCenterY - 9, 54, 18);
        ctx.fillStyle = boldCol;
        ctx.font = '700 10px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, rulerX + 31, windCenterY + 0.5);
      }

      ctx.restore();
    }

    // ======================== 6. Large Expressive Silhouette Manager (>=38px CSS) ========================
    function drawManager(world, state, beatState, worldX, worldY, angle) {
      const s = view.scale;
      const minLocalScale = Math.max(1.0, (38 / 44) / s);
      const mgr = world.manager;
      const isPanic = world.isPanic && !world.ending.active;

      ctx.save();
      ctx.translate(worldX, -(worldY - world.cameraY));
      ctx.rotate(angle);
      if (minLocalScale > 1.001) {
        ctx.scale(minLocalScale, minLocalScale);
      }

      const drawSilhouette = (drawPathFn) => {
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#FFF9EE';
        ctx.lineWidth = 3.0;
        drawPathFn();
        ctx.stroke();
        ctx.fillStyle = '#1F242D';
        ctx.fill();
      };

      if (!isPanic) {
        // 112 BPM Beat-Synchronized Toe-Tap!
        const bp = beatState ? beatState.beatPhase : ((world.elapsedTime * (112 / 60)) % 1);
        const fastUrgent = state.teaTemp <= 40 && state.phase === 'playing';
        const tapOffset = fastUrgent
          ? Math.max(0, Math.sin(mgr.tapPhase)) * 2.8
          : Math.max(0, Math.sin(bp * Math.PI * 2)) * 2.1;
        const lean = fastUrgent ? Math.sin(mgr.tapPhase * 0.5) * 0.04 : 0;
        ctx.rotate(lean);

        drawSilhouette(() => {
          ctx.beginPath();
          ctx.moveTo(-4, -14); ctx.lineTo(-6, -1); ctx.lineTo(-9, 0); ctx.lineTo(-1, 0); ctx.lineTo(-0.5, -14);
          ctx.moveTo(1, -14); ctx.lineTo(3.5, -tapOffset - 1); ctx.lineTo(9.5, -tapOffset); ctx.lineTo(9.5, -tapOffset + 1); ctx.lineTo(2.5, -tapOffset + 1); ctx.lineTo(5.5, -14);
          ctx.moveTo(-8.5, -12);
          ctx.lineTo(-9.5, -19);
          ctx.lineTo(-6.5, -29.5);
          ctx.lineTo(6.5, -29.5);
          ctx.lineTo(7.8, -11.5);
          ctx.closePath();
        });

        // Subtle crimson tie accent
        ctx.fillStyle = '#C43628';
        ctx.beginPath();
        ctx.moveTo(0, -28.5);
        ctx.lineTo(1.8, -22);
        ctx.lineTo(0, -19.5);
        ctx.lineTo(-1.8, -22);
        ctx.closePath();
        ctx.fill();

        // Sculpted head + classic hair tuft
        drawSilhouette(() => {
          ctx.beginPath();
          ctx.arc(0, -36.5, 5.8, 0, Math.PI * 2);
          ctx.moveTo(-5.5, -38.5);
          ctx.quadraticCurveTo(-2, -44.2, 4.8, -40.5);
          ctx.lineTo(2, -39);
          ctx.closePath();
        });

        // Circular spectacles
        ctx.strokeStyle = '#FFF9EE';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(2.6, -37.2, 2.2, 0, Math.PI * 2);
        ctx.stroke();

        // Poised arm holding blue-and-white porcelain teacup
        const cupX = 14;
        const cupY = -26 + mgr.coldTeaProgress * 18;
        ctx.strokeStyle = '#FFF9EE';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(4, -27);
        ctx.lineTo(cupX - 3, cupY + 2);
        ctx.stroke();
        ctx.strokeStyle = '#1F242D';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        const cupJump = world.teaSpillTimer > 0 ? Math.sin((world.teaSpillTimer / 0.72) * Math.PI) * 10 : 0;
        const cupRot = world.teaSpillTimer > 0 ? Math.sin(world.elapsedTime * 34) * 0.42 : 0;
        drawPorcelainTeacup(cupX, cupY - cupJump, cupRot, state.teaTemp > 40 && !world.ending.active && world.teaSpillTimer <= 0, world.elapsedTime);

        // Anime lens glint after 90ms teacup catch
        if (mgr.glintTimer > 0) {
          const gp = mgr.glintTimer / 0.54;
          const gr = 13 * Math.sin(gp * Math.PI);
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(2.6 - gr, -37.2); ctx.lineTo(2.6 + gr, -37.2);
          ctx.moveTo(2.6, -37.2 - gr); ctx.lineTo(2.6, -37.2 + gr);
          ctx.stroke();
        }
      } else {
        // PANIC SCRAMBLE: clinging to upper block rim, 12Hz kicking legs, spinning airborne teacup
        const clingDir = world.theta >= 0 ? -1 : 1;
        const kick1 = Math.sin(mgr.kickPhase) * 6;
        const kick2 = Math.sin(mgr.kickPhase + Math.PI) * 6;

        ctx.save();
        ctx.scale(clingDir, 1);

        drawSilhouette(() => {
          ctx.beginPath();
          ctx.moveTo(-12, -10);
          ctx.lineTo(8, -16);
          ctx.lineTo(11, -7);
          ctx.lineTo(-9, -2);
          ctx.closePath();
          ctx.moveTo(-10, -7);
          ctx.lineTo(-22, -12 + kick1);
          ctx.lineTo(-24, -7 + kick1);
          ctx.lineTo(-10, -3);
          ctx.closePath();
          ctx.moveTo(-10, -6);
          ctx.lineTo(-21, -4 + kick2);
          ctx.lineTo(-23, 1 + kick2);
          ctx.lineTo(-9, -2);
          ctx.closePath();
        });

        ctx.strokeStyle = '#FFF9EE';
        ctx.lineWidth = 4.4;
        ctx.beginPath();
        ctx.moveTo(7, -12); ctx.lineTo(15, 1);
        ctx.stroke();
        ctx.strokeStyle = '#1F242D';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        drawSilhouette(() => {
          ctx.beginPath();
          ctx.arc(13, -18, 6.2, 0, Math.PI * 2);
        });

        ctx.strokeStyle = '#FFF9EE';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(15.2, -19.5, 2.3, 0, Math.PI * 2);
        ctx.stroke();

        ctx.restore();

        // Spinning airborne porcelain teacup overhead
        drawPorcelainTeacup(mgr.cupAirX, -28 - mgr.cupAirY, mgr.cupAngle, false, world.elapsedTime);
      }

      ctx.restore();
    }

    function drawPorcelainTeacup(x, y, rot, hasSteam, t) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#241B16';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(0, 4.5, 8.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(-6.5, -5.5);
      ctx.lineTo(6.5, -5.5);
      ctx.quadraticCurveTo(6.0, 3.8, 0, 4.0);
      ctx.quadraticCurveTo(-6.0, 3.8, -6.5, -5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#2557A7';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-5.8, -3.5);
      ctx.lineTo(5.8, -3.5);
      ctx.stroke();
      ctx.fillStyle = '#2557A7';
      ctx.beginPath();
      ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#C97B22';
      ctx.beginPath();
      ctx.ellipse(0, -5.5, 5.5, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();

      if (hasSteam) {
        ctx.strokeStyle = 'rgba(255, 253, 246, 0.88)';
        ctx.lineWidth = 1.35;
        ctx.lineCap = 'round';
        for (let i = -1; i <= 1; i++) {
          const sx = i * 3.6;
          const phase = t * 3.2 + i * 1.4;
          ctx.beginPath();
          ctx.moveTo(sx, -8);
          ctx.quadraticCurveTo(sx + Math.sin(phase) * 2.5, -14, sx - Math.sin(phase) * 2.2, -21);
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    // ======================== 7. Unambiguous, Crosshair-Dodging Panic Rescue Sign (Screen Space) ========================
    function drawPanicRescueSign(world, state) {
      const bare = state.bareLayers;
      if (!world.isPanic || world.ending.active || bare.length === 0) return;

      const s = view.scale;
      const top = bare[bare.length - 1];
      const counterSide = -Math.sign(world.theta || 1);
      const punchPx = world.camPunchY * 0.45 * s;

      // Exact center of the highlighted warm-gold counterweight landing zone on the top block
      const zoneLocalX = counterSide * (top.w * 0.30);
      const cosA = Math.cos(world.topSurfaceAngle);
      const sinA = Math.sin(world.topSurfaceAngle);
      const zoneWorldX = world.topSurfaceX + zoneLocalX * cosA;
      const zoneWorldY = world.topSurfaceY - zoneLocalX * sinA;
      const zoneScreenX = view.originX + zoneWorldX * s;
      const zoneScreenY = view.groundScreenY - (zoneWorldY - world.cameraY) * s + punchPx;

      const topScreenX = view.originX + world.topSurfaceX * s;
      const topScreenY = view.groundScreenY - (world.topSurfaceY - world.cameraY) * s + punchPx;

      const signW = 96;
      const signH = 26;
      // Anchor right above counterweight zone, nudged gently outward so Manager silhouette stays clear
      let signX = clamp(zoneScreenX + counterSide * 18 * s, signW * 0.5 + 10, view.cssW - signW * 0.5 - 10);
      let baseSignY = zoneScreenY - 38 * s;

      // Dynamically dodge the live landing crosshair '+' by lifting smoothly +26px if overlapping horizontally!
      const pred = world.getPredictedLanding(false);
      const predScreenX = view.originX + pred.x * s;
      const dxCross = Math.abs(signX - predScreenX);
      const overlapSpan = signW * 0.5 + 16;
      const dodgeLift = dxCross < overlapSpan ? 26 * (1 - dxCross / overlapSpan) : 0;

      // Also keep spinning airborne teacup 100% unobstructed
      const cupScreenX = topScreenX + world.manager.cupAirX * s;
      const cupScreenY = topScreenY - (28 + world.manager.cupAirY) * s;
      if (Math.abs(signX - cupScreenX) < signW * 0.5 + 14 && Math.abs((baseSignY - dodgeLift) - cupScreenY) < 26) {
        signX = clamp(signX + counterSide * 34 * s, signW * 0.5 + 10, view.cssW - signW * 0.5 - 10);
      }

      const bounceY = Math.sin(world.elapsedTime * 12) * 3.0;
      const signY = clamp(baseSignY - dodgeLift + bounceY, view.playTop + 26, view.groundScreenY - 46);
      const critical = Math.abs(world.thetaDeg) >= 16.0;

      ctx.save();
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

      const rx = signX - signW * 0.5;
      const ry = signY - signH * 0.5;

      // Subtle dashed gold guide line linking sign straight to the counterweight landing band
      ctx.strokeStyle = 'rgba(242, 196, 90, 0.78)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(signX, ry + signH);
      ctx.lineTo(zoneScreenX, zoneScreenY - 7 * s);
      ctx.stroke();
      ctx.setLineDash([]);

      // Dark-charcoal high-contrast pill (> 12:1 contrast against ALL sky stages!)
      ctx.fillStyle = critical ? '#7E1710' : '#1E1714';
      ctx.strokeStyle = '#F2C45A';
      ctx.lineWidth = 2.0;
      ctx.fillRect(rx, ry, signW, signH);
      ctx.strokeRect(rx, ry, signW, signH);

      // Crisp inner highlight frame
      ctx.strokeStyle = 'rgba(255, 245, 206, 0.35)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(rx + 2, ry + 2, signW - 4, signH - 4);

      ctx.fillStyle = '#FFF4C8';
      ctx.font = '800 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▼ 反压救杯!', signX, signY + 0.5);

      ctx.restore();
    }

      // Subtle in-world tilt pill on the leaning side (opposite counterweight rescue sign, zero overlap!)
    function drawTowerTiltBadge(world, state) {
      const bare = state.bareLayers;
      if (state.phase !== 'playing' || world.ending.active || bare.length === 0) return;
      const tilt = world.getTiltStatus();
      if (tilt.absDeg < 3.5) return;

      const s = view.scale;
      const punchPx = world.camPunchY * 0.45 * s;
      const top = bare[bare.length - 1];
      const leanSide = Math.sign(tilt.deg || 1);
      const topScreenX = view.originX + world.topSurfaceX * s;
      const topScreenY = view.groundScreenY - (world.topSurfaceY - world.cameraY) * s + punchPx;

      const text = tilt.zone === 'danger'
        ? (bare.length >= 3 ? ('危斜 ' + tilt.absDeg.toFixed(1) + '° · 7折可封') : ('危斜 ' + tilt.absDeg.toFixed(1) + '°'))
        : ('微斜 ' + tilt.absDeg.toFixed(1) + '°');

      ctx.save();
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(text).width;
      const pw = tw + 12;
      const ph = 20;
      const px = clamp(topScreenX + leanSide * (top.w * 0.5 * s + pw * 0.5 + 8), pw * 0.5 + 8, view.cssW - pw * 0.5 - 8);
      const py = clamp(topScreenY - 12 * s, view.playTop + 26, view.groundScreenY - 36);

      ctx.fillStyle = tilt.zone === 'danger' ? 'rgba(143, 29, 20, 0.92)' : 'rgba(138, 86, 8, 0.90)';
      ctx.strokeStyle = tilt.zone === 'danger' ? '#FFD07A' : '#FFF3C4';
      ctx.lineWidth = 1.4;
      ctx.fillRect(px - pw * 0.5, py - ph * 0.5, pw, ph);
      ctx.strokeRect(px - pw * 0.5, py - ph * 0.5, pw, ph);

      ctx.fillStyle = '#FFFDF5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, px, py + 0.5);
      ctx.restore();
    }

    // ======================== 8. Main Frame Renderer ========================
    function render(world, state, beatState) {
      const dpr = view.dpr;
      const s = view.scale;

      // Pass 1: Full-Bleed Sky, Sun Halo, Clouds, Courtyard & Parallax (strictly uniform dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFullBleedBackground(world, state, beatState);

      // Hide left elevation ruler & wind badge on Title screen for gallery-clean poster framing!
      if (state.phase !== 'title') {
        drawElevationRuler(world, state);
      }

      let shakeX = 0;
      let shakeY = 0;
      if (world.shakeTimer > 0) {
        const mag = world.shakeMag * (world.shakeTimer / 0.25);
        shakeX = (Math.random() - 0.5) * mag;
        shakeY = (Math.random() - 0.5) * mag;
      }

      const punchPx = world.camPunchY * 0.45 * s;

      // Pass 2: Strictly Uniform Logical World Space (scaleX === scaleY === s * dpr)
      ctx.setTransform(s * dpr, 0, 0, s * dpr, (view.originX + shakeX) * dpr, (view.groundScreenY + shakeY + punchPx) * dpr);

      const camY = world.cameraY;

      // --- A. Crimson Velvet Construction Pedestal ---
      const pedTopDrawY = -(world.PEDESTAL_TOP_Y - camY);
      if (pedTopDrawY < 260) {
        // Architectural limestone plinth step
        ctx.fillStyle = '#E8DBC2';
        ctx.strokeStyle = '#241B16';
        ctx.lineWidth = 1.8;
        ctx.fillRect(-84, pedTopDrawY + 18, 168, 10);
        ctx.strokeRect(-84, pedTopDrawY + 18, 168, 10);

        // Rich crimson velvet pedestal block
        ctx.fillStyle = '#9C2621';
        ctx.fillRect(-74, pedTopDrawY, 148, 19);
        ctx.fillStyle = '#BC3830';
        ctx.fillRect(-72, pedTopDrawY + 2, 144, 5);
        ctx.fillStyle = '#E2B654';
        ctx.fillRect(-74, pedTopDrawY, 148, 3);
        ctx.strokeStyle = '#241B16';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(-74, pedTopDrawY, 148, 19);

        // Engraved brass plaque
        ctx.fillStyle = '#F5D482';
        ctx.fillRect(-30, pedTopDrawY + 5.5, 60, 10);
        ctx.strokeStyle = '#5C3C0E';
        ctx.lineWidth = 1;
        ctx.strokeRect(-30, pedTopDrawY + 5.5, 60, 10);
        ctx.fillStyle = '#3B2508';
        ctx.font = 'bold 7.8px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('顶奢奠基座', 0, pedTopDrawY + 10.8);
      }

      // --- B. Sealed Luxury Tiers (SINGLE drawImage per tier from offscreen baked cache!) ---
      let tierBottomY = world.PEDESTAL_TOP_Y;
      for (let i = 0; i < state.sealedTiers.length; i++) {
        const rec = state.sealedTiers[i];
        let baked = bakedTiers[i];
        if (!baked || baked.tierIndex !== rec.tierIndex) {
          baked = bakeSealedTier(rec);
        }
        const topWorldY = tierBottomY + rec.tierHeight;
        const drawTopY = -(topWorldY - camY) - 6;
        if (drawTopY < view.playH / s + 140 && drawTopY + baked.h > -(view.playH / s) - 180) {
          ctx.drawImage(baked.canvas, -baked.w * 0.5, drawTopY, baked.w, baked.h);
        }
        tierBottomY = topWorldY;
      }

      // --- C. Active Bare Stack (prevAng Arc Seated — exact effSqY, ZERO Inter-Layer Gap!) ---
      const bare = state.bareLayers;
      while (layerRenderPos.length < bare.length) {
        layerRenderPos.push({ x: 0, y: 0, w: 0, h: 0, angle: 0 });
      }

      for (let i = 0; i < bare.length; i++) {
        const L = bare[i];
        const tr = world.bareTransforms[i];
        if (!tr) continue;

        const drawX = tr.x;
        const drawY = -(tr.y - camY);
        const sqY = tr.effSqY || (L.squashY || 1.0);
        const sqX = 1 + (1 - sqY) * 0.55;
        drawMaterialSprite(ctx, L.type, drawX, drawY, tr.angle, sqX, sqY);

        const posSlot = layerRenderPos[i];
        posSlot.x = drawX;
        posSlot.y = drawY;
        posSlot.w = L.w;
        posSlot.h = tr.h;
        posSlot.angle = tr.angle;

        // Bold glossy X-wrapped yellow packing tape on welded layers
        if (L.welded) {
          ctx.save();
          ctx.translate(drawX, drawY);
          ctx.rotate(tr.angle);
          drawGlossyXTrap(ctx, 0, 0, L.w, tr.h, 5.2);
          ctx.restore();
        }
      }

      // Beat-synced gold-foil (steady 100%) or warm amber (tilted 70% discount) halo along top edge when Seal-Ready!
      if (world.canSealNow() && bare.length > 0) {
        const top = bare[bare.length - 1];
        const bp = beatState ? beatState.beatPulse : 0;
        const tiltedSeal = world.isTiltedForSeal();
        ctx.save();
        ctx.translate(world.topSurfaceX, -(world.topSurfaceY - camY));
        ctx.rotate(world.topSurfaceAngle);
        const hw = top.w * 0.49;
        ctx.fillStyle = tiltedSeal
          ? 'rgba(232, 138, 44, ' + (0.30 + bp * 0.38).toFixed(3) + ')'
          : 'rgba(246, 206, 92, ' + (0.28 + bp * 0.42).toFixed(3) + ')';
        ctx.fillRect(-hw, -4.5, hw * 2, 5.5);
        ctx.strokeStyle = tiltedSeal
          ? 'rgba(255, 224, 152, ' + (0.62 + bp * 0.36).toFixed(3) + ')'
          : 'rgba(255, 250, 224, ' + (0.56 + bp * 0.42).toFixed(3) + ')';
        ctx.lineWidth = 1.8;
        if (tiltedSeal) ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(-hw + 1, -1.5);
        ctx.lineTo(hw - 1, -1.5);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Active animated diagonal yellow tape straps (from Tape Heavy Slam)
      for (let i = 0; i < world.tapeStrapPool.length; i++) {
        const st = world.tapeStrapPool[i];
        if (!st.active) continue;
        if (st.layerStart >= bare.length || st.layerEnd >= bare.length) continue;
        const pA = layerRenderPos[st.layerStart];
        const pB = layerRenderPos[st.layerEnd];
        if (!pA || !pB) continue;
        const x1 = pA.x + st.side * (pA.w * 0.36);
        const y1 = pA.y + pA.h * 0.28;
        const x2 = pB.x - st.side * (pB.w * 0.32);
        const y2 = pB.y - pB.h * 0.28;
        const cx = lerp(x1, x2, st.progress);
        const cy = lerp(y1, y2, st.progress);
        ctx.strokeStyle = '#241B16';
        ctx.lineWidth = 7.4;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(cx, cy);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(244, 190, 44, 0.94)';
        ctx.lineWidth = 5.2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 248, 212, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Spring straightening elastic wave visual
      if (world.springWaveTimer > 0) {
        const wp = 1 - world.springWaveTimer / 0.42;
        const wy = -(world.springWaveY - wp * 60 - camY);
        ctx.save();
        ctx.strokeStyle = 'rgba(42, 99, 143, ' + (1 - wp).toFixed(2) + ')';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.ellipse(world.topSurfaceX, wy, 36 + wp * 36, 8 + wp * 5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Warm Gold Counterweight Landing Zone Band on top block during Panic
      if (world.isPanic && !world.ending.active && bare.length > 0) {
        const top = bare[bare.length - 1];
        const counterSide = -Math.sign(world.theta || 1);
        const pulse = 0.55 + 0.45 * Math.sin(world.elapsedTime * 12);
        ctx.save();
        ctx.translate(world.topSurfaceX, -(world.topSurfaceY - camY));
        ctx.rotate(world.topSurfaceAngle);
        const gx = counterSide > 0 ? 4 : -(top.w * 0.5);
        ctx.fillStyle = 'rgba(245, 192, 64, ' + (0.42 + pulse * 0.4).toFixed(2) + ')';
        ctx.strokeStyle = '#FFF9DC';
        ctx.lineWidth = 1.8;
        ctx.fillRect(gx, -7, top.w * 0.5 - 4, 7);
        ctx.strokeRect(gx, -7, top.w * 0.5 - 4, 7);
        ctx.restore();
      }

      // --- D. 280ms Golden Seal Velvet Curtain Transform Animation ---
      if (world.sealing.active) {
        const prog = clamp(world.sealing.timer / world.sealing.duration, 0, 1);
        const startDrawY = -(world.sealing.startY - camY);
        const animH = Math.max(world.sealing.bareHeight, world.sealing.tierHeight);
        const topDrawY = startDrawY - animH;
        const curtainBottom = topDrawY + animH * prog;

        const rec = world.sealing.tierRecord;
        if (rec) {
          const bIdx = rec.tierIndex - 1;
          let baked = bakedTiers[bIdx];
          if (!baked || baked.tierIndex !== rec.tierIndex) {
            baked = bakeSealedTier(rec);
          }
          ctx.save();
          ctx.beginPath();
          ctx.rect(-95, topDrawY - 8, 190, Math.max(1, animH * prog + 10));
          ctx.clip();
          ctx.drawImage(baked.canvas, -baked.w * 0.5, topDrawY - 6, baked.w, baked.h);
          ctx.restore();
        }

        const bandH = 20;
        ctx.fillStyle = '#9C221E';
        ctx.strokeStyle = '#241B16';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-82, curtainBottom - bandH * 0.5, 164, bandH);
        ctx.strokeRect(-82, curtainBottom - bandH * 0.5, 164, bandH);
        ctx.fillStyle = '#F2C957';
        ctx.fillRect(-82, curtainBottom + bandH * 0.5 - 4, 164, 4);
      }

      // --- E. Expressive Silhouette Manager + Blue-and-White Porcelain Teacup ---
      if (!world.ending.active || world.ending.reason === 'tea_cold') {
        const mgrY = world.sealing.active
          ? world.sealing.startY + world.sealing.tierHeight
          : world.topSurfaceY;
        const mgrX = world.sealing.active ? 0 : world.topSurfaceX;
        const mgrAng = world.sealing.active ? 0 : world.topSurfaceAngle;
        drawManager(world, state, beatState, mgrX, mgrY, mgrAng);
      }

      // --- F. Falling Active Block (with Hydraulic Slam Speed Streaks) ---
      if (world.falling.active) {
        const f = world.falling;
        const fDrawY = -(f.y - camY);
        if (f.mode === 'slam') {
          ctx.strokeStyle = 'rgba(244, 194, 66, 0.80)';
          ctx.lineWidth = 2.5;
          const trailTop = -(f.trailY - camY);
          ctx.beginPath();
          ctx.moveTo(f.x - f.w * 0.36, trailTop); ctx.lineTo(f.x - f.w * 0.36, fDrawY - f.h * 0.5);
          ctx.moveTo(f.x, trailTop - 10); ctx.lineTo(f.x, fDrawY - f.h * 0.5);
          ctx.moveTo(f.x + f.w * 0.36, trailTop); ctx.lineTo(f.x + f.w * 0.36, fDrawY - f.h * 0.5);
          ctx.stroke();
        }
        drawMaterialSprite(ctx, f.type, f.x, fDrawY, 0, f.mode === 'slam' ? 0.94 : 1, f.mode === 'slam' ? 1.08 : 1);
      }

      // --- G. Overhead Brass Crane, Double-V Steel Cables & Live Wind-Predicted Crosshair '+' ---
      if (!world.ending.active) {
        const railDrawY = -(world.craneRailY - camY);
        const blockDrawY = -(world.craneBlockY - camY);

        // Overhead steel-brass I-beam rail with hazard ends
        ctx.fillStyle = '#4A4038';
        ctx.fillRect(-132, railDrawY - 5, 264, 10);
        ctx.fillStyle = '#C9983A';
        ctx.fillRect(-132, railDrawY - 2, 264, 4);
        ctx.fillStyle = '#E8AA22';
        ctx.fillRect(-132, railDrawY - 5, 16, 10);
        ctx.fillRect(116, railDrawY - 5, 16, 10);
        ctx.strokeStyle = '#241B16';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-132, railDrawY - 5, 264, 10);
        ctx.fillStyle = '#241B16';
        ctx.fillRect(-136, railDrawY - 8, 6, 16);
        ctx.fillRect(130, railDrawY - 8, 6, 16);

        // Rolling brass trolley carriage
        const cx = world.craneX;
        ctx.fillStyle = '#D9A53E';
        ctx.strokeStyle = '#241B16';
        ctx.lineWidth = 1.6;
        ctx.fillRect(cx - 16, railDrawY - 7, 32, 16);
        ctx.strokeRect(cx - 16, railDrawY - 7, 32, 16);
        ctx.fillStyle = '#332A24';
        ctx.beginPath();
        ctx.arc(cx - 9, railDrawY, 3.2, 0, Math.PI * 2);
        ctx.arc(cx + 9, railDrawY, 3.2, 0, Math.PI * 2);
        ctx.fill();

        // Compact 24x22 Next-Piece Blueprint Preview Tag (shown during active play)
        if (state.phase === 'playing') {
          const nextBoxX = cx + 22;
          const nextBoxY = railDrawY - 9;
          ctx.fillStyle = 'rgba(251, 246, 236, 0.94)';
          ctx.strokeStyle = '#241B16';
          ctx.lineWidth = 1.3;
          ctx.fillRect(nextBoxX, nextBoxY, 24, 22);
          ctx.strokeRect(nextBoxX, nextBoxY, 24, 22);
          drawMaterialSprite(ctx, state.nextPieceType, nextBoxX + 12, nextBoxY + 12, 0, 0.19, 0.19);
        }

        // Main vertical braided steel cable down to brass pulley hook block
        const hookY = world.falling.active ? railDrawY + 34 : blockDrawY - 34;
        ctx.strokeStyle = '#2F2823';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cx, railDrawY + 9);
        ctx.lineTo(cx, hookY);
        ctx.stroke();

        // Brass hook block
        ctx.fillStyle = '#C9942D';
        ctx.strokeStyle = '#241B16';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - 7, hookY - 3);
        ctx.lineTo(cx + 7, hookY - 3);
        ctx.lineTo(cx + 5, hookY + 5);
        ctx.lineTo(cx - 5, hookY + 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Hanging piece with Double-V Steel Hoist Cables & Live Wind-Predicted Crosshair '+'
        if (!world.falling.active && world.craneReloadTimer <= 0 && !world.sealing.active) {
          const mat = Caotai.MATERIALS[state.currentPieceType];
          const swingAng = clamp(-world.craneVx * 0.00055, -0.09, 0.09);

          // Live momentum + wind predicted trajectory arc & honest dashed landing shadow during play
          if (state.phase === 'playing') {
            const pred = world.getPredictedLanding(false);
            const surfaceDrawY = -(pred.surfaceY - camY);
            const pieceBotY = blockDrawY + mat.h * 0.5 + 2;

            if (surfaceDrawY > pieceBotY + 8) {
              const support = world.getSupportSurface();
              const predDeltaX = pred.x - support.worldX;
              const predLocalX = support.prevX + predDeltaX;
              const ovL = Math.max(predLocalX - mat.w * 0.5, support.prevX - support.prevW * 0.5);
              const ovR = Math.min(predLocalX + mat.w * 0.5, support.prevX + support.prevW * 0.5);
              const ovRatio = (ovR - ovL) / mat.w;
              const isAligned = Math.abs(predDeltaX) <= 10;
              const willSlip = ovRatio < 0.34;
              const hasDrift = Math.abs(pred.dxTotal) > 2.0;

              ctx.save();
              ctx.setLineDash([4, 4]);

              // Faint vertical reference line (exact Heavy Slam trajectory) when momentum/wind shifts landing
              if (hasDrift) {
                ctx.strokeStyle = 'rgba(255, 251, 242, 0.30)';
                ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.moveTo(pred.straightX, pieceBotY);
                ctx.lineTo(pred.straightX, surfaceDrawY - 2);
                ctx.stroke();
              }

              // Exact parabolic dashed trajectory accounting for crane horizontal momentum + wind drift
              ctx.strokeStyle = isAligned
                ? 'rgba(56, 158, 92, 0.88)'
                : (willSlip ? 'rgba(196, 54, 40, 0.78)' : 'rgba(232, 168, 42, 0.86)');
              ctx.lineWidth = 1.7;
              ctx.beginPath();
              ctx.moveTo(pred.straightX, pieceBotY);
              const segs = 8;
              for (let k = 1; k <= segs; k++) {
                const u = k / segs;
                const tx = pred.straightX + pred.dxMomentum * u + pred.dxWind * u * u;
                const ty = lerp(pieceBotY, surfaceDrawY - 2, u * u);
                ctx.lineTo(tx, ty);
              }
              ctx.stroke();

              // Honest dashed predicted landing shadow footprint (exact piece width & height!)
              const shadowCx = pred.x;
              const shadowTopY = surfaceDrawY - mat.h;
              ctx.fillStyle = isAligned
                ? 'rgba(72, 174, 106, 0.22)'
                : (willSlip ? 'rgba(196, 54, 40, 0.16)' : 'rgba(232, 168, 56, 0.16)');
              ctx.fillRect(shadowCx - mat.w * 0.5, shadowTopY, mat.w, mat.h);

              ctx.strokeStyle = isAligned
                ? 'rgba(34, 128, 68, 0.94)'
                : (willSlip ? 'rgba(186, 42, 30, 0.88)' : 'rgba(166, 102, 14, 0.88)');
              ctx.lineWidth = 1.6;
              ctx.setLineDash([5, 3]);
              ctx.strokeRect(shadowCx - mat.w * 0.5, shadowTopY, mat.w, mat.h);
              ctx.setLineDash([]);

              // Subtle momentum lead chevron on shadow edge when swinging fast
              if (Math.abs(pred.dxTotal) > 3.5) {
                const dir = Math.sign(pred.dxTotal);
                const tipX = shadowCx + dir * (mat.w * 0.5 + 6);
                const midY = shadowTopY + mat.h * 0.5;
                ctx.strokeStyle = isAligned ? '#228044' : '#B86A0E';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(tipX - dir * 4, midY - 4);
                ctx.lineTo(tipX, midY);
                ctx.lineTo(tipX - dir * 4, midY + 4);
                ctx.stroke();
              }

              // Razor-sharp landing crosshair '+' at predicted center
              const px = pred.x;
              const py = surfaceDrawY - 2;

              if (isAligned) {
                ctx.fillStyle = 'rgba(72, 174, 106, 0.26)';
                ctx.beginPath();
                ctx.arc(px, py, 11.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = 'rgba(255, 226, 124, 0.94)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(px, py, 7.6, 0, Math.PI * 2);
                ctx.stroke();
              }

              ctx.strokeStyle = 'rgba(36, 27, 22, 0.78)';
              ctx.lineWidth = 3.6;
              ctx.beginPath();
              ctx.moveTo(px - 8, py); ctx.lineTo(px + 8, py);
              ctx.moveTo(px, py - 8); ctx.lineTo(px, py + 4);
              ctx.stroke();

              ctx.strokeStyle = isAligned ? '#A9F5B8' : (willSlip ? '#FFABA0' : '#FFE38A');
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.moveTo(px - 7, py); ctx.lineTo(px + 7, py);
              ctx.moveTo(px, py - 7); ctx.lineTo(px, py + 3);
              ctx.stroke();
              ctx.restore();
            }
          }

          // Double-V steel hoist sling cables from hook block down to material shoulders
          const shoulderOff = mat.w * 0.28;
          const attachY = blockDrawY - mat.h * 0.42;
          ctx.strokeStyle = '#2F2823';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx - 2, hookY + 5);
          ctx.lineTo(cx - shoulderOff, attachY);
          ctx.moveTo(cx + 2, hookY + 5);
          ctx.lineTo(cx + shoulderOff, attachY);
          ctx.stroke();

          drawMaterialSprite(ctx, state.currentPieceType, cx, blockDrawY, swingAng, 1, 1);
        }
      }

      // --- H. Debris Rigid Fragments (including flying Blue-and-White Porcelain Teacup!) ---
      for (let i = 0; i < world.debrisPool.length; i++) {
        const d = world.debrisPool[i];
        if (!d.active) continue;
        if (d.type === 'TEACUP') {
          drawPorcelainTeacup(d.x, -(d.y - camY), d.angle, false, world.elapsedTime);
        } else {
          drawMaterialSprite(ctx, d.type, d.x, -(d.y - camY), d.angle, 1, 1);
        }
      }

      // --- I. Peeled "Luxury Marble Wallpaper" Strips ---
      for (let i = 0; i < world.peeledWallpaperPool.length; i++) {
        const wStrip = world.peeledWallpaperPool[i];
        if (!wStrip.active) continue;
        const alpha = 1 - wStrip.life / wStrip.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(wStrip.x, -(wStrip.y - camY));
        ctx.rotate(wStrip.rot);
        ctx.fillStyle = wStrip.color;
        ctx.strokeStyle = '#C79E6B';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-wStrip.w * 0.5, -wStrip.h * 0.5, wStrip.w, wStrip.h);
        ctx.strokeRect(-wStrip.w * 0.5, -wStrip.h * 0.5, wStrip.w, wStrip.h);
        ctx.restore();
      }

      // --- J. Particles & Concentric Rescue Ring ---
      for (let i = 0; i < world.particlePool.length; i++) {
        const p = world.particlePool[i];
        if (!p.active) continue;
        const tFrac = p.life / p.maxLife;
        const alpha = 1 - tFrac;
        const py = -(p.y - camY);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (p.kind === 'ring') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3.2 * alpha;
          ctx.beginPath();
          ctx.arc(p.x, py, p.size, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.kind === 'confetti') {
          ctx.translate(p.x, py);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, py, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // --- K. Floating Tactile Callout Chips (Suppressed during Game Over so banners never peek behind receipt modal) ---
      if (state.phase !== 'gameover') {
        for (let i = 0; i < world.floatTextPool.length; i++) {
          const ft = world.floatTextPool[i];
          if (!ft.active) continue;
          const tFrac = ft.life / ft.maxLife;
          const alpha = tFrac < 0.72 ? 1 : (1 - (tFrac - 0.72) / 0.28);
          const fy = -(ft.y - camY);
          ctx.save();
          ctx.globalAlpha = clamp(alpha, 0, 1);
          ctx.font = '800 ' + Math.round(13 * ft.scale) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
          const tw = ctx.measureText(ft.text).width;
          const pw = tw + 14;
          const ph = 22 * ft.scale;
          ctx.fillStyle = ft.bg;
          ctx.strokeStyle = '#241B16';
          ctx.lineWidth = 1.5;
          ctx.fillRect(ft.x - pw * 0.5, fy - ph * 0.5, pw, ph);
          ctx.strokeRect(ft.x - pw * 0.5, fy - ph * 0.5, pw, ph);
          ctx.fillStyle = ft.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ft.text, ft.x, fy + 0.5);
          ctx.restore();
        }
      }

      // --- L. In-World Leaning-Side Tilt Pill & Zero-Overlap Panic Rescue Sign (Screen Space) ---
      drawTowerTiltBadge(world, state);
      drawPanicRescueSign(world, state);

      // --- M. Electric 90ms Hitstop Speed-Lines + Golden Saucer Ring ---
      if (world.hitstopTimer > 0) {
        const p = 1 - world.hitstopTimer / world.hitstopDuration;
        const ox = view.originX + world.hitstopOriginX * s;
        const oy = view.groundScreenY - (world.hitstopOriginY - camY) * s;
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = 'rgba(255, 250, 232, ' + (0.22 * (1 - p)).toFixed(2) + ')';
        ctx.fillRect(0, 0, view.cssW, view.cssH);

        const maxR = Math.max(view.cssW, view.cssH) * 0.72;
        const innerR = (38 + p * 22) * s;
        ctx.strokeStyle = 'rgba(36, 27, 22, 0.52)';
        ctx.lineWidth = 2.0;
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2 + 0.12;
          ctx.beginPath();
          ctx.moveTo(ox + Math.cos(ang) * innerR, oy + Math.sin(ang) * innerR);
          ctx.lineTo(ox + Math.cos(ang) * maxR, oy + Math.sin(ang) * maxR);
          ctx.stroke();
        }
        ctx.strokeStyle = '#F2C45A';
        ctx.lineWidth = 3.2 * s;
        ctx.beginPath();
        ctx.arc(ox, oy, (16 + p * 44) * s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (world.rescueFlashTimer > 0) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const a = (world.rescueFlashTimer / 0.56) * 0.22;
        ctx.strokeStyle = 'rgba(244, 198, 72, ' + a.toFixed(3) + ')';
        ctx.lineWidth = 12;
        ctx.strokeRect(0, 0, view.cssW, view.cssH);
      }

      // --- N. Coyote Rescue Danger Cinnabar Vignette ---
      if (world.coyoteTimer > 0 && !world.ending.active) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const pulse = 0.14 + 0.14 * Math.sin(world.elapsedTime * 18);
        ctx.strokeStyle = 'rgba(196, 54, 40, ' + pulse.toFixed(3) + ')';
        ctx.lineWidth = 10;
        ctx.strokeRect(0, 0, view.cssW, view.cssH);
      }
    }

    // ======================== 9. Auto-Bounding-Box Certificate Full-Skyscraper Cutaway ========================
    function renderCertificateCutaway(certCanvas, state) {
      if (!certCanvas) return;
      const rect = certCanvas.getBoundingClientRect();
      const cw = Math.max(84, Math.round(rect.width || 110));
      const ch = Math.max(140, Math.round(rect.height || 200));
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      certCanvas.width = Math.round(cw * dpr);
      certCanvas.height = Math.round(ch * dpr);

      const g = certCanvas.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Aged architectural blueprint cream backdrop + fine grid
      g.fillStyle = '#EFE3C8';
      g.fillRect(0, 0, cw, ch);
      g.strokeStyle = 'rgba(116, 94, 68, 0.16)';
      g.lineWidth = 0.8;
      for (let gx = 10; gx < cw; gx += 12) {
        g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, ch); g.stroke();
      }
      for (let gy = 10; gy < ch; gy += 12) {
        g.beginPath(); g.moveTo(0, gy); g.lineTo(cw, gy); g.stroke();
      }

      const tiers = state.sealedTiers;
      const topBare = state.collapsedSnapshot.length > 0 ? state.collapsedSnapshot : state.bareLayers;

      // Pass 1: Compute EXACT rotated world-space bounding box [minX, maxX, minY, maxY] across pedestal + ALL tiers + ALL bare layers!
      let minX = -80;
      let maxX = 80;
      let minY = 0;
      let maxY = 20; // pedestal height

      let cursorWorldY = 20;
      for (let i = 0; i < tiers.length; i++) {
        minX = Math.min(minX, -83);
        maxX = Math.max(maxX, 83);
        cursorWorldY += tiers[i].tierHeight;
        maxY = Math.max(maxY, cursorWorldY + 6);
      }

      // Simulate bare layers using prevAng arc seating so bounding box matches exact rendered tilted shape
      const bareGeom = [];
      let prevX = 0;
      let prevY = cursorWorldY;
      let prevLocalX = 0;
      let prevAng = 0;

      for (let i = 0; i < topBare.length; i++) {
        const L = topBare[i];
        const ang = (L.frozenAngle || 0) * 0.85;
        const relDx = L.localX - prevLocalX;
        const botX = prevX + relDx * Math.cos(prevAng);
        const botY = prevY - relDx * Math.sin(prevAng);
        const cx = botX + (L.h * 0.5) * Math.sin(ang);
        const cy = botY + (L.h * 0.5) * Math.cos(ang);

        bareGeom.push({ L, cx, cy, ang });

        // Exact rotated bounding corners of this layer
        const hw = L.w * 0.5 + 4;
        const hh = L.h * 0.5 + 4;
        const ca = Math.abs(Math.cos(ang));
        const sa = Math.abs(Math.sin(ang));
        const extX = hw * ca + hh * sa;
        const extY = hw * sa + hh * ca;
        minX = Math.min(minX, cx - extX);
        maxX = Math.max(maxX, cx + extX);
        minY = Math.min(minY, cy - extY);
        maxY = Math.max(maxY, cy + extY);

        prevX = botX + L.h * Math.sin(ang);
        prevY = botY + L.h * Math.cos(ang);
        prevLocalX = L.localX;
        prevAng = ang;
      }

      // Reserve headroom at top for the failure/stop badge
      maxY = Math.max(118, maxY + 26);

      const safePad = 14;
      const worldW = Math.max(150, maxX - minX);
      const worldH = Math.max(118, maxY - minY);
      const fitScale = Math.min((cw - safePad * 2) / worldW, (ch - safePad * 2) / worldH, 0.88);

      const worldMidX = (minX + maxX) * 0.5;
      const originX = cw * 0.5 - worldMidX * fitScale;
      const originY = ch - safePad + minY * fitScale;

      const toX = (wx) => originX + wx * fitScale;
      const toY = (wy) => originY - wy * fitScale;

      // Pedestal
      const pedW = 148 * fitScale;
      const pedH = 18 * fitScale;
      g.fillStyle = '#9C2621';
      g.strokeStyle = '#241B16';
      g.lineWidth = 1.2;
      g.fillRect(toX(-74), toY(20), pedW, pedH);
      g.fillStyle = '#E2B654';
      g.fillRect(toX(-74), toY(20), pedW, 2.5 * fitScale);
      g.strokeRect(toX(-74), toY(20), pedW, pedH);

      // All sealed luxury tiers with their real torn corners
      let tierY = 20;
      for (let i = 0; i < tiers.length; i++) {
        const rec = tiers[i];
        let baked = bakedTiers[i];
        if (!baked || baked.tierIndex !== rec.tierIndex) {
          baked = bakeSealedTier(rec);
        }
        const dw = baked.w * fitScale;
        const dh = baked.h * fitScale;
        const topWorldY = tierY + rec.tierHeight;
        g.drawImage(baked.canvas, toX(0) - dw * 0.5, toY(topWorldY) - 6 * fitScale, dw, dh);
        tierY = topWorldY;
      }

      // Unsealed / collapsed bare segment + dashed crimson culprit highlight ("最歪功臣")
      const culpritIdx = state.culpritLayerIndex;
      let culpritScreen = null;
      for (let i = 0; i < bareGeom.length; i++) {
        const bg = bareGeom[i];
        const cx = toX(bg.cx);
        const cy = toY(bg.cy);
        drawMaterialSprite(g, bg.L.type, cx, cy, bg.ang, fitScale, fitScale);
        if (bg.L.welded) {
          g.save();
          g.translate(cx, cy);
          g.rotate(bg.ang);
          drawGlossyXTrap(g, 0, 0, bg.L.w * fitScale, bg.L.h * fitScale, Math.max(1.8, 4.2 * fitScale));
          g.restore();
        }
        if (i === culpritIdx && state.gameOverReason === 'collapse' && Math.abs(bg.L.localX) >= 4) {
          g.save();
          g.translate(cx, cy);
          g.rotate(bg.ang);
          g.strokeStyle = '#C43628';
          g.lineWidth = 1.6;
          g.setLineDash([3, 2]);
          g.strokeRect(
            -bg.L.w * fitScale * 0.53,
            -bg.L.h * fitScale * 0.58,
            bg.L.w * fitScale * 1.06,
            bg.L.h * fitScale * 1.16
          );
          g.setLineDash([]);
          g.restore();
          culpritScreen = { x: cx, y: cy, hh: bg.L.h * fitScale * 0.58 };
        }
      }

      // Crisp Failure Point ('✕ 翻车点') or Cold-Tea Stop Point ('▼ 停工点') annotation
      const isCollapse = state.gameOverReason === 'collapse';
      const markerWorldY = bareGeom.length > 0 ? prevY : tierY;
      const markY = clamp(toY(markerWorldY) - 2, 16, ch - 22);
      const badgeColor = isCollapse ? '#C43628' : '#2B5B7A';
      const badgeText = isCollapse ? '✕ 翻车点' : '▼ 停工点';

      g.strokeStyle = badgeColor;
      g.lineWidth = 1.25;
      g.setLineDash([3, 2]);
      g.beginPath();
      g.moveTo(6, markY);
      g.lineTo(cw - 6, markY);
      g.stroke();
      g.setLineDash([]);

      g.font = '800 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      const tw = g.measureText(badgeText).width;
      const bw = tw + 10;
      const bh = 15;
      const bx = clamp(toX(bareGeom.length > 0 ? prevX : 0) - bw * 0.5, 6, cw - bw - 6);
      const by = clamp(markY - bh - 2, 4, ch - bh - 4);
      g.fillStyle = badgeColor;
      g.fillRect(bx, by, bw, bh);
      g.fillStyle = '#FFFDF5';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(badgeText, bx + bw * 0.5, by + bh * 0.5 + 0.5);

      // Subtle "最歪功臣" culprit tag cleanly below culprit box without colliding with failure badge
      if (culpritScreen) {
        const tagText = '最歪功臣';
        g.font = '800 8.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        const ctw = g.measureText(tagText).width;
        const cbw = ctw + 8;
        const cbh = 13;
        const cbx = clamp(culpritScreen.x - cbw * 0.5, 4, cw - cbw - 4);
        let cby = culpritScreen.y + culpritScreen.hh + 3;
        if (cby + cbh > ch - 4) cby = culpritScreen.y - culpritScreen.hh - cbh - 3;
        if (Math.abs(cby - by) < 16) cby = clamp(by + bh + 3, 4, ch - cbh - 4);
        g.fillStyle = 'rgba(251, 246, 236, 0.94)';
        g.strokeStyle = '#C43628';
        g.lineWidth = 1;
        g.fillRect(cbx, cby, cbw, cbh);
        g.strokeRect(cbx, cby, cbw, cbh);
        g.fillStyle = '#962217';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(tagText, cbx + cbw * 0.5, cby + cbh * 0.5 + 0.4);
      }

      // Outer ink frame
      g.strokeStyle = 'rgba(36, 27, 22, 0.55)';
      g.lineWidth = 1;
      g.strokeRect(0.5, 0.5, cw - 1, ch - 1);
    }

    // ======================== 10. Zero-Reflow Resize Calibration ========================
    function resize(world) {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(1, Math.round(rect.width));
      const cssH = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const bufW = Math.round(cssW * dpr);
      const bufH = Math.round(cssH * dpr);

      if (canvas.width !== bufW || canvas.height !== bufH) {
        canvas.width = bufW;
        canvas.height = bufH;
      }

      const isDesktop = cssW >= 900;
      const isLandscapePhone = !isDesktop && cssW > cssH;
      const isWide = isDesktop || isLandscapePhone;

      const playTop = isDesktop
        ? (cssH <= 560 ? 14 : 18)
        : (isLandscapePhone ? 10 : 88);
      const dockReserve = isDesktop
        ? 98
        : (isLandscapePhone ? 92 : (cssH <= 700 ? 168 : 182));
      const minPlayH = isLandscapePhone ? 160 : 200;
      const playBottom = Math.max(playTop + minPlayH, cssH - dockReserve);
      const playH = playBottom - playTop;
      const playW = isDesktop
        ? Math.min(460, cssW - 580)
        : (isLandscapePhone ? Math.min(460, Math.max(220, cssW - 420)) : cssW);

      const minScale = isLandscapePhone ? 0.50 : 0.74;
      const scale = clamp(Math.min(playW / 356, playH / 492), minScale, 1.16);
      // Elevate ground plinth cleanly above mobile dual buttons so pedestal is 100% unobstructed!
      const groundScreenY = playBottom - (isWide ? 10 * scale : 14 * scale);

      // Anchor crane rail comfortably inside the 26%-32% upper-middle play band (target 28% from top)
      const desiredRailScreenY = clamp(cssH * 0.28, playTop + 44 * scale, groundScreenY - 220 * scale);
      const craneAnchorWorldY = Math.max(220, (groundScreenY - desiredRailScreenY) / scale);

      view.left = rect.left;
      view.top = rect.top;
      view.cssW = cssW;
      view.cssH = cssH;
      view.dpr = dpr;
      view.scale = scale;
      view.originX = cssW * 0.5;
      view.playTop = playTop;
      view.playBottom = playBottom;
      view.groundScreenY = groundScreenY;
      view.playH = playH;
      view.isDesktop = isDesktop;
      view.isLandscapePhone = isLandscapePhone;
      view.isWide = isWide;
      view.worldSpanY = (groundScreenY - playTop) / scale;
      view.craneAnchorWorldY = craneAnchorWorldY;

      if (world) {
        world.worldSpanY = view.worldSpanY;
        world.craneAnchorWorldY = view.craneAnchorWorldY;
      }
    }

    initSprites();

    return {
      view,
      resize,
      render,
      bakeSealedTier,
      clearBakedTiers,
      renderCertificateCutaway,
    };
  }

  Caotai.createRenderer = createRenderer;
})(window);
