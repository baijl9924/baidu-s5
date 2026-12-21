(function (global) {
  'use strict';

  // 3 张纯离线手工蓝图关卡（所有走廊宽度 >= 96px，确保 0 卡死、巡逻路径无穿墙、双撤离点策略清晰）
  var MAPS = [
    {
      id: 'campus_night',
      name: '深夜教学楼',
      tag: '新手局 · 高容错',
      subtitle: '摸走教务保险柜，躲开手电宿管！',
      timeLimit: 95,
      redBoost: 0.05,
      width: 980,
      height: 1180,
      spawn: { x: 145, y: 1055 },
      exits: [
        {
          id: 'safe_gate',
          name: '楼梯保底门',
          tag: '不烧心 ×1.0',
          x: 165,
          y: 165,
          r: 56,
          mult: 1.0,
          unlockAt: 10,
          holdSec: 2.4,
          highRisk: false
        },
        {
          id: 'bonus_gate',
          name: '教务加码闸',
          tag: '贪心 ×1.6',
          x: 825,
          y: 155,
          r: 56,
          mult: 1.6,
          unlockAt: 15,
          holdSec: 2.8,
          highRisk: true
        }
      ],
      walls: [
        // 建筑外墙
        { x: 0, y: 0, w: 980, h: 36, label: '' },
        { x: 0, y: 1144, w: 980, h: 36, label: '' },
        { x: 0, y: 0, w: 36, h: 1180, label: '' },
        { x: 944, y: 0, w: 36, h: 1180, label: '' },

        // 下层阶梯教室隔断
        { x: 280, y: 860, w: 220, h: 42, label: '阶梯课桌' },
        { x: 640, y: 840, w: 180, h: 48, label: '自习长桌' },
        { x: 140, y: 690, w: 190, h: 44, label: '资料柜组' },

        // 中央大厅柱群与讲台
        { x: 455, y: 560, w: 120, h: 120, label: '天井方柱' },
        { x: 700, y: 575, w: 135, h: 46, label: '器材架' },

        // 上层教务区与保险间半隔断
        { x: 150, y: 390, w: 210, h: 42, label: '公告屏风' },
        { x: 520, y: 345, w: 44, h: 165, label: '教务隔墙' },
        { x: 685, y: 345, w: 160, h: 44, label: '档案台' }
      ],
      crates: [
        { id: 'c1', x: 155, y: 905, tier: 'desk', label: '早八课桌' },
        { id: 'c2', x: 550, y: 975, tier: 'desk', label: '后排书柜' },
        { id: 'c3', x: 855, y: 955, tier: 'locker', label: '社团储物柜' },
        { id: 'c4', x: 155, y: 565, tier: 'locker', label: '值班室铁柜' },
        { id: 'c5', x: 845, y: 695, tier: 'locker', label: '实验室箱' },
        { id: 'c6', x: 325, y: 265, tier: 'locker', label: '试卷收纳箱' },
        { id: 'c7', x: 775, y: 455, tier: 'safe', label: '教务大红保险柜' }
      ],
      guards: [
        {
          id: 'g1',
          name: '手电宿管',
          role: 'patrol',
          speed: 78,
          chaseSpeed: 142,
          visionRange: 215,
          visionHalfAngle: 0.50,
          hearRadius: 150,
          waypoints: [
            { x: 250, y: 780 },
            { x: 620, y: 780 },
            { x: 620, y: 510 },
            { x: 350, y: 510 }
          ]
        },
        {
          id: 'g2',
          name: '六套卷王',
          role: 'heavy',
          speed: 72,
          chaseSpeed: 152,
          visionRange: 235,
          visionHalfAngle: 0.48,
          hearRadius: 165,
          waypoints: [
            { x: 635, y: 265 },
            { x: 865, y: 265 },
            { x: 865, y: 510 },
            { x: 635, y: 510 }
          ]
        }
      ],
      roomLabels: [
        { x: 185, y: 1005, text: '一楼入口' },
        { x: 760, y: 1000, text: '通宵自习室' },
        { x: 515, y: 725, text: '中庭走廊' },
        { x: 225, y: 255, text: '安全楼梯间' },
        { x: 755, y: 250, text: '教务核心金库' }
      ]
    },

    {
      id: 'office_midnight',
      name: '凌晨写字楼',
      tag: '进阶局 · 双大红柜',
      subtitle: '穿工位迷宫，遛哭巡查主管冲天台！',
      timeLimit: 105,
      redBoost: 0.14,
      width: 1060,
      height: 1260,
      spawn: { x: 530, y: 1145 },
      exits: [
        {
          id: 'safe_gate',
          name: '货梯保底口',
          tag: '不烧心 ×1.0',
          x: 155,
          y: 230,
          r: 56,
          mult: 1.0,
          unlockAt: 12,
          holdSec: 2.5,
          highRisk: false
        },
        {
          id: 'bonus_gate',
          name: '天台加码闸',
          tag: '贪心 ×1.85',
          x: 905,
          y: 165,
          r: 56,
          mult: 1.85,
          unlockAt: 18,
          holdSec: 3.0,
          highRisk: true
        }
      ],
      walls: [
        { x: 0, y: 0, w: 1060, h: 36, label: '' },
        { x: 0, y: 1224, w: 1060, h: 36, label: '' },
        { x: 0, y: 0, w: 36, h: 1260, label: '' },
        { x: 1024, y: 0, w: 36, h: 1260, label: '' },

        // 前台与工位隔板
        { x: 350, y: 970, w: 360, h: 40, label: '前台屏风' },
        { x: 150, y: 785, w: 180, h: 44, label: 'A区工位' },
        { x: 465, y: 740, w: 130, h: 110, label: '茶水间岛台' },
        { x: 730, y: 785, w: 180, h: 44, label: 'B区工位' },

        // 中部会议室围挡
        { x: 155, y: 515, w: 220, h: 44, label: '复盘会议桌' },
        { x: 510, y: 470, w: 42, h: 175, label: '玻璃隔断' },
        { x: 695, y: 515, w: 205, h: 44, label: '财务档案架' },

        // 高层总监室
        { x: 295, y: 275, w: 44, h: 150, label: '货梯墙' },
        { x: 590, y: 240, w: 220, h: 44, label: '总监长桌' }
      ],
      crates: [
        { id: 'o1', x: 145, y: 1065, tier: 'desk', label: '实习生工位' },
        { id: 'o2', x: 915, y: 1065, tier: 'desk', label: '快递暂存架' },
        { id: 'o3', x: 245, y: 695, tier: 'locker', label: '摸鱼零食柜' },
        { id: 'o4', x: 830, y: 695, tier: 'locker', label: '茶水间冷柜' },
        { id: 'o5', x: 255, y: 425, tier: 'safe', label: '会议室保险柜' },
        { id: 'o6', x: 825, y: 425, tier: 'locker', label: '财务凭证柜' },
        { id: 'o7', x: 705, y: 155, tier: 'safe', label: '总监大红金库' },
        { id: 'o8', x: 530, y: 675, tier: 'desk', label: '前台盲盒箱' }
      ],
      guards: [
        {
          id: 'og1',
          name: '咖啡巡查员',
          role: 'fast',
          speed: 92,
          chaseSpeed: 158,
          visionRange: 205,
          visionHalfAngle: 0.46,
          hearRadius: 175,
          waypoints: [
            { x: 140, y: 895 },
            { x: 915, y: 895 },
            { x: 915, y: 625 },
            { x: 140, y: 625 }
          ]
        },
        {
          id: 'og2',
          name: '六套主管',
          role: 'heavy',
          speed: 78,
          chaseSpeed: 154,
          visionRange: 250,
          visionHalfAngle: 0.52,
          hearRadius: 165,
          waypoints: [
            { x: 420, y: 365 },
            { x: 930, y: 365 },
            { x: 930, y: 620 },
            { x: 615, y: 620 }
          ]
        },
        {
          id: 'og3',
          name: '夜班保安',
          role: 'patrol',
          speed: 82,
          chaseSpeed: 148,
          visionRange: 220,
          visionHalfAngle: 0.48,
          hearRadius: 155,
          waypoints: [
            { x: 130, y: 360 },
            { x: 455, y: 360 },
            { x: 455, y: 155 },
            { x: 235, y: 155 }
          ]
        }
      ],
      roomLabels: [
        { x: 530, y: 1080, text: '大厅前台' },
        { x: 530, y: 890, text: '开放工位区' },
        { x: 255, y: 590, text: '大复盘会议室' },
        { x: 800, y: 590, text: '财务档案区' },
        { x: 700, y: 315, text: '总监核心区' }
      ]
    },

    {
      id: 'vault_warehouse',
      name: '黄金盲盒仓',
      tag: '修罗局 · 高大红率',
      subtitle: '满仓三座大红保险柜，全装大佬四面围堵！',
      timeLimit: 115,
      redBoost: 0.28,
      width: 1100,
      height: 1320,
      spawn: { x: 550, y: 1205 },
      exits: [
        {
          id: 'safe_gate',
          name: '卸货保底门',
          tag: '不烧心 ×1.0',
          x: 155,
          y: 1140,
          r: 56,
          mult: 1.0,
          unlockAt: 15,
          holdSec: 2.6,
          highRisk: false
        },
        {
          id: 'bonus_gate',
          name: '金库极速闸',
          tag: '满载 ×2.2',
          x: 550,
          y: 145,
          r: 58,
          mult: 2.2,
          unlockAt: 22,
          holdSec: 3.1,
          highRisk: true
        }
      ],
      walls: [
        { x: 0, y: 0, w: 1100, h: 36, label: '' },
        { x: 0, y: 1284, w: 1100, h: 36, label: '' },
        { x: 0, y: 0, w: 36, h: 1320, label: '' },
        { x: 1064, y: 0, w: 36, h: 1320, label: '' },

        // 货架纵横阵列
        { x: 230, y: 945, w: 210, h: 46, label: 'A1重货架' },
        { x: 660, y: 945, w: 210, h: 46, label: 'A2重货架' },
        { x: 470, y: 740, w: 160, h: 110, label: '分拣中岛' },
        { x: 150, y: 695, w: 160, h: 46, label: 'B1盲盒架' },
        { x: 790, y: 695, w: 160, h: 46, label: 'B2盲盒架' },
        { x: 260, y: 455, w: 195, h: 46, label: 'C1高价值架' },
        { x: 645, y: 455, w: 195, h: 46, label: 'C2高价值架' },
        { x: 485, y: 265, w: 130, h: 42, label: '金库防爆盾' }
      ],
      crates: [
        { id: 'w1', x: 325, y: 1065, tier: 'locker', label: '拆封卡板箱' },
        { id: 'w2', x: 775, y: 1065, tier: 'locker', label: '义乌发往箱' },
        { id: 'w3', x: 155, y: 810, tier: 'locker', label: '西区神秘柜' },
        { id: 'w4', x: 945, y: 810, tier: 'locker', label: '东区神秘柜' },
        { id: 'w5', x: 550, y: 660, tier: 'safe', label: '中岛大红箱' },
        { id: 'w6', x: 155, y: 565, tier: 'locker', label: '孤品尾货箱' },
        { id: 'w7', x: 945, y: 565, tier: 'locker', label: '潮玩囤货箱' },
        { id: 'w8', x: 215, y: 270, tier: 'safe', label: '左翼大红金库' },
        { id: 'w9', x: 885, y: 270, tier: 'safe', label: '右翼大红金库' }
      ],
      guards: [
        {
          id: 'wg1',
          name: '六套重装哥',
          role: 'heavy',
          speed: 80,
          chaseSpeed: 156,
          visionRange: 245,
          visionHalfAngle: 0.52,
          hearRadius: 175,
          waypoints: [
            { x: 145, y: 870 },
            { x: 955, y: 870 },
            { x: 955, y: 1065 },
            { x: 430, y: 1065 }
          ]
        },
        {
          id: 'wg2',
          name: '疾跑抓鼠员',
          role: 'fast',
          speed: 96,
          chaseSpeed: 165,
          visionRange: 215,
          visionHalfAngle: 0.45,
          hearRadius: 185,
          waypoints: [
            { x: 135, y: 590 },
            { x: 405, y: 590 },
            { x: 405, y: 365 },
            { x: 135, y: 365 }
          ]
        },
        {
          id: 'wg3',
          name: '夜视监工',
          role: 'patrol',
          speed: 88,
          chaseSpeed: 158,
          visionRange: 240,
          visionHalfAngle: 0.48,
          hearRadius: 175,
          waypoints: [
            { x: 695, y: 590 },
            { x: 965, y: 590 },
            { x: 965, y: 365 },
            { x: 695, y: 365 }
          ]
        },
        {
          id: 'wg4',
          name: '满配红温大佬',
          role: 'heavy',
          speed: 84,
          chaseSpeed: 168,
          visionRange: 255,
          visionHalfAngle: 0.54,
          hearRadius: 190,
          waypoints: [
            { x: 350, y: 190 },
            { x: 750, y: 190 },
            { x: 750, y: 375 },
            { x: 350, y: 375 }
          ]
        }
      ],
      roomLabels: [
        { x: 550, y: 1125, text: '南门集散道' },
        { x: 550, y: 890, text: '中心分拣岛' },
        { x: 225, y: 375, text: '左翼金库区' },
        { x: 875, y: 375, text: '右翼金库区' },
        { x: 550, y: 220, text: '核心加码通道' }
      ]
    }
  ];

  global.RatMaps = {
    MAPS: MAPS
  };
})(window);
