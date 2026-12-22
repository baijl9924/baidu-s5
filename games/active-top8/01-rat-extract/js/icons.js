(function (global) {
  'use strict';

  function roundRectPath(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function drawItemIcon(ctx, icon, cx, cy, size) {
    var r = size * 0.42;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1b2432';
    ctx.lineWidth = Math.max(1.5, size * 0.055);

    if (icon === 'diamond') {
      // 满绩免考之心（金红宝石）
      ctx.fillStyle = '#e03131';
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.85, -r * 0.15);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.85, -r * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.52);
      ctx.lineTo(r * 0.36, -r * 0.12);
      ctx.lineTo(0, r * 0.36);
      ctx.lineTo(-r * 0.36, -r * 0.12);
      ctx.closePath();
      ctx.fill();
    } else if (icon === 'horse') {
      // 原厂缝反哭哭马（委屈下撇嘴小红马玩偶）
      ctx.fillStyle = '#e8594f';
      roundRectPath(ctx, -r * 0.78, -r * 0.55, r * 1.56, r * 1.35, r * 0.45);
      ctx.fill();
      ctx.stroke();
      // 小马耳朵
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.48);
      ctx.lineTo(-r * 0.68, -r * 0.98);
      ctx.lineTo(-r * 0.2, -r * 0.55);
      ctx.moveTo(r * 0.55, -r * 0.48);
      ctx.lineTo(r * 0.68, -r * 0.98);
      ctx.lineTo(r * 0.2, -r * 0.55);
      ctx.fillStyle = '#e8594f';
      ctx.fill();
      ctx.stroke();
      // 金色鬃毛
      ctx.fillStyle = '#ffd43b';
      ctx.beginPath();
      ctx.arc(0, -r * 0.58, r * 0.28, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      // 委屈眼与反缝大哭嘴
      ctx.fillStyle = '#1b2432';
      ctx.beginPath();
      ctx.arc(-r * 0.32, -r * 0.05, r * 0.11, 0, Math.PI * 2);
      ctx.arc(r * 0.32, -r * 0.05, r * 0.11, 0, Math.PI * 2);
      ctx.fill();
      // 泪珠
      ctx.fillStyle = '#74c0fc';
      ctx.beginPath();
      ctx.arc(-r * 0.36, r * 0.20, r * 0.09, 0, Math.PI * 2);
      ctx.arc(r * 0.36, r * 0.20, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
      // 缝反的下撇嘴
      ctx.beginPath();
      ctx.arc(0, r * 0.56, r * 0.30, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else if (icon === 'jug') {
      // 10L 大水教父桶
      ctx.fillStyle = '#4dabf7';
      roundRectPath(ctx, -r * 0.68, -r * 0.52, r * 1.36, r * 1.48, r * 0.26);
      ctx.fill();
      ctx.stroke();
      // 桶口与提手
      ctx.fillStyle = '#e03131';
      roundRectPath(ctx, -r * 0.28, -r * 0.92, r * 0.56, r * 0.42, r * 0.1);
      ctx.fill();
      ctx.stroke();
      // 水平肋纹
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, 0);
      ctx.lineTo(r * 0.5, 0);
      ctx.moveTo(-r * 0.5, r * 0.42);
      ctx.lineTo(r * 0.5, r * 0.42);
      ctx.stroke();
      // 大字标签
      ctx.fillStyle = '#fff9db';
      ctx.font = '900 ' + Math.max(9, Math.round(r * 0.62)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('10L', 0, -r * 0.18);
    } else if (icon === 'keycap') {
      // 老艺术家手搓金键帽
      ctx.fillStyle = '#fcc419';
      roundRectPath(ctx, -r * 0.85, -r * 0.72, r * 1.7, r * 1.44, r * 0.22);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3bf';
      roundRectPath(ctx, -r * 0.62, -r * 0.54, r * 1.24, r * 0.96, r * 0.15);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c92a2a';
      ctx.font = '900 ' + Math.max(9, Math.round(r * 0.68)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('搓', 0, -r * 0.05);
    } else if (icon === 'badge') {
      // 绝版谷子徽章
      ctx.fillStyle = '#9775fa';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      for (var s = 0; s < 5; s++) {
        var a1 = -Math.PI * 0.5 + (s * Math.PI * 2) / 5;
        var a2 = a1 + Math.PI / 5;
        var px1 = Math.cos(a1) * r * 0.52;
        var py1 = Math.sin(a1) * r * 0.52;
        var px2 = Math.cos(a2) * r * 0.24;
        var py2 = Math.sin(a2) * r * 0.24;
        if (s === 0) ctx.moveTo(px1, py1);
        else ctx.lineTo(px1, py1);
        ctx.lineTo(px2, py2);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (icon === 'bento') {
      // 不烧心现炒盒饭
      ctx.fillStyle = '#fef3c7';
      roundRectPath(ctx, -r * 0.9, -r * 0.64, r * 1.8, r * 1.28, r * 0.22);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-r * 0.72, -r * 0.44, r * 0.64, r * 0.88);
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(r * 0.36, -r * 0.14, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(r * 0.36, r * 0.24, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    } else if (icon === 'watch') {
      // 问薪无愧机械表
      ctx.fillStyle = '#495057';
      ctx.fillRect(-r * 0.3, -r * 0.95, r * 0.6, r * 1.9);
      ctx.strokeRect(-r * 0.3, -r * 0.95, r * 0.6, r * 1.9);
      ctx.fillStyle = '#f8f0fc';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r * 0.36);
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.28, r * 0.12);
      ctx.stroke();
    } else if (icon === 'possum') {
      // 精神负鼠
      ctx.fillStyle = '#ced4da';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.08, r * 0.76, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 耳朵
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.arc(-r * 0.52, -r * 0.44, r * 0.24, 0, Math.PI * 2);
      ctx.arc(r * 0.52, -r * 0.44, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 呆滞黑眼 + 粉鼻子
      ctx.fillStyle = '#1b2432';
      ctx.beginPath();
      ctx.arc(-r * 0.26, 0, r * 0.1, 0, Math.PI * 2);
      ctx.arc(r * 0.26, 0, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(0, r * 0.24, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
    } else if (icon === 'shirt') {
      // 基础款白T
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, -r * 0.76);
      ctx.lineTo(-r * 0.92, -r * 0.4);
      ctx.lineTo(-r * 0.68, 0);
      ctx.lineTo(-r * 0.48, -r * 0.12);
      ctx.lineTo(-r * 0.48, r * 0.82);
      ctx.lineTo(r * 0.48, r * 0.82);
      ctx.lineTo(r * 0.48, -r * 0.12);
      ctx.lineTo(r * 0.68, 0);
      ctx.lineTo(r * 0.92, -r * 0.4);
      ctx.lineTo(r * 0.36, -r * 0.76);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (icon === 'bottle') {
      // 防脱洗发水
      ctx.fillStyle = '#38bdf8';
      roundRectPath(ctx, -r * 0.48, -r * 0.35, r * 0.96, r * 1.24, r * 0.2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-r * 0.32, r * 0.05, r * 0.64, r * 0.45);
      // 压泵头
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.35);
      ctx.lineTo(0, -r * 0.78);
      ctx.lineTo(r * 0.42, -r * 0.78);
      ctx.stroke();
    } else if (icon === 'ticket') {
      // 9.9 特价外卖券
      ctx.fillStyle = '#fde047';
      roundRectPath(ctx, -r * 0.88, -r * 0.56, r * 1.76, r * 1.12, r * 0.16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b91c1c';
      ctx.font = '900 ' + Math.max(9, Math.round(r * 0.68)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('9.9', 0, 1);
    } else if (icon === 'soup') {
      // 下火丝瓜汤（冒绿气碗）
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, r * 0.12, r * 0.76, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#65a30d';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.12, r * 0.72, r * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 绿蒸汽
      ctx.strokeStyle = '#15803d';
      ctx.beginPath();
      ctx.moveTo(-r * 0.28, -r * 0.22);
      ctx.quadraticCurveTo(-r * 0.4, -r * 0.5, -r * 0.22, -r * 0.75);
      ctx.moveTo(r * 0.24, -r * 0.22);
      ctx.quadraticCurveTo(r * 0.36, -r * 0.5, r * 0.18, -r * 0.75);
      ctx.stroke();
    } else if (icon === 'paper') {
      // 废话复盘纪要
      ctx.fillStyle = '#f8f9fa';
      roundRectPath(ctx, -r * 0.65, -r * 0.82, r * 1.3, r * 1.64, r * 0.12);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(-r * 0.38, -r * 0.36);
      ctx.lineTo(r * 0.38, -r * 0.36);
      ctx.moveTo(-r * 0.38, 0);
      ctx.lineTo(r * 0.38, 0);
      ctx.moveTo(-r * 0.38, r * 0.36);
      ctx.lineTo(r * 0.15, r * 0.36);
      ctx.stroke();
    } else {
      // 塑料袋
      ctx.fillStyle = '#e7e5e4';
      roundRectPath(ctx, -r * 0.68, -r * 0.35, r * 1.36, r * 1.2, r * 0.22);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -r * 0.35, r * 0.34, Math.PI, 0);
      ctx.stroke();
    }

    ctx.restore();
  }

  global.RatIcons = {
    drawItemIcon: drawItemIcon,
    roundRectPath: roundRectPath
  };
})(window);
