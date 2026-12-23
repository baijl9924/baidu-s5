/* 《这束光不走直线》8 关实算坐标、自由光影窗台与 8 页四段式《日常光学手账》 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LightBendsLevels = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LEVELS = [
    // ==================== 第 1 关 ====================
    {
      id: 1,
      title: '阁楼第一缕光',
      shortTitle: '一 · 镜面反射',
      mission: '沿木槽移动并轻转梳妆圆镜，避开橘猫把斜阳送给桌底绿萝',
      evalMode: 'l1_mirror',
      shelves: [
        { y: 156, x1: 16, x2: 112 },
        { y: 298, x1: 28, x2: 162 },
        { y: 404, x1: 20, x2: 342 }
      ],
      sources: [
        { x: 16, y: 62, dirDeg: 28.0, rayCount: 1, spacing: 0 }
      ],
      items: [
        {
          id: 'm1',
          name: '梳妆圆镜',
          kind: 'mirror',
          railType: 'line',
          x0: 142, y0: 129.0,
          x1: 212, y1: 166.2,
          tKey: 'm1_t', tDefault: 0.20,
          angKey: 'm1_ang', angDefault: 12.0,
          minAng: 0, maxAng: 90,
          halfLen: 32,
          rotatable: true,
          movable: true
        }
      ],
      statics: [],
      targets: [
        { kind: 'pothos', name: '北向绿萝', x: 276, y: 376, r: 24 }
      ],
      hazards: [
        { kind: 'cat', name: '午睡橘猫', x: 108, y: 278, r: 24 }
      ],
      chime: { x: 238, y: 272, r: 16, name: '玻璃风铃' },
      initialState: { m1_t: 0.20, m1_ang: 12.0 },
      verifiedSolution: { m1_t: 0.72, m1_ang: 48.6 },
      takeaway: '镜面每偏转一度，反射光就跟着拐两度；找准法线对称角，就能绕过打盹橘猫把午后斜阳借进背阴老阁楼。',
      journal: {
        num: '一',
        title: '镜面反射与两倍角',
        myth: '总觉得镜子转十度，墙上的反光斑也只挪十度，结果手才轻扭一下，光斑就“嗖”地扫到午睡橘猫脸上。',
        verify: '把梳妆圆镜轻轻旋过十度，法线跟着转十度，反射光足足偏转了二十度；沿着斜木槽微移镜座，还能绕开橘猫顺手拂响悬梁玻璃风铃。',
        principle: '光滑镜面遵守反射定律：入射光线、法线与反射光线共面，且反射角始终等于入射角。镜面转过一个角度时，法线同向偏转相同角度，导致入射角与反射角同步增减，反射光总偏转量正好是镜面转角的两倍。',
        daily: '调汽车后视镜时手指轻拨一点就能换一大片视野；潜望镜靠两块四十五度平面镜折弯视线；老街采光井也利用高处反光板把阳光送进背阴屋里。'
      }
    },

    // ==================== 第 2 关 ====================
    {
      id: 2,
      title: '窗台焦斑悬案',
      shortTitle: '二 · 水球聚光',
      mission: '调大圆镜并滑移满水圆球，护住旧报纸并聚光驱动太阳能铜翅风车',
      evalMode: 'l2_ball',
      shelves: [
        { y: 184, x1: 232, x2: 344 },
        { y: 282, x1: 72, x2: 264 },
        { y: 344, x1: 96, x2: 248 }
      ],
      sources: [
        { x: 16, y: 60.2, dirDeg: 18.0, rayCount: 13, spacing: 4.2 }
      ],
      items: [
        {
          id: 'm1',
          name: '高窗反光镜',
          kind: 'mirror',
          railType: 'fixed',
          x: 274, y: 144,
          angKey: 'm1_ang', angDefault: 62.0,
          minAng: 40, maxAng: 110,
          halfLen: 40,
          rotatable: true,
          movable: false
        },
        {
          id: 'b1',
          name: '透明圆水球',
          kind: 'waterBall',
          railType: 'horiz',
          minX: 120, maxX: 224, y: 244,
          xKey: 'ball_x', xDefault: 146.0,
          fillKey: 'ball_filled', fillDefault: true,
          radius: 38,
          rotatable: false,
          movable: true,
          toggleWater: true
        }
      ],
      statics: [],
      targets: [
        { kind: 'windmill', name: '太阳能铜翅风车', x: 138, y: 292, r: 18 }
      ],
      hazards: [
        { kind: 'newspaper', name: '窗台旧报纸', x: 202, y: 312, r: 16 }
      ],
      chime: { x: 228, y: 194, r: 16, name: '悬梁铜风铃' },
      initialState: { m1_ang: 62.0, ball_x: 146.0, ball_filled: true },
      verifiedSolution: { m1_ang: 75.3, ball_x: 182.0, ball_filled: true },
      takeaway: '水本身冰凉，但装满水的圆球和矿泉水瓶却是短焦强凸透镜，焦斑紧贴球背一个半径外，离窗台纸布远点才安心。',
      journal: {
        num: '二',
        title: '球形厚透镜与焦散防晒',
        myth: '水凉凉的怎么会烤焦东西？好多人随手把圆鱼缸、水晶球或透明矿泉水瓶摆在阳光窗台和汽车中控台上，以为绝无隐患。',
        verify: '把满水圆球滑到斜阳下，十三道平行光在球背外侧骤然收束成炽亮焦斑，铜翅风车呼呼转起；按下放水钮变成空球后，光线立刻散回原状、风车停转。',
        principle: '满水圆球前后两个弯曲球面会接连两次把光线向中心弯折，构成短焦距厚凸透镜。清水折射率约一点三三，后焦点紧贴球背仅一个半径外；大口径球差还会在焦点附近叠出高亮焦散弧，使局部单位面积热量急剧飙升。',
        daily: '夏日切忌在汽车仪表台放置透明瓶装水或水晶挂件；家中圆形玻璃鱼缸与化妆放大镜应远离窗帘、旧报纸与干花，防止午后直射聚热烤焦织物。'
      }
    },

    // ==================== 第 3 关 ====================
    {
      id: 3,
      title: '倒水变透明的镜子',
      shortTitle: '三 · 全反射开关',
      mission: '先调圆镜引光入上槽，再点选玻璃砖槽并点下方「注水/放水」按钮破全反射，点亮八音盒',
      evalMode: 'l3_tir',
      shelves: [
        { y: 198, x1: 28, x2: 244 },
        { y: 344, x1: 126, x2: 244 },
        { y: 428, x1: 42, x2: 318 }
      ],
      sources: [
        { x: 16, y: 64, dirDeg: 62.05, rayCount: 1, spacing: 0 }
      ],
      items: [
        {
          id: 'm1',
          name: '中左圆镜',
          kind: 'mirror',
          railType: 'fixed',
          x: 68, y: 162,
          angKey: 'm1_ang', angDefault: 18.0,
          minAng: 0, maxAng: 75,
          halfLen: 32,
          rotatable: true,
          movable: false
        },
        {
          id: 'tankA',
          name: '上层玻璃砖槽',
          kind: 'glassTank',
          railType: 'fixed',
          x: 184, y: 162,
          leg: 56,
          orient: 'down',
          fillKey: 'tankA_water', fillDefault: false,
          rotatable: false,
          movable: false,
          toggleWater: true
        },
        {
          id: 'tankB',
          name: '下层玻璃砖槽',
          kind: 'glassTank',
          railType: 'fixed',
          x: 184, y: 304,
          leg: 56,
          orient: 'up',
          bottomY: 342,
          fillKey: 'tankB_water', fillDefault: false,
          rotatable: false,
          movable: false,
          toggleWater: true
        }
      ],
      statics: [],
      targets: [
        { kind: 'musicbox', name: '水晶八音盒', x: 165, y: 404, r: 24 }
      ],
      hazards: [
        { kind: 'dove', name: '窗沿白鸽', x: 74, y: 304, r: 22 }
      ],
      chime: { x: 184, y: 232, r: 14, name: '双槽风铃' },
      initialState: { m1_ang: 18.0, tankA_water: false, tankB_water: false },
      verifiedSolution: { m1_ang: 31.025, tankA_water: false, tankB_water: true },
      takeaway: '没镀一丁点银膜的透明玻璃砖，干放时靠全内反射亮如银镜；一浇清水把临界角抬高过入射角，镜子瞬间变回透明窗。',
      journal: {
        num: '三',
        title: '临界角与全内反射开关',
        myth: '看见透明玻璃砖的斜面亮得像银镜，谁都会猜背面偷偷镀了反光膜，怎么也想不到倒一杯清水就能把镜面“洗透明”。',
        verify: '上槽干着时，四十五度斜边把光利落向下全反射；下槽原本也会把光向左弹飞惊醒窗沿白鸽，可只要向下槽注满清水，斜边立刻变透，把阳光送进水晶八音盒。',
        principle: '光从高折射率介质射向低折射率介质，且入射角大于临界角时，会发生百分之百全内反射。冕牌玻璃折射率一点五二，对空气临界角仅四十一点一度，小于四十五度而全反射；换作折射率一点三三的清水后，临界角抬升到六十一点三度，超过四十五度，全反射瞬间破除。',
        daily: '双筒望远镜内部靠无镀银直角棱镜折返光路，既不氧化掉膜又几乎零损耗；汽车自动雨刮传感器也靠前挡玻璃沾雨破坏全反射来感应雨滴。'
      }
    },

    // ==================== 第 4 关 ====================
    {
      id: 4,
      title: '拐弯的水柱光纤',
      shortTitle: '四 · 水流光纤',
      mission: '引光进矿泉水瓶进光窗，再用底部水压滑尺调顺水柱把光锁进桌底暗格',
      evalMode: 'l4_stream',
      shelves: [
        { y: 232, x1: 22, x2: 188 },
        { y: 392, x1: 248, x2: 348 }
      ],
      sources: [
        { x: 16, y: 108, dirDeg: 66.50, rayCount: 1, spacing: 0 }
      ],
      items: [
        {
          id: 'm1',
          name: '窗边圆镜',
          kind: 'mirror',
          railType: 'fixed',
          x: 56, y: 200,
          angKey: 'm1_ang', angDefault: 18.0,
          minAng: 5, maxAng: 65,
          halfLen: 30,
          rotatable: true,
          movable: false
        },
        {
          id: 'bottle',
          name: '矿泉水瓶',
          kind: 'bottle',
          railType: 'fixed',
          x: 156, y: 200,
          winX: 144, winYMin: 183, winYMax: 217,
          nozzleX: 164, nozzleY: 200,
          basinY: 374,
          v0Key: 'v0', v0Default: 62.0,
          v0Min: 58.0, v0Max: 142.0,
          rotatable: false,
          movable: false,
          pressureControl: true
        }
      ],
      statics: [
        // 桌下暗格左侧遮光隔板，强调直线阳光进不去
        { kind: 'blocker', x1: 248, y1: 318, x2: 248, y2: 394 }
      ],
      targets: [
        { kind: 'moss', name: '夜光苔藓瓶', x: 304, y: 374, xMin: 272, xMax: 336 }
      ],
      hazards: [
        { kind: 'socket', name: '防溅插座盒', x: 344, y: 368, r: 16 }
      ],
      chime: { x: 106, y: 200, r: 12, name: '瓶前细铜铃' },
      initialState: { m1_ang: 18.0, v0: 62.0 },
      verifiedSolution: { m1_ang: 33.0, v0: 106.0 },
      takeaway: '水柱弧度够舒缓时，光线每碰一次水壁都高于临界角被死死锁在里面拐弯；家里宽带光纤严禁死折就是怕它半路漏光。',
      journal: {
        num: '四',
        title: '圆柱水流连续性与光纤导光',
        myth: '从小背熟“光沿直线传播”，便觉得没有镜子接力，阳光断然不可能绕过桌底木隔板钻进暗格照亮苔藓。',
        verify: '低水压时水柱下落收细又拐急弯，光线一撞水壁就从半空泄出白芒；拉高底部水压滑尺让抛物线舒缓下来，阳光便在弯曲水柱里接连弹跳送进夜光苔藓瓶。',
        principle: '水对空气的临界角是四十八点六度。下落水流受重力加速，遵循圆柱水流连续性逐渐向内收细；当水柱弯曲足够平缓时，光线每次触及水壁的入射角都大于临界角，便借连续全内反射一路沿弧线水柱拐弯前行。',
        daily: '家里宽带入户光纤把激光锁在头发丝粗细的玻璃芯里传出几十公里，装修布线严禁九十度死折，就是怕曲率过急跌破临界角引发漏光断网；医院内窥镜也靠光纤把光弯进体内。'
      }
    },

    // ==================== 第 5 关 ====================
    {
      id: 5,
      title: '缸底捞不着的铜钥匙',
      shortTitle: '五 · 浅水虚像',
      mission: '旋转上左圆镜瞄准缸底真铜钥匙，切忌按浅水虚像直瞄惊醒鼓腮河豚',
      evalMode: 'l5_fish',
      shelves: [
        { y: 186, x1: 24, x2: 140 },
        { y: 400, x1: 138, x2: 346 }
      ],
      sources: [
        { x: 16, y: 62, dirDeg: 45.64, rayCount: 1, spacing: 0 }
      ],
      items: [
        {
          id: 'm1',
          name: '上左圆镜',
          kind: 'mirror',
          railType: 'fixed',
          x: 104, y: 152,
          angKey: 'm1_ang', angDefault: 34.0,
          minAng: 15, maxAng: 75,
          halfLen: 32,
          rotatable: true,
          movable: false
        },
        {
          id: 'valve',
          name: '鱼缸换水栓',
          kind: 'valve',
          railType: 'fixed',
          x: 328, y: 236,
          fillKey: 'tank_filled', fillDefault: true,
          rotatable: false,
          movable: false,
          toggleWater: true
        }
      ],
      statics: [
        { kind: 'fishTank', xMin: 148, xMax: 338, surfaceY: 236, bottomY: 396, fillKey: 'tank_filled' }
      ],
      targets: [
        { kind: 'key', name: '缸底黄铜钥匙', x: 304, y: 396, halfW: 26, virtualX: 296, virtualY: 338 }
      ],
      hazards: [
        { kind: 'puffer', name: '午睡鼓腮河豚', x: 248, y: 396, halfW: 20 }
      ],
      chime: { x: 156, y: 198, r: 12, name: '水上方风铃' },
      initialState: { m1_ang: 34.0, tank_filled: true },
      verifiedSolution: { m1_ang: 43.82, tank_filled: true },
      takeaway: '眼睛看见的水底钥匙其实是被折射抬浅的虚像；光线斜穿入水会陡然向法线低头，瞄水底绝不能走直线。',
      journal: {
        num: '五',
        title: '斯涅尔折射与浅水虚像',
        myth: '在清澈鱼缸或山溪边伸手捞东西，谁都习惯顺着眼前的直线伸手，结果十捞九空，还容易惊动旁边打盹的小鱼。',
        verify: '若顺着半空虚像直打过去，光一入水陡然向法线弯折，不偏不倚照醒鼓腮河豚吹起三连泡；把圆镜抬平让入射点靠右些，入水折弯后正好套中缸底真钥匙。点放水对比更一目了然。',
        principle: '光从空气斜射进更稠密的清水时传播速度变慢，遵循斯涅尔折射定律向法线方向偏折。反过来，水底钥匙反射的光斜穿出水面时远离法线，大脑沿直线逆推，便误以为钥匙浮在更浅的位置。',
        daily: '老渔民叉鱼永远瞄准鱼影的下方更深处；清澈泳池站在池边看似刚过腰，踏进去才发现远比眼看更深，切忌凭直觉贸然跳入陌生水域。'
      }
    },

    // ==================== 第 6 关 ====================
    {
      id: 6,
      title: '暗房红光守护',
      shortTitle: '六 · 棱镜色散',
      mission: '旋重火石玻璃三棱镜分光，滑黑卡只放红光进暗箱、把蓝光留给水藻瓶',
      evalMode: 'l6_prism',
      shelves: [
        { y: 140, x1: 68, x2: 174 },
        { y: 338, x1: 298, x2: 352 },
        { y: 424, x1: 118, x2: 352 }
      ],
      sources: [
        { x: 16, y: 73.9, dirDeg: 12.0, rayCount: 1, spacing: 0 }
      ],
      items: [
        {
          id: 'p1',
          name: '重火石三棱镜',
          kind: 'prism',
          railType: 'fixed',
          x: 120, y: 96,
          side: 64,
          angKey: 'p_rot', angDefault: 14.0,
          minAng: -10, maxAng: 80,
          rotatable: true,
          movable: false
        },
        {
          id: 'card',
          name: '遮光黑卡',
          kind: 'card',
          railType: 'vert',
          x: 286, minY: 292, maxY: 386,
          yKey: 'card_y', yDefault: 310.0,
          height: 14,
          rotatable: false,
          movable: true
        }
      ],
      statics: [
        { kind: 'mirror', x: 196, y: 344, halfLen: 62, ang: 38.0, label: '折返宽镜' },
        // 实体木质遮光暗箱顶壁与底壁（宽缝入光口 x=332, y∈[342,412]，需移动黑卡拦截绿光避免相纸过曝）
        { kind: 'blocker', x1: 316, y1: 340, x2: 356, y2: 340 },
        { kind: 'blocker', x1: 316, y1: 416, x2: 356, y2: 416 }
      ],
      targets: [
        { kind: 'darkbox', name: '暗箱黑白相纸', x: 332, yMin: 342, yMax: 412 },
        { kind: 'algae', name: '水藻玻璃瓶', x: 332, yMin: 308, yMax: 338 }
      ],
      hazards: [],
      chime: { x: 156, y: 214, r: 16, name: '棱镜下风铃' },
      initialState: { p_rot: 14.0, card_y: 310.0 },
      verifiedSolution: { p_rot: 36.0, card_y: 351.0 },
      takeaway: '重火石玻璃对蓝光折射率高于红光，一束白光立马分家；低能红光护着暗箱黑白相纸，高能蓝光正好喂饱水藻。',
      journal: {
        num: '六',
        title: '重火石色散与暗房安全光',
        myth: '听说老暗房只开红灯，常有人误以为红光只是亮度暗不刺眼，或者以为绿油油的水藻最爱吸收绿光。',
        verify: '把重火石玻璃三棱镜旋到三十六度附近，下墙折返镜铺开分明的红绿蓝三色带；用遮光黑卡恰好拦住绿光，暗箱黑白相纸在安全红光下缓缓显影，上方水藻沐浴蓝光咕嘟冒氧泡。',
        principle: '重火石玻璃色散显著：短波蓝光折射率约一点七六，偏折最剧烈；长波红光折射率约一点七二，偏折最缓。传统蓝敏黑白相纸只对高能短波蓝紫光感光，低能红光光子无法令它曝光；叶绿素恰恰反射绿光而吸收红蓝两色，刚好接手暗箱避之不及的蓝光。',
        daily: '雨后空中小水滴靠折射色散挂出彩虹；高端相机镜头会组合冕牌与重火石玻璃镜片消去紫边色差；室内植物工厂常用红蓝补光灯高效培育菜苗。'
      }
    },

    // ==================== 第 7 关 ====================
    {
      id: 7,
      title: '抹去水面刺眼反光',
      shortTitle: '七 · 偏振消眩光',
      mission: '调圆镜找布鲁斯特角配墨镜片抹除画卷眩光，再调检偏片给幽兰五成柔光',
      evalMode: 'l7_polar',
      shelves: [
        { y: 184, x1: 20, x2: 106 },
        { y: 248, x1: 96, x2: 234 },
        { y: 392, x1: 264, x2: 354 }
      ],
      sources: [
        { x: 16, y: 76, dirDeg: 56.31, rayCount: 1, spacing: 0 }
      ],
      items: [
        {
          id: 'm1',
          name: '上左主镜',
          kind: 'mirror',
          railType: 'fixed',
          x: 64, y: 148,
          angKey: 'm1_ang', angDefault: 51.0,
          minAng: 20, maxAng: 80,
          halfLen: 32,
          rotatable: true,
          movable: false
        },
        {
          id: 'polA',
          name: '偏振墨镜片',
          kind: 'polarizer',
          railType: 'fixed',
          x: 246, y: 163.5,
          length: 60,
          segAngleDeg: 53.13,
          role: 1,
          angKey: 'polA_ang', angDefault: 15.0,
          rotatable: true,
          movable: false
        },
        {
          id: 'polB',
          name: '调光检偏片',
          kind: 'polarizer',
          railType: 'fixed',
          x: 260, y: 304,
          length: 68,
          segAngleDeg: 126.87,
          role: 2,
          angKey: 'polB_ang', angDefault: 60.0,
          rotatable: true,
          movable: false
        }
      ],
      statics: [
        { kind: 'waterTray', xMin: 104, xMax: 224, surfaceY: 224, bottomY: 244 },
        { kind: 'fixedPolarizer', x: 204, y: 262, length: 56, segAngleDeg: 126.87, axisDeg: 0, label: '固定起偏 · 零度' }
      ],
      targets: [
        { kind: 'painting', name: '古画卷轴', x: 308, y: 117, r: 24 },
        { kind: 'orchid', name: '喜阴幽兰', x: 314, y: 344, r: 26 }
      ],
      hazards: [],
      chime: { x: 116, y: 187, r: 14, name: '窗檐铜风铃' },
      initialState: { m1_ang: 51.0, polA_ang: 15.0, polB_ang: 60.0 },
      verifiedSolution: { m1_ang: 46.59, polA_ang: 90.0, polB_ang: 45.0 },
      takeaway: '阳光以约 53.1° 布鲁斯特角掠过水面时，反光趋近纯水平偏振，配竖直偏光镜即可抹平眩光；检偏片接近 45° 时依马吕斯定律筛出约五成柔光。',
      journal: {
        num: '七',
        title: '布鲁斯特角与马吕斯定律',
        myth: '不少人以为单拿一块偏光太阳镜对着大太阳转圈就能把阳光越转越暗，其实自然光各方向振动均匀，单片怎么转都恒透一半。',
        verify: '打开法线尺把水面入射角调到五十三点一度布鲁斯特角（此时入射角加折射角恰为九十度），水面眩光瞬间纯化为水平线偏振，偏振墨镜转到九十度古画立现墨韵；下方经固定起偏片纯化的光，再用检偏片由六十度轻旋至四十五度，正好送出五成柔光舒展幽兰。',
        principle: '空气射向清水的布鲁斯特角约五十三点一度，此时反射光与折射光恰好垂直，平行于入射面的偏振分量反射率为零，水面反射眩光完全化作水平线偏振光，与九十度竖直偏振片正交即彻底消光。已起偏的光通过第二片检偏片时遵循马吕斯定律，透光率等于夹角余弦的平方，四十五度恰为百分之五十。',
        daily: '雨后开车或湖边垂钓戴偏光墨镜能抹掉柏油路面与水面的白晃眩光；摄影师旋动偏振滤镜能让蓝天更深邃、橱窗玻璃不再反光；液晶屏幕也靠前后两片偏振片配合控光显像。'
      }
    },

    // ==================== 第 8 关 ====================
    {
      id: 8,
      title: '夕阳老阁楼四重奏',
      shortTitle: '八 · 光影四重奏',
      mission: '统筹棱镜、黑卡、玻璃水槽、水压滑尺与检偏片，稳态同时唤醒四件阁楼珍藏',
      evalMode: 'l8_finale',
      shelves: [
        { y: 138, x1: 60, x2: 152 },
        { y: 248, x1: 112, x2: 204 },
        { y: 318, x1: 24, x2: 214 },
        { y: 432, x1: 16, x2: 348 }
      ],
      sources: [
        { x: 16, y: 80.9, dirDeg: 12.0, rayCount: 1, spacing: 0 },
        { x: 16, y: 268.0, dirDeg: 0.0, rayCount: 1, spacing: 0 }
      ],
      items: [
        {
          id: 'p1',
          name: '重火石三棱镜',
          kind: 'prism',
          railType: 'fixed',
          x: 106, y: 100,
          side: 56,
          angKey: 'p_rot', angDefault: 14.0,
          minAng: -10, maxAng: 80,
          rotatable: true,
          movable: false
        },
        {
          id: 'card',
          name: '遮光黑卡',
          kind: 'card',
          railType: 'vert',
          x: 268, minY: 166, maxY: 236,
          yKey: 'card_y', yDefault: 172.0,
          height: 12,
          rotatable: false,
          movable: true
        },
        {
          id: 't1',
          name: '玻璃砖水槽',
          kind: 'glassTank',
          railType: 'fixed',
          x: 72, y: 268,
          leg: 48,
          orient: 'down',
          rightWallX: 102,
          fillKey: 'tank_filled', fillDefault: false,
          rotatable: false,
          movable: false,
          toggleWater: true
        },
        {
          id: 'w1',
          name: '矿泉水瓶',
          kind: 'bottle',
          railType: 'fixed',
          x: 174, y: 288,
          winX: 162, winYMin: 274, winYMax: 302,
          nozzleX: 182, nozzleY: 288,
          basinY: 420,
          v0Key: 'v0', v0Default: 62.0,
          v0Min: 58.0, v0Max: 138.0,
          rotatable: false,
          movable: false,
          pressureControl: true
        },
        {
          id: 'polB',
          name: '调光检偏片',
          kind: 'polarizer',
          railType: 'fixed',
          x: 108, y: 392,
          length: 56,
          segAngleDeg: 107.0,
          role: 2,
          angKey: 'pol_ang', angDefault: 60.0,
          rotatable: true,
          movable: false
        }
      ],
      statics: [
        // 上路固定折返镜
        { kind: 'mirror', x: 142, y: 224, halfLen: 52, ang: 34.0, label: '折返镜' },
        // 上路遮光暗箱壁
        { kind: 'blocker', x1: 308, y1: 214, x2: 356, y2: 214 },
        { kind: 'blocker', x1: 308, y1: 262, x2: 356, y2: 262 },
        // 下路半透采光分束片：将 +11.68° 光束透射进水瓶，反射下折到角镜 (62, 378)
        // 从 (132, 279) 到 (62, 378) 角度为 125.26°，则镜角 = (125.26 + 11.68) / 2 = 68.47°
        { kind: 'beamSplitter', x: 132, y: 279, halfLen: 26, ang: 68.47, ratio: 0.5 },
        // 左下固定转角镜：将 125.26° 光束折向 +16.70° (穿过 P0(84,385) -> PolB(108,392) -> Orchid(188,416))
        // 镜角 = (125.26 + 16.70) / 2 = 70.98°
        { kind: 'mirror', x: 62, y: 378, halfLen: 26, ang: 70.98, label: '角镜' },
        // 固定实体起偏片 P0
        { kind: 'fixedPolarizer', x: 84, y: 385, length: 44, segAngleDeg: 107.0, axisDeg: 0, label: '固定起偏' }
      ],
      targets: [
        { kind: 'darkbox', name: '暗箱黑白相纸', x: 324, yMin: 218, yMax: 258 },
        { kind: 'algae', name: '水藻玻璃瓶', x: 324, yMin: 164, yMax: 206 },
        { kind: 'moss', name: '夜光苔藓瓶', x: 304, y: 420, xMin: 272, xMax: 336 },
        { kind: 'orchid', name: '喜阴幽兰', x: 188, y: 416, r: 24 }
      ],
      hazards: [],
      chime: { x: 124, y: 162, r: 14, name: '阁楼主风铃' },
      initialState: { p_rot: 14.0, card_y: 172.0, tank_filled: false, v0: 62.0, pol_ang: 60.0 },
      verifiedSolution: { p_rot: 36.0, card_y: 211.0, tank_filled: true, v0: 92.0, pol_ang: 45.0 },
      takeaway: '折射色散分光、黑卡滤绿、倒水破全反射、水柱光纤导光与偏振控光——一束夕阳里藏着整座老阁楼光学实验室。',
      journal: {
        num: '八',
        title: '一束光里的完整光学系统',
        myth: '课本把反射、折射、全反射、色散和偏振拆成彼此独立的章节，让人以为它们在现实里各自为政、互不相干。',
        verify: '上路重火石三棱镜把夕阳拆成红绿蓝三色，黑卡拦绿护住暗箱相纸又把蓝光留给水藻；下路玻璃砖水槽注水破全反射后分束，一路借弯曲水柱全反射导光进桌底苔藓瓶，另一路过固定起偏片与四十五度检偏片温柔点亮幽兰。',
        principle: '自然界与现代精密仪器里，所有光学奇观都源自同一套几何与波动规律的串联配合：色散按波长分拣光色，全内反射实现无损拐弯导光，分束与马吕斯偏振则精确分配每一路的能量比例。',
        daily: '你口袋里的手机多摄镜头、电影投影仪、气象卫星与生物显微镜，内部全是由反射镜、棱镜、分束片、光纤与偏振片编织成的微型光影迷宫。通关后欢迎打开自由窗台，亲手搭建你的专属光路！'
      }
    }
  ];

  // 自由光影窗台沙盒默认配置
  function createSandboxLevel() {
    return {
      id: 0,
      isSandbox: true,
      title: '自由光影窗台',
      shortTitle: '自由窗台',
      mission: '自由添置光学摆件，在老阁楼搭建你的光路',
      evalMode: 'sandbox',
      shelves: [
        { y: 156, x1: 18, x2: 342 },
        { y: 288, x1: 18, x2: 342 },
        { y: 416, x1: 18, x2: 342 }
      ],
      sources: [
        { x: 16, y: 74, dirDeg: 22.0, rayCount: 1, spacing: 0 }
      ],
      items: [
        {
          id: 'sb_m1',
          name: '梳妆圆镜',
          kind: 'mirror',
          railType: 'free',
          x: 136, y: 122,
          angKey: 'sb_m1_ang', angDefault: 44.0,
          halfLen: 34,
          rotatable: true,
          movable: true
        },
        {
          id: 'sb_p1',
          name: '重火石三棱镜',
          kind: 'prism',
          railType: 'free',
          x: 204, y: 244,
          side: 58,
          angKey: 'sb_p1_ang', angDefault: 32.0,
          rotatable: true,
          movable: true
        },
        {
          id: 'sb_b1',
          name: '透明圆水球',
          kind: 'waterBall',
          railType: 'free',
          x: 108, y: 332,
          fillKey: 'sb_b1_fill', fillDefault: true,
          radius: 34,
          rotatable: false,
          movable: true,
          toggleWater: true
        }
      ],
      statics: [],
      targets: [],
      hazards: [],
      chime: { x: 286, y: 340, r: 16, name: '窗台风铃' },
      initialState: { sb_m1_ang: 44.0, sb_p1_ang: 32.0, sb_b1_fill: true },
      verifiedSolution: {}
    };
  }

  return {
    LEVELS: LEVELS,
    createSandboxLevel: createSandboxLevel
  };
}));
