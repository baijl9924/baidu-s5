(function (global) {
  'use strict';

  var CATEGORIES = {
    person: { id: 'person', label: '人物', shortLabel: '人名' },
    evidence: { id: 'evidence', label: '物证·时地', shortLabel: '物证' },
    action: { id: 'action', label: '行为·动因', shortLabel: '行为' }
  };

  var FRAMES = [
    {
      id: 'frame_1',
      index: 0,
      roman: 'I',
      year: '1998',
      title: '1998 · 冬夜雪崖',
      location: '白桦庄园后山断崖石亭',
      image: './assets/scene_1.jpg',
      weather: 'snow',
      brief: '一场暴雪后的断崖石亭，双胞胎兄弟同赴雪夜之约，唯有一人独自走回庄园。请点按画中铜镜勘察六处物证。',
      verdictStamp: '第一帧已结案：雪崖替身之夜',
      solvedTeaser: '八年后的 2006 阁楼病榻前，老庄园主亲笔立嘱，而床底泛黄相册正静静指向那只光滑无疤的左手……',
      hotspots: [
        {
          id: 'f1_h1',
          num: 1,
          x: 16,
          y: 86,
          title: '掉落的金怀表',
          summary: '雪地里躺着表链崩断、摔开盖子的家族金壳怀表，显然是在剧烈拉扯中坠落的；指针定格在十一点一刻，远早于庄园晚钟报时的子夜零点，表盖内侧刻着兄长名讳「赠明远」。',
          tokens: [
            { id: 'f1_w_mingyuan', text: '沈明远', category: 'person' },
            { id: 'f1_w_1115', text: '十一点一刻', category: 'evidence' },
            { id: 'f1_w_0000', text: '子夜零点', category: 'evidence' },
            { id: 'f1_w_watch', text: '家族怀表', category: 'evidence' }
          ]
        },
        {
          id: 'f1_h2',
          num: 2,
          x: 32,
          y: 48,
          title: '石桌双酒杯',
          summary: '石桌两只高脚杯看似共饮残酒、似要伪装醉酒失足之象，但右侧杯底沉着尚未化尽的白色粉末。',
          tokens: [
            { id: 'f1_w_powder', text: '安眠药粉', category: 'evidence' },
            { id: 'f1_w_drunkfall', text: '伪装醉酒失足', category: 'action' }
          ]
        },
        {
          id: 'f1_h3',
          num: 3,
          x: 15,
          y: 44,
          title: '松林雪地脚印',
          summary: '上崖积雪并排两行深印，唯独松林折返处早被清出一条退路——仆从起初误以为是管家周伯深夜巡山，事后勘察才证实当夜仅有一人独行归宅。',
          tokens: [
            { id: 'f1_w_footprints', text: '单行雪印', category: 'evidence' },
            { id: 'f1_w_zhou', text: '周伯', category: 'person' }
          ]
        },
        {
          id: 'f1_h4',
          num: 4,
          x: 75,
          y: 45,
          title: '坠崖者左手银戒',
          summary: '悬崖边高举的左手无名指戴着弟弟沈明昭的家族银戒，腕内侧露出一道幼时烫伤留下的月牙旧疤。',
          tokens: [
            { id: 'f1_w_mingzhao', text: '沈明昭', category: 'person' },
            { id: 'f1_w_ring_scar', text: '银戒与左腕旧疤', category: 'evidence' }
          ]
        },
        {
          id: 'f1_h5',
          num: 5,
          x: 82,
          y: 55,
          title: '栏杆绯红围巾',
          summary: '石栏缺口挂着扯断的绯红羊绒围巾，断口呈剧烈撕扯痕——绝非失足滑落，而是被人自背后狠力推落断崖；凶手事后却未急于毁尸灭迹，反倒急着折返庄园。',
          tokens: [
            { id: 'f1_w_push', text: '推落断崖', category: 'action' },
            { id: 'f1_w_coverup', text: '毁尸灭迹', category: 'action' }
          ]
        },
        {
          id: 'f1_h6',
          num: 6,
          x: 90,
          y: 86,
          title: '雪中褐玻璃药瓶',
          summary: '雪堆半埋着标有「镇静安眠」的褐瓶，瓶口粘着深蓝大衣袖绒；旁侧散落着被撕碎的「沈明远」名片与半角家书残纸，隐约可见「逐出家谱、庄园独传次子」字样——失势的长兄决意抹去旧名、取而代之。',
          tokens: [
            { id: 'f1_w_impersonate', text: '顶替身份', category: 'action' }
          ]
        }
      ],
      dossier: {
        title: '第一帧卷宗 · 雪崖真凶还原',
        contradictions: [
          { slotId: 'f1_s1', wrongId: 'f1_w_0000', note: '雪地摔裂的金怀表指针明明停驻在十一点一刻，并非晚钟报时的子夜零点。' },
          { slotId: 'f1_s2', wrongId: 'f1_w_mingzhao', note: '佩戴银戒与左腕月牙旧疤的正是坠崖者沈明昭，他不可能是推人独返的行凶者！' },
          { slotId: 'f1_s2', wrongId: 'f1_w_zhou', note: '松林巡山只是仆从误猜；怀表刻字「赠明远」与撕碎名片均指向失势长兄，而非周伯。' },
          { slotId: 'f1_s5', wrongId: 'f1_w_mingyuan', note: '高举左手的坠崖者戴着次子银戒且腕留旧疤，受害者并非长兄沈明远。' },
          { slotId: 'f1_s6', wrongId: 'f1_w_drunkfall', note: '石栏缺口绯红围巾呈剧烈撕扯断口，绝非失足滑落，而是遭人狠力加害。' },
          { slotId: 'f1_s7', wrongId: 'f1_w_coverup', note: '雪地里连金怀表与药瓶都未清走，凶手撕碎「沈明远」旧名片是为了冒名归宅，而非毁尸灭迹。' }
        ],
        segments: [
          { type: 'text', text: '1998年雪夜' },
          {
            type: 'slot',
            id: 'f1_s1',
            answerId: 'f1_w_1115',
            hintType: '时间',
            hint: '查验左下角掉落雪地的金怀表，指针停驻的精确时刻便是案发时间。'
          },
          { type: 'text', text: '，' },
          {
            type: 'slot',
            id: 'f1_s2',
            answerId: 'f1_w_mingyuan',
            hintType: '人名',
            hint: '怀表盖内侧刻有「赠明远」，结合褐瓶旁撕碎的名片，锁定行凶者真名。'
          },
          { type: 'text', text: '在酒中混入' },
          {
            type: 'slot',
            id: 'f1_s3',
            answerId: 'f1_w_powder',
            hintType: '物证',
            hint: '仔细观察石桌右侧残酒杯底尚未化尽的白色沉淀物，并对照右下角褐药瓶标签。'
          },
          { type: 'text', text: '，将留有' },
          {
            type: 'slot',
            id: 'f1_s4',
            answerId: 'f1_w_ring_scar',
            hintType: '物证',
            hint: '查看坠崖者高举的左手，上面留有辨识弟弟真身的双重标记。'
          },
          { type: 'text', text: '的' },
          {
            type: 'slot',
            id: 'f1_s5',
            answerId: 'f1_w_mingzhao',
            hintType: '人名',
            hint: '佩戴家族银戒、手腕有月牙旧疤的受害者叫什么名字？'
          },
          {
            type: 'slot',
            id: 'f1_s6',
            answerId: 'f1_w_push',
            hintType: '行为',
            hint: '栏杆处扯断的绯红围巾与扭打姿态，还原了雪崖边发生的致命一击。'
          },
          { type: 'text', text: '，随即' },
          {
            type: 'slot',
            id: 'f1_s7',
            answerId: 'f1_w_impersonate',
            hintType: '行为',
            hint: '雪中褐药瓶旁撕碎的「沈明远」私人名片，揭示了行凶者独返庄园的真正图谋。'
          },
          { type: 'text', text: '独自折返庄园。' }
        ]
      }
    },
    {
      id: 'frame_2',
      index: 1,
      roman: 'II',
      year: '2006',
      title: '2006 · 阁楼遗嘱',
      location: '白桦庄园顶层病榻阁楼',
      image: './assets/scene_2.jpg',
      weather: 'snow',
      brief: '八年过去，老庄园主卧病阁楼立嘱。满室钟表滴答作响，病榻周围四人各怀心机，一盏端起的瓷茶背后暗潮涌动。',
      verdictStamp: '第二帧已结案：病榻暗换毒茶',
      solvedTeaser: '再过八年，老庄园主辞世的 2014 深冬，藏着真遗嘱的大自鸣钟楼却在深夜骤燃密室大火……',
      hotspots: [
        {
          id: 'f2_h1',
          num: 1,
          x: 12,
          y: 56,
          title: '窗外单行雪印',
          summary: '尖拱窗外今晨新雪上早先踩出的深印，径直通向后院高耸的大自鸣钟塔楼，而非众人猜疑的阁楼暗柜；窗沿积雪还粘着一星深绿火漆屑，显是有人趁破晓前抢先去钟楼藏妥了密件。',
          tokens: [
            { id: 'f2_w_clock', text: '大自鸣钟', category: 'evidence' },
            { id: 'f2_w_attic_safe', text: '阁楼暗柜', category: 'evidence' }
          ]
        },
        {
          id: 'f2_h2',
          num: 2,
          x: 29,
          y: 57,
          title: '管家银盘双茶盏',
          summary: '周伯端着两盏名曰寻常补药的瓷茶；右侧杯沿有银匙暗划记号、隐约泛苦杏仁气味，此刻正被悄然旋至远离病榻的一侧。',
          tokens: [
            { id: 'f2_w_zhou', text: '周伯', category: 'person' },
            { id: 'f2_w_swaptea', text: '暗中调换毒茶', category: 'action' },
            { id: 'f2_w_tonic', text: '寻常补药', category: 'evidence' }
          ]
        },
        {
          id: 'f2_h3',
          num: 3,
          x: 50,
          y: 65,
          title: '病床火漆遗嘱',
          summary: '病榻上的沈怀山正签署只写常规条款的明面遗嘱，羊皮纸背面却以细针密刺齿轮暗码，指向另一份秘密藏匿的第二份加密遗嘱。',
          tokens: [
            { id: 'f2_w_huaishan', text: '沈怀山', category: 'person' },
            { id: 'f2_w_will2', text: '第二份加密遗嘱', category: 'evidence' },
            { id: 'f2_w_publicwill', text: '明面遗嘱', category: 'evidence' }
          ]
        },
        {
          id: 'f2_h4',
          num: 4,
          x: 43,
          y: 89,
          title: '床底皮革旧相册',
          summary: '床底夹满批注页签的皮革旧相册摊开着童年合照，纸边朱批「昭儿左腕烫伤留疤」——对照床尾来人背藏的手腕，真相不言自明。',
          tokens: [
            { id: 'f2_w_spotflaw', text: '发现替身破绽', category: 'action' }
          ]
        },
        {
          id: 'f2_h5',
          num: 5,
          x: 67,
          y: 69,
          title: '床尾青年背藏的左手',
          summary: '床尾青年以次子「明昭」自居，神情却紧绷得近乎僵硬，将光滑无疤的左手死死背在身后；若非旧相册戳破身份，外人几乎看不出这场立嘱暗藏合谋下毒谋产之祸。',
          tokens: [
            { id: 'f2_w_mingyuan', text: '沈明远', category: 'person' },
            { id: 'f2_w_poison', text: '合谋下毒谋产', category: 'action' }
          ]
        },
        {
          id: 'f2_h6',
          num: 6,
          x: 73,
          y: 54,
          title: '女医生手中的黄铜怀表',
          summary: '女医生许清岚紧盯秒针默数药效，袖口隐隐散出一缕极淡的苦杏仁气味，神色冷漠、似只待签发「正常病逝」诊断；她手中黄铜怀表背面暗刻着一个与沈家无涉的外姓「许」。',
          tokens: [
            { id: 'f2_w_qinglan', text: '许清岚', category: 'person' },
            { id: 'f2_w_naturaldeath', text: '正常病逝', category: 'action' }
          ]
        }
      ],
      dossier: {
        title: '第二帧卷宗 · 阁楼遗嘱密局',
        contradictions: [
          { slotId: 'f2_s1', wrongId: 'f2_w_mingyuan', note: '床尾青年背藏光滑无疤的左手，本身就是被识破的冒牌替身，绝非暗中护主之人！' },
          { slotId: 'f2_s1', wrongId: 'f2_w_qinglan', note: '许清岚袖口泛着苦杏仁气味、冷眼默数秒针，她是待签「正常病逝」的局中嫌疑人，并非救主者。' },
          { slotId: 'f2_s3', wrongId: 'f2_w_poison', note: '老仆正把带银匙划痕的苦杏仁毒茶旋离病榻，是在救主而非合谋下毒。' },
          { slotId: 'f2_s5', wrongId: 'f2_w_publicwill', note: '明面遗嘱已在病榻公开签署，需要趁雪夜秘藏的是背面针码指向的另一份遗嘱！' },
          { slotId: 'f2_s6', wrongId: 'f2_w_attic_safe', note: '尖拱窗外单行雪印连着绿火漆屑一路通向后院塔楼，密件绝不在阁楼暗柜中。' }
        ],
        segments: [
          { type: 'text', text: '八年后，' },
          {
            type: 'slot',
            id: 'f2_s1',
            answerId: 'f2_w_zhou',
            hintType: '人名',
            hint: '站在病床左侧手托银盘、暗中护主的老仆姓甚名谁？'
          },
          { type: 'text', text: '凭床底旧相册' },
          {
            type: 'slot',
            id: 'f2_s2',
            answerId: 'f2_w_spotflaw',
            hintType: '行为',
            hint: '查阅床底夹满批注页签的皮革相册，左腕旧疤的记载令他识破了什么秘密？'
          },
          { type: 'text', text: '，在病榻前以端茶之便' },
          {
            type: 'slot',
            id: 'f2_s3',
            answerId: 'f2_w_swaptea',
            hintType: '行为',
            hint: '仔细端详银盘上带有银匙划痕与苦杏仁气味的茶盏，托盘者做出了什么举动？'
          },
          { type: 'text', text: '救下' },
          {
            type: 'slot',
            id: 'f2_s4',
            answerId: 'f2_w_huaishan',
            hintType: '人名',
            hint: '卧于红帐病榻之上亲笔立嘱的庄园主人叫什么名字？'
          },
          { type: 'text', text: '，助其立下' },
          {
            type: 'slot',
            id: 'f2_s5',
            answerId: 'f2_w_will2',
            hintType: '物证',
            hint: '明面遗嘱背面的针孔密码，暗示老爷暗中拟定了什么关键文件？'
          },
          { type: 'text', text: '藏入' },
          {
            type: 'slot',
            id: 'f2_s6',
            answerId: 'f2_w_clock',
            hintType: '地点',
            hint: '循着尖拱窗外雪地里的单行脚印望去，那份密件被藏往何处？'
          },
          { type: 'text', text: '。' }
        ]
      }
    },
    {
      id: 'frame_3',
      index: 2,
      roman: 'III',
      year: '2014',
      title: '2014 · 钟房密火',
      location: '白桦庄园大自鸣钟机芯房',
      image: './assets/scene_3.jpg',
      weather: 'embers',
      brief: '又过八年，老庄园主辞世，钟楼深夜突发密室大火。烈焰与黑烟之中，一场嫁祸与反制同时上演。',
      verdictStamp: '第三帧已结案：密室火场脱身',
      solvedTeaser: '四年蛰伏后的 2018 暴雪晚宴，一位摘下黑皮手套的神秘归客敲响庄园大门，银酒杯中暗藏杀机……',
      hotspots: [
        {
          id: 'f3_h1',
          num: 1,
          x: 50,
          y: 25,
          title: '大自鸣钟面',
          summary: '巨大钟面的指针死死卡在十一点五十分，比救火钟敲响的午夜十二点整整早了十分钟；下方主轴齿轮内侧空出一个刚刚被取空的藏匿暗格。',
          tokens: [
            { id: 'f3_w_1150', text: '十一点五十分', category: 'evidence' },
            { id: 'f3_w_1200', text: '午夜十二点', category: 'evidence' }
          ]
        },
        {
          id: 'f3_h2',
          num: 2,
          x: 17,
          y: 54,
          title: '门栓细铜丝',
          summary: '左侧正门铁栓缠着细铜丝，绕过高处钟轮连向钟楼暗道——待知夏冲出后山侧门、纵火者撤离后，门边倒卧之人只需先掩合侧门，再退入暗道拉丝合上正门铁栓，待烈火吞没钟房，便能伪造「反锁遇害」假象携密件脱身。',
          tokens: [
            { id: 'f3_w_lockedroom', text: '伪造密室脱身', category: 'action' }
          ]
        },
        {
          id: 'f3_h3',
          num: 3,
          x: 28,
          y: 76,
          title: '周伯身旁半枚断铜钥',
          summary: '倒在门边的周伯手旁落着半截断铜钥，乍看宛如反锁遇害；细察之下他白衬衫与马甲早被泼湿防烟、袖口暗藏捂口鼻用的湿帕，胸口起伏平稳匀长，马甲内袋更鼓起一只火漆长封的轮廓。',
          tokens: [
            { id: 'f3_w_zhou', text: '周伯', category: 'person' },
            { id: 'f3_w_fakedeath', text: '假死带走遗嘱', category: 'action' },
            { id: 'f3_w_lockedmurder', text: '反锁遇害', category: 'action' }
          ]
        },
        {
          id: 'f3_h4',
          num: 4,
          x: 21,
          y: 86,
          title: '工作台翻倒的松节油瓶',
          summary: '工作台翻倒的松节油瓶原属女画师林知夏画室所有，乍看宛如画室失火意外；但瓶盖边缘却粘着沈明远惯用的深红火漆碎屑，借画室器物嫁祸于人的心思昭然若揭。',
          tokens: [
            { id: 'f3_w_mingyuan', text: '沈明远', category: 'person' },
            { id: 'f3_w_arson', text: '纵火灭口并嫁祸', category: 'action' },
            { id: 'f3_w_studiofire', text: '画室失火', category: 'action' }
          ]
        },
        {
          id: 'f3_h5',
          num: 5,
          x: 58,
          y: 91,
          title: '烧焦的齿轮蓝图',
          summary: '石地上仅边缘过火的蓝晒图纸，精细描绘着白桦庄园镇馆之宝「双擒纵轮专利」的核心机械构造——显见凶手并非专为烧毁专利蓝图而来。',
          tokens: [
            { id: 'f3_w_patent', text: '双擒纵轮专利', category: 'evidence' },
            { id: 'f3_w_burnpatent', text: '烧毁专利蓝图', category: 'action' }
          ]
        },
        {
          id: 'f3_h6',
          num: 6,
          x: 85,
          y: 64,
          title: '女画师怀中焦黑钟芯',
          summary: '浓烟里有人恍惚疑是女医生许清岚，实则是当年弟弟的旧日未婚妻林知夏冒火冲出右侧拱门，怀中紧抱着刚刚拆下的黄铜钟芯。',
          tokens: [
            { id: 'f3_w_zhixia', text: '林知夏', category: 'person' },
            { id: 'f3_w_qinglan', text: '许清岚', category: 'person' },
            { id: 'f3_w_grabcore', text: '抢出黄铜钟芯', category: 'action' }
          ]
        }
      ],
      dossier: {
        title: '第三帧卷宗 · 钟楼火夜真相',
        contradictions: [
          { slotId: 'f3_s1', wrongId: 'f3_w_zhixia', note: '松节油瓶虽出自画室，瓶盖却粘着假庄园主的深红火漆碎屑，画师反而是被嫁祸者！' },
          { slotId: 'f3_s2', wrongId: 'f3_w_1200', note: '大自鸣钟巨大钟面被浓烟卡死的指针指向十一点五十分，而非救火时的午夜十二点。' },
          { slotId: 'f3_s3', wrongId: 'f3_w_studiofire', note: '瓶盖边缘的深红火漆屑推翻了意外失火说，这是蓄意纵火与嫁祸！' },
          { slotId: 'f3_s3', wrongId: 'f3_w_burnpatent', note: '石地专利蓝图仅边缘微焦，假庄园主真正的目标并非蓝图，而是连人带密嘱一并灭口。' },
          { slotId: 'f3_s4', wrongId: 'f3_w_qinglan', note: '冒火冲出右侧拱门抢下黄铜钟芯的是女画师林知夏，并非医生许清岚。' },
          { slotId: 'f3_s8', wrongId: 'f3_w_lockedmurder', note: '倒卧门边的周伯呼吸平稳、衣衫泼湿且怀揣长封轮廓，他并未遇害！' }
        ],
        segments: [
          {
            type: 'slot',
            id: 'f3_s1',
            answerId: 'f3_w_mingyuan',
            hintType: '人名',
            hint: '查验工作台翻倒的松节油瓶盖，深红火漆屑暴露了纵火幕后黑手是谁。'
          },
          { type: 'text', text: '于' },
          {
            type: 'slot',
            id: 'f3_s2',
            answerId: 'f3_w_1150',
            hintType: '时间',
            hint: '抬头看大自鸣钟巨大钟面，被浓烟烈焰卡死的精确指针时刻。'
          },
          { type: 'text', text: '在钟房' },
          {
            type: 'slot',
            id: 'f3_s3',
            answerId: 'f3_w_arson',
            hintType: '行为',
            hint: '使用画室松节油点燃钟楼机芯房，假庄园主一石二鸟的恶毒手段是什么？'
          },
          { type: 'text', text: '；' },
          {
            type: 'slot',
            id: 'f3_s4',
            answerId: 'f3_w_zhixia',
            hintType: '人名',
            hint: '从右侧拱门冒火疾奔而出的女子叫什么名字？'
          },
          { type: 'text', text: '冒火' },
          {
            type: 'slot',
            id: 'f3_s5',
            answerId: 'f3_w_grabcore',
            hintType: '行为',
            hint: '观察右侧疾奔女子怀里紧紧抱住不放的黄铜机关组件。'
          },
          { type: 'text', text: '，而' },
          {
            type: 'slot',
            id: 'f3_s6',
            answerId: 'f3_w_zhou',
            hintType: '人名',
            hint: '倒卧在左侧木门边、袖藏湿手帕的老仆是谁？'
          },
          { type: 'text', text: '借铜丝' },
          {
            type: 'slot',
            id: 'f3_s7',
            answerId: 'f3_w_lockedroom',
            hintType: '行为',
            hint: '细看正门铁栓上绕向高处滑轮的铜丝机关，它究竟有何用途？'
          },
          { type: 'text', text: '并' },
          {
            type: 'slot',
            id: 'f3_s8',
            answerId: 'f3_w_fakedeath',
            hintType: '行为',
            hint: '门边倒卧者呼吸平稳且怀揣长封，他借此大火完成了怎样的金蝉脱壳？'
          },
          { type: 'text', text: '。' }
        ]
      }
    },
    {
      id: 'frame_4',
      index: 3,
      roman: 'IV',
      year: '2018',
      title: '2018 · 雪夜归客',
      location: '白桦庄园主宴会厅',
      image: './assets/scene_4.jpg',
      weather: 'snow',
      brief: '二十年后的暴雪晚宴，神秘鉴定师「顾沉」不请自来。举杯未歇，假庄园主骤然毒发倒座——究竟是谁在众目睽睽下痛下杀手？',
      verdictStamp: '第四帧已结案：晚宴借刀杀局',
      solvedTeaser: '零点钟声将鸣，四位幸存者齐聚巨钟盘前。星图、钟芯、真遗嘱与旧案卷宗，将在终审一夜尽数摊开……',
      hotspots: [
        {
          id: 'f4_h1',
          num: 1,
          x: 11,
          y: 74,
          title: '壁炉半烧电报',
          summary: '壁炉边未燃尽的急电抬头写着「亲呈白桦庄园主」，残句可见：「二十年前渔村救起无名失忆青年，今冬重拾旧忆、寄回家族银戒」——有人仓促焚电，只因当年坠崖之人竟仍在世！',
          tokens: [
            { id: 'f4_w_survived', text: '侥幸生还归来', category: 'action' }
          ]
        },
        {
          id: 'f4_h2',
          num: 2,
          x: 26,
          y: 60,
          title: '神秘来客的黑皮手套',
          summary: '自称鉴定师「顾沉」的来客缓缓摘下左手黑皮手套，腕内侧赫然露出一道幼时烫伤的月牙旧疤——熟悉 1998 年雪崖旧案的人，一眼便能辨出这枚无可伪造的印记。',
          tokens: [
            { id: 'f4_w_mingzhao', text: '沈明昭', category: 'person' },
            { id: 'f4_w_guchen', text: '顾沉', category: 'person' }
          ]
        },
        {
          id: 'f4_h3',
          num: 3,
          x: 33,
          y: 52,
          title: '墙上星夜油画与女画师',
          summary: '林知夏紧盯着来客摘下手套的左手神色微震；宴席流言险些落入「嫁祸归客复仇」的障眼法，而她身后星夜油画一角微翘，隐约露出与黄铜钟芯吻合的星图密码纸角。',
          tokens: [
            { id: 'f4_w_zhixia', text: '林知夏', category: 'person' },
            { id: 'f4_w_frame', text: '嫁祸归客复仇', category: 'action' }
          ]
        },
        {
          id: 'f4_h4',
          num: 4,
          x: 71,
          y: 55,
          title: '女医生医药袋中的玻璃瓶',
          summary: '许清岚手指紧扣医药皮袋，半露的刻度瓶身分别标着苦杏仁毒素与解毒剂配比（以防配药误沾或波及无辜宾客），显然赴宴前早有周密布置。',
          tokens: [
            { id: 'f4_w_qinglan', text: '许清岚', category: 'person' },
            { id: 'f4_w_antidote', text: '提前备好毒素与解药', category: 'action' }
          ]
        },
        {
          id: 'f4_h5',
          num: 5,
          x: 67,
          y: 67,
          title: '倾倒的双层银酒杯',
          summary: '主位前倾倒的银杯泼出看似普通红酒的残液，杯壁却厚重异常，内层夹壁藏着一按即启的精密按压毒仓。',
          tokens: [
            { id: 'f4_w_cup', text: '双层机关毒杯', category: 'evidence' },
            { id: 'f4_w_wine', text: '普通红酒', category: 'evidence' }
          ]
        },
        {
          id: 'f4_h6',
          num: 6,
          x: 82,
          y: 62,
          title: '扼喉倒下的庄园主',
          summary: '假冒弟弟二十年的沈明远早被愧疚与猜忌熬得须发斑白，此刻剧烈窒息倒在主位，临危时满眼错愕地死死望向身侧，而非长桌左端的来客。',
          tokens: [
            { id: 'f4_w_mingyuan', text: '沈明远', category: 'person' }
          ]
        },
        {
          id: 'f4_h7',
          num: 7,
          x: 64,
          y: 89,
          title: '地毯座次卡与滚落铜印',
          summary: '地毯上滚落一枚刻着「许」字的旧商号铜印，旁侧座次卡背面写着「许氏钟表行 · 1986 诉讼案卷号」，彻底戳破「争夺庄园继承权」的烟雾弹，揭开一段积怨逾三十年的旧日专利血仇。',
          tokens: [
            { id: 'f4_w_grudge', text: '旧日专利血仇', category: 'action' },
            { id: 'f4_w_inherit', text: '争夺庄园继承权', category: 'action' }
          ]
        }
      ],
      dossier: {
        title: '第四帧卷宗 · 晚宴毒杀拆解',
        contradictions: [
          { slotId: 'f4_s2', wrongId: 'f4_w_guchen', note: '「顾沉」只是来客化名；左手月牙旧疤对照 1998 年雪崖旧档，直指真次子本名！' },
          { slotId: 'f4_s3', wrongId: 'f4_w_wine', note: '若只是普通红酒怎会瞬间令主位窒息？倾倒的银杯壁厚异常，夹层暗藏精密按压机关。' },
          { slotId: 'f4_s5', wrongId: 'f4_w_inherit', note: '女医生外姓「许」，与沈家继承顺位无涉；地毯座次卡 1986 诉讼案直指另一段深仇！' },
          { slotId: 'f4_s7', wrongId: 'f4_w_guchen', note: '假庄园主临危死死望向身侧而非长桌左端来客，且医药皮袋里正藏着毒素与解药！' },
          { slotId: 'f4_s7', wrongId: 'f4_w_mingzhao', note: '沈明昭刚坐于长桌左端摘下手套，临危目光与医药皮袋解毒剂均指向身侧的真正下毒者。' },
          { slotId: 'f4_s7', wrongId: 'f4_w_zhixia', note: '林知夏正惊愕于归客左腕旧疤，并未携带苦杏仁毒素与解毒剂，与外姓「许」案卷亦无涉。' }
        ],
        segments: [
          { type: 'text', text: '神秘来客实为' },
          {
            type: 'slot',
            id: 'f4_s1',
            answerId: 'f4_w_survived',
            hintType: '行为',
            hint: '查看左侧壁炉旁那张半烧的电报，说明二十年前坠崖之人经历了什么。'
          },
          { type: 'text', text: '的真身' },
          {
            type: 'slot',
            id: 'f4_s2',
            answerId: 'f4_w_mingzhao',
            hintType: '人名',
            hint: '摘下左手黑皮手套露出月牙旧疤，归客卸下化名后的真实身份究竟是谁？'
          },
          { type: 'text', text: '，但真正利用' },
          {
            type: 'slot',
            id: 'f4_s3',
            answerId: 'f4_w_cup',
            hintType: '物证',
            hint: '查验红桌布右侧倾倒的厚壁银杯，其中暗藏何种精密机关？'
          },
          { type: 'text', text: '毒倒' },
          {
            type: 'slot',
            id: 'f4_s4',
            answerId: 'f4_w_mingyuan',
            hintType: '人名',
            hint: '在宴会主位扼喉倒下的假庄园主真实姓名是什么？'
          },
          { type: 'text', text: '的并非他，而是怀揣' },
          {
            type: 'slot',
            id: 'f4_s5',
            answerId: 'f4_w_grudge',
            hintType: '动机',
            hint: '拾起地毯上的座次卡背面，「许氏钟表行 · 1986 诉讼案」指向什么隐秘仇怨？'
          },
          { type: 'text', text: '、' },
          {
            type: 'slot',
            id: 'f4_s6',
            answerId: 'f4_w_antidote',
            hintType: '行为',
            hint: '细看右侧医药皮袋中露出的刻度玻璃瓶，真凶赴宴前早有怎样的布置？'
          },
          { type: 'text', text: '、暗藏杀心的' },
          {
            type: 'slot',
            id: 'f4_s7',
            answerId: 'f4_w_qinglan',
            hintType: '人名',
            hint: '倒下的假庄园主临危死死望向身侧何人？结合外姓「许」的案卷锁定真凶！'
          },
          { type: 'text', text: '。' }
        ]
      }
    },
    {
      id: 'frame_5',
      index: 4,
      roman: 'V',
      year: '2018',
      title: '2018 · 零点终审',
      location: '大自鸣钟楼顶层全景对质',
      image: './assets/scene_5.jpg',
      weather: 'snow',
      brief: '晚宴毒发身亡的假庄园主余温未散，零点钟声将鸣，四位幸存者齐聚巨钟盘前。串联二十年五幕旧档，补全终审总卷宗，然后由你亲手落下最终裁决！',
      verdictStamp: '第五帧已结案：二十年奇案水落石出',
      solvedTeaser: '二十年雪夜因果尽数落定——请点击下方开启零点终审裁决，亲手写下白桦庄园的终章。',
      hotspots: [
        {
          id: 'f5_h1',
          num: 1,
          x: 31,
          y: 57,
          title: '系绯红围巾的沈明昭',
          summary: '当年断崖扯断的绯红羊绒围巾重新系在沈明昭颈间，撕裂处留着林知夏新近细密缝补的针脚；假冒他二十年的沈明远已于晚宴殒命，而他提灯立于巨钟左侧，神情冷峻而克制。',
          tokens: [
            { id: 'f5_w_mingzhao', text: '沈明昭', category: 'person' },
            { id: 'f5_w_mingyuan', text: '沈明远', category: 'person' }
          ]
        },
        {
          id: 'f5_h2',
          num: 2,
          x: 43,
          y: 61,
          title: '手捧钟芯的林知夏',
          summary: '林知夏对照宴会厅星夜油画后的星图暗码，将珍藏四年的黄铜钟芯逐格旋开对准锁孔，夹层滑出一封老庄园主亲笔忏悔信，末行墨迹颤抖：「一念贪窃许兄巧思，致骨肉相残、两代皆困雪夜。倘有来日，愿归原名，赎我余孽。」',
          tokens: [
            { id: 'f5_w_confession', text: '老庄园主忏悔信', category: 'evidence' }
          ]
        },
        {
          id: 'f5_h3',
          num: 3,
          x: 58,
          y: 61,
          title: '亮出火漆信封的周伯',
          summary: '自钟房大火隐匿四年的周伯，终于等到真次子平安归来，今夜提灯现身，亲手亮出火漆完好的「第二份真遗嘱」。',
          tokens: [
            { id: 'f5_w_zhou', text: '周伯', category: 'person' },
            { id: 'f5_w_truewill', text: '第二份真遗嘱', category: 'evidence' }
          ]
        },
        {
          id: 'f5_h4',
          num: 4,
          x: 73,
          y: 66,
          title: '手揣大衣口袋的许清岚',
          summary: '许清岚左手按在口袋里的双层毒瓶上——她绝非为掩盖钟房纵火案而来，而是 1986 年专利案中家破人亡的合伙人之女，自 2006 年潜入庄园隐忍十二年，只为清算逾三十年的旧仇。',
          tokens: [
            { id: 'f5_w_qinglan', text: '许清岚', category: 'person' },
            { id: 'f5_w_revenge', text: '合伙人之女复仇', category: 'action' },
            { id: 'f5_w_coverfire', text: '掩盖钟房纵火案', category: 'action' }
          ]
        },
        {
          id: 'f5_h5',
          num: 5,
          x: 14,
          y: 80,
          title: '橡木讲台上的专利原稿',
          summary: '讲台泛黄的双擒纵轮蓝图署名栏被刀刮去原姓「许」，改签了「沈怀山」——正是 1986 年专利案这场夺取专利原稿的旧恶，埋下了两代悲剧的祸根。',
          tokens: [
            { id: 'f5_w_huaishan', text: '沈怀山', category: 'person' },
            { id: 'f5_w_stealpatent', text: '夺取专利原稿', category: 'action' },
            { id: 'f5_w_patent', text: '双擒纵轮蓝图', category: 'evidence' }
          ]
        },
        {
          id: 'f5_h6',
          num: 6,
          x: 90,
          y: 88,
          title: '石阶上的双生银钥',
          summary: '石阶上静躺着双生银钥，分别开启家族金库与专利档案柜。众人都曾怀疑血案源于私吞家产，但真正的祸因远比金库更深；零点将至，裁决之权正交于你手。',
          tokens: [
            { id: 'f5_w_silverkeys', text: '双生银钥', category: 'evidence' },
            { id: 'f5_w_embezzle', text: '私吞家产', category: 'action' }
          ]
        }
      ],
      dossier: {
        title: '终审总卷宗 · 二十年因果全貌',
        contradictions: [
          { slotId: 'f5_s1', wrongId: 'f5_w_embezzle', note: '橡木讲台泛黄蓝图上被刀刮去的「许」字署名，说明 1986 年祸根远不止私吞家产！' },
          { slotId: 'f5_s2', wrongId: 'f5_w_coverfire', note: '2014 钟房纵火系假庄园主所为；许清岚早在 2006 年便已潜入阁楼，她的执念来自 1986 血仇！' },
          { slotId: 'f5_s3', wrongId: 'f5_w_mingyuan', note: '假庄园主沈明远已在第四帧晚宴中毒倒座，真正潜伏十二年复仇的另有其人。' },
          { slotId: 'f5_s4', wrongId: 'f5_w_mingyuan', note: '对照第一、二帧旧档：沈明远左手光滑无疤，留有幼时烫伤月牙旧疤的归客是真次子沈明昭！' },
          { slotId: 'f5_s6', wrongId: 'f5_w_silverkeys', note: '双生银钥正静躺于右侧石阶，而非封存在老管家自 2014 火场护出的完好火漆长封内。' },
          { slotId: 'f5_s7', wrongId: 'f5_w_patent', note: '双擒纵轮蓝图早已摊在左下角讲台，女画师用星图从黄铜钟芯夹层取出的另有老主遗言！' }
        ],
        segments: [
          { type: 'text', text: '一切悲剧始于1986年专利案中旧主' },
          {
            type: 'slot',
            id: 'f5_s1',
            answerId: 'f5_w_stealpatent',
            hintType: '行为',
            hint: '查验左下角橡木讲台上的泛黄蓝图，或翻阅前情卷宗第四帧，1986年专利案中被刮改的署名栏揭示了旧仇总源头。'
          },
          { type: 'text', text: '；怀着' },
          {
            type: 'slot',
            id: 'f5_s2',
            answerId: 'f5_w_revenge',
            hintType: '动因',
            hint: '查看右侧手揣大衣口袋的女医生，她隐忍十二年（自2006年潜入庄园）的真实身世与执念是什么？'
          },
          { type: 'text', text: '执念的' },
          {
            type: 'slot',
            id: 'f5_s3',
            answerId: 'f5_w_qinglan',
            hintType: '人名',
            hint: '在庄园潜伏多年、最终于晚宴动手的真正复仇者是谁？'
          },
          { type: 'text', text: '，借留有左腕旧疤的' },
          {
            type: 'slot',
            id: 'f5_s4',
            answerId: 'f5_w_mingzhao',
            hintType: '人名',
            hint: '可查阅前情卷宗第一、二帧：左腕留有幼时烫伤月牙旧疤、并于2018年雪夜归来的受害者是谁？'
          },
          { type: 'text', text: '归来之夜借刀杀人；而曾在火场脱身的' },
          {
            type: 'slot',
            id: 'f5_s5',
            answerId: 'f5_w_zhou',
            hintType: '人名',
            hint: '可对照前情卷宗第三帧：假死隐匿四年、今夜提灯亮出火漆信封的老仆是谁？'
          },
          { type: 'text', text: '亮出' },
          {
            type: 'slot',
            id: 'f5_s6',
            answerId: 'f5_w_truewill',
            hintType: '物证',
            hint: '观察提灯现身的老管家手中高举的完好火漆信封，里面封存着什么？'
          },
          { type: 'text', text: '，林知夏亦凭星图自钟芯取出' },
          {
            type: 'slot',
            id: 'f5_s7',
            answerId: 'f5_w_confession',
            hintType: '物证',
            hint: '查看女画师捧着的黄铜钟芯夹层，老庄园主临终在其中留下了什么？'
          },
          { type: 'text', text: '。' }
        ]
      }
    }
  ];

  var ENDINGS = {
    true_ending: {
      id: 'true_ending',
      order: 1,
      badge: '真结局 · Ⅰ',
      sealText: '公义昭雪',
      tone: 'true',
      title: '《雪霁钟鸣》',
      choiceTitle: '公开专利原稿与忏悔信，绳之以法并归还许氏名誉',
      choiceDesc: '以真相告慰亡魂，以法度终结私刑，令逾三十年冤屈重见天日。',
      epilogue: [
        '零点钟声穿透白桦林海，回荡在初霁的雪谷之间。你将双擒纵轮专利原稿、沈怀山亲笔忏悔信与双层机关毒杯并列呈交法庭。',
        '许清岚并未逃离。听见老庄园主那句「愿归原名，赎我余孽」的忏悔、望见橡木讲台上摊开的专利原稿在烛火下重见天日的那一刻，她将口袋里的毒瓶轻放在橡木讲台上，平静伸出了双手。',
        '春雪消融后，沈明昭以真遗嘱之力重修钟楼并设立许氏钟表匠纪念馆，将被刮去的「许」字重新镌刻回纪念铜牌；林知夏的星夜画作与黄铜钟芯永留长廊。周伯合上陈旧手账，二十年寒夜终于迎来了第一缕清晨的阳光。'
      ]
    },
    dark_ending: {
      id: 'dark_ending',
      order: 2,
      badge: '暗结局 · Ⅱ',
      sealText: '替身轮回',
      tone: 'dark',
      title: '《替身轮回》',
      choiceTitle: '交由沈明昭私下处置，让真弟弟重掌白桦庄园',
      choiceDesc: '封存公堂卷宗，由沈氏仅存的继承人暗中裁断庄园恩怨。',
      epilogue: [
        '你合上案卷，将双生银钥交入沈明昭掌心。火光摇曳间，他以家丑不可外扬为由，将晚宴毒杀案定性为「急病暴毙」；黎明前许清岚踏雪离去之际，他立于阶下垂眼只留下一句冰冷告别：「你替我清了旧账，从此两不相欠。」',
        '次年深冬，新任庄园主在书房重新签下双擒纵轮专利续约。窗外落雪依旧，人们惊觉他的言谈神态竟越来越像二十年前那个冷峻的兄长。',
        '周伯辞去管家之职，林知夏带着未画完的星夜远走他乡。高耸的大自鸣钟仍在整点报时，却再也无人能分清，镜中倒映的究竟是明昭，还是另一个明远。'
      ]
    },
    fate_ending: {
      id: 'fate_ending',
      order: 3,
      badge: '宿命结局 · Ⅲ',
      sealText: '烬埋大雪',
      tone: 'fate',
      title: '《灰烬遗嘱》',
      choiceTitle: '将双份遗嘱与专利原稿付之一炬，令秘密永埋大雪',
      choiceDesc: '既然贪念生于遗嘱与专利，便让一切执念随壁炉余烬消散。',
      epilogue: [
        '你在钟楼铜盆中划燃火柴。泛黄的专利蓝图、刺满针孔的加密遗嘱与老庄园主的忏悔信在橘红火舌里卷曲成灰，随后那对双生银钥亦被抛入暗红余烬之中，任一切随北风飘散进无垠雪幕。',
        '四人久久伫立于停摆的巨钟盘前，既无胜利者，亦无复仇者。没了继承权与专利争端，白桦庄园化作一座空寂的雪山旧屋。',
        '天亮时分，四行脚印分别走向四个方向，很快被新雪覆盖。唯余大自鸣钟在午夜风声里偶发一声悠长轻叹，仿佛在替两代人的执念念诵安魂曲。'
      ]
    },
    oversight_ending: {
      id: 'oversight_ending',
      order: 4,
      badge: '失察结局 · Ⅳ',
      sealText: '迷雾未散',
      tone: 'oversight',
      title: '《雾中迷案》',
      choiceTitle: '将毒杀罪名推给归来的沈明昭，隐去机关杯与旧怨',
      choiceDesc: '明知双层机关杯与 1986 诉讼案旧仇却佯装失察，仅以归来复仇之名草草结案。',
      epilogue: [
        '你搁置了那只壁厚异常的双层银杯疑云，只凭「归来复仇」的显明动机草草盖下结案红印。左腕留着月牙旧疤的沈明昭在暴雪中被押上马车，隔着雪幕回望白桦庄园高耸的钟楼，目光冷如寒冰。',
        '林知夏紧抱着焦黑的黄铜钟芯追出石阶呼喊，声音却迅速被风雪吞没。无人留意，站在廊柱阴影处的女医生许清岚轻轻理好大衣领口。',
        '暴雪漫天之际，她嘴角浮起一抹几不可察的微笑，提着医药皮袋转身没入松林深处——自2006年潜入庄园隐忍十二年，这场跨越逾三十年旧怨的清算，竟在你亲手盖下的火漆印中悄然谢幕。'
      ]
    }
  };

  var ENDING_ORDER = ['true_ending', 'dark_ending', 'fate_ending', 'oversight_ending'];

  function getFrameTokens(frame) {
    var list = [];
    var i, j, hs, tok;
    for (i = 0; i < frame.hotspots.length; i++) {
      hs = frame.hotspots[i];
      for (j = 0; j < hs.tokens.length; j++) {
        tok = hs.tokens[j];
        list.push({
          id: tok.id,
          text: tok.text,
          category: tok.category,
          hotspotId: hs.id,
          hotspotTitle: hs.title,
          hotspotNum: hs.num
        });
      }
    }
    return list;
  }

  function getFrameSlots(frame) {
    var list = [];
    var i, seg;
    for (i = 0; i < frame.dossier.segments.length; i++) {
      seg = frame.dossier.segments[i];
      if (seg.type === 'slot') {
        list.push(seg);
      }
    }
    return list;
  }

  function validateCasesData() {
    var errors = [];
    var summary = [];
    var i, j, frame, tokens, tokenMap, slots, slot, hs;

    for (i = 0; i < FRAMES.length; i++) {
      frame = FRAMES[i];
      tokens = getFrameTokens(frame);
      tokenMap = {};
      for (j = 0; j < tokens.length; j++) {
        if (tokenMap[tokens[j].id]) {
          errors.push(frame.id + ': duplicate token id ' + tokens[j].id);
        }
        tokenMap[tokens[j].id] = tokens[j];
      }

      for (j = 0; j < frame.hotspots.length; j++) {
        hs = frame.hotspots[j];
        if (typeof hs.x !== 'number' || typeof hs.y !== 'number' || hs.x < 0 || hs.x > 100 || hs.y < 0 || hs.y > 100) {
          errors.push(frame.id + ': invalid coords on ' + hs.id);
        }
      }

      slots = getFrameSlots(frame);
      var usedAnswers = {};
      for (j = 0; j < slots.length; j++) {
        slot = slots[j];
        if (!tokenMap[slot.answerId]) {
          errors.push(frame.id + ': slot ' + slot.id + ' requires uncollectable wordId ' + slot.answerId);
        }
        if (usedAnswers[slot.answerId]) {
          errors.push(frame.id + ': duplicate answerId ' + slot.answerId + ' across slots');
        }
        usedAnswers[slot.answerId] = true;
      }

      summary.push({
        id: frame.id,
        title: frame.title,
        hotspots: frame.hotspots.length,
        collectableTokens: tokens.length,
        requiredSlots: slots.length
      });
    }

    return {
      ok: errors.length === 0,
      errors: errors,
      frames: summary,
      endingsCount: ENDING_ORDER.length
    };
  }

  var SnowCases = {
    CATEGORIES: CATEGORIES,
    FRAMES: FRAMES,
    ENDINGS: ENDINGS,
    ENDING_ORDER: ENDING_ORDER,
    getFrameTokens: getFrameTokens,
    getFrameSlots: getFrameSlots,
    validateCasesData: validateCasesData
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SnowCases;
  } else {
    global.SnowCases = SnowCases;
  }
}(typeof window !== 'undefined' ? window : global));
