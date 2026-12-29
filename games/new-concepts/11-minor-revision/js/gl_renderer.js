/* Bespoke Pure WebGL 1.0 Chiaroscuro 3D Renderer for 《稍微改一下》 (v3).
 * - Bulletproof webglcontextlost / webglcontextrestored full GPU resource recovery
 * - Zero-exp() fast per-pixel linear fluorescent area-light & crimson laser spill shader
 * - Painterly chiaroscuro 3D-mounted Advisor bust (Normal / Iaido / Triple) + gleaming 3D red pens
 * - True 3D bound thesis polyhedron (cover + 200 stacked pages + crimson bevel cut cap)
 * - Batched 3D bookshelves + 64 books (2 draw calls), slicable 3D mugs/binders, 3D shattered room,
 *   and 3D warm-spotlight Shredder / Stamped-Survivor endings.
 */
(function (global) {
  'use strict';

  var MR = (global.MinorRev = global.MinorRev || {});

  var LIT_VS = [
    'attribute vec3 aPos;',
    'attribute vec3 aNormal;',
    'attribute vec2 aUV;',
    'attribute float aMat;',
    'uniform mat4 uModel;',
    'uniform mat4 uVP;',
    'varying vec3 vWorldPos;',
    'varying vec3 vNormal;',
    'varying vec2 vUV;',
    'varying float vMat;',
    'void main() {',
    '  vec4 wp = uModel * vec4(aPos, 1.0);',
    '  vWorldPos = wp.xyz;',
    '  vNormal = normalize((uModel * vec4(aNormal, 0.0)).xyz);',
    '  vUV = aUV;',
    '  vMat = aMat;',
    '  gl_Position = uVP * wp;',
    '}'
  ].join('\n');

  var LIT_FS = [
    'precision mediump float;',
    'varying vec3 vWorldPos;',
    'varying vec3 vNormal;',
    'varying vec2 vUV;',
    'varying float vMat;',
    'uniform vec3 uCamPos;',
    'uniform vec3 uBaseColor;',
    'uniform float uUseTex;',
    'uniform float uBatchColor;',
    'uniform float uIsThesis;',
    'uniform float uIsTable;',
    'uniform float uTableScroll;',
    'uniform float uRoughness;',
    'uniform float uEmissive;',
    'uniform float uCutFlash;',
    'uniform float uClimax;',
    'uniform float uLightMode;',
    'uniform vec4 uBlockShadow;',
    'uniform vec4 uSlash0;',
    'uniform vec4 uSlash1;',
    'uniform vec4 uSlash2;',
    'uniform vec4 uSlash3;',
    'uniform vec3 uGridSafe;',
    'uniform sampler2D uTex;',
    'uniform sampler2D uTexAlt;',
    '',
    'float slashContrib(vec4 sl, vec3 wp) {',
    '  if (sl.w <= 0.005) return 0.0;',
    '  float d = abs((wp.x - sl.x) * sl.y + wp.z * sl.z);',
    '  float d2 = d * d;',
    '  float core = 1.45 / (1.0 + d2 * 22000.0);',
    '  float halo = 0.44 / (1.0 + d2 * 480.0);',
    '  return (core + halo) * sl.w;',
    '}',
    '',
    'void main() {',
    '  vec3 N = normalize(vNormal);',
    '  vec3 V = normalize(uCamPos - vWorldPos);',
    '  vec3 albedo = uBaseColor;',
    '  float rough = uRoughness;',
    '  float extraEmissive = 0.0;',
    '',
    '  if (uIsThesis > 0.5) {',
    '    if (vMat < 0.5) {',
    '      albedo = texture2D(uTex, vUV).rgb;',
    '      rough = 0.42;',
    '    } else if (vMat < 1.5) {',
    '      albedo = texture2D(uTexAlt, vUV).rgb;',
    '      rough = 0.62;',
    '    } else if (vMat < 2.5) {',
    '      vec3 pg = texture2D(uTexAlt, vUV).rgb;',
    '      float edgeRim = smoothstep(0.32, 0.50, abs(vUV.y - 0.5)) * 0.88;',
    '      albedo = mix(pg * vec3(1.02, 0.96, 0.92), vec3(0.94, 0.14, 0.10), clamp(edgeRim + uCutFlash * 0.45, 0.0, 0.90));',
    '      extraEmissive = edgeRim * 0.24 + uCutFlash * 0.36;',
    '      rough = 0.46;',
    '    } else {',
    '      albedo = vec3(0.48, 0.10, 0.09);',
    '      rough = 0.54;',
    '    }',
    '  } else if (uIsTable > 0.5) {',
    '    vec2 tuv = vec2(vUV.x, vUV.y * 4.2 - uTableScroll);',
    '    vec4 wood = texture2D(uTex, tuv);',
    '    albedo = wood.rgb * uBaseColor;',
    '    rough = mix(0.16, 0.46, wood.a);',
    '  } else if (uBatchColor > 0.5) {',
    '    albedo = vec3(vUV.x, vUV.y, vMat);',
    '  } else if (uUseTex > 0.5) {',
    '    albedo = texture2D(uTex, vUV).rgb * uBaseColor;',
    '  }',
    '',
    '  vec3 lit = vec3(0.0);',
    '  if (uLightMode < 0.5) {',
    '    float tubeZ = clamp(vWorldPos.z, -3.6, 0.5);',
    '    vec3 Lvec = vec3(0.0, 1.42, tubeZ) - vWorldPos;',
    '    float dist2 = dot(Lvec, Lvec);',
    '    vec3 L = Lvec * inversesqrt(max(dist2, 0.0001));',
    '    float atten = 1.0 / (1.0 + 0.18 * dist2);',
    '    float ndl = max(dot(N, L), 0.0);',
    '    vec3 H = normalize(L + V);',
    '    float ndh = max(dot(N, H), 0.0);',
    '    float p = ndh * ndh; p = p * p; p = p * p;',
    '    float spec = mix(p * p * p * 1.15, p * 0.15, rough);',
    '    vec3 tubeCol = mix(vec3(0.95, 0.97, 1.05), vec3(1.10, 0.84, 0.78), uClimax * 0.48);',
    '    lit += (albedo * ndl * 1.18 + tubeCol * spec * 0.90) * tubeCol * atten;',
    '',
    '    vec3 L2vec = vec3(-1.35, 0.72, -0.55) - vWorldPos;',
    '    float d2 = dot(L2vec, L2vec);',
    '    vec3 L2 = L2vec * inversesqrt(max(d2, 0.0001));',
    '    lit += albedo * vec3(1.0, 0.68, 0.42) * max(dot(N, L2), 0.0) * (0.42 / (1.0 + 0.35 * d2));',
    '',
    '    if (uClimax > 0.02) {',
    '      float fres = 1.0 - max(dot(N, V), 0.0);',
    '      lit += vec3(1.0, 0.18, 0.14) * (fres * fres * 0.52 * uClimax);',
    '    }',
    '',
    '    vec3 amb = mix(vec3(0.08, 0.07, 0.075), vec3(0.16, 0.17, 0.21), N.y * 0.5 + 0.5);',
    '    lit += albedo * amb;',
    '  } else {',
    '    vec3 Lvec = vec3(-0.32, 0.95, 0.48) - vWorldPos;',
    '    float d2 = dot(Lvec, Lvec);',
    '    vec3 L = Lvec * inversesqrt(max(d2, 0.0001));',
    '    float ndl = max(dot(N, L), 0.0);',
    '    vec3 H = normalize(L + V);',
    '    float ndh = max(dot(N, H), 0.0);',
    '    float p = ndh * ndh; p = p * p; p = p * p;',
    '    float spec = mix(p * p * 0.82, p * 0.14, rough);',
    '    vec3 spot = vec3(1.08, 0.94, 0.78) * (1.42 / (1.0 + 0.32 * d2));',
    '    lit += (albedo * ndl + vec3(1.0, 0.95, 0.88) * spec) * spot;',
    '    vec3 Lf = normalize(vec3(0.9, 0.4, 0.5));',
    '    lit += albedo * vec3(0.24, 0.27, 0.34) * (max(dot(N, Lf), 0.0) * 0.45 + 0.24);',
    '  }',
    '',
    '  if (uIsTable > 0.5) {',
    '    if (uBlockShadow.y > 0.005) {',
    '      vec2 dBox = abs(vWorldPos.xz - uBlockShadow.xz) - uBlockShadow.yw;',
    '      float distOut = length(max(dBox, 0.0));',
    '      float sh = smoothstep(0.0, 0.068, distOut);',
    '      lit *= mix(0.28, 1.0, sh);',
    '    }',
    '    float glow = slashContrib(uSlash0, vWorldPos)',
    '               + slashContrib(uSlash1, vWorldPos)',
    '               + slashContrib(uSlash2, vWorldPos)',
    '               + slashContrib(uSlash3, vWorldPos);',
    '    if (glow > 0.004) {',
    '      vec3 hotCol = mix(vec3(1.0, 0.20, 0.14), vec3(1.0, 0.96, 0.92), clamp(glow * 0.65, 0.0, 1.0));',
    '      lit += hotCol * glow * 1.25;',
    '    }',
    '    if (uGridSafe.z > 0.005) {',
    '      float dSafe = abs(vWorldPos.x - uGridSafe.x) - uGridSafe.y;',
    '      if (dSafe > 0.0) lit += vec3(0.96, 0.14, 0.10) * 0.38 * uGridSafe.z;',
    '      float bdr = 0.85 * uGridSafe.z / (1.0 + dSafe * dSafe * 18000.0);',
    '      lit += vec3(1.0, 0.96, 0.88) * bdr;',
    '    }',
    '  }',
    '',
    '  lit += albedo * (uEmissive + extraEmissive);',
    '  if (uIsThesis > 0.5 && uCutFlash > 0.01) {',
    '    lit += vec3(1.0, 0.26, 0.18) * uCutFlash * 0.45;',
    '  }',
    '',
    '  if (uLightMode < 0.5) {',
    '    float camDist = length(uCamPos - vWorldPos);',
    '    float fog = clamp((camDist - 2.45) / 3.9, 0.0, 0.82);',
    '    vec3 fogCol = mix(vec3(0.035, 0.04, 0.055), vec3(0.065, 0.015, 0.018), uClimax);',
    '    lit = mix(lit, fogCol, fog);',
    '  }',
    '',
    '  vec3 mapped = (lit * 1.26) / (lit + vec3(0.60));',
    '  gl_FragColor = vec4(clamp(mapped, 0.0, 1.0), 1.0);',
    '}'
  ].join('\n');

  var BLADE_VS = [
    'attribute vec3 aPos;',
    'attribute vec2 aUV;',
    'uniform mat4 uVP;',
    'varying vec2 vUV;',
    'void main() {',
    '  vUV = aUV;',
    '  gl_Position = uVP * vec4(aPos, 1.0);',
    '}'
  ].join('\n');

  var BLADE_FS = [
    'precision mediump float;',
    'varying vec2 vUV;',
    'uniform vec3 uColor;',
    'uniform float uAlpha;',
    'uniform float uMode;',
    'void main() {',
    '  float a = uAlpha;',
    '  vec3 col = uColor;',
    '  if (uMode < 0.5) {',
    '    float lead = vUV.x * vUV.x; lead = lead * lead;',
    '    float tableEdge = (1.0 - vUV.y) * (1.0 - vUV.y); tableEdge = tableEdge * tableEdge;',
    '    float heightFade = smoothstep(1.0, 0.04, vUV.y);',
    '    float sheet = (0.09 + lead * 0.52 + tableEdge * 0.36) * heightFade;',
    '    col = mix(uColor, vec3(1.0, 0.96, 0.92), clamp(lead * 0.72 + tableEdge * 0.45, 0.0, 1.0));',
    '    a *= sheet;',
    '  } else if (uMode < 1.5) {',
    '    float dash = step(0.32, fract(vUV.x * 11.0));',
    '    float heightFade = smoothstep(1.0, 0.0, vUV.y);',
    '    a *= heightFade * (0.14 + 0.32 * dash);',
    '    col = mix(uColor, vec3(1.0, 0.90, 0.84), (1.0 - vUV.y) * (1.0 - vUV.y));',
    '  } else {',
    '    vec2 d = (vUV - 0.5) * 2.0;',
    '    float crossH = 1.0 / (1.0 + d.y * d.y * 220.0 + d.x * d.x * 7.0);',
    '    float crossV = 1.0 / (1.0 + d.x * d.x * 220.0 + d.y * d.y * 8.0);',
    '    float core = 1.0 / (1.0 + dot(d, d) * 32.0);',
    '    a *= clamp(crossH + crossV + core, 0.0, 0.95);',
    '  }',
    '  gl_FragColor = vec4(col * a, a);',
    '}'
  ].join('\n');

  // Dedicated smooth alpha-blended shader for the Chiaroscuro Advisor bust (keeps LIT_FS 100% Early-Z!)
  var SPRITE_VS = [
    'attribute vec3 aPos;',
    'attribute vec2 aUV;',
    'uniform mat4 uModel;',
    'uniform mat4 uVP;',
    'varying vec2 vUV;',
    'void main() {',
    '  vUV = aUV;',
    '  gl_Position = uVP * uModel * vec4(aPos, 1.0);',
    '}'
  ].join('\n');

  var SPRITE_FS = [
    'precision mediump float;',
    'varying vec2 vUV;',
    'uniform sampler2D uTex;',
    'uniform float uClimax;',
    'uniform float uFog;',
    'void main() {',
    '  vec4 t = texture2D(uTex, vUV);',
    '  if (t.a < 0.04) discard;',
    '  vec3 col = t.rgb;',
    '  col += vec3(0.32, 0.06, 0.05) * uClimax;',
    '  vec3 fogCol = mix(vec3(0.035, 0.04, 0.055), vec3(0.065, 0.015, 0.018), uClimax);',
    '  col = mix(col, fogCol, uFog);',
    '  gl_FragColor = vec4(col, t.a);',
    '}'
  ].join('\n');

  function compileShader(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || 'Shader compile error');
    }
    return sh;
  }

  function linkProgram(gl, vsSrc, fsSrc) {
    var p = gl.createProgram();
    gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p) || 'Program link error');
    }
    return p;
  }

  function uploadTexture(gl, sourceCanvas, repeat) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    var wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }

  // ==================== High-Res Procedural Textures (Baked Once on CPU) ====================
  function drawLines(g, x, y, width, count, step, color) {
    g.fillStyle = color;
    for (var i = 0; i < count; i++) {
      var f = i === count - 1 ? 0.66 : (0.86 + ((i * 41) % 14) * 0.01);
      g.fillRect(x, y + i * step, width * f, 4.5);
    }
  }

  function bakeCoverCanvas() {
    var c = document.createElement('canvas');
    var w = 512, h = 512;
    c.width = w; c.height = h;
    var g = c.getContext('2d');

    g.fillStyle = '#f8f3e7';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(110, 96, 78, 0.05)';
    for (var i = 0; i < 600; i++) g.fillRect((i * 89) % w, (i * 193) % h, 4 + (i % 6), 1.2);

    g.fillStyle = '#8a221d';
    g.fillRect(0, 0, 22, h);
    g.fillStyle = 'rgba(0,0,0,0.16)';
    g.fillRect(22, 0, 6, h);

    g.save();
    g.translate(48, 28);
    g.rotate(-0.55);
    g.fillStyle = '#737982'; g.fillRect(-14, -2.5, 28, 5);
    g.fillStyle = '#dce2ea'; g.fillRect(-13, -2, 26, 2);
    g.restore();

    g.fillStyle = '#a6261e';
    g.font = '800 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    g.textAlign = 'right';
    g.fillText('毕业设计（论文）· FINAL_v9_终稿', w - 26, 36);
    g.strokeStyle = '#1f1c18'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(38, 46); g.lineTo(w - 26, 46); g.stroke();

    g.fillStyle = '#151310';
    g.font = '900 26px "Songti SC", "SimSun", Georgia, serif';
    g.textAlign = 'center';
    g.fillText('多维复杂系统的优化研究', w * 0.52, 84);

    g.fillStyle = '#554e45';
    g.font = '700 13px "PingFang SC", sans-serif';
    g.fillText('答辩人：倔强毕业生    指导教师：常任导师', w * 0.52, 108);

    g.fillStyle = 'rgba(26, 22, 18, 0.055)';
    g.fillRect(38, 122, w - 64, 52);
    g.fillStyle = '#181512';
    g.font = '800 14px "PingFang SC", sans-serif';
    g.textAlign = 'left';
    g.fillText('摘要', 48, 142);
    drawLines(g, 92, 134, w - 130, 3, 12, '#453f38');

    var c1 = 38, c2 = 276, cw = 208;
    g.fillStyle = '#181512';
    g.font = '800 15px "PingFang SC", sans-serif';
    g.fillText('一、绪论与背景', c1, 204);
    drawLines(g, c1, 214, cw, 6, 12, '#3a352f');

    g.fillText('二、核心算法', c2, 204);
    drawLines(g, c2, 214, cw, 2, 12, '#3a352f');
    g.fillStyle = '#ebe3d0';
    g.fillRect(c2, 244, cw, 38);
    g.strokeStyle = 'rgba(30,26,22,0.28)';
    g.strokeRect(c2, 244, cw, 38);
    g.fillStyle = '#191613';
    g.font = 'italic 700 16px Georgia, serif';
    g.textAlign = 'center';
    g.fillText('L(θ) = Σ ‖y − f(x;θ)‖²', c2 + cw * 0.5, 269);
    g.textAlign = 'left';

    g.fillStyle = 'rgba(220, 48, 38, 0.11)';
    g.fillRect(c1 - 4, 302, cw + 8, 96);
    g.fillStyle = '#b02119';
    g.font = '800 15px "PingFang SC", sans-serif';
    g.fillText('三、关键创新点 ★', c1, 324);
    drawLines(g, c1, 336, cw, 5, 11, '#48302b');

    g.fillStyle = '#181512';
    g.font = '800 15px "PingFang SC", sans-serif';
    g.fillText('四、实验结果', c2, 324);
    var bx = c2 + 12, by = 394;
    g.strokeStyle = '#2d2822'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(bx, by - 58); g.lineTo(bx, by); g.lineTo(bx + 178, by); g.stroke();
    var bars = [22, 34, 42, 56];
    for (var b = 0; b < 4; b++) {
      g.fillStyle = b === 3 ? '#cf2a20' : '#4a453f';
      g.fillRect(bx + 16 + b * 40, by - bars[b], 24, bars[b]);
    }

    g.strokeStyle = 'rgba(35,30,26,0.28)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(38, 414); g.lineTo(w - 26, 414); g.stroke();

    g.fillStyle = '#181512';
    g.font = '800 14px "PingFang SC", sans-serif';
    g.fillText('五、参考文献', c1, 438);
    drawLines(g, c1, 448, cw, 3, 11, '#585148');

    g.fillText('致  谢', c2, 438);
    g.fillStyle = '#332e29';
    g.font = '700 13px "PingFang SC", sans-serif';
    g.fillText('衷心感谢导师悉心指导，', c2, 460);
    g.fillText('愿此稿一遍过审不返修。', c2, 480);
    return c;
  }

  function bakePagesCanvas() {
    var c = document.createElement('canvas');
    var w = 256, h = 256;
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    g.fillStyle = '#ece5d6'; g.fillRect(0, 0, w, h);
    for (var y = 0; y < h; y += 3) {
      var shade = 216 + ((y * 37) % 28);
      g.fillStyle = 'rgb(' + shade + ',' + (shade - 6) + ',' + (shade - 18) + ')';
      g.fillRect(0, y, w, 1.5);
      if (y % 9 === 0) { g.fillStyle = 'rgba(72, 60, 48, 0.24)'; g.fillRect(0, y + 1.5, w, 1); }
    }
    var grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(30,24,18,0.22)');
    grad.addColorStop(0.08, 'rgba(0,0,0,0)');
    grad.addColorStop(0.92, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(30,24,18,0.28)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    return c;
  }

  function bakeWoodCanvas() {
    var c = document.createElement('canvas');
    var w = 512, h = 512;
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    var img = g.createImageData(w, h);
    var d = img.data;
    var planks = 8, pw = w / planks;
    for (var y = 0; y < h; y++) {
      var ty = (y / h) * Math.PI * 2;
      for (var x = 0; x < w; x++) {
        var plankIdx = Math.floor(x / pw);
        var px = (x % pw) / pw;
        var seed = plankIdx * 13.7;
        var wave = Math.sin(x * 0.28 + Math.sin(ty * 2.0 + seed) * 2.8 + seed)
                 + 0.45 * Math.sin(x * 0.72 + Math.cos(ty * 4.0 + seed * 1.7) * 1.6);
        var grain = 0.5 + 0.5 * Math.sin(wave * 3.2);
        var fine = 0.5 + 0.5 * Math.sin(x * 1.9 + ty * 3.0 + plankIdx * 5.0);
        var plankTone = 0.88 + ((plankIdx * 29) % 5) * 0.055;
        var r = (148 + grain * 44 + fine * 10) * plankTone;
        var gr = (100 + grain * 31 + fine * 7) * plankTone;
        var b = (62 + grain * 18 + fine * 4) * plankTone;
        var seam = (px < 0.018 || px > 0.982) ? 0.52 : 1.0;
        var spliceY = ((plankIdx * 173) % h);
        var splice = (Math.abs(y - spliceY) < 1) ? 0.62 : 1.0;
        var varnish = 0.5 + 0.5 * Math.sin(x * 0.045 + Math.cos(ty * 2.0) * 1.8);
        var rough = 0.18 + grain * 0.22 + (1.0 - varnish) * 0.18;
        if (seam < 0.9 || splice < 0.9) rough = 0.88;
        var idx = (y * w + x) * 4;
        d[idx]     = Math.min(255, Math.max(0, r * seam * splice));
        d[idx + 1] = Math.min(255, Math.max(0, gr * seam * splice));
        d[idx + 2] = Math.min(255, Math.max(0, b * seam * splice));
        d[idx + 3] = Math.min(255, Math.max(0, Math.round(rough * 255)));
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  function bakeChalkboardCanvas() {
    var c = document.createElement('canvas');
    var w = 512, h = 256;
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    var grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#182b24');
    grad.addColorStop(1, '#101d18');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    for (var i = 0; i < 24; i++) {
      g.fillStyle = 'rgba(225, 238, 228, 0.025)';
      g.beginPath(); g.arc((i * 83) % w, (i * 59) % h, 24 + (i % 4) * 18, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(235, 242, 234, 0.30)';
    g.font = '800 28px "PingFang SC", "Microsoft YaHei", sans-serif';
    g.textAlign = 'center';
    g.fillText('毕业答辩评审室 · 304', w * 0.5, 62);
    g.strokeStyle = 'rgba(225, 238, 228, 0.18)'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(42, 192); g.lineTo(170, 192);
    g.moveTo(42, 192); g.lineTo(42, 112);
    g.moveTo(46, 184); g.quadraticCurveTo(96, 130, 162, 116);
    g.stroke();
    g.fillStyle = 'rgba(225, 238, 228, 0.18)';
    g.font = 'italic 700 18px Georgia, serif';
    g.fillText('min || Ax - b ||²', 410, 150);
    g.fillText('P < 0.001 ?', 415, 186);
    g.strokeStyle = '#573c28'; g.lineWidth = 10;
    g.strokeRect(5, 5, w - 10, h - 10);
    return c;
  }

  // Painterly Cinema Chiaroscuro Bust of the Stern Defense Advisor (512x512 RGBA, zero Roblox blocks!)
  function bakeAdvisorPortraitCanvas(modeId, blazingEyes) {
    var c = document.createElement('canvas');
    var w = 512, h = 512;
    c.width = w; c.height = h;
    var g = c.getContext('2d');
    g.clearRect(0, 0, w, h);

    var suitMain = modeId === 'iaido' ? '#172642' : (modeId === 'triple' ? '#1d1917' : '#1b1e27');
    var suitDark = modeId === 'iaido' ? '#0c1526' : (modeId === 'triple' ? '#100d0c' : '#0f1117');
    var suitRim  = modeId === 'iaido' ? '#4a6898' : (modeId === 'triple' ? '#584840' : '#4a5266');
    var tieCol   = modeId === 'triple' ? '#a8221b' : (modeId === 'iaido' ? '#20365c' : '#3a1b1f');

    // 1. Tailored Broad Shoulders & Wool Blazer Silhouette
    var bGrad = g.createLinearGradient(0, 220, 0, 512);
    bGrad.addColorStop(0, suitMain);
    bGrad.addColorStop(0.55, suitDark);
    bGrad.addColorStop(1, '#08090d');
    g.fillStyle = bGrad;
    g.beginPath();
    g.moveTo(42, 512);
    g.lineTo(66, 328);
    g.quadraticCurveTo(86, 260, 184, 244);
    g.lineTo(328, 244);
    g.quadraticCurveTo(426, 260, 446, 328);
    g.lineTo(470, 512);
    g.closePath();
    g.fill();

    // Overhead fluorescent shoulder rim light
    g.strokeStyle = suitRim;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(74, 314);
    g.quadraticCurveTo(96, 258, 188, 246);
    g.moveTo(438, 314);
    g.quadraticCurveTo(416, 258, 324, 246);
    g.stroke();

    // Subtle fabric fold shadows across chest & sleeves
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(126, 310); g.quadraticCurveTo(136, 405, 118, 512);
    g.moveTo(386, 310); g.quadraticCurveTo(376, 405, 394, 512);
    g.stroke();

    // 2. Crisp White Collared Shirt V + Silk Tie + Tailored Lapels
    var shirtGrad = g.createLinearGradient(256, 236, 256, 420);
    shirtGrad.addColorStop(0, '#f3efe6');
    shirtGrad.addColorStop(1, '#bfb9ac');
    g.fillStyle = shirtGrad;
    g.beginPath();
    g.moveTo(202, 244);
    g.lineTo(256, 412);
    g.lineTo(310, 244);
    g.closePath();
    g.fill();

    // Tie knot + tapered blade
    g.fillStyle = tieCol;
    g.beginPath();
    g.moveTo(240, 256); g.lineTo(272, 256); g.lineTo(266, 282); g.lineTo(246, 282); g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(246, 282); g.lineTo(266, 282); g.lineTo(276, 400); g.lineTo(256, 428); g.lineTo(236, 400); g.closePath();
    g.fill();

    // Sculpted blazer lapels
    g.fillStyle = suitMain;
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(198, 242); g.lineTo(158, 272); g.lineTo(192, 314); g.lineTo(176, 326); g.lineTo(252, 424); g.lineTo(214, 260); g.closePath();
    g.fill(); g.stroke();
    g.beginPath();
    g.moveTo(314, 242); g.lineTo(354, 272); g.lineTo(320, 314); g.lineTo(336, 326); g.lineTo(260, 424); g.lineTo(298, 260); g.closePath();
    g.fill(); g.stroke();

    // 3. Neck & Sculpted Chiaroscuro Head
    var neckGrad = g.createLinearGradient(256, 198, 256, 264);
    neckGrad.addColorStop(0, '#7a523b');
    neckGrad.addColorStop(0.55, '#b68564');
    neckGrad.addColorStop(1, '#8c6146');
    g.fillStyle = neckGrad;
    g.fillRect(222, 196, 68, 66);

    // Ears
    g.fillStyle = '#a8795b';
    g.beginPath(); g.ellipse(180, 146, 13, 24, -0.1, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(332, 146, 13, 24,  0.1, 0, Math.PI * 2); g.fill();

    // Sculpted face contour (strong jawline + cheekbones)
    var faceGrad = g.createRadialGradient(256, 98, 18, 256, 148, 118);
    faceGrad.addColorStop(0, '#f2cca9');
    faceGrad.addColorStop(0.52, '#d5a47f');
    faceGrad.addColorStop(0.86, '#9e6f51');
    faceGrad.addColorStop(1, '#6c4732');
    g.fillStyle = faceGrad;
    g.beginPath();
    g.moveTo(182, 110);
    g.quadraticCurveTo(182, 174, 208, 206);
    g.quadraticCurveTo(234, 232, 256, 236);
    g.quadraticCurveTo(278, 232, 304, 206);
    g.quadraticCurveTo(330, 174, 330, 110);
    g.quadraticCurveTo(328, 44, 256, 42);
    g.quadraticCurveTo(184, 44, 182, 110);
    g.closePath();
    g.fill();

    // Dramatic cheekbone & brow shadow planes
    g.fillStyle = 'rgba(62, 34, 18, 0.28)';
    g.beginPath(); g.moveTo(188, 152); g.lineTo(220, 172); g.lineTo(208, 204); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(324, 152); g.lineTo(292, 172); g.lineTo(304, 204); g.closePath(); g.fill();
    // Nose bridge highlight & underside shadow
    g.fillStyle = 'rgba(255, 235, 212, 0.35)';
    g.fillRect(252, 122, 7, 42);
    g.fillStyle = 'rgba(65, 36, 20, 0.38)';
    g.beginPath(); g.moveTo(246, 166); g.lineTo(266, 166); g.lineTo(256, 174); g.closePath(); g.fill();

    // 4. Swept Dark Academic Hair with Cold Overhead Sheen
    var hairGrad = g.createLinearGradient(256, 24, 256, 130);
    hairGrad.addColorStop(0, modeId === 'iaido' ? '#1c2b47' : '#25262e');
    hairGrad.addColorStop(0.6, '#0d0e12');
    hairGrad.addColorStop(1, '#09090c');
    g.fillStyle = hairGrad;
    g.beginPath();
    g.moveTo(176, 126);
    g.quadraticCurveTo(168, 48, 256, 26);
    g.quadraticCurveTo(344, 48, 336, 126);
    g.lineTo(326, 98);
    g.quadraticCurveTo(290, 74, 250, 82);
    g.quadraticCurveTo(212, 74, 186, 102);
    g.closePath();
    g.fill();

    // Crisp cold-white hair rim sheen
    g.strokeStyle = 'rgba(220, 236, 255, 0.32)';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(256, 86, 56, Math.PI * 1.18, Math.PI * 1.82);
    g.stroke();

    // Triple mode crimson headband
    if (modeId === 'triple') {
      g.fillStyle = '#cf241c';
      g.fillRect(178, 76, 156, 20);
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.fillRect(182, 78, 148, 4);
    }

    // 5. Stern Furrowed Eyebrows + Deep Shadowed Eyes
    g.strokeStyle = '#151211';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(198, 118); g.lineTo(244, 128);
    g.moveTo(314, 118); g.lineTo(268, 128);
    g.stroke();

    // Pupils behind glasses (or blazing white void during Climax!)
    if (!blazingEyes) {
      g.fillStyle = '#141212';
      g.beginPath(); g.ellipse(222, 140, 7, 4.5, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(290, 140, 7, 4.5, 0, 0, Math.PI * 2); g.fill();
    }

    // 6. Iconic Gold-Rimmed Rectangular Glasses with Razor Anime Diagonal Lens Glare!
    g.fillStyle = blazingEyes ? 'rgba(255, 255, 255, 0.96)' : 'rgba(226, 240, 255, 0.42)';
    g.strokeStyle = '#dfc074';
    g.lineWidth = 4.5;
    g.fillRect(194, 126, 54, 28); g.strokeRect(194, 126, 54, 28);
    g.fillRect(264, 126, 54, 28); g.strokeRect(264, 126, 54, 28);
    g.beginPath(); g.moveTo(248, 138); g.lineTo(264, 138); g.stroke();

    // Sharp diagonal specular reflection across lenses
    g.fillStyle = 'rgba(255, 255, 255, 0.78)';
    g.beginPath(); g.moveTo(204, 152); g.lineTo(224, 128); g.lineTo(234, 128); g.lineTo(214, 152); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(274, 152); g.lineTo(294, 128); g.lineTo(304, 128); g.lineTo(284, 152); g.closePath(); g.fill();

    // 7. Stern Mouth OR 3rd Red Pen Clenched Horizontally in Teeth (Triple Mode!)
    if (modeId === 'triple') {
      g.fillStyle = '#c82018';
      g.fillRect(114, 184, 284, 14);
      g.fillStyle = '#f5f1e6';
      g.beginPath(); g.moveTo(398, 184); g.lineTo(426, 191); g.lineTo(398, 198); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.45)';
      g.fillRect(120, 186, 270, 3);
    } else {
      g.strokeStyle = '#5c3322';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(234, 194);
      g.quadraticCurveTo(256, 186, 278, 194);
      g.stroke();
    }

    return c;
  }

  function createGLRenderer(canvas, initW, initH) {
    var cssW = Math.max(240, Math.round(initW || 390));
    var cssH = Math.max(240, Math.round(initH || 844));
    var dpr = Math.min(global.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    var gl = canvas.getContext('webgl', {
      antialias: true,
      alpha: false,
      depth: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    });
    if (!gl) throw new Error('WebGL not available');

    var ctxLost = false;
    var lastThesisFaces = null;

    // CPU-baked canvases (preserved across any WebGL context loss!)
    var coverCvs = bakeCoverCanvas();
    var pagesCvs = bakePagesCanvas();
    var woodCvs  = bakeWoodCanvas();
    var boardCvs = bakeChalkboardCanvas();
    var advNormalCvs  = bakeAdvisorPortraitCanvas('normal', false);
    var advClimaxCvs  = bakeAdvisorPortraitCanvas('normal', true);
    var advIaidoCvs   = bakeAdvisorPortraitCanvas('iaido', false);
    var advTripleCvs  = bakeAdvisorPortraitCanvas('triple', false);
    var advTripleClx  = bakeAdvisorPortraitCanvas('triple', true);

    var M = MR.mesh3d;
    var boxGeom    = M.makeBoxGeom(1, 1, 1, 0);
    var quadGeom   = M.packConvexMesh([{ n:[0,0,1], mat:0, verts:[[-0.5,0.5,0,0,0],[-0.5,-0.5,0,0,1],[0.5,-0.5,0,1,1],[0.5,0.5,0,1,0]] }]);
    var cylGeom    = M.makeCylinderGeom(0.5, 0.5, 1, 14, 0);
    var coneGeom   = M.makeCylinderGeom(0.05, 0.5, 1, 10, 0);
    var sphereGeom = M.makeSphereGeom(0.5, 10, 14, 0);

    var bookColors = [
      [0.26, 0.16, 0.14], [0.16, 0.22, 0.30], [0.34, 0.14, 0.13],
      [0.28, 0.24, 0.18], [0.15, 0.25, 0.20], [0.38, 0.30, 0.20]
    ];
    function buildShelfGeom(side) {
      var list = [];
      for (var r = 0; r < 4; r++) {
        list.push({ x: side * 1.28, y: 0.02 + r * 0.34, z: -1.75, sx: 0.32, sy: 0.024, sz: 4.4, col: [0.22, 0.24, 0.28] });
      }
      for (var p = 0; p < 4; p++) {
        list.push({ x: side * 1.16, y: 0.68, z: -0.25 - p * 1.15, sx: 0.032, sy: 1.55, sz: 0.032, col: [0.28, 0.30, 0.36] });
      }
      for (var row = 0; row < 4; row++) {
        var sy = 0.04 + row * 0.34;
        for (var bk = 0; bk < 8; bk++) {
          var bz = -0.25 - bk * 0.44;
          var bh = 0.17 + ((bk + row) % 3) * 0.045;
          var bd = 0.14 + (bk % 3) * 0.05;
          list.push({
            x: side * 1.18, y: sy + bh * 0.5, z: bz,
            sx: 0.18, sy: bh, sz: bd,
            col: bookColors[(bk + row * 2 + (side > 0 ? 1 : 0)) % bookColors.length]
          });
        }
      }
      return M.packColoredBoxes(list);
    }
    var leftShelfGeom  = buildShelfGeom(-1);
    var rightShelfGeom = buildShelfGeom(1);

    var shredList = [];
    for (var sh = 0; sh < 64; sh++) {
      var h1 = Math.sin(sh * 12.9898 + 1.1) * 43758.5453;
      var h2 = Math.sin(sh * 78.233 + 3.7) * 43758.5453;
      var h3 = Math.sin(sh * 45.164 + 6.3) * 43758.5453;
      var u1 = h1 - Math.floor(h1), u2 = h2 - Math.floor(h2), u3 = h3 - Math.floor(h3);
      shredList.push({
        x: -0.18 + u1 * 0.30, y: 0.03 + Math.pow(u2, 0.72) * 0.21, z: -0.05 + (u3 - 0.5) * 0.15,
        sx: 0.082, sy: 0.008, sz: 0.022,
        col: (sh % 4 === 0) ? [0.92, 0.22, 0.18] : [0.95, 0.92, 0.85]
      });
    }
    var shredGeom = M.packColoredBoxes(shredList);

    var litProg, bladeProg, spriteProg, litLoc, bladeLoc, spriteLoc;
    var texCover, texPages, texWood, texBoard;
    var texAdvNormal, texAdvClimax, texAdvIaido, texAdvTriple, texAdvTripleClx;
    var boxMesh, spriteQuadBuf, cylMesh, coneMesh, sphereMesh, leftShelfBatch, rightShelfBatch, shredBatch;
    var thesisBuf, scrapBuf, bladeBuf;
    var thesisVertCount = 0;

    function makeStaticMesh(geom) {
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, geom.data, gl.STATIC_DRAW);
      return { buf: buf, count: geom.vertCount };
    }

    function initGLResources() {
      litProg = linkProgram(gl, LIT_VS, LIT_FS);
      bladeProg = linkProgram(gl, BLADE_VS, BLADE_FS);
      spriteProg = linkProgram(gl, SPRITE_VS, SPRITE_FS);

      litLoc = {
        aPos: gl.getAttribLocation(litProg, 'aPos'),
        aNormal: gl.getAttribLocation(litProg, 'aNormal'),
        aUV: gl.getAttribLocation(litProg, 'aUV'),
        aMat: gl.getAttribLocation(litProg, 'aMat'),
        uModel: gl.getUniformLocation(litProg, 'uModel'),
        uVP: gl.getUniformLocation(litProg, 'uVP'),
        uCamPos: gl.getUniformLocation(litProg, 'uCamPos'),
        uBaseColor: gl.getUniformLocation(litProg, 'uBaseColor'),
        uUseTex: gl.getUniformLocation(litProg, 'uUseTex'),
        uBatchColor: gl.getUniformLocation(litProg, 'uBatchColor'),
        uIsThesis: gl.getUniformLocation(litProg, 'uIsThesis'),
        uIsTable: gl.getUniformLocation(litProg, 'uIsTable'),
        uTableScroll: gl.getUniformLocation(litProg, 'uTableScroll'),
        uRoughness: gl.getUniformLocation(litProg, 'uRoughness'),
        uEmissive: gl.getUniformLocation(litProg, 'uEmissive'),
        uCutFlash: gl.getUniformLocation(litProg, 'uCutFlash'),
        uClimax: gl.getUniformLocation(litProg, 'uClimax'),
        uLightMode: gl.getUniformLocation(litProg, 'uLightMode'),
        uBlockShadow: gl.getUniformLocation(litProg, 'uBlockShadow'),
        uSlash0: gl.getUniformLocation(litProg, 'uSlash0'),
        uSlash1: gl.getUniformLocation(litProg, 'uSlash1'),
        uSlash2: gl.getUniformLocation(litProg, 'uSlash2'),
        uSlash3: gl.getUniformLocation(litProg, 'uSlash3'),
        uGridSafe: gl.getUniformLocation(litProg, 'uGridSafe'),
        uTex: gl.getUniformLocation(litProg, 'uTex'),
        uTexAlt: gl.getUniformLocation(litProg, 'uTexAlt')
      };

      bladeLoc = {
        aPos: gl.getAttribLocation(bladeProg, 'aPos'),
        aUV: gl.getAttribLocation(bladeProg, 'aUV'),
        uVP: gl.getUniformLocation(bladeProg, 'uVP'),
        uColor: gl.getUniformLocation(bladeProg, 'uColor'),
        uAlpha: gl.getUniformLocation(bladeProg, 'uAlpha'),
        uMode: gl.getUniformLocation(bladeProg, 'uMode')
      };

      spriteLoc = {
        aPos: gl.getAttribLocation(spriteProg, 'aPos'),
        aUV: gl.getAttribLocation(spriteProg, 'aUV'),
        uModel: gl.getUniformLocation(spriteProg, 'uModel'),
        uVP: gl.getUniformLocation(spriteProg, 'uVP'),
        uTex: gl.getUniformLocation(spriteProg, 'uTex'),
        uClimax: gl.getUniformLocation(spriteProg, 'uClimax'),
        uFog: gl.getUniformLocation(spriteProg, 'uFog')
      };

      texCover = uploadTexture(gl, coverCvs, false);
      texPages = uploadTexture(gl, pagesCvs, false);
      texWood  = uploadTexture(gl, woodCvs, true);
      texBoard = uploadTexture(gl, boardCvs, false);
      texAdvNormal    = uploadTexture(gl, advNormalCvs, false);
      texAdvClimax    = uploadTexture(gl, advClimaxCvs, false);
      texAdvIaido     = uploadTexture(gl, advIaidoCvs, false);
      texAdvTriple    = uploadTexture(gl, advTripleCvs, false);
      texAdvTripleClx = uploadTexture(gl, advTripleClx, false);

      boxMesh         = makeStaticMesh(boxGeom);
      cylMesh         = makeStaticMesh(cylGeom);
      coneMesh        = makeStaticMesh(coneGeom);
      sphereMesh      = makeStaticMesh(sphereGeom);
      leftShelfBatch  = makeStaticMesh(leftShelfGeom);
      rightShelfBatch = makeStaticMesh(rightShelfGeom);
      shredBatch      = makeStaticMesh(shredGeom);

      spriteQuadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, spriteQuadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -0.5,  0.5, 0,  0, 0,
        -0.5, -0.5, 0,  0, 1,
         0.5, -0.5, 0,  1, 1,
        -0.5,  0.5, 0,  0, 0,
         0.5, -0.5, 0,  1, 1,
         0.5,  0.5, 0,  1, 0
      ]), gl.STATIC_DRAW);

      thesisBuf = gl.createBuffer();
      scrapBuf  = gl.createBuffer();
      bladeBuf  = gl.createBuffer();
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    initGLResources();

    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      ctxLost = true;
    });
    canvas.addEventListener('webglcontextrestored', function () {
      ctxLost = false;
      initGLResources();
      if (lastThesisFaces) uploadThesisMesh(lastThesisFaces);
    });

    var bladeQuadData = new Float32Array(6 * 5);
    var matProj = new Float32Array(16);
    var matView = new Float32Array(16);
    var matVP   = new Float32Array(16);
    var matModel = new Float32Array(16);
    var camPos = [0, 0.52, 0.94];

    function resize(w, h) {
      cssW = Math.max(240, Math.round(w));
      cssH = Math.max(240, Math.round(h));
      var rawDpr = global.devicePixelRatio || 1;
      dpr = (cssW * cssH > 560000) ? 1.0 : Math.min(rawDpr, 1.5);
      var nw = Math.round(cssW * dpr);
      var nh = Math.round(cssH * dpr);
      if (canvas.width !== nw || canvas.height !== nh) {
        canvas.width = nw;
        canvas.height = nh;
      }
      if (!ctxLost && !gl.isContextLost()) {
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
    }

    function uploadThesisMesh(faces) {
      lastThesisFaces = faces;
      if (ctxLost || gl.isContextLost()) return;
      if (!faces || faces.length === 0) {
        thesisVertCount = 0;
        return;
      }
      var packed = M.packConvexMesh(faces);
      gl.bindBuffer(gl.ARRAY_BUFFER, thesisBuf);
      gl.bufferData(gl.ARRAY_BUFFER, packed.data, gl.DYNAMIC_DRAW);
      thesisVertCount = packed.vertCount;
    }

    function bindLitMesh(buf) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      var stride = 9 * 4;
      gl.enableVertexAttribArray(litLoc.aPos);
      gl.vertexAttribPointer(litLoc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(litLoc.aNormal);
      gl.vertexAttribPointer(litLoc.aNormal, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(litLoc.aUV);
      gl.vertexAttribPointer(litLoc.aUV, 2, gl.FLOAT, false, stride, 6 * 4);
      gl.enableVertexAttribArray(litLoc.aMat);
      gl.vertexAttribPointer(litLoc.aMat, 1, gl.FLOAT, false, stride, 8 * 4);
    }

    function drawMesh(mesh, tx, ty, tz, rx, ry, rz, sx, sy, sz, col, rough, emissive, tex) {
      M.mat4FromTRS(matModel, tx, ty, tz, rx, ry, rz, sx, sy, sz);
      gl.uniformMatrix4fv(litLoc.uModel, false, matModel);
      gl.uniform3f(litLoc.uBaseColor, col[0], col[1], col[2]);
      gl.uniform1f(litLoc.uRoughness, rough !== undefined ? rough : 0.55);
      gl.uniform1f(litLoc.uEmissive, emissive || 0.0);
      gl.uniform1f(litLoc.uIsThesis, 0.0);
      gl.uniform1f(litLoc.uIsTable, 0.0);
      gl.uniform1f(litLoc.uBatchColor, 0.0);
      if (tex) {
        gl.uniform1f(litLoc.uUseTex, 1.0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
      } else {
        gl.uniform1f(litLoc.uUseTex, 0.0);
      }
      bindLitMesh(mesh.buf);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }

    function drawBatchedMesh(mesh, tx, ty, tz, rx, ry, rz, rough) {
      M.mat4FromTRS(matModel, tx, ty, tz, rx, ry, rz, 1, 1, 1);
      gl.uniformMatrix4fv(litLoc.uModel, false, matModel);
      gl.uniform3f(litLoc.uBaseColor, 1, 1, 1);
      gl.uniform1f(litLoc.uRoughness, rough !== undefined ? rough : 0.6);
      gl.uniform1f(litLoc.uEmissive, 0.0);
      gl.uniform1f(litLoc.uIsThesis, 0.0);
      gl.uniform1f(litLoc.uIsTable, 0.0);
      gl.uniform1f(litLoc.uUseTex, 0.0);
      gl.uniform1f(litLoc.uBatchColor, 1.0);
      bindLitMesh(mesh.buf);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }

    function drawBladeQuad(p0, p1, p2, p3, col, alpha, mode) {
      var d = bladeQuadData;
      d[0]=p0[0]; d[1]=p0[1]; d[2]=p0[2]; d[3]=0; d[4]=0;
      d[5]=p1[0]; d[6]=p1[1]; d[7]=p1[2]; d[8]=1; d[9]=0;
      d[10]=p2[0]; d[11]=p2[1]; d[12]=p2[2]; d[13]=1; d[14]=1;
      d[15]=p0[0]; d[16]=p0[1]; d[17]=p0[2]; d[18]=0; d[19]=0;
      d[20]=p2[0]; d[21]=p2[1]; d[22]=p2[2]; d[23]=1; d[24]=1;
      d[25]=p3[0]; d[26]=p3[1]; d[27]=p3[2]; d[28]=0; d[29]=1;

      gl.bindBuffer(gl.ARRAY_BUFFER, bladeBuf);
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
      var stride = 5 * 4;
      gl.enableVertexAttribArray(bladeLoc.aPos);
      gl.vertexAttribPointer(bladeLoc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(bladeLoc.aUV);
      gl.vertexAttribPointer(bladeLoc.aUV, 2, gl.FLOAT, false, stride, 3 * 4);
      gl.uniform3f(bladeLoc.uColor, col[0], col[1], col[2]);
      gl.uniform1f(bladeLoc.uAlpha, alpha);
      gl.uniform1f(bladeLoc.uMode, mode);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // ==================== Scene 1: Active 3D Midnight Defense Hall ====================
    function renderHallScene(state) {
      var dir = state.director;
      var bossZ = MR.director.getBossZ(dir ? dir.progressCm : 0);
      var climax = dir ? dir.shatterLevel : 0;
      var aspect = cssW / Math.max(1, cssH);
      var isPortrait = aspect < 0.88;

      var baseFov = (isPortrait ? 52.0 : 44.0) + state.fovKick;
      var shakeX = state.shakeT > 0 ? (Math.random() * 2 - 1) * state.shakeMag * state.shakeT : 0;
      var shakeY = state.shakeT > 0 ? (Math.random() * 2 - 1) * state.shakeMag * state.shakeT : 0;

      camPos[0] = state.paperX * 0.22 + shakeX;
      camPos[1] = (isPortrait ? 0.58 : 0.50) + shakeY;
      camPos[2] = isPortrait ? 1.15 : 0.96;
      var lookY = isPortrait ? 0.06 : 0.13;
      var lookZ = -1.65;
      var thesisPreviewZ = (state.screen === 'TITLE' && isPortrait) ? -0.54 : 0.0;

      M.mat4Perspective(matProj, baseFov * Math.PI / 180, aspect, 0.08, 16.0);
      M.mat4LookAt(matView, camPos, [state.paperX * 0.10, lookY, lookZ], [state.camRoll, 1, 0]);
      M.mat4Mul(matVP, matProj, matView);
      state.lastVP = matVP;

      gl.clearColor(0.025 + climax * 0.03, 0.028, 0.036, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.depthMask(true);

      gl.useProgram(litProg);
      gl.uniformMatrix4fv(litLoc.uVP, false, matVP);
      gl.uniform3f(litLoc.uCamPos, camPos[0], camPos[1], camPos[2]);
      gl.uniform1f(litLoc.uClimax, climax);
      gl.uniform1f(litLoc.uCutFlash, state.cutFlash);
      gl.uniform1f(litLoc.uLightMode, 0.0);
      gl.uniform1i(litLoc.uTex, 0);
      gl.uniform1i(litLoc.uTexAlt, 1);

      var slUnis = [litLoc.uSlash0, litLoc.uSlash1, litLoc.uSlash2, litLoc.uSlash3];
      var slCount = 0;
      var gridSafe = [0, 0, 0];
      if (dir && dir.slashes) {
        for (var i = 0; i < dir.slashes.length; i++) {
          var sl = dir.slashes[i];
          var prog = sl.state === 'telegraph' ? (sl.telegraphT / Math.max(0.01, sl.telegraphDur))
                   : (sl.state === 'strike' ? 1.0 : Math.max(0, 1 - sl.fadeT / sl.fadeDur));
          if (sl.kind === 'grid') {
            gridSafe[0] = sl.safeCenterX;
            gridSafe[1] = sl.safeHalfW;
            gridSafe[2] = sl.state === 'fade' ? prog * 0.5 : (0.45 + prog * 0.55);
            continue;
          }
          if (slCount < 4) {
            var inten = sl.state === 'strike' ? 1.65 : (sl.state === 'fade' ? prog * 0.85 : (0.48 + prog * 0.78));
            if (sl.kind === 'invisible' && sl.state === 'telegraph') {
              inten = prog < 0.72 ? 0.09 : (0.09 + (prog - 0.72) * 3.2);
            }
            var n2l = Math.hypot(sl.nx, sl.nz) || 1;
            gl.uniform4f(slUnis[slCount], sl.lx, sl.nx / n2l, sl.nz / n2l, inten);
            slCount++;
          }
        }
      }
      for (var z = slCount; z < 4; z++) gl.uniform4f(slUnis[z], 0, 1, 0, 0);
      gl.uniform3f(litLoc.uGridSafe, gridSafe[0], gridSafe[1], gridSafe[2]);

      var b = state.paperBounds;
      var foldScaleX = 1.0 - state.foldAmount * 0.45;
      if (thesisVertCount > 0 && b) {
        gl.uniform4f(
          litLoc.uBlockShadow,
          state.paperX + b.cx * foldScaleX,
          Math.max(0.02, b.spanX * 0.5 * foldScaleX),
          b.cz + thesisPreviewZ,
          Math.max(0.02, b.spanZ * 0.5)
        );
      } else {
        gl.uniform4f(litLoc.uBlockShadow, 0, 0, 0, 0);
      }

      // 1. Glossy Lacquered Walnut Conference Table
      M.mat4FromTRS(matModel, 0, -0.04, -1.6, 0, 0, 0, M.TABLE_HALF_W * 2, 0.08, 5.4);
      gl.uniformMatrix4fv(litLoc.uModel, false, matModel);
      gl.uniform3f(litLoc.uBaseColor, 1.0, 0.96, 0.92);
      gl.uniform1f(litLoc.uUseTex, 1.0);
      gl.uniform1f(litLoc.uBatchColor, 0.0);
      gl.uniform1f(litLoc.uIsThesis, 0.0);
      gl.uniform1f(litLoc.uIsTable, 1.0);
      gl.uniform1f(litLoc.uTableScroll, (dir ? dir.progressCm : 0) * 0.015);
      gl.uniform1f(litLoc.uRoughness, 0.25);
      gl.uniform1f(litLoc.uEmissive, 0.0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texWood);
      bindLitMesh(boxMesh.buf);
      gl.drawArrays(gl.TRIANGLES, 0, boxMesh.count);

      // 2. Hall Architecture (Batched Bookshelves + Chalkboard + Climax Shards)
      drawDefenseHallArchitecture(dir, climax);

      // 3. Slicable 3D Desk Props
      drawProps3D(dir ? dir.props : null);

      // 4. Painterly Chiaroscuro Advisor Bust + Articulated 3D Gleaming Red Pens!
      drawAdvisorHybrid(dir, bossZ, state.time);

      // 5. Real 3D Bound Graduation Thesis Polyhedron
      if (thesisVertCount > 0) {
        var standRoll = state.foldAmount * 1.18;
        var totalRoll = state.paperRoll - standRoll;
        var liftY = state.foldAmount * 0.068 + Math.abs(state.paperRoll) * 0.035;
        M.mat4FromTRS(matModel, state.paperX, liftY, thesisPreviewZ, 0, 0, totalRoll, 1, 1, 1);
        gl.uniformMatrix4fv(litLoc.uModel, false, matModel);
        gl.uniform3f(litLoc.uBaseColor, 1, 1, 1);
        gl.uniform1f(litLoc.uIsThesis, 1.0);
        gl.uniform1f(litLoc.uIsTable, 0.0);
        gl.uniform1f(litLoc.uBatchColor, 0.0);
        gl.uniform1f(litLoc.uUseTex, 1.0);
        gl.uniform1f(litLoc.uEmissive, 0.0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texCover);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, texPages);
        bindLitMesh(thesisBuf);
        gl.drawArrays(gl.TRIANGLES, 0, thesisVertCount);
      }

      // 6. Flying & Bouncing 3D Sheared Thesis Chunks
      drawShearedChunks3D(state.scraps);

      // 7. 3D Paper Confetti & Red Ink Sparks
      drawParticles3D(state.particles);

      // 8. Volumetric Additive 3D Crimson Blade Planes & Flares
      drawVolumetricEffects(dir, bossZ);
    }

    function drawDefenseHallArchitecture(dir, climax) {
      drawMesh(boxMesh, -0.96, -0.06, -1.6, 0, 0, 0, 0.68, 0.08, 5.4, [0.16, 0.17, 0.20], 0.42, 0.0);
      drawMesh(boxMesh,  0.96, -0.06, -1.6, 0, 0, 0, 0.68, 0.08, 5.4, [0.16, 0.17, 0.20], 0.42, 0.0);

      var lampDrift = climax * 0.12;
      drawMesh(boxMesh, -lampDrift, 1.44 + lampDrift * 0.4, -1.65, 0, 0, climax * 0.18, 0.075, 0.032, 3.65, [0.95, 0.98, 1.0], 0.1, 1.65);

      var splitTilt = climax * 0.22;
      var splitOut  = climax * 0.48;

      drawMesh(boxMesh, -splitOut * 0.6, 0.68 + splitOut * 0.2, -3.95, 0, 0, splitTilt, 4.4, 2.2, 0.12, [0.14, 0.16, 0.20], 0.85, 0.0);
      drawMesh(boxMesh,  splitOut * 0.3, 0.72 + splitOut * 0.15, -3.86, 0, 0, -splitTilt * 0.7, 2.35, 1.08, 0.05, [1.0, 1.0, 1.0], 0.72, 0.04, texBoard);

      drawBatchedMesh(leftShelfBatch,  -splitOut, 0, 0, 0, 0, -splitTilt * 0.8, 0.62);
      drawBatchedMesh(rightShelfBatch,  splitOut, 0, 0, 0, 0,  splitTilt * 0.8, 0.62);

      if (dir && dir.roomShards && climax > 0.05) {
        for (var s = 0; s < dir.roomShards.length; s++) {
          var sh = dir.roomShards[s];
          var col = sh.kind === 1 ? [0.14, 0.24, 0.19] : (sh.kind === 2 ? [0.26, 0.22, 0.20] : [0.18, 0.20, 0.25]);
          drawMesh(boxMesh, sh.x, sh.y, sh.z, sh.rx, sh.ry, sh.rz, sh.sx, sh.sy, sh.sz, col, 0.6, 0.08);
        }
      }
    }

    function drawProps3D(props) {
      if (!props) return;
      for (var i = 0; i < props.length; i++) {
        var pr = props[i];
        if (pr.z > 0.55 || pr.z < -3.5) continue;
        var split = pr.sliced ? pr.sliceAnim : 0;
        var dx = split * pr.sliceDir * 0.15;
        var dy = -split * split * 0.09;
        var rot = split * pr.sliceDir * 0.78;

        if (pr.kind === 'mug' || pr.kind === 'thermos') {
          var isTh = pr.kind === 'thermos';
          var r = isTh ? 0.044 : 0.052;
          var h = isTh ? 0.21 : 0.125;
          var cBot = isTh ? [0.22, 0.26, 0.33] : [0.82, 0.79, 0.72];
          var cTop = isTh ? [0.34, 0.40, 0.48] : [0.92, 0.89, 0.83];
          drawMesh(cylMesh, pr.x, -0.02 + h * 0.22, pr.z, 0, 0, 0, r * 2, h * 0.44, r * 2, cBot, isTh ? 0.24 : 0.28, 0.0);
          drawMesh(cylMesh, pr.x + dx, -0.02 + h * 0.72 + dy, pr.z, 0, 0, -rot, r * 2, h * 0.52, r * 2, cTop, isTh ? 0.22 : 0.24, split > 0.01 ? 0.15 : 0.0);
          if (isTh) drawMesh(cylMesh, pr.x + dx, -0.02 + h * 1.0 + dy, pr.z, 0, 0, -rot, r * 2.05, 0.022, r * 2.05, [0.58, 0.62, 0.68], 0.18, 0.0);
        } else {
          drawMesh(boxMesh, pr.x, 0.005, pr.z, 0, pr.side * 0.15, 0, 0.16, 0.055, 0.21, [0.85, 0.81, 0.73], 0.58, 0.0);
          drawMesh(boxMesh, pr.x + dx, 0.062 + dy, pr.z, 0, pr.side * 0.15, -rot, 0.155, 0.052, 0.205, [0.42, 0.16, 0.15], 0.52, split > 0.01 ? 0.18 : 0.0);
        }
      }
    }

    function drawAdvisorHybrid(dir, bossZ, time) {
      var modeId = dir ? dir.modeId : 'normal';
      var pose = dir ? dir.bossPose : 'idle';
      var isClimax = dir && dir.currentSeg >= 5;
      var swing = dir ? dir.bossArmSwing : 0;
      var swingSide = dir ? dir.bossSwingSide : 1;
      var breath = Math.sin(time * 2.4) * 0.008;
      var leanZ = -swing * swingSide * 0.09;

      var bx = 0, by = 0.44 + breath, bz = bossZ - 0.12;
      var advTex = texAdvNormal;
      if (modeId === 'iaido') advTex = texAdvIaido;
      else if (modeId === 'triple') advTex = isClimax ? texAdvTripleClx : texAdvTriple;
      else if (isClimax) advTex = texAdvClimax;

      // High-res chiaroscuro painted bust rendered via smooth alpha-blended spriteProg (keeps LIT_FS 100% Early-Z!)
      gl.disableVertexAttribArray(litLoc.aPos);
      gl.disableVertexAttribArray(litLoc.aNormal);
      gl.disableVertexAttribArray(litLoc.aUV);
      gl.disableVertexAttribArray(litLoc.aMat);

      gl.useProgram(spriteProg);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      M.mat4FromTRS(matModel, bx, by, bz, 0, swing * swingSide * 0.16, leanZ, 0.94, 0.94, 1.0);
      gl.uniformMatrix4fv(spriteLoc.uModel, false, matModel);
      gl.uniformMatrix4fv(spriteLoc.uVP, false, matVP);
      gl.uniform1f(spriteLoc.uClimax, dir ? dir.shatterLevel : 0.0);
      var distFog = Math.max(0, Math.min(0.45, (Math.abs(camPos[2] - bz) - 2.3) / 4.2));
      gl.uniform1f(spriteLoc.uFog, distFog);
      gl.uniform1i(spriteLoc.uTex, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, advTex);
      gl.bindBuffer(gl.ARRAY_BUFFER, spriteQuadBuf);
      gl.enableVertexAttribArray(spriteLoc.aPos);
      gl.vertexAttribPointer(spriteLoc.aPos, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(spriteLoc.aUV);
      gl.vertexAttribPointer(spriteLoc.aUV, 2, gl.FLOAT, false, 20, 12);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      gl.disableVertexAttribArray(spriteLoc.aPos);
      gl.disableVertexAttribArray(spriteLoc.aUV);
      gl.disable(gl.BLEND);
      gl.useProgram(litProg);

      // Gleaming 3D Red Fountain Pens swinging dramatically in front of the Advisor!
      var rHandX = bx + 0.32 - (swingSide >= 0 ? swing * 0.26 : 0);
      var rHandY = 0.26 + breath + (swingSide >= 0 ? -swing * 0.16 : 0);
      var rHandZ = bz + 0.16 + Math.abs(swing) * 0.10;
      var rPenRot = -0.38 + (swingSide >= 0 ? swing * 1.25 : 0);

      var lHandX = bx - 0.32 + (swingSide <= 0 ? swing * 0.26 : 0);
      var lHandY = 0.26 + breath + (swingSide <= 0 ? -swing * 0.16 : 0);
      var lHandZ = bz + 0.16 + Math.abs(swing) * 0.10;
      var lPenRot =  0.38 - (swingSide <= 0 ? swing * 1.25 : 0);

      if (pose === 'iaidoHold' || pose === 'iaidoClick') {
        var gap = pose === 'iaidoClick' ? 0.01 : 0.09;
        lHandX = bx - 0.06 - gap; lHandY = 0.28 + breath; lHandZ = bz + 0.20;
        rHandX = bx + 0.06 + gap; rHandY = 0.28 + breath; rHandZ = bz + 0.20;
        rPenRot = Math.PI * 0.5;
      }

      var penEm = (isClimax || Math.abs(swing) > 0.3) ? 0.72 : 0.22;
      drawMesh(cylMesh, rHandX, rHandY + 0.06, rHandZ, 0.2, 0, rPenRot, 0.028, 0.46, 0.028, [0.92, 0.15, 0.12], 0.16, penEm);
      drawMesh(coneMesh, rHandX - Math.sin(rPenRot) * 0.25, rHandY + 0.06 + Math.cos(rPenRot) * 0.25, rHandZ, 0.2, 0, rPenRot, 0.028, 0.08, 0.028, [1.0, 0.97, 0.94], 0.10, penEm + 0.35);

      if (pose === 'iaidoHold' || pose === 'iaidoClick') {
        drawMesh(cylMesh, lHandX + 0.05, lHandY, lHandZ, 0, 0, Math.PI * 0.5, 0.032, 0.14, 0.032, [0.88, 0.72, 0.35], 0.16, 0.28);
      } else if (modeId === 'triple' || isClimax || pose === 'cross' || pose === 'windupL' || (dir && dir.currentSeg >= 2)) {
        drawMesh(cylMesh, lHandX, lHandY + 0.06, lHandZ, 0.2, 0, lPenRot, 0.028, 0.46, 0.028, [0.92, 0.15, 0.12], 0.16, penEm);
        drawMesh(coneMesh, lHandX - Math.sin(lPenRot) * 0.25, lHandY + 0.06 + Math.cos(lPenRot) * 0.25, lHandZ, 0.2, 0, lPenRot, 0.028, 0.08, 0.028, [1.0, 0.97, 0.94], 0.10, penEm + 0.35);
      }
    }

    function drawShearedChunks3D(scraps) {
      if (!scraps) return;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texCover);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texPages);
      for (var i = 0; i < scraps.length; i++) {
        var sc = scraps[i];
        if (!sc.active || !sc.packed || sc.packed.vertCount === 0) continue;
        M.mat4FromTRS(matModel, sc.x, sc.y, sc.z, sc.rx, sc.ry, sc.rz, 1, 1, 1);
        gl.uniformMatrix4fv(litLoc.uModel, false, matModel);
        gl.uniform3f(litLoc.uBaseColor, 1, 1, 1);
        gl.uniform1f(litLoc.uIsThesis, 1.0);
        gl.uniform1f(litLoc.uIsTable, 0.0);
        gl.uniform1f(litLoc.uBatchColor, 0.0);
        gl.uniform1f(litLoc.uUseTex, 1.0);
        gl.uniform1f(litLoc.uEmissive, 0.0);
        gl.bindBuffer(gl.ARRAY_BUFFER, scrapBuf);
        gl.bufferData(gl.ARRAY_BUFFER, sc.packed.data, gl.DYNAMIC_DRAW);
        bindLitMesh(scrapBuf);
        gl.drawArrays(gl.TRIANGLES, 0, sc.packed.vertCount);
      }
    }

    function drawParticles3D(particles) {
      if (!particles) return;
      for (var i = 0; i < particles.length; i++) {
        var pt = particles[i];
        if (!pt.active) continue;
        var s = pt.size * Math.min(1, pt.life / 0.25);
        if (s <= 0.001) continue;
        drawMesh(
          boxMesh, pt.x, pt.y, pt.z,
          pt.rot, pt.rot * 1.3, pt.rot * 0.7,
          s * (pt.isStrip ? 1.8 : 0.7), s * 0.22, s * (pt.isStrip ? 0.65 : 0.7),
          pt.col, 0.5, pt.isEmissive ? 0.85 : 0.0
        );
      }
    }

    function drawVolumetricEffects(dir, bossZ) {
      if (!dir) return;
      gl.disableVertexAttribArray(litLoc.aPos);
      gl.disableVertexAttribArray(litLoc.aNormal);
      gl.disableVertexAttribArray(litLoc.aUV);
      gl.disableVertexAttribArray(litLoc.aMat);

      gl.useProgram(bladeProg);
      gl.uniformMatrix4fv(bladeLoc.uVP, false, matVP);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);

      // 1. Anime glasses white cross-flare aligned cleanly with Advisor's lenses!
      if (dir.glassesFlash > 0.08 || dir.currentSeg >= 5) {
        var gf = dir.currentSeg >= 5 ? 0.92 : dir.glassesFlash;
        var fx = 0.062, fy = 0.66, fz = bossZ + 0.04;
        var fs = 0.18 + gf * 0.18;
        drawBladeQuad(
          [fx - fs, fy - fs, fz], [fx + fs, fy - fs, fz],
          [fx + fs, fy + fs, fz], [fx - fs, fy + fs, fz],
          [1.0, 0.96, 0.94], gf * 0.95, 2.0
        );
      }

      // 2. Volumetric 3D Crimson Blade Planes & Plagiarism Grid Lattice
      var slashes = dir.slashes;
      for (var i = 0; i < slashes.length; i++) {
        var sl = slashes[i];
        var prog = sl.state === 'telegraph' ? (sl.telegraphT / Math.max(0.01, sl.telegraphDur))
                 : (sl.state === 'strike' ? 1.0 : Math.max(0, 1 - sl.fadeT / sl.fadeDur));

        if (sl.kind === 'grid') {
          var zGrid = sl.state === 'telegraph' ? bossZ : sl.bladeZ;
          var gAlpha = sl.state === 'fade' ? prog * 0.65 : (0.50 + prog * 0.50);
          var halfW = M.TABLE_HALF_W;
          var safeL = sl.safeCenterX - sl.safeHalfW;
          var safeR = sl.safeCenterX + sl.safeHalfW;
          var colG = sl.state === 'strike' ? [1.0, 0.44, 0.36] : [1.0, 0.22, 0.18];
          for (var c = 0; c <= 10; c++) {
            var gx = -halfW + (halfW * 2) * (c / 10);
            if (gx > safeL + 0.015 && gx < safeR - 0.015) continue;
            drawBladeQuad([gx - 0.009, 0.005, zGrid], [gx + 0.009, 0.005, zGrid], [gx + 0.009, 0.44, zGrid], [gx - 0.009, 0.44, zGrid], colG, gAlpha, 0.0);
          }
          for (var r = 1; r <= 3; r++) {
            var gy = r * 0.11;
            if (safeL > -halfW + 0.02) drawBladeQuad([-halfW, gy - 0.007, zGrid], [safeL, gy - 0.007, zGrid], [safeL, gy + 0.007, zGrid], [-halfW, gy + 0.007, zGrid], colG, gAlpha, 0.0);
            if (safeR < halfW - 0.02)  drawBladeQuad([safeR, gy - 0.007, zGrid], [halfW, gy - 0.007, zGrid], [halfW, gy + 0.007, zGrid], [safeR, gy + 0.007, zGrid], colG, gAlpha, 0.0);
          }
          continue;
        }

        var show = (sl.state === 'strike' || sl.state === 'fade' || sl.kind === 'iaido' || (sl.kind !== 'invisible' && prog > 0.36));
        if (!show) continue;

        var invNx = Math.abs(sl.nx) > 0.12 ? (1.0 / sl.nx) : (sl.nx >= 0 ? 8.0 : -8.0);
        var zStart = bossZ;
        var zEnd = (sl.state === 'strike' && sl.kind !== 'iaido') ? Math.min(0.42, sl.bladeZ) : 0.42;
        var x0 = sl.lx + (0.06 * sl.ny - zStart * sl.nz) * invNx;
        var x1 = sl.lx + (0.06 * sl.ny - zEnd * sl.nz) * invNx;
        var hTop = sl.state === 'strike' ? 1.25 : 0.88;
        var tiltShiftX = (-sl.ny * invNx) * hTop;

        var alpha = sl.state === 'strike' ? 0.68
                  : (sl.state === 'fade' ? prog * 0.48
                  : (sl.kind === 'iaido' ? 0.36 : (prog - 0.36) * 0.42));
        var mode = (sl.kind === 'iaido' && sl.state === 'telegraph') ? 1.0 : 0.0;
        var bCol = sl.isClimax ? [1.0, 0.16, 0.12] : [1.0, 0.30, 0.22];

        drawBladeQuad(
          [x0, 0.005, zStart], [x1, 0.005, zEnd],
          [x1 + tiltShiftX, hTop, zEnd], [x0 + tiltShiftX, hTop, zStart],
          bCol, alpha, mode
        );
      }

      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disableVertexAttribArray(bladeLoc.aPos);
      gl.disableVertexAttribArray(bladeLoc.aUV);
    }

    // ==================== Scene 2: Real 3D Shredder Still-Life (0.0% Fail) ====================
    function renderShredderEnding(state) {
      var aspect = cssW / Math.max(1, cssH);
      var isWide = cssW >= 760;
      var t = state.resultAnimT;
      var offX = isWide ? 0.20 : 0.0;
      var offY = isWide ? 0.0 : -0.14;

      camPos[0] = 0.08 + offX + Math.sin(t * 0.45) * 0.03;
      camPos[1] = 0.44 + offY;
      camPos[2] = isWide ? 0.88 : 1.05;

      M.mat4Perspective(matProj, 40 * Math.PI / 180, aspect, 0.05, 10.0);
      M.mat4LookAt(matView, camPos, [offX, 0.18 + offY, 0.0], [0, 1, 0]);
      M.mat4Mul(matVP, matProj, matView);

      gl.clearColor(0.05, 0.04, 0.038, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.depthMask(true);

      gl.useProgram(litProg);
      gl.uniformMatrix4fv(litLoc.uVP, false, matVP);
      gl.uniform3f(litLoc.uCamPos, camPos[0], camPos[1], camPos[2]);
      gl.uniform1f(litLoc.uClimax, 0.0);
      gl.uniform1f(litLoc.uCutFlash, 0.0);
      gl.uniform1f(litLoc.uLightMode, 1.0);
      gl.uniform4f(litLoc.uBlockShadow, 0, 0, 0, 0);
      gl.uniform4f(litLoc.uSlash0, 0, 1, 0, 0);
      gl.uniform4f(litLoc.uSlash1, 0, 1, 0, 0);
      gl.uniform4f(litLoc.uSlash2, 0, 1, 0, 0);
      gl.uniform4f(litLoc.uSlash3, 0, 1, 0, 0);
      gl.uniform3f(litLoc.uGridSafe, 0, 0, 0);
      gl.uniform1i(litLoc.uTex, 0);

      drawMesh(boxMesh, 0, -0.04, 0, 0, 0, 0, 2.8, 0.08, 2.2, [0.85, 0.78, 0.72], 0.30, 0.0, texWood);
      // Sleek matte-charcoal modern 3D Office Shredder cabinet (closed bottom base + recessed clear bin!)
      drawMesh(boxMesh, -0.04, 0.015, -0.01, 0, 0.14, 0, 0.42, 0.03, 0.27, [0.10, 0.11, 0.14], 0.35, 0.0); // bottom tray
      drawMesh(boxMesh, -0.04, 0.145, -0.14, 0, 0.14, 0, 0.40, 0.26, 0.04, [0.09, 0.10, 0.13], 0.38, 0.0); // back wall
      drawMesh(boxMesh, -0.23, 0.145, -0.02, 0, 0.14, 0, 0.045, 0.26, 0.26, [0.13, 0.14, 0.18], 0.30, 0.0); // left side
      drawMesh(boxMesh,  0.15, 0.145,  0.03, 0, 0.14, 0, 0.045, 0.26, 0.26, [0.13, 0.14, 0.18], 0.30, 0.0); // right side
      drawMesh(boxMesh, -0.04, 0.055,  0.11, 0, 0.14, 0, 0.38, 0.065, 0.02, [0.12, 0.13, 0.17], 0.32, 0.0); // front bin lip
      drawMesh(boxMesh, -0.04, 0.31, -0.01, 0, 0.14, 0, 0.43, 0.088, 0.28, [0.24, 0.27, 0.32], 0.20, 0.0); // brushed steel head
      drawMesh(boxMesh, -0.05, 0.355, 0.0, 0, 0.14, 0, 0.28, 0.012, 0.028, [0.02, 0.02, 0.03], 0.9, 0.0);
      var ledOn = Math.sin(t * 4.2) > 0 ? 1.4 : 0.2;
      drawMesh(sphereMesh, 0.12, 0.355, 0.06, 0, 0, 0, 0.018, 0.018, 0.018, [1.0, 0.18, 0.14], 0.2, ledOn);
      drawMesh(boxMesh, -0.05, 0.39, 0.0, 0.18, 0.14, -0.18, 0.12, 0.09, 0.008, [0.96, 0.93, 0.86], 0.48, 0.0, texCover);

      drawBatchedMesh(shredBatch, 0, 0, 0, 0.12, 0.18, -0.14, 0.52);
      drawBatchedMesh(shredBatch, 0.015, 0.015, 0.01, -0.16, -0.28, 0.22, 0.52);

      drawMesh(cylMesh, 0.32, 0.13, -0.10, 0, 0, 0, 0.105, 0.26, 0.105, [0.22, 0.26, 0.32], 0.22, 0.0);
      drawMesh(cylMesh, 0.32, 0.27, -0.10, 0, 0, 0, 0.108, 0.035, 0.108, [0.56, 0.60, 0.66], 0.16, 0.0);
    }

    // ==================== Scene 3: Real 3D Stamped Surviving Thesis (Victory!) ====================
    function renderVictoryEnding(state) {
      var aspect = cssW / Math.max(1, cssH);
      var isWide = cssW >= 760;
      var t = state.resultAnimT;
      var offX = isWide ? 0.14 : 0.0;
      var offY = isWide ? 0.0 : -0.10;

      camPos[0] = offX;
      camPos[1] = (isWide ? 0.62 : 0.72) + offY;
      camPos[2] = isWide ? 0.44 : 0.58;

      M.mat4Perspective(matProj, 40 * Math.PI / 180, aspect, 0.05, 10.0);
      M.mat4LookAt(matView, camPos, [offX, 0.04 + offY, 0.0], [0, 1, 0]);
      M.mat4Mul(matVP, matProj, matView);

      gl.clearColor(0.05, 0.038, 0.032, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.depthMask(true);

      gl.useProgram(litProg);
      gl.uniformMatrix4fv(litLoc.uVP, false, matVP);
      gl.uniform3f(litLoc.uCamPos, camPos[0], camPos[1], camPos[2]);
      gl.uniform1f(litLoc.uClimax, 0.0);
      gl.uniform1f(litLoc.uCutFlash, 0.0);
      gl.uniform1f(litLoc.uLightMode, 1.0);
      gl.uniform4f(litLoc.uSlash0, 0, 1, 0, 0);
      gl.uniform4f(litLoc.uSlash1, 0, 1, 0, 0);
      gl.uniform4f(litLoc.uSlash2, 0, 1, 0, 0);
      gl.uniform4f(litLoc.uSlash3, 0, 1, 0, 0);
      gl.uniform3f(litLoc.uGridSafe, 0, 0, 0);
      gl.uniform1i(litLoc.uTex, 0);
      gl.uniform1i(litLoc.uTexAlt, 1);

      var b = state.paperBounds;
      gl.uniform4f(litLoc.uBlockShadow, 0, b ? b.spanX * 0.5 : 0.1, 0, b ? b.spanZ * 0.5 : 0.14);

      drawMesh(boxMesh, 0, -0.04, 0, 0, 0, 0, 2.4, 0.08, 2.0, [0.95, 0.88, 0.80], 0.24, 0.0, texWood);

      if (thesisVertCount > 0) {
        var cx = b ? -b.cx : 0;
        var cz = b ? -b.cz : 0;
        var gentleYaw = Math.sin(t * 0.7) * 0.22;
        M.mat4FromTRS(matModel, cx, 0.0, cz, 0, gentleYaw, 0, 1.15, 1.15, 1.15);
        gl.uniformMatrix4fv(litLoc.uModel, false, matModel);
        gl.uniform3f(litLoc.uBaseColor, 1, 1, 1);
        gl.uniform1f(litLoc.uIsThesis, 1.0);
        gl.uniform1f(litLoc.uIsTable, 0.0);
        gl.uniform1f(litLoc.uBatchColor, 0.0);
        gl.uniform1f(litLoc.uUseTex, 1.0);
        gl.uniform1f(litLoc.uEmissive, 0.0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texCover);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texPages);
        bindLitMesh(thesisBuf);
        gl.drawArrays(gl.TRIANGLES, 0, thesisVertCount);
      }

      var slam = Math.min(1, t * 4.5);
      var dropY = (1 - slam * slam) * 0.45;
      var stampCol = state.remainingPct >= 99.9 ? [0.88, 0.66, 0.24] : [0.82, 0.14, 0.12];
      drawMesh(boxMesh, 0.22, 0.03 + dropY, 0.12, 0, -0.28, 0, 0.13, 0.055, 0.08, stampCol, 0.35, 0.08);
      drawMesh(cylMesh, 0.22, 0.10 + dropY, 0.12, 0, 0, 0, 0.048, 0.11, 0.048, [0.22, 0.14, 0.10], 0.38, 0.0);
    }

    function render(state) {
      if (ctxLost || gl.isContextLost()) return;
      if (state.screen === 'RESULT') {
        if (state.didWin) renderVictoryEnding(state);
        else renderShredderEnding(state);
      } else {
        renderHallScene(state);
      }
    }

    return {
      resize: resize,
      uploadThesisMesh: uploadThesisMesh,
      render: render
    };
  }

  MR.createGLRenderer = createGLRenderer;
})(window);
