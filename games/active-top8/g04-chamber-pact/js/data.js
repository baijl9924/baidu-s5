(function (global) {
  'use strict';

  var STORAGE_KEY = 'chamber_pact_save_v1';

  var memorySave = {
    endings: {},
    endlessUnlocked: false,
    bestChips: 0,
    bestEndlessRound: 0,
    bestEndlessChips: 0,
    totalRuns: 0,
    muted: false,
    reducedFlash: false,
    reducedShake: false
  };

  function hasStorageRight() {
    try {
      var info = global.appInfo;
      if (!info || typeof info !== 'object') {
        return false;
      }
      var rights = info.rights;
      if (!Array.isArray(rights)) {
        return false;
      }
      for (var i = 0; i < rights.length; i++) {
        if (rights[i] === 4) {
          return true;
        }
      }
    } catch (e) {
      return false;
    }
    return false;
  }

  function getAllowedStorage() {
    if (!hasStorageRight()) {
      return null;
    }
    try {
      var st = global.localStorage;
      if (st && typeof st.getItem === 'function' && typeof st.setItem === 'function') {
        return st;
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  function cloneSave(src) {
    var out = {
      endings: {},
      endlessUnlocked: !!src.endlessUnlocked,
      bestChips: Number(src.bestChips) || 0,
      bestEndlessRound: Number(src.bestEndlessRound) || 0,
      bestEndlessChips: Number(src.bestEndlessChips) || 0,
      totalRuns: Number(src.totalRuns) || 0,
      muted: !!src.muted,
      reducedFlash: !!src.reducedFlash,
      reducedShake: !!src.reducedShake
    };
    if (src.endings && typeof src.endings === 'object') {
      for (var k in src.endings) {
        if (Object.prototype.hasOwnProperty.call(src.endings, k) && src.endings[k]) {
          out.endings[k] = true;
        }
      }
    }
    return out;
  }

  function loadSave() {
    var st = getAllowedStorage();
    if (st) {
      try {
        var raw = st.getItem(STORAGE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            memorySave = cloneSave(parsed);
            return cloneSave(memorySave);
          }
        }
      } catch (e) {
        /* Storage unavailable or unreadable: degrade gracefully to memorySave */
      }
    }
    return cloneSave(memorySave);
  }

  function saveProgress(data) {
    memorySave = cloneSave(data);
    var st = getAllowedStorage();
    if (st) {
      try {
        st.setItem(STORAGE_KEY, JSON.stringify(memorySave));
      } catch (e) {
        /* Ignore storage quota or private mode errors */
      }
    }
  }

  var ITEMS = {
    prism: {
      id: 'prism',
      name: '透视棱镜',
      shortName: '棱镜',
      miniHint: '偷看膛内',
      desc: '掀开黄铜弹仓，仅本方偷看当前膛内一发是实弹还是空弹。',
      color: '#54d7f7',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/><circle cx="10.5" cy="10.5" r="2.2"/><path d="M8.5 7.5l1.5-1"/></svg>'
    },
    chain: {
      id: 'chain',
      name: '黄铜锁链',
      shortName: '锁链',
      miniHint: '跳过对手',
      desc: '锁死对手手腕，强制跳过其下一回合行动（同一回合不可连叠）。',
      color: '#e6b85c',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a4 4 0 0 0 5.66 0l2.83-2.83a4 4 0 0 0-5.66-5.66L11.4 5.9"/><path d="M14 11a4 4 0 0 0-5.66 0l-2.83 2.83a4 4 0 1 0 5.66 5.66l1.4-1.4"/></svg>'
    },
    saw: {
      id: 'saw',
      name: '短管锯齿',
      shortName: '锯管',
      miniHint: '伤害翻倍',
      desc: '锯短枪管，使本发实弹伤害翻倍至 2 点，击发后自动复原。',
      color: '#f06449',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16l13-11 4 4-2 2-1.5-1.5-1.5 2-1.5-1.5-1.5 2-1.5-1.5-1.5 2-1.5-1.5-2.5 3z"/><path d="M4 17l3 3 2-2"/></svg>'
    },
    eject: {
      id: 'eject',
      name: '退弹拉杆',
      shortName: '退弹',
      miniHint: '退当前弹',
      desc: '直接拉栓退出当前膛内一发并亮明红蓝，压缩剩余弹仓概率。',
      color: '#c7a474',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="10" width="12" height="5" rx="2"/><path d="M12 4v4"/><path d="M9 7l3-3 3 3"/><path d="M6 18h12"/></svg>'
    },
    serum: {
      id: 'serum',
      name: '薄荷强心针',
      shortName: '强心',
      miniHint: '回复+1血',
      desc: '注入高压薄荷药剂恢复 1 点血量（断电红线 ≤2 血时起搏器熔断失效）。',
      color: '#52d694',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 3l3 3"/><path d="M19.5 4.5l-3 3"/><path d="M14 5l5 5-9.5 9.5L4.5 14.5z"/><path d="M7 17l-3.5 3.5"/><path d="M11 10l2 2"/></svg>'
    },
    invert: {
      id: 'invert',
      name: '逆转魔方',
      shortName: '逆转',
      miniHint: '反转实空',
      desc: '强行反转当前膛内子弹属性（红变蓝、蓝变红），不改变明面初装数。',
      color: '#c47dff',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 20 7.5 20 16.5 12 21 4 16.5 4 7.5"/><path d="M12 12l8-4.5"/><path d="M12 12v9"/><path d="M12 12L4 7.5"/></svg>'
    },
    scramble: {
      id: 'scramble',
      name: '乱序拨轮',
      shortName: '拨轮',
      miniHint: '重洗暗膛',
      desc: '拨动黄铜棘轮重洗剩余弹仓顺序，抹除双方偷看情报并额外得 +80 筹码（剩≥2发可用）。',
      color: '#f2a949',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2.5v3"/><path d="M12 18.5v3"/><path d="M2.5 12h3"/><path d="M18.5 12h3"/><path d="M5.3 5.3l2.1 2.1"/><path d="M16.6 16.6l2.1 2.1"/></svg>'
    },
    siphon: {
      id: 'siphon',
      name: '黄铜窃械钩',
      shortName: '窃械',
      miniHint: '夺取道具',
      desc: '弹出黄铜抓钩，从对手托盘直接夺取 1 件高价值道具收入己方铁槽。',
      color: '#ff7e5f',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19L16 8"/><path d="M13 5h6v6"/><path d="M9 11l4 4"/><circle cx="5" cy="19" r="2"/></svg>'
    }
  };

  var ITEM_ORDER = ['prism', 'chain', 'saw', 'eject', 'serum', 'invert', 'scramble', 'siphon'];

  var ACTS = [
    {
      act: 1,
      name: '第一幕 · 铁馆初契',
      shortTitle: '铁馆初契',
      subtitle: '明牌装弹 · 六种道具 · 黑契加码博弈',
      hp: 3,
      minShells: 3,
      maxShells: 5,
      itemsPerLoad: 2,
      itemPool: ['prism', 'saw', 'eject', 'serum', 'scramble', 'siphon'],
      deadwireAt: 0,
      clearChips: 1200,
      intelLevel: 1,
      openingLine: '「又来一个押命换钱的。看清这几发铁壳，敢不敢在暗膛里押上黑契？」',
      clearWhisper: '「……手居然没抖。上一位能走到第二幕的客人，桌沿还留着他的刻痕。」'
    },
    {
      act: 2,
      name: '第二幕 · 齿轮变局',
      shortTitle: '齿轮变局',
      subtitle: '全八种道具齐发 · 锁链与魔方入局 · 庄家精算',
      hp: 4,
      minShells: 4,
      maxShells: 6,
      itemsPerLoad: 3,
      itemPool: ['prism', 'chain', 'saw', 'eject', 'serum', 'invert', 'scramble', 'siphon'],
      deadwireAt: 0,
      clearChips: 2800,
      intelLevel: 2,
      openingLine: '「有两分胆色。锁链与魔方上桌了——让我看看你算不漏哪一齿。」',
      clearWhisper: '「你算弹的样子，像极了多年前坐在你那张铁椅上的我……第三幕，接电闸吧。」'
    },
    {
      act: 3,
      name: '第三幕 · 断电死斗',
      shortTitle: '断电死斗',
      subtitle: '血量 ≤2 熔断电闸 · 强心针失效 · 一发定生死',
      hp: 5,
      minShells: 4,
      maxShells: 6,
      itemsPerLoad: 4,
      itemPool: ['prism', 'chain', 'saw', 'eject', 'serum', 'invert', 'scramble', 'siphon'],
      deadwireAt: 2,
      clearChips: 6000,
      intelLevel: 3,
      openingLine: '「最后两格接的是断电闸。当年我也曾盯着这排红灯发抖——一旦熔断，药剂救不了任何人。」',
      clearWhisper: ''
    }
  ];

  var PROLOGUE = [
    '浓雾压过地下蒸汽铁馆，头顶瓦斯灯在铆钉铁桌上方缓缓摇曳；冰冷的桌沿，密密麻麻刻满失约者的旧痕。',
    '一纸无名血契滑到你掌心——以脉搏作押，明牌装弹，生死二选，只为换取那口黄铜金箱的钥匙。',
    '对面黄铜面具里的齿轮咬合轻响，琥珀双灯缓缓抬起。你准备好摁下指印了吗？'
  ];

  var ENDINGS = {
    safe_exit: {
      id: 'safe_exit',
      index: '结局一',
      title: '《全身而退》',
      badge: '斩断契约',
      accent: '#d4a24c',
      lines: [
        '你合上沉重的黄铜金箱，锁扣弹响的一刻，铁桌上的血契无火自燃。',
        '机械庄家缓缓垂下戴着黑手套的双手，面具后的双灯熄成两粒余烬；锈蚀的颈齿轻响半拍，极轻地向你颔首——似在羡慕一个仍能走出铁门的活人。',
        '推开生锈铁门，黎明前的冷雾扑面而来——你活着带走了筹码，也再不必回头。'
      ]
    },
    brass_lord: {
      id: 'brass_lord',
      index: '结局二',
      title: '《黄铜新主》',
      badge: '接管铁馆',
      accent: '#f0b84b',
      lines: [
        '最后一发硝烟散尽，对面那副黄铜面具的暗扣骤然弹开，整副脱落在铁桌中央。',
        '面具后那个满鬓风霜的身影如释重负地起身，推开锈蚀铁门融入黎明冷雾——枪口下的漆黑契约随之燃作金灰，赢下终局的人，亦要承接对面那张冰冷铁椅。',
        '蒸汽阀门齐鸣致意，你拾起尚带余温的黄铜面具缓缓戴上——下一个推门签契的人，将在灯下遇见你。'
      ]
    },
    eternal_gear: {
      id: 'eternal_gear',
      index: '结局三',
      title: '《齿轮永契》',
      badge: '坠入名录',
      accent: '#e83d46',
      lines: [
        '起搏器的警报归于细长寂静，铁桌上的筹码被戴黑手套的手逐枚拨回暗槽。',
        '刻刀落下，你的代号静静添进铆钉桌沿的失约旧痕；最后一拍余温脉搏被收进暗箱，铸成驱动铁馆的一枚新齿轮齿。',
        '发条再度上弦，微暖的琥珀灯亮起——下一场虚实赌局，仍缺一位沉默的执枪者。'
      ]
    }
  };

  var ENDING_ORDER = ['safe_exit', 'brass_lord', 'eternal_gear'];

  /* 4-stage evolving psychological arc:
   * act1  : cold contempt toward another disposable debtor
   * act2  : grudging respect for player's nerve and math
   * act3  : human cracks revealing he once sat in your iron chair
   * final : fateful handover of the brass mask and iron chair
   */
  var DEALER_LINES = {
    load: {
      act1: [
        '「总数摆在明面，顺序藏进暗膛——连这点账都算不清，就早点认输。」',
        '「听清落膛的声响，记不住红蓝的人，活不过三发。」',
        '「转轮已锁死。拿你的脉搏下注吧。」',
        '「红壳要命，蓝壳续命。铁馆从不藏私，只看你敢不敢接。」'
      ],
      act2: [
        '「新的一膛。这次我倒想看看，你能推算出几步。」',
        '「总数已明，齿轮合拢——你的记性比上一批客人强得多。」',
        '「红与蓝重新洗牌，别让刚才的胜势冲昏了头。」',
        '「落膛已毕。算盘拨响了，轮到你拆招。」'
      ],
      act3: [
        '「……听这上膛声。当年我也曾坐你那张铁椅，数着红壳咽口水。」',
        '「又一轮装弹。记住，每多活一膛，门外的天就近一寸。」',
        '「红蓝落位。电闸就在手边，算错一发便再无回头路。」',
        '「转轮咬合的声音……我听了几百个夜晚，还是觉得冷。」'
      ],
      final: [
        '「二实二空，四发定局。这副面具戴久了，竟也想看看新主的手稳不稳。」',
        '「最后一次洗牌。赢的人坐这张椅，输的人留一笔刻痕。」',
        '「四颗铁壳，两生两死——来吧，替我合上这场漫长的赌约。」',
        '「暗膛锁死了。这一轮之后，铁馆只认一位执枪者。」'
      ]
    },
    think: {
      act1: [
        '「……不过是浅显的概率，用不着费神。」',
        '「让我替你称称这发铁壳的斤两。」',
        '「急什么？死局从来不怕等上一秒。」',
        '「齿轮转半圈，你的破绽便露出来了。」'
      ],
      act2: [
        '「概率正在收拢……你这一手逼得我得多算一步。」',
        '「沉默也是赌注的一部分。让我理清剩余的红蓝。」',
        '「有意思……你在赌我不敢赌的那一侧。」',
        '「齿轮咬合得有点快了，再核一遍余膛。」'
      ],
      act3: [
        '「……真像当年的自己，连沉默前的停顿都一模一样。」',
        '「电闸红灯亮着，这一齿绝不能拨偏。」',
        '「呼……面具里闷得发烫。让我算清这膛的重量。」',
        '「你把概率逼到了绝境，可我也还记得怎么破局。」'
      ],
      final: [
        '「四膛之间，一步天堂，一步铁齿……」',
        '「……让我最后再认真算一次，不负你签下的黑契。」',
        '「退弹与魔方都在桌面上。谁先眨眼，谁就交出名字。」',
        '「齿轮快到尽头了……这一手，定你我的归宿。」'
      ]
    },
    prism: [
      '「让我凑近听听它的心跳。」',
      '「棱镜不会说谎——这发的颜色，很有意思。」',
      '「铜镜一照，暗膛无所遁形。」',
      '「原来如此……这颗铁壳，正好合我心意。」'
    ],
    prismLive: [
      '「……面具里的发条忽然转紧了。这一发，我可不会客气。」',
      '「镜片映出一抹炽热——你的脉搏最好稳一点。」',
      '「呵……齿轮咬死了。正好省去推算的功夫。」'
    ],
    prismBlank: [
      '「……呼，蒸汽阀泄了半口冷气。倒不必急着把枪口转向你。」',
      '「镜光发冷……看来这一拍，规矩允许我多走一步。」',
      '「嗯？轻飘飘的一发……恰好合我的节奏。」'
    ],
    scramble: [
      '「把你的算盘拨散吧——转轮重洗，谁也别想偷步。」',
      '「棘轮咔嗒一响，刚才偷看的颜色全作废了。」',
      '「太笃定的赌客容易大意。重新洗过，再赌一回。」'
    ],
    siphon: [
      '「你盘里这件家伙太碍眼——铁馆暂代保管了。」',
      '「黄铜抓钩从不空手而归。多谢慷慨相赠。」',
      '「借你一件趁手道具，让你尝尝自己的算计。」'
    ],
    wagerSeal: [
      '「暗膛里敢押黑契？有胆色——失手我可连道具一并收走。」',
      '「火漆落印，加倍博弈。让我看看你是不是真不怕死。」',
      '「盲押黑契……铁馆最喜欢你这种赌命的疯子。」'
    ],
    wagerWin: [
      '「……竟让你在暗膛里押中了！金箱和道具都归你。」',
      '「好毒的直觉——黑契加码，这一局是我看走眼了。」'
    ],
    wagerLose: [
      '「哈哈，盲押反噬！筹码扣下，你这件补给也归铁馆了。」',
      '「黑契落空——多谢你的加码，让我白赚一件好家伙。」'
    ],
    chain: [
      '「别急着起身，下一拍仍归我执枪。」',
      '「黄铜锁链扣稳了——先请你旁观一轮。」',
      '「铁环落锁，你的手腕先歇上一息。」',
      '「桌上的规矩：锁链落地，便由我连落两子。」'
    ],
    saw: [
      '「锯短半寸，结果干脆得多。」',
      '「双倍口径上膛——接稳这一记。」',
      '「铁屑落地，这一发不再留情。」',
      '「既然要决高下，不如一次轰穿两格。」'
    ],
    eject: [
      '「先清掉一发多余的杂音。」',
      '「拉栓退壳，桌面概率重算。」',
      '「这发碍眼，替你先拨出暗膛。」',
      '「听清壳落铁桌的脆响——余弹更窄了。」'
    ],
    serum: [
      '「蒸汽未尽，心跳继续。」',
      '「补上一剂薄荷，陪你打到底。」',
      '「冰凉的药剂入脉……还能再撑几膛。」',
      '「起搏器尚通，我还没打算交出筹码。」'
    ],
    invert: [
      '「虚实颠倒，由我亲手改写。」',
      '「魔方转过半圈，红蓝就此易主。」',
      '「你以为算准了？可惜，暗膛刚刚翻面。」',
      '「生与死不过一念之转——魔方落定了。」'
    ],
    aimPlayer: {
      act1: [
        '「概率站在我这边，认命吧。」',
        '「枪口所指，便是替你写好的答案。」',
        '「这一发留给你——看看你的运气够不够还债。」',
        '「别躲，签过血契的椅子没有退路。」'
      ],
      act2: [
        '「这发红壳的胜算，我可不会白白放过。」',
        '「算清了你的余地——这一枪，正面接下。」',
        '「你逼我动了真格。枪口锁死了。」',
        '「筹码堆得够高了，该收一次利息。」'
      ],
      act3: [
        '「别怪枪口冷——当年坐在这里的人，也是这样瞄向我的。」',
        '「只要我还戴着这副面具，这一发就必须指向你。」',
        '「电闸之下没有仁慈。接住这发宿命吧。」',
        '「我听见你的脉搏了……跟我当年一样急。」'
      ],
      final: [
        '「若是实弹，你便留下；若是空响，我便退位。」',
        '「终局的枪口不偏不倚——接下这最后一问。」',
        '「黄铜面具的重量，由这一发替我们裁决。」',
        '「别闭眼。看清这一膛，谁才是铁馆的新主。」'
      ]
    },
    aimSelf: {
      act1: [
        '「空膛的赌约，我接下——教你看看什么是胆色。」',
        '「指己连动，权当给你上一课。」',
        '「蓝壳的概率更高，何必把回合白送给你。」',
        '「瞧好了，铁馆里从不缺敢把枪口转向自己的人。」'
      ],
      act2: [
        '「你敢指己，我自然也敢接这步险棋。」',
        '「空膛连动——看看今夜的齿轮偏爱哪一边。」',
        '「算得够深，才配把枪口抵住自己的面具。」',
        '「赌这一发是冰蓝，把回合牢牢攥在手里。」'
      ],
      act3: [
        '「……枪口抵在黄铜额心上，倒让我久违地觉得自己还活着。」',
        '「赌这发空响。反正这副铁壳，早就不怕再多道裂痕。」',
        '「指己一枪——若真走火，也算提前歇了发条。」',
        '「连动的机会，我绝不会拱手让给你。」'
      ],
      final: [
        '「一血断电，枪口向己……多痛快的赌法。」',
        '「若这发是空，胜机归我；若是实弹，铁椅归你。」',
        '「赌最后一次空膛连动——看看宿命站哪边。」',
        '「面具抵着枪管。来吧，听这一声脆响。」'
      ]
    },
    dealerHitPlayer: {
      act1: [
        '「清脆的回响。桌沿又离你的名字近了一步。」',
        '「算盘从未偏过半分——疼吗？」',
        '「一发入魂。现在知道血契的分量了？」',
        '「火光熄了，你的脉搏少了一格。」'
      ],
      act2: [
        '「算得不差，但这一膛仍是我的胜算。」',
        '「稳稳命中。你还能撑住几发？」',
        '「火药味浓起来了——这才像一场对赌。」',
        '「一记实打实的红壳，别松懈。」'
      ],
      act3: [
        '「……撑住。我见过太多人在这一枪后彻底散了神。」',
        '「实弹穿膛——当年那道疤，也是这么留下的。」',
        '「你还没倒下……果然比他们都硬气。」',
        '「再错一发，发条就要把你收进暗箱了。」'
      ],
      final: [
        '「……终局已定。你的脉搏，我替铁馆收下了。」',
        '「硝烟落定——铁椅终究还是留给了我。」',
        '「可惜了这双稳手……名录上会记住你的。」',
        '「黑契已成。安心歇下吧。」'
      ]
    },
    dealerMissPlayer: {
      act1: [
        '「……空响。你小子运气倒不赖。」',
        '「齿轮偶有误差，别得意得太早。」',
        '「躲过一劫？下发可没这么便宜。」',
        '「蓝壳救了你一命——暂时的。」'
      ],
      act2: [
        '「……居然是空弹。你的赌运确实棘手。」',
        '「击针落空。轮到你反击了，让我看看你的本事。」',
        '「差之毫厘……下一膛我不会再算漏。」',
        '「干脆的空响。好，行动权还给你。」'
      ],
      act3: [
        '「……空响。老天今夜好像真想放你出门。」',
        '「没打中。趁我现在漏了拍，抓住机会吧。」',
        '「冰蓝空壳……当年我逃出生天前，也听过这一声。」',
        '「你的命够硬。回合归你了。」'
      ],
      final: [
        '「……空响！这副面具的暗扣，竟真的在松动……」',
        '「绝处逢生——轮到你落子了，新主候选。」',
        '「连最后一膛都偏袒你吗……来吧，扣你的扳机。」',
        '「天命不在我这边了……出手吧。」'
      ]
    },
    dealerSelfBlank: {
      act1: [
        '「空膛。行动权还在我手里，学着点。」',
        '「如我所料——继续下一拍。」',
        '「一声脆响，筹码的天平更沉了。」',
        '「冰蓝空壳。你只能坐着看我连动。」'
      ],
      act2: [
        '「赌赢了这发空膛。回合仍归我。」',
        '「精准的空响——你的防线要吃紧了。」',
        '「齿轮站在我这边，继续。」',
        '「指己连动，节奏回到了我手里。」'
      ],
      act3: [
        '「……空响。这副旧齿轮，还没打算就此停摆。」',
        '「又躲过一发。呼吸稳住了，下一拍还是我的。」',
        '「听见了吗？那就是活人与死局擦肩的声音。」',
        '「空膛连动——我还坐得稳这张铁椅。」'
      ],
      final: [
        '「空膛！只要发条未断，这桌仍由我做主。」',
        '「连动到手——终局的天平倾斜了。」',
        '「死神擦过面具边沿……下一发，便指向你。」',
        '「赌中了空壳。黑契的天平倒向了我。」'
      ]
    },
    dealerSelfLive: {
      act1: [
        '「……啧，居然算错了一齿。」',
        '「好一记反噬——别以为这就够了。」',
        '「铁壳震得面具发麻……算你走运。」',
        '「一发误算罢了，下一轮双倍讨回来。」'
      ],
      act2: [
        '「……反噬！好久没让自己的算盘咬伤手了。」',
        '「外壳裂了一道——你把局势搅得够乱。」',
        '「啧，红壳就在暗处等着我……漂亮。」',
        '「这记自伤，算我低估了暗膛的脾气。」'
      ],
      act3: [
        '「……咳！火药呛进面具缝里了……真像那晚的痛感。」',
        '「自食红壳……连铁馆也在催我卸任吗？」',
        '「外壳冒烟了——好痛快的一记反噬。」',
        '「算错一齿，血债自偿……轮到你了。」'
      ],
      final: [
        '「……哈！竟是自己亲手扣开了面具的暗扣……」',
        '「好一发红壳……铁椅，归你了。」',
        '「发条终于松了……这一局，我输得心服。」',
        '「硝烟散了——去接管这间铁馆吧。」'
      ]
    },
    playerSelfBlank: {
      act1: [
        '「胆魄倒不小……保留你的回合。」',
        '「指己空响？有点意思，不像寻常愣头青。」',
        '「居然真敢对自己扣扳机——继续吧。」',
        '「这一步走得够狠。回合归你连动。」'
      ],
      act2: [
        '「漂亮的一步！算准空膛，把节奏抢了过去。」',
        '「指己连动——你已经摸透铁馆的呼吸了。」',
        '「好稳的指尖……这一回合，我只能看着你发挥。」',
        '「连着敢押自己，难怪你能坐到第二幕。」'
      ],
      act3: [
        '「……看见你指己连动的模样，我都快想起自己没戴面具前的名字了。」',
        '「稳得吓人。当年我也是靠这一手，活着走到终局的。」',
        '「冰蓝空响——继续吧，让我看看你能走多远。」',
        '「连电闸红灯都吓不退你的胆气……保留回合。」'
      ],
      final: [
        '「一血断电仍敢指己——你天生就该坐这张椅子！」',
        '「空响连动！整座铁馆的齿轮都在为你轰鸣！」',
        '「何等疯魔的胆魄……下一发，便来夺走我的面具吧！」',
        '「好一记孤注连动——你赢下了最关键的一拍！」'
      ]
    },
    playerHitDealer: {
      act1: [
        '「外壳擦伤罢了，齿轮照常运转。」',
        '「哼，蒙中一发，别把运气当成筹码。」',
        '「打得不偏不倚——看来得稍微认真点。」',
        '「这点口径，还震不动我的面具。」'
      ],
      act2: [
        '「准得刺骨……你确实把余弹算透了。」',
        '「黄铜胸甲凹了一块——好一记狠手。」',
        '「这一发我认了。你的推演比我预想得更利落。」',
        '「正中面门！看来今夜真遇上劲敌了。」'
      ],
      act3: [
        '「……这一枪真重。面具底下，久违地泛起铁锈般的温热。」',
        '「打得很准……再逼近两步，你就真能砸开这副牢笼了。」',
        '「齿轮发出悲鸣了——别停，继续出你的牌。」',
        '「好一发红壳！我倒真有点盼着你能赢到最后。」'
      ],
      final: [
        '「……暗扣弹开了。好干脆的一枪，新主。」',
        '「这一发终结了漫长的守夜……铁馆交给你了。」',
        '「精准，冷酷，毫不手软——这副面具正合你的尺寸。」',
        '「火光熄灭……终于轮到我离开这张铁椅了。」'
      ]
    },
    playerSelfLive: {
      act1: [
        '「呵……拿自己的命试探概率，愚蠢得可爱。」',
        '「替我省了一颗子弹——多谢馈赠。」',
        '「指己走火？血契可最偏爱这种自负的赌徒。」',
        '「响得多脆啊——下一回算清红蓝再抬枪口。」'
      ],
      act2: [
        '「……太贪心了。连动虽甜，反噬更毒。」',
        '「算盘差了一格，把红壳留给了自己。」',
        '「真可惜，本来是你占着上风——现在回合归我了。」',
        '「指己吃下实弹……这笔学费，铁馆笑纳了。」'
      ],
      act3: [
        '「……别这么急着赌命！那张铁椅我坐够了，不想你也留下。」',
        '「反噬得太狠了……稳住呼吸，别在红灯前崩盘。」',
        '「一念之差，枪火灼身——你的脉搏所剩无几了。」',
        '「连动赌输了……我只能按规矩接手这一轮。」'
      ],
      final: [
        '「……竟自己扣响了实弹。终局的黑契，终究吞没了你。」',
        '「可惜了这股狠劲……最后一步，还是偏了半寸。」',
        '「自断最后一格脉搏——桌沿会为你留最深的一道痕。」',
        '「黑契合拢。你的心跳，归铁馆了。」'
      ]
    },
    playerMissDealer: {
      act1: [
        '「空响。白白把回合交出来，真是慷慨。」',
        '「就这点准头？轮到我教你开枪了。」',
        '「冰蓝空壳——吓唬铁面具可没用。」',
        '「听见这声干响了吗？现在枪归我了。」'
      ],
      act2: [
        '「……空响。你刚才本该赌指己连动的。」',
        '「差一步就咬住我了——可惜是蓝壳，换我执枪。」',
        '「求稳反倒丢了先手，这局势可又翻回来了。」',
        '「空弹落空。多谢把行动权递回我手边。」'
      ],
      act3: [
        '「空响……你手稳，可暗膛偏偏跟你作对。」',
        '「蓝壳砸在面具上毫无波澜——小心，轮到我反击了。」',
        '「白白放过一发空弹……在断电局里，这可是致命的错步。」',
        '「击针干响。让我看看还能不能翻过这一局。」'
      ],
      final: [
        '「空响！一血终局交出枪权——你把命押进了我的掌心。」',
        '「蓝壳打空了……黑契的天平，瞬间倒回我这边。」',
        '「只差一发红壳就能掀翻我的面具……可惜，现在轮到我。」',
        '「干脆的一声空响——接下来，看我落锤吧。」'
      ]
    },
    deadwire: [
      '「电闸已断！起搏器彻底熔断——现在，一发定生死。」',
      '「红灯长鸣！强心针已成废铁，再中一发便归入名录。」',
      '「高压电闸炸开的那一刻，才算真正踏进铁馆深处。」',
      '「退路已经烧断——没有药剂，没有容错，唯剩一膛生死。」'
    ],
    finalDuel: [
      '「黑契已落印。二实二空，一血断电，退弹与魔方都在桌上——接下这终局四膛吧。」',
      '「四发暗膛，一格残脉。赢下这最后一膛，双倍筹码与铁馆的秘密都归你——来吧。」'
    ]
  };

  var lastPickedByKey = {};

  function pickLine(category, actTier) {
    var entry = DEALER_LINES[category];
    if (!entry) {
      return '';
    }
    var list = null;
    var cacheKey = category;
    if (Object.prototype.toString.call(entry) === '[object Array]') {
      list = entry;
    } else if (typeof entry === 'object') {
      var tier = actTier || 'act1';
      list = entry[tier] || entry.act1 || entry.act2 || entry.act3 || entry.final;
      cacheKey = category + ':' + tier;
    }
    if (!list || !list.length) {
      return '';
    }
    if (list.length === 1) {
      return list[0];
    }
    var lastIdx = typeof lastPickedByKey[cacheKey] === 'number' ? lastPickedByKey[cacheKey] : -1;
    var idx = Math.floor(Math.random() * list.length);
    if (idx === lastIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    }
    lastPickedByKey[cacheKey] = idx;
    return list[idx];
  }

  global.ChamberData = {
    ITEMS: ITEMS,
    ITEM_ORDER: ITEM_ORDER,
    ACTS: ACTS,
    PROLOGUE: PROLOGUE,
    ENDINGS: ENDINGS,
    ENDING_ORDER: ENDING_ORDER,
    DEALER_LINES: DEALER_LINES,
    pickLine: pickLine,
    loadSave: loadSave,
    saveProgress: saveProgress
  };
})(window);
