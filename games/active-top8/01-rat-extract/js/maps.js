(function (global) {
  'use strict';

  // 专注打磨单一旗舰场景：「深夜教务大楼」
  // 拥有 6 个功能分明的特色房间（地面肌理/地毯/木地板/警戒线/家具装饰细节），随 3 档难度动态激活更多巡逻与大红保险柜！
  var CAMPUS_MAP = {
    id: 'campus_flagship',
    name: '深夜教务大楼',
    width: 1080,
    height: 1360,
    spawn: { x: 215, y: 1130 },

    // 分区地面材质（一次性离屏烘焙，零每帧开销）
    zones: [
      { x: 36, y: 880, w: 390, h: 480, style: 'tile', title: '一楼值班大厅', titleY: 1052 },
      { x: 426, y: 860, w: 618, h: 500, style: 'wood', title: '通宵自习阶梯教室', titleY: 1042 },
      { x: 36, y: 470, w: 350, h: 410, style: 'carpet_blue', title: '社团物资与值班室' },
      { x: 386, y: 470, w: 658, h: 390, style: 'marble', title: '中庭天井回廊' },
      { x: 36, y: 36, w: 460, h: 434, style: 'stair', title: '安全楼梯与试卷库' },
      { x: 496, y: 36, w: 548, h: 434, style: 'vault_red', title: '教务核心金库区' }
    ],

    // 纯装饰环境道具（不阻挡碰撞，增强空间烟火气与方向锚点）
    props: [
      { type: 'mat', x: 165, y: 1150, w: 100, h: 46, label: '欢迎摸鱼' },
      { type: 'chalkboard', x: 560, y: 1202, w: 240, h: 16, label: '距早八还剩 6 小时' },
      { type: 'plant', x: 75, y: 920, r: 16 },
      { type: 'plant', x: 995, y: 905, r: 16 },
      { type: 'plant', x: 420, y: 505, r: 16 },
      { type: 'plant', x: 995, y: 495, r: 16 },
      { type: 'caution_strip', x: 520, y: 462, w: 490, h: 14 },
      { type: 'lamp', x: 165, y: 1030, r: 95, color: 'rgba(255, 224, 130, 0.20)' },
      { type: 'lamp', x: 735, y: 1020, r: 125, color: 'rgba(255, 232, 160, 0.16)' },
      { type: 'lamp', x: 825, y: 265, r: 140, color: 'rgba(239, 68, 68, 0.16)' },
      { type: 'lamp', x: 175, y: 165, r: 110, color: 'rgba(20, 184, 166, 0.18)' }
    ],

    exits: [
      {
        id: 'safe_gate',
        name: '楼梯保底门',
        tag: '不烧心 ×1.0',
        x: 175,
        y: 165,
        r: 62,
        mult: 1.0,
        unlockAt: 5,
        holdSec: 2.0,
        highRisk: false
      },
      {
        id: 'bonus_gate',
        name: '教务加码闸',
        tag: '贪心 ×1.7',
        x: 915,
        y: 155,
        r: 62,
        mult: 1.7,
        unlockAt: 10,
        holdSec: 2.5,
        highRisk: true
      }
    ],

    // 墙体与高质感实体家具（走廊宽度均 >= 104px，零卡墙）
    walls: [
      // 外墙
      { x: 0, y: 0, w: 1080, h: 36, kind: 'wall', label: '' },
      { x: 0, y: 1324, w: 1080, h: 36, kind: 'wall', label: '' },
      { x: 0, y: 0, w: 36, h: 1360, kind: 'wall', label: '' },
      { x: 1044, y: 0, w: 36, h: 1360, kind: 'wall', label: '' },

      // 一楼大厅 & 通宵自习教室
      { x: 300, y: 940, w: 220, h: 46, kind: 'desk', label: '阶梯课桌 A' },
      { x: 675, y: 940, w: 215, h: 46, kind: 'desk', label: '阶梯课桌 B' },
      { x: 145, y: 760, w: 205, h: 46, kind: 'cabinet', label: '社团资料柜' },

      // 中庭回廊与柱群
      { x: 475, y: 615, w: 135, h: 125, kind: 'pillar', label: '中庭天井柱' },
      { x: 760, y: 635, w: 160, h: 48, kind: 'desk', label: '实验器材台' },

      // 楼梯间与教务金库隔墙
      { x: 155, y: 420, w: 225, h: 44, kind: 'cabinet', label: '公告屏风墙' },
      { x: 545, y: 315, w: 46, h: 190, kind: 'wall', label: '金库隔墙' },
      { x: 735, y: 345, w: 175, h: 46, kind: 'cabinet', label: '档案阅卷台' }
    ],

    // 9 个搜刮点（其中 3 个金库级保险柜按难度依次升级为大红金库！）
    crates: [
      { id: 'c1', x: 165, y: 970, tier: 'desk', label: '早八课桌' },
      { id: 'c2', x: 590, y: 1075, tier: 'desk', label: '后排书柜' },
      { id: 'c3', x: 945, y: 1065, tier: 'locker', label: '社团储物柜' },
      { id: 'c4', x: 155, y: 625, tier: 'locker', label: '值班室铁柜', safeAtDiff: 2 },
      { id: 'c5', x: 935, y: 765, tier: 'locker', label: '实验室箱' },
      { id: 'c6', x: 355, y: 270, tier: 'locker', label: '试卷封存箱', safeAtDiff: 1 },
      { id: 'c7', x: 830, y: 455, tier: 'safe', label: '教务大红金库' },
      { id: 'c8', x: 675, y: 165, tier: 'locker', label: '院长秘密抽屉' },
      { id: 'c9', x: 540, y: 805, tier: 'desk', label: '中庭失物箱' }
    ],

    // 3 台动态红外监控探头（摸鱼局1台、常规局2台、修罗局3台全开；坐标距墙面外留 4px 确保射线起点不贴内壁）
    cameras: [
      { id: 'cam1', x: 595, y: 472, baseAngle: 0.42, sweep: 0.72, range: 220, halfAngle: 0.22, speed: 0.92, label: '金库监控' },
      { id: 'cam2', x: 470, y: 675, baseAngle: 2.82, sweep: 0.78, range: 210, halfAngle: 0.22, speed: 1.08, label: '中庭监控' },
      { id: 'cam3', x: 384, y: 416, baseAngle: -1.95, sweep: 0.68, range: 215, halfAngle: 0.22, speed: 1.24, label: '楼梯监控' }
    ],

    // 5 名压迫感十足的特色巡逻员（所有巡逻路径严格避开桌柜墙柱，走廊净宽 >= 45px，零卡桌！）
    guards: [
      {
        id: 'g1',
        name: '手电宿管',
        role: 'patrol',
        speed: 96,
        chaseSpeed: 184,
        visionRange: 225,
        visionHalfAngle: 0.50,
        hearRadius: 185,
        waypoints: [
          { x: 410, y: 855 },
          { x: 685, y: 855 },
          { x: 685, y: 555 },
          { x: 410, y: 555 },
          { x: 245, y: 855 }
        ]
      },
      {
        id: 'g2',
        name: '六套卷王',
        role: 'heavy',
        speed: 92,
        chaseSpeed: 192,
        visionRange: 250,
        visionHalfAngle: 0.52,
        hearRadius: 200,
        waypoints: [
          { x: 655, y: 255 },
          { x: 960, y: 255 },
          { x: 960, y: 540 },
          { x: 655, y: 540 }
        ]
      },
      {
        id: 'g3',
        name: '咖啡巡查员',
        role: 'fast',
        speed: 108,
        chaseSpeed: 200,
        visionRange: 215,
        visionHalfAngle: 0.46,
        hearRadius: 210,
        waypoints: [
          { x: 118, y: 525 },
          { x: 425, y: 525 },
          { x: 425, y: 280 },
          { x: 118, y: 280 }
        ]
      },
      {
        id: 'g4',
        name: '满配红温大佬',
        role: 'boss',
        speed: 102,
        chaseSpeed: 204,
        visionRange: 255,
        visionHalfAngle: 0.52,
        hearRadius: 215,
        waypoints: [
          { x: 598, y: 1140 },
          { x: 965, y: 1140 },
          { x: 965, y: 785 },
          { x: 425, y: 785 },
          { x: 598, y: 865 }
        ]
      },
      {
        id: 'g5',
        name: '早八查寝主任',
        role: 'boss',
        speed: 114,
        chaseSpeed: 208,
        visionRange: 265,
        visionHalfAngle: 0.54,
        hearRadius: 230,
        waypoints: [
          { x: 650, y: 565 },
          { x: 650, y: 210 },
          { x: 440, y: 210 },
          { x: 440, y: 565 }
        ]
      }
    ]
  };

  global.RatMaps = {
    CAMPUS_MAP: CAMPUS_MAP
  };
})(window);
