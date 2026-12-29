/* Pure offline 3D Math (Mat4/Vec3), 3D Convex Polyhedron CSG Plane Slicer,
 * exact tetrahedral volume calculator, and procedural 3D mesh builders.
 */
(function (global) {
  'use strict';

  var MR = (global.MinorRev = global.MinorRev || {});

  // World units (meters)
  var TABLE_HALF_W = 0.62;
  var BLOCK_HALF_W = 0.128; // chunky 3D bound thesis manuscript!
  var BLOCK_HALF_L = 0.172;
  var BLOCK_H      = 0.118; // thick ~300-page bound stack (real 3D presence!)
  var TOTAL_CM     = 300;
  var INITIAL_VOL  = (BLOCK_HALF_W * 2) * (BLOCK_HALF_L * 2) * BLOCK_H;

  // ==================== Fast Mat4 Utilities (Column-Major for WebGL) ====================
  function mat4Identity(out) {
    var m = out || new Float32Array(16);
    m[0]=1; m[1]=0; m[2]=0; m[3]=0;
    m[4]=0; m[5]=1; m[6]=0; m[7]=0;
    m[8]=0; m[9]=0; m[10]=1; m[11]=0;
    m[12]=0; m[13]=0; m[14]=0; m[15]=1;
    return m;
  }

  function mat4Perspective(out, fovYRad, aspect, near, far) {
    var f = 1.0 / Math.tan(fovYRad * 0.5);
    var nf = 1.0 / (near - far);
    out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = (far + near) * nf; out[11] = -1;
    out[12] = 0; out[13] = 0; out[14] = (2 * far * near) * nf; out[15] = 0;
    return out;
  }

  function mat4LookAt(out, eye, center, up) {
    var zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    var zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;

    var xx = up[1] * zz - up[2] * zy;
    var xy = up[2] * zx - up[0] * zz;
    var xz = up[0] * zy - up[1] * zx;
    var xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl; xy /= xl; xz /= xl;

    var yx = zy * xz - zz * xy;
    var yy = zz * xx - zx * xz;
    var yz = zx * xy - zy * xx;

    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  }

  function mat4Mul(out, a, b) {
    var a00=a[0],a01=a[1],a02=a[2],a03=a[3],
        a10=a[4],a11=a[5],a12=a[6],a13=a[7],
        a20=a[8],a21=a[9],a22=a[10],a23=a[11],
        a30=a[12],a31=a[13],a32=a[14],a33=a[15];
    for (var col = 0; col < 4; col++) {
      var o = col * 4;
      var b0=b[o], b1=b[o+1], b2=b[o+2], b3=b[o+3];
      out[o]   = a00*b0 + a10*b1 + a20*b2 + a30*b3;
      out[o+1] = a01*b0 + a11*b1 + a21*b2 + a31*b3;
      out[o+2] = a02*b0 + a12*b1 + a22*b2 + a32*b3;
      out[o+3] = a03*b0 + a13*b1 + a23*b2 + a33*b3;
    }
    return out;
  }

  function mat4FromTRS(out, tx, ty, tz, rx, ry, rz, sx, sy, sz) {
    var cx = Math.cos(rx), sxr = Math.sin(rx);
    var cy = Math.cos(ry), syr = Math.sin(ry);
    var cz = Math.cos(rz), szr = Math.sin(rz);

    // R = Rz * Ry * Rx
    var m00 = cy * cz;
    var m01 = cy * szr;
    var m02 = -syr;
    var m10 = sxr * syr * cz - cx * szr;
    var m11 = sxr * syr * szr + cx * cz;
    var m12 = sxr * cy;
    var m20 = cx * syr * cz + sxr * szr;
    var m21 = cx * syr * szr - sxr * cz;
    var m22 = cx * cy;

    out[0] = m00 * sx; out[1] = m01 * sx; out[2] = m02 * sx; out[3] = 0;
    out[4] = m10 * sy; out[5] = m11 * sy; out[6] = m12 * sy; out[7] = 0;
    out[8] = m20 * sz; out[9] = m21 * sz; out[10] = m22 * sz; out[11] = 0;
    out[12] = tx; out[13] = ty; out[14] = tz; out[15] = 1;
    return out;
  }

  function projectWorldToScreen(vp, wx, wy, wz, cssW, cssH, out) {
    var cx = vp[0]*wx + vp[4]*wy + vp[8]*wz + vp[12];
    var cy = vp[1]*wx + vp[5]*wy + vp[9]*wz + vp[13];
    var cw = vp[3]*wx + vp[7]*wy + vp[11]*wz + vp[15];
    if (cw < 0.05) cw = 0.05;
    var ndcX = cx / cw;
    var ndcY = cy / cw;
    var o = out || { x: 0, y: 0 };
    o.x = (ndcX * 0.5 + 0.5) * cssW;
    o.y = (0.5 - ndcY * 0.5) * cssH;
    return o;
  }

  // ==================== 3D Convex Polyhedron Representation ====================
  // Each face: { verts: [[x,y,z,u,v], ...], n: [nx,ny,nz], mat: 0(cover)|1(pages)|2(cutCap) }
  function createThesisBlockMesh() {
    var hw = BLOCK_HALF_W;
    var hl = BLOCK_HALF_L;
    var h  = BLOCK_H;
    // Note: in our WebGL world, -Z is forward toward the Advisor (standard RH camera looking -Z!),
    // +X is right, +Y is up! So v_top (far edge toward Advisor) is z = -hl, near edge is z = +hl.
    return [
      // Top cover (y = h, normal +Y): full readable A4 thesis cover UV!
      {
        n: [0, 1, 0], mat: 0,
        verts: [
          [-hw, h, -hl, 0, 0],
          [-hw, h,  hl, 0, 1],
          [ hw, h,  hl, 1, 1],
          [ hw, h, -hl, 1, 0]
        ]
      },
      // Bottom face (y = 0, normal -Y)
      {
        n: [0, -1, 0], mat: 1,
        verts: [
          [-hw, 0,  hl, 0, 1],
          [-hw, 0, -hl, 0, 0],
          [ hw, 0, -hl, 1, 0],
          [ hw, 0,  hl, 1, 1]
        ]
      },
      // Front edge facing camera (z = +hl, normal +Z): stacked 200-page striations!
      {
        n: [0, 0, 1], mat: 1,
        verts: [
          [-hw, h, hl, 0, 0],
          [-hw, 0, hl, 0, 1],
          [ hw, 0, hl, 1, 1],
          [ hw, h, hl, 1, 0]
        ]
      },
      // Back edge facing Advisor (z = -hl, normal -Z)
      {
        n: [0, 0, -1], mat: 1,
        verts: [
          [ hw, h, -hl, 0, 0],
          [ hw, 0, -hl, 0, 1],
          [-hw, 0, -hl, 1, 1],
          [-hw, h, -hl, 1, 0]
        ]
      },
      // Left binding spine edge (x = -hw, normal -X): crimson-tinted spine!
      {
        n: [-1, 0, 0], mat: 3,
        verts: [
          [-hw, h, -hl, 0, 0],
          [-hw, 0, -hl, 0, 1],
          [-hw, 0,  hl, 1, 1],
          [-hw, h,  hl, 1, 0]
        ]
      },
      // Right page-opening edge (x = +hw, normal +X): stacked 200-page striations!
      {
        n: [1, 0, 0], mat: 1,
        verts: [
          [hw, h,  hl, 0, 0],
          [hw, 0,  hl, 0, 1],
          [hw, 0, -hl, 1, 1],
          [hw, h, -hl, 1, 0]
        ]
      }
    ];
  }

  // Exact signed volume of closed 3D convex polyhedron via origin tetrahedra
  function meshVolume(faces) {
    if (!faces || faces.length < 4) return 0;
    var vol6 = 0;
    for (var i = 0; i < faces.length; i++) {
      var vs = faces[i].verts;
      if (vs.length < 3) continue;
      var a = vs[0];
      for (var k = 1; k < vs.length - 1; k++) {
        var b = vs[k];
        var c = vs[k + 1];
        vol6 += a[0] * (b[1]*c[2] - b[2]*c[1])
              + a[1] * (b[2]*c[0] - b[0]*c[2])
              + a[2] * (b[0]*c[1] - b[1]*c[0]);
      }
    }
    return Math.abs(vol6) / 6.0;
  }

  function meshBoundsAndCentroid(faces) {
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    var sx = 0, sy = 0, sz = 0, count = 0;
    for (var i = 0; i < faces.length; i++) {
      var vs = faces[i].verts;
      for (var j = 0; j < vs.length; j++) {
        var v = vs[j];
        if (v[0] < minX) minX = v[0]; if (v[0] > maxX) maxX = v[0];
        if (v[1] < minY) minY = v[1]; if (v[1] > maxY) maxY = v[1];
        if (v[2] < minZ) minZ = v[2]; if (v[2] > maxZ) maxZ = v[2];
        sx += v[0]; sy += v[1]; sz += v[2]; count++;
      }
    }
    if (count === 0) {
      return { minX:0, maxX:0, minY:0, maxY:0, minZ:0, maxZ:0, cx:0, cy:0, cz:0, spanX:0, spanY:0, spanZ:0 };
    }
    return {
      minX: minX, maxX: maxX, minY: minY, maxY: maxY, minZ: minZ, maxZ: maxZ,
      cx: sx / count, cy: sy / count, cz: sz / count,
      spanX: maxX - minX, spanY: maxY - minY, spanZ: maxZ - minZ
    };
  }

  function dedupVerts(vs) {
    var out = [];
    for (var i = 0; i < vs.length; i++) {
      var a = vs[i];
      var prev = out.length > 0 ? out[out.length - 1] : null;
      if (!prev || Math.abs(a[0]-prev[0]) > 1e-4 || Math.abs(a[1]-prev[1]) > 1e-4 || Math.abs(a[2]-prev[2]) > 1e-4) {
        out.push(a);
      }
    }
    if (out.length > 2) {
      var f = out[0], l = out[out.length - 1];
      if (Math.abs(f[0]-l[0]) <= 1e-4 && Math.abs(f[1]-l[1]) <= 1e-4 && Math.abs(f[2]-l[2]) <= 1e-4) {
        out.pop();
      }
    }
    return out;
  }

  /**
   * Builds an oriented convex cap polygon from cut-plane intersection points
   * so both sliced 3D halves remain 100% solid watertight convex polyhedra!
   */
  function buildCapFace(pts, normal) {
    // Deduplicate points within epsilon
    var uniq = [];
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      var dup = false;
      for (var j = 0; j < uniq.length; j++) {
        var q = uniq[j];
        if (Math.abs(p[0]-q[0]) < 5e-4 && Math.abs(p[1]-q[1]) < 5e-4 && Math.abs(p[2]-q[2]) < 5e-4) {
          dup = true; break;
        }
      }
      if (!dup) uniq.push(p);
    }
    if (uniq.length < 3) return null;

    var cx = 0, cy = 0, cz = 0;
    for (var k = 0; k < uniq.length; k++) {
      cx += uniq[k][0]; cy += uniq[k][1]; cz += uniq[k][2];
    }
    cx /= uniq.length; cy /= uniq.length; cz /= uniq.length;

    // Build orthonormal tangent basis (tx, ty) on the cut plane
    var nx = normal[0], ny = normal[1], nz = normal[2];
    var ux = Math.abs(ny) < 0.9 ? 0 : 1;
    var uy = Math.abs(ny) < 0.9 ? 1 : 0;
    var uz = 0;
    var tx = uy * nz - uz * ny;
    var ty = uz * nx - ux * nz;
    var tz = ux * ny - uy * nx;
    var tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;

    var bx = ny * tz - nz * ty;
    var by = nz * tx - nx * tz;
    var bz = nx * ty - ny * tx;

    var items = [];
    for (var m = 0; m < uniq.length; m++) {
      var v = uniq[m];
      var dx = v[0] - cx, dy = v[1] - cy, dz = v[2] - cz;
      var px = dx * tx + dy * ty + dz * tz;
      var py = dx * bx + dy * by + dz * bz;
      // Map cap UVs neatly so stacked-page texture aligns vertically along Y!
      var capU = px * 3.5 + 0.5;
      var capV = clamp01(1.0 - (v[1] / BLOCK_H));
      items.push({ v: [v[0], v[1], v[2], capU, capV], ang: Math.atan2(py, px) });
    }
    items.sort(function (a, b) { return a.ang - b.ang; });

    var ordered = [];
    for (var r = 0; r < items.length; r++) ordered.push(items[r].v);

    // Ensure winding matches normal (right-hand rule: (v1-v0) x (v2-v0) dot n > 0)
    var v0 = ordered[0], v1 = ordered[1], v2 = ordered[2];
    var e1x = v1[0]-v0[0], e1y = v1[1]-v0[1], e1z = v1[2]-v0[2];
    var e2x = v2[0]-v0[0], e2y = v2[1]-v0[1], e2z = v2[2]-v0[2];
    var crx = e1y*e2z - e1z*e2y;
    var cry = e1z*e2x - e1x*e2z;
    var crz = e1x*e2y - e1y*e2x;
    if (crx * nx + cry * ny + crz * nz < 0) {
      ordered.reverse();
    }
    return { n: [nx, ny, nz], mat: 2, verts: ordered };
  }

  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

  /**
   * True 3D Arbitrary-Plane Convex Polyhedron Splitter!
   * Plane in block-local coordinates: dot(p - planeP, planeN) = 0.
   * Returns { hit, posMesh, negMesh, posVol, negVol, minDist, cutCenter }.
   */
  function splitConvexMesh3D(faces, ppx, ppy, ppz, nx, ny, nz) {
    var eps = 1e-4;
    var minAbs = Infinity;
    var hasPos = false;
    var hasNeg = false;

    for (var i = 0; i < faces.length; i++) {
      var vs = faces[i].verts;
      for (var j = 0; j < vs.length; j++) {
        var v = vs[j];
        var d = (v[0] - ppx) * nx + (v[1] - ppy) * ny + (v[2] - ppz) * nz;
        var ad = Math.abs(d);
        if (ad < minAbs) minAbs = ad;
        if (d > eps) hasPos = true;
        else if (d < -eps) hasNeg = true;
      }
    }

    if (!hasPos || !hasNeg) {
      return { hit: false, posMesh: [], negMesh: [], posVol: 0, negVol: 0, minDist: minAbs, cutCenter: [0,0,0] };
    }

    var posFaces = [];
    var negFaces = [];
    var capPts = [];

    for (var f = 0; f < faces.length; f++) {
      var face = faces[f];
      var verts = face.verts;
      var n = verts.length;
      var posV = [];
      var negV = [];

      for (var k = 0; k < n; k++) {
        var a = verts[k];
        var b = verts[(k + 1) % n];
        var da = (a[0] - ppx) * nx + (a[1] - ppy) * ny + (a[2] - ppz) * nz;
        var db = (b[0] - ppx) * nx + (b[1] - ppy) * ny + (b[2] - ppz) * nz;

        if (da >= -eps) posV.push(a);
        if (da <=  eps) negV.push(a);

        if ((da > eps && db < -eps) || (da < -eps && db > eps)) {
          var t = da / (da - db);
          var inter = [
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t,
            a[2] + (b[2] - a[2]) * t,
            a[3] + (b[3] - a[3]) * t,
            a[4] + (b[4] - a[4]) * t
          ];
          posV.push(inter);
          negV.push(inter);
          capPts.push(inter);
        } else if (Math.abs(da) <= eps) {
          capPts.push(a);
        }
      }

      var pClean = dedupVerts(posV);
      var nClean = dedupVerts(negV);
      if (pClean.length >= 3) posFaces.push({ n: face.n, mat: face.mat, verts: pClean });
      if (nClean.length >= 3) negFaces.push({ n: face.n, mat: face.mat, verts: nClean });
    }

    // Add opposing watertight Cap Faces along the 3D slice plane!
    if (capPts.length >= 3) {
      var capForPos = buildCapFace(capPts, [-nx, -ny, -nz]);
      var capForNeg = buildCapFace(capPts, [ nx,  ny,  nz]);
      if (capForPos) posFaces.push(capForPos);
      if (capForNeg) negFaces.push(capForNeg);
    }

    var pVol = meshVolume(posFaces);
    var nVol = meshVolume(negFaces);
    var hit = pVol > 1e-6 && nVol > 1e-6;

    var ccx = 0, ccy = 0, ccz = 0;
    if (capPts.length > 0) {
      for (var c = 0; c < capPts.length; c++) {
        ccx += capPts[c][0]; ccy += capPts[c][1]; ccz += capPts[c][2];
      }
      ccx /= capPts.length; ccy /= capPts.length; ccz /= capPts.length;
    }

    return {
      hit: hit,
      posMesh: posFaces,
      negMesh: negFaces,
      posVol: pVol,
      negVol: nVol,
      minDist: 0,
      cutCenter: [ccx, ccy, ccz]
    };
  }

  /**
   * Maps a sheared 3D chunk's centroid to the thesis section that got chopped off!
   */
  function detectSection3D(faces) {
    var b = meshBoundsAndCentroid(faces);
    // Remember: -Z is top of thesis (toward Advisor), +Z is bottom (toward camera)
    if (b.cz < -0.085) return b.cx < 0 ? '论文标题' : '中英文摘要';
    if (b.cz < 0.0)    return b.cx < 0 ? '一、绪论' : '二、核心算法';
    if (b.cz < 0.09)   return b.cx < 0 ? '三、关键创新点' : '四、实验数据';
    return b.cx < 0 ? '参考文献' : '致谢导师';
  }

  /**
   * Serializes a convex face list into interleaved Float32Array:
   * [x, y, z, nx, ny, nz, u, v, matId] (9 floats per vertex, triangles)
   */
  function packConvexMesh(faces) {
    var triCount = 0;
    for (var i = 0; i < faces.length; i++) {
      var vn = faces[i].verts.length;
      if (vn >= 3) triCount += (vn - 2);
    }
    var arr = new Float32Array(triCount * 3 * 9);
    var o = 0;
    for (var f = 0; f < faces.length; f++) {
      var face = faces[f];
      var vs = face.verts;
      var nx = face.n[0], ny = face.n[1], nz = face.n[2];
      var mat = face.mat;
      for (var k = 1; k < vs.length - 1; k++) {
        var tri = [vs[0], vs[k], vs[k + 1]];
        for (var t = 0; t < 3; t++) {
          var v = tri[t];
          arr[o++] = v[0]; arr[o++] = v[1]; arr[o++] = v[2];
          arr[o++] = nx;   arr[o++] = ny;   arr[o++] = nz;
          arr[o++] = v[3]; arr[o++] = v[4]; arr[o++] = mat;
        }
      }
    }
    return { data: arr, vertCount: triCount * 3 };
  }

  // ==================== Procedural 3D Primitive Builders ====================
  function makeBoxGeom(w, h, d, matId) {
    var hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
    var m = matId || 0;
    var faces = [
      { n:[0,1,0],  mat:m, verts:[[-hw,hh,-hd,0,0],[-hw,hh,hd,0,1],[hw,hh,hd,1,1],[hw,hh,-hd,1,0]] },
      { n:[0,-1,0], mat:m, verts:[[-hw,-hh,hd,0,1],[-hw,-hh,-hd,0,0],[hw,-hh,-hd,1,0],[hw,-hh,hd,1,1]] },
      { n:[0,0,1],  mat:m, verts:[[-hw,hh,hd,0,0],[-hw,-hh,hd,0,1],[hw,-hh,hd,1,1],[hw,hh,hd,1,0]] },
      { n:[0,0,-1], mat:m, verts:[[hw,hh,-hd,0,0],[hw,-hh,-hd,0,1],[-hw,-hh,-hd,1,1],[-hw,hh,-hd,1,0]] },
      { n:[-1,0,0], mat:m, verts:[[-hw,hh,-hd,0,0],[-hw,-hh,-hd,0,1],[-hw,-hh,hd,1,1],[-hw,hh,hd,1,0]] },
      { n:[1,0,0],  mat:m, verts:[[hw,hh,hd,0,0],[hw,-hh,hd,0,1],[hw,-hh,-hd,1,1],[hw,hh,-hd,1,0]] }
    ];
    return packConvexMesh(faces);
  }

  function makeCylinderGeom(rTop, rBot, h, segs, matId) {
    var hh = h * 0.5;
    var m = matId || 0;
    var triCount = segs * 4;
    var arr = new Float32Array(triCount * 3 * 9);
    var o = 0;

    function pushV(x, y, z, nx, ny, nz, u, v) {
      arr[o++] = x; arr[o++] = y; arr[o++] = z;
      arr[o++] = nx; arr[o++] = ny; arr[o++] = nz;
      arr[o++] = u; arr[o++] = v; arr[o++] = m;
    }

    for (var i = 0; i < segs; i++) {
      var a0 = (i / segs) * Math.PI * 2;
      var a1 = ((i + 1) / segs) * Math.PI * 2;
      var c0 = Math.cos(a0), s0 = Math.sin(a0);
      var c1 = Math.cos(a1), s1 = Math.sin(a1);
      var u0 = i / segs, u1 = (i + 1) / segs;

      // Side quad (2 tris)
      pushV(c0*rTop,  hh, s0*rTop, c0, 0, s0, u0, 0);
      pushV(c0*rBot, -hh, s0*rBot, c0, 0, s0, u0, 1);
      pushV(c1*rBot, -hh, s1*rBot, c1, 0, s1, u1, 1);

      pushV(c0*rTop,  hh, s0*rTop, c0, 0, s0, u0, 0);
      pushV(c1*rBot, -hh, s1*rBot, c1, 0, s1, u1, 1);
      pushV(c1*rTop,  hh, s1*rTop, c1, 0, s1, u1, 0);

      // Top cap
      pushV(0, hh, 0, 0, 1, 0, 0.5, 0.5);
      pushV(c1*rTop, hh, s1*rTop, 0, 1, 0, 0.5+c1*0.5, 0.5+s1*0.5);
      pushV(c0*rTop, hh, s0*rTop, 0, 1, 0, 0.5+c0*0.5, 0.5+s0*0.5);

      // Bottom cap
      pushV(0, -hh, 0, 0, -1, 0, 0.5, 0.5);
      pushV(c0*rBot, -hh, s0*rBot, 0, -1, 0, 0.5+c0*0.5, 0.5+s0*0.5);
      pushV(c1*rBot, -hh, s1*rBot, 0, -1, 0, 0.5+c1*0.5, 0.5+s1*0.5);
    }
    return { data: arr, vertCount: triCount * 3 };
  }

  function makeSphereGeom(radius, rings, segs, matId) {
    var m = matId || 0;
    var triCount = rings * segs * 2;
    var arr = new Float32Array(triCount * 3 * 9);
    var o = 0;

    function pushS(th, ph) {
      var sinT = Math.sin(th), cosT = Math.cos(th);
      var sinP = Math.sin(ph), cosP = Math.cos(ph);
      var nx = sinT * cosP, ny = cosT, nz = sinT * sinP;
      arr[o++] = nx * radius; arr[o++] = ny * radius; arr[o++] = nz * radius;
      arr[o++] = nx; arr[o++] = ny; arr[o++] = nz;
      arr[o++] = ph / (Math.PI * 2); arr[o++] = th / Math.PI; arr[o++] = m;
    }

    for (var r = 0; r < rings; r++) {
      var t0 = (r / rings) * Math.PI;
      var t1 = ((r + 1) / rings) * Math.PI;
      for (var s = 0; s < segs; s++) {
        var p0 = (s / segs) * Math.PI * 2;
        var p1 = ((s + 1) / segs) * Math.PI * 2;
        pushS(t0, p0); pushS(t1, p0); pushS(t1, p1);
        pushS(t0, p0); pushS(t1, p1); pushS(t0, p1);
      }
    }
    return { data: arr, vertCount: triCount * 3 };
  }

  // Tapered tailored blazer torso (wider sculpted shoulders tapering neatly into waist!)
  function makeTaperedBoxGeom(wTop, wBot, h, dTop, dBot, matId) {
    var m = matId || 0;
    var wt = wTop * 0.5, wb = wBot * 0.5, hh = h * 0.5, dt = dTop * 0.5, db = dBot * 0.5;
    var faces = [
      { n:[0,1,0],  mat:m, verts:[[-wt,hh,-dt,0,0],[-wt,hh,dt,0,1],[wt,hh,dt,1,1],[wt,hh,-dt,1,0]] },
      { n:[0,-1,0], mat:m, verts:[[-wb,-hh,db,0,1],[-wb,-hh,-db,0,0],[wb,-hh,-db,1,0],[wb,-hh,db,1,1]] },
      { n:[0,0.08,0.996],  mat:m, verts:[[-wt,hh,dt,0,0],[-wb,-hh,db,0,1],[wb,-hh,db,1,1],[wt,hh,dt,1,0]] },
      { n:[0,0.08,-0.996], mat:m, verts:[[wt,hh,-dt,0,0],[wb,-hh,-db,0,1],[-wb,-hh,-db,1,1],[-wt,hh,-dt,1,0]] },
      { n:[-0.98,0.18,0],  mat:m, verts:[[-wt,hh,-dt,0,0],[-wb,-hh,-db,0,1],[-wb,-hh,db,1,1],[-wt,hh,dt,1,0]] },
      { n:[0.98,0.18,0],   mat:m, verts:[[wt,hh,dt,0,0],[wb,-hh,db,0,1],[wb,-hh,-db,1,1],[wt,hh,-dt,1,0]] }
    ];
    return packConvexMesh(faces);
  }

  // Batches an array of static boxes [{x,y,z,sx,sy,sz,col:[r,g,b]}] into ONE single VBO!
  // Encodes per-vertex tint cleanly into (u, v, mat) -> (r, g, b) when uBatchColor=1!
  function packColoredBoxes(list) {
    var unit = makeBoxGeom(1, 1, 1, 0);
    var perBoxFloats = unit.vertCount * 9;
    var out = new Float32Array(list.length * perBoxFloats);
    var o = 0;
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var c = b.col;
      for (var k = 0; k < unit.data.length; k += 9) {
        out[o++] = unit.data[k]     * b.sx + b.x;
        out[o++] = unit.data[k + 1] * b.sy + b.y;
        out[o++] = unit.data[k + 2] * b.sz + b.z;
        out[o++] = unit.data[k + 3];
        out[o++] = unit.data[k + 4];
        out[o++] = unit.data[k + 5];
        out[o++] = c[0];
        out[o++] = c[1];
        out[o++] = c[2];
      }
    }
    return { data: out, vertCount: list.length * unit.vertCount };
  }

  MR.mesh3d = {
    TABLE_HALF_W: TABLE_HALF_W,
    BLOCK_HALF_W: BLOCK_HALF_W,
    BLOCK_HALF_L: BLOCK_HALF_L,
    BLOCK_H: BLOCK_H,
    TOTAL_CM: TOTAL_CM,
    INITIAL_VOL: INITIAL_VOL,
    mat4Identity: mat4Identity,
    mat4Perspective: mat4Perspective,
    mat4LookAt: mat4LookAt,
    mat4Mul: mat4Mul,
    mat4FromTRS: mat4FromTRS,
    projectWorldToScreen: projectWorldToScreen,
    createThesisBlockMesh: createThesisBlockMesh,
    meshVolume: meshVolume,
    meshBoundsAndCentroid: meshBoundsAndCentroid,
    splitConvexMesh3D: splitConvexMesh3D,
    detectSection3D: detectSection3D,
    packConvexMesh: packConvexMesh,
    makeBoxGeom: makeBoxGeom,
    makeTaperedBoxGeom: makeTaperedBoxGeom,
    packColoredBoxes: packColoredBoxes,
    makeCylinderGeom: makeCylinderGeom,
    makeSphereGeom: makeSphereGeom
  };
})(window);
