/* 《这束光不走直线》12 关实算坐标、自由光影窗台与 12 页四段式《日常光学手账》 */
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
      timeOfDay: 'dawn',
      timeLabel: '晨光微熹',
      title: '阁楼第一缕光',
      shortTitle: '一 · 镜面反射',
      mission: '把斜阳送给桌底的绿萝，别晃醒橘猫',
      hint: {
        observe: '镜子转一点点，反射光会转两倍。先看光落在哪。',
        text: '先沿斜木槽将圆镜移出搁板阴影，再轻旋镜面借两倍角绕过橘猫照亮绿萝',
        focusItem: 'm1',
        cones: [
          { x1: 237, y1: 179, x2: 284, y2: 376, spreadDeg: 10 }
        ]
      },
      evalMode: 'l1_mirror',
      shelves: [
        { y: 152, x1: 16, x2: 96 },
        { y: 258, x1: 24, x2: 242 },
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
          x0: 128, y0: 121.55,
          x1: 256, y1: 189.61,
          tKey: 'm1_t', tDefault: 0.10,
          angKey: 'm1_ang', angDefault: 12.0,
          minAng: 0, maxAng: 90,
          halfLen: 32,
          rotatable: true,
          movable: true
        }
      ],
      statics: [],
      targets: [
        { kind: 'pothos', name: '北向绿萝', x: 284, y: 376, r: 24 }
      ],
      hazards: [
        { kind: 'cat', name: '午睡橘猫', x: 108, y: 238, r: 24 }
      ],
      chime: { x: 264, y: 286, r: 16, name: '玻璃风铃' },
      initialState: { m1_t: 0.10, m1_ang: 12.0 },
      verifiedSolution: { m1_t: 0.85, m1_ang: 52.3 },
      takeaway: '镜面每偏转一度，反射光就跟着拐两度；沿木槽挪镜再找准法线对称角，就能绕过搁板与橘猫把斜阳借进背阴阁楼。',
      journal: {
        num: '一',
        title: '镜面反射与两倍角',
        myth: '总觉得镜子转十度，墙上的反光斑也只挪十度，结果手才轻扭一下，光斑就“嗖”地扫到午睡橘猫脸上。',
        verify: '把梳妆圆镜轻轻旋过十度，法线跟着转十度，反射光足足偏转了二十度；沿着斜木槽移出胡桃木搁板遮挡区，还能绕开橘猫顺手拂响悬梁玻璃风铃。',
        principle: '光滑镜面遵守反射定律：入射光线、法线与反射光线共面，且反射角始终等于入射角。镜面转过一个角度时，法线同向偏转相同角度，导致入射角与反射角同步增减，反射光总偏转量正好是镜面转角的两倍。',
        daily: '调汽车后视镜时手指轻拨一点就能换一大片视野；老街采光井利用高处反光板把阳光送进背阴屋里；家庭壁镜也能借自然光提亮走廊暗角。'
      }
    },

    // ==================== 第 2 关 ====================
    {
      id: 2,
      timeOfDay: 'dawn',
      timeLabel: '晨光微熹',
      title: '窗台焦斑悬案',
      shortTitle: '二 · 水球聚光',
      mission: '让铜风车转起来，别把旧报纸烤焦',
      hint: {
        observe: '装满水的圆球像放大镜，光会在球背后聚成一个小亮点。',
        text: '先调高窗镜把平行斜阳引入满水圆球，再沿槽滑球让球背焦斑避开报纸转起风车',
        focusItem: 'm1',
        cones: [
          { x1: 274, y1: 144, x2: 188, y2: 234, spreadDeg: 11 },
          { x1: 188, y1: 234, x2: 136, y2: 306, spreadDeg: 12 }
        ]
      },
      evalMode: 'l2_ball',
      shelves: [
        { y: 184, x1: 284, x2: 348 },
        { y: 326, x1: 86, x2: 266 }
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
          minX: 126, maxX: 232, y: 234,
          xKey: 'ball_x', xDefault: 152.0,
          fillKey: 'ball_filled', fillDefault: true,
          radius: 36,
          rotatable: false,
          movable: true,
          toggleWater: true
        }
      ],
      statics: [],
      targets: [
        { kind: 'windmill', name: '太阳能铜翅风车', x: 136, y: 306, r: 19 }
      ],
      hazards: [
        { kind: 'newspaper', name: '窗台旧报纸', x: 206, y: 314, r: 16 }
      ],
      chime: { x: 228, y: 194, r: 16, name: '悬梁铜风铃' },
      initialState: { m1_ang: 62.0, ball_x: 152.0, ball_filled: true },
      verifiedSolution: { m1_ang: 75.3, ball_x: 188.0, ball_filled: true },
      takeaway: '水本身冰凉，但装满水的圆球和矿泉水瓶却是短焦强凸透镜，焦斑紧贴球背一个半径外，离窗台纸布远点才安心。',
      journal: {
        num: '二',
        title: '球形厚透镜与焦散防晒',
        myth: '水凉凉的怎么会烤焦东西？好多人随手把圆鱼缸、水晶球或透明矿泉水瓶摆在阳光窗台和汽车中控台上，以为绝无隐患。',
        verify: '把满水圆球滑到斜阳下，十三道平行光在球背外侧骤然收束成炽亮焦斑，铜翅风车呼呼转起；轻点注水标放空成空球后，光线立刻散回原状、风车停转。',
        principle: '满水圆球前后两个弯曲球面会接连两次把光线向中心弯折，构成短焦距厚凸透镜。清水折射率约一点三三，后焦点紧贴球背仅一个半径外；大口径球差还会在焦点附近叠出高亮焦散弧，使局部单位面积热量急剧飙升。',
        daily: '夏日切忌在汽车仪表台放置透明瓶装水或水晶挂件；家中圆形玻璃鱼缸与化妆放大镜应远离窗帘、旧报纸与干花，防止午后直射聚热烤焦织物。'
      }
    },

    // ==================== 第 3 关 ====================
    {
      id: 3,
      timeOfDay: 'dawn',
      timeLabel: '晨光微熹',
      title: '倒水变透明的镜子',
      shortTitle: '三 · 全反射开关',
      mission: '点亮最底下的水晶八音盒，别晃到窗沿的白鸽',
      hint: {
        observe: '玻璃的斜边，空着时像镜子，泡进水里就变透明。两个槽不必一样。',
        text: '先旋圆镜平送光进干放上槽借全反射下折，再给下槽注水破全反射照亮八音盒',
        focusItem: 'm1',
        cones: [
          { x1: 68, y1: 162, x2: 184, y2: 162, spreadDeg: 8 },
          { x1: 184, y1: 162, x2: 184, y2: 304, spreadDeg: 8 },
          { x1: 184, y1: 304, x2: 165, y2: 404, spreadDeg: 10 }
        ]
      },
      evalMode: 'l3_tir',
      shelves: [
        { y: 198, x1: 24, x2: 112 },
        { y: 198, x1: 132, x2: 162 },
        { y: 198, x1: 206, x2: 244 },
        { y: 318, x1: 26, x2: 102 },
        { y: 344, x1: 120, x2: 158 },
        { y: 344, x1: 206, x2: 246 },
        { y: 422, x1: 42, x2: 318 }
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
        verify: '上槽干着时，四十五度斜边把光利落向下全反射；下槽原本也会把光向左弹飞惊醒窗沿白鸽，可只要轻点下槽注满清水，斜边立刻变透，把阳光送进水晶八音盒。',
        principle: '光从高折射率介质射向低折射率介质，且入射角大于临界角时，会发生百分之百全内反射。冕牌玻璃折射率一点五二，对空气临界角仅四十一点一度，小于四十五度而全反射；换作折射率一点三三的清水后，临界角抬升到六十一点三度，超过四十五度，全反射瞬间破除。',
        daily: '双筒望远镜内部靠无镀银直角棱镜折返光路，既不氧化掉膜又几乎零损耗；汽车自动雨刮传感器也靠前挡玻璃沾雨破坏全反射来感应雨滴。'
      }
    },

    // ==================== 第 4 关 ====================
    {
      id: 4,
      timeOfDay: 'noon',
      timeLabel: '正午明窗',
      title: '拐弯的水柱光纤',
      shortTitle: '四 · 水流光纤',
      mission: '照亮桌角的苔藓瓶，别让水溅到插座',
      hint: {
        observe: '光钻进水柱后会贴着水一路弯下去；水柱弯得太急，光就漏出来。',
        text: '先调窗边圆镜平射进水瓶进光窗，再拉高水压让水柱平缓，靠全反射锁光入苔藓',
        focusItem: 'm1',
        cones: [
          { x1: 56, y1: 200, x2: 144, y2: 200, spreadDeg: 8 },
          { x1: 164, y1: 200, x2: 304, y2: 374, spreadDeg: 13 }
        ]
      },
      evalMode: 'l4_stream',
      shelves: [
        { y: 232, x1: 22, x2: 174 },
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
        verify: '低水压时水柱下落收细又拐急弯，光线一撞水壁就从半空泄出白芒；拉高水压让抛物线舒缓下来，阳光便在弯曲水柱里接连弹跳送进夜光苔藓瓶。',
        principle: '水对空气的临界角是四十八点六度。下落水流受重力加速，遵循圆柱水流连续性逐渐向内收细；当水柱弯曲足够平缓时，光线每次触及水壁的入射角都大于临界角，便借连续全内反射一路沿弧线水柱拐弯前行。',
        daily: '家里宽带入户光纤把激光锁在头发丝粗细的玻璃芯里传出几十公里，装修布线严禁九十度死折，就是怕曲率过急跌破临界角引发漏光断网；医院内窥镜也靠光纤把光弯进体内。'
      }
    },

    // ==================== 第 5 关 ====================
    {
      id: 5,
      timeOfDay: 'noon',
      timeLabel: '正午明窗',
      title: '缸底捞不着的铜钥匙',
      shortTitle: '五 · 浅水虚像',
      mission: '照亮缸底的铜钥匙，别吵醒旁边的河豚',
      hint: {
        observe: '光碰到水面会拐弯；试着点一下换水栓，对比有水和放水时钥匙在哪。',
        text: '斜光入水会向法线弯折，直瞄真钥匙反会偏左惊醒河豚；按光路可逆抬平圆镜，顺着浅水虚像方向照去即可折射命中真钥匙',
        focusItem: 'm1',
        cones: [
          { x1: 104, y1: 152, x2: 226, y2: 236, spreadDeg: 9 },
          { x1: 226, y1: 236, x2: 304, y2: 396, spreadDeg: 10 }
        ]
      },
      evalMode: 'l5_fish',
      shelves: [
        { y: 186, x1: 20, x2: 112 },
        { y: 398, x1: 138, x2: 346 }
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
      takeaway: '光路是可逆的：人眼逆推出浅水虚像，激光反过来顺着虚像方向打去，入水向法线弯折后正好照中缸底真钥匙。',
      journal: {
        num: '五',
        title: '斯涅尔折射与光路可逆',
        myth: '很多人背过“叉鱼要瞄下方”，便以为拿光束照水底也要对着真钥匙直瞄，结果光一入水向法线弯折，反而偏左打歪惊醒了河豚。',
        verify: '若顺着缸底真钥匙直线打去，光一入水陡然向法线低头，不偏不倚偏左照醒鼓腮河豚吹起三连泡；反而抬平圆镜、顺着半空浅水虚像的方向照去，入水折弯后正好套中缸底真钥匙。点水阀放水对比更一目了然。',
        principle: '光从空气斜射进更稠密的清水时传播速度变慢，遵循斯涅尔折射定律向法线方向偏折；水底钥匙反射的光斜穿出水面时则远离法线，人眼沿直线逆推便看见浮浅的虚像。根据光路可逆原理，从岸上沿虚像方向射出的光束，入水折射后会原路落回真钥匙。',
        daily: '老渔民用竹竿叉鱼走的是机械直线，所以必须瞄准虚像下方更深处；但用手电或激光照水下目标遵循光路可逆，直接瞄准看到的虚像即可命中！同理，泳池看浅实深，切忌凭眼见贸然跳水。'
      }
    },

    // ==================== 第 6 关 ====================
    {
      id: 6,
      timeOfDay: 'noon',
      timeLabel: '正午明窗',
      title: '暗房红光守护',
      shortTitle: '六 · 棱镜色散',
      mission: '暗箱只收红光，水藻只要蓝光，别让相纸曝光',
      hint: {
        observe: '白光穿过三棱镜会散成一排颜色，红光和蓝光落在不同的高度。',
        text: '先旋三棱镜经宽镜展开红绿蓝彩带，再移黑卡只拦中间绿光，放红入箱、蓝喂藻',
        focusItem: 'p1',
        cones: [
          { x1: 120, y1: 96, x2: 196, y2: 344, spreadDeg: 11 },
          { x1: 196, y1: 344, x2: 332, y2: 368, spreadDeg: 12 }
        ]
      },
      evalMode: 'l6_prism',
      shelves: [
        { y: 136, x1: 36, x2: 112 },
        { y: 338, x1: 314, x2: 354 },
        { y: 422, x1: 118, x2: 352 }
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
      timeOfDay: 'afternoon',
      timeLabel: '午后蜜阳',
      title: '抹去水面刺眼反光',
      shortTitle: '七 · 偏振消眩光',
      mission: '让画卷上的白光消失，再给幽兰一点柔光',
      hint: {
        observe: '水面反光在某个角度会变得特别“整齐”，墨镜这时才能把它整个挡掉。',
        text: '开法线调主镜让水面反折近垂直，墨镜正交消白雾，检偏片转至半透柔光养幽兰',
        focusItem: 'm1',
        cones: [
          { x1: 64, y1: 148, x2: 164, y2: 224, spreadDeg: 10 },
          { x1: 164, y1: 224, x2: 308, y2: 117, spreadDeg: 9 },
          { x1: 164, y1: 224, x2: 314, y2: 344, spreadDeg: 10 }
        ]
      },
      evalMode: 'l7_polar',
      shelves: [
        { y: 184, x1: 18, x2: 88 },
        { y: 246, x1: 94, x2: 138 },
        { y: 246, x1: 214, x2: 242 },
        { y: 366, x1: 274, x2: 354 }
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
        verify: '打开法线尺把水面入射角调到五十三点一度布鲁斯特角（此时入射角加折射角恰为九十度），水面眩光瞬间纯化为水平线偏振，偏振墨镜转到九十度古画立现墨韵；下方经固定起偏片纯化的光，再用检偏片轻旋至四十五度，正好送出五成柔光舒展幽兰。',
        principle: '空气射向清水的布鲁斯特角约五十三点一度，此时反射光与折射光恰好垂直，平行于入射面的偏振分量反射率为零，水面反射眩光完全化作水平线偏振光，与九十度竖直偏振片正交即彻底消光。已起偏的光通过第二片检偏片时遵循马吕斯定律，透光率等于夹角余弦的平方，四十五度恰为百分之五十。',
        daily: '雨后开车或湖边垂钓戴偏光墨镜能抹掉柏油路面与水面的白晃眩光；摄影师旋动偏振滤镜能让蓝天更深邃、橱窗玻璃不再反光；液晶屏幕也靠前后两片偏振片配合控光显像。'
      }
    },

    // ==================== 第 8 关（新增：阁楼潜望镜） ====================
    {
      id: 8,
      timeOfDay: 'afternoon',
      timeLabel: '午后蜜阳',
      title: '阁楼潜望镜',
      shortTitle: '八 · 双镜潜望',
      mission: '让高窗的光绕过木梁，照到绿萝',
      hint: {
        observe: '一面镜子只能让光拐一次弯，这里需要拐两次。',
        text: '把上下两面圆镜调至互相平行：高窗光先垂直下穿窄井，再由底镜平直折向绿萝',
        focusItem: 'm1',
        cones: [
          { x1: 108, y1: 88, x2: 108, y2: 364, spreadDeg: 8 },
          { x1: 108, y1: 364, x2: 294, y2: 366, spreadDeg: 8 }
        ]
      },
      evalMode: 'l8_periscope',
      shelves: [
        { y: 174, x1: 148, x2: 344 },
        { y: 224, x1: 16, x2: 68 },
        { y: 274, x1: 148, x2: 344 },
        { y: 394, x1: 20, x2: 342 }
      ],
      sources: [
        { x: 16, y: 88, dirDeg: 0.0, rayCount: 1, spacing: 0 }
      ],
      items: [
        {
          id: 'm1',
          name: '上梁圆镜',
          kind: 'mirror',
          railType: 'fixed',
          x: 108, y: 88,
          angKey: 'm1_ang', angDefault: 22.0,
          minAng: 10, maxAng: 80,
          halfLen: 32,
          rotatable: true,
          movable: false
        },
        {
          id: 'm2',
          name: '桌底圆镜',
          kind: 'mirror',
          railType: 'fixed',
          x: 108, y: 364,
          angKey: 'm2_ang', angDefault: 68.0,
          minAng: 10, maxAng: 80,
          halfLen: 34,
          rotatable: true,
          movable: false
        }
      ],
      statics: [],
      targets: [
        { kind: 'pothos', name: '北向绿萝', x: 294, y: 366, r: 24 }
      ],
      hazards: [
        { kind: 'dove', name: '梁间白鸽', x: 218, y: 256, r: 22 }
      ],
      chime: { x: 204, y: 364, r: 16, name: '桌沿铜风铃' },
      initialState: { m1_ang: 22.0, m2_ang: 68.0 },
      verifiedSolution: { m1_ang: 45.0, m2_ang: 45.0 },
      takeaway: '两面互相平行的平面镜各偏四十五度，能把整束高窗阳光平移下沉却不改变行进方向——这正是潜望镜翻墙越梁的秘诀。',
      journal: {
        num: '八',
        title: '双镜平行潜望与光束平移',
        myth: '面对两层错落的厚实木梁，常觉得单面镜子怎么拧都照不到桌底，必须凿开木板才行。',
        verify: '把上下两面圆镜都转到四十五度彼此平行：高窗平射的阳光先垂直下折穿过窄井，再被底镜折回水平，顺路拂响铜风铃稳稳照亮绿萝，丝毫不惊动中层歇脚的白鸽。',
        principle: '当两块平面镜互相平行时，第一次反射改变的传播方向会被第二次反射精确抵消，出射光线永远与入射光线保持平行，只产生垂直于光轴的横向平移。两镜同倾四十五度时，折光拐角恰为两个干净利落的九十度。',
        daily: '潜水艇潜望镜和老式战壕望远镜都靠双平行四十五度反射镜跨越遮挡物观察高处；双镜头测距仪和现代单反取景光路里，也常用平行折返镜在狭小机身里折叠光程。'
      }
    },

    // ==================== 第 9 关（新增：虹桥分茶） ====================
    {
      id: 9,
      timeOfDay: 'afternoon',
      timeLabel: '午后蜜阳',
      title: '虹桥分茶',
      shortTitle: '九 · 副镜分色',
      mission: '一束白光，两位客人：暗箱要红光，水藻要蓝光',
      hint: {
        observe: '三棱镜把颜色分开后，不同颜色可以各走各的路。',
        text: '先旋三棱镜让红光落上右侧收红角镜，再轻调左侧折色副镜挑蓝光送进水藻瓶',
        focusItem: 'p1',
        cones: [
          { x1: 108, y1: 92, x2: 208, y2: 374, spreadDeg: 12 },
          { x1: 178, y1: 364, x2: 326, y2: 238, spreadDeg: 10 }
        ]
      },
      evalMode: 'l9_rainbow',
      shelves: [
        { y: 134, x1: 32, x2: 96 },
        { y: 268, x1: 312, x2: 354 },
        { y: 418, x1: 112, x2: 352 }
      ],
      sources: [
        { x: 16, y: 74, dirDeg: 10.0, rayCount: 1, spacing: 0 }
      ],
      items: [
        {
          id: 'p1',
          name: '重火石三棱镜',
          kind: 'prism',
          railType: 'fixed',
          x: 108, y: 92,
          side: 64,
          angKey: 'p_rot', angDefault: 16.0,
          minAng: -10, maxAng: 75,
          rotatable: true,
          movable: false
        },
        {
          id: 'm2',
          name: '折色副镜',
          kind: 'mirror',
          railType: 'fixed',
          x: 178, y: 364,
          halfLen: 26,
          angKey: 'm2_ang', angDefault: 48.0,
          minAng: -15, maxAng: 75,
          rotatable: true,
          movable: false
        }
      ],
      statics: [
        { kind: 'mirror', x: 244, y: 392, halfLen: 24, ang: 34.0, label: '收红角镜' },
        { kind: 'blocker', x1: 310, y1: 342, x2: 356, y2: 342 },
        { kind: 'blocker', x1: 310, y1: 408, x2: 356, y2: 408 }
      ],
      targets: [
        { kind: 'darkbox', name: '暗箱黑白相纸', x: 326, yMin: 344, yMax: 406 },
        { kind: 'algae', name: '水藻玻璃瓶', x: 326, yMin: 214, yMax: 264 }
      ],
      hazards: [],
      chime: { x: 252, y: 300, r: 18, name: '虹桥铜风铃' },
      initialState: { p_rot: 16.0, m2_ang: 48.0 },
      verifiedSolution: { p_rot: 36.0, m2_ang: 15.5 },
      takeaway: '棱镜拉开的红蓝光谱隔开一段距离后就能用独立小镜各领一路：不用黑卡硬挡，照样把红蓝两色分送各处。',
      journal: {
        num: '九',
        title: '光谱分离与折色导引',
        myth: '很多人以为色散后的彩虹挤成一团，除了拿黑片挡掉不要的颜色，根本没法把其中某一种颜色单独挑出来引去别处。',
        verify: '把重火石三棱镜转到三十六度附近，红绿蓝三色经过大半个阁楼的长光程自然拉开间距：红光落上右侧收红角镜安全显影，蓝光独自落上左侧折色副镜，轻旋副镜即可越空送进水藻瓶。',
        principle: '不同波长在重火石玻璃中的折射角差虽然只有几度，但光线在空气中走得越远，角度差就会按几何三角正切线性放大成实实在在的空间间距，这正是分光仪把混合光“拆包”的核心办法。',
        daily: '天文望远镜后的棱镜光谱仪靠拉长光程分辨恒星的红蓝谱线，推算遥远星辰的元素成分；影院三色激光投影仪与舞台染色灯内部也靠精密分色镜把红绿蓝各引其道。'
      }
    },

    // ==================== 第 10 关（新增：一光分两路） ====================
    {
      id: 10,
      timeOfDay: 'dusk',
      timeLabel: '暮色鎏金',
      title: '一光分两路',
      shortTitle: '十 · 半透分束',
      mission: '只有一束光，却要转起风车，又照亮绿萝',
      hint: {
        observe: '分束片让一半光穿过去，另一半弹走，两路光可以分开调。',
        text: '透射光穿满水圆球聚热转风车，调分束片送反射支路到桌角镜，越橘猫照亮绿萝',
        focusItem: 'bs1',
        cones: [
          { x1: 132, y1: 111, x2: 312, y2: 184, spreadDeg: 11 },
          { x1: 132, y1: 111, x2: 86, y2: 272, spreadDeg: 10 },
          { x1: 86, y1: 272, x2: 276, y2: 372, spreadDeg: 10 }
        ]
      },
      evalMode: 'l10_split',
      shelves: [
        { y: 204, x1: 282, x2: 346 },
        { y: 310, x1: 24, x2: 96 },
        { y: 400, x1: 20, x2: 342 }
      ],
      sources: [
        { x: 16, y: 64, dirDeg: 22.0, rayCount: 11, spacing: 4.0 }
      ],
      items: [
        {
          id: 'bs1',
          name: '半透分束片',
          kind: 'beamSplitter',
          railType: 'fixed',
          x: 132, y: 110.9,
          halfLen: 36,
          ratio: 0.5,
          angKey: 'bs1_ang', angDefault: 44.0,
          minAng: 25, maxAng: 110,
          rotatable: true,
          movable: false
        },
        {
          id: 'b1',
          name: '透明圆水球',
          kind: 'waterBall',
          railType: 'horiz',
          minX: 194, maxX: 274, y: 158,
          xKey: 'ball_x', xDefault: 206.0,
          fillKey: 'ball_filled', fillDefault: true,
          radius: 34,
          rotatable: false,
          movable: true,
          toggleWater: true
        },
        {
          id: 'm1',
          name: '桌角圆镜',
          kind: 'mirror',
          railType: 'fixed',
          x: 86, y: 272,
          halfLen: 36,
          angKey: 'm1_ang', angDefault: 32.0,
          minAng: 15, maxAng: 100,
          rotatable: true,
          movable: false
        }
      ],
      statics: [],
      targets: [
        { kind: 'windmill', name: '太阳能铜翅风车', x: 312, y: 184, r: 20 },
        { kind: 'pothos', name: '北向绿萝', x: 276, y: 372, r: 26 }
      ],
      hazards: [
        { kind: 'cat', name: '午睡橘猫', x: 166, y: 380, r: 22 }
      ],
      chime: { x: 182, y: 322, r: 18, name: '分路铜风铃' },
      initialState: { bs1_ang: 44.0, ball_x: 206.0, ball_filled: true, m1_ang: 32.0 },
      verifiedSolution: { bs1_ang: 63.9, ball_x: 248.0, ball_filled: true, m1_ang: 67.6 },
      takeaway: '镀着极薄半反膜的玻璃片能把同一束阳光一分为二：一半笔直透射穿球聚热，另一半遵照反射定律折向他处，互不耽误。',
      journal: {
        num: '十',
        title: '半透分束与光强分配',
        myth: '总觉得一块玻璃要么像镜子全反回去，要么像窗玻璃全透过去，一束光怎么可能同时兵分两路干两件事？',
        verify: '旋动半透分束片时，透射的那半束光纹丝不动继续穿过满水圆球聚光转起铜风车；反射的那半束光则随分束片以两倍角灵动摆动，落上桌角圆镜再照亮桌底绿萝。',
        principle: '半透分束片表面蒸镀了纳米级半反射介质或金属薄膜，能让入射光按约定比例（常见五五分流）同时产生透射光与反射光。两路总能量守恒，各自光强约为原光束的一半，因此视觉上比原光略柔和却足以双路并作。',
        daily: '新闻演播室提词器就是一块倾斜的半透分束片：主持人看见玻璃反射的台词，镜头却能直穿玻璃清晰拍到人像；智能 AR 眼镜镜片与精密激光干涉仪也都离不开分束片。'
      }
    },

    // ==================== 第 11 关（新增：双境破镜记） ====================
    {
      id: 11,
      timeOfDay: 'dusk',
      timeLabel: '暮色鎏金',
      title: '双境破镜记',
      shortTitle: '十一 · 折反串联',
      mission: '照亮沉在水底的八音盒，别惊动白鸽和河豚',
      hint: {
        observe: '水在这里做两件事：让镜子变透明，也让光在水面拐弯。',
        text: '先给上层玻璃槽注水破全反射避白鸽，再借鱼缸水面折射把光偏左绕河豚亮八音盒',
        focusItem: 'tankA',
        cones: [
          { x1: 72, y1: 118, x2: 306, y2: 141, spreadDeg: 9 },
          { x1: 306, y1: 141, x2: 198, y2: 264, spreadDeg: 10 },
          { x1: 198, y1: 264, x2: 124, y2: 386, spreadDeg: 11 }
        ]
      },
      evalMode: 'l11_dual_water',
      shelves: [
        { y: 156, x1: 24, x2: 108 },
        { y: 156, x1: 132, x2: 158 },
        { y: 156, x1: 196, x2: 222 },
        { y: 182, x1: 294, x2: 350 },
        { y: 224, x1: 138, x2: 198 },
        { y: 406, x1: 52, x2: 288 }
      ],
      sources: [
        { x: 16, y: 60, dirDeg: 46.0, rayCount: 1, spacing: 0 }
      ],
      items: [
        {
          id: 'm1',
          name: '高窗圆镜',
          kind: 'mirror',
          railType: 'fixed',
          x: 72, y: 118,
          halfLen: 32,
          angKey: 'm1_ang', angDefault: 12.0,
          minAng: 0, maxAng: 60,
          rotatable: true,
          movable: false
        },
        {
          id: 'tankA',
          name: '上层玻璃水槽',
          kind: 'glassTank',
          railType: 'fixed',
          x: 176, y: 118,
          leg: 52,
          orient: 'down',
          rightWallX: 208,
          fillKey: 'tankA_water', fillDefault: false,
          rotatable: false,
          movable: false,
          toggleWater: true
        },
        {
          id: 'm2',
          name: '右墙折光镜',
          kind: 'mirror',
          railType: 'fixed',
          x: 306, y: 141,
          halfLen: 34,
          angKey: 'm2_ang', angDefault: 48.0,
          minAng: 35, maxAng: 105,
          rotatable: true,
          movable: false
        },
        {
          id: 'valve',
          name: '鱼缸换水栓',
          kind: 'valve',
          railType: 'fixed',
          x: 274, y: 264,
          fillKey: 'fish_filled', fillDefault: true,
          rotatable: false,
          movable: false,
          toggleWater: true
        }
      ],
      statics: [
        { kind: 'fishTank', xMin: 60, xMax: 278, surfaceY: 264, bottomY: 404, fillKey: 'fish_filled' }
      ],
      targets: [
        { kind: 'musicbox', name: '水底水晶八音盒', x: 124, y: 386, r: 30 }
      ],
      hazards: [
        { kind: 'dove', name: '架间白鸽', x: 176, y: 208, r: 20 },
        { kind: 'puffer', name: '午睡鼓腮河豚', x: 184, y: 404, halfW: 20 }
      ],
      chime: { x: 254, y: 202, r: 16, name: '缸檐铜风铃' },
      initialState: { m1_ang: 12.0, tankA_water: false, m2_ang: 48.0, fish_filled: true },
      verifiedSolution: { m1_ang: 23.0, tankA_water: true, m2_ang: 72.0, fish_filled: true },
      takeaway: '同样一汪清水，在玻璃砖外能破除全反射变透明，在鱼缸里又能把斜光压弯改道——全看光从哪一侧跨过介质交界。',
      journal: {
        num: '十一',
        title: '多介质串联与界面切换',
        myth: '刚学会“倒水能让玻璃砖变透”，一转身碰到装满水的鱼缸，又容易忘记清水同样会把斜射光向法线猛折一弯。',
        verify: '先给上层玻璃水槽注水，破除四十五度斜边全反射，既护住下方歇脚的白鸽，又把光平缓折向右墙镜；再旋动右墙镜，特意把入水点往左偏一截，借水面折射绕开河豚精准点亮缸底水晶八音盒。',
        principle: '决定光线是反射、全反射还是向哪侧弯折的，永远不是某一种材料单独说了算，而是界面两侧折射率的相对大小：玻璃对水（1.52 对 1.33）比值接近、临界角大而易透；空气对水（1.00 对 1.33）速度骤降，折射角明显小于入射角。',
        daily: '生物油镜显微镜滴上一滴香柏油，就是用折射率匹配消除玻片界面的全反射损失；水下相机镜头则常加装球面防水罩，精确补偿空气与海水界面的折光畸变。'
      }
    },

    // ==================== 第 12 关（原第 8 关大终章，左下大间距防拥挤） ====================
    {
      id: 12,
      timeOfDay: 'dusk',
      timeLabel: '暮色鎏金',
      title: '夕阳老阁楼四重奏',
      shortTitle: '十二 · 光学合奏',
      mission: '让阁楼里的四件珍藏同时亮起来',
      hint: {
        observe: '四件珍藏各有各的光路。先亮一件，再管下一件。',
        text: '上路棱镜分光、黑卡拦绿；下路水槽注水贯通，稳水压锁光入苔藓、检偏半透养兰',
        focusItem: 'p1',
        cones: [
          { x1: 142, y1: 224, x2: 324, y2: 206, spreadDeg: 13 },
          { x1: 60, y1: 266, x2: 180, y2: 290, spreadDeg: 9 },
          { x1: 92, y1: 397, x2: 216, y2: 408, spreadDeg: 8 }
        ]
      },
      evalMode: 'l12_finale',
      shelves: [
        { y: 136, x1: 36, x2: 94 },
        { y: 248, x1: 112, x2: 184 },
        { y: 304, x1: 22, x2: 92 },
        { y: 318, x1: 152, x2: 196 },
        { y: 432, x1: 16, x2: 348 }
      ],
      sources: [
        { x: 16, y: 80.9, dirDeg: 12.0, rayCount: 1, spacing: 0 },
        { x: 16, y: 266.0, dirDeg: 0.0, rayCount: 1, spacing: 0 }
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
          x: 60, y: 266,
          leg: 46,
          orient: 'down',
          rightWallX: 90,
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
          x: 180, y: 290,
          winX: 168, winYMin: 276, winYMax: 304,
          nozzleX: 188, nozzleY: 290,
          basinY: 422,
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
          x: 152, y: 402,
          length: 50,
          segAngleDeg: 95.0,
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
        // 下路半透采光分束片：透射 +11.68° 进水瓶，反射下折到角镜 (34, 392)
        { kind: 'beamSplitter', x: 126, y: 279, halfLen: 24, ang: 70.42, ratio: 0.5 },
        // 左下固定转角镜（大间距拉开）：将 129.15° 折向 +5.02° 穿过 P0(92,397) -> PolB(152,402) -> Orchid(216,408)
        { kind: 'mirror', x: 34, y: 392, halfLen: 26, ang: 67.09, label: '角镜' },
        // 固定实体起偏片 P0
        { kind: 'fixedPolarizer', x: 92, y: 397, length: 44, segAngleDeg: 95.0, axisDeg: 0, label: '固定起偏' }
      ],
      targets: [
        { kind: 'darkbox', name: '暗箱黑白相纸', x: 324, yMin: 218, yMax: 258 },
        { kind: 'algae', name: '水藻玻璃瓶', x: 324, yMin: 164, yMax: 206 },
        { kind: 'moss', name: '夜光苔藓瓶', x: 304, y: 422, xMin: 272, xMax: 336 },
        { kind: 'orchid', name: '喜阴幽兰', x: 216, y: 408, r: 24 }
      ],
      hazards: [],
      chime: { x: 124, y: 162, r: 14, name: '阁楼主风铃' },
      initialState: { p_rot: 14.0, card_y: 172.0, tank_filled: false, v0: 62.0, pol_ang: 60.0 },
      verifiedSolution: { p_rot: 36.0, card_y: 211.0, tank_filled: true, v0: 92.0, pol_ang: 45.0 },
      takeaway: '折射色散分光、黑卡滤绿、倒水破全反射、水柱光纤导光与偏振控光——一束夕阳里藏着整座老阁楼光学实验室。',
      journal: {
        num: '十二',
        title: '一束光里的完整光学系统',
        myth: '课本把反射、折射、全反射、色散和偏振拆成彼此独立的章节，让人以为它们在现实里各自为政、互不相干。',
        verify: '上路重火石三棱镜把夕阳拆成红绿蓝三色，黑卡拦绿护住暗箱相纸又把蓝光留给水藻；下路玻璃砖水槽注水破全反射后分束，一路借弯曲水柱全反射导光进桌底苔藓瓶，另一路过固定起偏片与四十五度检偏片温柔点亮幽兰。',
        principle: '自然界与现代精密仪器里，所有光学奇观都源自同一套几何与波动规律的串联配合：色散按波长分拣光色，全内反射实现无损拐弯导光，分束与马吕斯偏振则精确分配每一路的能量比例。',
        daily: '你口袋里的手机多摄镜头、电影投影仪、气象卫星与生物显微镜，内部全是由反射镜、棱镜、分束片、光纤与偏振片编织成的微型光影迷宫。通关后欢迎打开自由窗台，亲手搭建你的专属光路！'
      }
    }
  ];

  // 自由光影窗台沙盒默认配置与 3 套光学奇观预设
  var SANDBOX_PRESETS = {
    rainbow: {
      name: '三色虹桥',
      mission: '三色虹桥预设：白光过重火石棱镜拆开七彩，经圆镜凌空架起虹桥拂响双风铃',
      timeOfDay: 'afternoon',
      timeLabel: '午后蜜阳',
      sources: [{ x: 16, y: 74, dirDeg: 12.0, rayCount: 1, spacing: 0 }],
      items: [
        { id: 'sb_p1', name: '重火石三棱镜', kind: 'prism', railType: 'free', x: 116, y: 96, side: 64, angKey: 'sb_p1_ang', angDefault: 36.0, rotatable: true, movable: true },
        { id: 'sb_m1', name: '梳妆圆镜', kind: 'mirror', railType: 'free', x: 196, y: 344, halfLen: 54, angKey: 'sb_m1_ang', angDefault: 32.0, rotatable: true, movable: true },
        { id: 'sb_ch1', name: '玻璃风铃', kind: 'chimeTarget', railType: 'free', x: 298, y: 298, r: 18, rotatable: false, movable: true },
        { id: 'sb_ch2', name: '玻璃风铃', kind: 'chimeTarget', railType: 'free', x: 298, y: 344, r: 18, rotatable: false, movable: true }
      ],
      initialState: { sb_p1_ang: 36.0, sb_m1_ang: 32.0 }
    },
    tir: {
      name: '倒水破镜',
      mission: '倒水破镜预设：轻点玻璃砖槽注放水，亲眼见证全反射银镜瞬间变透明切换光路',
      timeOfDay: 'dawn',
      timeLabel: '晨光微熹',
      sources: [{ x: 16, y: 66, dirDeg: 60.0, rayCount: 1, spacing: 0 }],
      items: [
        { id: 'sb_m1', name: '梳妆圆镜', kind: 'mirror', railType: 'free', x: 64, y: 150, halfLen: 34, angKey: 'sb_m1_ang', angDefault: 30.0, rotatable: true, movable: true },
        { id: 'sb_t1', name: '玻璃砖水槽', kind: 'glassTank', railType: 'free', x: 176, y: 150, leg: 56, orient: 'down', fillKey: 'sb_t1_water', fillDefault: false, rotatable: false, movable: true, toggleWater: true },
        { id: 'sb_ch1', name: '玻璃风铃', kind: 'chimeTarget', railType: 'free', x: 176, y: 316, r: 18, rotatable: false, movable: true },
        { id: 'sb_ch2', name: '玻璃风铃', kind: 'chimeTarget', railType: 'free', x: 298, y: 169, r: 18, rotatable: false, movable: true }
      ],
      initialState: { sb_m1_ang: 30.0, sb_t1_water: false }
    },
    splitFocus: {
      name: '分束聚光阵',
      mission: '分束聚光阵预设：九道平行斜阳经半透分束，一路穿水球焦散点亮风铃、一路借圆镜折光',
      timeOfDay: 'dusk',
      timeLabel: '暮色鎏金',
      sources: [{ x: 16, y: 64, dirDeg: 22.0, rayCount: 9, spacing: 4.2 }],
      items: [
        { id: 'sb_bs1', name: '半透分束片', kind: 'beamSplitter', railType: 'free', x: 132, y: 111, halfLen: 36, ratio: 0.5, angKey: 'sb_bs1_ang', angDefault: 64.0, rotatable: true, movable: true },
        { id: 'sb_b1', name: '透明圆水球', kind: 'waterBall', railType: 'free', x: 232, y: 151, radius: 34, fillKey: 'sb_b1_fill', fillDefault: true, rotatable: false, movable: true, toggleWater: true },
        { id: 'sb_m1', name: '梳妆圆镜', kind: 'mirror', railType: 'free', x: 86, y: 272, halfLen: 36, angKey: 'sb_m1_ang', angDefault: 63.0, rotatable: true, movable: true },
        { id: 'sb_ch1', name: '玻璃风铃', kind: 'chimeTarget', railType: 'free', x: 300, y: 178, r: 18, rotatable: false, movable: true },
        { id: 'sb_ch2', name: '玻璃风铃', kind: 'chimeTarget', railType: 'free', x: 234, y: 328, r: 18, rotatable: false, movable: true }
      ],
      initialState: { sb_bs1_ang: 64.0, sb_b1_fill: true, sb_m1_ang: 63.0 }
    }
  };

  function cloneList(arr) {
    var res = [];
    for (var i = 0; i < arr.length; i++) {
      var o = {};
      for (var k in arr[i]) {
        if (Object.prototype.hasOwnProperty.call(arr[i], k)) o[k] = arr[i][k];
      }
      res.push(o);
    }
    return res;
  }

  function createSandboxLevel(presetKey) {
    var preset = presetKey && SANDBOX_PRESETS[presetKey] ? SANDBOX_PRESETS[presetKey] : null;
    if (preset) {
      var initSt = {};
      for (var pk in preset.initialState) {
        if (Object.prototype.hasOwnProperty.call(preset.initialState, pk)) initSt[pk] = preset.initialState[pk];
      }
      return {
        id: 0,
        isSandbox: true,
        presetKey: presetKey,
        timeOfDay: preset.timeOfDay || 'afternoon',
        timeLabel: preset.timeLabel || '午后蜜阳',
        title: '自由窗台 · ' + preset.name,
        shortTitle: '自由窗台',
        mission: preset.mission,
        evalMode: 'sandbox',
        shelves: [
          { y: 156, x1: 18, x2: 342, noBlock: true },
          { y: 288, x1: 18, x2: 342, noBlock: true },
          { y: 416, x1: 18, x2: 342 }
        ],
        sources: cloneList(preset.sources),
        items: cloneList(preset.items),
        statics: [],
        targets: [],
        hazards: [],
        chime: null,
        initialState: initSt,
        verifiedSolution: {}
      };
    }

    return {
      id: 0,
      isSandbox: true,
      presetKey: '',
      timeOfDay: 'afternoon',
      timeLabel: '午后蜜阳',
      title: '自由光影窗台',
      shortTitle: '自由窗台',
      mission: '自由添置分束片、砖槽、棱镜与风铃，或一键体验三套光学奇观预设',
      evalMode: 'sandbox',
      shelves: [
        { y: 156, x1: 18, x2: 342, noBlock: true },
        { y: 288, x1: 18, x2: 342, noBlock: true },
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
        },
        {
          id: 'sb_ch1',
          name: '玻璃风铃',
          kind: 'chimeTarget',
          railType: 'free',
          x: 286, y: 340,
          r: 18,
          rotatable: false,
          movable: true
        }
      ],
      statics: [],
      targets: [],
      hazards: [],
      chime: null,
      initialState: { sb_m1_ang: 44.0, sb_p1_ang: 32.0, sb_b1_fill: true },
      verifiedSolution: {}
    };
  }

  // 开场「倒水破镜」：平射光 + 一块玻璃 + 一壶水，玩家只需点一下
  function createIntroLevel() {
    return {
      id: 0,
      isSandbox: true,
      isIntro: true,
      presetKey: '',
      timeOfDay: 'afternoon',
      timeLabel: '午后蜜阳',
      title: '倒水破镜',
      shortTitle: '开场',
      mission: '',
      evalMode: 'sandbox',
      shelves: [
        { y: 142, x1: 226, x2: 334 },
        { y: 270, x1: 268, x2: 342 },
        { y: 416, x1: 18, x2: 342 }
      ],
      sources: [{ x: 16, y: 204, dirDeg: 0, rayCount: 1, spacing: 0 }],
      items: [
        { id: 'in_t1', name: '玻璃砖水槽', kind: 'glassTank', railType: 'fixed', x: 156, y: 204, leg: 88, orient: 'down', fillKey: 'in_water', fillDefault: false, levelKey: 'in_level', bare: true, rotatable: false, movable: false, toggleWater: true },
        { id: 'in_ch1', name: '玻璃风铃', kind: 'chimeTarget', railType: 'fixed', x: 156, y: 344, r: 18, rotatable: false, movable: false }
      ],
      statics: [],
      targets: [{ kind: 'pothos', name: '北向绿萝', x: 304, y: 244, r: 26 }],
      hazards: [],
      chime: null,
      pitcher: { x: 262, y: 142 },
      initialState: { in_water: false, in_level: 0 },
      verifiedSolution: {}
    };
  }

  return {
    LEVELS: LEVELS,
    SANDBOX_PRESETS: SANDBOX_PRESETS,
    createSandboxLevel: createSandboxLevel,
    createIntroLevel: createIntroLevel
  };
}));
