(function (global) {
  'use strict';

  // 14 件带流派标签的星象遗物（卡面名称与 HUD 徽章 100% 一致）
  var RELICS = [
    {
      id: 'twin_prism',
      icon: '◈',
      tag: '分裂流',
      name: '双子星镜',
      short: '双子星镜',
      desc: '每发星珠首次撞击橙色星钉或火钉时，折射分裂出第 2 颗星珠！'
    },
    {
      id: 'magnet_pulse',
      icon: '◎',
      tag: '磁引流',
      name: '磁极星引',
      short: '磁极星引',
      desc: '释放「星引脉冲」时转向推力大增，冲击波范围扩大至 54px。'
    },
    {
      id: 'supernova_5',
      icon: '✹',
      tag: '爆裂流',
      name: '焚星连环',
      short: '焚星连环',
      desc: '单发连撞每满 5 次，立即引爆范围星火震碎周围星钉！'
    },
    {
      id: 'wall_mult',
      icon: '❖',
      tag: '倍镜流',
      name: '折光倍镜',
      short: '折光倍镜',
      desc: '星珠每次反弹炉壁，本发连击得分倍率直接 +1×！'
    },
    {
      id: 'pierce_iron',
      icon: '➤',
      tag: '穿透流',
      name: '贯日陨铁',
      short: '贯日陨铁',
      desc: '每发星珠前 3 次撞击直接穿透星钉且不损动能！'
    },
    {
      id: 'wide_skiff',
      icon: '⛵',
      tag: '续航流',
      name: '长明归舟',
      short: '长明归舟',
      desc: '底部归星舟大幅加宽 45%，接住星珠额外赠送 +350 星辉。'
    },
    {
      id: 'spark_shard',
      icon: '✦',
      tag: '爆裂流',
      name: '星火增殖',
      short: '星火增殖',
      desc: '每次击碎爆裂火钉，向四周喷射 2 颗高能小流星！'
    },
    {
      id: 'fast_pulse',
      icon: '⚡',
      tag: '磁引流',
      name: '极速充能',
      short: '极速充能',
      desc: '「星引脉冲」仅需 2 次撞击即可再次充满，全程高频变轨！'
    },
    {
      id: 'gold_resonance',
      icon: '☀',
      tag: '星轨流',
      name: '金律共鸣',
      short: '金律共鸣',
      desc: '清除橙色星钉得分额外 +60%，每过一炉额外补给 +1 颗星珠。'
    },
    {
      id: 'star_chord',
      icon: '✧',
      tag: '星轨流',
      name: '天琴光弦',
      short: '天琴光弦',
      desc: '单发击碎 2 颗以上橙色星钉触发的「星轨光弦」宽度翻倍且额外得分 +80%！'
    },
    {
      id: 'comet_tail',
      icon: '☄',
      tag: '穿透流',
      name: '彗尾加速',
      short: '彗尾加速',
      desc: '星珠初速度 +18%，重击紫晶护甲时直接一击碎甲！'
    },
    {
      id: 'gravity_lens',
      icon: '◐',
      tag: '星轨流',
      name: '引力透镜',
      short: '引力透镜',
      desc: '星珠飞掠未击碎橙色星钉 78px 内时产生柔和引力偏折，提升命中率！'
    },
    {
      id: 'echo_skiff',
      icon: '☾',
      tag: '续航流',
      name: '月汐回弹',
      short: '月汐回弹',
      desc: '归星舟接住星珠时，下一发初始倍率直接从 ×2 起步！'
    },
    {
      id: 'astral_chain',
      icon: '✴',
      tag: '分裂流',
      name: '星链折射',
      short: '星链折射',
      desc: '每次击碎橙色星钉时释放一道电弧，随机击毁 82px 内 1 颗相邻星钉！'
    }
  ];

  // 逻辑尺寸 450 x 800（归星舟轨道上移至 PLAY_BOTTOM = 616，确保所有钉子 <= 558 无遮挡）
  function buildStage(stageIdx) {
    var pegs = [];
    var portals = [];
    var bumpers = [];

    function addPeg(x, y, kind, orbit) {
      pegs.push({
        x: x,
        y: y,
        baseX: x,
        baseY: y,
        r: kind === 'bomb' ? 14 : (kind === 'gold' ? 13 : 11),
        kind: kind, // blue | gold | bomb | armor
        hp: kind === 'armor' ? 2 : 1,
        hit: false,
        hitAnim: 0,
        scale: 1,
        orbit: orbit || null
      });
    }

    if (stageIdx === 0) {
      // 第一炉 · 白羊引星（两枚火钉分置内弧左右两端间距 > 180px，杜绝一球互炸全清！）
      for (var i = 0; i < 9; i++) {
        var a = Math.PI * 0.14 + (i / 8) * Math.PI * 0.72;
        addPeg(225 + Math.cos(a) * 158, 252 + Math.sin(a) * 112, (i === 1 || i === 4 || i === 7) ? 'gold' : 'blue');
      }
      for (var j = 0; j < 7; j++) {
        var a2 = Math.PI * 0.16 + (j / 6) * Math.PI * 0.68;
        addPeg(225 + Math.cos(a2) * 116, 358 + Math.sin(a2) * 102, (j === 1 || j === 3 || j === 5) ? 'gold' : (j === 0 || j === 6 ? 'bomb' : 'blue'));
      }
      addPeg(130, 502, 'gold');
      addPeg(320, 502, 'gold');
      addPeg(225, 526, 'blue');
      addPeg(82, 434, 'blue');
      addPeg(368, 434, 'blue');
    } else if (stageIdx === 1) {
      // 第二炉 · 织女金梭（菱形织网 + 两根水平移动黄铜梭）
      var rows = [
        { y: 235, xs: [135, 225, 315], g: [225] },
        { y: 300, xs: [88, 178, 272, 362], g: [178, 272] },
        { y: 365, xs: [135, 225, 315], g: [135, 315], b: [225] },
        { y: 430, xs: [85, 165, 285, 365], g: [85, 365] },
        { y: 500, xs: [145, 225, 305], g: [225], b: [145, 305] }
      ];
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        for (var k = 0; k < row.xs.length; k++) {
          var x = row.xs[k];
          var kind = row.g && row.g.indexOf(x) !== -1 ? 'gold' : (row.b && row.b.indexOf(x) !== -1 ? 'bomb' : 'blue');
          addPeg(x, row.y, kind);
        }
      }
      bumpers.push({ x: 160, y: 268, w: 72, h: 12, minX: 70, maxX: 250, vx: 72 });
      bumpers.push({ x: 290, y: 465, w: 72, h: 12, minX: 195, maxX: 380, vx: -86 });
    } else if (stageIdx === 2) {
      // 第三炉 · 司南旋盘（中心缓转黄铜星盘）
      addPeg(225, 370, 'bomb');
      for (var c1 = 0; c1 < 8; c1++) {
        var ang1 = (c1 / 8) * Math.PI * 2;
        addPeg(225 + Math.cos(ang1) * 76, 370 + Math.sin(ang1) * 76, c1 % 2 === 0 ? 'gold' : 'blue', {
          cx: 225, cy: 370, radius: 76, angle: ang1, speed: 0.54
        });
      }
      for (var c2 = 0; c2 < 12; c2++) {
        var ang2 = (c2 / 12) * Math.PI * 2;
        var k2 = (c2 % 3 === 0) ? 'gold' : (c2 === 2 || c2 === 8 ? 'bomb' : 'blue');
        addPeg(225 + Math.cos(ang2) * 146, 370 + Math.sin(ang2) * 146, k2, {
          cx: 225, cy: 370, radius: 146, angle: ang2, speed: -0.34
        });
      }
      addPeg(82, 536, 'gold');
      addPeg(368, 536, 'gold');
    } else if (stageIdx === 3) {
      // 第四炉 · 蓬莱星门（双虫洞传送门循环连爆！）
      portals.push({ x: 96, y: 522, r: 21, toX: 338, toY: 220, color: '#53d8cc' });
      portals.push({ x: 354, y: 522, r: 21, toX: 112, toY: 220, color: '#f4b942' });
      for (var gy = 0; gy < 4; gy++) {
        var count = gy % 2 === 0 ? 5 : 4;
        var startX = gy % 2 === 0 ? 85 : 120;
        for (var gx = 0; gx < count; gx++) {
          var px = startX + gx * 70;
          var py = 258 + gy * 62;
          var kd = (gy === 1 && (gx === 1 || gx === 2)) || (gy === 3 && (gx === 0 || gx === 3)) || (gy === 0 && gx === 2) || (gy === 2 && (gx === 1 || gx === 3))
            ? 'gold'
            : ((gy === 2 && gx === 2) || (gy === 0 && (gx === 0 || gx === 4)) ? 'bomb' : 'blue');
          addPeg(px, py, kd);
        }
      }
      addPeg(225, 512, 'gold');
      addPeg(225, 554, 'gold');
    } else if (stageIdx === 4) {
      // 第五炉 · 昆仑钟阵（移动挡板上移至 y=252 彻底远离 y>=310 的紫晶拱阵，零穿模！）
      for (var i5 = 0; i5 < 10; i5++) {
        var a5 = -Math.PI * 0.85 + (i5 / 9) * Math.PI * 0.7;
        addPeg(225 + Math.cos(a5) * 155, 452 + Math.sin(a5) * 145, i5 % 2 === 0 ? 'gold' : 'armor');
      }
      addPeg(152, 370, 'bomb');
      addPeg(298, 370, 'bomb');
      addPeg(225, 422, 'gold');
      addPeg(142, 458, 'armor');
      addPeg(308, 458, 'armor');
      addPeg(225, 496, 'bomb');
      addPeg(102, 528, 'gold');
      addPeg(348, 528, 'gold');
      addPeg(225, 550, 'gold');
      bumpers.push({ x: 225, y: 252, w: 92, h: 12, minX: 112, maxX: 338, vx: 94 });
    } else if (stageIdx === 5) {
      // 第六炉 · 紫微垣终章
      addPeg(225, 362, 'gold');
      for (var m1 = 0; m1 < 6; m1++) {
        var am1 = (m1 / 6) * Math.PI * 2;
        addPeg(225 + Math.cos(am1) * 62, 362 + Math.sin(am1) * 62, m1 % 2 === 0 ? 'armor' : 'bomb', {
          cx: 225, cy: 362, radius: 62, angle: am1, speed: 0.72
        });
      }
      for (var m2 = 0; m2 < 12; m2++) {
        var am2 = (m2 / 12) * Math.PI * 2;
        var km2 = m2 % 2 === 0 ? 'gold' : 'blue';
        addPeg(225 + Math.cos(am2) * 138, 362 + Math.sin(am2) * 138, km2, {
          cx: 225, cy: 362, radius: 138, angle: am2, speed: -0.45
        });
      }
      addPeg(90, 526, 'gold');
      addPeg(225, 538, 'gold');
      addPeg(360, 526, 'gold');
      portals.push({ x: 64, y: 455, r: 20, toX: 375, toY: 222, color: '#53d8cc' });
      portals.push({ x: 386, y: 455, r: 20, toX: 75, toY: 222, color: '#f4b942' });
      bumpers.push({ x: 225, y: 202, w: 80, h: 12, minX: 115, maxX: 335, vx: 108 });
    } else {
      // 无尽星海第 7 重起：程序化对称星座生成器（单调递增转速与护甲，永不倒退！）
      var tier = stageIdx - 5;
      var speedScale = 1 + tier * 0.14;
      var pattern = tier % 3;
      var ringCount = pattern === 0 ? 10 : (pattern === 1 ? 8 : 12);
      var innerR = pattern === 2 ? 68 : 76;
      var outerR = 136;
      addPeg(225, 365, pattern === 1 ? 'bomb' : 'gold');
      for (var p1 = 0; p1 < 6; p1++) {
        var a1 = (p1 / 6) * Math.PI * 2 + tier * 0.3;
        var k1 = (p1 % 2 === 0) ? (tier >= 2 ? 'armor' : 'blue') : (p1 === 1 ? 'bomb' : 'gold');
        addPeg(225 + Math.cos(a1) * innerR, 365 + Math.sin(a1) * innerR, k1, {
          cx: 225, cy: 365, radius: innerR, angle: a1, speed: (pattern === 1 ? -0.68 : 0.65) * speedScale
        });
      }
      for (var p2 = 0; p2 < ringCount; p2++) {
        var a2e = (p2 / ringCount) * Math.PI * 2;
        var k2e = (p2 % 2 === 0) ? 'gold' : ((p2 % 4 === 1 && tier >= 3) ? 'armor' : 'blue');
        addPeg(225 + Math.cos(a2e) * outerR, 365 + Math.sin(a2e) * outerR, k2e, {
          cx: 225, cy: 365, radius: outerR, angle: a2e, speed: (pattern === 1 ? 0.42 : -0.44) * speedScale
        });
      }
      addPeg(96, 524, 'gold');
      addPeg(354, 524, 'gold');
      if (pattern !== 0) {
        portals.push({ x: 66, y: 458, r: 20, toX: 374, toY: 222, color: '#53d8cc' });
        portals.push({ x: 384, y: 458, r: 20, toX: 76, toY: 222, color: '#f4b942' });
      }
      bumpers.push({ x: 225, y: 198, w: 82, h: 12, minX: 108, maxX: 342, vx: 98 * speedScale });
    }

    // 标出星图星座序号（金星按序连成淡金星轨，清 2+ 金星即激发星轨光弦！）
    var goldOrder = 0;
    for (var g = 0; g < pegs.length; g++) {
      if (pegs[g].kind === 'gold') {
        pegs[g].constellationOrder = goldOrder++;
      }
    }

    return { pegs: pegs, portals: portals, bumpers: bumpers };
  }

  var STAGES = [
    {
      id: 1,
      short: '白羊',
      title: '第一炉 · 白羊引星',
      hint: '拖动瞄准松手发射，击碎所有橙色星钉过关！',
      balls: 8,
      diary: '白羊炉的黄铜弧轨再度咬合，第一束琥珀星光越过海雾照亮防波堤。'
    },
    {
      id: 2,
      short: '织女',
      title: '第二炉 · 织女金梭',
      hint: '借移动黄铜梭折入阵心，飞行中点屏定向「星引脉冲」变轨！',
      balls: 8,
      diary: '双梭往复织出银色光带，渔港钟楼的铜针在零点后首次重新走动。'
    },
    {
      id: 3,
      short: '司南',
      title: '第三炉 · 司南旋盘',
      hint: '算准旋转星盘的空隙切入内环，引爆核芯火钉串联星轨！',
      balls: 9,
      diary: '司南旋盘恢复自转，迷航在雾里的返港小船循着琉璃光找回航线。'
    },
    {
      id: 4,
      short: '蓬莱',
      title: '第四炉 · 蓬莱星门',
      hint: '将星珠送入底部星门，从顶穹倾泻而下打出超高连爆！',
      balls: 9,
      diary: '双星门折映出海上蜃楼，孩童们扒着窗台数起久违的流星。'
    },
    {
      id: 5,
      short: '昆仑',
      title: '第五炉 · 昆仑钟阵',
      hint: '紫晶护甲需撞击两次，用爆裂火钉或星轨光弦一口气震碎！',
      balls: 10,
      diary: '沉寂十年的昆仑星钟发出清越长鸣，山巅积雪反射出青碧微光。'
    },
    {
      id: 6,
      short: '紫微',
      title: '第六炉 · 紫微垣终章',
      hint: '终极双环旋盘与星门共振，点亮全部帝星重启整片夜空！',
      balls: 11,
      diary: '紫微帝星重归天枢，六炉共鸣化作极光幕布，冬夜海港迎来璀璨黎明。'
    }
  ];

  global.StarlightData = {
    STAGES: STAGES,
    RELICS: RELICS,
    buildStage: buildStage
  };
})(window);
