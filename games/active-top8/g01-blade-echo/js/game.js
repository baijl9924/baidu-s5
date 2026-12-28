(function (global) {
  'use strict';

  var LOGICAL_W = 450;
  var LOGICAL_H = 800;
  var FIXED_DT = 1 / 60;
  var STORAGE_KEY = 'blade_echo_save_v2';
  var ARENA_MIN_X = 34;
  var ARENA_MAX_X = LOGICAL_W - 34;
  var ARENA_MIN_Y = 96;
  var ARENA_MAX_Y = LOGICAL_H - 116;
  var SLOWMO_MAX_HOLD_SEC = 3.6;
  var SLOWMO_EXHAUST_CD = 0.85;
  var INPUT_BUFFER_MS = 140;
  var CLICK_LOCK_MS = 600;
  var DRAFT_CLICK_LOCK_MS = 160;
  var DRAFT_HELD_CLICK_LOCK_MS = 260;
  var DRAFT_SHEATH_DELAY_S = 0.35;
  var TRI_SEAL_PAD = 0.17;
  var TRI_SEAL_COOLDOWN_SEC = 1.6;

  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');

  // DOM 缓存
  var ui = {
    stageFrame: document.getElementById('stage-frame'),
    hudBar: document.getElementById('hud-bar'),
    hpPetals: document.getElementById('hp-petals'),
    dashOrbs: document.getElementById('dash-orbs'),
    chronosFill: document.getElementById('chronos-fill'),
    hudStage: document.getElementById('hud-stage'),
    hudScore: document.getElementById('hud-score'),
    activeSealsStrip: document.getElementById('active-seals-strip'),
    oathBadge: document.getElementById('oath-badge'),
    screenSealDraft: document.getElementById('screen-seal-draft'),
    sealDraftSub: document.getElementById('seal-draft-sub'),
    sealDraftCurrent: document.getElementById('seal-draft-current'),
    sealDraftList: document.getElementById('seal-draft-list'),
    screenOathDraft: document.getElementById('screen-oath-draft'),
    oathDraftSub: document.getElementById('oath-draft-sub'),
    oathDraftList: document.getElementById('oath-draft-list'),
    btnOathDecline: document.getElementById('btn-oath-decline'),
    titleSlashHint: document.getElementById('title-slash-hint'),
    drillPanel: document.getElementById('drill-panel'),
    drillSeal: document.getElementById('drill-seal'),
    drillStepTitle: document.getElementById('drill-step-title'),
    drillStepHint: document.getElementById('drill-step-hint'),
    drillProgLabel: document.getElementById('drill-prog-label'),
    drillPips: document.getElementById('drill-pips'),
    drillFeedbackTag: document.getElementById('drill-feedback-tag'),
    btnSkipDrill: document.getElementById('btn-skip-drill'),
    btnStartDrill: document.getElementById('btn-start-drill'),
    bossHud: document.getElementById('boss-hud'),
    bossTitleText: document.getElementById('boss-title-text'),
    bossBarFill: document.getElementById('boss-bar-fill'),
    bossBarGhost: document.getElementById('boss-bar-ghost'),
    comboBadge: document.getElementById('combo-badge'),
    surge: document.getElementById('surge'),
    surgeMeter: document.getElementById('surge-meter'),
    comboFuse: document.getElementById('combo-fuse'),
    comboNum: document.getElementById('combo-num'),
    banner: document.getElementById('chapter-banner'),
    bannerSeal: document.getElementById('banner-seal'),
    bannerTitle: document.getElementById('banner-title'),
    bannerHint: document.getElementById('banner-hint'),
    controlTip: document.getElementById('control-tip'),
    screenTitle: document.getElementById('screen-title'),
    screenPause: document.getElementById('screen-pause'),
    pauseSeal: document.getElementById('pause-seal'),
    pauseHeading: document.getElementById('pause-heading'),
    pauseSubtitle: document.getElementById('pause-subtitle'),
    audioSlidersBox: document.getElementById('audio-sliders-box'),
    optVolMusic: document.getElementById('opt-vol-music'),
    valVolMusic: document.getElementById('val-vol-music'),
    optVolSfx: document.getElementById('opt-vol-sfx'),
    valVolSfx: document.getElementById('val-vol-sfx'),
    optVolRain: document.getElementById('opt-vol-rain'),
    valVolRain: document.getElementById('val-vol-rain'),
    optDifficulty: document.getElementById('opt-difficulty'),
    descDifficulty: document.getElementById('desc-difficulty'),
    optHaptics: document.getElementById('opt-haptics'),
    btnResume: document.getElementById('btn-resume'),
    btnRestartStage: document.getElementById('btn-restart-stage'),
    btnBackTitle: document.getElementById('btn-back-title'),
    btnResetSave: document.getElementById('btn-reset-save'),
    screenCodex: document.getElementById('screen-codex'),
    codexProgress: document.getElementById('codex-progress'),
    screenResult: document.getElementById('screen-result'),
    resultModeTag: document.getElementById('result-mode-tag'),
    resExtra: document.getElementById('res-extra'),
    titleBest: document.getElementById('title-best-record'),
    codexList: document.getElementById('codex-chapter-list'),
    btnMute: document.getElementById('btn-mute'),
    btnTitleMute: document.getElementById('btn-title-mute'),
    btnTitleDiff: document.getElementById('btn-title-diff'),
    optSound: document.getElementById('opt-sound'),
    optReduceShake: document.getElementById('opt-reduce-shake'),
    optReduceFlash: document.getElementById('opt-reduce-flash'),
    resRank: document.getElementById('result-rank'),
    resHeading: document.getElementById('result-heading'),
    resStory: document.getElementById('result-story'),
    resScore: document.getElementById('res-score'),
    resCombo: document.getElementById('res-combo'),
    resParries: document.getElementById('res-parries'),
    btnResPrimary: document.getElementById('btn-result-primary')
  };

  var DIFF_CONFIGS = {
    gentle: {
      label: '清竹',
      maxHp: 3,
      pace: 0.85,
      arrowMult: 0.88,
      scoreMult: 0.9,
      desc: '3 瓣容错（推荐首战）· 节奏舒缓 · 0.9× 计分'
    },
    normal: {
      label: '墨刃',
      maxHp: 2,
      pace: 1.08,
      arrowMult: 1.05,
      scoreMult: 1.0,
      desc: '2 瓣险刃 · 精英反打 · 1.0× 计分'
    },
    shura: {
      label: '修罗',
      maxHp: 1,
      pace: 1.26,
      arrowMult: 1.20,
      scoreMult: 1.35,
      desc: '1 瓣一击必杀 · 极速围攻 · 1.35× 计分'
    }
  };

  var CHAPTER_META = [
    { accent: '#456a5a', tag: '竹径·步卒' },
    { accent: '#9e7436', tag: '竹梢·机弩' },
    { accent: '#b85a36', tag: '断崖·织痕' },
    { accent: '#b93228', tag: '回廊·铁伞' },
    { accent: '#3d5874', tag: '悬桥·暗刺' },
    { accent: '#6b3847', tag: '石阶·精锐' },
    { accent: '#1d222b', tag: '山巅·首领' }
  ];

  var saveData = {
    unlockedChapter: 1,
    bestStoryScore: 0,
    bestEndlessScore: 0,
    bestEndlessWave: 0,
    chapterRanks: {},
    muted: false,
    volMusic: 100,
    volSfx: 100,
    volRain: 100,
    difficulty: 'gentle',
    haptics: true,
    reduceShake: false,
    reduceFlash: false,
    ch1DrillDone: false
  };

  var INK_SEALS = [
    {
      id: 'hui',
      char: '回',
      name: '回刃印',
      school: '凝神流',
      roleTag: '慢镜高频',
      brief: '回神+45% · 减冷',
      deltas: ['回神 +45%', '弹反冷 -25%'],
      synergies: [
        { withId: 'zhe', note: '联动【惊蛰印】：雷环群破绽→瞬满慢镜' },
        { withId: 'chang', note: '联动【长锋印】：3.6s 破绽窗稳续慢镜' }
      ],
      compareNote: function () {
        return '对比当前：弹反冷 0.42s→0.31s · 破绽回神 55%→90%';
      },
      desc: '弹反与居合破绽斩额外回复 +45% 凝神慢镜，并缩短弹反冷却 25%'
    },
    {
      id: 'chang',
      char: '长',
      name: '长锋印',
      school: '居合流',
      roleTag: '手感拓宽',
      brief: '斩距+22% · 延破绽',
      deltas: ['斩距 +22%', '刀宽 +8px', '破绽 +1.2s'],
      synergies: [
        { withId: 'zhe', note: '联动【惊蛰印】：群体破绽延长至 3.6s' },
        { withId: 'xue', note: '联动【血墨印】：宽容破绽窗稳凑归瓣' },
        { withId: 'lian', note: '联动【双莲印】：长距更易交错织出墨莲' }
      ],
      compareNote: function () {
        return '对比当前：基础斩距 185→226px · 破绽 2.4s→3.6s';
      },
      desc: '划斩贯距 +22%、判定宽幅 +8px，「破绽」印记持续延长 +1.2 秒'
    },
    {
      id: 'xue',
      char: '血',
      name: '血墨印',
      school: '续航流',
      roleTag: '回血保命',
      brief: '三破绽斩 · 归瓣',
      deltas: ['3破绽斩 → +1瓣', '满血赠 2.5s 慢镜'],
      synergies: [
        { withId: 'zhe', note: '联动【惊蛰印】：一弹群破绽极速触发归瓣' },
        { withId: 'chang', note: '联动【长锋印】：3.6s 破绽窗稳收 3 次破绽斩' }
      ],
      compareNote: function () {
        var p = state && state.player;
        if (state && state.runDifficulty === 'shura') {
          return '对比当前：修罗 1 瓣档 · 每 3 次破绽斩赠 2.5s 无尽慢镜';
        }
        if (p && p.hp < p.maxHp) {
          return '对比当前：花瓣 ' + p.hp + '/' + p.maxHp + '（缺血）· 选此可稳定回瓣续命';
        }
        return '对比当前：当前满瓣 · 触发改赠 2.5s 无尽慢镜剑意';
      },
      desc: '每触发 3 次「居合破绽斩」回复 1 瓣花瓣（满血或修罗档改赠 2.5 秒无尽慢镜）'
    },
    {
      id: 'lian',
      char: '莲',
      name: '双莲印',
      school: '织痕流',
      roleTag: '爆发清场',
      brief: '三刀剑波 · 莲伤+1',
      deltas: ['每3刀金色剑波', '墨莲 +28px', '莲伤 +1'],
      synergies: [
        { withId: 'hong', note: '联动【孤鸿印】：空中连划极速叠满 3 刀剑波' },
        { withId: 'chang', note: '联动【长锋印】：贯距拉长更易交叉引爆双莲' }
      ],
      compareNote: function () {
        return '对比当前：墨莲爆伤 1 → 2 · 爆裂半径 74px → 102px';
      },
      desc: '每第 3 刀命中释出金色回响剑波，墨莲绽放范围 +28px 且伤害 +1'
    },
    {
      id: 'zhe',
      char: '蛰',
      name: '惊蛰印',
      school: '弹反流',
      roleTag: '群控破阵',
      brief: '弹反雷环 · 群破绽',
      deltas: ['弹反 165px 雷环', '群体烙破绽'],
      synergies: [
        { withId: 'xue', note: '联动【血墨印】：群破绽斩循环极速回瓣' },
        { withId: 'hui', note: '联动【回刃印】：短冷高频弹反不断起雷环' },
        { withId: 'chang', note: '联动【长锋印】：雷环群体破绽延至 3.6s' }
      ],
      compareNote: function () {
        return '对比当前：单目标反击 → 165px 雷墨环群破绽';
      },
      desc: '成功弹反迸发 165px 惊蛰雷墨环，震伤周围敌阵并悉数烙「破绽」印'
    },
    {
      id: 'hong',
      char: '鸿',
      name: '孤鸿印',
      school: '滞空流',
      roleTag: '空中连斩',
      brief: '滞空+45% · 斩伤+1',
      deltas: ['滞空 +45%', '空斩伤 +1', '5连 +80分'],
      synergies: [
        { withId: 'lian', note: '联动【双莲印】：滞空连斩频发金色剑波' },
        { withId: 'chang', note: '联动【长锋印】：高空远距连斩不断档' }
      ],
      compareNote: function () {
        return '对比当前：滞空 0.36s → 0.52s · 滞空斩伤 1 → 2';
      },
      desc: '空中命中续滞空 +45%，滞空斩杀伤害 +1 且连斩 ≥5 时额外 +80 分'
    }
  ];

  // 影刃刺客弹反窗单一真相源（视觉红圈、危险提示、红光判撞与弹反判定严格同步）
  var ASSASSIN_PARRY_WINDOW = 0.28;
  var ASSASSIN_PARRY_DIST = 88;

  // 墨印刀光视觉蜕变色盘（择印后立刻改变主角斩击、干笔飞白、刀锋残光与剑痕质感）
  var SEAL_BLADE_THEMES = {
    default: {
      outer: [26, 22, 18],
      filament: [26, 22, 18],
      mid: [212, 56, 40],
      core: [255, 253, 245],
      echo: [212, 56, 40],
      flash: '#d43828',
      fx: 'none'
    },
    lian: {
      // 赤莲朱焰
      outer: [128, 22, 16],
      filament: [255, 114, 54],
      mid: [242, 58, 34],
      core: [255, 246, 206],
      echo: [232, 64, 34],
      flash: '#ff4b2b',
      fx: 'flame'
    },
    zhe: {
      // 惊雷青电
      outer: [18, 48, 56],
      filament: [64, 212, 204],
      mid: [82, 232, 218],
      core: [242, 255, 254],
      echo: [46, 174, 168],
      flash: '#48d6cc',
      fx: 'lightning'
    },
    hong: {
      // 碎金孤月
      outer: [46, 36, 20],
      filament: [242, 198, 86],
      mid: [255, 224, 126],
      core: [255, 254, 242],
      echo: [218, 166, 54],
      flash: '#f5cb5c',
      fx: 'moon'
    },
    xue: {
      // 玄墨蚀影
      outer: [26, 12, 22],
      filament: [176, 26, 48],
      mid: [214, 36, 58],
      core: [255, 232, 238],
      echo: [164, 24, 44],
      flash: '#cc243a',
      fx: 'shadow'
    },
    chang: {
      // 青霜长虹
      outer: [22, 36, 48],
      filament: [94, 152, 182],
      mid: [132, 196, 222],
      core: [245, 252, 255],
      echo: [78, 134, 162],
      flash: '#7ec2de',
      fx: 'frost'
    },
    hui: {
      // 琥珀流光
      outer: [46, 30, 14],
      filament: [224, 148, 46],
      mid: [246, 192, 82],
      core: [255, 249, 226],
      echo: [208, 134, 34],
      flash: '#ebb446',
      fx: 'amber'
    }
  };

  // 双印共鸣朱印横批
  var SEAL_SYNERGY_BANNERS = {
    'hui+zhe': { title: '雷息归神 · 双印共鸣', sub: '惊蛰群破绽 · 回刃瞬满凝神' },
    'chang+zhe': { title: '惊雷破长空 · 双印共鸣', sub: '雷环群破绽延至 3.6 秒' },
    'xue+zhe': { title: '血雷镇魂 · 双印共鸣', sub: '一弹群破绽 · 血墨疾速归瓣' },
    'chang+xue': { title: '长锋饮血 · 双印共鸣', sub: '长距宽破绽 · 稳凑血墨归瓣' },
    'chang+lian': { title: '长虹织莲 · 双印共鸣', sub: '长锋交错 · 墨莲双倍盛放' },
    'chang+hui': { title: '回锋延神 · 双印共鸣', sub: '长破绽窗连续凝神慢镜' },
    'hong+lian': { title: '孤鸿绽双莲 · 双印共鸣', sub: '滞空连斩频发金色剑波' },
    'chang+hong': { title: '长空孤影 · 双印共鸣', sub: '高空远距穿阵不断档' }
  };

  function getSealBladeTheme() {
    if (!state || !state.activeSeals || state.activeSeals.length === 0) {
      return SEAL_BLADE_THEMES.default;
    }
    var latestId = state.activeSeals[state.activeSeals.length - 1];
    return SEAL_BLADE_THEMES[latestId] || SEAL_BLADE_THEMES.default;
  }

  function rgbaArr(rgb, alpha) {
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha.toFixed(2) + ')';
  }

  function triggerSealSynergyBanner(sealA, sealB, forceShow) {
    var nowMs = performance.now();
    if (!forceShow && nowMs - state.lastSynergyBannerMs < 5500) return;
    state.lastSynergyBannerMs = nowMs;
    var pair = [sealA, sealB].sort().join('+');
    var info = SEAL_SYNERGY_BANNERS[pair] || { title: '双印合鸣 · 剑意通玄', sub: '两仪相生 · 锋芒倍增' };
    state.synergyBanner = {
      title: info.title,
      sub: info.sub,
      life: 1.85,
      maxLife: 1.85
    };
    if (global.BladeAudio && typeof global.BladeAudio.playSealSynergy === 'function') {
      global.BladeAudio.playSealSynergy();
    }
  }

  function setCombatOverlayControlsVisible(visible) {
    if (ui.controlTip) ui.controlTip.classList.toggle('hidden', !visible);
  }

  function syncOathBadgeUI() {
    if (!ui.oathBadge) return;
    var oath = state.activeBloodOath;
    if (!oath || state.runType !== 'endless' || state.mode === 'title' || state.mode === 'result' || state.mode === 'oath_draft') {
      ui.oathBadge.classList.add('hidden');
      ui.oathBadge.innerHTML = '';
      return;
    }
    ui.oathBadge.innerHTML = '<span class="oath-badge-seal" aria-hidden="true">契</span><span>' + oath.badge + ' · ' + oath.short + '</span>';
    ui.oathBadge.classList.remove('hidden');
  }

  function getOathScoreMult(kind) {
    var oath = state.activeBloodOath;
    if (!oath || state.runType !== 'endless') return 1.0;
    if (kind === 'prop' && oath.propScoreMult) return oath.propScoreMult;
    if (kind === 'parry' && oath.parryScoreMult) return oath.parryScoreMult;
    if (kind === 'lotus' && oath.lotusScoreMult) return oath.lotusScoreMult;
    return oath.scoreMult || 1.0;
  }

  function getDiffConfig() {
    return DIFF_CONFIGS[saveData.difficulty] || DIFF_CONFIGS.gentle;
  }

  function getRunDiffConfig() {
    var key = (state && state.runDifficulty && DIFF_CONFIGS[state.runDifficulty])
      ? state.runDifficulty
      : saveData.difficulty;
    return DIFF_CONFIGS[key] || DIFF_CONFIGS.gentle;
  }

  function hasSeal(sealId) {
    return !!(state && state.activeSeals && state.activeSeals.indexOf(sealId) !== -1);
  }

  function getSealMeta(sealId) {
    for (var i = 0; i < INK_SEALS.length; i++) {
      if (INK_SEALS[i].id === sealId) return INK_SEALS[i];
    }
    return null;
  }

  function syncActiveSealsUI() {
    if (!ui.activeSealsStrip) return;
    if (!state || !state.activeSeals || state.activeSeals.length === 0 || state.mode === 'title' || state.mode === 'result') {
      ui.activeSealsStrip.classList.add('hidden');
      ui.activeSealsStrip.innerHTML = '';
      return;
    }
    var html = '';
    for (var i = 0; i < state.activeSeals.length; i++) {
      var meta = getSealMeta(state.activeSeals[i]);
      if (!meta) continue;
      html += '<span class="active-seal-badge" title="' + meta.name + ' · ' + meta.desc + '">' + meta.char + '</span>';
    }
    ui.activeSealsStrip.innerHTML = html;
    ui.activeSealsStrip.classList.remove('hidden');
  }

  function triggerHaptic(pattern) {
    if (!saveData.haptics) return;
    try {
      if (global.navigator && typeof global.navigator.vibrate === 'function') {
        global.navigator.vibrate(pattern);
      }
    } catch (e) {}
  }

  function playUiFoley(kind) {
    if (global.BladeAudio && typeof global.BladeAudio.playUiTap === 'function') {
      global.BladeAudio.playUiTap(kind);
    }
  }

  function syncAudioVolumes() {
    if (global.BladeAudio && global.BladeAudio.setVolumes) {
      global.BladeAudio.setVolumes({
        music: saveData.volMusic / 100,
        sfx: saveData.volSfx / 100,
        rain: saveData.volRain / 100
      });
    }
  }

  function syncSliderControl(inputEl, valEl, pct) {
    if (!inputEl || !valEl) return;
    inputEl.value = String(pct);
    inputEl.style.setProperty('--pct', pct + '%');
    valEl.textContent = pct + '%';
  }

  function syncSettingsUI() {
    syncSliderControl(ui.optVolMusic, ui.valVolMusic, saveData.volMusic);
    syncSliderControl(ui.optVolSfx, ui.valVolSfx, saveData.volSfx);
    syncSliderControl(ui.optVolRain, ui.valVolRain, saveData.volRain);
    if (ui.audioSlidersBox) {
      ui.audioSlidersBox.classList.toggle('is-muted', global.BladeAudio.muted);
    }
    if (ui.optDifficulty) {
      var btns = ui.optDifficulty.querySelectorAll('.ink-seg-btn');
      for (var i = 0; i < btns.length; i++) {
        var isSel = btns[i].getAttribute('data-diff') === saveData.difficulty;
        btns[i].classList.toggle('active', isSel);
        btns[i].setAttribute('aria-checked', isSel ? 'true' : 'false');
      }
    }
    if (ui.descDifficulty) ui.descDifficulty.textContent = getDiffConfig().desc;
    if (ui.btnTitleDiff) {
      var dCfg = getDiffConfig();
      ui.btnTitleDiff.textContent = dCfg.label + ' · ' + dCfg.maxHp + '瓣';
      ui.btnTitleDiff.classList.toggle('is-shura', saveData.difficulty === 'shura');
      ui.btnTitleDiff.classList.toggle('is-gentle', saveData.difficulty === 'gentle');
    }
    if (ui.optHaptics) ui.optHaptics.checked = saveData.haptics;
    ui.optReduceShake.checked = saveData.reduceShake;
    ui.optReduceFlash.checked = saveData.reduceFlash;
  }

  var isTouchPrimary = false;
  try {
    if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      saveData.reduceShake = true;
      saveData.reduceFlash = true;
    }
    if (global.matchMedia && global.matchMedia('(pointer: coarse)').matches) {
      isTouchPrimary = true;
    } else if (global.navigator && global.navigator.maxTouchPoints > 0 && global.innerWidth < 720) {
      isTouchPrimary = true;
    }
  } catch (e) {}

  function initControlTipText() {
    var rule1 = document.getElementById('rule-text-1');
    var rule3 = document.getElementById('rule-text-3');
    if (isTouchPrimary) {
      ui.controlTip.innerHTML = '<span>划屏斩敌</span><span class="tip-sep">·</span><span>下滑落台</span><span class="tip-sep">·</span><span>轻点弹反</span>';
      if (rule1) rule1.textContent = '划屏穿敌续滞空，劈灯碎坛清阵';
      if (rule3) rule3.textContent = '红光来袭轻点弹反，破绽追斩双伤';
    } else {
      ui.controlTip.innerHTML = '<span>划斩 / 方向+J出刀</span><span class="tip-sep">·</span><span>S/↓落台</span><span class="tip-sep">·</span><span>空格弹反</span>';
      if (rule1) rule1.textContent = '拖鼠划斩续滞空，劈灯碎坛清阵';
      if (rule3) rule3.textContent = '红光来袭空格弹反，破绽追斩双伤';
    }
  }

  function getSafeStorage() {
    try {
      var store = global.localStorage;
      return store && typeof store === 'object' ? store : null;
    } catch (e) {
      return null;
    }
  }

  function loadSave() {
    try {
      var store = getSafeStorage();
      var raw = (store && typeof store.getItem === 'function') ? store.getItem(STORAGE_KEY) : null;
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.unlockedChapter === 'number') saveData.unlockedChapter = Math.max(1, Math.min(7, parsed.unlockedChapter));
          if (typeof parsed.bestStoryScore === 'number') saveData.bestStoryScore = parsed.bestStoryScore;
          if (typeof parsed.bestEndlessScore === 'number') saveData.bestEndlessScore = parsed.bestEndlessScore;
          if (typeof parsed.bestEndlessWave === 'number') saveData.bestEndlessWave = parsed.bestEndlessWave;
          if (parsed.chapterRanks && typeof parsed.chapterRanks === 'object') saveData.chapterRanks = parsed.chapterRanks;
          saveData.muted = parsed.muted === true;
          if (typeof parsed.volMusic === 'number') saveData.volMusic = clamp(Math.round(parsed.volMusic), 0, 100);
          if (typeof parsed.volSfx === 'number') saveData.volSfx = clamp(Math.round(parsed.volSfx), 0, 100);
          if (typeof parsed.volRain === 'number') saveData.volRain = clamp(Math.round(parsed.volRain), 0, 100);
          if (typeof parsed.difficulty === 'string' && DIFF_CONFIGS[parsed.difficulty]) saveData.difficulty = parsed.difficulty;
          if (typeof parsed.haptics === 'boolean') saveData.haptics = parsed.haptics;
          if (typeof parsed.reduceShake === 'boolean') saveData.reduceShake = parsed.reduceShake;
          if (typeof parsed.reduceFlash === 'boolean') saveData.reduceFlash = parsed.reduceFlash;
          if (typeof parsed.ch1DrillDone === 'boolean') saveData.ch1DrillDone = parsed.ch1DrillDone;
        }
      }
    } catch (e) {}
    global.BladeAudio.setMuted(saveData.muted);
    syncAudioVolumes();
    syncSettingsUI();
    refreshTitleBest();
  }

  function persistSave() {
    try {
      var store = getSafeStorage();
      if (store && typeof store.setItem === 'function') {
        store.setItem(STORAGE_KEY, JSON.stringify(saveData));
      }
    } catch (e) {}
  }

  function refreshTitleBest() {
    if (saveData.bestStoryScore > 0 || saveData.bestEndlessScore > 0) {
      ui.titleBest.textContent = '剧情最高 ' + saveData.bestStoryScore + ' 分 · 无尽第 ' + saveData.bestEndlessWave + ' 波（' + saveData.bestEndlessScore + ' 分）';
    } else {
      ui.titleBest.textContent = '最高战绩：尚未出鞘';
    }
  }

  var state = {
    mode: 'title', // title | playing | paused | transition | result
    runType: 'story', // story | endless
    chapterIndex: 0,
    waveIndex: 0,
    endlessWave: 1,
    score: 0,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,
    parries: 0,
    deliberateParries: 0,
    kills: 0,
    echoKills: 0,
    lotusTriggers: 0,
    triSealCount: 0,
    iaiCleaves: 0,
    dashStrikeCounter: 0,
    runDifficulty: 'gentle',
    activeSeals: [],
    activeBloodOath: null,
    sealDraft: null,
    pendingSealDraft: null,
    sealDraftLockUntil: 0,
    oathDraft: null,
    pendingOathDraft: null,
    oathDraftLockUntil: 0,
    oathRoundIdx: 0,
    lastOathId: '',
    triSealCooldown: 0,
    triPreviewActive: false,
    bossPhaseSky: 0,
    bossPhaseSkyTarget: 0,
    bossInkLightnings: [],
    resultLockUntil: 0,
    lockTimers: [],
    shockwaveRings: [],
    triSealEffects: [],
    parryHalos: [],
    synergyBanner: null,
    lastSynergyBannerMs: 0,
    parryZoomTimer: 0,
    parryZoomDur: 0.08,
    parryZoomPeak: 1.06,
    titleSwipe: { active: false, pointerId: null, lastX: 0, lastY: 0, chain: 0, chainTimer: 0, bladePulse: 0, leafCuts: 0, hintDismissed: false, omenTriggered: false },
    titleTrail: [],
    titleOmen: null,
    titleGoldenLeaves: [],
    slicedLeaves: [],
    parryLastTriggerMs: 0,
    lastHurtMs: 0,
    lastDragEndMs: 0,
    lastKillHitstopMs: 0,
    lastParryHitstopMs: 0,
    perfectParryCount: 0,
    lightCutCount: 0,
    clashCount: 0,
    totalActions: 0,
    totalDamages: 0,
    checkpoint: null,
    surgeTime: 0, surgeMax: 4,
    firstArrowFired: false,
    firstArrowCue: false, cueTimer: 0,
    ch2CoachActive: false, ch2CoachArrow: null,
    drill: null,
    drillSkippedThisRun: false,
    slowMoHoldReal: 0,
    focusWarnedThisPress: false,
    keySlowMo: false,
    inputBuffer: [],
    finale: null, finalStrike: null, finishRank: '',
    pendingChapterSwap: null, bladeCut: null,
    revealVeil: 0, revealVeilMax: 0.30,
    chainPulse: 0, dashBatch: null,
    pressure: 0,
    chapterDamaged: false,
    realTime: 0,
    gameTime: 0,
    timeScale: 1.0,
    hitstopUntil: 0,
    trauma: 0,
    shakeTime: 0,
    flashAlpha: 0,
    flashColor: '#ffffff',
    flashInvertUntil: 0,
    flashTimestamps: [],
    camZoom: 1.0,
    camTargetZoom: 1.0,
    camLeadX: 0,
    camLeadY: 0,
    bannerTimer: 0,
    transitionTimer: 0,
    sunriseProgress: 0,
    pointerActive: false,
    pointerId: null,
    pointerDownAt: 0,
    dragMaxDist: 0,
    dragStartX: 0,
    dragStartY: 0,
    dragCurrX: 0,
    dragCurrY: 0,
    dragEntered: false,
    dragMoved: false,
    dragCanceled: false,
    holdSlowMo: false,
    aimAngle: -Math.PI / 2,
    aimLockedTarget: null,
    bufferedDash: null,
    bufferedParryUntil: 0,
    keys: {},
    platforms: [],
    props: [],
    propBlasts: [],
    slicedCorpses: [],
    cutGlints: [],
    endlessArenaId: '',
    enemies: [],
    pendingSpawns: [],
    waveReinforceQueue: [],
    endlessWeather: 'normal',
    weatherTimer: 0,
    comboTier: 0,
    combo100Triggered: false,
    combo100BannerTimer: 0,
    sheathBlades: [],
    bossDeathActor: null,
    projectiles: [],
    skyBlades: [],
    slashArcs: [],
    echoTrails: [],
    lotusNodes: [],
    lotusBursts: [],
    inkDecals: [],
    afterimages: [],
    particles: [],
    floatingTexts: [],
    bambooStalks: [],
    rainDrops: [],
    rainRipples: [],
    rippleTimer: 0,
    leaves: [],
    cloudBands: [],
    player: null
  };

  // ==================== 统一等比视口与宣纸离屏纹理缓存 ====================
  var view = {
    dpr: 1,
    rect: { left: 0, top: 0, width: LOGICAL_W, height: LOGICAL_H },
    targetW: LOGICAL_W,
    targetH: LOGICAL_H,
    scale: 1,
    ox: 0,
    oy: 0,
    minX: 0,
    maxX: LOGICAL_W,
    minY: 0,
    maxY: LOGICAL_H
  };

  // 低端 WebView 自适应 DPR 稳帧护栏（连续 20 帧耗时 > 36ms 且 DPR > 1.25 时自动平滑降档至 1.25）
  var perfGuard = {
    maxDprCap: 2.0,
    slowStreak: 0,
    downgraded: false
  };

  function syncCanvasMetrics() {
    var rect = canvas.getBoundingClientRect();
    if (!rect || rect.width < 1 || rect.height < 1) return;
    var dpr = Math.min(global.devicePixelRatio || 1, perfGuard.maxDprCap);
    var tw = Math.max(1, Math.round(rect.width * dpr));
    var th = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }
    var sc = Math.min(tw / LOGICAL_W, th / LOGICAL_H);
    var ox = (tw - LOGICAL_W * sc) * 0.5;
    var oy = (th - LOGICAL_H * sc) * 0.5;
    // 短竖屏把底层平台抬到底部安全区之上，输入与绘制共用同一偏移。
    if (rect.height > rect.width && rect.width < 680) {
      var excess = oy + 680 * sc - (th - 96 * dpr);
      oy -= clamp(excess, 0, 90 * sc);
    }
    view.dpr = dpr;
    view.rect = rect;
    view.targetW = tw;
    view.targetH = th;
    var prevMinX = view.minX;
    var prevMaxX = view.maxX;
    view.scale = sc;
    view.ox = ox;
    view.oy = oy;
    view.minX = -ox / sc;
    view.maxX = LOGICAL_W + ox / sc;
    view.minY = -oy / sc;
    view.maxY = (th - oy) / sc;
    if (state.rainDrops.length > 0 && (Math.abs(prevMinX - view.minX) > 10 || Math.abs(prevMaxX - view.maxX) > 10)) {
      syncWeatherBounds(prevMinX, prevMaxX);
    }
    if (state.mode === 'paused') render();
  }

  function syncWeatherBounds(prevMinX, prevMaxX) {
    var oldMin = Math.min(-60, prevMinX - 40);
    var oldMax = Math.max(LOGICAL_W + 60, prevMaxX + 40);
    var oldSpan = Math.max(1, oldMax - oldMin);
    var newMin = Math.min(-60, view.minX - 40);
    var newMax = Math.max(LOGICAL_W + 60, view.maxX + 40);
    var newSpan = Math.max(1, newMax - newMin);
    var isWide = newSpan > LOGICAL_W + 240;

    for (var cb = 0; cb < state.cloudBands.length; cb++) {
      var fracC = clamp((state.cloudBands[cb].x - oldMin) / oldSpan, 0, 1);
      state.cloudBands[cb].x = newMin + fracC * newSpan;
    }
    var targetRain = isWide ? 84 : 60;
    for (var r = 0; r < state.rainDrops.length; r++) {
      var fracR = clamp((state.rainDrops[r].x - oldMin) / oldSpan, 0, 1);
      state.rainDrops[r].x = newMin + fracR * (newSpan + 80);
    }
    while (state.rainDrops.length < targetRain) {
      state.rainDrops.push({
        x: newMin + Math.random() * (newSpan + 80),
        y: Math.random() * (LOGICAL_H + 140) - 70,
        len: 14 + Math.random() * 20,
        speed: 520 + Math.random() * 280
      });
    }
    if (state.rainDrops.length > targetRain) {
      state.rainDrops.length = targetRain;
    }

    var targetLeaves = isWide ? 24 : 18;
    for (var l = 0; l < state.leaves.length; l++) {
      var fracL = clamp((state.leaves[l].x - oldMin) / oldSpan, 0, 1);
      state.leaves[l].x = newMin + fracL * newSpan;
    }
    while (state.leaves.length < targetLeaves) {
      state.leaves.push({
        x: newMin + Math.random() * newSpan,
        y: Math.random() * LOGICAL_H,
        vx: -25 - Math.random() * 35,
        vy: 18 + Math.random() * 28,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 3,
        size: 7.5 + Math.random() * 6.5
      });
    }
    if (state.leaves.length > targetLeaves) {
      state.leaves.length = targetLeaves;
    }
  }

  var paperPattern = null;
  function createPaperTexture() {
    try {
      var pc = document.createElement('canvas');
      pc.width = 256;
      pc.height = 256;
      var pctx = pc.getContext('2d');
      // 宣纸无缝平铺纹理：跨边界 3x3 镜像包裹绘制，彻底消除天空接缝
      for (var m = 0; m < 12; m++) {
        var mx = (m * 73 + 21) % 256;
        var my = (m * 137 + 33) % 256;
        var mr = 28 + (m % 4) * 14;
        for (var wx = -256; wx <= 256; wx += 256) {
          for (var wy = -256; wy <= 256; wy += 256) {
            if (mx + wx + mr < 0 || mx + wx - mr > 256 || my + wy + mr < 0 || my + wy - mr > 256) continue;
            var mg = pctx.createRadialGradient(mx + wx, my + wy, 2, mx + wx, my + wy, mr);
            mg.addColorStop(0, m % 2 === 0 ? 'rgba(138, 114, 82, 0.042)' : 'rgba(255, 250, 238, 0.052)');
            mg.addColorStop(1, 'rgba(138, 114, 82, 0)');
            pctx.fillStyle = mg;
            pctx.beginPath();
            pctx.arc(mx + wx, my + wy, mr, 0, Math.PI * 2);
            pctx.fill();
          }
        }
      }
      var seed = 1337;
      function rand() {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      }
      pctx.lineCap = 'round';
      for (var f = 0; f < 360; f++) {
        var fx = rand() * 256;
        var fy = rand() * 256;
        var flen = 5 + rand() * 14;
        var fang = (rand() < 0.72 ? (rand() - 0.5) * 0.35 : Math.PI * 0.5 + (rand() - 0.5) * 0.5);
        var cpx = Math.cos(fang) * flen * 0.5 + (rand() - 0.5) * 2.4;
        var cpy = Math.sin(fang) * flen * 0.5 + (rand() - 0.5) * 2.4;
        var ex = Math.cos(fang) * flen;
        var ey = Math.sin(fang) * flen;
        pctx.strokeStyle = rand() < 0.65
          ? 'rgba(116, 92, 64, ' + (0.032 + rand() * 0.036).toFixed(3) + ')'
          : 'rgba(255, 251, 242, ' + (0.044 + rand() * 0.044).toFixed(3) + ')';
        pctx.lineWidth = 0.55 + rand() * 0.65;
        for (var ox = -256; ox <= 256; ox += 256) {
          for (var oy = -256; oy <= 256; oy += 256) {
            var sx0 = fx + ox;
            var sy0 = fy + oy;
            if (sx0 < -20 || sx0 > 276 || sy0 < -20 || sy0 > 276) continue;
            pctx.beginPath();
            pctx.moveTo(sx0, sy0);
            pctx.quadraticCurveTo(sx0 + cpx, sy0 + cpy, sx0 + ex, sy0 + ey);
            pctx.stroke();
          }
        }
      }
      for (var d = 0; d < 180; d++) {
        pctx.fillStyle = rand() < 0.75 ? 'rgba(90, 72, 50, 0.06)' : 'rgba(176, 64, 46, 0.035)';
        pctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 1.4, 1 + rand() * 1.2);
      }
      paperPattern = ctx.createPattern(pc, 'repeat');
    } catch (e) {
      paperPattern = null;
    }
  }

  // ==================== 离屏预烘焙精灵（云团 / 暖灯晕 / 慢镜与危机暗角，0 逐帧渐变分配） ====================
  var fxSprites = {
    clouds: [],
    lanternGlow: null,
    fireGlow: null,
    slowMoVig: null,
    perilVig: null,
    bloodwindVig: null,
    surgeVig: null,
    bloodMoonSky: null,
    bloodMoonGlow: null,
    arrowGoldGrad: null,
    arrowRedGrad: null
  };

  function makeGlowSprite(size, stops) {
    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    var gctx = c.getContext('2d');
    var r = size * 0.5;
    var gr = gctx.createRadialGradient(r, r, r * 0.08, r, r, r);
    for (var i = 0; i < stops.length; i++) {
      gr.addColorStop(stops[i][0], stops[i][1]);
    }
    gctx.fillStyle = gr;
    gctx.fillRect(0, 0, size, size);
    return c;
  }

  function makeVignetteSprite(innerR, outerCol) {
    var c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    var vctx = c.getContext('2d');
    var gr = vctx.createRadialGradient(80, 80, innerR, 80, 80, 96);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, outerCol);
    vctx.fillStyle = gr;
    vctx.fillRect(0, 0, 160, 160);
    return c;
  }

  function createFxSprites() {
    try {
      // 3 组离屏烘焙 3 团交错羽化云带精灵（彻底消除每帧 9 次 createRadialGradient）
      fxSprites.clouds = [];
      var cloudSpecs = [
        { w: 140, h: 40 },
        { w: 152, h: 44 },
        { w: 172, h: 52 }
      ];
      for (var ci = 0; ci < cloudSpecs.length; ci++) {
        var sp = cloudSpecs[ci];
        var cc = document.createElement('canvas');
        cc.width = sp.w;
        cc.height = sp.h;
        var cctx = cc.getContext('2d');
        var cx = sp.w * 0.5;
        var cy = sp.h * 0.5;
        var puffs = [
          { ox: -sp.w * 0.19, oy: 2, rx: sp.w * 0.30, ry: sp.h * 0.36, a: 0.72 },
          { ox: 0, oy: -2, rx: sp.w * 0.36, ry: sp.h * 0.44, a: 0.94 },
          { ox: sp.w * 0.21, oy: 3, rx: sp.w * 0.27, ry: sp.h * 0.34, a: 0.68 }
        ];
        for (var pf = 0; pf < puffs.length; pf++) {
          var pu = puffs[pf];
          cctx.save();
          cctx.translate(cx + pu.ox, cy + pu.oy);
          cctx.scale(1, pu.ry / pu.rx);
          var cg = cctx.createRadialGradient(0, 0, 2, 0, 0, pu.rx);
          cg.addColorStop(0, 'rgba(248, 242, 230, ' + pu.a.toFixed(2) + ')');
          cg.addColorStop(0.62, 'rgba(248, 242, 230, ' + (pu.a * 0.38).toFixed(2) + ')');
          cg.addColorStop(1, 'rgba(248, 242, 230, 0)');
          cctx.fillStyle = cg;
          cctx.beginPath();
          cctx.arc(0, 0, pu.rx, 0, Math.PI * 2);
          cctx.fill();
          cctx.restore();
        }
        fxSprites.clouds.push(cc);
      }

      fxSprites.lanternGlow = makeGlowSprite(64, [
        [0, 'rgba(255, 206, 102, 0.50)'],
        [0.5, 'rgba(232, 152, 52, 0.18)'],
        [1, 'rgba(232, 152, 52, 0)']
      ]);
      fxSprites.fireGlow = makeGlowSprite(84, [
        [0, 'rgba(255, 214, 118, 0.72)'],
        [0.42, 'rgba(224, 68, 42, 0.34)'],
        [0.78, 'rgba(212, 56, 40, 0.08)'],
        [1, 'rgba(212, 56, 40, 0)']
      ]);
      fxSprites.slowMoVig = makeVignetteSprite(28, 'rgba(22, 26, 33, 0.44)');
      fxSprites.perilVig = makeVignetteSprite(36, 'rgba(166, 37, 25, 1)');
      fxSprites.bloodwindVig = makeVignetteSprite(34, 'rgba(148, 28, 20, 0.22)');
      fxSprites.surgeVig = makeVignetteSprite(36, 'rgba(214, 152, 36, 0.18)');

      // 第七折 Boss 转阶绯红血月天际离屏渐变（0 逐帧渐变分配）
      var bSky = document.createElement('canvas');
      bSky.width = 16;
      bSky.height = 160;
      var bsCtx = bSky.getContext('2d');
      var bsG = bsCtx.createLinearGradient(0, 0, 0, 160);
      bsG.addColorStop(0, 'rgba(138, 20, 16, 0.36)');
      bsG.addColorStop(0.38, 'rgba(166, 30, 24, 0.22)');
      bsG.addColorStop(0.75, 'rgba(92, 18, 20, 0.10)');
      bsG.addColorStop(1, 'rgba(22, 14, 18, 0.04)');
      bsCtx.fillStyle = bsG;
      bsCtx.fillRect(0, 0, 16, 160);
      fxSprites.bloodMoonSky = bSky;

      fxSprites.bloodMoonGlow = makeGlowSprite(160, [
        [0, 'rgba(216, 34, 24, 0.56)'],
        [0.34, 'rgba(182, 26, 20, 0.34)'],
        [0.68, 'rgba(128, 18, 18, 0.12)'],
        [1, 'rgba(128, 18, 18, 0)']
      ]);

      // 预创建飞矢尾迹渐变（消除弹幕波每帧渐变对象分配）
      var ag = ctx.createLinearGradient(-34, 0, 10, 0);
      ag.addColorStop(0, 'rgba(214, 152, 36, 0)');
      ag.addColorStop(1, 'rgba(214, 152, 36, 0.95)');
      fxSprites.arrowGoldGrad = ag;

      var ar = ctx.createLinearGradient(-34, 0, 10, 0);
      ar.addColorStop(0, 'rgba(212, 56, 40, 0)');
      ar.addColorStop(1, 'rgba(212, 56, 40, 0.95)');
      fxSprites.arrowRedGrad = ar;
    } catch (e) {}
  }

  function initEnvironment() {
    var minX = Math.min(-60, view.minX - 40);
    var maxX = Math.max(LOGICAL_W + 60, view.maxX + 40);
    var spanW = maxX - minX;
    var isWide = spanW > LOGICAL_W + 240;

    state.cloudBands = [
      { x: minX + spanW * 0.16, y: 205, w: 235, h: 66, speed: 6.2, alpha: 0.24, spriteIdx: 0 },
      { x: minX + spanW * 0.68, y: 318, w: 265, h: 76, speed: -4.6, alpha: 0.19, spriteIdx: 1 },
      { x: minX + spanW * 0.42, y: 505, w: 320, h: 92, speed: 5.0, alpha: 0.28, spriteIdx: 2 }
    ];
    state.rainDrops = [];
    var rainCount = isWide ? 84 : 60;
    for (var r = 0; r < rainCount; r++) {
      state.rainDrops.push({
        x: minX + Math.random() * (spanW + 80),
        y: Math.random() * (LOGICAL_H + 140) - 70,
        len: 14 + Math.random() * 20,
        speed: 520 + Math.random() * 280
      });
    }
    state.leaves = [];
    var leafCount = isWide ? 24 : 18;
    for (var l = 0; l < leafCount; l++) {
      state.leaves.push({
        x: minX + Math.random() * spanW,
        y: Math.random() * LOGICAL_H,
        vx: -25 - Math.random() * 35,
        vy: 18 + Math.random() * 28,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 3,
        size: 7.5 + Math.random() * 6.5
      });
    }
  }

  function createPlayer(x, y) {
    // 严格锁定本局开局难度对应的花瓣上限，杜绝局中切档引发修罗混血！
    var maxHp = getRunDiffConfig().maxHp;
    var sx = clamp(x, ARENA_MIN_X, ARENA_MAX_X);
    var sy = clamp(y, ARENA_MIN_Y, ARENA_MAX_Y);
    var initGrounded = false;
    for (var i = 0; i < state.platforms.length; i++) {
      var pl = state.platforms[i];
      if (sx >= pl.x - 10 && sx <= pl.x + pl.w + 10 && Math.abs((sy + 16) - pl.y) <= 4) {
        initGrounded = true;
        break;
      }
    }
    return {
      x: sx, y: sy, vx: 0, vy: 0, r: 16, facing: 1,
      hp: maxHp, maxHp: maxHp,
      charges: 2, maxCharges: 2, chargeRegenTimer: 0,
      focus: 1.0,
      focusCooldown: 0,
      dashAnim: null,
      grounded: initGrounded, coyoteTimer: 0, hangTimer: 0,
      dropThroughTimer: 0, dropThroughY: 0,
      spawnShieldTimer: 0,
      dashCooldown: 0, invulnTimer: 0, parryTimer: 0, parryCooldown: 0,
      perfectParryFlash: 0, bladeFlashTimer: 0,
      hurtFlash: 0, scaleX: 1, scaleY: 1, sashPoints: []
    };
  }

  function grantSpawnShield(durationSec) {
    var p = state.player;
    if (!p) return;
    var dur = typeof durationSec === 'number' ? durationSec : 1.3;
    p.spawnShieldTimer = Math.max(p.spawnShieldTimer || 0, dur);
  }

  function getLowestPlatformY() {
    var maxY = 0;
    for (var i = 0; i < state.platforms.length; i++) {
      if (state.platforms[i].y > maxY) maxY = state.platforms[i].y;
    }
    return maxY || 650;
  }

  function getStandingUpperPlatform(p) {
    if (!p) return null;
    var lowestY = getLowestPlatformY();
    var footY = p.y + p.r;
    for (var i = 0; i < state.platforms.length; i++) {
      var pl = state.platforms[i];
      if (pl.y >= lowestY - 12) continue;
      if (p.x >= pl.x - 12 && p.x <= pl.x + pl.w + 12 && Math.abs(footY - pl.y) <= 10) {
        return pl;
      }
    }
    return null;
  }

  function triggerPlatformDrop(p) {
    if (!p || state.mode !== 'playing' || p.dashAnim) return false;
    var pl = getStandingUpperPlatform(p);
    if (!pl) return false;
    dismissBannerEarly();
    noteActionUsed();
    p.dropThroughY = pl.y;
    p.dropThroughTimer = 0.28;
    p.grounded = false;
    p.coyoteTimer = 0;
    p.hangTimer = 0;
    p.y = clamp(pl.y - p.r + 5, ARENA_MIN_Y, ARENA_MAX_Y);
    p.vy = Math.max(p.vy, 320);
    p.scaleX = 0.84;
    p.scaleY = 1.24;
    spawnParticles(p.x, pl.y + 2, 10, '#2a3038', 35, 115, 2, 4.5, 120, Math.PI * 0.5, 1.0);
    if (global.BladeAudio && typeof global.BladeAudio.playMistStep === 'function') {
      global.BladeAudio.playMistStep();
    }
    return true;
  }

  function getEnemyXBounds(en) {
    var margin = en.type === 'boss' ? 56 : (en.type === 'sorcerer' ? 48 : (en.type === 'umbrella' ? 42 : ARENA_MIN_X));
    var minX = margin;
    var maxX = LOGICAL_W - margin;
    if (en.type !== 'boss' && en.type !== 'sorcerer' && en.homePlat) {
      minX = Math.max(minX, en.homePlat.x + 20);
      maxX = Math.min(maxX, en.homePlat.x + en.homePlat.w - 20);
      if (minX > maxX) {
        var mid = clamp(en.homePlat.x + en.homePlat.w * 0.5, margin, LOGICAL_W - margin);
        minX = maxX = mid;
      }
    }
    return { minX: minX, maxX: maxX, margin: margin };
  }

  function relocateEnemyInArena(en) {
    var p = state.player;
    var margin = en.type === 'boss' ? 56 : (en.type === 'sorcerer' ? 48 : (en.type === 'umbrella' ? 42 : ARENA_MIN_X));
    spawnParticles(clamp(en.x, 12, LOGICAL_W - 12), clamp(en.y, 80, LOGICAL_H - 90), 14, '#161a21', 40, 140, 2, 5.5, 65);
    if (en.type === 'boss') {
      en.x = clamp(en.bossAnchorX || 225, 64, LOGICAL_W - 64);
      en.y = clamp(en.bossAnchorY || 250, 145, LOGICAL_H - 180);
      en.vx = 0;
      en.vy = 0;
      en.offEdgeTimer = 0;
      spawnParticles(en.x, en.y, 14, '#d43828', 40, 140, 2, 5, 65);
      return;
    }
    if (en.type === 'sorcerer') {
      var sideS = (p && p.x > LOGICAL_W * 0.5) ? 112 : 338;
      en.x = clamp(sideS, 64, LOGICAL_W - 64);
      en.floatBaseY = clamp(en.floatBaseY || 248, 175, 360);
      en.y = en.floatBaseY;
      en.vx = 0;
      en.vy = 0;
      en.offEdgeTimer = 0;
      spawnParticles(en.x, en.y, 14, '#b82c20', 40, 140, 2, 5, 65);
      return;
    }
    var bestPl = state.platforms[0];
    if (p && state.platforms.length > 0) {
      var bestScore = Infinity;
      for (var i = 0; i < state.platforms.length; i++) {
        var cand = state.platforms[i];
        var sc = Math.abs((cand.y - 18) - p.y) + (cand.w < 120 ? 35 : 0);
        if (sc < bestScore) {
          bestScore = sc;
          bestPl = cand;
        }
      }
    }
    if (!bestPl) return;
    var safeMin = Math.max(margin + 12, bestPl.x + 24);
    var safeMax = Math.min(LOGICAL_W - margin - 12, bestPl.x + bestPl.w - 24);
    if (safeMin > safeMax) {
      safeMin = safeMax = clamp(bestPl.x + bestPl.w * 0.5, margin, LOGICAL_W - margin);
    }
    var targetX = (safeMin + safeMax) * 0.5;
    if (p) {
      var awaySide = p.x >= (safeMin + safeMax) * 0.5 ? -1 : 1;
      targetX = clamp(p.x + awaySide * 108, safeMin, safeMax);
      if (Math.abs(targetX - p.x) < 64) {
        targetX = Math.abs(safeMin - p.x) >= Math.abs(safeMax - p.x) ? safeMin : safeMax;
      }
    }
    en.x = clamp(targetX, safeMin, safeMax);
    en.y = clamp(bestPl.y - 18, ARENA_MIN_Y, ARENA_MAX_Y);
    en.vx = 0;
    en.vy = 0;
    en.grounded = true;
    en.homePlat = bestPl;
    en.aiState = 'idle';
    en.aiTimer = Math.max(en.aiTimer || 0, 0.65);
    en.offEdgeTimer = 0;
    spawnParticles(en.x, en.y, 14, '#2a3038', 40, 140, 2, 5.5, 65);
  }

  function isPlayerAirborne(p) {
    if (!p || p.grounded) return false;
    if (p.vy < -120) return true;
    var footY = p.y + p.r;
    for (var i = 0; i < state.platforms.length; i++) {
      var pl = state.platforms[i];
      if (p.x >= pl.x - 10 && p.x <= pl.x + pl.w + 10) {
        var gap = pl.y - footY;
        if (gap >= -6 && gap < 14) return false;
      }
    }
    return true;
  }

  function findSupportPlatform(x, y) {
    var best = null;
    var bestDist = Infinity;
    for (var i = 0; i < state.platforms.length; i++) {
      var pl = state.platforms[i];
      if (x >= pl.x - 16 && x <= pl.x + pl.w + 16) {
        var dy = pl.y - (y + 18);
        if (dy >= -24 && dy < bestDist) {
          bestDist = dy;
          best = pl;
        }
      }
    }
    return best;
  }

  function createEnemy(def) {
    var diff = getRunDiffConfig();
    var reaction = ((0.18 + Math.random() * 0.24) * (1 - state.pressure)) / diff.pace;
    if (state.runType === 'story' && state.chapterIndex === 0) {
      reaction = (state.waveIndex === 0 ? (0.85 + Math.random() * 0.30) : (0.62 + Math.random() * 0.26)) / Math.min(diff.pace, 1.05);
    } else if (state.runType === 'story' && state.chapterIndex === 1) {
      if (state.waveIndex === 0) {
        if (def.type === 'archer') {
          // 第二折首波：首名弓手延迟 1.05s 射出教学首箭，次名弓手错峰 2.85s，杜绝开场秒杀
          reaction = (def.x < 225 ? 1.05 : 2.85) / Math.min(diff.pace, 1.05);
        } else {
          reaction = (1.80 + Math.random() * 0.35) / Math.min(diff.pace, 1.05);
        }
      } else if (def.type === 'archer') {
        reaction = (def.x < 225 ? 1.15 : 2.05) / diff.pace;
      }
    } else if (state.runType === 'endless' && state.endlessWave === 1) {
      // 无尽首波开局容错：预留约 1.5s 出手缓冲等待首波题签落定，杜绝 0.9s 抢手冷箭
      reaction = (1.50 + Math.random() * 0.28) * diff.pace;
    }
    // 任意波次弓手与咒师均保证开场延迟，配合 1.3s 入场墨盾彻底杜绝出生秒杀
    if (def.type === 'archer') {
      reaction = Math.max(reaction, 1.02);
    } else if (def.type === 'sorcerer') {
      reaction = Math.max(reaction + 0.35, 1.18);
    }
    var marginX = def.type === 'boss' ? 56 : (def.type === 'sorcerer' ? 48 : (def.type === 'umbrella' ? 42 : ARENA_MIN_X));
    var spawnX = clamp(def.x, marginX, LOGICAL_W - marginX);
    var spawnY = def.type === 'sorcerer'
      ? clamp(def.y, ARENA_MIN_Y + 42, ARENA_MAX_Y - 120)
      : clamp(def.y, ARENA_MIN_Y, ARENA_MAX_Y);
    var homePlat = null;
    if (def.type !== 'boss' && def.type !== 'sorcerer') {
      homePlat = findSupportPlatform(spawnX, spawnY);
      if (homePlat) {
        var minPx = Math.max(marginX, homePlat.x + 20);
        var maxPx = Math.min(LOGICAL_W - marginX, homePlat.x + homePlat.w - 20);
        spawnX = minPx <= maxPx ? clamp(spawnX, minPx, maxPx) : clamp(homePlat.x + homePlat.w * 0.5, marginX, LOGICAL_W - marginX);
        spawnY = clamp(homePlat.y - 18, ARENA_MIN_Y, ARENA_MAX_Y);
      }
    }

    var eHp = typeof def.hpOverride === 'number'
      ? def.hpOverride
      : (def.type === 'boss' ? 16 : (def.type === 'umbrella' ? 3 : ((def.type === 'assassin' || def.type === 'sorcerer') ? 2 : 1)));
    return {
      id: Math.random(),
      type: def.type,
      bossVariant: def.bossVariant || 'story',
      x: spawnX, y: spawnY, vx: 0, vy: 0,
      r: def.type === 'boss' ? 32 : (def.type === 'umbrella' ? 21 : (def.type === 'sorcerer' ? 19 : 18)),
      hp: eHp,
      maxHp: eHp,
      facing: spawnX > LOGICAL_W * 0.5 ? -1 : 1,
      turnDelay: 0,
      aiState: 'idle',
      aiTimer: def.type === 'boss' ? (0.30 / diff.pace) : reaction,
      telegraphTimer: 0,
      telegraphMax: 0,
      aimAngle: 0,
      stunTimer: 0,
      flawTimer: 0,
      stunDmgTaken: 0,
      shieldIntact: def.type === 'umbrella' || def.type === 'boss',
      armorHits: def.type === 'boss' ? 1 : 1,
      maxArmorHits: def.type === 'boss' ? 1 : 1,
      hurtFlash: 0,
      scaleX: 1, scaleY: 1,
      grounded: def.type !== 'boss' && def.type !== 'sorcerer',
      floatBaseY: spawnY,
      driftPhase: Math.random() * Math.PI * 2,
      sorcererSummoned: false,
      homePlat: homePlat,
      offEdgeTimer: 0,
      bossPhase: 1,
      lastPhaseTriggered: 1,
      bossPatternIdx: 0,
      bossAnchorX: 225, bossAnchorY: 255,
      dashTargetX: 225, dashTargetY: 255,
      blinkTargetX: spawnX, blinkTargetY: spawnY
    };
  }

  function triggerHitstop(durationSec) {
    var nowMs = performance.now();
    var target = nowMs + Math.min(0.135, durationSec) * 1000;
    if (target > state.hitstopUntil) state.hitstopUntil = target;
  }

  function addTrauma(amount) {
    var mult = saveData.reduceShake ? 0.22 : 0.62;
    state.trauma = Math.min(0.88, state.trauma + amount * mult);
  }

  function triggerFlash(color, alpha, invert) {
    var now = performance.now();
    state.flashTimestamps = state.flashTimestamps.filter(function (t) { return now - t < 1000; });
    if (state.flashTimestamps.length >= 3) return;
    state.flashTimestamps.push(now);
    state.flashColor = color;
    state.flashAlpha = saveData.reduceFlash ? alpha * 0.25 : alpha;
    if (!saveData.reduceFlash && invert) {
      state.flashInvertUntil = now + 70;
    }
  }

  function spawnParticles(x, y, count, color, speedMin, speedMax, sizeMin, sizeMax, gravity, dirAngle, spreadRad) {
    var hasDir = typeof dirAngle === 'number';
    var spRad = typeof spreadRad === 'number' ? spreadRad : 0.75;
    for (var i = 0; i < count; i++) {
      var a = hasDir ? (dirAngle + (Math.random() - 0.5) * spRad) : (Math.random() * Math.PI * 2);
      var sp = speedMin + Math.random() * (speedMax - speedMin);
      state.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        color: color,
        streak: hasDir || sp > 130,
        life: 0.24 + Math.random() * 0.34,
        maxLife: 0.58,
        gravity: gravity !== undefined ? gravity : 360
      });
    }
    if (state.particles.length > 260) {
      state.particles.splice(0, state.particles.length - 260);
    }
  }

  function spawnInkDecal(x, y, color) {
    var pl = findSupportPlatform(x, y);
    if (!pl) return;
    var drops = [];
    for (var k = 0; k < 5; k++) {
      drops.push({
        ox: (Math.random() - 0.5) * 30,
        oy: (Math.random() - 0.3) * 4.5,
        rx: 3.5 + Math.random() * 7.5,
        ry: 1.5 + Math.random() * 2.2
      });
    }
    state.inkDecals.push({
      x: clamp(x, pl.x + 14, pl.x + pl.w - 14),
      y: pl.y + 1.5,
      w: 18 + Math.random() * 22,
      drops: drops,
      color: color || '#161a21',
      life: 7.5, maxLife: 7.5
    });
    if (state.inkDecals.length > 26) state.inkDecals.shift();
  }

  function spawnFloatingText(x, y, text, color, scale) {
    var list = state.floatingTexts;
    var p = state.player;
    var isSeal = text.indexOf('得印') === 0 || text.indexOf('三痕成阵') === 0;
    // 视觉层级降噪：普通得分飘字（+120 / 双斩 +240 / 破绽斩！）缩小变淡，且场上 >=4 怪时自动节流，绝不抢红光预警焦点！
    var isMinorScore = !isSeal && (text[0] === '+' || text.indexOf('+') !== -1 || text === '破绽斩！');
    var isCritical = isSeal || text.indexOf('红光') !== -1 || text.indexOf('破甲') !== -1 || text.indexOf('封神') !== -1 || text.indexOf('齐鸣') !== -1 || text.indexOf('受创') !== -1 || text.indexOf('花瓣') !== -1 || text.indexOf('符反') !== -1 || text === '偏早' || text === '偏晚' || text.indexOf('完美弹反') !== -1 || text.indexOf('凝神') !== -1 || text === '墨盾护体';
    if (isMinorScore && state.enemies.length >= 4 && list.length >= 2) return;
    var effScale = isMinorScore ? Math.min(0.78, (scale || 1) * 0.76) : (scale || 1);
    var size = Math.round(16 * effScale);
    ctx.save();
    ctx.font = (isMinorScore ? '700 ' : '900 ') + size + 'px "STSong", "Songti SC", "PingFang SC", serif';
    var half = Math.min(203, ctx.measureText(text).width * 0.5 + (isSeal ? 18 : 8));
    ctx.restore();
    var fx = clamp(x, half + 7, LOGICAL_W - half - 7);
    var anchor = clamp(y, 156, 645);
    // 同一帧的补斩、破甲和计分分行显示，队列满时优先保留关键状态词与得印飘字。
    if (!isSeal && list.some(function (t) { return t.text === text && t.life > 0.42 && text[0] !== '+'; })) return;
    var fy, found = false;
    var offsets = [0, -30, 30, -60, 60];
    for (var i = 0; i < offsets.length; i++) {
      fy = anchor + offsets[i];
      if (fy < 146 || fy > 669) continue;
      if (p && Math.abs(fx - p.x) <= half + 21 && Math.abs(fy - p.y) < 37) continue;
      var overlap = list.some(function (t) {
        return t.life > 0.13 && Math.abs(t.x - fx) < t.half + half && Math.abs(t.y - fy) < 28;
      });
      if (!overlap) { found = true; break; }
    }
    if (!found) {
      if (isMinorScore && !isCritical) return;
      fy = anchor;
      state.floatingTexts = list.filter(function (t) {
        return t.isSeal || Math.abs(t.x - fx) >= t.half + half || Math.abs(t.y - fy) >= 28;
      });
    }
    var maxL = isSeal ? 1.85 : (isMinorScore ? 0.50 : 0.68);
    state.floatingTexts.push({
      x: fx, y: fy, half: half, vy: isSeal ? -16 : (isMinorScore ? -34 : -40),
      text: text, color: color || '#1e1915',
      scale: effScale, minor: isMinorScore, critical: isCritical, isSeal: isSeal,
      life: maxL, maxLife: maxL
    });
    var cap = state.enemies.length >= 4 ? 3 : 5;
    while (state.floatingTexts.length > cap) {
      var dropIdx = -1;
      for (var d = 0; d < state.floatingTexts.length; d++) {
        if (!state.floatingTexts[d].isSeal) { dropIdx = d; break; }
      }
      if (dropIdx >= 0) state.floatingTexts.splice(dropIdx, 1);
      else break;
    }
  }

  function showChapterBanner(seal, title, hint) {
    ui.bannerSeal.textContent = seal;
    ui.bannerTitle.textContent = title;
    ui.bannerHint.textContent = hint;
    var hasBoss = false;
    for (var i = 0; i < state.enemies.length; i++) if (state.enemies[i].type === 'boss') hasBoss = true;
    ui.banner.classList.toggle('boss-active', hasBoss);
    ui.banner.classList.remove('hidden', 'fading');
    ui.comboBadge.classList.add('banner-active');
    if (ui.oathBadge) ui.oathBadge.classList.add('banner-active');
    state.bannerTimer = state.runType === 'endless' && state.endlessWave > 1 ? 1.18 : 2.45;
  }

  function dismissBannerEarly() {
    if (state.bladeCut) return;
    if (state.bannerTimer > 0.25) {
      state.bannerTimer = 0.25;
      ui.banner.classList.add('fading');
    }
  }

  function noteActionUsed() {
    state.totalActions += 1;
    if (state.totalActions >= 2) {
      ui.controlTip.classList.add('faded');
    }
  }

  var hudCache = {
    hpKey: '', orbKey: '', score: '', stage: '', combo: '', bossKey: '',
    focusStr: '', focusLow: false, focusEmpty: false, focusSurging: false,
    surgeHidden: true
  };

  function syncChronosUI(p) {
    if (!p || !ui.chronosFill || !ui.dashOrbs) return;
    var f = clamp(p.focus, 0, 1);
    var fStr = f.toFixed(3);
    if (hudCache.focusStr !== fStr) {
      hudCache.focusStr = fStr;
      ui.chronosFill.style.transform = 'scaleX(' + fStr + ')';
    }
    var low = f < 0.25 && state.surgeTime <= 0;
    var empty = f <= 0.01 && state.surgeTime <= 0;
    var surging = state.surgeTime > 0;
    if (hudCache.focusLow !== low) { hudCache.focusLow = low; ui.dashOrbs.classList.toggle('low', low); }
    if (hudCache.focusEmpty !== empty) { hudCache.focusEmpty = empty; ui.dashOrbs.classList.toggle('empty', empty); }
    if (hudCache.focusSurging !== surging) { hudCache.focusSurging = surging; ui.dashOrbs.classList.toggle('surging', surging); }
  }

  function syncHud() {
    var p = state.player;
    if (!p) return;

    var hpKey = p.hp + '/' + p.maxHp;
    if (hudCache.hpKey !== hpKey) {
      hudCache.hpKey = hpKey;
      var hpHtml = '';
      for (var i = 0; i < p.maxHp; i++) {
        var lost = i >= p.hp;
        var danger = !lost && p.hp === 1;
        hpHtml += '<span class="petal' + (lost ? ' lost' : (danger ? ' danger' : '')) + '"></span>';
      }
      ui.hpPetals.innerHTML = hpHtml;
    }

    syncChronosUI(p);

    var scoreStr = String(state.score);
    if (hudCache.score !== scoreStr) {
      hudCache.score = scoreStr;
      ui.hudScore.textContent = scoreStr;
    }

    var stageStr;
    if (state.runType === 'story') {
      var ch = global.BladeLevels.CHAPTERS[state.chapterIndex];
      stageStr = ch ? ch.shortName : '终折';
    } else {
      stageStr = '第' + state.endlessWave + '波';
    }
    if (hudCache.stage !== stageStr) {
      hudCache.stage = stageStr;
      ui.hudStage.textContent = stageStr;
    }

    var boss = null;
    for (var e = 0; e < state.enemies.length; e++) {
      if (state.enemies[e].type === 'boss') { boss = state.enemies[e]; break; }
    }
    if (boss) {
      var pct = Math.max(0, (boss.hp / boss.maxHp) * 100);
      var bossLabel = boss.bossVariant === 'mega' ? '残墨大将·极' : (boss.bossVariant === 'elite' ? '残墨影将' : '残墨大将');
      var bTitle = boss.shieldIntact
        ? bossLabel + '（第 ' + boss.bossPhase + ' 阶）· 墨铠余 ' + boss.armorHits + ' 层'
        : (boss.stunTimer > 0 ? bossLabel + ' · 墨铠崩碎（趁势连斩！）' : bossLabel + ' · 剑意破防');
      var bKey = pct.toFixed(1) + '|' + bTitle;
      if (hudCache.bossKey !== bKey) {
        hudCache.bossKey = bKey;
        ui.bossHud.classList.remove('hidden');
        ui.comboBadge.classList.add('boss-active');
        ui.banner.classList.add('boss-active');
        if (ui.oathBadge) ui.oathBadge.classList.add('boss-active');
        ui.bossBarFill.style.width = pct + '%';
        ui.bossBarGhost.style.width = pct + '%';
        if (ui.bossTitleText) ui.bossTitleText.textContent = bTitle;
      }
    } else if (hudCache.bossKey !== 'none') {
      hudCache.bossKey = 'none';
      ui.bossHud.classList.add('hidden');
      ui.comboBadge.classList.remove('boss-active');
      ui.banner.classList.remove('boss-active');
      if (ui.oathBadge) ui.oathBadge.classList.remove('boss-active');
    }

    var comboKey = state.combo >= 2 ? String(state.combo) : 'hide';
    if (hudCache.combo !== comboKey) {
      hudCache.combo = comboKey;
      if (state.combo >= 2) {
        ui.comboBadge.classList.remove('hidden');
        ui.comboNum.textContent = comboKey;
        state.chainPulse = 0.22;
        ui.comboBadge.classList.toggle('hot', state.combo >= 5);
      } else {
        ui.comboBadge.classList.add('hidden');
      }
    }
  }

  function tickCombatHud(dt) {
    if (state.player) syncChronosUI(state.player);
    var hot = state.surgeTime > 0;
    if (hudCache.surgeHidden !== !hot) {
      hudCache.surgeHidden = !hot;
      ui.surge.hidden = !hot;
    }
    if (hot) ui.surgeMeter.style.transform = 'scaleX(' + (state.surgeTime / state.surgeMax).toFixed(3) + ')';
    if (state.combo >= 2) {
      ui.comboFuse.style.transform = 'scaleX(' + clamp(state.comboTimer / 3.4, 0, 1).toFixed(3) + ')';
      if (state.chainPulse > 0) {
        state.chainPulse = Math.max(0, state.chainPulse - dt);
        ui.comboNum.style.transform = 'scale(' + (1 + state.chainPulse * 0.95).toFixed(2) + ')';
      }
    }
  }

  function hasImmediateParryThreat(p) {
    if (!p || state.mode !== 'playing') return false;
    for (var i = 0; i < state.projectiles.length; i++) {
      var pr = state.projectiles[i];
      if (pr.deflected) continue;
      var alertPrR = (pr.isDrillArrow || (pr.isCoachArrow && state.ch2CoachActive)) ? 148 : (pr.isTalisman ? 138 : 126);
      if (Math.hypot(pr.x - p.x, pr.y - p.y) <= alertPrR) return true;
    }
    for (var j = 0; j < state.enemies.length; j++) {
      var en = state.enemies[j];
      if (!en || en.hp <= 0 || en.stunTimer > 0) continue;
      var d = Math.hypot(en.x - p.x, en.y - p.y);
      if (en.type === 'assassin') {
        if (en.aiState === 'windup' && en.telegraphTimer <= ASSASSIN_PARRY_WINDOW) {
          var blinkD = Math.hypot(en.blinkTargetX - p.x, en.blinkTargetY - p.y);
          if (blinkD <= ASSASSIN_PARRY_DIST || d <= 86) return true;
        }
      } else if (en.type === 'boss') {
        if ((en.aiState === 'iaido_dash' || (en.aiState === 'iaido_windup' && en.telegraphTimer <= 0.24)) && d <= 98) {
          return true;
        }
      } else if (en.aiState === 'windup' || en.aiState === 'lunge') {
        var alertDist = isRedLethalAttack(en) ? 98 : 86;
        if (d <= alertDist) return true;
      }
    }
    return false;
  }

  function updateParryCounterState() {
    if (state.mode !== 'playing' || !state.player) return;
    var p = state.player;
    var danger = hasImmediateParryThreat(p);
    p.canCounter = danger && p.parryCooldown <= 0;
  }

  function clearOverlayLockTimers() {
    for (var i = 0; i < state.lockTimers.length; i++) {
      global.clearTimeout(state.lockTimers[i]);
    }
    state.lockTimers.length = 0;
    state.sealDraftLockUntil = 0;
    state.oathDraftLockUntil = 0;
    state.resultLockUntil = 0;
    if (ui.screenSealDraft) ui.screenSealDraft.classList.remove('input-locked');
    if (ui.screenOathDraft) ui.screenOathDraft.classList.remove('input-locked');
    if (ui.screenResult) ui.screenResult.classList.remove('input-locked');
  }

  function applyOverlayClickLock(el, stateField, durationMs) {
    var ms = typeof durationMs === 'number' ? durationMs : CLICK_LOCK_MS;
    state[stateField] = performance.now() + ms;
    if (el) {
      el.classList.add('input-locked');
      var tid = global.setTimeout(function () {
        el.classList.remove('input-locked');
      }, ms);
      state.lockTimers.push(tid);
    }
  }

  function clearTransientState() {
    clearOverlayLockTimers();
    if (ui.hudBar) ui.hudBar.classList.remove('dragging');
    state.enemies = [];
    state.props = [];
    state.propBlasts = [];
    state.slicedCorpses = [];
    state.cutGlints = [];
    state.pendingSpawns = [];
    state.waveReinforceQueue = [];
    state.endlessWeather = 'normal';
    state.weatherTimer = 0;
    state.comboTier = 0;
    state.combo100Triggered = false;
    state.combo100BannerTimer = 0;
    state.sheathBlades = [];
    state.bossDeathActor = null;
    state.projectiles = [];
    state.skyBlades = [];
    state.slashArcs = [];
    state.echoTrails = [];
    state.lotusNodes = [];
    state.lotusBursts = [];
    state.inkDecals = [];
    state.afterimages = [];
    state.particles = [];
    state.rainRipples = [];
    state.rippleTimer = 0;
    state.floatingTexts = [];
    state.hitstopUntil = 0;
    state.flashInvertUntil = 0;
    state.trauma = 0;
    state.flashAlpha = 0;
    state.camZoom = 1.0;
    state.camTargetZoom = 1.0;
    state.camLeadX = 0;
    state.camLeadY = 0;
    state.pointerActive = false;
    state.pointerDownAt = state.dragMaxDist = 0;
    state.pointerId = null;
    state.dragEntered = false;
    state.dragMoved = false;
    state.dragCanceled = false;
    state.bufferedDash = null;
    state.bufferedParryUntil = 0;
    state.aimLockedTarget = null;
    state.transitionTimer = 0;
    state.surgeTime = state.cueTimer = state.chainPulse = 0;
    state.firstArrowFired = false;
    state.firstArrowCue = false;
    state.ch2CoachActive = false;
    state.ch2CoachArrow = null;
    state.drill = null;
    if (ui.drillPanel) {
      ui.drillPanel.classList.add('hidden');
      ui.drillPanel.classList.remove('dragging');
    }
    if (ui.comboBadge) ui.comboBadge.classList.remove('drill-active');
    state.slowMoHoldReal = 0;
    state.focusWarnedThisPress = false;
    state.keySlowMo = false;
    state.lastHurtMs = 0;
    state.inputBuffer = [];
    state.pressure = 0;
    state.finale = state.finalStrike = state.dashBatch = null;
    state.pendingChapterSwap = null;
    state.bladeCut = null;
    state.revealVeil = 0;
    state.finishRank = '';
    ui.hudBar.style.opacity = '';
    ui.comboBadge.style.opacity = '';
    ui.surge.hidden = true;
    ui.comboNum.style.transform = '';
    hudCache.bossKey = hudCache.combo = hudCache.focusStr = '';
    hudCache.surgeHidden = true;
    state.keys = {};
    state.shockwaveRings.length = 0;
    state.triSealEffects.length = 0;
    state.parryHalos.length = 0;
    state.synergyBanner = null;
    state.parryZoomTimer = 0;
    state.activeBloodOath = null;
    state.triSealCooldown = 0;
    state.triPreviewActive = false;
    state.bossPhaseSky = 0;
    state.bossPhaseSkyTarget = 0;
    state.bossInkLightnings.length = 0;
    state.titleTrail.length = 0;
    state.titleOmen = null;
    state.titleGoldenLeaves.length = 0;
    state.slicedLeaves.length = 0;
    state.titleSwipe.active = false;
    state.titleSwipe.pointerId = null;
    state.titleSwipe.bladePulse = 0;
    state.titleSwipe.leafCuts = 0;
    state.titleSwipe.hintDismissed = false;
    state.titleSwipe.omenTriggered = false;
    if (ui.titleSlashHint) ui.titleSlashHint.classList.remove('is-dismissed');
    state.sealDraft = null;
    state.pendingSealDraft = null;
    state.oathDraft = null;
    state.pendingOathDraft = null;
    if (ui.screenSealDraft) ui.screenSealDraft.classList.add('hidden');
    if (ui.screenOathDraft) ui.screenOathDraft.classList.add('hidden');
    syncOathBadgeUI();
    global.BladeAudio.setSlowMo(false);
    global.BladeAudio.setComboHeat(0);
  }

  // 只快照本局累计的数值，避免重试带入失败一局的回响、伤害和连击。
  var RUN_COUNTERS = ['score', 'combo', 'comboTimer', 'maxCombo', 'kills', 'parries', 'deliberateParries', 'echoKills',
    'lotusTriggers', 'triSealCount', 'iaiCleaves', 'perfectParryCount', 'lightCutCount', 'clashCount', 'totalActions', 'totalDamages'];

  function resetRun() {
    RUN_COUNTERS.forEach(function (key) { state[key] = 0; });
    state.dashStrikeCounter = 0;
    state.drillSkippedThisRun = false;
    state.activeSeals = [];
    state.sealDraft = null;
    state.pendingSealDraft = null;
    state.oathDraft = null;
    state.pendingOathDraft = null;
    state.oathRoundIdx = 0;
    state.lastOathId = '';
    state.activeBloodOath = null;
    state.triSealCooldown = 0;
    state.runDifficulty = saveData.difficulty || 'gentle';
    state.lastKillHitstopMs = state.lastParryHitstopMs = state.parryLastTriggerMs = 0;
    state.sunriseProgress = 0;
    state.checkpoint = null;
    if (ui.screenSealDraft) ui.screenSealDraft.classList.add('hidden');
    if (ui.screenOathDraft) ui.screenOathDraft.classList.add('hidden');
    ui.controlTip.classList.remove('faded');
    syncActiveSealsUI();
    syncOathBadgeUI();
  }

  function syncDrillUI() {
    if (!ui.drillPanel) return;
    var d = state.drill;
    if (!d || !d.active || state.mode === 'title' || state.mode === 'result') {
      ui.drillPanel.classList.add('hidden');
      if (ui.comboBadge) ui.comboBadge.classList.remove('drill-active');
      return;
    }
    ui.drillPanel.classList.remove('hidden');
    if (ui.comboBadge) ui.comboBadge.classList.add('drill-active');
    var isChain = d.step === 'chain';
    var isTriSeal = d.step === 'triseal';
    var isParry = d.step === 'parry';
    var prog = isChain ? d.chainProgress : (isTriSeal ? (d.triSealProgress || 0) : d.parryProgress);
    var target = isChain ? d.chainTarget : (isTriSeal ? (d.triSealTarget || 1) : d.parryTarget);
    if (ui.drillSeal) ui.drillSeal.textContent = isChain ? '斩' : (isTriSeal ? '阵' : (isParry ? '弹' : '成'));
    if (ui.drillStepTitle) {
      ui.drillStepTitle.textContent = isChain
        ? '新手演练 1/2 · 穿敌滞空'
        : (isTriSeal ? '新手演练 2/2 · 三痕成阵' : (isParry ? '弹反演练 · 飞矢弹反' : '演练成势 · 准备破阵'));
    }
    if (ui.drillStepHint) {
      if (isChain) {
        ui.drillStepHint.textContent = isTouchPrimary
          ? '划屏穿敌，趁滞空续划第二刀'
          : '拖动划斩（或方向+J），命中立即续划第二刀';
      } else if (isTriSeal) {
        ui.drillStepHint.textContent = isTouchPrimary
          ? '顺虚线划三刀围住三具木傀，闭合三角一斩封杀！'
          : '顺虚线划三刀围住三具木傀，闭合三角触发「三痕成阵」！';
      } else if (isParry) {
        ui.drillStepHint.textContent = isTouchPrimary
          ? '箭入金圈闪亮瞬间，轻点屏幕或迎箭划斩弹反'
          : '箭入金圈闪亮瞬间，按空格或轻点弹反';
      } else {
        ui.drillStepHint.textContent = '演练通关！即将正式踏入第一折实战';
      }
    }
    if (ui.drillProgLabel) {
      ui.drillProgLabel.textContent = isChain
        ? ('连斩进度 ' + prog + '/' + target)
        : (isTriSeal ? ('结阵进度 ' + prog + '/' + target) : (isParry ? ('弹反进度 ' + prog + '/' + target) : '演练通关'));
    }
    if (ui.drillPips) {
      var pips = '';
      for (var i = 0; i < target; i++) {
        pips += '<span class="drill-pip' + (i < prog ? ' done' : '') + '"></span>';
      }
      ui.drillPips.innerHTML = pips;
    }
    if (ui.drillFeedbackTag) {
      ui.drillFeedbackTag.textContent = d.feedbackText || (isChain ? '命中后紧接下一划' : (isTriSeal ? '三刀首尾相交围住三具木傀' : '待箭入金圈'));
      ui.drillFeedbackTag.className = 'drill-feedback-tag' +
        (d.feedbackTone === 'good' ? ' is-good' : (d.feedbackTone === 'warn' ? ' is-warn' : ''));
    }
  }

  function spawnDrillChainDummies() {
    state.enemies = [];
    state.projectiles = [];
    state.pendingSpawns = [];
    // 严格落在第一折三阶竹台表面（y = pl.y - 18），清晰导引由左下至上中台连续划斩
    var defs = [
      { type: 'footman', x: 117, y: 477 },
      { type: 'footman', x: 225, y: 327 },
      { type: 'footman', x: 333, y: 477 }
    ];
    for (var i = 0; i < defs.length; i++) {
      var en = createEnemy(defs[i]);
      en.isDrillDummy = true;
      en.aiState = 'idle';
      en.aiTimer = 99;
      state.enemies.push(en);
      spawnParticles(en.x, en.y, 10, '#2a3038', 35, 120, 2, 4.5, 70);
    }
  }

  function spawnDrillTriSealDummies() {
    state.enemies = [];
    state.projectiles = [];
    state.pendingSpawns = [];
    state.echoTrails = [];
    state.lotusNodes = [];
    var ch0 = global.BladeLevels.CHAPTERS[0];
    var p = state.player;
    if (p) {
      p.x = ch0.playerStart.x;
      p.y = ch0.playerStart.y;
      p.vx = 0;
      p.vy = 0;
      p.grounded = true;
      p.dashAnim = null;
      p.focus = 1.0;
      p.charges = p.maxCharges;
      p.dashCooldown = 0;
    }
    // 三具木傀呈正三角分立三座竹台，三刀围合必出「三痕成阵」一斩全灭！
    var defs = [
      { type: 'footman', x: 117, y: 477 },
      { type: 'footman', x: 333, y: 477 },
      { type: 'footman', x: 225, y: 327 }
    ];
    for (var i = 0; i < defs.length; i++) {
      var en = createEnemy(defs[i]);
      en.isDrillDummy = true;
      en.isDrillTriDummy = true;
      en.hp = 4;
      en.maxHp = 4;
      en.aiState = 'idle';
      en.aiTimer = 99;
      state.enemies.push(en);
      spawnParticles(en.x, en.y, 12, '#d43828', 40, 140, 2, 5, 75);
    }
  }

  function spawnDrillParryArcher() {
    state.enemies = [];
    state.projectiles = [];
    state.pendingSpawns = [];
    var ch0 = global.BladeLevels.CHAPTERS[0];
    var p = state.player;
    if (p) {
      p.x = ch0.playerStart.x;
      p.y = ch0.playerStart.y;
      p.vx = 0;
      p.vy = 0;
      p.grounded = true;
      p.dashAnim = null;
      p.focus = 1.0;
      p.parryCooldown = 0;
      p.dashCooldown = 0;
    }
    // 弓手落在第一折左上高台（y: 470 -> 452），距玩家约 218px，恰好衔接弹反慢镜圈
    var en = createEnemy({ type: 'archer', x: 112, y: 452 });
    en.isDrillArcher = true;
    en.hp = 1;
    en.maxHp = 1;
    en.aiState = 'idle';
    en.aiTimer = 0.72;
    state.enemies.push(en);
    spawnParticles(en.x, en.y, 12, '#d69824', 40, 140, 2, 5, 75);
  }

  function startCh1Drill(fromPause, returnChapterIndex) {
    var ch = global.BladeLevels.CHAPTERS[0];
    state.platforms = ch.platforms.slice();
    if (!state.player || fromPause) {
      state.player = createPlayer(ch.playerStart.x, ch.playerStart.y);
    }
    state.player.x = ch.playerStart.x;
    state.player.y = ch.playerStart.y;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.grounded = true;
    state.player.focus = 1.0;
    state.drill = {
      active: true,
      chapterIndex: 0,
      returnChapterIndex: typeof returnChapterIndex === 'number' ? returnChapterIndex : 0,
      step: 'chain',
      chainProgress: 0,
      chainTarget: 2,
      chainWindowTimer: 0,
      triSealProgress: 0,
      triSealTarget: 1,
      parryProgress: 0,
      parryTarget: 2,
      transitionTimer: 0,
      respawnTimer: 0,
      feedbackText: '先划向左中台木傀，再趁滞空连划第二刀',
      feedbackTone: 'neutral'
    };
    state.enemies = [];
    state.props = [];
    state.propBlasts = [];
    state.slicedCorpses = [];
    state.cutGlints = [];
    state.pendingSpawns = [];
    state.projectiles = [];
    state.echoTrails = [];
    state.lotusNodes = [];
    state.ch2CoachActive = false;
    state.ch2CoachArrow = null;
    state.cueTimer = 0;
    ui.banner.classList.add('hidden');
    state.bannerTimer = 0;
    spawnDrillChainDummies();
    syncDrillUI();
    syncHud();
  }

  function completeCh1Drill(skipped) {
    var retIdx = (state.drill && typeof state.drill.returnChapterIndex === 'number') ? state.drill.returnChapterIndex : 0;
    var ch = global.BladeLevels.CHAPTERS[retIdx] || global.BladeLevels.CHAPTERS[0];
    state.drill = null;
    saveData.ch1DrillDone = true;
    state.drillSkippedThisRun = !!skipped;
    persistSave();
    if (ui.drillPanel) {
      ui.drillPanel.classList.add('hidden');
      ui.drillPanel.classList.remove('dragging');
    }
    if (ui.comboBadge) ui.comboBadge.classList.remove('drill-active');
    if (retIdx !== 0) {
      loadChapter(retIdx, 'retry');
      if (!skipped && state.player) {
        spawnFloatingText(state.player.x, state.player.y - 54, '演练成势 · 回归战局！', '#b4261a', 1.16);
      }
      return;
    }
    state.enemies = [];
    state.props = [];
    state.propBlasts = [];
    state.slicedCorpses = [];
    state.cutGlints = [];
    state.pendingSpawns = [];
    state.projectiles = [];
    state.echoTrails = [];
    state.lotusNodes = [];
    state.ch2CoachActive = false;
    state.ch2CoachArrow = null;
    state.cueTimer = 0;
    state.waveIndex = 0;
    state.combo = 0;
    state.comboTimer = 0;
    resetComboMilestones();
    if (state.checkpoint) {
      state.score = state.checkpoint.score || 0;
    }
    state.platforms = ch.platforms.slice();
    state.player = createPlayer(ch.playerStart.x, ch.playerStart.y);
    grantSpawnShield(1.3);
    state.firstArrowFired = false;
    state.firstArrowCue = false;
    state.mode = 'playing';
    showChapterBanner(ch.seal, ch.name, ch.hint);
    if (ch.waveProps && ch.waveProps[0]) spawnWaveProps(ch.waveProps[0]);
    queueWaveTelegraph(ch.waves[0], 0.55, true);
    if (!skipped && state.player) {
      spawnFloatingText(state.player.x, state.player.y - 54, '演练成势 · 正式破阵！', '#b4261a', 1.18);
    }
    syncHud();
  }

  function updateDrillState(dt) {
    var d = state.drill;
    if (!d || !d.active || state.mode !== 'playing') return;
    if (d.transitionTimer > 0) {
      d.transitionTimer = Math.max(0, d.transitionTimer - dt);
      if (d.transitionTimer <= 0) {
        if (d.step === 'chain' && d.chainProgress >= d.chainTarget) {
          d.step = 'triseal';
          d.feedbackText = '顺虚线划三刀围住三具木傀，一斩封杀！';
          d.feedbackTone = 'neutral';
          spawnDrillTriSealDummies();
          syncDrillUI();
        } else if (d.step === 'done') {
          completeCh1Drill(false);
          return;
        }
      }
      return;
    }

    if (d.step === 'chain') {
      if (d.chainWindowTimer > 0) {
        d.chainWindowTimer = Math.max(0, d.chainWindowTimer - dt);
        if (d.chainWindowTimer <= 0 && d.chainProgress > 0 && d.chainProgress < d.chainTarget) {
          d.chainProgress = 0;
          d.feedbackText = '间隔略长 · 命中后立即续划下一刀！';
          d.feedbackTone = 'warn';
          if (state.enemies.length < 2) spawnDrillChainDummies();
          syncDrillUI();
        }
      }
      if (state.enemies.length === 0 && d.chainProgress < d.chainTarget) {
        d.respawnTimer = (d.respawnTimer || 0) + dt;
        if (d.respawnTimer >= 0.35) {
          d.respawnTimer = 0;
          spawnDrillChainDummies();
        }
      } else {
        d.respawnTimer = 0;
      }
    } else if (d.step === 'triseal') {
      // 演练第 2 步随时补满气槽与滞空，防止玩家画三刀时没气卡壳；若木傀被单刀砍光则重置三具
      if (state.player) {
        state.player.charges = state.player.maxCharges;
        state.player.focus = Math.max(state.player.focus, 0.85);
      }
      if (state.enemies.length < 3 && (d.triSealProgress || 0) < (d.triSealTarget || 1)) {
        d.respawnTimer = (d.respawnTimer || 0) + dt;
        if (d.respawnTimer >= 0.45) {
          d.respawnTimer = 0;
          d.feedbackText = '别单杀！沿虚线划三刀围成三角一齐封杀！';
          d.feedbackTone = 'warn';
          spawnDrillTriSealDummies();
          syncDrillUI();
        }
      } else {
        d.respawnTimer = 0;
      }
    } else if (d.step === 'parry') {
      if (state.enemies.length === 0 && d.parryProgress < d.parryTarget) {
        spawnDrillParryArcher();
      }
    }
  }

  function loadChapter(index, resetMode, opts) {
    var seamlessCut = !!(opts && opts.seamlessCut);
    var forceDrill = !!(opts && opts.forceDrill);
    var savedPtr = (opts && opts.savedPtr) ? opts.savedPtr : null;
    var carry = resetMode === 'next' && (
      (opts && typeof opts.carryCombo === 'number' && opts.carryCombo > 0) ||
      (!state.chapterDamaged && state.combo > 0)
    );
    var carriedVal = (opts && typeof opts.carryCombo === 'number') ? opts.carryCombo : state.combo;
    var prevComboTier = seamlessCut && carry ? state.comboTier : 0;
    var prevCombo100 = seamlessCut && carry ? state.combo100Triggered : false;
    clearTransientState();
    state.chapterIndex = index;
    state.waveIndex = 0;
    state.chapterDamaged = false;

    if (resetMode === 'retry' && state.checkpoint) {
      RUN_COUNTERS.forEach(function (key) { state[key] = state.checkpoint[key]; });
      state.activeSeals = state.checkpoint.activeSeals ? state.checkpoint.activeSeals.slice() : [];
      state.runDifficulty = state.checkpoint.runDifficulty || state.runDifficulty || saveData.difficulty || 'gentle';
    } else {
      if (resetMode === 'full') resetRun();
      state.combo = carry ? carriedVal : 0;
      state.comboTimer = carry ? 3.4 : 0;
      if (carry) {
        state.comboTier = prevComboTier;
        state.combo100Triggered = prevCombo100;
        global.BladeAudio.setComboHeat(state.comboTier);
      }
      state.checkpoint = {
        activeSeals: state.activeSeals.slice(),
        runDifficulty: state.runDifficulty
      };
      RUN_COUNTERS.forEach(function (key) { state.checkpoint[key] = state[key]; });
    }
    syncActiveSealsUI();
    ui.controlTip.classList.toggle('faded', state.totalActions >= 2);

    var ch = global.BladeLevels.CHAPTERS[index];
    state.platforms = ch.platforms.slice();
    state.player = createPlayer(ch.playerStart.x, ch.playerStart.y);
    grantSpawnShield(1.3);
    global.BladeAudio.setBossMode(!!ch.isBoss);
    global.BladeAudio.setRainIntensity(ch.palette.rain);
    var shouldStartDrill = state.runType === 'story' && index === 0 && (forceDrill || (!saveData.ch1DrillDone && resetMode !== 'retry'));
    if (seamlessCut) {
      // 纯非阻塞「一刃劈幕」视觉分屏：不离开 playing、不藏 HUD、不断手指连划，节奏舒缓清晰
      state.bladeCut = { age: 0, dur: 0.96 };
      state.camZoom = 1.05;
      state.camTargetZoom = 1.0;
      global.BladeAudio.playBladeCutTransition();
      for (var wl = 0; wl < state.leaves.length; wl++) {
        state.leaves[wl].vx -= 140;
        state.leaves[wl].vy += 45;
      }
      if (savedPtr && savedPtr.pointerActive) {
        state.pointerActive = true;
        state.pointerId = savedPtr.pointerId;
        state.pointerDownAt = savedPtr.pointerDownAt;
        state.dragStartX = savedPtr.dragStartX;
        state.dragStartY = savedPtr.dragStartY;
        state.dragCurrX = savedPtr.dragCurrX;
        state.dragCurrY = savedPtr.dragCurrY;
        state.dragMaxDist = savedPtr.dragMaxDist;
        state.dragEntered = savedPtr.dragEntered;
        state.dragMoved = savedPtr.dragMoved;
        state.dragCanceled = savedPtr.dragCanceled;
        state.holdSlowMo = savedPtr.holdSlowMo;
        state.aimAngle = savedPtr.aimAngle;
      }
      if (!shouldStartDrill) {
        if (ch.waveProps && ch.waveProps[0]) spawnWaveProps(ch.waveProps[0]);
        queueWaveTelegraph(ch.waves[0], 1.05, true);
      }
    } else if (!shouldStartDrill) {
      if (ch.waveProps && ch.waveProps[0]) spawnWaveProps(ch.waveProps[0]);
      if (resetMode === 'next') {
        queueWaveTelegraph(ch.waves[0], 0.50, true);
      } else {
        spawnWaveImmediate(ch.waves[0]);
      }
    }
    state.mode = 'playing';
    state.activeBloodOath = null;
    syncOathBadgeUI();
    ui.hudBar.classList.remove('hidden');
    setCombatOverlayControlsVisible(true);
    if (shouldStartDrill) {
      startCh1Drill(false, (opts && typeof opts.returnChapterIndex === 'number') ? opts.returnChapterIndex : index);
    } else {
      showChapterBanner(ch.seal, ch.name, ch.hint);
    }
    syncHud();
  }

  function applyEndlessWavePlan(wave, prevCleared) {
    var plan = global.BladeLevels.getEndlessWavePlan(wave, state.activeBloodOath);
    var arena = plan.arena;
    var switchedArena = false;
    if (arena && arena.id !== state.endlessArenaId) {
      switchedArena = state.endlessArenaId !== '' && prevCleared > 0;
      if (switchedArena) {
        captureSceneSnapshot();
        state.bladeCut = { age: 0, dur: 0.72 };
        global.BladeAudio.playBladeCutTransition();
      }
      state.endlessArenaId = arena.id;
      state.platforms = arena.platforms.slice();
      if (typeof arena.chapterVisualIdx === 'number') {
        state.chapterIndex = arena.chapterVisualIdx;
      }
      if (switchedArena && state.player && arena.playerStart) {
        state.player.x = arena.playerStart.x;
        state.player.y = arena.playerStart.y;
        state.player.vx = 0;
        state.player.vy = 0;
        state.player.grounded = true;
        state.player.dashAnim = null;
        grantSpawnShield(1.2);
      }
    }
    spawnWaveProps(plan.props || []);
    syncOathBadgeUI();
    state.bossPhaseSkyTarget = 0;
    state.waveReinforceQueue = plan.reinforcements ? plan.reinforcements.slice() : [];
    state.endlessWeather = plan.weather || 'normal';
    state.weatherTimer = state.endlessWeather === 'thunder' ? 2.6 : 0;
    global.BladeAudio.setBossMode(!!plan.isBossWave);
    global.BladeAudio.setRainIntensity(
      state.endlessWeather === 'thunder' ? 1.0
        : (state.endlessWeather === 'bloodwind' ? 0.85 : 0.68)
    );

    var hint = plan.hint;
    var healBonus = false;
    if (prevCleared > 0 && (prevCleared % 3 === 0 || prevCleared % 10 === 0)) {
      if (state.runDifficulty !== 'shura' && state.player.hp < state.player.maxHp) {
        state.player.hp = Math.min(state.player.maxHp, prevCleared % 10 === 0 ? state.player.maxHp : (state.player.hp + 1));
        healBonus = true;
      }
      state.surgeMax = plan.surgeBonus > 0 ? plan.surgeBonus : (prevCleared % 10 === 0 ? 5 : 4);
      state.surgeTime = state.surgeMax;
      state.player.focus = 1;
      global.BladeAudio.playLotusBurst();
      spawnParticles(state.player.x, state.player.y, 22, '#d69824', 90, 220, 2, 5, 90);
    } else if (plan.surgeBonus > 0) {
      state.surgeMax = plan.surgeBonus;
      state.surgeTime = plan.surgeBonus;
      state.player.focus = 1;
      global.BladeAudio.playLotusBurst();
      spawnParticles(state.player.x, state.player.y, 26, '#ffd166', 100, 250, 2, 5.5, 80);
    }
    if (healBonus && plan.surgeBonus <= 0) {
      hint = '回复花瓣 · ' + hint;
    }

    var sealChar = plan.bloodOath ? '契' : (plan.isBossWave ? '将' : (plan.surgeBonus > 0 ? '极' : (state.endlessWeather === 'thunder' ? '雷' : (state.endlessWeather === 'bloodwind' ? '风' : '罗'))));
    var arenaTag = (switchedArena || wave === 1) && arena ? (arena.name + ' · ') : '';
    var oathTag = plan.bloodOath ? (' · ' + plan.bloodOath.badge) : '';
    showChapterBanner(sealChar, '第 ' + wave + ' 波 · ' + arenaTag + plan.name + oathTag, hint);
    if (prevCleared === 0) {
      grantSpawnShield(1.3);
      spawnWaveImmediate(plan.initial);
    } else {
      queueWaveTelegraph(plan.initial, plan.isBossWave ? 0.56 : 0.40, true);
    }
    syncHud();
  }

  function startEndless() {
    clearTransientState();
    state.runType = 'endless';
    state.endlessArenaId = '';
    var firstArena = global.BladeLevels.getEndlessArena ? global.BladeLevels.getEndlessArena(1) : null;
    state.chapterIndex = firstArena ? firstArena.chapterVisualIdx : 4;
    state.endlessWave = 1;
    state.waveIndex = 0;
    state.chapterDamaged = false;
    resetRun();
    state.platforms = firstArena ? firstArena.platforms.slice() : global.BladeLevels.ENDLESS_PLATFORMS.slice();
    var pStart = (firstArena && firstArena.playerStart) ? firstArena.playerStart : { x: 225, y: 649 };
    state.player = createPlayer(pStart.x, pStart.y);
    state.mode = 'playing';
    ui.hudBar.classList.remove('hidden');
    setCombatOverlayControlsVisible(true);
    applyEndlessWavePlan(1, 0);
  }

  // ==================== 场景互动机关：朱砂油灯 / 玄墨陶坛 ====================
  function spawnWaveProps(propDefs) {
    state.props = [];
    if (!propDefs || !propDefs.length) return;
    for (var i = 0; i < propDefs.length; i++) {
      var d = propDefs[i];
      var py = d.y;
      if (d.type === 'jar') {
        var pl = findSupportPlatform(d.x, d.y - 18);
        if (pl) py = pl.y;
      }
      state.props.push({
        id: Math.random(),
        type: d.type === 'jar' ? 'jar' : 'lantern',
        x: clamp(d.x, ARENA_MIN_X + 10, ARENA_MAX_X - 10),
        y: py,
        r: d.type === 'jar' ? 18 : 19,
        intact: true,
        phase: i * 1.9 + Math.random() * 2.0
      });
    }
  }

  function getPropCenterY(pr) {
    return pr.type === 'jar' ? (pr.y - 14) : pr.y;
  }

  function detonateProp(pr, hitAngle, byPlayer) {
    if (!pr || !pr.intact) return false;
    pr.intact = false;
    var cx = pr.x;
    var cy = getPropCenterY(pr);
    var isLantern = pr.type === 'lantern';
    var blastR = isLantern ? 132 : 145;

    state.propBlasts.push({
      x: cx, y: cy, type: pr.type,
      life: 0.48, maxLife: 0.48, maxR: blastR
    });

    if (global.BladeAudio && typeof global.BladeAudio.playPropBreak === 'function') {
      global.BladeAudio.playPropBreak(pr.type);
    } else {
      global.BladeAudio.playLotusBurst();
    }
    triggerHaptic([8, 18]);
    triggerHitstop(0.052);
    addTrauma(0.42);
    triggerFlash(isLantern ? '#ffe8b8' : '#161a21', isLantern ? 0.28 : 0.24, false);

    // 碎瓷片 + 水墨/油火气浪粒子
    spawnParticles(cx, cy, 18, isLantern ? '#d43828' : '#181c24', 95, 310, 2.5, 6.8, 220, hitAngle, 2.4);
    spawnParticles(cx, cy, 16, isLantern ? '#ffd166' : '#8b6f47', 85, 290, 2.0, 5.2, 260);
    spawnParticles(cx, cy, 10, '#fff7df', 120, 320, 1.5, 3.6, 150, hitAngle, 1.8);
    if (!isLantern) {
      spawnInkDecal(cx, pr.y, '#161a21');
      spawnInkDecal(cx - 14, pr.y, '#161a21');
      spawnInkDecal(cx + 14, pr.y, 'rgba(180,38,26,0.62)');
    }

    // 玩家劈碎立刻刷新滞空冲刺 + 重置极速出刀 + 回复 45% 凝神慢镜！
    var p = state.player;
    if (p) {
      p.charges = p.maxCharges;
      p.chargeRegenTimer = 0;
      p.dashCooldown = Math.min(p.dashCooldown, 0.04);
      p.focus = Math.min(1.0, p.focus + 0.45);
      p.hangTimer = Math.max(p.hangTimer, 0.44);
    }

    // 偏转气浪内的敌方飞矢
    var hitCount = 0;
    for (var pi = 0; pi < state.projectiles.length; pi++) {
      var arrow = state.projectiles[pi];
      if (!arrow.deflected && Math.hypot(arrow.x - cx, arrow.y - cy) <= blastR) {
        deflectProjectile(arrow, true, false);
        hitCount++;
      }
    }

    // 溅射周围敌兵（油灯 2 伤爆燃破伞 / 陶坛 1 伤泼墨并群体烙「破绽」！）
    var targets = state.enemies.slice();
    for (var i = 0; i < targets.length; i++) {
      var en = targets[i];
      var curIdx = state.enemies.indexOf(en);
      if (curIdx < 0) continue;
      if (Math.hypot(en.x - cx, en.y - cy) <= en.r + blastR) {
        var ang = Math.atan2(en.y - cy, en.x - cx);
        if (en.type === 'umbrella' && en.shieldIntact) {
          en.shieldIntact = false;
          global.BladeAudio.playUmbrellaBreak();
          spawnParticles(en.x, en.y, 14, '#d43828', 80, 240, 2.2, 5.2, 210, ang, 1.3);
        }
        if (en.type === 'boss' && en.shieldIntact) {
          en.hurtFlash = 0.16;
          spawnParticles(en.x, en.y, 12, '#ffd166', 75, 200, 2, 4.8, 140, ang, 1.0);
        } else {
          damageEnemy(en, curIdx, isLantern ? 2 : 1, ang, true);
          if (!isLantern && en.hp > 0) {
            applyFlawMarks(en.x, en.y, 64, 1, en);
          }
        }
        hitCount++;
      }
    }

    // 连锁引爆邻近的另一盏油灯/陶坛！
    for (var op = 0; op < state.props.length; op++) {
      var other = state.props[op];
      if (other !== pr && other.intact && Math.hypot(other.x - cx, getPropCenterY(other) - cy) <= blastR + 18) {
        detonateProp(other, Math.atan2(getPropCenterY(other) - cy, other.x - cx), byPlayer);
      }
    }

    state.combo += 1;
    state.comboTimer = 3.4;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    updateComboMilestones();
    var propPts = Math.round((160 + hitCount * 90) * getRunDiffConfig().scoreMult * getOathScoreMult('prop'));
    state.score += propPts;
    spawnFloatingText(cx, cy - 28, isLantern ? '燃灯破阵！' : '碎坛泼墨！', isLantern ? '#d43828' : '#1e1915', 1.24);
    syncHud();
    return true;
  }

  function spawnSlicedCorpse(en, hitAngle) {
    if (!en || en.type === 'boss') return;
    var ang = typeof hitAngle === 'number' ? hitAngle : 0;
    state.slicedCorpses.push({
      x: en.x, y: en.y,
      type: en.type,
      facing: en.facing || 1,
      angle: ang,
      shieldIntact: !!en.shieldIntact,
      age: 0, dur: 0.72,
      spinDir: (Math.random() < 0.5 ? 1 : -1)
    });
    if (state.slicedCorpses.length > 10) state.slicedCorpses.shift();
    state.cutGlints.push({
      x: en.x, y: en.y,
      angle: ang,
      len: 58,
      life: 0.16, maxLife: 0.16
    });
    if (state.cutGlints.length > 10) state.cutGlints.shift();
    // 锐利刀锋金属火花（顺切线高速迸射）
    spawnParticles(en.x, en.y, 10, '#fffbe6', 160, 390, 1.4, 3.2, 95, ang, 0.32);
    spawnParticles(en.x, en.y, 8, '#ffd166', 130, 340, 1.5, 3.6, 130, ang + Math.PI, 0.42);
  }

  function spawnWaveImmediate(waveDefs) {
    for (var i = 0; i < waveDefs.length; i++) {
      var e = createEnemy(waveDefs[i]);
      state.enemies.push(e);
      spawnParticles(e.x, e.y, 12, '#1a1f27', 35, 140, 2, 6, 80);
    }
  }

  function queueWaveTelegraph(waveDefs, customWait, grantShield) {
    var wait = typeof customWait === 'number'
      ? customWait
      : (state.runType === 'endless' ? 0.40 - state.pressure * 0.38 : 0.38);
    // 波间也能连着出刀，保留落点预告，清除上一波残余的敌箭。
    state.projectiles.length = 0;
    state.player.charges = state.player.maxCharges;
    state.player.chargeRegenTimer = 0;
    global.BladeAudio.playWaveSummon();
    for (var i = 0; i < waveDefs.length; i++) {
      var def = waveDefs[i];
      var marginX = def.type === 'boss' ? 56 : (def.type === 'sorcerer' ? 48 : (def.type === 'umbrella' ? 42 : ARENA_MIN_X));
      var pl = (def.type !== 'boss' && def.type !== 'sorcerer') ? findSupportPlatform(def.x, def.y) : null;
      var sx = pl
        ? clamp(def.x, Math.max(marginX, pl.x + 20), Math.min(LOGICAL_W - marginX, pl.x + pl.w - 20))
        : clamp(def.x, marginX, LOGICAL_W - marginX);
      var sy = def.type === 'sorcerer'
        ? clamp(def.y, ARENA_MIN_Y + 42, ARENA_MAX_Y - 120)
        : clamp(pl ? pl.y - 18 : def.y, ARENA_MIN_Y, ARENA_MAX_Y);
      state.pendingSpawns.push({
        def: Object.assign({}, def, { x: sx, y: sy }),
        timer: wait, maxTimer: wait,
        grantShield: (grantShield !== false) && i === 0
      });
    }
  }

  function computeAssistedAngle(rawAngle, customCone) {
    var p = state.player;
    var bestTarget = null;
    var bestScore = Infinity;
    var drillChainAssist = !!(state.drill && state.drill.active && state.drill.step === 'chain' && state.drill.chainProgress > 0);
    var maxCone = typeof customCone === 'number' ? customCone : 0.35;
    if (drillChainAssist) maxCone = Math.max(maxCone, 0.68);
    var maxDist = drillChainAssist ? 320 : 250;

    var candidates = [];
    for (var j = 0; j < state.projectiles.length; j++) {
      var pr = state.projectiles[j];
      if (!pr.deflected) candidates.push({ x: pr.x, y: pr.y, priority: 0.72, ref: pr, dist: Math.hypot(pr.x - p.x, pr.y - p.y) });
    }
    for (var i = state.enemies.length - 1; i >= 0; i--) {
      var en = state.enemies[i];
      if (!en || en.hp <= 0) continue;
      // 红光突刺态不做锁敌吸附，避免玩家斜滑闪避时被磁吸撞上红光！
      if (isRedLethalAttack(en)) continue;
      candidates.push({ x: en.x, y: en.y, priority: 1.0, ref: en, dist: Math.hypot(en.x - p.x, en.y - p.y) });
    }
    for (var pi = 0; pi < state.props.length; pi++) {
      var prop = state.props[pi];
      if (!prop || !prop.intact) continue;
      var py = getPropCenterY(prop);
      candidates.push({ x: prop.x, y: py, priority: 1.16, ref: prop, dist: Math.hypot(prop.x - p.x, py - p.y) });
    }

    for (var k = 0; k < candidates.length; k++) {
      var c = candidates[k];
      if (c.dist < 18 || c.dist > maxDist) continue;
      var ang = Math.atan2(c.y - p.y, c.x - p.x);
      var diff = Math.abs(normalizeAngle(ang - rawAngle));
      if (diff <= maxCone) {
        var sc = (diff * 180 + c.dist * 0.16) * c.priority;
        if (sc < bestScore) {
          bestScore = sc;
          bestTarget = { x: c.x, y: c.y, angle: ang, dist: c.dist, ref: c.ref };
        }
      }
    }

    if (bestTarget) {
      if (!state.aimLockedTarget || state.aimLockedTarget.ref !== bestTarget.ref) {
        global.BladeAudio.playAimTick(true);
      }
      state.aimLockedTarget = bestTarget;
      return bestTarget.angle;
    }
    state.aimLockedTarget = null;
    return rawAngle;
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // ==================== 「回响剑痕 · 交错墨莲绽」与「剑阵齐鸣」 ====================
  function segmentsIntersect(x1, y1, x2, y2, x3, y3, x4, y4) {
    var denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(denom) < 0.0001) return null;
    var t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
    var u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
    if (t >= 0.03 && t <= 0.97 && u >= 0.03 && u <= 0.97) {
      return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
    }
    return null;
  }

  function segmentsIntersectLoose(x1, y1, x2, y2, x3, y3, x4, y4, pad) {
    var eps = typeof pad === 'number' ? pad : 0.04;
    var denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(denom) < 0.0001) return null;
    var t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
    var u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
    if (t >= -eps && t <= 1 + eps && u >= -eps && u <= 1 + eps) {
      return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
    }
    return null;
  }

  function isPointInOrNearTriangle(px, py, a, b, c, margin) {
    var d1 = (px - b.x) * (a.y - b.y) - (a.x - b.x) * (py - b.y);
    var d2 = (px - c.x) * (b.y - c.y) - (b.x - c.x) * (py - c.y);
    var d3 = (px - a.x) * (c.y - a.y) - (c.x - a.x) * (py - a.y);
    var hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
    var hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
    if (!(hasNeg && hasPos)) return true;
    var m = margin || 0;
    if (m <= 0) return false;
    return (
      pointToSegmentDist(px, py, a.x, a.y, b.x, b.y) <= m ||
      pointToSegmentDist(px, py, b.x, b.y, c.x, c.y) <= m ||
      pointToSegmentDist(px, py, c.x, c.y, a.x, a.y) <= m
    );
  }

  function findTriSealCandidate(x1, y1, x2, y2, excludeTrail, segDidHit) {
    if (state.triSealCooldown > 0) return null;
    var pool = [];
    for (var i = 0; i < state.echoTrails.length; i++) {
      var tr = state.echoTrails[i];
      if (tr && tr !== excludeTrail && !tr.triUsed && tr.life > 0.08) pool.push(tr);
    }
    if (pool.length < 2) return null;

    var bestCand = null;
    var bestRank = -1;
    for (var a = 0; a < pool.length; a++) {
      for (var b = a + 1; b < pool.length; b++) {
        var tA = pool[a];
        var tB = pool[b];
        // 严谨顺手 0.17 端延容差，既容忍空中连斩微幅惯性，又杜绝随意折返误判
        var pAB = segmentsIntersectLoose(tA.x1, tA.y1, tA.x2, tA.y2, tB.x1, tB.y1, tB.x2, tB.y2, TRI_SEAL_PAD);
        if (!pAB) continue;
        var pBC = segmentsIntersectLoose(tB.x1, tB.y1, tB.x2, tB.y2, x1, y1, x2, y2, TRI_SEAL_PAD);
        if (!pBC) continue;
        var pCA = segmentsIntersectLoose(x1, y1, x2, y2, tA.x1, tA.y1, tA.x2, tA.y2, TRI_SEAL_PAD);
        if (!pCA) continue;
        if (pAB.x < -45 || pAB.x > LOGICAL_W + 45 || pAB.y < 30 || pAB.y > LOGICAL_H - 20) continue;
        if (pBC.x < -45 || pBC.x > LOGICAL_W + 45 || pBC.y < 30 || pBC.y > LOGICAL_H - 20) continue;
        if (pCA.x < -45 || pCA.x > LOGICAL_W + 45 || pCA.y < 30 || pCA.y > LOGICAL_H - 20) continue;
        var area = Math.abs((pBC.x - pAB.x) * (pCA.y - pAB.y) - (pCA.x - pAB.x) * (pBC.y - pAB.y)) * 0.5;
        if (area < 600 || area > 145000) continue;

        var enemiesIn = [];
        for (var ei = 0; ei < state.enemies.length; ei++) {
          var en = state.enemies[ei];
          if (en && en.hp > 0 && isPointInOrNearTriangle(en.x, en.y, pAB, pBC, pCA, en.r + 34)) {
            enemiesIn.push(en);
          }
        }
        var projHit = false;
        for (var pi = 0; pi < state.projectiles.length; pi++) {
          var pr = state.projectiles[pi];
          if (!pr.deflected && isPointInOrNearTriangle(pr.x, pr.y, pAB, pBC, pCA, pr.r + 30)) {
            projHit = true; break;
          }
        }
        var propHit = false;
        for (var pri = 0; pri < state.props.length; pri++) {
          var prp = state.props[pri];
          if (prp && prp.intact && isPointInOrNearTriangle(prp.x, getPropCenterY(prp), pAB, pBC, pCA, prp.r + 28)) {
            propHit = true; break;
          }
        }
        var validTarget = !!(tA.didHit || tB.didHit || segDidHit || enemiesIn.length > 0 || projHit || propHit);
        if (!validTarget) continue;

        var rank = enemiesIn.length * 100000 + (projHit || propHit ? 20000 : 0) + area;
        if (rank > bestRank) {
          bestRank = rank;
          bestCand = {
            tA: tA, tB: tB,
            p1: pAB, p2: pBC, p3: pCA,
            cx: (pAB.x + pBC.x + pCA.x) / 3,
            cy: (pAB.y + pBC.y + pCA.y) / 3,
            area: area,
            enemies: enemiesIn
          };
        }
      }
    }
    return bestCand;
  }

  function checkAndTriggerTriSeal(newTrail) {
    if (!newTrail || state.echoTrails.length < 3 || state.triSealCooldown > 0) return false;
    var cand = findTriSealCandidate(newTrail.x1, newTrail.y1, newTrail.x2, newTrail.y2, newTrail, newTrail.didHit);
    if (!cand) return false;
    state.triSealCooldown = TRI_SEAL_COOLDOWN_SEC;
    triggerTriSealArray(cand.tA, cand.tB, newTrail, cand.p1, cand.p2, cand.p3);
    return true;
  }

  function triggerTriSealArray(tA, tB, tC, p1, p2, p3) {
    tA.triUsed = tB.triUsed = tC.triUsed = true;
    tA.fired = tB.fired = tC.fired = true;
    tA.triggered = tB.triggered = tC.triggered = true;
    tA.life = Math.min(tA.life, 0.28);
    tB.life = Math.min(tB.life, 0.28);
    tC.life = Math.min(tC.life, 0.28);

    // 吸收挂在此三痕上的未爆墨莲节点，避免视觉重复堆叠
    for (var ln = state.lotusNodes.length - 1; ln >= 0; ln--) {
      var nd = state.lotusNodes[ln];
      if (nd.trailA === tA || nd.trailA === tB || nd.trailA === tC ||
          nd.trailB === tA || nd.trailB === tB || nd.trailB === tC) {
        nd.detonated = true;
        state.lotusNodes.splice(ln, 1);
      }
    }

    var cx = (p1.x + p2.x + p3.x) / 3;
    var cy = (p1.y + p2.y + p3.y) / 3;
    var avgR = (Math.hypot(p1.x - cx, p1.y - cy) + Math.hypot(p2.x - cx, p2.y - cy) + Math.hypot(p3.x - cx, p3.y - cy)) / 3;
    state.triSealCount = (state.triSealCount || 0) + 1;

    // 构建绝杀十字斩光阵线（先涵盖阵心，再逐一穿刺阵内敌兵与飞矢）
    var slashes = [
      { x1: p1.x, y1: p1.y, x2: (p2.x + p3.x) * 0.5, y2: (p2.y + p3.y) * 0.5, delay: 0.11 },
      { x1: p2.x, y1: p2.y, x2: (p3.x + p1.x) * 0.5, y2: (p3.y + p1.y) * 0.5, delay: 0.14 },
      { x1: p3.x, y1: p3.y, x2: (p1.x + p2.x) * 0.5, y2: (p1.y + p2.y) * 0.5, delay: 0.17 }
    ];

    var caught = 0;
    for (var pi = 0; pi < state.projectiles.length; pi++) {
      var pr = state.projectiles[pi];
      if (!pr.deflected && isPointInOrNearTriangle(pr.x, pr.y, p1, p2, p3, pr.r + 30)) {
        slashes.push({ x1: pr.x - 32, y1: pr.y - 24, x2: pr.x + 32, y2: pr.y + 24, delay: 0.12 });
        deflectProjectile(pr, true, false);
        caught++;
      }
    }

    var targets = state.enemies.slice();
    for (var ei = 0; ei < targets.length; ei++) {
      var en = targets[ei];
      var curIdx = state.enemies.indexOf(en);
      if (curIdx < 0) continue;
      if (isPointInOrNearTriangle(en.x, en.y, p1, p2, p3, en.r + 34)) {
        var ang = Math.atan2(en.y - cy, en.x - cx);
        slashes.push({ x1: en.x - 42, y1: en.y - 34, x2: en.x + 42, y2: en.y + 34, delay: 0.12 });
        slashes.push({ x1: en.x + 42, y1: en.y - 34, x2: en.x - 42, y2: en.y + 34, delay: 0.16 });
        if (en.type === 'umbrella' && en.shieldIntact) {
          en.shieldIntact = false;
          global.BladeAudio.playUmbrellaBreak();
        }
        if (en.type === 'boss' && en.shieldIntact) {
          // 招牌「三痕成阵」罩住残墨大将：一击全碎墨铠 + 长硬直 + 挂破绽！
          crackBossArmor(en, curIdx, ang, true);
        } else if (en.isDrillTriDummy) {
          damageEnemy(en, curIdx, 99, ang, true);
        } else {
          damageEnemy(en, curIdx, 3, ang, true);
          if (en.hp > 0) applyFlawMarks(en.x, en.y, 70, 1, en);
        }
        caught++;
      }
    }

    // 演练第 2 步「三痕成阵」达成判定：只要结阵命中至少 1 具木傀即一斩全灭通关演练！
    if (state.drill && state.drill.active && state.drill.step === 'triseal' && caught > 0) {
      var remaining = state.enemies.slice();
      for (var ri = 0; ri < remaining.length; ri++) {
        var ren = remaining[ri];
        var rIdx = state.enemies.indexOf(ren);
        if (rIdx >= 0 && ren.isDrillTriDummy) {
          damageEnemy(ren, rIdx, 99, Math.atan2(ren.y - cy, ren.x - cx), true);
        }
      }
      state.drill.triSealProgress = state.drill.triSealTarget || 1;
      state.drill.step = 'done';
      state.drill.transitionTimer = 1.05;
      state.drill.feedbackText = '三痕成阵！一斩全灭，正式破阵！';
      state.drill.feedbackTone = 'good';
      syncDrillUI();
    }

    for (var pri = 0; pri < state.props.length; pri++) {
      var prop = state.props[pri];
      if (prop && prop.intact && isPointInOrNearTriangle(prop.x, getPropCenterY(prop), p1, p2, p3, prop.r + 28)) {
        detonateProp(prop, Math.atan2(getPropCenterY(prop) - cy, prop.x - cx), false);
        caught++;
      }
    }

    if (state.player) {
      state.player.focus = 1.0;
      state.player.charges = state.player.maxCharges;
      state.player.hangTimer = Math.max(state.player.hangTimer, 0.45);
    }

    state.triSealEffects.push({
      p1: { x: p1.x, y: p1.y },
      p2: { x: p2.x, y: p2.y },
      p3: { x: p3.x, y: p3.y },
      cx: cx, cy: cy,
      r: Math.max(36, avgR * 0.56),
      slashes: slashes,
      age: 0,
      dur: 0.94
    });

    // 110ms 朱砂篆纹定格 + 古筝扫弦青铜禅钟 + 巨额高光加分！
    triggerHitstop(0.11);
    addTrauma(0.68);
    state.camTargetZoom = Math.max(state.camTargetZoom, 1.09);
    triggerFlash('#161a21', 0.42, true);
    triggerHaptic([14, 24, 18]);
    if (global.BladeAudio && typeof global.BladeAudio.playTriSealBurst === 'function') {
      global.BladeAudio.playTriSealBurst();
    } else {
      global.BladeAudio.playLotusBurst();
    }

    spawnParticles(cx, cy, 34, '#d43828', 90, 340, 2.5, 7.2, 95);
    spawnParticles(cx, cy, 28, '#f0be4f', 85, 310, 2.0, 6.0, 75);
    spawnParticles(p1.x, p1.y, 12, '#ffd166', 50, 210, 2, 4.5, 80);
    spawnParticles(p2.x, p2.y, 12, '#ffd166', 50, 210, 2, 4.5, 80);
    spawnParticles(p3.x, p3.y, 12, '#ffd166', 50, 210, 2, 4.5, 80);

    state.combo += 3;
    state.comboTimer = 3.4;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    updateComboMilestones();
    var triPts = Math.round((450 + caught * 280) * getRunDiffConfig().scoreMult * getOathScoreMult('lotus'));
    state.score += triPts;
    spawnFloatingText(cx, cy - 26, '三痕成阵 · 墨狱封杀！ +' + triPts, '#b4261a', 1.24);
    syncHud();
  }

  function applyFlawMarks(originX, originY, radius, maxTargets, priorityEnemy) {
    var dur = hasSeal('chang') ? 3.6 : 2.4;
    var stamped = 0;
    var seen = [];
    if (priorityEnemy && state.enemies.indexOf(priorityEnemy) !== -1 && priorityEnemy.hp > 0) {
      priorityEnemy.flawTimer = Math.max(priorityEnemy.flawTimer || 0, dur);
      seen.push(priorityEnemy);
      stamped++;
      spawnParticles(priorityEnemy.x, priorityEnemy.y, 10, '#d43828', 55, 175, 2, 4.5, 90);
      spawnFloatingText(priorityEnemy.x, priorityEnemy.y - 44, '破绽！', '#b4261a', 1.05);
    }
    var cands = [];
    for (var i = 0; i < state.enemies.length; i++) {
      var en = state.enemies[i];
      if (!en || en.hp <= 0 || seen.indexOf(en) !== -1) continue;
      var d = Math.hypot(en.x - originX, en.y - originY);
      if (d <= radius) cands.push({ en: en, d: d });
    }
    cands.sort(function (a, b) { return a.d - b.d; });
    for (var j = 0; j < cands.length && stamped < maxTargets; j++) {
      var target = cands[j].en;
      target.flawTimer = Math.max(target.flawTimer || 0, dur);
      stamped++;
      spawnParticles(target.x, target.y, 8, '#d43828', 45, 155, 2, 4.2, 85);
      if (stamped === 1) {
        spawnFloatingText(target.x, target.y - 42, '破绽！', '#b4261a', 1.02);
      }
    }
    return stamped;
  }

  function fireLotusInkWave(originX, originY, angle) {
    var waveLen = 148;
    var wx2 = clamp(originX + Math.cos(angle) * waveLen, 20, LOGICAL_W - 20);
    var wy2 = clamp(originY + Math.sin(angle) * waveLen, 84, LOGICAL_H - 108);
    state.slashArcs.push({
      x1: originX, y1: originY, x2: wx2, y2: wy2,
      life: 0.42, maxLife: 0.42, width: 20, color: '#e8b954', isEcho: true
    });
    spawnParticles((originX + wx2) * 0.5, (originY + wy2) * 0.5, 16, '#e8b954', 70, 230, 2, 5, 85, angle, 0.9);
    global.BladeAudio.playEchoResonance(state.combo + 3);
    spawnFloatingText(originX, originY - 34, '双莲 · 剑气波！', '#c27b14', 1.08);
    var targets = state.enemies.slice();
    for (var i = 0; i < targets.length; i++) {
      var en = targets[i];
      var curIdx = state.enemies.indexOf(en);
      if (curIdx < 0) continue;
      if (pointToSegmentDist(en.x, en.y, originX, originY, wx2, wy2) <= en.r + 30) {
        if (en.type === 'boss' && en.shieldIntact) {
          en.hurtFlash = 0.14;
          spawnParticles(en.x, en.y, 10, '#e8b954', 60, 180, 2, 4.5, 140);
        } else {
          if (en.type === 'umbrella' && en.shieldIntact) {
            en.shieldIntact = false;
            global.BladeAudio.playUmbrellaBreak();
          }
          damageEnemy(en, curIdx, 1, angle, true);
        }
      }
    }
  }

  function detonateLotusNode(node) {
    if (!node || node.detonated) return;
    node.detonated = true;
    state.lotusTriggers += 1;
    var hasLian = hasSeal('lian');
    var lotusMaxR = hasLian ? 114 : 86;
    var lotusHitR = hasLian ? 102 : 74;
    var lotusDmg = hasLian ? 2 : 1;
    state.lotusBursts.push({ x: node.x, y: node.y, life: 0.62, maxLife: 0.62, maxR: lotusMaxR });
    if (state.player) {
      state.player.charges = Math.min(state.player.maxCharges, state.player.charges + 1);
      state.player.focus = Math.min(1.0, state.player.focus + 0.35);
    }
    global.BladeAudio.playLotusBurst();
    triggerHaptic([8, 20, 12]);
    triggerHitstop(0.068);
    addTrauma(0.50);
    triggerFlash('#161a21', 0.36, true);
    spawnParticles(node.x, node.y, 28, '#d43828', 85, 310, 2.5, 7.0, 110);
    spawnParticles(node.x, node.y, 22, '#e8b954', 70, 270, 2, 6.0, 80);

    var hitCount = 0;
    for (var pIdx = 0; pIdx < state.projectiles.length; pIdx++) {
      var pr = state.projectiles[pIdx];
      if (!pr.deflected && Math.hypot(pr.x - node.x, pr.y - node.y) <= lotusHitR + 4) {
        deflectProjectile(pr, true, false);
        hitCount++;
      }
    }
    var targets = state.enemies.slice();
    for (var i = 0; i < targets.length; i++) {
      var en = targets[i];
      var curIdx = state.enemies.indexOf(en);
      if (curIdx < 0) continue;
      if (Math.hypot(en.x - node.x, en.y - node.y) <= en.r + lotusHitR) {
        var ang = Math.atan2(en.y - node.y, en.x - node.x);
        if (en.type === 'umbrella' && en.shieldIntact) {
          en.shieldIntact = false;
          global.BladeAudio.playUmbrellaBreak();
          spawnParticles(en.x, en.y, 18, '#d43828', 90, 260, 2.5, 6, 220, ang, 1.4);
          spawnFloatingText(en.x, en.y - 34, '墨莲破伞！', '#d69824', 1.2);
        }
        if (en.type === 'boss' && en.shieldIntact) {
          // G01-P1-05: 墨莲不可空挥白嫖破 Boss 墨铠，需弹金箭/弹红光或居合破绽斩破甲！
          en.hurtFlash = 0.16;
          spawnParticles(en.x, en.y, 14, '#e8b954', 75, 210, 2, 5, 160, ang, 1.1);
          spawnFloatingText(en.x, en.y - 42, '弹金箭或居合破甲', '#b4261a', 0.96);
        } else {
          damageEnemy(en, curIdx, lotusDmg, ang, true);
        }
        hitCount++;
      }
    }
    for (var lpi = 0; lpi < state.props.length; lpi++) {
      var lpr = state.props[lpi];
      if (lpr && lpr.intact && Math.hypot(lpr.x - node.x, getPropCenterY(lpr) - node.y) <= lpr.r + lotusHitR) {
        detonateProp(lpr, Math.atan2(getPropCenterY(lpr) - node.y, lpr.x - node.x), false);
        hitCount++;
      }
    }
    if (hitCount > 0 && state.player) {
      state.player.focus = Math.min(1.0, state.player.focus + 0.22);
    }
    if (hasLian && hasSeal('chang')) {
      triggerSealSynergyBanner('lian', 'chang', false);
    }
    state.score += Math.round((180 + hitCount * 110) * getRunDiffConfig().scoreMult * getOathScoreMult('lotus'));
    spawnFloatingText(node.x, node.y - 26, '交错 · 墨莲绽！', '#d43828', 1.32);
    syncHud();
  }

  function echoHasTarget(tr) {
    for (var i = 0; i < state.enemies.length; i++) {
      var en = state.enemies[i];
      if (en.type === 'boss' && en.shieldIntact) continue;
      if (pointToSegmentDist(en.x, en.y, tr.x1, tr.y1, tr.x2, tr.y2) <= en.r + 26) return true;
    }
    for (var j = 0; j < state.projectiles.length; j++) {
      var pr = state.projectiles[j];
      if (!pr.deflected && pointToSegmentDist(pr.x, pr.y, tr.x1, tr.y1, tr.x2, tr.y2) <= pr.r + 28) return true;
    }
    return false;
  }

  function chooseEcho(newTrail) {
    var fallback = null;
    for (var i = state.echoTrails.length - 1; i >= 0; --i) {
      var tr = state.echoTrails[i];
      if (tr === newTrail || tr.triggered || tr.life <= 0.12) continue;
      if (!fallback) fallback = tr;
      if (echoHasTarget(tr)) return tr;
    }
    if (newTrail && !newTrail.triggered && echoHasTarget(newTrail)) return newTrail;
    return fallback;
  }

  function triggerEchoResonance(wakeAll, newTrail) {
    var chosen = wakeAll ? null : chooseEcho(newTrail);
    if (!wakeAll && !chosen) return;
    var woken = 0;
    for (var i = state.echoTrails.length - 1; i >= 0; i--) {
      var tr = state.echoTrails[i];
      if ((wakeAll || tr === chosen) && !tr.triggered && tr.life > 0.12) {
        tr.triggered = true;
        tr.delay = 0.09 + woken * 0.075;
        tr.life = Math.max(tr.life, 0.58 + woken * 0.12);
        woken++;
        if (!wakeAll) break;
      }
    }
    if (woken > 0) {
      global.BladeAudio.playEchoResonance(state.combo + woken);
      if (wakeAll && woken >= 2 && state.player) {
        spawnFloatingText(state.player.x, state.player.y - 52, '剑阵齐鸣！', '#d69824', 1.32);
      }
    }
  }

  function executeEchoSlash(tr) {
    tr.fired = true;
    tr.life = Math.min(tr.life, 1.15);
    state.slashArcs.push({
      x1: tr.x1, y1: tr.y1, x2: tr.x2, y2: tr.y2,
      life: 0.44, maxLife: 0.44, width: 17, color: '#e8b954', isEcho: true
    });
    var midX = (tr.x1 + tr.x2) * 0.5;
    var midY = (tr.y1 + tr.y2) * 0.5;
    var ang = Math.atan2(tr.y2 - tr.y1, tr.x2 - tr.x1);
    spawnParticles(midX, midY, 16, '#d69824', 65, 220, 2, 5, 80, ang, 1.2);

    // 引爆挂载在此道剑痕上的所有交错墨莲印！
    for (var ln = state.lotusNodes.length - 1; ln >= 0; ln--) {
      var node = state.lotusNodes[ln];
      if (!node.detonated && (node.trailA === tr || node.trailB === tr)) {
        detonateLotusNode(node);
        state.lotusNodes.splice(ln, 1);
      }
    }

    var hitCount = 0;
    for (var prIdx = 0; prIdx < state.projectiles.length; prIdx++) {
      var pr = state.projectiles[prIdx];
      if (!pr.deflected && pointToSegmentDist(pr.x, pr.y, tr.x1, tr.y1, tr.x2, tr.y2) <= pr.r + 28) {
        deflectProjectile(pr, true, false);
        hitCount++;
      }
    }

    var echoTargets = state.enemies.slice();
    for (var i = 0; i < echoTargets.length; i++) {
      var en = echoTargets[i];
      var curIdx = state.enemies.indexOf(en);
      if (curIdx < 0) continue;
      if (pointToSegmentDist(en.x, en.y, tr.x1, tr.y1, tr.x2, tr.y2) <= en.r + 26) {
        if (en.type === 'umbrella' && en.shieldIntact) {
          en.shieldIntact = false;
          global.BladeAudio.playUmbrellaBreak();
          spawnParticles(en.x, en.y, 18, '#d43828', 80, 240, 2, 5.5, 220, ang, 1.3);
          spawnFloatingText(en.x, en.y - 28, '回响破伞！', '#d69824', 1.15);
        }
        if (en.type === 'boss' && en.shieldIntact) {
          en.hurtFlash = 0.14;
          spawnParticles(en.x, en.y, 12, '#e8b954', 70, 200, 2, 5, 160, ang, 1.1);
        } else {
          damageEnemy(en, curIdx, 1, ang, true);
          hitCount++;
        }
      }
    }

    for (var epi = 0; epi < state.props.length; epi++) {
      var epr = state.props[epi];
      if (epr && epr.intact && pointToSegmentDist(epr.x, getPropCenterY(epr), tr.x1, tr.y1, tr.x2, tr.y2) <= epr.r + 28) {
        detonateProp(epr, ang, false);
        hitCount++;
      }
    }

    if (hitCount > 0) {
      state.score += hitCount * 90;
      if (state.player) {
        state.player.focus = Math.min(1.0, state.player.focus + 0.22);
      }
      addTrauma(0.32);
      spawnFloatingText(midX, midY + 14, '一刃回响  +' + hitCount * 90, '#995115', 1.05);
      syncHud();
    }
  }

  // ==================== 《武士零》范式：随时出刀（0 无敌）、红光拼刀受创、凝神慢镜稀缺 ====================
  function isRedLethalAttack(en) {
    if (!en || en.hp <= 0 || en.stunTimer > 0) return false;
    if ((en.type === 'footman' || en.type === 'umbrella') && en.aiState === 'lunge') return true;
    if (en.type === 'boss' && en.aiState === 'iaido_dash') return true;
    if (en.type === 'assassin' && en.aiState === 'windup' && en.telegraphTimer <= ASSASSIN_PARRY_WINDOW) return true;
    return false;
  }

  // 瞄准线预警与实战斩击碰撞共用同一截断判据：杜绝破绽假警、背身闪避误判与长锋印宽度失配！
  function findDashBlocker(startX, startY, endX, endY, angle) {
    var dashDirX = Math.cos(angle);
    var dashDirY = Math.sin(angle);
    var widthBonus = hasSeal('chang') ? 8 : 0;
    var bestDist = Infinity;
    var best = null;
    for (var i = 0; i < state.enemies.length; i++) {
      var ben = state.enemies[i];
      if (!ben || ben.hp <= 0 || ben.stunTimer > 0) continue;
      var proj = (ben.x - startX) * dashDirX + (ben.y - startY) * dashDirY;
      if (proj <= 0) continue;
      var redLethal = isRedLethalAttack(ben);
      var hitMargin = (redLethal ? 24 : 26) + (redLethal ? 0 : widthBonus);
      if (pointToSegmentDist(ben.x, ben.y, startX, startY, endX, endY) <= ben.r + hitMargin) {
        var hasFlaw = ben.flawTimer > 0;
        var playerInFront = (startX - ben.x) * ben.facing > -6;
        var fromFront = playerInFront && (dashDirX * ben.facing < -0.25) && (Math.abs(dashDirY) < 0.72);
        var shieldBlock = !hasFlaw && ((ben.type === 'umbrella' && ben.shieldIntact && fromFront) || (ben.type === 'boss' && ben.shieldIntact));
        if (redLethal || shieldBlock) {
          var d = Math.hypot(ben.x - startX, ben.y - startY);
          if (d < bestDist) {
            bestDist = d;
            var stopD = Math.max(8, d - ben.r - (redLethal ? 16 : 14));
            var bVx = -dashDirX * (redLethal ? 285 : 265);
            var bVy = redLethal ? -190 : -175;
            best = {
              x: clamp(startX + dashDirX * stopD, ARENA_MIN_X, ARENA_MAX_X),
              y: clamp(startY + dashDirY * stopD, ARENA_MIN_Y, ARENA_MAX_Y),
              bounceVx: bVx,
              bounceVy: bVy,
              enemy: ben,
              isRedClash: redLethal,
              reboundAngle: Math.atan2(bVy, bVx)
            };
          }
        }
      }
    }
    return best;
  }

  function isLightDashMode() {
    return false;
  }

  function computeDashEndpoint(p, angle, lockedTarget) {
    var reachMult = hasSeal('chang') ? 1.22 : 1.0;
    var drillChainAssist = !!(state.drill && state.drill.active && state.drill.step === 'chain' && state.drill.chainProgress > 0);
    var fullDist = Math.round(185 * reachMult);
    var baseDist = fullDist;
    if (lockedTarget && lockedTarget.dist) {
      var lockedCap = drillChainAssist ? Math.round(265 * reachMult) : Math.round(225 * reachMult);
      baseDist = clamp(lockedTarget.dist + 42, 88, lockedCap);
      // 场上已有 ≥2 条回响剑痕时，避免近身锁敌截短第 3 刀导致无法闭合三角结阵（穿敌而过顺手闭阵！）
      if (baseDist < fullDist && state.echoTrails.length >= 2 && state.triSealCooldown <= 0) {
        var shortX = clamp(p.x + Math.cos(angle) * baseDist, ARENA_MIN_X, ARENA_MAX_X);
        var shortY = clamp(p.y + Math.sin(angle) * baseDist, ARENA_MIN_Y, ARENA_MAX_Y);
        var fullX = clamp(p.x + Math.cos(angle) * fullDist, ARENA_MIN_X, ARENA_MAX_X);
        var fullY = clamp(p.y + Math.sin(angle) * fullDist, ARENA_MIN_Y, ARENA_MAX_Y);
        if (!findTriSealCandidate(p.x, p.y, shortX, shortY, null, true) &&
            findTriSealCandidate(p.x, p.y, fullX, fullY, null, true)) {
          baseDist = fullDist;
        }
      }
    }
    return {
      x: clamp(p.x + Math.cos(angle) * baseDist, ARENA_MIN_X, ARENA_MAX_X),
      y: clamp(p.y + Math.sin(angle) * baseDist, ARENA_MIN_Y, ARENA_MAX_Y)
    };
  }

  function hasCombatTargetAlongDash(startX, startY, endX, endY) {
    var widthBonus = hasSeal('chang') ? 8 : 0;
    for (var i = 0; i < state.projectiles.length; i++) {
      var pr = state.projectiles[i];
      if (!pr.deflected && pointToSegmentDist(pr.x, pr.y, startX, startY, endX, endY) <= pr.r + 32 + widthBonus) {
        return true;
      }
    }
    for (var j = 0; j < state.enemies.length; j++) {
      var en = state.enemies[j];
      if (en && en.hp > 0 && pointToSegmentDist(en.x, en.y, startX, startY, endX, endY) <= en.r + 28 + widthBonus) {
        return true;
      }
    }
    for (var pi = 0; pi < state.props.length; pi++) {
      var prp = state.props[pi];
      if (prp && prp.intact && pointToSegmentDist(prp.x, getPropCenterY(prp), startX, startY, endX, endY) <= prp.r + 26 + widthBonus) {
        return true;
      }
    }
    return false;
  }

  function tryExecuteDash(angle, lockedTarget) {
    var p = state.player;
    if (!p || state.mode !== 'playing') return false;
    if (p.dashCooldown > 0 || p.dashAnim) {
      queueBufferedAction('dash', angle);
      return false;
    }

    dismissBannerEarly();
    noteActionUsed();
    state.bufferedDash = null;
    if (!state.ch2CoachActive) state.cueTimer = 0;

    var startX = clamp(p.x, ARENA_MIN_X, ARENA_MAX_X);
    var startY = clamp(p.y, ARENA_MIN_Y, ARENA_MAX_Y);
    var endPt = computeDashEndpoint(p, angle, lockedTarget);
    var endX = endPt.x;
    var endY = endPt.y;

    // 向下斜斩/纵斩时若身处上层平台，自动开启穿台落刃，彻底消除卡台
    var upperPl = Math.sin(angle) > 0.32 ? getStandingUpperPlatform(p) : null;
    if (upperPl) {
      p.dropThroughY = upperPl.y;
      p.dropThroughTimer = 0.28;
    }

    // 核心规则：随时可斩（绝无蓝条卡死），但出刀本身 0 无敌帧！出刀打断弹反架势；空挥硬直 0.24s 且不续滞空，命中才享极速连斩！
    // 先记录起手瞬间的真实滞空状态（必须在 p.grounded = false 之前采样，根治孤鸿印平地恒双伤！）
    var startedAirborne = isPlayerAirborne(p);
    p.parryTimer = 0;
    p.dashCooldown = 0.24;
    p.hangTimer = 0;
    p.grounded = false;

    var hasPrevTrail = state.echoTrails.length > 0;

    // 预判是否撞上红光突刺（硬撞受创）或正面铁伞/Boss墨铠（截断反弹）
    var batch = { kills: 0, points: 0, x: 0, y: 0, boss: false };
    state.dashBatch = batch;
    var res = resolveDashCollisions(p, startX, startY, endX, endY, angle, startedAirborne);
    state.dashBatch = null;
    if (batch.kills) announceKills(batch, false);
    if (res.blockStop) {
      endX = res.blockStop.x;
      endY = res.blockStop.y;
    }

    var airHangBoost = hasSeal('hong') && (startedAirborne || endY < startY - 14);
    if (res.clashHit) {
      p.dashCooldown = 0.28;
      p.hangTimer = 0;
    } else if (res.iaiTriggered) {
      p.dashCooldown = 0.04;
      p.hangTimer = airHangBoost ? 0.61 : 0.42;
    } else if (res.hitSomething) {
      p.dashCooldown = 0.095;
      p.hangTimer = airHangBoost ? 0.52 : 0.36;
    } else if (res.blockStop) {
      p.dashCooldown = 0.20;
      p.hangTimer = 0.12;
    }

    var bounceVx = res.blockStop ? res.blockStop.bounceVx : (res.phasePushback ? res.phasePushback.bounceVx : null);
    var bounceVy = res.blockStop ? res.blockStop.bounceVy : (res.phasePushback ? res.phasePushback.bounceVy : null);

    p.dashAnim = {
      x1: startX, y1: startY, x2: endX, y2: endY,
      angle: angle,
      elapsed: 0,
      dur: 0.048,
      bounceVx: bounceVx,
      bounceVy: bounceVy
    };

    state.slashArcs.push({
      x1: startX, y1: startY, x2: endX, y2: endY,
      life: res.iaiTriggered ? 0.44 : 0.34,
      maxLife: res.iaiTriggered ? 0.44 : 0.34,
      width: res.iaiTriggered ? 22 : (res.clashHit ? 11 : 14),
      color: res.iaiTriggered ? '#e8b954' : (res.clashHit ? '#8a231a' : '#d43828'),
      isEcho: false, isLight: false
    });

    p.facing = Math.cos(angle) >= 0 ? 1 : -1;
    p.scaleX = 1.46;
    p.scaleY = 0.64;
    p.bladeFlashTimer = 0.28;

    if (!res.clashHit && !res.iaiTriggered) {
      global.BladeAudio.playSlash(1.0);
      addTrauma(0.18);
    }
    spawnParticles(startX, startY, 11, '#161a21', 55, 195, 2, 5, 120, angle + Math.PI, 0.9);

    var newTrail = null;
    var triSealFired = false;
    if (!res.blockStop && !res.clashHit) {
      var trailLifeBonus = (state.runType === 'endless' && state.activeBloodOath && state.activeBloodOath.trailLifeBonus) ? state.activeBloodOath.trailLifeBonus : 0;
      var inTriDrill = !!(state.drill && state.drill.active && state.drill.step === 'triseal');
      var trailMaxL = (inTriDrill ? 5.6 : 3.2) + trailLifeBonus;
      newTrail = {
        x1: startX, y1: startY, x2: endX, y2: endY,
        life: trailMaxL, maxLife: trailMaxL,
        didHit: !!(res.hitSomething || res.deflectedCount || inTriDrill),
        triggered: false, delay: 0, fired: false, triUsed: false
      };
      // 先压入新剑痕，优先检测「三痕成阵 · 墨狱封杀」（3 条活跃剑痕围成闭合三角形！）
      state.echoTrails.push(newTrail);
      triSealFired = checkAndTriggerTriSeal(newTrail);

      if (!triSealFired) {
        // 检测是否与现存回响剑痕物理交错（至少有一道剑痕真正命中过目标，防止空挥刷墨莲！）
        var crossedAny = false;
        for (var et = 0; et < state.echoTrails.length - 1; et++) {
          var oldTr = state.echoTrails[et];
          if (oldTr.life <= 0.1 || oldTr.triUsed) continue;
          if (!newTrail.didHit && !oldTr.didHit) continue;
          var hitPt = segmentsIntersect(startX, startY, endX, endY, oldTr.x1, oldTr.y1, oldTr.x2, oldTr.y2);
          if (hitPt) {
            var lNode = { x: hitPt.x, y: hitPt.y, trailA: oldTr, trailB: newTrail, life: 1.8, maxLife: 1.8, detonated: false };
            state.lotusNodes.push(lNode);
            crossedAny = true;
            if (!oldTr.triggered) {
              oldTr.triggered = true;
              oldTr.delay = 0.08;
              oldTr.life = Math.max(oldTr.life, 0.6);
            } else if (oldTr.fired) {
              detonateLotusNode(lNode);
            } else {
              oldTr.delay = Math.min(oldTr.delay, 0.08);
            }
          }
        }
        if (crossedAny) {
          global.BladeAudio.playEchoResonance(state.combo + 2);
        }
      }
      if (state.echoTrails.length > 3) {
        // 优先淘汰已打出/已结阵的旧痕。
        var used = state.echoTrails.findIndex(function (t) { return t.fired || t.triUsed; });
        state.echoTrails.splice(used >= 0 ? used : 0, 1);
      }
    }

    // 双莲印：每第 3 刀命中释出金色回响剑气波！
    if (hasSeal('lian') && res.hitSomething && !res.clashHit) {
      state.dashStrikeCounter += 1;
      if (state.dashStrikeCounter % 3 === 0) {
        fireLotusInkWave(endX, endY, angle);
        if (hasSeal('hong') && startedAirborne) {
          triggerSealSynergyBanner('lian', 'hong', false);
        }
      }
    }

    // 命中目标/弹反飞矢时唤醒旧剑痕
    if (!triSealFired && hasPrevTrail && res.hitSomething && !res.deflectedCount && !res.clashHit) {
      triggerEchoResonance(false, newTrail);
    }

    // 第一折新手演练 Step 1：连续划斩进度判定（命中后趁滞空/连段窗口续划第二刀！）
    if (state.drill && state.drill.active && state.drill.step === 'chain' && state.drill.transitionTimer <= 0) {
      var dr = state.drill;
      if (res.killCount > 0) {
        if (dr.chainProgress === 0) {
          dr.chainProgress = 1;
          dr.chainWindowTimer = 2.6;
          if (p) p.hangTimer = Math.max(p.hangTimer, 0.56);
          dr.feedbackText = '连斩 1/2 · 趁滞空再划一刀！';
          dr.feedbackTone = 'good';
          spawnFloatingText(endX, endY - 46, '连斩 1/2 · 续划下一刀！', '#d69824', 1.12);
          if (state.enemies.length === 0) {
            spawnDrillChainDummies();
          }
        } else if (dr.chainWindowTimer > 0) {
          dr.chainProgress = dr.chainTarget;
          dr.chainWindowTimer = 0;
          dr.progressText = '';
          dr.transitionTimer = 0.85;
          dr.feedbackText = '连斩成势！接下来学招牌技「三痕成阵」';
          dr.feedbackTone = 'good';
          state.enemies = [];
          global.BladeAudio.playLotusBurst();
          spawnParticles(endX, endY, 22, '#e8b954', 75, 240, 2.5, 5.5, 95);
          spawnFloatingText(endX, endY - 52, '连斩成势！', '#b4261a', 1.24);
        }
        syncDrillUI();
      } else if (!res.hitSomething && dr.chainProgress > 0) {
        dr.feedbackText = '空挥露破绽 · 瞄准木傀再划！';
        dr.feedbackTone = 'warn';
        syncDrillUI();
      }
    }

    syncHud();
    return true;
  }

  function resolveDashCollisions(p, startX, startY, endX, endY, angle, wasAirborne) {
    var hitSomething = false;
    var deflectedCount = 0;
    var killCount = 0;
    var iaiTriggered = false;
    var dashDirX = Math.cos(angle);
    var widthBonus = hasSeal('chang') ? 8 : 0;
    var airborneBonus = !!(hasSeal('hong') && wasAirborne);
    var phasePushback = null;

    // 第一遍：与瞄准线预警共用 findDashBlocker——优先识别「红光出招硬撞」或「无破绽正面铁伞/Boss墨铠格挡」
    var blocker = findDashBlocker(startX, startY, endX, endY, angle);
    var blockerEn = blocker ? blocker.enemy : null;
    var clashHit = blocker ? !!blocker.isRedClash : false;
    var blockStop = blocker ? {
      x: blocker.x,
      y: blocker.y,
      bounceVx: blocker.bounceVx,
      bounceVy: blocker.bounceVy
    } : null;

    var effEndX = blockStop ? blockStop.x : endX;
    var effEndY = blockStop ? blockStop.y : endY;

    for (var prIdx = 0; prIdx < state.projectiles.length; prIdx++) {
      var pr = state.projectiles[prIdx];
      if (pr.deflected) continue;
      if (pointToSegmentDist(pr.x, pr.y, startX, startY, effEndX, effEndY) <= pr.r + 30 + widthBonus) {
        deflectProjectile(pr, true, false);
        deflectedCount++;
        hitSomething = true;
      }
    }
    if (deflectedCount > 0) {
      grantParryReward(p, true, deflectedCount, false);
    }

    if (blockerEn) {
      if (clashHit) {
        state.clashCount += 1;
        if (global.BladeAudio.playRedClash) global.BladeAudio.playRedClash();
        else global.BladeAudio.playClangBlocked();
        spawnParticles(effEndX, effEndY, 18, '#ff3b2f', 95, 290, 2.5, 5.5, 190);
        spawnParticles(effEndX, effEndY, 12, '#ffd166', 80, 240, 2, 4.5, 180);
        spawnFloatingText(
          blockerEn.x, blockerEn.y - 38,
          isTouchPrimary ? '硬撞红光！轻点弹反' : '硬撞红光！空格弹反',
          '#a62519', 1.06
        );
        hurtPlayer(blockerEn.x, blockerEn);
      } else {
        blockerEn.hurtFlash = 0.14;
        global.BladeAudio.playClangBlocked();
        addTrauma(0.36);
        triggerHitstop(0.055);
        spawnParticles(blockerEn.x + blockerEn.facing * 16, blockerEn.y, 16, '#e8b954', 95, 280, 2, 5, 200);
        spawnFloatingText(
          blockerEn.x, blockerEn.y - 34,
          blockerEn.type === 'boss' ? '弹金箭破甲' : '绕背或纵斩',
          '#a62519', 0.92
        );
      }
    }

    // 第二遍：使用安全快照遍历，避免链式结算造成下标偏移！
    if (!clashHit) {
      // 场景可劈裂朱砂油灯 / 玄墨陶坛：划斩途经即刻轰然炸裂并刷新滞空与冲刺！
      for (var pri = 0; pri < state.props.length; pri++) {
        var prop = state.props[pri];
        if (!prop || !prop.intact) continue;
        if (pointToSegmentDist(prop.x, getPropCenterY(prop), startX, startY, effEndX, effEndY) <= prop.r + 28 + widthBonus) {
          if (detonateProp(prop, angle, true)) {
            hitSomething = true;
          }
        }
      }

      var dashTargets = state.enemies.slice();
      for (var i = 0; i < dashTargets.length; i++) {
        var en = dashTargets[i];
        var curIdx = state.enemies.indexOf(en);
        if (curIdx < 0) continue;
        if (en === blockerEn || isRedLethalAttack(en)) continue;
        if (pointToSegmentDist(en.x, en.y, startX, startY, effEndX, effEndY) <= en.r + 26 + widthBonus) {
          var isFlawed = en.flawTimer > 0;
          var playerInFront = (startX - en.x) * en.facing > -6;
          var fromFront = playerInFront && (dashDirX * en.facing < -0.25) && (Math.abs(Math.sin(angle)) < 0.72);
          if (!isFlawed && ((en.type === 'umbrella' && en.shieldIntact && fromFront) || (en.type === 'boss' && en.shieldIntact))) {
            continue;
          }
          if (en.type === 'umbrella' && en.shieldIntact) {
            en.shieldIntact = false;
            global.BladeAudio.playUmbrellaBreak();
            spawnParticles(en.x, en.y, 18, '#d43828', 85, 250, 2.5, 5.5, 220, angle, 1.4);
          }

          var dmgRes = null;
          if (isFlawed) {
            en.flawTimer = 0;
            iaiTriggered = true;
            state.iaiCleaves += 1;
            var oathFlawMult = (state.runType === 'endless' && state.activeBloodOath && state.activeBloodOath.flawDamageMult) ? state.activeBloodOath.flawDamageMult : 1.0;
            var iaiDmg = Math.ceil((2 + (airborneBonus ? 1 : 0)) * oathFlawMult);
            if (en.type === 'boss' && en.shieldIntact) {
              crackBossArmor(en, curIdx, angle);
            } else {
              dmgRes = damageEnemy(en, curIdx, iaiDmg, angle, false);
            }
            if (global.BladeAudio.playIaiCleave) global.BladeAudio.playIaiCleave();
            triggerHitstop(0.058);
            addTrauma(0.46);
            triggerFlash('#fff2d0', 0.34, false);
            spawnParticles(en.x, en.y, 26, '#d43828', 90, 320, 2.5, 6.5, 130, angle, 1.0);
            spawnParticles(en.x, en.y, 18, '#e8b954', 80, 280, 2, 5.5, 95, angle, 1.2);
            state.combo += 2;
            state.comboTimer = 3.4;
            if (state.combo > state.maxCombo) state.maxCombo = state.combo;
            updateComboMilestones();
            var iaiPts = Math.round(260 * getRunDiffConfig().scoreMult * oathFlawMult * getOathScoreMult('kill'));
            state.score += iaiPts;
            if (state.dashBatch) state.dashBatch.points += iaiPts;
            p.focus = Math.min(1.0, p.focus + (hasSeal('hui') ? 0.90 : 0.55));
            spawnFloatingText(en.x, en.y - 44, '居合 · 破绽斩！', '#b4261a', 1.28);

            if (hasSeal('xue') && state.iaiCleaves % 3 === 0) {
              if (hasSeal('zhe')) triggerSealSynergyBanner('xue', 'zhe', false);
              else if (hasSeal('chang')) triggerSealSynergyBanner('xue', 'chang', false);
              if (state.runDifficulty !== 'shura' && p.hp < p.maxHp) {
                p.hp = Math.min(p.maxHp, p.hp + 1);
                spawnFloatingText(p.x, p.y - 54, '血墨归瓣 +1', '#d43828', 1.16);
              } else {
                state.surgeMax = Math.max(state.surgeMax, 2.5);
                state.surgeTime = Math.max(state.surgeTime, 2.5);
                spawnFloatingText(p.x, p.y - 54, '血墨剑意 · 无尽慢镜！', '#d69824', 1.14);
              }
            }
          } else {
            var baseDmg = 1 + (airborneBonus ? 1 : 0);
            dmgRes = damageEnemy(en, curIdx, baseDmg, angle, false);
            if (en.hp > 0 && en.type === 'umbrella' && !en.shieldIntact) {
              applyFlawMarks(en.x, en.y, 80, 1, en);
            }
          }

          if (dmgRes && dmgRes.pushback) phasePushback = dmgRes.pushback;
          if (en.hp <= 0) {
            killCount++;
            if (airborneBonus && state.combo >= 5) {
              var airPts = Math.round(80 * getRunDiffConfig().scoreMult);
              state.score += airPts;
              if (state.dashBatch) state.dashBatch.points += airPts;
            }
          }
          hitSomething = true;
        }
      }
    }

    if (hitSomething && !deflectedCount) {
      // 击杀回复 38% 凝神慢镜（连斩多杀叠加），破盾/非致死命中回 24%，保持慢镜资源珍贵！
      var oathFocusBonus = (state.runType === 'endless' && state.activeBloodOath && state.activeBloodOath.focusOnKillBonus) ? state.activeBloodOath.focusOnKillBonus : 0;
      var focusGain = killCount > 0 ? Math.min(1.0, (0.38 + oathFocusBonus) * killCount) : 0.24;
      p.focus = Math.min(1.0, p.focus + focusGain);
    }
    if (killCount >= 2) {
      var multiBonus = Math.round(killCount * 120 * getRunDiffConfig().scoreMult);
      state.score += multiBonus;
      state.dashBatch.points += multiBonus;
    }
    if (deflectedCount > 0) {
      spawnFloatingText(effEndX, effEndY - 22, deflectedCount > 1 ? deflectedCount + ' 箭齐返！' : '绝影弹反！', '#d69824', 1.15);
    }
    return { hitSomething: hitSomething, killCount: killCount, deflectedCount: deflectedCount, iaiTriggered: iaiTriggered, blockStop: blockStop, clashHit: clashHit, phasePushback: phasePushback };
  }

  // ==================== 统一圆斩弹反与反击结算 ====================
  function counterAttackEnemy(en, idx, p) {
    if (!en || idx < 0 || idx >= state.enemies.length) return false;
    var ang = Math.atan2(en.y - p.y, en.x - p.x);
    if (en.type === 'assassin' && (en.aiState === 'windup' || en.aiState === 'lunge' || en.aiState === 'idle')) {
      en.stunTimer = 1.4;
      // 精准弹反影刃突袭直接绝影一击必杀，重赏高风险反制！
      damageEnemy(en, idx, en.hp, ang, false);
      return true;
    } else if (en.type === 'umbrella') {
      var hadShield = en.shieldIntact;
      en.shieldIntact = false;
      en.stunTimer = hadShield ? 1.25 : 1.15;
      en.aiState = 'idle';
      en.vx = 0;
      if (hadShield) {
        global.BladeAudio.playUmbrellaBreak();
        spawnParticles(en.x, en.y, 20, '#d43828', 95, 270, 2.5, 5.5, 220, ang, 1.5);
        spawnFloatingText(en.x, en.y - 30, '圆斩震伞！', '#d69824', 1.15);
        applyFlawMarks(en.x, en.y, 120, 1, en);
      } else {
        spawnFloatingText(en.x, en.y - 30, '弹反破招！', '#d69824', 1.15);
        damageEnemy(en, idx, 1, ang, false);
        if (en.hp > 0) applyFlawMarks(en.x, en.y, 120, 1, en);
      }
      return true;
    } else if (en.type === 'footman' || en.type === 'archer' || en.type === 'sorcerer') {
      damageEnemy(en, idx, 1, ang, false);
      return true;
    } else if (en.type === 'boss') {
      en.aiState = 'idle';
      en.aiTimer = 1.2;
      if (en.shieldIntact) crackBossArmor(en, idx, ang);
      else damageEnemy(en, idx, 1, ang, false);
      if (en.hp > 0) applyFlawMarks(en.x, en.y, 140, 1, en);
      return true;
    }
    return false;
  }

  // 预判瞄准线是否会撞上红光突刺或无破绽的正面铁伞/Boss 墨铠（与实战碰撞共享 findDashBlocker 单一真相源）
  function previewDashBlock(startX, startY, endX, endY, angle) {
    return findDashBlocker(startX, startY, endX, endY, angle);
  }

  function tryExecuteParry() {
    var p = state.player;
    if (!p || state.mode !== 'playing') return false;
    if (p.parryCooldown > 0) {
      queueBufferedAction('parry', null);
      return false;
    }
    dismissBannerEarly();
    noteActionUsed();
    // 严格区分：有效弹反窗 0.18s / 空按冷却 0.42s（回刃印缩减 25%，完美弹反缩减至 0.14s！）
    state.bufferedParryUntil = 0;
    p.parryTimer = 0.18;
    p.parryCooldown = hasSeal('hui') ? 0.31 : 0.42;
    state.parryLastTriggerMs = performance.now();
    p.scaleX = 1.28;
    p.scaleY = 0.82;
    global.BladeAudio.playSlash(0.75);

    var deflectedCount = 0;
    var perfectCounter = false;
    var lightCut = false;

    for (var i = 0; i < state.projectiles.length; i++) {
      var pr = state.projectiles[i];
      var prParryR = (pr.isDrillArrow || (pr.isCoachArrow && state.ch2CoachActive)) ? 104 : 88;
      if (!pr.deflected && Math.hypot(pr.x - p.x, pr.y - p.y) <= prParryR) {
        deflectProjectile(pr, true, false);
        deflectedCount++;
      }
    }

    var parryTargets = state.enemies.slice();
    for (var j = 0; j < parryTargets.length; j++) {
      var en = parryTargets[j];
      var curIdx = state.enemies.indexOf(en);
      if (curIdx < 0) continue;
      var d = Math.hypot(en.x - p.x, en.y - p.y);
      var blinkD = (en.type === 'assassin' && en.aiState === 'windup')
        ? Math.hypot(en.blinkTargetX - p.x, en.blinkTargetY - p.y)
        : Infinity;
      if (d <= 86 || blinkD <= ASSASSIN_PARRY_DIST) {
        var isAttacking = en.stunTimer <= 0 && (en.aiState === 'windup' || en.aiState === 'lunge');
        if (en.type === 'assassin' && en.stunTimer <= 0 && en.aiState === 'windup' && en.telegraphTimer <= ASSASSIN_PARRY_WINDOW) {
          if (counterAttackEnemy(en, curIdx, p)) perfectCounter = true;
        } else if (d <= 86 && en.type === 'boss' && en.stunTimer <= 0 && (en.aiState === 'iaido_dash' || (en.aiState === 'iaido_windup' && en.telegraphTimer <= 0.24))) {
          if (counterAttackEnemy(en, curIdx, p)) perfectCounter = true;
        } else if (d <= 86 && en.type === 'umbrella' && isAttacking) {
          if (counterAttackEnemy(en, curIdx, p)) perfectCounter = true;
        } else if (d <= 86 && en.type === 'footman' && isAttacking) {
          if (counterAttackEnemy(en, curIdx, p)) perfectCounter = true;
        } else if (d <= 86 && en.type === 'umbrella' && en.shieldIntact) {
          // 静止持伞铁傀不可空按弹反白嫖破盾：仅震退并提示时机
          en.hurtFlash = 0.12;
          global.BladeAudio.playClangBlocked();
          addTrauma(0.2);
          spawnParticles(en.x + en.facing * 14, en.y, 10, '#e8b954', 70, 190, 2, 4, 180);
          spawnFloatingText(en.x, en.y - 34, '绕背或等出招', '#a62519', 0.88);
          lightCut = true;
        } else if (d <= 86 && (en.type === 'footman' || en.type === 'archer' || en.type === 'sorcerer')) {
          // 静止杂兵仅触发「轻圆斩」收割，不白给完美弹反回血/满凝神/剑阵齐鸣
          var ang = Math.atan2(en.y - p.y, en.x - p.x);
          damageEnemy(en, curIdx, 1, ang, false);
          lightCut = true;
        }
      }
    }

    if (deflectedCount > 0 || perfectCounter) {
      grantParryReward(p, true, Math.max(1, deflectedCount), true);
    } else if (lightCut) {
      state.lightCutCount += 1;
      addTrauma(0.16);
      syncHud();
    } else {
      // 显式弹反时机反馈：区分「偏早」（威胁尚在逼近）与「偏晚」（刚受创或飞矢刚掠过）
      var earlyThreat = false;
      var lateArrow = false;
      for (var pi2 = 0; pi2 < state.projectiles.length; pi2++) {
        var pr2 = state.projectiles[pi2];
        if (pr2.deflected) continue;
        var pd = Math.hypot(pr2.x - p.x, pr2.y - p.y);
        var dot = (p.x - pr2.x) * pr2.vx + (p.y - pr2.y) * pr2.vy;
        if (dot > 0 && pd > 84 && pd <= 240) {
          earlyThreat = true;
          break;
        } else if (dot <= 0 && pd <= 125) {
          lateArrow = true;
        }
      }
      if (!earlyThreat) {
        for (var ei2 = 0; ei2 < state.enemies.length; ei2++) {
          var en2 = state.enemies[ei2];
          if (!en2 || en2.hp <= 0 || en2.stunTimer > 0) continue;
          if ((en2.aiState === 'windup' || en2.aiState === 'aim' || en2.aiState === 'iaido_windup') && Math.hypot(en2.x - p.x, en2.y - p.y) <= 200) {
            earlyThreat = true;
            break;
          }
        }
      }
      if (earlyThreat) {
        spawnFloatingText(p.x, p.y - 44, (state.drill && state.drill.active) ? '偏早 · 等箭入圈' : '偏早', '#b86b1b', 1.12);
        if (state.ch2CoachActive || (state.drill && state.drill.active && state.drill.step === 'parry')) {
          p.parryCooldown = Math.min(p.parryCooldown, 0.14);
          if (state.drill && state.drill.active) {
            state.drill.feedbackText = '偏早 · 等箭进入金圈再按！';
            state.drill.feedbackTone = 'warn';
            syncDrillUI();
          }
        }
      } else if (lateArrow || (performance.now() - state.lastHurtMs <= 340)) {
        spawnFloatingText(p.x, p.y - 44, (state.drill && state.drill.active) ? '偏晚 · 提前半拍' : '偏晚', '#a62519', 1.12);
        if (state.drill && state.drill.active && state.drill.step === 'parry') {
          state.drill.feedbackText = '偏晚 · 箭入金圈即刻弹反！';
          state.drill.feedbackTone = 'warn';
          syncDrillUI();
        }
      }
    }
    return true;
  }

  function grantParryReward(p, perfect, count, wakeAllEchoes) {
    state.cueTimer = 0;
    if (state.ch2CoachActive) {
      state.ch2CoachActive = false;
      state.ch2CoachArrow = null;
    }
    var inDrillParry = !!(state.drill && state.drill.active);
    if (!inDrillParry) {
      state.parries += count;
      if (perfect) state.perfectParryCount += count;
    }
    if (perfect) {
      spawnFloatingText(p.x, p.y - 46, '完美弹反!', '#d69824', 1.24);
    }
    p.charges = p.maxCharges;
    if (wakeAllEchoes) {
      // 主动轻点/空格弹反：满回慢镜 + 缩减连弹冷却 + 每 5 次主动弹反回 1 瓣（修罗 1 瓣档天然无回血）
      var prevDelib = state.deliberateParries;
      state.deliberateParries += count;
      p.focus = 1.0;
      p.parryCooldown = Math.min(p.parryCooldown, hasSeal('hui') ? 0.105 : 0.14);
      p.invulnTimer = Math.max(p.invulnTimer, 0.30);
      if (state.runDifficulty !== 'shura' && p.hp < p.maxHp && Math.floor(prevDelib / 5) < Math.floor(state.deliberateParries / 5)) {
        p.hp = Math.min(p.maxHp, p.hp + 1);
        spawnFloatingText(p.x, p.y - 46, '花瓣回复 +1', '#d43828', 1.12);
      }
    } else {
      // 划斩顺手劈箭：回 55% 慢镜（回刃印 +45% 至满），极短防连箭擦伤保护
      p.focus = Math.min(1.0, p.focus + (hasSeal('hui') ? 1.0 : 0.55 * count));
      p.invulnTimer = Math.max(p.invulnTimer, 0.12);
    }
    if (perfect) {
      p.perfectParryFlash = 0.11;
      // 完美弹反 80ms 1.06x 弹性微变焦特写 + 书法毛笔「弹！」光环 + 金红火花爆裂
      state.parryZoomTimer = 0.08;
      state.parryZoomDur = 0.08;
      state.parryZoomPeak = 1.06;
      state.parryHalos.push({ x: p.x, y: p.y, life: 0.44, maxLife: 0.44 });
      spawnParticles(p.x, p.y, 18, '#ffd866', 110, 340, 2.0, 5.2, 105);
      spawnParticles(p.x, p.y, 14, '#e63a26', 95, 300, 2.0, 4.8, 120);
    }
    state.combo += (perfect ? 2 : 1) + Math.max(0, count - 1);
    state.comboTimer = 3.4;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    updateComboMilestones();
    if (!inDrillParry) {
      state.score += Math.round(((perfect ? 180 : 120) * count + state.combo * 25) * getRunDiffConfig().scoreMult * getOathScoreMult('parry'));
    }
    state.camTargetZoom = Math.max(state.camTargetZoom, 1.055);
    var parryHs = perfect ? 0.085 : 0.06;
    state.lastParryHitstopMs = Math.round(parryHs * 1000);
    triggerHitstop(parryHs);
    triggerHaptic(perfect ? 11 : 7);
    addTrauma(perfect ? 0.54 : 0.36);
    triggerFlash('#fff7dd', 0.48, false);
    global.BladeAudio.playParry(perfect);

    // 居合破绽印记：每次成功弹反均在 240px 内存活敌人身上烙下旋转朱砂「破绽」环！
    applyFlawMarks(p.x, p.y, 240, 3, null);

    // 惊蛰印：成功弹反迸发 165px 雷墨震环，震伤近敌并悉数烙「破绽」！
    if (hasSeal('zhe')) {
      state.shockwaveRings.push({ x: p.x, y: p.y, life: 0.46, maxLife: 0.46, maxR: 165 });
      if (global.BladeAudio.playShockwaveBell) global.BladeAudio.playShockwaveBell();
      spawnFloatingText(p.x, p.y - 58, '惊蛰 · 雷墨震！', '#b4261a', 1.15);
      if (hasSeal('hui')) triggerSealSynergyBanner('zhe', 'hui', false);
      else if (hasSeal('chang')) triggerSealSynergyBanner('zhe', 'chang', false);
      var zheTargets = state.enemies.slice();
      for (var zi = 0; zi < zheTargets.length; zi++) {
        var zen = zheTargets[zi];
        var zIdx = state.enemies.indexOf(zen);
        if (zIdx < 0) continue;
        if (Math.hypot(zen.x - p.x, zen.y - p.y) <= zen.r + 165) {
          var zAng = Math.atan2(zen.y - p.y, zen.x - p.x);
          if (!(zen.type === 'boss' && zen.shieldIntact)) {
            damageEnemy(zen, zIdx, 1, zAng, true);
          }
          if (zen.hp > 0) applyFlawMarks(zen.x, zen.y, 60, 1, zen);
        }
      }
    }

    triggerEchoResonance(!!wakeAllEchoes);
    syncHud();
  }

  function deflectProjectile(pr, perfect, grantStandaloneReward) {
    pr.deflected = true;
    if (pr.isCoachArrow) {
      pr.isCoachArrow = false;
      state.ch2CoachActive = false;
      state.ch2CoachArrow = null;
      state.cueTimer = 0;
    }
    if (state.drill && state.drill.active && state.drill.step === 'parry' && pr.isDrillArrow) {
      pr.isDrillArrow = false;
      var drp = state.drill;
      drp.parryProgress = Math.min(drp.parryTarget, drp.parryProgress + 1);
      if (drp.parryProgress >= drp.parryTarget) {
        drp.step = 'done';
        drp.transitionTimer = 0.95;
        drp.feedbackText = '完美弹反 2/2！演练通关';
        drp.feedbackTone = 'good';
      } else {
        drp.feedbackText = '完美弹反 1/2！再来一箭感受实速';
        drp.feedbackTone = 'good';
      }
      syncDrillUI();
    }
    pr.color = '#d69824';
    var nearest = null;
    // 若为墨符咒师放出的追踪墨符弹，弹反后优先直锁施咒者反杀！
    if (pr.isTalisman && pr.owner && pr.owner.hp > 0 && state.enemies.indexOf(pr.owner) !== -1) {
      nearest = pr.owner;
    } else {
      var bestD = Infinity;
      for (var i = state.enemies.length - 1; i >= 0; i--) {
        var en = state.enemies[i];
        if (!en || en.hp <= 0) continue;
        var d = Math.hypot(en.x - pr.x, en.y - pr.y);
        if (d < bestD) { bestD = d; nearest = en; }
      }
    }
    var ang = nearest ? Math.atan2(nearest.y - pr.y, nearest.x - pr.x) : Math.atan2(-pr.vy, -pr.vx);
    var sp = Math.hypot(pr.vx, pr.vy) * (pr.isTalisman ? 3.2 : 2.18);
    var minSp = pr.isTalisman ? 620 : 540;
    pr.vx = Math.cos(ang) * Math.max(minSp, sp);
    pr.vy = Math.sin(ang) * Math.max(minSp, sp);
    pr.life = 2.2;
    spawnParticles(pr.x, pr.y, pr.isTalisman ? 22 : 16, '#e8b954', 90, 290, 2, 5, 120);

    if (grantStandaloneReward) {
      grantParryReward(state.player, perfect, 1, true);
    }
  }

  function crackBossArmor(en, idx, hitAngle, breakAll) {
    en.armorHits = breakAll ? 0 : (en.armorHits - 1);
    triggerHitstop(breakAll ? 0.13 : 0.11);
    addTrauma(breakAll ? 0.88 : 0.75);
    if (en.armorHits <= 0) {
      en.shieldIntact = false;
      en.stunTimer = breakAll ? 2.85 : 2.25;
      state.projectiles.forEach(function (arrow) { if (!arrow.deflected) arrow.life = 0; });
      state.skyBlades.length = 0;
      state.player.charges = state.player.maxCharges;
      state.player.focus = 1;
      state.player.invulnTimer = Math.max(state.player.invulnTimer, 0.58);
      en.stunDmgTaken = 0;
      triggerFlash('#161a21', 0.52, true);
      global.BladeAudio.playParry(true);
      spawnParticles(en.x, en.y, breakAll ? 44 : 34, '#e8b954', 95, 340, 3, 7.5, 160);
      spawnFloatingText(en.x, en.y - 48, breakAll ? '三痕封铠 · 破甲追斩！' : '破甲 · 追斩！', '#d43828', breakAll ? 1.32 : 1.25);
      if (breakAll) {
        applyFlawMarks(en.x, en.y, 92, 1, en);
      }
      damageEnemy(en, idx, breakAll ? 2 : 1, hitAngle, false);
    } else {
      en.hurtFlash = 0.2;
      triggerFlash('#fff6d6', 0.42, false);
      global.BladeAudio.playParry(true);
      spawnParticles(en.x, en.y, 22, '#e8b954', 80, 260, 2, 6, 160);
      spawnFloatingText(en.x, en.y - 44, '再弹一箭 或 三痕全破', '#d69824', 1.15);
      syncHud();
    }
  }

  function announceKills(batch, echo) {
    var multi = batch.kills > 1;
    var hs = batch.boss ? 0.13 : (multi ? 0.074 : (echo ? 0.052 : 0.042));
    state.lastKillHitstopMs = Math.round(hs * 1000);
    triggerHitstop(hs);
    addTrauma(batch.boss ? 0.75 : (multi ? 0.40 : (echo ? 0.25 : 0.18)));
    if (batch.boss) triggerFlash('#161a21', 0.42, true);
    else if (multi || echo) triggerFlash('#fff2d5', 0.16, false);
    state.camTargetZoom = Math.max(state.camTargetZoom, batch.boss ? 1.12 : (multi ? 1.065 : 1.032));
    global.BladeAudio.playKill(state.combo, multi || batch.boss);
    triggerHaptic(batch.boss ? [10, 22, 14] : (multi ? 9 : 6));
    var x = batch.x / batch.kills, y = batch.y / batch.kills;
    var inDrill = !!(state.drill && state.drill.active);
    if (inDrill || batch.points <= 0) {
      var drillWord = multi ? '双破！' : ((state.drill && state.drill.chainProgress > 0) ? '稳！' : '破！');
      spawnFloatingText(x + (x < 225 ? 1 : -1) * 44, y - 28, drillWord, '#b4261a', multi ? 1.24 : 1.14);
      return;
    }
    var tag = multi ? (batch.kills === 2 ? '双斩' : batch.kills + '连斩') + '  ' : '';
    spawnFloatingText(x + (x < 225 ? 1 : -1) * (multi ? 114 : 63), y - 25, tag + '+' + batch.points,
      multi || echo || state.combo >= 3 ? '#a3291d' : '#161a21', multi ? 1.2 : 1);
  }

  // ==================== 第七折「残墨大将」转阶天象裂变（斜裂墨电 + 绯红血月 + 古刹禅钟） ====================
  function makeInkLightningBolt(x1, y1, x2, y2, delaySec, width) {
    var segs = 11;
    var pts = [{ x: x1, y: y1 }];
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.max(1, Math.hypot(dx, dy));
    var nx = -dy / len;
    var ny = dx / len;
    for (var i = 1; i < segs; i++) {
      var f = i / segs;
      var jag = (i % 2 === 0 ? 1 : -1) * (16 + Math.random() * 28) * Math.sin(f * Math.PI);
      pts.push({ x: x1 + dx * f + nx * jag, y: y1 + dy * f + ny * jag });
    }
    pts.push({ x: x2, y: y2 });
    var forks = [];
    for (var k = 2; k < segs - 2; k += 3) {
      var root = pts[k];
      var side = (k % 2 === 0) ? 1 : -1;
      var fLen = 68 + Math.random() * 64;
      var fAng = Math.atan2(dy, dx) + side * (0.45 + Math.random() * 0.38);
      var midX = root.x + Math.cos(fAng) * fLen * 0.5 + nx * side * 12;
      var midY = root.y + Math.sin(fAng) * fLen * 0.5 + ny * side * 12;
      forks.push([
        { x: root.x, y: root.y },
        { x: midX, y: midY },
        { x: root.x + Math.cos(fAng) * fLen, y: root.y + Math.sin(fAng) * fLen }
      ]);
    }
    return {
      pts: pts,
      forks: forks,
      age: 0,
      delay: delaySec || 0,
      dur: 0.86,
      width: width || 12
    };
  }

  function triggerBossPhaseCataclysm(en, newPhase) {
    state.bossPhaseSkyTarget = newPhase >= 3 ? 1.0 : 0.62;
    var leftEdge = Math.min(-30, view.minX - 20);
    var rightEdge = Math.max(LOGICAL_W + 30, view.maxX + 20);
    var topEdge = Math.min(-20, view.minY - 20);
    var botEdge = Math.max(LOGICAL_H + 20, view.maxY + 20);
    var bx = en ? en.x : 225;
    // 主墨电斜穿整幅背景天际
    state.bossInkLightnings.push(
      makeInkLightningBolt(
        clamp(bx + 150, 260, rightEdge), topEdge,
        clamp(bx - 160, leftEdge, 180), botEdge,
        0,
        newPhase >= 3 ? 15 : 12.5
      )
    );
    if (newPhase >= 3) {
      // 三阶再裂一道反斜玄白墨电，天地交裂！
      state.bossInkLightnings.push(
        makeInkLightningBolt(
          clamp(bx - 135, leftEdge, 190), topEdge,
          clamp(bx + 175, 250, rightEdge), botEdge,
          0.11,
          13.5
        )
      );
    }
    if (global.BladeAudio && typeof global.BladeAudio.playBossPhaseBell === 'function') {
      global.BladeAudio.playBossPhaseBell(newPhase);
    }
    if (global.BladeAudio && typeof global.BladeAudio.setRainIntensity === 'function') {
      global.BladeAudio.setRainIntensity(newPhase >= 3 ? 1.0 : 0.88);
    }
    triggerHitstop(newPhase >= 3 ? 0.105 : 0.085);
    addTrauma(newPhase >= 3 ? 0.82 : 0.68);
    triggerFlash('#1a1416', newPhase >= 3 ? 0.44 : 0.36, true);
    triggerHaptic([14, 28, 18]);
    if (en) {
      spawnParticles(en.x, en.y, 26, '#d43828', 110, 340, 2.5, 7.2, 95);
      spawnParticles(en.x, en.y, 20, '#fff7df', 120, 360, 2.0, 5.2, 60);
    }
  }

  function damageEnemy(en, idx, dmg, hitAngle, fromEcho) {
    if (en.isDrillArcher && state.drill && state.drill.active && state.drill.step === 'parry') {
      en.hurtFlash = 0.16;
      en.scaleX = 1.24;
      en.scaleY = 0.80;
      global.BladeAudio.playClangBlocked();
      spawnParticles(en.x, en.y, 12, '#e8b954', 55, 175, 2, 4.5, 110);
      spawnFloatingText(en.x, en.y - 36, '弹反飞矢破敌！', '#b86b1b', 1.02);
      return { pushback: null };
    }
    var prevHp = en.hp;
    var phasePush = null;
    en.hp -= dmg;
    en.hurtFlash = 0.16;
    en.scaleX = 1.35;
    en.scaleY = 0.7;

    if (en.hp <= 0) {
      if (en.type === 'boss' && state.runType === 'story') {
        state.bossDeathActor = {
          x: en.x, y: en.y, facing: en.facing,
          hitAngle: hitAngle, age: 0, cutSparked: false
        };
      } else if (en.type !== 'boss') {
        spawnSlicedCorpse(en, hitAngle);
      }
      var actualIdx = state.enemies[idx] === en ? idx : state.enemies.indexOf(en);
      if (actualIdx !== -1) state.enemies.splice(actualIdx, 1);
      var inDrill = !!(state.drill && state.drill.active);
      if (!inDrill) {
        state.kills += 1;
        if (fromEcho) state.echoKills += 1;
      }
      state.finalStrike = { x: en.x, y: en.y, angle: hitAngle, boss: en.type === 'boss' };
      state.combo += 1;
      state.comboTimer = 3.4;
      if (!inDrill && state.combo > state.maxCombo) state.maxCombo = state.combo;
      updateComboMilestones();
      var baseKillScore = en.type === 'boss' ? 1200 : ((en.type === 'umbrella' || en.type === 'assassin' || en.type === 'sorcerer') ? 240 : 120);
      var pts = inDrill ? 0 : Math.round((baseKillScore + state.combo * 30) * getRunDiffConfig().scoreMult * getOathScoreMult('kill'));
      state.score += pts;

      var batch = state.dashBatch;
      if (batch) {
        batch.kills++;
        batch.points += pts;
        batch.x += en.x;
        batch.y += en.y;
        batch.boss = batch.boss || en.type === 'boss';
      } else {
        announceKills({ kills: 1, points: pts, x: en.x, y: en.y, boss: en.type === 'boss' }, fromEcho);
      }
      spawnParticles(en.x, en.y, en.type === 'boss' ? 48 : 24, '#161a21', 80, 330, 3, 8.5, 240, hitAngle, 1.1);
      spawnParticles(en.x, en.y, en.type === 'boss' ? 30 : 12, '#d43828', 100, 300, 2, 6, 180, hitAngle, 0.85);
      spawnInkDecal(en.x, en.y, '#161a21');
      spawnInkDecal(en.x + 8, en.y, 'rgba(212,56,40,0.65)');

      for (var l = 0; l < state.leaves.length; l++) {
        var lf = state.leaves[l];
        if (Math.hypot(lf.x - en.x, lf.y - en.y) < 170) {
          lf.vx += Math.cos(hitAngle) * 150;
          lf.vy += Math.sin(hitAngle) * 150 - 45;
        }
      }
    } else {
      triggerHitstop(0.055);
      addTrauma(0.32);
      global.BladeAudio.playSlash(0.48);
      spawnParticles(en.x, en.y, 14, '#161a21', 60, 210, 2, 6, 200);

      // Boss 强转阶段锁血保护：按最大血量比例（68% 二阶 / 36% 三阶）或单轮眩晕吃满 4 刀立即重铸墨铠震退玩家！
      if (en.type === 'boss' && en.stunTimer > 0) {
        en.stunDmgTaken += dmg;
        var p2Cut = Math.round(en.maxHp * 0.68);
        var p3Cut = Math.round(en.maxHp * 0.36);
        var crossedP2 = prevHp > p2Cut && en.hp <= p2Cut;
        var crossedP3 = prevHp > p3Cut && en.hp <= p3Cut;
        if (crossedP2 || crossedP3 || en.stunDmgTaken >= 4) {
          en.bossPhase = en.hp <= p3Cut ? 3 : (en.hp <= p2Cut ? 2 : 1);
          en.stunTimer = 0;
          en.shieldIntact = true;
          en.maxArmorHits = en.bossPhase >= 2 ? 2 : 1;
          en.armorHits = en.maxArmorHits;
          en.aiState = 'idle';
          en.aiTimer = 0.44;
          en.bossPatternIdx = 0;
          var p = state.player;
          if (p) {
            var pushDir = p.x >= en.x ? 1 : -1;
            p.vx = pushDir * 240;
            p.vy = -170;
            phasePush = { bounceVx: pushDir * 240, bounceVy: -170 };
          }
          if (en.bossPhase >= 2 && en.bossPhase > (en.lastPhaseTriggered || 1)) {
            en.lastPhaseTriggered = en.bossPhase;
            triggerBossPhaseCataclysm(en, en.bossPhase);
          } else {
            addTrauma(0.65);
            triggerFlash('#161a21', 0.45, true);
          }
          spawnParticles(en.x, en.y, 32, '#161a21', 100, 320, 3, 8, 120);
          spawnFloatingText(
            en.x, en.y - 52,
            en.bossPhase === 3 ? '三阶 · 墨海倾覆！' : (en.bossPhase === 2 ? '二阶 · 残墨惊雷！' : '墨铠重铸！'),
            '#d43828', 1.32
          );
          if (state.runType === 'story') {
            var bossCh = global.BladeLevels.CHAPTERS[state.chapterIndex];
            if (bossCh && bossCh.waveProps && bossCh.waveProps[0]) {
              var hasIntactProp = state.props.some(function (pr) { return pr && pr.intact; });
              if (!hasIntactProp) spawnWaveProps(bossCh.waveProps[0]);
            }
            // 终折二阶召出一名墨符咒师护阵，令弹反墨符与破甲联动更富节奏层次
            if (en.bossPhase >= 2 && !en.sorcererSummoned) {
              en.sorcererSummoned = true;
              var sorcX = en.x < 225 ? 344 : 106;
              state.pendingSpawns.push({
                def: { type: 'sorcerer', x: sorcX, y: 236 },
                timer: 0.55,
                maxTimer: 0.55,
                grantShield: false
              });
            }
          }
        } else {
          spawnFloatingText(en.x, en.y - 26, '破绽斩！', '#d43828', 1.05);
        }
      } else if (!fromEcho && en.stunTimer <= 0 && en.type === 'umbrella') {
        // 红伞铁傀受击立刻转身进入「红光反撩」（不再重复除 pace，由 updateEnemies 统一按 paceDt 计时）
        var pu = state.player;
        if (pu) en.facing = pu.x >= en.x ? 1 : -1;
        en.aiState = 'windup';
        en.telegraphMax = 0.34;
        en.telegraphTimer = 0.34;
        en.vx = 0;
        global.BladeAudio.playClangBlocked();
        spawnParticles(en.x + en.facing * 12, en.y - 4, 12, '#ff3b2f', 75, 220, 2, 4.5, 160);
        spawnFloatingText(en.x, en.y - 28, '红光反撩！', '#d43828', 1.08);
      } else if (!fromEcho && en.stunTimer <= 0 && en.type === 'assassin') {
        // 影刃刺客受击立刻烟遁反瞬，锁背红圈逼迫玩家轻点弹反一击反杀（仅吸附近旁平台且不二次除 pace）
        var pa = state.player;
        spawnParticles(en.x, en.y, 14, '#161a21', 55, 180, 2.5, 5.5, 80);
        if (pa) {
          var backX = clamp(pa.x + (pa.x >= en.x ? 46 : -46), 40, LOGICAL_W - 40);
          var backY = clamp(pa.y, 130, LOGICAL_H - 145);
          var snapA = findSupportPlatform(backX, backY);
          var nearSnapA = snapA && Math.abs((snapA.y - 18) - backY) <= 56;
          en.blinkTargetX = nearSnapA ? clamp(backX, snapA.x + 18, snapA.x + snapA.w - 18) : backX;
          en.blinkTargetY = nearSnapA ? snapA.y - 18 : backY;
          var pMinA = en.homePlat ? en.homePlat.x + 16 : 36;
          var pMaxA = en.homePlat ? en.homePlat.x + en.homePlat.w - 16 : LOGICAL_W - 36;
          en.x = clamp(en.x + (pa.x >= en.x ? -34 : 34), pMinA, pMaxA);
        }
        en.aiState = 'windup';
        en.telegraphMax = 0.44;
        en.telegraphTimer = 0.44;
        spawnFloatingText(en.x, en.y - 28, '影步反袭！', '#d43828', 1.10);
      } else {
        spawnFloatingText(en.x, en.y - 26, en.type === 'boss' ? '破绽斩！' : '破伞！', '#d43828', 1.05);
      }
    }

    syncHud();
    return { pushback: phasePush };
  }

  // 统一圆斩兜底：早按 2 帧靠 parryTimer 挡下突袭同样执行反杀/震伞/破甲！
  function hurtPlayer(sourceX, attacker, fromCoachArrow) {
    var p = state.player;
    if (!p || state.mode !== 'playing' || !state.enemies.length) return;

    if (p.parryTimer > 0) {
      if (attacker) {
        var aIdx = state.enemies.indexOf(attacker);
        if (aIdx !== -1) counterAttackEnemy(attacker, aIdx, p);
      }
      grantParryReward(p, true, 1, true);
      return;
    }

    if (state.drill && state.drill.active) {
      state.ch2CoachActive = false;
      state.ch2CoachArrow = null;
      state.cueTimer = 0;
      p.hurtFlash = 0.14;
      spawnParticles(p.x, p.y, 12, '#355e52', 45, 150, 2, 4.5, 80);
      spawnFloatingText(p.x, p.y - 46, '偏晚 · 演练免伤再来', '#a62519', 1.12);
      state.drill.feedbackText = isTouchPrimary ? '偏晚 · 箭入金圈立刻轻点屏幕弹反' : '偏晚 · 箭入金圈立刻按空格弹反';
      state.drill.feedbackTone = 'warn';
      syncDrillUI();
      return;
    }

    if (p.spawnShieldTimer > 0) {
      if (fromCoachArrow || state.ch2CoachActive) {
        state.ch2CoachActive = false;
        state.ch2CoachArrow = null;
        state.cueTimer = 0;
        spawnFloatingText(p.x, p.y - 44, '偏晚', '#a62519', 1.08);
      } else {
        spawnFloatingText(p.x, p.y - 38, '墨盾护体', '#355e52', 0.94);
      }
      spawnParticles(p.x, p.y, 10, '#355e52', 45, 135, 2, 4.5, 65);
      return;
    }

    if (p.invulnTimer > 0) return;

    state.lastHurtMs = performance.now();
    var wasCoachMiss = !!(fromCoachArrow || state.ch2CoachActive);
    if (state.ch2CoachActive) {
      state.ch2CoachActive = false;
      state.ch2CoachArrow = null;
      state.cueTimer = 0;
    }

    p.hp -= 1;
    state.totalDamages += 1;
    state.chapterDamaged = true;
    p.invulnTimer = 0.55;
    p.hurtFlash = 0.25;
    p.vx = (p.x < sourceX ? -1 : 1) * 210;
    p.vy = -210;
    state.combo = 0;
    state.comboTimer = 0;
    resetComboMilestones();

    triggerHitstop(0.09);
    addTrauma(0.75);
    triggerFlash('#d43828', 0.42, false);
    global.BladeAudio.playHurt();
    triggerHaptic(14);
    spawnParticles(p.x, p.y, 18, '#d43828', 60, 220, 3, 7, 240);
    if (wasCoachMiss) {
      spawnFloatingText(p.x, p.y - 44, '偏晚', '#a62519', 1.12);
    } else if (p.parryCooldown > 0.08) {
      spawnFloatingText(p.x, p.y - 44, '偏早', '#b86b1b', 1.10);
    } else {
      spawnFloatingText(p.x, p.y - 28, '受创！', '#a62519', 1.15);
    }
    syncHud();

    if (p.hp <= 0) finishRun(false);
  }

  // ==================== 10 / 30 / 50 / 80 / 100 连斩阶梯演出（百斩封神 · 万剑归鞘） ====================
  function resetComboMilestones() {
    state.comboTier = 0;
    state.combo100Triggered = false;
    global.BladeAudio.setComboHeat(0);
  }

  function updateComboMilestones() {
    var c = state.combo;
    var nextTier = c >= 100 ? 100 : (c >= 80 ? 80 : (c >= 50 ? 50 : (c >= 30 ? 30 : (c >= 10 ? 10 : 0))));
    if (nextTier > state.comboTier) {
      var prev = state.comboTier;
      state.comboTier = nextTier;
      global.BladeAudio.setComboHeat(nextTier);
      var p = state.player;
      if (p) {
        if (nextTier === 10 && prev < 10) {
          spawnFloatingText(p.x, p.y - 44, '十连 · 墨锋盛', '#1e1915', 1.05);
        } else if (nextTier === 30 && prev < 30) {
          spawnFloatingText(p.x, p.y - 46, '三十连 · 朱砂残影', '#bf2f22', 1.12);
          spawnParticles(p.x, p.y, 16, '#bf2f22', 65, 190, 2, 5, 90);
        } else if (nextTier === 50 && prev < 50) {
          spawnFloatingText(p.x, p.y - 48, '五十连 · 金气升调！', '#c88a1e', 1.18);
          spawnParticles(p.x, p.y, 22, '#f0be4f', 80, 220, 2.5, 5.5, 80);
          global.BladeAudio.playEchoResonance(8);
        } else if (nextTier === 80 && prev < 80) {
          spawnFloatingText(p.x, p.y - 50, '八十连 · 墨莲护身！', '#b4261a', 1.22);
          spawnParticles(p.x, p.y, 26, '#bf2f22', 90, 240, 2.5, 6, 70);
          global.BladeAudio.playLotusBurst();
        }
      }
    }
    if (c >= 100 && !state.combo100Triggered) {
      triggerHundredComboFinisher();
    }
  }

  function triggerHundredComboFinisher() {
    var p = state.player;
    if (!p) return;
    state.combo100Triggered = true;
    state.combo100BannerTimer = 1.75;
    state.score += Math.round(2000 * getRunDiffConfig().scoreMult);
    p.focus = 1.0;
    triggerHitstop(0.22);
    addTrauma(0.65);
    triggerFlash('#1e1915', 0.45, true);
    state.camTargetZoom = 1.11;
    global.BladeAudio.playHundredCombo();
    triggerHaptic([12, 22, 16]);

    // 12 道万剑归鞘金墨虚刃自四方收束归鞘！
    state.sheathBlades = [];
    for (var k = 0; k < 12; k++) {
      var ang = (k / 12) * Math.PI * 2 + (k % 2 ? 0.14 : -0.14);
      var dist = 175 + (k % 3) * 45;
      state.sheathBlades.push({
        x1: p.x + Math.cos(ang) * dist,
        y1: p.y + Math.sin(ang) * dist,
        x2: p.x,
        y2: p.y,
        life: 0.72,
        maxLife: 0.72,
        gold: k % 2 === 0
      });
    }
    spawnParticles(p.x, p.y, 34, '#f0be4f', 95, 310, 2.5, 6.5, 70);
    spawnParticles(p.x, p.y, 24, '#bf2f22', 80, 260, 2, 5.5, 90);

    // 归鞘震波：清掉周边敌箭与普通护盾，并重创近身杂兵（Boss 仅破 1 层墨铠或受 1 伤）
    for (var prI = 0; prI < state.projectiles.length; prI++) {
      if (!state.projectiles[prI].deflected) deflectProjectile(state.projectiles[prI], true, false);
    }
    for (var ei = state.enemies.length - 1; ei >= 0; ei--) {
      var en = state.enemies[ei];
      if (!en || en.hp <= 0) continue;
      if (Math.hypot(en.x - p.x, en.y - p.y) <= 220) {
        var hitA = Math.atan2(en.y - p.y, en.x - p.x);
        if (en.type === 'umbrella' && en.shieldIntact) en.shieldIntact = false;
        if (en.type === 'boss' && en.shieldIntact) crackBossArmor(en, ei, hitA);
        else damageEnemy(en, ei, 1, hitA, true);
        ei = Math.min(ei, state.enemies.length);
      }
    }
    syncHud();
  }

  function openSealDraft(subtitleText, onComplete) {
    if (!ui.screenSealDraft || !ui.sealDraftList) {
      if (onComplete) onComplete();
      return;
    }
    var pool = [];
    for (var i = 0; i < INK_SEALS.length; i++) {
      if (!hasSeal(INK_SEALS[i].id)) pool.push(INK_SEALS[i]);
    }
    if (pool.length === 0) {
      if (onComplete) onComplete();
      return;
    }
    // 洗牌抽取 3 枚未获墨印
    for (var s = pool.length - 1; s > 0; s--) {
      var r = Math.floor(Math.random() * (s + 1));
      var tmp = pool[s]; pool[s] = pool[r]; pool[r] = tmp;
    }
    var choices = pool.slice(0, Math.min(3, pool.length));
    var wasPointerHeld = !!state.pointerActive;
    state.sealDraft = { choices: choices, onComplete: onComplete };
    state.mode = 'seal_draft';
    resetInput();
    setCombatOverlayControlsVisible(false);
    global.BladeAudio.setSlowMo(false);
    if (ui.sealDraftSub) {
      ui.sealDraftSub.textContent = subtitleText || (isTouchPrimary ? '择一入鞘 · 点选心法' : '择一入鞘 · 点选或按 1 / 2 / 3');
    }
    if (ui.sealDraftCurrent) {
      var pCur = state.player;
      var heldHtml = '';
      if (state.activeSeals.length === 0) {
        heldHtml = '<span class="seal-curr-empty">尚未择印 · 开启首个流派</span>';
      } else {
        for (var hs = 0; hs < state.activeSeals.length; hs++) {
          var hm = getSealMeta(state.activeSeals[hs]);
          if (hm) heldHtml += '<span class="seal-curr-chip">' + hm.char + '·' + hm.name + '</span>';
        }
      }
      var hpTxt = pCur ? (pCur.hp + '/' + pCur.maxHp) : (getRunDiffConfig().maxHp + '/' + getRunDiffConfig().maxHp);
      var reachTxt = hasSeal('chang') ? '226px' : '185px';
      var parryCdTxt = hasSeal('hui') ? '0.31s' : '0.42s';
      var maxSealCap = state.runType === 'story' ? 3 : 4;
      ui.sealDraftCurrent.innerHTML =
        '<div class="seal-curr-left"><span class="seal-curr-label">已持 (' + state.activeSeals.length + '/' + maxSealCap + ')：</span>' + heldHtml + '</div>' +
        '<div class="seal-curr-stats">' +
        '<span class="seal-curr-stat">花瓣 ' + hpTxt + '</span>' +
        '<span class="seal-curr-stat">斩距 ' + reachTxt + '</span>' +
        '<span class="seal-curr-stat">弹冷 ' + parryCdTxt + '</span>' +
        '</div>';
    }
    var html = '';
    for (var c = 0; c < choices.length; c++) {
      var sc = choices[c];
      var matchedSyn = null;
      if (sc.synergies && state.activeSeals.length > 0) {
        for (var sy = 0; sy < sc.synergies.length; sy++) {
          if (hasSeal(sc.synergies[sy].withId)) {
            matchedSyn = sc.synergies[sy];
            break;
          }
        }
      }
      var synMeta = matchedSyn ? getSealMeta(matchedSyn.withId) : null;
      var tagHtml = synMeta
        ? '<span class="seal-choice-tag is-synergy">联动【' + synMeta.char + '】</span>'
        : '<span class="seal-choice-tag is-role">' + (sc.roleTag || sc.school) + '</span>';
      var deltaHtml = '';
      var deltaList = sc.deltas || [sc.brief || sc.desc];
      for (var di = 0; di < deltaList.length; di++) {
        deltaHtml += '<span class="seal-delta-pill">' + deltaList[di] + '</span>';
      }
      var compareText = matchedSyn
        ? matchedSyn.note
        : (typeof sc.compareNote === 'function' ? sc.compareNote() : ('增益：' + (sc.brief || sc.desc)));
      var keyHintHtml = isTouchPrimary ? '' : ('<span class="seal-choice-key" aria-hidden="true">按 ' + (c + 1) + '</span>');
      html += '<button type="button" class="seal-choice-btn' + (matchedSyn ? ' has-synergy' : '') + '" style="--slip-i:' + c + '" data-seal-idx="' + c + '" data-seal-id="' + sc.id + '" title="' + sc.name + ' · ' + sc.desc + '" aria-label="' + sc.name + '（' + sc.school + '）：' + sc.desc + '">' +
        '<span class="seal-choice-aside">' +
        '<span class="seal-choice-stamp" aria-hidden="true">' + sc.char + '</span>' +
        keyHintHtml +
        '</span>' +
        '<span class="seal-choice-body">' +
        '<span class="seal-choice-head">' +
        '<span class="seal-choice-name">' + sc.name + '</span>' +
        '<span class="seal-choice-school">' + sc.school + '</span>' +
        tagHtml +
        '</span>' +
        '<span class="seal-delta-row">' + deltaHtml + '</span>' +
        '<span class="seal-choice-desc">' + sc.desc + '</span>' +
        '<span class="seal-compare-note' + (matchedSyn ? ' is-synergy' : '') + '">' + compareText + '</span>' +
        '</span>' +
        '</button>';
    }
    ui.sealDraftList.innerHTML = html;
    ui.screenSealDraft.classList.remove('hidden');
    applyOverlayClickLock(ui.screenSealDraft, 'sealDraftLockUntil', wasPointerHeld ? DRAFT_HELD_CLICK_LOCK_MS : DRAFT_CLICK_LOCK_MS);
  }

  function chooseSealOption(choiceIndex) {
    if (state.mode !== 'seal_draft' || !state.sealDraft) return false;
    if (performance.now() < state.sealDraftLockUntil) return false;
    var draft = state.sealDraft;
    var picked = draft.choices[choiceIndex];
    if (!picked) return false;
    state.sealDraft = null;
    var matchedPartner = null;
    if (picked.synergies && state.activeSeals.length > 0) {
      for (var sy = 0; sy < picked.synergies.length; sy++) {
        if (hasSeal(picked.synergies[sy].withId)) {
          matchedPartner = picked.synergies[sy].withId;
          break;
        }
      }
    }
    if (!hasSeal(picked.id)) {
      state.activeSeals.push(picked.id);
    }
    if (ui.screenSealDraft) ui.screenSealDraft.classList.add('hidden');
    if (global.BladeAudio.playSealStamp) global.BladeAudio.playSealStamp();
    else playUiFoley('primary');
    triggerHaptic([8, 16, 10]);
    state.mode = 'playing';
    setCombatOverlayControlsVisible(true);
    syncActiveSealsUI();
    lastTime = performance.now();
    accum = 0;
    if (typeof draft.onComplete === 'function') {
      draft.onComplete();
    }
    // 须在 onComplete（loadChapter / applyEndlessWavePlan）之后落字，避免 clearTransientState 误清「得印」飘字！
    if (state.player) {
      var themePicked = getSealBladeTheme();
      spawnParticles(state.player.x, state.player.y, 24, themePicked.flash || '#d43828', 65, 220, 2.5, 5.5, 90);
      spawnFloatingText(state.player.x, state.player.y - 62, '得印 · ' + picked.name, '#b4261a', 1.24);
    }
    if (matchedPartner) {
      triggerSealSynergyBanner(picked.id, matchedPartner, true);
    }
    return true;
  }

  // ==================== 修罗无尽 · 「天象血契」2 选 1 风险对赌竹签 ====================
  function openOathDraft(subtitleText, clearedWave, onComplete) {
    if (!ui.screenOathDraft || !ui.oathDraftList || !global.BladeLevels || typeof global.BladeLevels.getBloodOathChoices !== 'function') {
      if (onComplete) onComplete();
      return;
    }
    var choices = global.BladeLevels.getBloodOathChoices(state.oathRoundIdx, state.lastOathId);
    if (!choices || choices.length === 0) {
      if (onComplete) onComplete();
      return;
    }
    var wasPointerHeld = !!state.pointerActive;
    state.oathDraft = { choices: choices, clearedWave: clearedWave, onComplete: onComplete };
    state.mode = 'oath_draft';
    resetInput();
    setCombatOverlayControlsVisible(false);
    global.BladeAudio.setSlowMo(false);
    syncOathBadgeUI();
    if (ui.oathDraftSub) {
      ui.oathDraftSub.textContent = subtitleText || (isTouchPrimary
        ? ('第 ' + clearedWave + ' 波破阵 · 择签对赌（生效 4 波）')
        : ('第 ' + clearedWave + ' 波破阵 · 点选或按 1 / 2 对赌 · 按 0 免契'));
    }
    var html = '';
    for (var c = 0; c < choices.length; c++) {
      var oc = choices[c];
      var deltaHtml = '';
      var deltaList = oc.deltas || [oc.short];
      for (var di = 0; di < deltaList.length; di++) {
        deltaHtml += '<span class="seal-delta-pill">' + deltaList[di] + '</span>';
      }
      var keyHintHtml = isTouchPrimary ? '' : ('<span class="seal-choice-key" aria-hidden="true">按 ' + (c + 1) + '</span>');
      html += '<button type="button" class="oath-choice-btn" style="--slip-i:' + c + '" data-oath-idx="' + c + '" data-oath-id="' + oc.id + '" title="' + oc.badge + ' · ' + oc.desc + '" aria-label="血契' + oc.badge + '：' + oc.desc + '">' +
        '<span class="seal-choice-aside">' +
        '<span class="oath-choice-stamp" aria-hidden="true">' + (oc.char || '契') + '</span>' +
        keyHintHtml +
        '</span>' +
        '<span class="seal-choice-body">' +
        '<span class="seal-choice-head">' +
        '<span class="seal-choice-name">' + oc.badge + '</span>' +
        '<span class="seal-choice-school">' + (oc.school || '天象血契') + '</span>' +
        '<span class="oath-choice-tags">' +
        '<span class="oath-pill-reward">' + (oc.rewardTag || '高额赏分') + '</span>' +
        '<span class="oath-pill-risk">' + (oc.riskTag || '敌阵增势') + '</span>' +
        '</span>' +
        '</span>' +
        '<span class="seal-delta-row">' + deltaHtml + '</span>' +
        '<span class="seal-choice-desc">' + oc.desc + '</span>' +
        '<span class="oath-risk-note">' + (oc.riskNote || '风险与赏分并存，持续 4 波') + '</span>' +
        '</span>' +
        '</button>';
    }
    ui.oathDraftList.innerHTML = html;
    if (ui.btnOathDecline) {
      ui.btnOathDecline.textContent = isTouchPrimary ? '稳健免契 · 常态续战' : '稳健免契 · 常态续战（按 0）';
    }
    ui.screenOathDraft.classList.remove('hidden');
    applyOverlayClickLock(ui.screenOathDraft, 'oathDraftLockUntil', wasPointerHeld ? DRAFT_HELD_CLICK_LOCK_MS : DRAFT_CLICK_LOCK_MS);
  }

  function finishOathSelection(pickedOath) {
    if (state.mode !== 'oath_draft' || !state.oathDraft) return false;
    var draft = state.oathDraft;
    state.oathDraft = null;
    state.oathRoundIdx += 1;
    state.activeBloodOath = pickedOath || null;
    if (pickedOath) {
      state.lastOathId = pickedOath.id;
    }
    if (ui.screenOathDraft) ui.screenOathDraft.classList.add('hidden');
    if (pickedOath) {
      if (global.BladeAudio.playSealStamp) global.BladeAudio.playSealStamp();
      else playUiFoley('primary');
      triggerHaptic([10, 18, 12]);
    } else {
      playUiFoley('default');
      triggerHaptic(6);
    }
    state.mode = 'playing';
    setCombatOverlayControlsVisible(true);
    syncOathBadgeUI();
    lastTime = performance.now();
    accum = 0;
    if (typeof draft.onComplete === 'function') {
      draft.onComplete();
    }
    if (state.player) {
      if (pickedOath) {
        spawnParticles(state.player.x, state.player.y, 26, '#d43828', 75, 240, 2.5, 5.8, 85);
        spawnParticles(state.player.x, state.player.y, 18, '#f0be4f', 65, 210, 2.0, 4.8, 70);
        spawnFloatingText(state.player.x, state.player.y - 62, '立血契 · ' + pickedOath.badge + '！', '#b4261a', 1.24);
      } else {
        spawnFloatingText(state.player.x, state.player.y - 54, '稳健免契 · 常态续战', '#355e52', 1.08);
      }
    }
    return true;
  }

  function chooseOathOption(choiceIndex) {
    if (state.mode !== 'oath_draft' || !state.oathDraft) return false;
    if (performance.now() < state.oathDraftLockUntil) return false;
    var picked = state.oathDraft.choices[choiceIndex];
    if (!picked) return false;
    return finishOathSelection(picked);
  }

  function declineOathDraft() {
    if (state.mode !== 'oath_draft' || !state.oathDraft) return false;
    if (performance.now() < state.oathDraftLockUntil) return false;
    return finishOathSelection(null);
  }

  function checkWaveProgression() {
    if (state.drill && state.drill.active) return;
    if (state.enemies.length > 0 || state.pendingSpawns.length > 0 || state.waveReinforceQueue.length > 0 || state.pendingChapterSwap || state.pendingSealDraft || state.pendingOathDraft || state.mode !== 'playing') return;

    if (state.runType === 'endless') {
      var cleared = state.endlessWave++;
      state.score += Math.round((cleared % 10 === 0 ? 1200 : 300) * getRunDiffConfig().scoreMult);
      state.pressure = Math.min(0.28, Math.floor(cleared / 3) * 0.042);
      var endlessDraftWaves = [1, 3, 5, 7];
      var nextEndlessW = state.endlessWave;
      if (state.activeSeals.length < 4 && endlessDraftWaves.indexOf(cleared) !== -1) {
        state.projectiles.length = state.skyBlades.length = 0;
        // 紧凑 0.35s 末刀定格与归鞘声后立刻展签，不拖泥带水
        state.pendingSealDraft = {
          timer: DRAFT_SHEATH_DELAY_S,
          maxTimer: DRAFT_SHEATH_DELAY_S,
          sheathCued: false,
          subtitle: '第 ' + cleared + ' 波破阵 · 择一入鞘',
          onComplete: function () {
            applyEndlessWavePlan(nextEndlessW, cleared);
          }
        };
        spawnFloatingText(
          state.player ? state.player.x : 225,
          (state.player ? state.player.y : 420) - 42,
          '第 ' + cleared + ' 波 · 破阵',
          '#b4261a', 1.12
        );
        syncHud();
        return;
      }
      if (cleared >= 4 && cleared % 4 === 0) {
        state.projectiles.length = state.skyBlades.length = 0;
        state.pendingOathDraft = {
          timer: DRAFT_SHEATH_DELAY_S,
          maxTimer: DRAFT_SHEATH_DELAY_S,
          sheathCued: false,
          clearedWave: cleared,
          subtitle: isTouchPrimary
            ? ('第 ' + cleared + ' 波破阵 · 择签对赌（生效 4 波）')
            : ('第 ' + cleared + ' 波破阵 · 点选或按 1 / 2 对赌 · 按 0 免契'),
          onComplete: function () {
            applyEndlessWavePlan(nextEndlessW, cleared);
          }
        };
        spawnFloatingText(
          state.player ? state.player.x : 225,
          (state.player ? state.player.y : 420) - 42,
          '第 ' + cleared + ' 波破阵 · 天象血契！',
          '#b4261a', 1.14
        );
        syncHud();
        return;
      }
      applyEndlessWavePlan(state.endlessWave, cleared);
      return;
    }

    var ch = global.BladeLevels.CHAPTERS[state.chapterIndex];
    if (state.waveIndex + 1 < ch.waves.length) {
      state.waveIndex += 1;
      if (ch.waveProps && ch.waveProps[state.waveIndex]) {
        spawnWaveProps(ch.waveProps[state.waveIndex]);
      }
      queueWaveTelegraph(ch.waves[state.waveIndex]);
      syncHud();
      return;
    }

    var chRank = !state.chapterDamaged ? '神' : (state.player.hp >= Math.min(2, state.player.maxHp) ? '甲' : '乙');
    var rankOrder = { '丙': 1, '乙': 2, '甲': 3, '神': 4 };
    var prev = saveData.chapterRanks[ch.id];
    if (!prev || (rankOrder[chRank] || 0) > (rankOrder[prev] || 0)) {
      saveData.chapterRanks[ch.id] = chRank;
    }

    state.score += Math.round((400 + state.player.hp * 150) * getRunDiffConfig().scoreMult);
    var last = state.chapterIndex + 1 === global.BladeLevels.CHAPTERS.length;
    saveData.unlockedChapter = Math.max(saveData.unlockedChapter,
      Math.min(global.BladeLevels.CHAPTERS.length, state.chapterIndex + 2));
    persistSave();
    state.projectiles.length = state.skyBlades.length = 0;

    if (!last) {
      var nextChIdx = state.chapterIndex + 1;
      var carryVal = (!state.chapterDamaged && state.combo > 0) ? state.combo : 0;
      state.finishRank = chRank;
      // 方案 B2：剧情模式仅在第 1 折后（开局定流派）、第 3 折后（中盘质变）、第 5 折后（决战终印）弹 3 次，选完零顿挫直接斜劈入下一折！
      var isStorySealNode = state.chapterIndex === 0 || state.chapterIndex === 2 || state.chapterIndex === 4;
      if (state.activeSeals.length < 3 && isStorySealNode) {
        var stageCue = state.chapterIndex === 0
          ? '开局定流派'
          : (state.chapterIndex === 2 ? '中盘合印质变' : '决战前择终印');
        state.pendingSealDraft = {
          timer: DRAFT_SHEATH_DELAY_S,
          maxTimer: DRAFT_SHEATH_DELAY_S,
          sheathCued: false,
          subtitle: ch.shortName + '破阵 · 印' + chRank + ' · ' + stageCue,
          onComplete: function () {
            captureSceneSnapshot();
            loadChapter(nextChIdx, 'next', { carryCombo: carryVal, seamlessCut: true, savedPtr: null });
          }
        };
        spawnFloatingText(
          state.player ? state.player.x : 225,
          (state.player ? state.player.y : 420) - 42,
          (state.chapterDamaged ? '破阵 · 印' : '无伤破阵 · 印') + chRank,
          '#b4261a', 1.15
        );
        syncHud();
        return;
      }
      // 第 2 / 4 / 6 折：保持全程零打断收刀后直接斜劈换景
      state.pendingChapterSwap = {
        timer: 0.42,
        nextIdx: nextChIdx,
        carryCombo: carryVal
      };
      spawnFloatingText(
        state.player ? state.player.x : 225,
        (state.player ? state.player.y : 420) - 42,
        (state.chapterDamaged ? '破阵 · 印' : '无伤破阵 · 印') + chRank,
        '#b4261a', 1.15
      );
      syncHud();
      return;
    }

    // 终折（第七折残墨大将）保留完整「终焉一刀」电影级收尾仪式
    global.BladeAudio.playBossFinaleSilence();
    state.mode = 'transition';
    state.transitionTimer = 2.48;
    state.finishRank = chRank;
    state.finale = {
      age: 0,
      last: true,
      hit: state.finalStrike
    };
    resetPointerState();
    state.bufferedDash = null;
    state.bufferedParryUntil = 0;
    global.BladeAudio.setSlowMo(false);
    state.sunriseProgress = 0.01;
    ui.hudBar.style.opacity = '0';
    ui.bossHud.classList.add('hidden');
    ui.comboBadge.style.opacity = '0';
    setCombatOverlayControlsVisible(false);
    syncHud();
  }

  // 剧情 / 无尽双轨硬核定级（彻底告别 5800 分白送「神」印！紧凑收口杜绝孤字换行）
  function evaluateRunRank(victory) {
    if (state.runType === 'story') {
      if (!victory) {
        return { rank: '败', nextTip: '破七折且少受创可冲「甲」「神」大印。' };
      }
      var perfectGod = (state.totalDamages === 0 && state.maxCombo >= 25) ||
        (state.totalDamages <= 1 && state.maxCombo >= 35 && state.parries >= 12);
      if (perfectGod) {
        return { rank: '神', nextTip: '' };
      }
      if (state.totalDamages <= 3 && state.maxCombo >= 20 && state.parries >= 6) {
        var need = [];
        if (state.totalDamages > 1) need.push('受创≤1');
        if (state.maxCombo < 35) need.push('连斩≥35');
        if (state.parries < 12) need.push('弹反≥12');
        return { rank: '甲', nextTip: '距「神」尚差：' + need.join('、') + '（或零伤25连）。' };
      }
      if (state.totalDamages <= 6 || state.maxCombo >= 12) {
        return { rank: '乙', nextTip: '受创≤3、20连、弹反6次可晋「甲」印。' };
      }
      return { rank: '丙', nextTip: '善用弹反保血续连，可晋「乙」「甲」。' };
    }

    // 修罗无尽：以突破波次 + 最高连斩 + 主动弹反综合评定
    var cleared = Math.max(0, state.endlessWave - 1);
    if (cleared >= 20 || (cleared >= 15 && state.maxCombo >= 60 && state.deliberateParries >= 10)) {
      return { rank: '神', nextTip: '' };
    }
    if (cleared >= 10 && state.maxCombo >= 30) {
      var eNeed = [];
      if (cleared < 15) eNeed.push('破15波');
      if (state.maxCombo < 60) eNeed.push('60连斩');
      if (state.deliberateParries < 10) eNeed.push('主动弹反10次');
      return { rank: '甲', nextTip: '距「神」尚差：' + eNeed.join('、') + '（或破20波）。' };
    }
    if (cleared >= 6 && state.maxCombo >= 15) {
      return { rank: '乙', nextTip: '破第10波精英首领且30连，可晋「甲」印。' };
    }
    return { rank: '丙', nextTip: '破第6波且连斩≥15，可晋「乙」印。' };
  }

  // 宗师评剑（动态剖析本局弹反、回响、身法与升印条件）
  function buildSwordMasterReview(victory, evalInfo) {
    var echoRatio = state.kills > 0 ? Math.round((state.echoKills / state.kills) * 100) : 0;
    var styleTag = '稳健居合派';
    if (state.maxCombo >= 100) styleTag = '百斩封神剑尊';
    else if (state.triSealCount >= 2) styleTag = '墨狱阵宗';
    else if (state.iaiCleaves >= 4) styleTag = '居合断刃宗师';
    else if (state.parries >= 12) styleTag = '绝影弹反宗师';
    else if (state.echoKills >= 4 || echoRatio >= 25) styleTag = '织痕回响剑仙';
    else if (state.maxCombo >= 20) styleTag = '滞空连闪狂刃';

    var tip = evalInfo && evalInfo.nextTip ? evalInfo.nextTip : '';
    if (victory) {
      return '山雨初霁，古印归门。获评「' + styleTag + '」。' + (tip || '剑意圆满，已臻「神」境！');
    }
    if (state.runType === 'endless') {
      return '「' + styleTag + '」' + (tip || '二十波极境已破，修罗独尊！');
    }
    var advice = state.parries < 2
      ? (isTouchPrimary ? '红光来袭轻点屏幕弹反，可满回慢镜并唤剑阵齐鸣。' : '红光来袭按空格弹反，可满回慢镜并唤剑阵齐鸣。')
      : '红伞、刺客与咒师皆惧弹反，先诱招破防再追斩收割。';
    return '「' + styleTag + '」' + advice;
  }

  function finishRun(victory) {
    state.mode = 'result';
    resetInput();
    state.activeBloodOath = null;
    syncOathBadgeUI();
    global.BladeAudio.setBossMode(false);
    global.BladeAudio.setComboHeat(0);
    global.BladeAudio.setSlowMo(false);
    ui.surge.hidden = true;
    ui.hudBar.classList.add('hidden');
    ui.bossHud.classList.add('hidden');
    ui.comboBadge.classList.add('hidden');
    ui.banner.classList.add('hidden');
    setCombatOverlayControlsVisible(false);

    if (state.runType === 'story') {
      if (state.score > saveData.bestStoryScore) {
        saveData.bestStoryScore = state.score;
        persistSave();
      }
    } else {
      if (state.score > saveData.bestEndlessScore) saveData.bestEndlessScore = state.score;
      if (state.endlessWave > saveData.bestEndlessWave) saveData.bestEndlessWave = state.endlessWave;
      persistSave();
    }
    refreshTitleBest();

    var diff = getRunDiffConfig();
    syncActiveSealsUI();
    var evalInfo = evaluateRunRank(victory);
    var rank = evalInfo.rank;
    var rankCls = rank === '神' ? 'rank-god'
      : (rank === '甲' ? 'rank-a'
        : (rank === '乙' ? 'rank-b'
          : (rank === '丙' ? 'rank-c' : 'rank-fail')));
    ui.resRank.textContent = rank;
    ui.resRank.className = 'result-rank-seal ' + rankCls;
    void ui.resRank.offsetWidth;
    ui.resRank.classList.add('slam');

    if (ui.resultModeTag) {
      ui.resultModeTag.textContent = (state.runType === 'endless' ? '修罗无尽' : (victory ? '七折通关' : '七折战报')) + ' · ' + diff.label + '档';
    }
    document.getElementById('btn-result-endless').classList.toggle('hidden', state.runType === 'endless');
    if (ui.resExtra) {
      var sealNames = [];
      for (var si = 0; si < state.activeSeals.length; si++) {
        var sm = getSealMeta(state.activeSeals[si]);
        if (sm) sealNames.push(sm.name);
      }
      ui.resExtra.innerHTML =
        '<span class="ledger-pill">斩敌 <strong>' + state.kills + '</strong></span>' +
        '<span class="ledger-pill">受创 <strong>' + state.totalDamages + '</strong></span>' +
        '<span class="ledger-pill">居合破绽 <strong>' + state.iaiCleaves + '</strong></span>' +
        '<span class="ledger-pill">主动弹反 <strong>' + state.deliberateParries + '</strong></span>' +
        (state.triSealCount > 0 ? '<span class="ledger-pill">三痕结阵 <strong>' + state.triSealCount + '</strong></span>' : '') +
        (sealNames.length ? '<span class="ledger-pill">所择墨印 <strong>' + sealNames.join(' · ') + '</strong></span>' : '');
    }

    if (state.runType === 'endless') {
      ui.resHeading.textContent = '止步第 ' + state.endlessWave + ' 波';
      ui.resStory.textContent = buildSwordMasterReview(false, evalInfo);
      ui.btnResPrimary.textContent = '再战修罗无尽';
    } else if (victory) {
      ui.resHeading.textContent = '墨尽见山 · 古印重归';
      ui.resStory.textContent = buildSwordMasterReview(true, evalInfo);
      ui.btnResPrimary.textContent = '重游七折竹林';
    } else {
      var ch = global.BladeLevels.CHAPTERS[state.chapterIndex];
      ui.resHeading.textContent = '折戟 · ' + ch.shortName;
      ui.resStory.textContent = buildSwordMasterReview(false, evalInfo);
      ui.btnResPrimary.textContent = '重战本折';
    }

    ui.resScore.textContent = String(state.score);
    ui.resCombo.textContent = String(state.maxCombo);
    ui.resParries.textContent = String(state.parries);
    ui.screenResult.classList.remove('hidden');
    applyOverlayClickLock(ui.screenResult, 'resultLockUntil', CLICK_LOCK_MS);
  }

  function stepSimulation(dt) {
    if (state.mode === 'paused') return;
    state.realTime += dt;
    if (state.trauma > 0) {
      state.trauma = Math.max(0, state.trauma - 2.15 * dt);
      state.shakeTime += dt * 38;
    }
    if (state.flashAlpha > 0) {
      state.flashAlpha = Math.max(0, state.flashAlpha - 3.6 * dt);
    }
    state.camZoom += (state.camTargetZoom - state.camZoom) * (1 - Math.exp(-10 * dt));
    state.camTargetZoom += (1.0 - state.camTargetZoom) * (1 - Math.exp(-5 * dt));
    if (state.parryZoomTimer > 0) {
      state.parryZoomTimer = Math.max(0, state.parryZoomTimer - dt);
    }

    // 凝神慢镜时相机柔和朝瞄准方向牵引 6px，拉升居合空间张力且不裁边
    var leadGoalX = (state.mode === 'playing' && state.pointerActive && state.dragMoved && !state.dragCanceled)
      ? Math.cos(state.aimAngle) * 6.0 : 0;
    var leadGoalY = (state.mode === 'playing' && state.pointerActive && state.dragMoved && !state.dragCanceled)
      ? Math.sin(state.aimAngle) * 6.0 : 0;
    state.camLeadX += (leadGoalX - state.camLeadX) * (1 - Math.exp(-9 * dt));
    state.camLeadY += (leadGoalY - state.camLeadY) * (1 - Math.exp(-9 * dt));

    if (state.bannerTimer > 0) {
      state.bannerTimer -= dt;
      if (state.bannerTimer <= 0.25) ui.banner.classList.add('fading');
      if (state.bannerTimer <= 0) {
        ui.banner.classList.add('hidden');
        ui.comboBadge.classList.remove('banner-active');
        if (ui.oathBadge) ui.oathBadge.classList.remove('banner-active');
      }
    }

    if (state.mode === 'title' || state.mode === 'result' || state.mode === 'seal_draft' || state.mode === 'oath_draft') {
      updateAmbient(dt);
      if (state.mode === 'title') {
        updateTitleSwipeEffects(dt);
      }
      if (state.sunriseProgress > 0 && state.sunriseProgress < 1) {
        state.sunriseProgress = Math.min(1, state.sunriseProgress + dt * 0.45);
      }
      return;
    }

    if (state.mode === 'transition') {
      var ending = state.finale;
      ending.age += dt;
      // 最后一刀按真实时间走完 48ms 位移，随后自然落地收刀（告别悬空僵住！）
      var tp = state.player;
      if (tp) {
        if (tp.dashAnim) {
          updatePlayer(0, dt);
        } else {
          tp.scaleX += (1 - tp.scaleX) * (1 - Math.exp(-14 * dt));
          tp.scaleY += (1 - tp.scaleY) * (1 - Math.exp(-14 * dt));
          tp.parryTimer = Math.max(0, tp.parryTimer - dt);
          tp.invulnTimer = 0;
          if (!ending.swapped) {
            if (!tp.grounded) {
              var prevTY = tp.y;
              tp.vx *= Math.exp(-4.5 * dt);
              tp.vy = Math.min(480, tp.vy + 820 * dt);
              tp.x = clamp(tp.x + tp.vx * dt, ARENA_MIN_X, ARENA_MAX_X);
              tp.y += tp.vy * dt;
              if (tp.vy >= 0) {
                for (var tpi = 0; tpi < state.platforms.length; tpi++) {
                  var tpl = state.platforms[tpi];
                  if (tp.x >= tpl.x - 10 && tp.x <= tpl.x + tpl.w + 10 && prevTY + tp.r <= tpl.y + 8 && tp.y + tp.r >= tpl.y) {
                    tp.y = tpl.y - tp.r;
                    tp.vy = 0;
                    tp.grounded = true;
                    tp.scaleX = 1.20;
                    tp.scaleY = 0.82;
                    global.BladeAudio.playLand();
                    spawnParticles(tp.x, tpl.y, 6, '#4c463c', 22, 75, 2, 4, 150);
                    break;
                  }
                }
              }
              if (tp.y > LOGICAL_H - 108) {
                tp.y = LOGICAL_H - 108;
                tp.vy = -260;
              }
            } else {
              tp.vx *= Math.exp(-12 * dt);
              tp.x = clamp(tp.x + tp.vx * dt, ARENA_MIN_X, ARENA_MAX_X);
            }
          }
          updatePlayerSash(tp, dt);
        }
      }
      if (ending.last) {
        if (state.bossDeathActor) {
          state.bossDeathActor.age = ending.age;
          if (!state.bossDeathActor.cutSparked && ending.age >= 0.30) {
            state.bossDeathActor.cutSparked = true;
            addTrauma(0.58);
            spawnParticles(state.bossDeathActor.x, state.bossDeathActor.y, 26, '#1e1915', 45, 190, 2.5, 6.5, 45, state.bossDeathActor.hitAngle, 0.55);
            spawnParticles(state.bossDeathActor.x, state.bossDeathActor.y, 18, '#bf2f22', 60, 220, 2, 5, 35, state.bossDeathActor.hitAngle, 0.45);
          }
        }
        // 前 0.78s 静音褪色凝滞，0.78s 后微风重起、竹叶飘落、红日初升
        if (ending.age >= 0.78) {
          state.sunriseProgress = Math.min(1, state.sunriseProgress + dt * 0.62);
          updateAmbient(dt * 0.75);
        }
        updateEffects(ending.age < 0.30 ? dt * 0.12 : dt * 0.65);
      } else {
        updateAmbient(dt);
        updateEffects(dt);
      }
      state.transitionTimer -= dt;

      if (state.transitionTimer <= 0) {
        state.finale = null;
        state.bossDeathActor = null;
        finishRun(true);
      }
      return;
    }

    if (state.bladeCut) {
      state.bladeCut.age += dt;
      if (state.bladeCut.age >= state.bladeCut.dur) {
        state.bladeCut = null;
      }
    }

    if (state.triSealCooldown > 0) {
      state.triSealCooldown = Math.max(0, state.triSealCooldown - dt);
    }
    var hasLiveBoss = false;
    for (var bi = 0; bi < state.enemies.length; bi++) {
      if (state.enemies[bi] && state.enemies[bi].type === 'boss' && state.enemies[bi].hp > 0) {
        hasLiveBoss = true;
        break;
      }
    }
    var skyGoal = hasLiveBoss ? state.bossPhaseSkyTarget : 0;
    state.bossPhaseSky += (skyGoal - state.bossPhaseSky) * (1 - Math.exp(-3.2 * dt));
    if (state.bossPhaseSky < 0.004 && skyGoal === 0) state.bossPhaseSky = 0;

    // 紧凑收刀定格计时（0.35s 帧驱，暂停/切后台自动冻结、重战/退回卷首自动清空，绝无悬空定时器或卡死）
    if (state.pendingSealDraft) {
      state.pendingSealDraft.timer -= dt;
      if (!state.pendingSealDraft.sheathCued && state.pendingSealDraft.timer <= 0.22 && (!state.player || !state.player.dashAnim)) {
        state.pendingSealDraft.sheathCued = true;
        if (global.BladeAudio && typeof global.BladeAudio.playSheathDraw === 'function') {
          global.BladeAudio.playSheathDraw();
        }
        if (state.player) {
          spawnParticles(state.player.x, state.player.y - 6, 8, '#d43828', 22, 72, 1.8, 3.8, 35);
        }
      }
      if (state.pendingSealDraft.timer <= 0 && (!state.player || !state.player.dashAnim)) {
        var pendDraft = state.pendingSealDraft;
        state.pendingSealDraft = null;
        openSealDraft(pendDraft.subtitle, pendDraft.onComplete);
        return;
      }
    }

    // 修罗无尽 4 波收刀定格 -> 弹出「天象血契」2 选 1 风险对赌竹签
    if (state.pendingOathDraft) {
      state.pendingOathDraft.timer -= dt;
      if (!state.pendingOathDraft.sheathCued && state.pendingOathDraft.timer <= 0.22 && (!state.player || !state.player.dashAnim)) {
        state.pendingOathDraft.sheathCued = true;
        if (global.BladeAudio && typeof global.BladeAudio.playSheathDraw === 'function') {
          global.BladeAudio.playSheathDraw();
        }
        if (state.player) {
          spawnParticles(state.player.x, state.player.y - 6, 10, '#d43828', 26, 86, 1.8, 4.0, 35);
        }
      }
      if (state.pendingOathDraft.timer <= 0 && (!state.player || !state.player.dashAnim)) {
        var pendOath = state.pendingOathDraft;
        state.pendingOathDraft = null;
        openOathDraft(pendOath.subtitle, pendOath.clearedWave, pendOath.onComplete);
        return;
      }
    }

    // 零打断跨关切换：等最后一刀 48ms 收势完（约 0.16s），保留当前手指按住/拖动并瞬间斜劈换景！
    if (state.pendingChapterSwap) {
      state.pendingChapterSwap.timer -= dt;
      if (state.pendingChapterSwap.timer <= 0 && (!state.player || !state.player.dashAnim)) {
        var sw = state.pendingChapterSwap;
        state.pendingChapterSwap = null;
        var savedPtr = state.pointerActive ? {
          pointerActive: true,
          pointerId: state.pointerId,
          pointerDownAt: state.pointerDownAt,
          dragStartX: state.dragStartX,
          dragStartY: state.dragStartY,
          dragCurrX: state.dragCurrX,
          dragCurrY: state.dragCurrY,
          dragMaxDist: state.dragMaxDist,
          dragEntered: state.dragEntered,
          dragMoved: state.dragMoved,
          dragCanceled: state.dragCanceled,
          holdSlowMo: state.holdSlowMo,
          aimAngle: state.aimAngle
        } : null;
        captureSceneSnapshot();
        loadChapter(sw.nextIdx, 'next', { carryCombo: sw.carryCombo, seamlessCut: true, savedPtr: savedPtr });
        return;
      }
    }

    var p = state.player;
    var nowMs = performance.now();
    if (p && p.focusCooldown > 0) {
      p.focusCooldown = Math.max(0, p.focusCooldown - dt);
    }
    // 原地长按 >=165ms 即可进入凝神慢镜（短点 <165ms 松手仍瞬发弹反，绝不让新手原地按住无反应！）
    if (state.pointerActive && !state.dragEntered && !state.dragCanceled && !state.holdSlowMo && (nowMs - state.pointerDownAt >= 165)) {
      state.holdSlowMo = true;
    }
    var aimingSlow = ((state.pointerActive && (state.dragMoved || state.holdSlowMo) && !state.dragCanceled) || state.keySlowMo) && p;
    var targetScale = 1.0;
    var slowAudio = false;
    var autoReleaseDash = null;
    if (nowMs < state.hitstopUntil) {
      targetScale = 0.04;
    } else if (aimingSlow) {
      var canSlow = state.surgeTime > 0 || (p.focus > 0 && p.focusCooldown <= 0);
      if (canSlow) {
        // 按真实流逝时间（未缩放 dt）消耗凝神，单次连续慢镜硬上限 ~3.6s，杜绝无限慢镜拖局
        state.slowMoHoldReal += dt;
        if (state.surgeTime > 0) {
          p.focus = 1.0;
        } else {
          p.focus = Math.max(0, p.focus - dt / SLOWMO_MAX_HOLD_SEC);
        }
        targetScale = 0.20;
        slowAudio = true;
        if ((state.surgeTime <= 0 && p.focus <= 0.005) || state.slowMoHoldReal >= SLOWMO_MAX_HOLD_SEC) {
          p.focus = 0;
          p.focusCooldown = SLOWMO_EXHAUST_CD;
          targetScale = 1.0;
          slowAudio = false;
          if (state.pointerActive) {
            var shouldDash = state.dragEntered && !state.dragCanceled;
            var releaseAng = state.aimAngle;
            var releaseLocked = state.aimLockedTarget;
            resetPointerState();
            if (shouldDash) {
              autoReleaseDash = { angle: releaseAng, locked: releaseLocked };
              spawnFloatingText(p.x, p.y - 42, '凝神终 · 破鞘！', '#b86b1b', 0.96);
            } else {
              spawnFloatingText(p.x, p.y - 42, '凝神耗尽', '#a62519', 0.96);
            }
          } else if (state.keySlowMo) {
            state.keySlowMo = false;
            state.slowMoHoldReal = 0;
            spawnFloatingText(p.x, p.y - 42, '凝神耗尽', '#a62519', 0.96);
          }
        }
      } else {
        targetScale = 1.0;
        slowAudio = false;
        if (!state.focusWarnedThisPress) {
          state.focusWarnedThisPress = true;
          spawnFloatingText(p.x, p.y - 42, '凝神不足 · 斩敌充能', '#a62519', 0.92);
        }
      }
    } else {
      state.slowMoHoldReal = 0;
      if (p && p.focus < 1.0 && p.focusCooldown <= 0) {
        p.focus = Math.min(1.0, p.focus + dt * 0.26);
      }
    }

    // 第一折新手演练：箭矢弹反慢镜辅助（第 1 箭 0.34× 慢镜导引，第 2 箭 0.76× 接近实速）
    if (state.drill && state.drill.active && state.drill.step === 'parry' && p) {
      for (var da = 0; da < state.projectiles.length; da++) {
        var dpr = state.projectiles[da];
        if (!dpr.deflected && dpr.isDrillArrow) {
          var dDist = Math.hypot(dpr.x - p.x, dpr.y - p.y);
          var dDot = (p.x - dpr.x) * dpr.vx + (p.y - dpr.y) * dpr.vy;
          if (dDot > 0 && dDist <= 205) {
            state.ch2CoachActive = true;
            state.ch2CoachArrow = dpr;
            state.cueTimer = Math.max(state.cueTimer, 2.2);
            break;
          }
        }
      }
    }
    // 弹反慢镜导引自然落地第二折（飞矢惊鸿）：每位玩家首次直面弓手时必得 0.34× 慢镜金圈教学！
    if (!(state.drill && state.drill.active) && state.runType === 'story' && state.chapterIndex === 1 && !state.firstArrowCue && p) {
      for (var ca = 0; ca < state.projectiles.length; ca++) {
        var cpr = state.projectiles[ca];
        if (!cpr.deflected && cpr.isCoachArrow) {
          var cDist = Math.hypot(cpr.x - p.x, cpr.y - p.y);
          var cDot = (p.x - cpr.x) * cpr.vx + (p.y - cpr.y) * cpr.vy;
          if (cDot > 0 && cDist <= 195) {
            state.firstArrowCue = true;
            state.ch2CoachActive = true;
            state.ch2CoachArrow = cpr;
            state.cueTimer = 2.8;
            break;
          }
        }
      }
    }
    if (state.ch2CoachActive) {
      var coachPr = state.ch2CoachArrow;
      var coachAlive = coachPr && !coachPr.deflected && state.projectiles.indexOf(coachPr) !== -1;
      var coachDist = (coachAlive && p) ? Math.hypot(coachPr.x - p.x, coachPr.y - p.y) : Infinity;
      var coachDot = (coachAlive && p) ? ((p.x - coachPr.x) * coachPr.vx + (p.y - coachPr.y) * coachPr.vy) : -1;
      if (!coachAlive || state.cueTimer <= 0 || coachDist > 240) {
        state.ch2CoachActive = false;
        state.ch2CoachArrow = null;
        state.cueTimer = 0;
      } else if (coachDot < 0 && coachDist > 42) {
        // 教学箭已从身侧掠过未弹反：清晰反馈「偏晚」并退出教学慢镜
        state.ch2CoachActive = false;
        state.ch2CoachArrow = null;
        state.cueTimer = 0;
        spawnFloatingText(p.x, p.y - 44, (state.drill && state.drill.active) ? '偏晚 · 再来一箭' : '偏晚', '#a62519', 1.10);
        if (state.drill && state.drill.active && state.drill.step === 'parry') {
          state.drill.feedbackText = '偏晚 · 箭尖进金圈再按！';
          state.drill.feedbackTone = 'warn';
          syncDrillUI();
        }
      } else {
        state.cueTimer = Math.max(0, state.cueTimer - dt);
        var drillSlow = (state.drill && state.drill.active && state.drill.parryProgress >= 1) ? 0.76 : 0.34;
        targetScale = Math.min(targetScale, drillSlow);
      }
    } else if (state.cueTimer > 0) {
      state.cueTimer = Math.max(0, state.cueTimer - dt);
      targetScale = Math.min(targetScale, 0.35);
    }
    global.BladeAudio.setSlowMo(slowAudio);
    updateParryCounterState();

    if (autoReleaseDash) {
      tryExecuteDash(autoReleaseDash.angle, autoReleaseDash.locked);
    }

    state.timeScale = targetScale;
    var gdt = dt * state.timeScale;
    state.gameTime += gdt;

    updateAmbient(gdt);
    if (state.drill && state.drill.active) {
      updateDrillState(dt);
    }
    // 波间预告用真实时间，避免瞄准时把等待拉长五倍。
    if (!state.pendingSpawns.length && state.surgeTime > 0) {
      state.surgeTime = Math.max(0, state.surgeTime - dt);
    }
    tickCombatHud(dt);
    // 流式增援导演（无尽 7~9 墨潮波 / 15 暴走波等）：场上维持 <=5 只保证清晰可读，边杀边墨影补刷！
    if (state.runType === 'endless' && state.waveReinforceQueue.length > 0 && (state.enemies.length + state.pendingSpawns.length) <= 3) {
      var batchN = Math.min(3, state.waveReinforceQueue.length);
      var nextBatch = state.waveReinforceQueue.splice(0, batchN);
      for (var ri = 0; ri < nextBatch.length; ri++) {
        var rDef = nextBatch[ri];
        var rPl = (rDef.type !== 'boss' && rDef.type !== 'sorcerer') ? findSupportPlatform(rDef.x, rDef.y) : null;
        var rsx = rPl ? clamp(rDef.x, rPl.x + 18, rPl.x + rPl.w - 18) : rDef.x;
        var rsy = rDef.type === 'sorcerer' ? clamp(rDef.y, ARENA_MIN_Y + 42, ARENA_MAX_Y - 120) : (rPl ? rPl.y - 18 : rDef.y);
        state.pendingSpawns.push({
          def: { type: rDef.type, x: rsx, y: rsy, bossVariant: rDef.bossVariant, hpOverride: rDef.hpOverride },
          timer: 0.28 + ri * 0.08,
          maxTimer: 0.28 + ri * 0.08
        });
      }
    }

    // 无尽特殊天象驱动（雷雨天象每 4.0s 降落一道可预判的天雷剑柱；血月疾风吹动竹叶加速）
    if (state.runType === 'endless' && state.endlessWeather === 'thunder' && state.enemies.length > 0 && p) {
      state.weatherTimer -= gdt;
      if (state.weatherTimer <= 0) {
        state.weatherTimer = 3.9;
        var boltX = clamp(p.x + (Math.random() - 0.5) * 44, 54, LOGICAL_W - 54);
        state.skyBlades.push({ x: boltX, timer: 0.72, maxTimer: 0.72, struck: false });
      }
    }

    if (state.combo100BannerTimer > 0) {
      state.combo100BannerTimer = Math.max(0, state.combo100BannerTimer - dt);
    }
    for (var sbi = state.sheathBlades.length - 1; sbi >= 0; sbi--) {
      state.sheathBlades[sbi].life -= dt;
      if (state.sheathBlades[sbi].life <= 0) state.sheathBlades.splice(sbi, 1);
    }

    updatePendingSpawns(dt);
    if (state.pointerActive && state.dragMoved) refreshAim();
    updateEchoTrails(gdt);
    updatePlayer(gdt, dt);
    updateEnemies(gdt);
    updateProjectiles(gdt);
    updateSkyBlades(gdt);
    updateEffects(dt);
    if (state.mode !== 'playing') return;
    // 同一刀的多杀、反箭、墨莲奖励结算完，再判断是否清场。
    checkWaveProgression();
    if (state.mode !== 'playing') return;

    if (state.comboTimer > 0 && !state.pendingChapterSwap && !state.pendingSealDraft && !state.pendingOathDraft && (state.enemies.length > 0 || !state.pendingSpawns.length)) {
      state.comboTimer -= gdt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        resetComboMilestones();
        syncHud();
      }
    }

    processInputBuffer();
  }

  function queueBufferedAction(type, angle) {
    var exp = performance.now() + INPUT_BUFFER_MS;
    for (var i = 0; i < state.inputBuffer.length; i++) {
      if (state.inputBuffer[i].type === type) {
        state.inputBuffer[i].expiresAt = exp;
        state.inputBuffer[i].angle = angle;
        return;
      }
    }
    state.inputBuffer.push({ type: type, angle: angle, expiresAt: exp });
  }

  function computeKeyboardDashAngle() {
    var p = state.player;
    var dx = (state.keys.ArrowRight || state.keys.KeyD ? 1 : 0) - (state.keys.ArrowLeft || state.keys.KeyA ? 1 : 0);
    var dy = (state.keys.ArrowDown || state.keys.KeyS ? 1 : 0) - (state.keys.ArrowUp || state.keys.KeyW ? 1 : 0);
    if (dx !== 0 || dy !== 0) {
      var raw = Math.atan2(dy, dx);
      return computeAssistedAngle(raw, 0.52);
    }
    // 未按方向键时优先自动锁定附近可斩敌/飞矢（优先面朝方向，兼顾近身突袭），让纯键盘操作与划屏同等流畅
    if (p) {
      var best = null;
      var bestScore = Infinity;
      for (var j = 0; j < state.projectiles.length; j++) {
        var pr = state.projectiles[j];
        if (pr.deflected) continue;
        var pd = Math.hypot(pr.x - p.x, pr.y - p.y);
        if (pd >= 16 && pd <= 240) {
          var pScore = pd * 0.72;
          if (pScore < bestScore) { bestScore = pScore; best = { x: pr.x, y: pr.y, dist: pd, ref: pr }; }
        }
      }
      for (var i = 0; i < state.enemies.length; i++) {
        var en = state.enemies[i];
        if (!en || en.hp <= 0 || isRedLethalAttack(en)) continue;
        var ed = Math.hypot(en.x - p.x, en.y - p.y);
        if (ed >= 16 && ed <= 265) {
          var sameSide = ((en.x - p.x) * p.facing >= -16) ? 1.0 : 1.32;
          var eScore = ed * sameSide;
          if (eScore < bestScore) { bestScore = eScore; best = { x: en.x, y: en.y, dist: ed, ref: en }; }
        }
      }
      if (best) {
        var lockAng = Math.atan2(best.y - p.y, best.x - p.x);
        state.aimLockedTarget = { x: best.x, y: best.y, angle: lockAng, dist: best.dist, ref: best.ref };
        return lockAng;
      }
    }
    state.aimLockedTarget = null;
    return (p && p.facing > 0) ? -0.35 : -Math.PI + 0.35;
  }

  function processInputBuffer() {
    var p = state.player;
    if (!p || state.mode !== 'playing' || state.inputBuffer.length === 0) return;
    var nowMs = performance.now();
    for (var i = 0; i < state.inputBuffer.length; ) {
      var act = state.inputBuffer[i];
      if (nowMs > act.expiresAt) {
        state.inputBuffer.splice(i, 1);
        continue;
      }
      var consumed = false;
      if (act.type === 'parry' && p.parryCooldown <= 0) {
        state.inputBuffer.splice(i, 1);
        tryExecuteParry();
        consumed = true;
      } else if (act.type === 'drop' && !p.dashAnim && getStandingUpperPlatform(p)) {
        state.inputBuffer.splice(i, 1);
        triggerPlatformDrop(p);
        consumed = true;
      } else if (act.type === 'jump' && !p.dashAnim && (p.grounded || p.coyoteTimer > 0)) {
        state.inputBuffer.splice(i, 1);
        p.vy = -385;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.scaleX = 0.82;
        p.scaleY = 1.24;
        consumed = true;
      } else if (act.type === 'dash' && p.dashCooldown <= 0 && !p.dashAnim) {
        state.inputBuffer.splice(i, 1);
        var ang = typeof act.angle === 'number' ? computeAssistedAngle(act.angle) : computeKeyboardDashAngle();
        tryExecuteDash(ang, state.aimLockedTarget);
        state.aimLockedTarget = null;
        consumed = true;
      }
      if (!consumed) i++;
      if (state.mode !== 'playing') break;
    }
  }

  function updatePendingSpawns(dt) {
    for (var i = state.pendingSpawns.length - 1; i >= 0; i--) {
      var sp = state.pendingSpawns[i];
      sp.timer -= dt;
      if (sp.timer <= 0) {
        state.pendingSpawns.splice(i, 1);
        var en = createEnemy(sp.def);
        state.enemies.push(en);
        if (sp.grantShield) grantSpawnShield(1.3);
        spawnParticles(en.x, en.y, 14, '#1a1f27', 40, 150, 2, 6, 80);
        syncHud();
      }
    }
  }

  function updateEchoTrails(dt) {
    for (var i = state.echoTrails.length - 1; i >= 0; i--) {
      var tr = state.echoTrails[i];
      tr.life -= dt;
      if (tr.triggered && !tr.fired) {
        tr.delay -= dt;
        if (tr.delay <= 0) executeEchoSlash(tr);
      }
      if (tr.life <= 0) state.echoTrails.splice(i, 1);
    }
  }

  function updateAmbient(dt) {
    var rainDensity = state.mode === 'title' ? 0.35 : (global.BladeLevels.CHAPTERS[state.chapterIndex] ? global.BladeLevels.CHAPTERS[state.chapterIndex].palette.rain : 0.4);
    var minX = Math.min(-60, view.minX - 40);
    var maxX = Math.max(LOGICAL_W + 60, view.maxX + 40);
    var minY = Math.min(-60, view.minY - 40);
    var maxY = Math.max(LOGICAL_H + 60, view.maxY + 40);
    for (var cb = 0; cb < state.cloudBands.length; cb++) {
      var band = state.cloudBands[cb];
      band.x += band.speed * dt;
      if (band.speed > 0 && band.x > maxX + band.w) band.x = minX - band.w;
      if (band.speed < 0 && band.x < minX - band.w) band.x = maxX + band.w;
    }
    for (var r = 0; r < state.rainDrops.length; r++) {
      var drop = state.rainDrops[r];
      drop.x -= drop.speed * 0.18 * dt;
      drop.y += drop.speed * dt * (0.6 + rainDensity * 0.6);
      if (drop.y > maxY) { drop.y = minY; drop.x = minX + Math.random() * (maxX - minX + 80); }
      if (drop.x < minX) drop.x = maxX;
    }
    for (var l = 0; l < state.leaves.length; l++) {
      var lf = state.leaves[l];
      lf.vx += (-30 - lf.vx) * Math.min(1, dt * 1.5);
      lf.vy += (28 - lf.vy) * Math.min(1, dt * 1.5);
      lf.x += lf.vx * dt;
      lf.y += lf.vy * dt;
      lf.rot += lf.vrot * dt;
      if (lf.x < minX) lf.x = maxX;
      if (lf.y > maxY) { lf.y = minY; lf.x = minX + Math.random() * (maxX - minX); }
    }
    // 平台飞檐雨滴微漪更新（按章节雨量自然生成，极低逐帧开销）
    if (state.platforms.length > 0) {
      state.rippleTimer -= dt;
      if (state.rippleTimer <= 0) {
        state.rippleTimer = 0.08 + (1 - Math.min(0.9, rainDensity)) * 0.16;
        var rpl = state.platforms[Math.floor(Math.random() * state.platforms.length)];
        if (rpl && rpl.w > 24) {
          state.rainRipples.push({
            x: rpl.x + 12 + Math.random() * (rpl.w - 24),
            y: rpl.y + 0.5,
            life: 0.42,
            maxLife: 0.42,
            maxR: 9 + Math.random() * 6
          });
          if (state.rainRipples.length > 14) state.rainRipples.shift();
        }
      }
      for (var rp = state.rainRipples.length - 1; rp >= 0; rp--) {
        state.rainRipples[rp].life -= dt;
        if (state.rainRipples[rp].life <= 0) state.rainRipples.splice(rp, 1);
      }
    }
  }

  function updatePlayer(dt, realDt) {
    var p = state.player;
    if (!p) return;

    var inFocusAim = state.timeScale <= 0.25 && state.pointerActive && (state.dragMoved || state.holdSlowMo) && !state.dragCanceled;
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - (inFocusAim ? Math.max(dt, realDt * 0.55) : dt));
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.spawnShieldTimer > 0) p.spawnShieldTimer = Math.max(0, p.spawnShieldTimer - realDt);
    if (p.dropThroughTimer > 0) p.dropThroughTimer = Math.max(0, p.dropThroughTimer - dt);
    if (p.parryTimer > 0) p.parryTimer = Math.max(0, p.parryTimer - dt);
    if (p.parryCooldown > 0) p.parryCooldown = Math.max(0, p.parryCooldown - dt);
    if (p.perfectParryFlash > 0) p.perfectParryFlash = Math.max(0, p.perfectParryFlash - realDt);
    if (p.bladeFlashTimer > 0) p.bladeFlashTimer = Math.max(0, p.bladeFlashTimer - realDt);
    if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    if (p.hangTimer > 0) p.hangTimer = Math.max(0, p.hangTimer - dt);

    var springT = 1 - Math.exp(-16 * realDt);
    p.scaleX += (1 - p.scaleX) * springT;
    p.scaleY += (1 - p.scaleY) * springT;

    if (p.dashAnim) {
      var da = p.dashAnim;
      da.elapsed += realDt;
      var prog = clamp(da.elapsed / da.dur, 0, 1);
      var eased = 1 - Math.pow(1 - prog, 3);
      p.x = clamp(da.x1 + (da.x2 - da.x1) * eased, ARENA_MIN_X, ARENA_MAX_X);
      p.y = clamp(da.y1 + (da.y2 - da.y1) * eased, ARENA_MIN_Y, ARENA_MAX_Y);
      state.afterimages.push({ x: p.x, y: p.y, facing: p.facing, life: 0.24, maxLife: 0.24 });
      if (prog >= 1) {
        if (da.bounceVx !== null) {
          // 正面撞盾真反弹！
          p.vx = da.bounceVx;
          p.vy = da.bounceVy;
        } else {
          p.vx = Math.cos(da.angle) * 145;
          p.vy = Math.sin(da.angle) * 85 - 52;
        }
        p.dashAnim = null;
      }
      updatePlayerSash(p, realDt);
      return;
    }

    var moveX = 0;
    if (state.keys.ArrowLeft || state.keys.KeyA) moveX -= 1;
    if (state.keys.ArrowRight || state.keys.KeyD) moveX += 1;
    if (moveX !== 0) {
      p.vx += (moveX * 265 - p.vx) * (1 - Math.exp(-14 * dt));
      p.facing = moveX;
    } else {
      var drag = p.grounded ? 12 : 3.2;
      p.vx *= Math.exp(-drag * dt);
    }

    if (inFocusAim && !p.grounded) {
      // 凝神慢镜滞空收势：按住瞄准时稳住惯性漂移，让三痕结阵预影丝滑锁定不脱钩
      p.vx *= Math.exp(-9 * realDt);
      p.vy *= Math.exp(-6 * realDt);
    }

    var grav = inFocusAim ? 140 : (p.hangTimer > 0 ? 175 : (p.vy > 0 ? 960 : 620));
    p.vy = Math.min(540, p.vy + grav * dt);

    var prevY = p.y;
    p.x = clamp(p.x + p.vx * dt, ARENA_MIN_X, ARENA_MAX_X);
    p.y = clamp(p.y + p.vy * dt, ARENA_MIN_Y, LOGICAL_H - 102);

    var lowestY = getLowestPlatformY();
    var wasGrounded = p.grounded;
    p.grounded = false;
    if (p.vy >= 0) {
      for (var i = 0; i < state.platforms.length; i++) {
        var pl = state.platforms[i];
        if (p.dropThroughTimer > 0 && pl.y < lowestY - 12 && pl.y <= p.dropThroughY + 8) {
          continue;
        }
        if (p.x >= pl.x - 10 && p.x <= pl.x + pl.w + 10) {
          if (prevY + p.r <= pl.y + 8 && p.y + p.r >= pl.y) {
            p.y = pl.y - p.r;
            p.vy = 0;
            p.grounded = true;
            p.dropThroughTimer = 0;
            if (!wasGrounded) {
              p.scaleX = 1.24;
              p.scaleY = 0.78;
              global.BladeAudio.playLand();
              spawnParticles(p.x, pl.y, 6, '#4c463c', 25, 85, 2, 4, 160);
            }
            break;
          }
        }
      }
    }

    // 踏雾救生：落到底部边缘时轻功蹬雾回弹 + 水墨云团音效反馈！
    if (p.y > LOGICAL_H - 108) {
      p.y = LOGICAL_H - 108;
      p.vy = -360;
      p.charges = Math.max(1, p.charges);
      spawnParticles(p.x, p.y + 12, 12, 'rgba(245,238,224,0.85)', 40, 140, 3, 7, -60);
      global.BladeAudio.playMistStep();
      syncHud();
    }

    if (p.grounded) {
      p.coyoteTimer = 0.12;
      if (p.charges < p.maxCharges) p.chargeRegenTimer += dt * 2.15;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
      if (p.charges < p.maxCharges) p.chargeRegenTimer += dt * 0.42;
    }
    if (p.chargeRegenTimer >= 1.0 && p.charges < p.maxCharges) {
      p.chargeRegenTimer = 0;
      p.charges += 1;
      global.BladeAudio.playChargeReady();
      syncHud();
    }

    updatePlayerSash(p, dt);
  }

  function updatePlayerSash(p, dt) {
    var anchorX = p.x - p.facing * 7;
    var anchorY = p.y - 1;
    p.sashPoints.unshift({ x: anchorX, y: anchorY });
    if (p.sashPoints.length > 15) p.sashPoints.pop();
    var speedMag = Math.hypot(p.vx, p.vy);
    var whipScale = 1 + clamp(speedMag / 260, 0, 1.45);
    for (var sp = 1; sp < p.sashPoints.length; sp++) {
      var pt = p.sashPoints[sp];
      var lag = sp / p.sashPoints.length;
      pt.x -= (p.facing * (34 + lag * 24) + p.vx * 0.20) * dt;
      pt.y += (Math.sin(state.realTime * (9.5 + whipScale * 3) + sp * 0.68) * (16 + lag * 14) - p.vy * 0.14 - 8 * lag) * dt;
    }
  }

  function updateEnemies(dt) {
    var p = state.player;
    var diff = getRunDiffConfig();
    var isCh1Intro = state.runType === 'story' && state.chapterIndex === 0;
    var weatherBoost = (state.runType === 'endless' && state.endlessWeather === 'bloodwind') ? 1.12 : 1.0;
    var oathPace = (state.runType === 'endless' && state.activeBloodOath && state.activeBloodOath.enemyPaceMult) ? state.activeBloodOath.enemyPaceMult : 1.0;
    var paceDt = dt * diff.pace * weatherBoost * oathPace * (isCh1Intro ? 0.65 : 1.0);
    var anyMeleeWinding = false;
    for (var u = 0; u < state.enemies.length; u++) {
      if ((state.enemies[u].type === 'umbrella' || state.enemies[u].type === 'footman') && state.enemies[u].aiState === 'windup') {
        anyMeleeWinding = true; break;
      }
    }

    for (var i = state.enemies.length - 1; i >= 0; i--) {
      if (state.mode !== 'playing') break;
      var en = state.enemies[i];
      if (!en || en.hp <= 0) continue;
      if (en.hurtFlash > 0) en.hurtFlash = Math.max(0, en.hurtFlash - dt);
      if (en.flawTimer > 0) en.flawTimer = Math.max(0, en.flawTimer - dt);
      en.scaleX += (1 - en.scaleX) * (1 - Math.exp(-14 * dt));
      en.scaleY += (1 - en.scaleY) * (1 - Math.exp(-14 * dt));

      if (en.type !== 'boss' && en.type !== 'sorcerer') {
        if (!en.grounded) {
          var prevEY = en.y;
          en.vy = Math.min(520, en.vy + 880 * dt);
          en.y += en.vy * dt;
          for (var pi = 0; pi < state.platforms.length; pi++) {
            var pl = state.platforms[pi];
            if (en.x >= pl.x - 10 && en.x <= pl.x + pl.w + 10) {
              if (prevEY + 18 <= pl.y + 10 && en.y + 18 >= pl.y) {
                en.y = pl.y - 18;
                en.vy = 0;
                en.grounded = true;
                en.homePlat = pl;
                break;
              }
            }
          }
          // 若刺客跌入平台裂隙，立即墨烟瞬回最近合法平台表面，杜绝虚空站立！
          if (!en.grounded && en.y > LOGICAL_H - 125) {
            var fallbackPl = en.homePlat || state.platforms[0];
            spawnParticles(en.x, en.y, 10, '#161a21', 35, 110, 2, 5, 60);
            en.x = fallbackPl.x + fallbackPl.w * 0.5;
            en.y = fallbackPl.y - 18;
            en.vy = 0;
            en.grounded = true;
            en.homePlat = fallbackPl;
            spawnParticles(en.x, en.y, 10, '#d43828', 35, 110, 2, 5, 60);
          }
        }
      }

      if (en.stunTimer > 0) {
        en.stunTimer = Math.max(0, en.stunTimer - dt);
        if (en.stunTimer === 0 && en.type === 'boss') {
          en.shieldIntact = true;
          en.maxArmorHits = en.bossPhase >= 2 ? 2 : 1;
          en.armorHits = en.maxArmorHits;
          en.aiState = 'idle';
          en.aiTimer = 0.52;
          syncHud();
        }
        continue;
      }

      var dx = p.x - en.x;
      var dy = p.y - en.y;
      var dist = Math.hypot(dx, dy);

      var wantFacing = dx >= 0 ? 1 : -1;
      if (en.type === 'umbrella') {
        if (en.aiState === 'idle') {
          if (wantFacing !== en.facing) {
            en.turnDelay += dt;
            if (en.turnDelay >= 0.18) { en.facing = wantFacing; en.turnDelay = 0; }
          } else {
            en.turnDelay = 0;
          }
        }
      } else {
        en.facing = wantFacing;
      }

      if (en.isDrillDummy) {
        continue;
      }
      if (en.isDrillArcher) {
        if (state.drill && state.drill.active && state.drill.step === 'parry' && state.drill.transitionTimer <= 0) {
          if (en.aiState === 'idle') {
            if (state.projectiles.length === 0) {
              en.aiTimer -= dt;
              if (en.aiTimer <= 0) {
                en.aiState = 'aim';
                en.telegraphMax = 0.62;
                en.telegraphTimer = 0.62;
                en.aimAngle = Math.atan2(dy, dx);
              }
            }
          } else if (en.aiState === 'aim') {
            en.aimAngle = Math.atan2(dy, dx);
            en.telegraphTimer -= dt;
            if (en.telegraphTimer <= 0) {
              var drillSp = state.drill.parryProgress === 0 ? 300 : 350;
              fireArrow(en.x, en.y - 4, en.aimAngle, drillSp, false, true);
              en.aiState = 'idle';
              en.aiTimer = 0.92;
            }
          }
        }
        continue;
      }

      if (en.type === 'footman' || en.type === 'umbrella') {
        var eb = getEnemyXBounds(en);
        var pMinX = eb.minX;
        var pMaxX = eb.maxX;
        if (en.aiState === 'idle') {
          en.aiTimer -= paceDt;
          // 第一折新手缓坡仅温和迈步；第二折起高速逼近压缩站桩空间
          var walkDyCap = isCh1Intro ? 110 : 195;
          if (Math.abs(dy) < walkDyCap && Math.abs(dx) > 40) {
            var baseWalk = isCh1Intro ? 68 : (en.type === 'umbrella' ? 86 : 128);
            var walkSp = baseWalk * (1 + state.pressure * 0.65) * (isCh1Intro ? Math.min(diff.pace, 1.05) : diff.pace);
            en.x = clamp(en.x + wantFacing * walkSp * dt, pMinX, pMaxX);
          }
          var aggroDist = isCh1Intro ? 255 : 335;
          var aggroDy = isCh1Intro ? 105 : 165;
          if (en.aiTimer <= 0 && dist < aggroDist && Math.abs(dy) < aggroDy) {
            en.aiState = 'windup';
            en.telegraphTimer = isCh1Intro
              ? 0.54
              : Math.max(0.22, (en.type === 'umbrella' ? 0.38 : 0.34) - state.pressure * 0.14);
          }
        } else if (en.aiState === 'windup') {
          en.telegraphTimer -= paceDt;
          if (en.telegraphTimer <= 0) {
            en.aiState = 'lunge';
            var baseLunge = isCh1Intro ? 245 : (en.type === 'umbrella' ? 305 : 365);
            en.vx = en.facing * baseLunge * (isCh1Intro ? 1.0 : (0.9 + 0.12 * diff.pace));
            en.aiTimer = isCh1Intro ? 0.22 : 0.25;
          }
        } else if (en.aiState === 'lunge') {
          en.x = clamp(en.x + en.vx * dt, pMinX, pMaxX);
          en.aiTimer -= dt;
          if (Math.hypot(p.x - en.x, p.y - en.y) < en.r + p.r + 6) {
            hurtPlayer(en.x, en);
            if (state.mode !== 'playing') break;
            var lungeIdx = state.enemies.indexOf(en);
            if (en.hp <= 0 || lungeIdx === -1) {
              i = Math.min(i, state.enemies.length);
              continue;
            }
            i = Math.min(i, lungeIdx);
          }
          if (en.aiTimer <= 0) {
            en.aiState = 'idle';
            en.aiTimer = isCh1Intro
              ? 0.88
              : Math.max(0.28, (en.type === 'umbrella' ? 0.56 : 0.46) - state.pressure * 0.24);
            en.vx = 0;
          }
        }
      } else if (en.type === 'archer') {
        // 压制箭雨：第 3 折/无尽第 2 波起双矢扇箭，第 6 折/无尽第 6 波起三矢连扇！
        en.aiTimer -= paceDt * (anyMeleeWinding ? 0.90 : 1.0);
        if (en.aiState === 'idle' && en.aiTimer <= 0) {
          en.aiState = 'aim';
          en.telegraphTimer = Math.max(0.28, 0.44 - state.pressure * 0.24);
          en.aimAngle = Math.atan2(dy, dx);
        } else if (en.aiState === 'aim') {
          en.aimAngle = Math.atan2(dy, dx);
          en.telegraphTimer -= paceDt;
          if (en.telegraphTimer <= 0) {
            var oathArrowMult = (state.runType === 'endless' && state.activeBloodOath && state.activeBloodOath.arrowSpeedMult) ? state.activeBloodOath.arrowSpeedMult : 1.0;
            var arrowSp = (410 + state.pressure * 190) * diff.arrowMult * oathArrowMult;
            var tripleFan = (state.runType === 'story' && state.chapterIndex >= 5) || (state.runType === 'endless' && state.endlessWave >= 6);
            var dualFan = (state.runType === 'story' && state.chapterIndex >= 2) || (state.runType === 'endless' && state.endlessWave >= 2);
            if (tripleFan) {
              fireArrow(en.x, en.y - 4, en.aimAngle - 0.13, arrowSp, false);
              fireArrow(en.x, en.y - 4, en.aimAngle, arrowSp, false);
              fireArrow(en.x, en.y - 4, en.aimAngle + 0.13, arrowSp, false);
            } else if (dualFan) {
              fireArrow(en.x, en.y - 4, en.aimAngle - 0.085, arrowSp, false);
              fireArrow(en.x, en.y - 4, en.aimAngle + 0.085, arrowSp, false);
            } else {
              fireArrow(en.x, en.y - 4, en.aimAngle, arrowSp, false);
            }
            en.aiState = 'idle';
            en.aiTimer = Math.max(0.46, 0.72 - state.pressure * 0.42);
          }
        }
      } else if (en.type === 'assassin') {
        en.aiTimer -= paceDt;
        if (en.aiState === 'idle' && en.aiTimer <= 0) {
          en.aiState = 'windup';
          en.telegraphMax = Math.max(0.38, 0.48 - state.pressure * 0.14);
          en.telegraphTimer = en.telegraphMax;
          var targetX = clamp(p.x + (dx > 0 ? -42 : 42), 40, LOGICAL_W - 40);
          var targetY = clamp(p.y, 130, LOGICAL_H - 145);
          var snapPl = findSupportPlatform(targetX, targetY);
          var nearSnap = snapPl && Math.abs((snapPl.y - 18) - targetY) <= 56;
          en.blinkTargetX = nearSnap ? clamp(targetX, snapPl.x + 18, snapPl.x + snapPl.w - 18) : targetX;
          en.blinkTargetY = nearSnap ? snapPl.y - 18 : targetY;
        } else if (en.aiState === 'windup') {
          en.telegraphTimer -= paceDt;
          if (en.telegraphTimer <= 0) {
            spawnParticles(en.x, en.y, 10, '#161a21', 40, 120, 2, 5, 60);
            en.x = en.blinkTargetX;
            en.y = en.blinkTargetY;
            en.grounded = false;
            en.vy = 0;
            spawnParticles(en.x, en.y, 12, '#d43828', 40, 140, 2, 5, 60);
            var blinkHitDist = Math.hypot(p.x - en.x, p.y - en.y);
            if (p.parryTimer > 0 && blinkHitDist <= ASSASSIN_PARRY_DIST) {
              var aIdx = state.enemies.indexOf(en);
              if (aIdx !== -1) counterAttackEnemy(en, aIdx, p);
              grantParryReward(p, true, 1, true);
              i = Math.min(i, state.enemies.length);
              if (state.mode !== 'playing') break;
              continue;
            }
            if (blinkHitDist < en.r + p.r + 28) {
              hurtPlayer(en.x, en);
              if (state.mode !== 'playing') break;
              var blinkIdx = state.enemies.indexOf(en);
              if (en.hp <= 0 || blinkIdx === -1) {
                i = Math.min(i, state.enemies.length);
                continue;
              }
              i = Math.min(i, blinkIdx);
            }
            en.aiState = 'idle';
            en.aiTimer = Math.max(0.42, 0.66 - state.pressure * 0.35);
          }
        }
      } else if (en.type === 'sorcerer') {
        // 墨符咒师：道袍悬空缓移，每隔数秒凝出追踪朱砂墨符弹（可被玩家弹反直接一击反杀！）
        var hoverY = clamp(en.floatBaseY + Math.sin(state.gameTime * 3.1 + en.driftPhase) * 9, ARENA_MIN_Y + 34, ARENA_MAX_Y - 108);
        en.y += (hoverY - en.y) * (1 - Math.exp(-8 * dt));
        // 保持中距拉扯（距玩家过近则轻飘退避，过远则轻步游弋）
        var desiredVx = Math.sin(state.gameTime * 1.1 + en.driftPhase) * 28;
        if (dist < 130) desiredVx = (en.x >= p.x ? 1 : -1) * 52;
        else if (dist > 280) desiredVx = (p.x >= en.x ? 1 : -1) * 34;
        en.x = clamp(en.x + desiredVx * dt, 52, LOGICAL_W - 52);

        var hasOwnOrb = false;
        for (var oi = 0; oi < state.projectiles.length; oi++) {
          var opr = state.projectiles[oi];
          if (opr && opr.isTalisman && !opr.deflected && opr.owner === en) {
            hasOwnOrb = true;
            break;
          }
        }
        if (en.aiState === 'idle') {
          if (!hasOwnOrb) {
            en.aiTimer -= paceDt;
            if (en.aiTimer <= 0) {
              en.aiState = 'cast';
              en.telegraphMax = Math.max(0.56, 0.72 - state.pressure * 0.16);
              en.telegraphTimer = en.telegraphMax;
              en.aimAngle = Math.atan2(dy, dx);
            }
          }
        } else if (en.aiState === 'cast') {
          en.aimAngle = Math.atan2(dy, dx);
          en.telegraphTimer -= paceDt;
          if (en.telegraphTimer <= 0) {
            fireTalismanOrb(en);
            en.aiState = 'idle';
            en.aiTimer = Math.max(1.75, 2.55 - state.pressure * 0.65);
          }
        }
      } else if (en.type === 'boss') {
        updateBoss(en, p, dt);
        if (state.mode !== 'playing') break;
        var bossIdx = state.enemies.indexOf(en);
        i = bossIdx === -1 ? Math.min(i, state.enemies.length) : Math.min(i, bossIdx);
      }

      // 严格竞技场边距钳制 + 2.5s 越界/卡边自救看门狗（墨烟瞬回场内合法平台）
      if (state.enemies.indexOf(en) !== -1 && en.hp > 0) {
        var bnd = getEnemyXBounds(en);
        var outOfArena = (en.x < bnd.margin || en.x > LOGICAL_W - bnd.margin || en.y < ARENA_MIN_Y || en.y > ARENA_MAX_Y);
        en.x = clamp(en.x, bnd.margin, LOGICAL_W - bnd.margin);
        if (en.type === 'boss') {
          en.y = clamp(en.y, 130, LOGICAL_H - 155);
        } else if (en.type === 'sorcerer') {
          en.y = clamp(en.y, ARENA_MIN_Y + 26, ARENA_MAX_Y - 90);
        } else {
          en.y = clamp(en.y, ARENA_MIN_Y, ARENA_MAX_Y);
        }
        var pinnedAtEdge = (en.type === 'footman' || en.type === 'umbrella') && en.homePlat && en.aiState === 'idle' &&
          ((en.x <= bnd.minX + 3 && dx < -38) || (en.x >= bnd.maxX - 3 && dx > 38));
        var unreachableStraggler = en.type !== 'boss' && en.type !== 'sorcerer' && state.enemies.length <= 2 && en.aiState === 'idle' &&
          Math.abs(dy) > 155 && dist > 235;
        if (outOfArena || (en.type !== 'boss' && en.type !== 'sorcerer' && !en.grounded) || pinnedAtEdge || unreachableStraggler) {
          en.offEdgeTimer = (en.offEdgeTimer || 0) + dt;
          if (en.offEdgeTimer >= 2.5) {
            relocateEnemyInArena(en);
          }
        } else {
          en.offEdgeTimer = Math.max(0, (en.offEdgeTimer || 0) - dt * 2.5);
        }
      }
    }
  }

  function updateBoss(en, p, dt) {
    var diff = getRunDiffConfig();
    var paceDt = dt * diff.pace;
    var p2Cut = Math.round(en.maxHp * 0.68);
    var p3Cut = Math.round(en.maxHp * 0.36);
    en.bossPhase = en.hp <= p3Cut ? 3 : (en.hp <= p2Cut ? 2 : 1);
    if (en.bossPhase >= 2 && en.bossPhase > (en.lastPhaseTriggered || 1)) {
      en.lastPhaseTriggered = en.bossPhase;
      triggerBossPhaseCataclysm(en, en.bossPhase);
    }
    var oathBossArrow = (state.runType === 'endless' && state.activeBloodOath && state.activeBloodOath.arrowSpeedMult) ? state.activeBloodOath.arrowSpeedMult : 1.0;
    if (en.aiState === 'idle') {
      en.aiTimer -= paceDt;
      en.x += (en.bossAnchorX - en.x) * (1 - Math.exp(-4.4 * dt));
      en.y += (en.bossAnchorY + Math.sin(state.gameTime * 3.6) * 14 - en.y) * (1 - Math.exp(-4.4 * dt));

      if (en.aiTimer <= 0) {
        var pat = en.bossPatternIdx % 3;
        en.bossPatternIdx++;
        if (pat === 0) {
          en.aiState = 'volley_windup';
          en.telegraphTimer = en.bossPhase === 3 ? 0.42 : 0.52;
          en.aimAngle = Math.atan2(p.y - en.y, p.x - en.x);
        } else if (pat === 1) {
          en.aiState = 'iaido_windup';
          en.telegraphTimer = en.bossPhase === 3 ? 0.40 : 0.48;
          en.dashTargetX = clamp(p.x + (p.x > en.x ? 75 : -75), 55, LOGICAL_W - 55);
          en.dashTargetY = clamp(p.y, 180, LOGICAL_H - 165);
        } else {
          en.aiState = 'rain_windup';
          en.telegraphTimer = 0.48;
          en.bossAnchorX = 225;
          en.bossAnchorY = 230;
        }
      }
    } else if (en.aiState === 'volley_windup') {
      en.aimAngle = Math.atan2(p.y - en.y, p.x - en.x);
      en.telegraphTimer -= paceDt;
      if (en.telegraphTimer <= 0) {
        var spread = en.bossPhase === 1 ? [-0.24, 0, 0.24] : (en.bossPhase === 2 ? [-0.34, -0.11, 0.11, 0.34] : [-0.42, -0.21, 0, 0.21, 0.42]);
        for (var s = 0; s < spread.length; s++) {
          fireArrow(en.x, en.y, en.aimAngle + spread[s], (375 + en.bossPhase * 36) * diff.arrowMult * oathBossArrow, true);
        }
        addTrauma(0.24);
        en.aiState = 'idle';
        en.bossAnchorX = en.x < 225 ? 335 : 115;
        en.bossAnchorY = 245 + (en.bossPatternIdx % 2) * 45;
        en.aiTimer = en.bossPhase === 3 ? 0.56 : 0.72;
      }
    } else if (en.aiState === 'iaido_windup') {
      en.telegraphTimer -= paceDt;
      if (en.telegraphTimer <= 0) {
        en.aiState = 'iaido_dash';
        en.aiTimer = 10 * FIXED_DT;
        global.BladeAudio.playSlash(1.2);
        state.slashArcs.push({
          x1: en.x, y1: en.y, x2: en.dashTargetX, y2: en.dashTargetY,
          life: 0.38, maxLife: 0.38, width: 16, color: '#d43828', isEcho: false
        });
      }
    } else if (en.aiState === 'iaido_dash') {
      en.aiTimer -= dt;
      en.x += (en.dashTargetX - en.x) * (1 - Math.exp(-18 * dt));
      en.y += (en.dashTargetY - en.y) * (1 - Math.exp(-18 * dt));
      if (Math.hypot(p.x - en.x, p.y - en.y) < en.r + p.r + 12) {
        hurtPlayer(en.x, en);
        if (state.mode !== 'playing' || en.hp <= 0 || state.enemies.indexOf(en) === -1) return;
      }
      if (en.aiTimer <= 0) {
        en.aiState = 'idle';
        en.bossAnchorX = 225;
        en.bossAnchorY = 250;
        en.aiTimer = en.bossPhase === 3 ? 0.58 : 0.74;
      }
    } else if (en.aiState === 'rain_windup') {
      en.telegraphTimer -= paceDt;
      if (en.telegraphTimer <= 0) {
        // 严格保证三道落雷柱间隔 >= 100px，贴墙绝不重合！
        var cx = clamp(p.x, 148, LOGICAL_W - 148);
        var cols = [cx - 102, cx, cx + 102];
        for (var c = 0; c < cols.length; c++) {
          state.skyBlades.push({ x: cols[c], timer: 0.54, maxTimer: 0.54, struck: false });
        }
        var rainAim = Math.atan2(p.y - en.y, p.x - en.x);
        var rainFan = en.bossPhase >= 2 ? [-0.18, 0, 0.18] : [0];
        for (var rf = 0; rf < rainFan.length; rf++) {
          fireArrow(en.x, en.y, rainAim + rainFan[rf], (360 + en.bossPhase * 28) * diff.arrowMult * oathBossArrow, true);
        }
        en.aiState = 'idle';
        en.aiTimer = en.bossPhase === 3 ? 0.64 : 0.78;
      }
    }
  }

  function updateSkyBlades(dt) {
    var p = state.player;
    for (var i = state.skyBlades.length - 1; i >= 0; i--) {
      var sb = state.skyBlades[i];
      sb.timer -= dt;
      if (!sb.struck && sb.timer <= 0.14) {
        sb.struck = true;
        addTrauma(0.24);
        global.BladeAudio.playSlash(0.9);
        spawnParticles(sb.x, 650, 12, '#161a21', 50, 180, 2, 5, 220);
        if (p && Math.abs(p.x - sb.x) < 26) hurtPlayer(sb.x, null);
      }
      if (sb.timer <= 0) state.skyBlades.splice(i, 1);
    }
  }

  function fireArrow(x, y, angle, speed, isGold, isDrillArrow) {
    var coachArrow = false;
    var effSpeed = speed;
    if (isDrillArrow) {
      coachArrow = true;
    } else if (!isGold && (!saveData.ch1DrillDone || state.drillSkippedThisRun) && state.runType === 'story' && state.chapterIndex === 1 && !state.firstArrowFired) {
      state.firstArrowFired = true;
      coachArrow = true;
      effSpeed = speed * 0.78;
    }
    state.projectiles.push({
      x: x, y: y,
      vx: Math.cos(angle) * effSpeed,
      vy: Math.sin(angle) * effSpeed,
      r: (isGold || coachArrow || isDrillArrow) ? 9 : 7,
      deflected: false,
      isCoachArrow: coachArrow,
      isDrillArrow: !!isDrillArrow,
      isGold: !!isGold,
      color: (isGold || coachArrow || isDrillArrow) ? '#d69824' : '#d43828',
      life: 3.5
    });
  }

  function fireTalismanOrb(en) {
    if (!en) return;
    var diff = getRunDiffConfig();
    var oathArrowM = (state.runType === 'endless' && state.activeBloodOath && state.activeBloodOath.arrowSpeedMult) ? state.activeBloodOath.arrowSpeedMult : 1.0;
    var spd = (188 + state.pressure * 48) * diff.arrowMult * oathArrowM;
    var ox = en.x + en.facing * 18;
    var oy = en.y - 4;
    state.projectiles.push({
      x: ox, y: oy,
      vx: Math.cos(en.aimAngle) * spd,
      vy: Math.sin(en.aimAngle) * spd,
      r: 10,
      deflected: false,
      isTalisman: true,
      owner: en,
      homingTime: 2.8,
      rot: 0,
      trailTick: 0,
      isGold: false,
      color: '#c82d20',
      life: 5.0
    });
    if (global.BladeAudio && typeof global.BladeAudio.playTalismanCast === 'function') {
      global.BladeAudio.playTalismanCast();
    }
    spawnParticles(ox, oy, 10, '#d43828', 40, 130, 2, 4.5, 45);
  }

  function updateProjectiles(dt) {
    var p = state.player;
    for (var i = state.projectiles.length - 1; i >= 0; i--) {
      if (state.mode !== 'playing') break;
      var pr = state.projectiles[i];
      if (!pr) continue;
      if (pr.isTalisman) {
        pr.rot = (pr.rot || 0) + dt * (pr.deflected ? 16 : 6.4);
        if (!pr.deflected && pr.homingTime > 0 && p) {
          pr.homingTime -= dt;
          var curAng = Math.atan2(pr.vy, pr.vx);
          var wantAng = Math.atan2(p.y - pr.y, p.x - pr.x);
          var diffA = normalizeAngle(wantAng - curAng);
          var maxTurn = 2.15 * dt;
          var nextAng = curAng + clamp(diffA, -maxTurn, maxTurn);
          var spMag = Math.hypot(pr.vx, pr.vy);
          pr.vx = Math.cos(nextAng) * spMag;
          pr.vy = Math.sin(nextAng) * spMag;
        } else if (pr.deflected && pr.owner && pr.owner.hp > 0 && state.enemies.indexOf(pr.owner) !== -1) {
          // 弹反后的追踪墨符强锁定回飞施咒者，确保精准一击诛邪绝不擦边！
          var rCur = Math.atan2(pr.vy, pr.vx);
          var rWant = Math.atan2(pr.owner.y - pr.y, pr.owner.x - pr.x);
          var rDiff = normalizeAngle(rWant - rCur);
          var rNext = rCur + clamp(rDiff, -12 * dt, 12 * dt);
          var rSp = Math.hypot(pr.vx, pr.vy);
          pr.vx = Math.cos(rNext) * rSp;
          pr.vy = Math.sin(rNext) * rSp;
        }
        pr.trailTick = (pr.trailTick || 0) + dt;
        if (pr.trailTick >= 0.055) {
          pr.trailTick = 0;
          spawnParticles(pr.x, pr.y, 1, pr.deflected ? '#ffd166' : '#c82d20', 12, 42, 1.6, 3.2, 20);
        }
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      if (pr.life <= 0 || pr.x < -30 || pr.x > LOGICAL_W + 30 || pr.y < -30 || pr.y > LOGICAL_H + 30) {
        state.projectiles.splice(i, 1);
        continue;
      }

      if (!pr.deflected) {
        var activeParryR = (pr.isDrillArrow || (pr.isCoachArrow && state.ch2CoachActive)) ? 104 : (pr.isTalisman ? 96 : 86);
        if (p.parryTimer > 0 && Math.hypot(pr.x - p.x, pr.y - p.y) <= activeParryR) {
          deflectProjectile(pr, true, true);
          i = Math.min(i, state.projectiles.length);
          if (state.mode !== 'playing') break;
          continue;
        }
        if (Math.hypot(pr.x - p.x, pr.y - p.y) <= pr.r + p.r - 3) {
          var hitCoach = !!(pr.isCoachArrow || pr.isDrillArrow);
          state.projectiles.splice(i, 1);
          hurtPlayer(pr.x, null, hitCoach);
          i = Math.min(i, state.projectiles.length);
          if (state.mode !== 'playing') break;
          continue;
        }
      } else {
        var hitProp = false;
        for (var k = 0; k < state.props.length; k++) {
          var bpr = state.props[k];
          if (bpr && bpr.intact && Math.hypot(pr.x - bpr.x, pr.y - getPropCenterY(bpr)) <= pr.r + bpr.r + 6) {
            var keepTalisman = !!(pr.isTalisman && pr.owner && pr.owner.hp > 0 && state.enemies.indexOf(pr.owner) !== -1);
            if (!keepTalisman) state.projectiles.splice(i, 1);
            detonateProp(bpr, Math.atan2(pr.vy, pr.vx), false);
            if (!keepTalisman) { hitProp = true; break; }
          }
        }
        if (hitProp) continue;
        for (var j = state.enemies.length - 1; j >= 0; j--) {
          var en = state.enemies[j];
          if (!en || en.hp <= 0) continue;
          if (pr.piercedIds && pr.piercedIds.indexOf(en.id) !== -1) continue;
          if (Math.hypot(pr.x - en.x, pr.y - en.y) <= pr.r + en.r + 8) {
            var shouldPierceToOwner = !!(pr.isTalisman && en !== pr.owner && pr.owner && pr.owner.hp > 0 && state.enemies.indexOf(pr.owner) !== -1);
            if (shouldPierceToOwner) {
              if (!pr.piercedIds) pr.piercedIds = [];
              pr.piercedIds.push(en.id);
            } else {
              state.projectiles.splice(i, 1);
            }
            if (en.isDrillArcher) {
              en.hurtFlash = 0.22;
              en.scaleX = 1.32;
              en.scaleY = 0.72;
              spawnParticles(en.x, en.y, 18, '#ffd24d', 75, 240, 2.5, 5.5, 130);
              spawnFloatingText(en.x, en.y - 34, '弹反命中！', '#d69824', 1.15);
              if (state.drill && state.drill.step === 'done') {
                state.enemies.splice(j, 1);
                spawnParticles(en.x, en.y, 26, '#161a21', 80, 280, 3, 7, 160);
              }
            } else if (pr.isTalisman && en.type === 'sorcerer') {
              // 弹反墨符弹反杀咒师：一击破防必杀 + 气力/凝神回复 + 高光加分！
              var revPts = Math.round(320 * getRunDiffConfig().scoreMult * getOathScoreMult('parry'));
              state.score += revPts;
              if (p) {
                p.focus = Math.min(1.0, p.focus + 0.45);
                p.charges = p.maxCharges;
              }
              spawnParticles(en.x, en.y, 26, '#ffd166', 90, 310, 2.5, 6.2, 110);
              spawnParticles(en.x, en.y, 18, '#d43828', 80, 260, 2, 5.2, 130);
              spawnFloatingText(en.x, en.y - 38, '符反诛邪！ +' + revPts, '#d69824', 1.24);
              damageEnemy(en, j, Math.max(en.hp, 3), Math.atan2(pr.vy, pr.vx), false);
            } else if (en.type === 'umbrella' && en.shieldIntact) {
              en.shieldIntact = false;
              global.BladeAudio.playUmbrellaBreak();
              spawnFloatingText(en.x, en.y - 30, '红伞碎裂！', '#d69824', 1.2);
              damageEnemy(en, j, 2, Math.atan2(pr.vy, pr.vx), false);
            } else if (en.type === 'boss') {
              if (en.shieldIntact) crackBossArmor(en, j, Math.atan2(pr.vy, pr.vx));
              else damageEnemy(en, j, 2, Math.atan2(pr.vy, pr.vx), false);
            } else {
              damageEnemy(en, j, 2, Math.atan2(pr.vy, pr.vx), false);
            }
            if (!shouldPierceToOwner) break;
          }
        }
      }
    }
  }

  function updateEffects(dt) {
    for (var a = state.slashArcs.length - 1; a >= 0; a--) {
      state.slashArcs[a].life -= dt;
      if (state.slashArcs[a].life <= 0) state.slashArcs.splice(a, 1);
    }
    for (var af = state.afterimages.length - 1; af >= 0; af--) {
      state.afterimages[af].life -= dt;
      if (state.afterimages[af].life <= 0) state.afterimages.splice(af, 1);
    }
    for (var id = state.inkDecals.length - 1; id >= 0; id--) {
      state.inkDecals[id].life -= dt;
      if (state.inkDecals[id].life <= 0) state.inkDecals.splice(id, 1);
    }
    for (var pt = state.particles.length - 1; pt >= 0; pt--) {
      var par = state.particles[pt];
      par.vy += par.gravity * dt;
      par.x += par.vx * dt;
      par.y += par.vy * dt;
      par.life -= dt;
      if (par.life <= 0) state.particles.splice(pt, 1);
    }
    for (var ln = state.lotusNodes.length - 1; ln >= 0; ln--) {
      state.lotusNodes[ln].life -= dt;
      if (state.lotusNodes[ln].life <= 0 || state.lotusNodes[ln].detonated) state.lotusNodes.splice(ln, 1);
    }
    for (var lb = state.lotusBursts.length - 1; lb >= 0; lb--) {
      state.lotusBursts[lb].life -= dt;
      if (state.lotusBursts[lb].life <= 0) state.lotusBursts.splice(lb, 1);
    }
    for (var sr = state.shockwaveRings.length - 1; sr >= 0; sr--) {
      state.shockwaveRings[sr].life -= dt;
      if (state.shockwaveRings[sr].life <= 0) state.shockwaveRings.splice(sr, 1);
    }
    for (var ts = state.triSealEffects.length - 1; ts >= 0; ts--) {
      state.triSealEffects[ts].age += dt;
      if (state.triSealEffects[ts].age >= state.triSealEffects[ts].dur) state.triSealEffects.splice(ts, 1);
    }
    for (var bl = state.bossInkLightnings.length - 1; bl >= 0; bl--) {
      var bolt = state.bossInkLightnings[bl];
      if (bolt.delay > 0) {
        bolt.delay = Math.max(0, bolt.delay - dt);
      } else {
        bolt.age += dt;
        if (bolt.age >= bolt.dur) state.bossInkLightnings.splice(bl, 1);
      }
    }
    for (var ph = state.parryHalos.length - 1; ph >= 0; ph--) {
      state.parryHalos[ph].life -= dt;
      if (state.parryHalos[ph].life <= 0) state.parryHalos.splice(ph, 1);
    }
    if (state.synergyBanner) {
      state.synergyBanner.life -= dt;
      if (state.synergyBanner.life <= 0) state.synergyBanner = null;
    }
    for (var pb = state.propBlasts.length - 1; pb >= 0; pb--) {
      state.propBlasts[pb].life -= dt;
      if (state.propBlasts[pb].life <= 0) state.propBlasts.splice(pb, 1);
    }
    for (var sc = state.slicedCorpses.length - 1; sc >= 0; sc--) {
      state.slicedCorpses[sc].age += dt;
      if (state.slicedCorpses[sc].age >= state.slicedCorpses[sc].dur) state.slicedCorpses.splice(sc, 1);
    }
    for (var cg = state.cutGlints.length - 1; cg >= 0; cg--) {
      state.cutGlints[cg].life -= dt;
      if (state.cutGlints[cg].life <= 0) state.cutGlints.splice(cg, 1);
    }
    for (var ft = state.floatingTexts.length - 1; ft >= 0; ft--) {
      var t = state.floatingTexts[ft];
      t.y += t.vy * dt;
      t.life -= dt;
      if (t.life <= 0) state.floatingTexts.splice(ft, 1);
    }
  }

  function updateTitleSwipeEffects(dt) {
    var ts = state.titleSwipe;
    if (ts.bladePulse > 0) ts.bladePulse = Math.max(0, ts.bladePulse - dt);
    if (ts.chainTimer > 0) {
      ts.chainTimer -= dt;
      if (ts.chainTimer <= 0) ts.chain = 0;
    }
    for (var ti = state.titleTrail.length - 1; ti >= 0; ti--) {
      state.titleTrail[ti].life -= dt;
      if (state.titleTrail[ti].life <= 0) state.titleTrail.splice(ti, 1);
    }
    for (var sl = state.slicedLeaves.length - 1; sl >= 0; sl--) {
      var lf = state.slicedLeaves[sl];
      lf.vy += 120 * dt;
      lf.x += lf.vx * dt;
      lf.y += lf.vy * dt;
      lf.rot += lf.vrot * dt;
      lf.life -= dt;
      if (lf.life <= 0) state.slicedLeaves.splice(sl, 1);
    }
    for (var pt = state.particles.length - 1; pt >= 0; pt--) {
      var par = state.particles[pt];
      par.vy += par.gravity * dt;
      par.x += par.vx * dt;
      par.y += par.vy * dt;
      par.life -= dt;
      if (par.life <= 0) state.particles.splice(pt, 1);
    }
    if (state.titleOmen) {
      state.titleOmen.age += dt;
      if (state.titleOmen.age >= state.titleOmen.dur) state.titleOmen = null;
    }
    for (var gl = state.titleGoldenLeaves.length - 1; gl >= 0; gl--) {
      var glf = state.titleGoldenLeaves[gl];
      glf.vx *= Math.exp(-1.9 * dt);
      glf.vy = glf.vy * Math.exp(-1.2 * dt) + 75 * dt;
      glf.x += glf.vx * dt;
      glf.y += glf.vy * dt;
      glf.rot += glf.vrot * dt;
      glf.life -= dt;
      if (glf.life <= 0) state.titleGoldenLeaves.splice(gl, 1);
    }
    for (var cg = state.cutGlints.length - 1; cg >= 0; cg--) {
      state.cutGlints[cg].life -= dt;
      if (state.cutGlints[cg].life <= 0) state.cutGlints.splice(cg, 1);
    }
  }

  // ==================== 水墨美学渲染（严格等比 + 全视口宣纸外扩） ====================
  function render() {
    if (view.targetW < 2 || view.targetH < 2) syncCanvasMetrics();

    var isInvert = performance.now() < state.flashInvertUntil;
    var pad = 60;
    var bx = view.minX - pad;
    var by = view.minY - pad;
    var bw = (view.maxX - view.minX) + pad * 2;
    var bh = (view.maxY - view.minY) + pad * 2;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);

    var shake = state.trauma * state.trauma;
    var shakeX = (0.6 * Math.sin(state.shakeTime * 1.7) + 0.4 * Math.sin(state.shakeTime * 3.1)) * 6.5 * shake;
    var shakeY = (0.6 * Math.sin(state.shakeTime * 2.3 + 1.2) + 0.4 * Math.sin(state.shakeTime * 3.7)) * 5.0 * shake;
    var shakeRot = Math.sin(state.shakeTime * 1.3) * 0.010 * shake;

    // 完美弹反 80ms 1.06x 弹性微变焦特写
    var parryZoomMult = 1.0;
    var zoomFocusX = LOGICAL_W * 0.5;
    var zoomFocusY = LOGICAL_H * 0.5;
    if (state.parryZoomTimer > 0 && state.parryZoomDur > 0) {
      var zp = 1 - clamp(state.parryZoomTimer / state.parryZoomDur, 0, 1);
      parryZoomMult = 1.0 + (state.parryZoomPeak - 1.0) * Math.sin(zp * Math.PI);
      if (state.player) {
        zoomFocusX = LOGICAL_W * 0.5 + clamp((state.player.x - LOGICAL_W * 0.5) * 0.45, -70, 70);
        zoomFocusY = LOGICAL_H * 0.5 + clamp((state.player.y - LOGICAL_H * 0.5) * 0.45, -90, 90);
      }
    }
    var effZoom = state.camZoom * parryZoomMult;

    ctx.translate(zoomFocusX + shakeX - state.camLeadX, zoomFocusY + shakeY - state.camLeadY);
    ctx.rotate(shakeRot);
    ctx.scale(effZoom, effZoom);
    ctx.translate(-zoomFocusX, -zoomFocusY);

    if (isInvert) {
      ctx.fillStyle = '#14171d';
      ctx.fillRect(bx, by, bw, bh);
    } else {
      drawBackground(bx, by, bw, bh);
      drawBossPhaseSkyLayer(bx, by, bw, bh);
    }

    if (state.mode !== 'title') {
      drawPlatforms(isInvert);
      drawProps(isInvert);
      drawComboAuraLayer(isInvert);
      drawEchoTrails();
      drawLotusEffects();
      drawDrillTriSealGuide();
      drawTriSealEffects();
      drawPropBlasts();
      drawPendingSpawns();
      drawSkyBlades();
      drawAimTrajectory();
      drawAfterimages();
      drawSlashArcs();
      drawSlicedCorpses(isInvert);
      drawEnemies(isInvert);
      drawBossDeathActor(isInvert);
      drawPlayer(isInvert);
      drawParryHalos();
      drawCutGlints();
      drawParticles();
      drawFloatingTexts(false);
      // 视觉层级铁律：敌方飞矢与全部致命红光预警永远置顶，高于刀光、墨莲、粒子与得分飘字！
      drawProjectiles();
      drawTopThreatLayer();
      drawCombatMarks();
      drawSheathBladesEffect();
      drawSynergyBanner();
    } else {
      drawTitleShowcase();
      drawTitleSwipeAndSlicedLeaves();
      drawCutGlints();
      drawParticles();
    }

    if (state.finale) drawFinisher(state.finale);
    if (!isInvert) {
      drawRainAndLeaves();
      drawForegroundBambooTips(bx, by, bw, bh);
    }
    drawEndlessWeatherOverlay(bx, by, bw, bh);

    if (state.mode === 'playing' && state.player && state.player.hp === 1 && state.player.maxHp > 1 && !isInvert && fxSprites.perilVig) {
      var perilAlpha = 0.14 + 0.08 * Math.sin(state.realTime * 7.2);
      ctx.save();
      ctx.globalAlpha = perilAlpha;
      ctx.drawImage(fxSprites.perilVig, bx, by, bw, bh);
      ctx.restore();
    }

    if (state.mode === 'playing' && state.player && ((state.pointerActive && (state.dragMoved || state.holdSlowMo) && !state.dragCanceled) || state.keySlowMo) && (state.player.focus > 0.005 || state.surgeTime > 0) && fxSprites.slowMoVig) {
      ctx.drawImage(fxSprites.slowMoVig, bx, by, bw, bh);
    }

    if (!isInvert && state.flashAlpha > 0.01) {
      ctx.fillStyle = state.flashColor;
      ctx.globalAlpha = Math.min(0.55, state.flashAlpha);
      ctx.fillRect(bx, by, bw, bh);
      ctx.globalAlpha = 1;
    }

    if (state.bladeCut) {
      drawBladeSplitTransition();
    }
    if (state.mode !== 'title') {
      drawFloatingTexts(true);
    }

    ctx.restore();
  }

  var cutSnap = { canvas: null, ctx: null, w: 0, h: 0 };
  function captureSceneSnapshot() {
    try {
      var cw = canvas.width;
      var ch = canvas.height;
      if (cw < 2 || ch < 2) return;
      if (!cutSnap.canvas) {
        cutSnap.canvas = document.createElement('canvas');
        cutSnap.ctx = cutSnap.canvas.getContext('2d');
      }
      if (cutSnap.w !== cw || cutSnap.h !== ch) {
        cutSnap.canvas.width = cw;
        cutSnap.canvas.height = ch;
        cutSnap.w = cw;
        cutSnap.h = ch;
      }
      cutSnap.ctx.clearRect(0, 0, cw, ch);
      cutSnap.ctx.drawImage(canvas, 0, 0);
    } catch (e) {}
  }

  var bgCache = { key: '', canvas: null, bx: 0, by: 0, bw: 0, bh: 0, resScale: 1 };

  function ensureBackgroundCache(bx, by, bw, bh) {
    var chId = state.mode === 'title' ? 1 : (state.chapterIndex + 1);
    var sunStep = state.sunriseProgress > 0 ? Math.round(state.sunriseProgress * 20) : 0;
    var resScale = view.scale;
    var key = chId + '|' + sunStep + '|' + Math.round(bx) + '|' + Math.round(by) + '|' + Math.round(bw) + '|' + Math.round(bh) + '|' + resScale.toFixed(3);
    if (bgCache.key === key && bgCache.canvas) return;

    var cw = Math.max(64, Math.ceil(bw * resScale));
    var chPx = Math.max(64, Math.ceil(bh * resScale));
    var c = bgCache.canvas || document.createElement('canvas');
    if (c.width !== cw || c.height !== chPx) {
      c.width = cw;
      c.height = chPx;
    }
    var bctx = c.getContext('2d', { alpha: false }) || c.getContext('2d');
    bctx.save();
    bctx.setTransform(resScale, 0, 0, resScale, -bx * resScale, -by * resScale);

    var ch = global.BladeLevels.CHAPTERS[state.chapterIndex] || global.BladeLevels.CHAPTERS[0];
    var pal = ch.palette;
    var g = bctx.createLinearGradient(0, by, 0, by + bh);
    if (state.sunriseProgress > 0) {
      g.addColorStop(0, '#f7d8b5');
      g.addColorStop(0.5, '#f2e6cf');
      g.addColorStop(1, '#d9c6a8');
    } else {
      g.addColorStop(0, pal.top);
      g.addColorStop(0.56, pal.mid);
      g.addColorStop(1, pal.bottom);
    }
    bctx.fillStyle = g;
    bctx.fillRect(bx, by, bw, bh);

    if (paperPattern) {
      bctx.fillStyle = paperPattern;
      bctx.fillRect(bx, by, bw, bh);
    }

    // 朱砂印日（避让顶部宣纸章节飘带与 Boss 血条，第4折/终折零触边）
    var sunX = chId === 4 ? 316 : 336;
    var sunY = state.sunriseProgress > 0 ? 228 - state.sunriseProgress * 42 : (chId === 7 ? 228 : 212);
    var sunHalo = bctx.createRadialGradient(sunX, sunY, 24, sunX, sunY, 112);
    sunHalo.addColorStop(0, 'rgba(212, 56, 40, 0.25)');
    sunHalo.addColorStop(0.55, 'rgba(212, 56, 40, 0.08)');
    sunHalo.addColorStop(1, 'rgba(212, 56, 40, 0)');
    bctx.fillStyle = sunHalo;
    bctx.beginPath();
    bctx.arc(sunX, sunY, 112, 0, Math.PI * 2);
    bctx.fill();

    var discGrad = bctx.createRadialGradient(sunX - 11, sunY - 11, 4, sunX, sunY, 44);
    discGrad.addColorStop(0, 'rgba(218, 62, 44, 0.74)');
    discGrad.addColorStop(0.76, 'rgba(192, 42, 30, 0.64)');
    discGrad.addColorStop(1, 'rgba(176, 36, 26, 0.14)');
    bctx.fillStyle = discGrad;
    bctx.beginPath();
    bctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
    bctx.fill();

    // 雕版印日宣纸飞白渗纹
    bctx.strokeStyle = 'rgba(246, 238, 224, 0.26)';
    bctx.lineWidth = 2.0;
    bctx.beginPath();
    bctx.arc(sunX, sunY, 40, 0.25, 2.05);
    bctx.stroke();
    bctx.lineWidth = 1.2;
    bctx.beginPath();
    bctx.arc(sunX, sunY, 37.5, 3.6, 4.7);
    bctx.stroke();

    // 三重斧劈皴湿墨远山 + 章节专属山岚雾带 + 精细雕版古建剪影（离屏一次烘培，0 逐帧损耗！）
    drawInkMountainLayer(bctx, bx, bw, 512, 82, 'rgba(34, 42, 52, 0.18)', 'rgba(34, 42, 52, 0.01)', 'rgba(26, 34, 42, 0.20)', 0.0112, 0.65, 1);
    var mistBand = bctx.createLinearGradient(0, 462, 0, 628);
    mistBand.addColorStop(0, 'rgba(245, 238, 224, 0)');
    mistBand.addColorStop(0.46, 'rgba(245, 238, 224, 0.48)');
    mistBand.addColorStop(0.74, pal.mist || 'rgba(60, 72, 82, 0.12)');
    mistBand.addColorStop(1, 'rgba(245, 238, 224, 0)');
    bctx.fillStyle = mistBand;
    bctx.fillRect(bx, 462, bw, 166);

    drawInkMountainLayer(bctx, bx, bw, 606, 60, 'rgba(26, 33, 42, 0.26)', 'rgba(26, 33, 42, 0.03)', 'rgba(20, 26, 34, 0.28)', 0.0152, 2.20, 2);
    drawInkMountainLayer(bctx, bx, bw, 692, 46, 'rgba(18, 23, 30, 0.34)', 'rgba(18, 23, 30, 0.08)', 'rgba(16, 20, 26, 0.34)', 0.0195, 4.02, 3);

    drawChapterLandmarkStatic(bctx, chId, bx, bw);

    // 静态水墨竹林一次性离屏烘焙（覆盖中心战场 + 宽屏左右无缝外延竹林，彻底消除每帧 15 干 + 100+ 贝塞尔竹叶开销！）
    drawBambooForestStatic(bctx, bx, by, bw, bh);

    var vigOuter = Math.max(520, Math.hypot(bw * 0.52, bh * 0.52));
    var vigInner = Math.max(175, vigOuter * 0.38);
    var edgeVig = bctx.createRadialGradient(LOGICAL_W * 0.5, LOGICAL_H * 0.48, vigInner, LOGICAL_W * 0.5, LOGICAL_H * 0.48, vigOuter);
    edgeVig.addColorStop(0, 'rgba(30, 26, 20, 0)');
    edgeVig.addColorStop(1, 'rgba(34, 28, 20, 0.17)');
    bctx.fillStyle = edgeVig;
    bctx.fillRect(bx, by, bw, bh);

    bctx.restore();
    bgCache.key = key;
    bgCache.canvas = c;
    bgCache.bx = bx;
    bgCache.by = by;
    bgCache.bw = bw;
    bgCache.bh = bh;
    bgCache.resScale = resScale;
  }

  function drawBackground(bx, by, bw, bh) {
    ensureBackgroundCache(bx, by, bw, bh);
    if (bgCache.canvas) {
      var noCamFx = state.trauma < 0.001 && Math.abs(state.camZoom - 1) < 0.001 && state.parryZoomTimer <= 0 && Math.abs(state.camLeadX) < 0.05 && Math.abs(state.camLeadY) < 0.05;
      if (noCamFx) {
        // 1:1 物理像素直拷，跳过双线性重采样，移动端 60fps 稳如磐石
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        var sx = Math.max(0, Math.round(-bgCache.bx * bgCache.resScale - view.ox));
        var sy = Math.max(0, Math.round(-bgCache.by * bgCache.resScale - view.oy));
        var sw = Math.min(canvas.width, bgCache.canvas.width - sx);
        var sh = Math.min(canvas.height, bgCache.canvas.height - sy);
        if (sw > 0 && sh > 0) {
          ctx.drawImage(bgCache.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
        }
        ctx.restore();
      } else {
        ctx.drawImage(bgCache.canvas, bgCache.bx, bgCache.by, bgCache.bw, bgCache.bh);
      }
    }

    // 预烘焙流云精灵（0 逐帧 createRadialGradient 分配，保持宣纸流云轻盈层次）
    ctx.save();
    for (var cb = 0; cb < state.cloudBands.length; cb++) {
      var band = state.cloudBands[cb];
      var spr = fxSprites.clouds[band.spriteIdx % fxSprites.clouds.length];
      if (!spr) continue;
      ctx.globalAlpha = band.alpha;
      ctx.drawImage(spr, band.x - band.w * 0.5, band.y - band.h * 0.5, band.w, band.h);
    }
    ctx.globalAlpha = 1;
    // 第五折雨夜竹桥动态摇曳悬索
    if (state.mode !== 'title' && state.chapterIndex + 1 === 5) {
      ctx.strokeStyle = 'rgba(26, 36, 48, 0.22)';
      ctx.lineWidth = 2.6;
      var swayS = Math.sin(state.realTime * 1.4) * 5;
      ctx.beginPath();
      ctx.moveTo(40, 232);
      ctx.quadraticCurveTo(225, 420 + swayS, 410, 232);
      ctx.stroke();
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(40, 258);
      ctx.quadraticCurveTo(225, 446 + swayS, 410, 258);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 第七折「残墨大将」二阶/三阶天象裂变：绯红血月微染天际 + 斜穿背景玄白墨电
  function drawBossPhaseSkyLayer(bx, by, bw, bh) {
    if (state.mode === 'title') return;
    if (state.bossPhaseSky > 0.008) {
      var skyA = clamp(state.bossPhaseSky, 0, 1);
      var pulse = 0.5 + 0.5 * Math.sin(state.realTime * 4.2);
      ctx.save();
      if (fxSprites.bloodMoonSky) {
        ctx.globalAlpha = skyA * (0.76 + pulse * 0.16);
        ctx.drawImage(fxSprites.bloodMoonSky, bx, by, bw, bh * 0.85);
      }
      // 血月微染天际：以终折印日 (336, 228) 为核绽开绯红血月日蚀晕
      var moonX = 336;
      var moonY = 228;
      if (fxSprites.bloodMoonGlow) {
        var glowR = 128 + skyA * 38 + pulse * 10;
        ctx.globalAlpha = skyA * (0.72 + pulse * 0.22);
        ctx.drawImage(fxSprites.bloodMoonGlow, moonX - glowR, moonY - glowR, glowR * 2, glowR * 2);
      }
      // 血月外缘玄墨蚀环（柔和低对比，绝不干扰前景战斗可读性）
      ctx.globalAlpha = skyA * 0.42;
      ctx.save();
      ctx.translate(moonX, moonY);
      drawCalligraphicArc(47 + skyA * 4, state.realTime * 0.9, Math.PI * 1.45, 3.6, 'rgba(36, 14, 14, 0.85)', 2.1);
      drawCalligraphicArc(53 + skyA * 5, -state.realTime * 1.15, Math.PI * 1.15, 2.2, 'rgba(218, 42, 30, 0.88)', 4.3);
      ctx.restore();
      ctx.restore();
    }

    if (state.bossInkLightnings && state.bossInkLightnings.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var i = 0; i < state.bossInkLightnings.length; i++) {
        var b = state.bossInkLightnings[i];
        if (b.delay > 0) continue;
        var prog = clamp(b.age / b.dur, 0, 1);
        var fade = 1 - Math.pow(prog, 1.55);
        // 前 0.26s 模拟高频墨电明暗闪耀
        var flicker = b.age < 0.26 ? (0.74 + 0.26 * Math.abs(Math.sin(b.age * 78))) : 1.0;
        var alpha = fade * flicker;
        if (alpha <= 0.02) continue;

        ctx.globalAlpha = alpha;
        // 1. 最外层玄黑浓墨撕裂裂口
        ctx.strokeStyle = 'rgba(18, 20, 26, 0.92)';
        ctx.lineWidth = Math.max(2.2, b.width * fade);
        ctx.beginPath();
        ctx.moveTo(b.pts[0].x, b.pts[0].y);
        for (var p1 = 1; p1 < b.pts.length; p1++) ctx.lineTo(b.pts[p1].x, b.pts[p1].y);
        ctx.stroke();

        // 2. 中层绯红电弧晕边
        ctx.strokeStyle = 'rgba(216, 44, 32, 0.84)';
        ctx.lineWidth = Math.max(1.5, b.width * 0.56 * fade);
        ctx.stroke();

        // 3. 炽亮宣白电芯
        ctx.strokeStyle = '#fffdf5';
        ctx.lineWidth = Math.max(1.0, b.width * 0.28 * fade);
        ctx.stroke();

        // 4. 分叉玄白墨电细支
        for (var f = 0; f < b.forks.length; f++) {
          var fk = b.forks[f];
          ctx.strokeStyle = 'rgba(20, 22, 28, 0.78)';
          ctx.lineWidth = Math.max(1.4, b.width * 0.42 * fade);
          ctx.beginPath();
          ctx.moveTo(fk[0].x, fk[0].y);
          ctx.lineTo(fk[1].x, fk[1].y);
          ctx.lineTo(fk[2].x, fk[2].y);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 250, 232, 0.92)';
          ctx.lineWidth = Math.max(0.8, b.width * 0.16 * fade);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }
  function drawInkMountainLayer(tctx, bx, bw, baseY, amp, topCol, botCol, ridgeCol, freq, seed, layerIdx) {
    var startX = Math.floor(bx / 7) * 7;
    var endX = bx + bw + 7;
    var ridgePts = [];
    for (var x = startX; x <= endX; x += 7) {
      // 脊状峭壁噪声（1 - |sin|）构造国画石壁棱角，告别圆润波浪线
      var r1 = 1 - Math.abs(Math.sin(x * freq * 0.62 + seed));
      var r2 = 1 - Math.abs(Math.sin(x * freq * 1.38 + seed * 1.7 + 0.8));
      var r3 = Math.sin(x * freq * 3.1 + seed * 2.4) * 0.5 + 0.5;
      var facet = Math.floor((Math.sin(x * freq * 2.2 + seed) + 1) * 2.5) * 0.04;
      var h = (Math.pow(r1, 1.35) * 0.64 + Math.pow(r2, 1.5) * 0.28 + r3 * 0.08 + facet) * amp * 1.45;
      ridgePts.push(x, baseY - h + amp * 0.35);
    }

    // 1. 底层湿墨漫染主体
    var mg = tctx.createLinearGradient(0, baseY - amp * 1.35, 0, baseY + 195);
    mg.addColorStop(0, topCol);
    mg.addColorStop(0.52, topCol.replace(/[\d.]+\)$/, function (m) { return (parseFloat(m) * 0.42).toFixed(3) + ')'; }));
    mg.addColorStop(0.82, botCol);
    mg.addColorStop(1, botCol);
    tctx.fillStyle = mg;
    tctx.beginPath();
    tctx.moveTo(startX, view.maxY + 80);
    for (var i = 0; i < ridgePts.length; i += 2) {
      tctx.lineTo(ridgePts[i], ridgePts[i + 1]);
    }
    tctx.lineTo(endX, view.maxY + 80);
    tctx.closePath();
    tctx.fill();

    // 2. 峰顶积墨重染带（水墨「积墨」法：山巅浓而山腰虚）
    tctx.save();
    tctx.beginPath();
    tctx.moveTo(startX, view.maxY + 80);
    for (var j = 0; j < ridgePts.length; j += 2) tctx.lineTo(ridgePts[j], ridgePts[j + 1]);
    tctx.lineTo(endX, view.maxY + 80);
    tctx.closePath();
    tctx.clip();

    var capGrad = tctx.createLinearGradient(0, baseY - amp * 1.35, 0, baseY + 26);
    capGrad.addColorStop(0, ridgeCol);
    capGrad.addColorStop(1, 'rgba(22, 28, 36, 0)');
    tctx.fillStyle = capGrad;
    tctx.fillRect(bx, baseY - amp * 1.4, bw, amp * 1.75);

    // 3. 斧劈皴斜向侧锋皴擦（沿每个山峰右侧阴坡拉出苍劲斜劈笔触！）
    tctx.strokeStyle = ridgeCol;
    tctx.lineCap = 'round';
    for (var c = 4; c < ridgePts.length - 6; c += 6) {
      var rx = ridgePts[c];
      var ry = ridgePts[c + 1];
      var prevY = ridgePts[c - 3];
      var nextY = ridgePts[c + 3];
      // 右坡向下或峰顶附近施斧劈皴
      if (nextY >= prevY - 2) {
        var strokeLen = 16 + ((c * 13 + layerIdx * 7) % 24);
        var slopeAng = 0.56 + ((c * 11) % 7) * 0.05;
        tctx.lineWidth = 1.15 + ((c + layerIdx) % 3) * 0.85;
        tctx.globalAlpha = 0.30 + (layerIdx * 0.10);
        tctx.beginPath();
        tctx.moveTo(rx, ry + 1);
        tctx.lineTo(rx + Math.cos(slopeAng) * strokeLen, ry + Math.sin(slopeAng) * strokeLen);
        tctx.stroke();
        // 副笔枯擦
        if (c % 12 === 4) {
          tctx.lineWidth = 0.75;
          tctx.beginPath();
          tctx.moveTo(rx + 6, ry + 8);
          tctx.lineTo(rx + 6 + Math.cos(slopeAng + 0.14) * strokeLen * 0.75, ry + 8 + Math.sin(slopeAng + 0.14) * strokeLen * 0.75);
          tctx.stroke();
        }
      }
    }
    tctx.globalAlpha = 1;
    tctx.restore();

    // 4. 断墨书法山脊轮廓线（留白断气，粗细起伏自然）
    tctx.save();
    tctx.strokeStyle = ridgeCol;
    tctx.lineCap = 'round';
    for (var k = 0; k < ridgePts.length - 2; k += 2) {
      // 约 14% 段落留出飞白断墨气口
      if (((k / 2 + layerIdx * 5) % 11) === 0) continue;
      tctx.lineWidth = 0.95 + Math.abs(Math.sin(k * 0.23 + seed)) * 1.45;
      tctx.beginPath();
      tctx.moveTo(ridgePts[k], ridgePts[k + 1]);
      tctx.lineTo(ridgePts[k + 2], ridgePts[k + 3]);
      tctx.stroke();
    }
    tctx.restore();
  }

  // 章节专属国画建筑远景剪影（离屏静态烘培：宽屏自然延展至两侧，零硬接缝）
  function drawChapterLandmarkStatic(tctx, chId, bx, bw) {
    tctx.save();
    if (chId === 1 || chId === 2) {
      // 五层飞檐古塔（淡墨远山剪影 + 塔刹宝顶）
      var tx = 354;
      var ty = 452;
      tctx.fillStyle = 'rgba(28, 35, 44, 0.15)';
      for (var lv = 0; lv < 5; lv++) {
        var lw = 38 - lv * 5.2;
        var ly = ty - lv * 17;
        tctx.fillRect(tx - lw * 0.30, ly, lw * 0.60, 14);
        tctx.beginPath();
        tctx.moveTo(tx - lw * 0.78, ly + 1);
        tctx.quadraticCurveTo(tx - lw * 0.2, ly - 5, tx, ly - 7);
        tctx.quadraticCurveTo(tx + lw * 0.2, ly - 5, tx + lw * 0.78, ly + 1);
        tctx.lineTo(tx + lw * 0.44, ly + 5);
        tctx.lineTo(tx - lw * 0.44, ly + 5);
        tctx.closePath();
        tctx.fill();
      }
      tctx.fillRect(tx - 1.2, ty - 96, 2.4, 24);
      tctx.beginPath();
      tctx.arc(tx, ty - 86, 3.2, 0, Math.PI * 2);
      tctx.fill();
      // 宽屏左翼远山孤亭淡墨点景
      if (bx < -120) {
        var ptx = -168;
        var pty = 486;
        tctx.fillStyle = 'rgba(28, 35, 44, 0.13)';
        tctx.fillRect(ptx - 16, pty - 14, 4, 26);
        tctx.fillRect(ptx + 12, pty - 14, 4, 26);
        tctx.beginPath();
        tctx.moveTo(ptx - 30, pty - 12);
        tctx.quadraticCurveTo(ptx, pty - 32, ptx + 30, pty - 12);
        tctx.lineTo(ptx + 22, pty - 8);
        tctx.lineTo(ptx - 22, pty - 8);
        tctx.closePath();
        tctx.fill();
      }
    } else if (chId === 3) {
      tctx.strokeStyle = 'rgba(26, 34, 40, 0.20)';
      tctx.lineWidth = 7.5;
      tctx.lineCap = 'round';
      tctx.beginPath();
      tctx.moveTo(Math.min(-10, bx + 10), 444);
      tctx.quadraticCurveTo(42, 412, 96, 424);
      tctx.stroke();
      tctx.fillStyle = 'rgba(24, 38, 36, 0.17)';
      var pads = [{ x: 46, y: 400, rx: 34, ry: 11 }, { x: 90, y: 410, rx: 28, ry: 10 }, { x: 18, y: 415, rx: 24, ry: 9 }];
      for (var p = 0; p < pads.length; p++) {
        tctx.beginPath();
        tctx.ellipse(pads[p].x, pads[p].y, pads[p].rx, pads[p].ry, -0.1, 0, Math.PI * 2);
        tctx.fill();
      }
    } else if (chId === 4) {
      // 第四折 · 朱廊雕梁斗拱（宽屏自动向左右延展长廊梁柱，绝不悬空断头）
      var corrL = Math.min(-24, bx);
      var corrR = Math.max(474, bx + bw);
      tctx.fillStyle = 'rgba(138, 36, 30, 0.19)';
      tctx.fillRect(40, 188, 15, 540);
      tctx.fillRect(395, 188, 15, 540);
      if (bx < -100) {
        tctx.fillRect(-190, 188, 14, 540);
        tctx.fillRect(626, 188, 14, 540);
      }
      tctx.fillStyle = 'rgba(34, 22, 22, 0.22)';
      tctx.fillRect(corrL, 184, corrR - corrL, 13);
      tctx.fillStyle = 'rgba(128, 34, 28, 0.24)';
      for (var gx = Math.floor(corrL / 90) * 90 + 48; gx <= corrR; gx += 90) {
        tctx.fillRect(gx - 14, 196, 28, 4);
        tctx.fillRect(gx - 10, 200, 20, 4);
        tctx.fillRect(gx - 6, 204, 12, 5);
      }
      tctx.fillStyle = 'rgba(32, 22, 22, 0.22)';
      tctx.beginPath();
      tctx.moveTo(corrL, 182);
      tctx.quadraticCurveTo(225, 158, corrR, 182);
      tctx.lineTo(corrR, 195);
      tctx.lineTo(corrL, 195);
      tctx.closePath();
      tctx.fill();
      var lanXs = bx < -100 ? [-148, 82, 376, 598] : [82, 376];
      for (var li = 0; li < lanXs.length; li++) {
        var lx = lanXs[li];
        var lg = tctx.createRadialGradient(lx, 224, 2, lx, 224, 26);
        lg.addColorStop(0, 'rgba(232, 146, 52, 0.22)');
        lg.addColorStop(1, 'rgba(232, 146, 52, 0)');
        tctx.fillStyle = lg;
        tctx.beginPath();
        tctx.arc(lx, 224, 26, 0, Math.PI * 2);
        tctx.fill();
        tctx.strokeStyle = 'rgba(42, 26, 24, 0.25)';
        tctx.lineWidth = 1.2;
        tctx.beginPath();
        tctx.moveTo(lx, 197); tctx.lineTo(lx, 214);
        tctx.stroke();
        tctx.fillStyle = 'rgba(182, 46, 36, 0.26)';
        tctx.beginPath();
        tctx.ellipse(lx, 223, 7, 9, 0, 0, Math.PI * 2);
        tctx.fill();
        tctx.fillStyle = 'rgba(42, 26, 24, 0.28)';
        tctx.fillRect(lx - 5, 213, 10, 2.5);
        tctx.fillRect(lx - 4, 231, 8, 2.5);
      }
      tctx.strokeStyle = 'rgba(138, 38, 32, 0.14)';
      tctx.lineWidth = 2;
      tctx.beginPath();
      tctx.moveTo(corrL, 614); tctx.lineTo(corrR, 614);
      tctx.moveTo(corrL, 636); tctx.lineTo(corrR, 636);
      for (var rx = Math.floor(corrL / 32) * 32; rx < corrR; rx += 32) {
        tctx.moveTo(rx, 614); tctx.lineTo(rx, 650);
      }
      tctx.stroke();
    } else if (chId === 5) {
      tctx.fillStyle = 'rgba(26, 36, 48, 0.18)';
      tctx.fillRect(34, 210, 12, 490);
      tctx.fillRect(404, 210, 12, 490);
      tctx.fillRect(24, 224, 32, 7);
      tctx.fillRect(394, 224, 32, 7);
      if (bx < -80) {
        // 宽屏悬索桥左右翼侧延长索
        tctx.strokeStyle = 'rgba(26, 36, 48, 0.16)';
        tctx.lineWidth = 2.0;
        tctx.beginPath();
        tctx.moveTo(40, 232); tctx.quadraticCurveTo(-130, 320, bx, 280);
        tctx.moveTo(410, 232); tctx.quadraticCurveTo(580, 320, bx + bw, 280);
        tctx.stroke();
      }
    } else if (chId === 6) {
      tctx.fillStyle = 'rgba(34, 28, 30, 0.17)';
      tctx.fillRect(88, 225, 16, 480);
      tctx.fillRect(346, 225, 16, 480);
      tctx.fillRect(68, 220, 314, 15);
      tctx.beginPath();
      tctx.moveTo(44, 218);
      tctx.quadraticCurveTo(225, 186, 406, 218);
      tctx.lineTo(392, 228);
      tctx.lineTo(58, 228);
      tctx.closePath();
      tctx.fill();
    } else if (chId === 7) {
      var stormG = tctx.createRadialGradient(225, 275, 26, 225, 275, 215);
      stormG.addColorStop(0, 'rgba(180, 46, 34, 0.18)');
      stormG.addColorStop(0.55, 'rgba(28, 24, 26, 0.13)');
      stormG.addColorStop(1, 'rgba(28, 24, 26, 0)');
      tctx.fillStyle = stormG;
      tctx.beginPath();
      tctx.arc(225, 275, 215, 0, Math.PI * 2);
      tctx.fill();

      tctx.fillStyle = 'rgba(26, 22, 24, 0.26)';
      tctx.beginPath();
      tctx.moveTo(48, 304); tctx.lineTo(61, 304); tctx.lineTo(61, 682); tctx.lineTo(48, 682);
      tctx.closePath();
      tctx.fill();
      tctx.beginPath();
      tctx.moveTo(388, 384); tctx.lineTo(395, 372); tctx.lineTo(401, 386); tctx.lineTo(401, 682); tctx.lineTo(388, 682);
      tctx.closePath();
      tctx.fill();

      tctx.beginPath();
      tctx.moveTo(6, 294);
      tctx.quadraticCurveTo(80, 254, 148, 280);
      tctx.lineTo(136, 294);
      tctx.lineTo(156, 292);
      tctx.lineTo(142, 309);
      tctx.lineTo(118, 305);
      tctx.lineTo(106, 312);
      tctx.lineTo(22, 310);
      tctx.closePath();
      tctx.fill();

      tctx.beginPath();
      tctx.moveTo(314, 306);
      tctx.quadraticCurveTo(376, 272, 444, 294);
      tctx.lineTo(428, 312);
      tctx.lineTo(356, 316);
      tctx.lineTo(342, 326);
      tctx.lineTo(324, 316);
      tctx.closePath();
      tctx.fill();

      var tiles = [
        { x: 158, y: 298, w: 12, h: 4, rot: 0.35 },
        { x: 146, y: 318, w: 9, h: 3.5, rot: -0.42 },
        { x: 304, y: 314, w: 11, h: 4, rot: -0.28 },
        { x: 334, y: 336, w: 10, h: 3.5, rot: 0.52 },
        { x: 96, y: 318, w: 11, h: 3.5, rot: 0.18 },
        { x: 376, y: 324, w: 13, h: 4, rot: -0.22 }
      ];
      for (var ti = 0; ti < tiles.length; ti++) {
        var tl = tiles[ti];
        tctx.save();
        tctx.translate(tl.x, tl.y);
        tctx.rotate(tl.rot);
        tctx.fillRect(-tl.w * 0.5, -tl.h * 0.5, tl.w, tl.h);
        tctx.restore();
      }

      tctx.fillStyle = 'rgba(154, 36, 28, 0.24)';
      tctx.beginPath();
      tctx.moveTo(61, 320);
      tctx.quadraticCurveTo(96, 328, 122, 322);
      tctx.lineTo(104, 344);
      tctx.lineTo(118, 358);
      tctx.lineTo(84, 354);
      tctx.lineTo(61, 368);
      tctx.closePath();
      tctx.fill();
      tctx.beginPath();
      tctx.moveTo(388, 396);
      tctx.quadraticCurveTo(354, 404, 330, 398);
      tctx.lineTo(346, 420);
      tctx.lineTo(334, 434);
      tctx.lineTo(388, 444);
      tctx.closePath();
      tctx.fill();
    }
    tctx.restore();
  }

  // 一次性离屏烘焙静态水墨竹林（支持宽屏左右无缝外延，主循环 0 逐帧矢量损耗！）
  function drawBambooForestStatic(tctx, bx, by, bw, bh) {
    var topY = by - 10;
    var botY = by + bh + 10;
    var spanH = botY - topY;

    // 核心战场三层非对称竹林（中央 145..305 主动留白，确保动作剪影高对比可读）
    var stalks = [
      { x: 58, w: 3.4, layer: 0, curve: 8 },
      { x: 136, w: 3.0, layer: 0, curve: -6 },
      { x: 222, w: 2.8, layer: 0, curve: 5 },
      { x: 306, w: 3.2, layer: 0, curve: -7 },
      { x: 386, w: 3.6, layer: 0, curve: 9 },
      { x: 24, w: 6.4, layer: 1, curve: 14 },
      { x: 92, w: 5.8, layer: 1, curve: -10 },
      { x: 144, w: 5.0, layer: 1, curve: 9 },
      { x: 318, w: 5.4, layer: 1, curve: -11 },
      { x: 392, w: 6.6, layer: 1, curve: 13 },
      { x: 438, w: 5.8, layer: 1, curve: -9 },
      { x: -16, w: 13.5, layer: 2, curve: 18 },
      { x: 38, w: 10.6, layer: 2, curve: -13 },
      { x: 416, w: 11.2, layer: 2, curve: 15 },
      { x: 468, w: 14.0, layer: 2, curve: -18 }
    ];

    // 桌面/平板宽屏两侧无缝自然外延竹林（远淡、中疏、近焦错落成林，绝无留白黑边）
    if (bx < -40) {
      var flankIdx = 0;
      for (var lx = -62; lx >= bx - 30; lx -= 52) {
        flankIdx++;
        var lLayer = (flankIdx % 5 === 0) ? 2 : ((flankIdx % 2 === 0) ? 1 : 0);
        stalks.push({
          x: lx + ((flankIdx * 17) % 21) - 10,
          w: lLayer === 2 ? (11.5 + (flankIdx % 3) * 1.8) : (lLayer === 1 ? (5.6 + (flankIdx % 3) * 0.9) : (3.1 + (flankIdx % 2) * 0.7)),
          layer: lLayer,
          curve: (flankIdx % 2 === 0 ? 1 : -1) * (8 + (flankIdx % 4) * 3.5)
        });
      }
      var rIdx = 0;
      for (var rx = LOGICAL_W + 62; rx <= bx + bw + 30; rx += 52) {
        rIdx++;
        var rLayer = (rIdx % 5 === 0) ? 2 : ((rIdx % 2 === 1) ? 1 : 0);
        stalks.push({
          x: rx + ((rIdx * 23) % 21) - 10,
          w: rLayer === 2 ? (11.8 + (rIdx % 3) * 1.6) : (rLayer === 1 ? (5.8 + (rIdx % 3) * 0.8) : (3.2 + (rIdx % 2) * 0.6)),
          layer: rLayer,
          curve: (rIdx % 2 === 0 ? -1 : 1) * (8 + (rIdx % 4) * 3.5)
        });
      }
    }

    // 远 -> 中 -> 近分层绘制，呈现清晰空间纵深
    stalks.sort(function (a, b) { return a.layer - b.layer; });

    for (var i = 0; i < stalks.length; i++) {
      var b = stalks[i];
      var sway = b.curve;
      var alpha = b.layer === 0 ? 0.088 : (b.layer === 1 ? 0.16 : 0.275);
      var col = b.layer === 2 ? 'rgba(22, 29, 34, ' + alpha + ')' : 'rgba(32, 42, 46, ' + alpha + ')';
      var nodeCol = b.layer === 2 ? 'rgba(18, 24, 28, ' + (alpha + 0.12).toFixed(2) + ')' : col;
      var segH = (b.layer === 2 ? 96 : (b.layer === 1 ? 84 : 74)) + (i % 3) * 12;

      tctx.save();
      var segs = 4;
      tctx.strokeStyle = col;
      tctx.lineCap = 'round';
      for (var s = 0; s < segs; s++) {
        var t0 = s / segs;
        var t1 = (s + 1) / segs;
        var y0 = botY - spanH * t0;
        var y1 = botY - spanH * t1;
        var x0 = b.x + sway * t0 * t0;
        var x1 = b.x + sway * t1 * t1;
        tctx.lineWidth = Math.max(1.2, b.w * (1.08 - t0 * 0.36));
        tctx.beginPath();
        tctx.moveTo(x0, y0);
        tctx.lineTo(x1, y1);
        tctx.stroke();
      }
      if (b.layer >= 1) {
        tctx.strokeStyle = 'rgba(244, 236, 221, ' + (b.layer === 2 ? '0.26' : '0.16') + ')';
        tctx.lineWidth = b.layer === 2 ? 1.8 : 1.0;
        tctx.setLineDash([28, 16, 14, 22]);
        tctx.beginPath();
        tctx.moveTo(b.x + b.w * 0.24, botY - 20);
        tctx.quadraticCurveTo(b.x + sway * 0.28 + b.w * 0.2, (botY + topY) * 0.5, b.x + sway + b.w * 0.14, topY + 20);
        tctx.stroke();
        tctx.setLineDash([]);
      }

      for (var y = botY - 56; y > topY + 30; y -= segH) {
        var frac = clamp((botY - y) / spanH, 0, 1);
        var sx = b.x + sway * frac * frac;
        var halfW = Math.max(2, b.w * (1.06 - frac * 0.34) * 0.62);
        tctx.strokeStyle = nodeCol;
        tctx.lineWidth = b.layer === 2 ? 2.2 : 1.4;
        tctx.beginPath();
        tctx.moveTo(sx - halfW, y);
        tctx.quadraticCurveTo(sx, y - 1.8, sx + halfW, y);
        tctx.stroke();
        if (b.layer >= 1) {
          tctx.strokeStyle = 'rgba(244, 236, 221, ' + (alpha * 0.7).toFixed(2) + ')';
          tctx.lineWidth = 1.0;
          tctx.beginPath();
          tctx.moveTo(sx - halfW * 0.85, y + 1.8);
          tctx.lineTo(sx + halfW * 0.85, y + 1.8);
          tctx.stroke();
        }
      }

      // 实心毛笔「个字/介字」竹叶簇（离屏一次烘焙）
      tctx.fillStyle = b.layer === 2 ? 'rgba(22, 32, 34, 0.32)' : col;
      var twigCount = b.layer === 0 ? 2 : (b.layer === 1 ? 3 : 4);
      var inward = b.x < LOGICAL_W * 0.5 ? 1 : -1;
      for (var t = 0; t < twigCount; t++) {
        var yFrac = 0.12 + t * (0.68 / twigCount) + ((i * 19 + t * 37) % 10) * 0.008;
        var side = t % 2 === 0 ? inward : -inward;
        var twLen = (b.layer === 2 ? 33 : (b.layer === 1 ? 24 : 16)) + ((i + t) % 3) * 6;
        var blades = b.layer === 0 ? 2 : (3 + ((i + t) % 2));
        var ty = LOGICAL_H * yFrac;
        var frac2 = clamp((botY - ty) / spanH, 0, 1);
        var sx2 = b.x + sway * frac2 * frac2;

        tctx.strokeStyle = col;
        tctx.lineWidth = b.layer === 2 ? 1.5 : 1.0;
        tctx.beginPath();
        tctx.moveTo(sx2, ty);
        tctx.quadraticCurveTo(sx2 + side * 10, ty - 7, sx2 + side * 18, ty - 4);
        tctx.stroke();

        var bxBase = sx2 + side * 13;
        var byBase = ty - 5;
        for (var lf = 0; lf < blades; lf++) {
          tctx.save();
          tctx.translate(bxBase, byBase);
          var spread = (lf - (blades - 1) * 0.5) * 0.36;
          tctx.rotate(side * (0.34 + spread));
          var L = twLen * (0.84 + (lf % 2) * 0.2);
          var W = (b.layer === 2 ? 4.4 : (b.layer === 1 ? 3.2 : 2.1));
          tctx.beginPath();
          tctx.moveTo(0, 0);
          tctx.quadraticCurveTo(side * L * 0.36, -W, side * L, W * 0.15);
          tctx.quadraticCurveTo(side * L * 0.42, W * 0.85, 0, 0);
          tctx.closePath();
          tctx.fill();
          tctx.restore();
        }
      }
      tctx.restore();
    }
  }

  // 毛笔干笔飞白圆相弧绘制（起笔顿墨 -> 中段苍劲 -> 尾端分叉飞白）
  function drawCalligraphicArc(radius, startA, sweepA, maxW, color, seedOffset) {
    var steps = 14;
    ctx.fillStyle = color;
    ctx.beginPath();
    var innerPts = [];
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var a = startA + sweepA * t;
      // 起笔丰厚、尾锋收尖
      var taper = Math.sin(Math.pow(t, 0.72) * Math.PI);
      var w = maxW * (0.12 + 0.88 * taper);
      var wobble = Math.sin(t * 17 + seedOffset) * 0.7;
      var rOut = radius + w * 0.5 + wobble;
      var rIn = radius - w * 0.5 + wobble * 0.4;
      if (i === 0) ctx.moveTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
      else ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
      innerPts.push({ x: Math.cos(a) * rIn, y: Math.sin(a) * rIn });
    }
    for (var j = innerPts.length - 1; j >= 0; j--) {
      ctx.lineTo(innerPts[j].x, innerPts[j].y);
    }
    ctx.closePath();
    ctx.fill();

    // 尾端 2 根飞白分叉细丝
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    for (var b = 0; b < 2; b++) {
      ctx.lineWidth = 1.0 + b * 0.4;
      var rBr = radius + (b === 0 ? maxW * 0.38 : -maxW * 0.34);
      ctx.beginPath();
      ctx.arc(0, 0, rBr, startA + sweepA * (0.58 + b * 0.08), startA + sweepA * (1.03 + b * 0.04));
      ctx.stroke();
    }
  }

  function drawTitleShowcase() {
    var cx = LOGICAL_W * 0.5;
    var cy = 338 + Math.sin(state.realTime * 2.2) * 6;
    ctx.save();
    ctx.translate(cx, cy);

    // 外层淡墨圆相（Enso）
    drawCalligraphicArc(68, state.realTime * 0.55, Math.PI * 1.48, 8.5, 'rgba(22, 26, 33, 0.74)', 1.2);
    // 朱砂回响干笔弧
    drawCalligraphicArc(76, -state.realTime * 0.95, Math.PI * 1.15, 5.2, 'rgba(212, 56, 40, 0.80)', 3.7);
    // 金丝细弧
    drawCalligraphicArc(57, state.realTime * 1.15 + 1.4, Math.PI * 0.92, 2.6, 'rgba(214, 152, 36, 0.76)', 5.1);

    // 绕环散墨微滴
    for (var d = 0; d < 5; d++) {
      var da = state.realTime * (0.7 + d * 0.12) + d * 1.25;
      var dr = 64 + (d % 3) * 9;
      ctx.fillStyle = d % 2 === 0 ? 'rgba(212, 56, 40, 0.55)' : 'rgba(22, 26, 33, 0.45)';
      ctx.beginPath();
      ctx.arc(Math.cos(da) * dr, Math.sin(da) * dr, 1.6 + (d % 2) * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // 封面剑客迎风朱砂飘带
    ctx.strokeStyle = '#d43828';
    ctx.lineCap = 'round';
    for (var s = 0; s < 5; s++) {
      var t0 = s / 5;
      var t1 = (s + 1) / 5;
      ctx.lineWidth = Math.max(1.2, 5.2 * (1 - t0 * 0.78));
      ctx.beginPath();
      ctx.moveTo(-8 - t0 * 32, 2 + Math.sin(state.realTime * 5 + s * 0.7) * 4);
      ctx.lineTo(-8 - t1 * 32, 2 + Math.sin(state.realTime * 5 + (s + 1) * 0.7) * 5);
      ctx.stroke();
    }

    var pulseScale = state.titleSwipe.bladePulse > 0 ? (1 + (state.titleSwipe.bladePulse / 0.28) * 0.12) : 1.0;
    drawSwordsmanSprite(0, 0, 1, 1.38 * pulseScale, 1.38 / Math.sqrt(pulseScale), false, true, state.titleSwipe.bladePulse > 0 ? 'parry' : 'idle');
    ctx.restore();
  }

  function drawTitleSwipeAndSlicedLeaves() {
    // 1. 被封面活体试斩一刀削开的竹叶双半旋转飘散
    if (state.slicedLeaves.length > 0) {
      ctx.save();
      for (var s = 0; s < state.slicedLeaves.length; s++) {
        var sl = state.slicedLeaves[s];
        var sa = clamp(sl.life / sl.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = sa * 0.84;
        ctx.translate(sl.x, sl.y);
        ctx.rotate(sl.rot);
        ctx.fillStyle = sl.half === 0 ? 'rgba(34, 58, 48, 0.88)' : 'rgba(46, 72, 58, 0.82)';
        ctx.beginPath();
        if (sl.half === 0) {
          ctx.moveTo(-sl.size, 0);
          ctx.quadraticCurveTo(-sl.size * 0.2, -sl.size * 0.34, 0, -sl.size * 0.14);
          ctx.lineTo(0, sl.size * 0.14);
          ctx.quadraticCurveTo(-sl.size * 0.2, sl.size * 0.34, -sl.size, 0);
        } else {
          ctx.moveTo(0, -sl.size * 0.14);
          ctx.quadraticCurveTo(sl.size * 0.2, -sl.size * 0.34, sl.size, 0);
          ctx.quadraticCurveTo(sl.size * 0.2, sl.size * 0.34, 0, sl.size * 0.14);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 248, 224, ' + (sa * 0.85).toFixed(2) + ')';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, -sl.size * 0.16);
        ctx.lineTo(0, sl.size * 0.16);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 2. 封面活体试斩水墨刀光残影（渐收墨锋 + 朱砂流光 + 亮白刃芯）
    var pts = state.titleTrail;
    if (pts.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var i = 1; i < pts.length; i++) {
        var a0 = pts[i - 1];
        var a1 = pts[i];
        if (a1.breakTrail) continue;
        var ratio = clamp(a1.life / a1.maxLife, 0, 1);
        var prog = i / pts.length;
        var w = Math.max(1.5, 11.2 * ratio * Math.sin(Math.min(1, prog) * Math.PI * 0.88 + 0.12));
        ctx.strokeStyle = 'rgba(26, 22, 18, ' + (ratio * 0.82).toFixed(2) + ')';
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(a0.x, a0.y);
        ctx.lineTo(a1.x, a1.y);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(212, 56, 40, ' + (ratio * 0.90).toFixed(2) + ')';
        ctx.lineWidth = Math.max(1.1, w * 0.50);
        ctx.beginPath();
        ctx.moveTo(a0.x, a0.y);
        ctx.lineTo(a1.x, a1.y);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 252, 240, ' + (ratio * 0.96).toFixed(2) + ')';
        ctx.lineWidth = Math.max(0.9, w * 0.24);
        ctx.beginPath();
        ctx.moveTo(a0.x, a0.y);
        ctx.lineTo(a1.x, a1.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. 斩三叶彩蛋「开鞘吉兆！」金色竹叶环散 + 圆相金环 + 题印徽标
    if (state.titleGoldenLeaves.length > 0) {
      ctx.save();
      for (var g = 0; g < state.titleGoldenLeaves.length; g++) {
        var glf = state.titleGoldenLeaves[g];
        var ga = clamp(glf.life / glf.maxLife, 0, 1);
        var cG = Math.cos(glf.rot);
        var sG = Math.sin(glf.rot);
        var sz = glf.size;
        ctx.globalAlpha = ga * 0.94;
        ctx.fillStyle = glf.bright ? '#ffe58f' : '#e6b23c';
        ctx.beginPath();
        ctx.moveTo(glf.x - sz * cG, glf.y - sz * sG);
        ctx.quadraticCurveTo(glf.x + sz * 0.36 * sG, glf.y - sz * 0.36 * cG, glf.x + sz * cG, glf.y + sz * sG);
        ctx.quadraticCurveTo(glf.x - sz * 0.36 * sG, glf.y + sz * 0.36 * cG, glf.x - sz * cG, glf.y - sz * sG);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    if (state.titleOmen) {
      var om = state.titleOmen;
      var omProg = clamp(om.age / om.dur, 0, 1);
      var omIn = clamp(om.age / 0.18, 0, 1);
      var omOut = 1 - clamp((omProg - 0.72) / 0.28, 0, 1);
      var omAlpha = omIn * omOut;
      if (omAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = omAlpha;
        // 环绕圆相外扩的鎏金竹意气环
        if (omProg < 0.65) {
          var ringP = clamp(omProg / 0.65, 0, 1);
          var ringR = 72 + ringP * 58;
          ctx.save();
          ctx.translate(om.x, om.y);
          drawCalligraphicArc(ringR, -om.age * 2.8, Math.PI * 1.45, 4.2 * (1 - ringP) + 1.0, 'rgba(228, 174, 52, ' + ((1 - ringP) * 0.88).toFixed(2) + ')', 2.4);
          drawCalligraphicArc(ringR * 0.88, om.age * 2.2 + 1.1, Math.PI * 1.12, 2.4 * (1 - ringP) + 0.6, 'rgba(208, 48, 34, ' + ((1 - ringP) * 0.78).toFixed(2) + ')', 4.8);
          ctx.restore();
        }
        // 圆相下方「开鞘吉兆！」朱金印签（承接淡出的「轻划竹叶试刃」，零遮挡按钮与标题）
        var pop = easeOutBack(omIn);
        var badgeY = 424 - omProg * 8;
        ctx.translate(om.x, badgeY);
        ctx.scale(pop, pop);
        drawTaperedBrushSlash(-84, 1, 84, -1, 18, 'rgba(30, 22, 16, 0.90)', 0.06);
        ctx.strokeStyle = 'rgba(240, 194, 88, 0.90)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-64, -12.5); ctx.lineTo(64, -12.5);
        ctx.moveTo(-64, 12.5); ctx.lineTo(64, 12.5);
        ctx.stroke();
        ctx.fillStyle = '#b4261a';
        ctx.fillRect(-58, -8, 16, 16);
        ctx.strokeStyle = '#fbe4a8';
        ctx.lineWidth = 1.0;
        ctx.strokeRect(-58, -8, 16, 16);
        ctx.fillStyle = '#fff6e4';
        ctx.font = '800 10.5px "Kaiti SC", "STKaiti", "STSong", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('吉', -50, 0.5);
        ctx.fillStyle = '#ffe7a0';
        ctx.font = '900 14.5px "STSong", "Songti SC", serif';
        ctx.fillText('开 鞘 吉 兆 ！', 10, 1);
        ctx.restore();
      }
    }
  }

  function drawPlatforms(isInvert) {
    for (var i = 0; i < state.platforms.length; i++) {
      var pl = state.platforms[i];
      ctx.save();

      // 飞檐石桥 / 墨木横梁主体（微翘梁端 + 每 38px 局部断墨缺口，尽显国画焦墨木梁质感）
      ctx.fillStyle = isInvert ? '#efe6d4' : '#21262e';
      ctx.beginPath();
      ctx.moveTo(pl.x - 4, pl.y + 1);
      ctx.lineTo(pl.x + pl.w + 4, pl.y + 1);
      ctx.lineTo(pl.x + pl.w, pl.y + 11.5);
      var stepN = Math.max(2, Math.round(pl.w / 38));
      for (var ns = stepN - 1; ns >= 1; ns--) {
        var nx = pl.x + (pl.w * ns) / stepN;
        var notch = (ns % 2 === 0) ? 9.4 : 13.8;
        ctx.lineTo(nx + 4, pl.y + 12.2);
        ctx.lineTo(nx, pl.y + notch);
        ctx.lineTo(nx - 4, pl.y + 12.0);
      }
      ctx.lineTo(pl.x, pl.y + 11.5);
      ctx.closePath();
      ctx.fill();

      // 梁端微翘角檐
      ctx.beginPath();
      ctx.moveTo(pl.x - 7, pl.y - 2);
      ctx.lineTo(pl.x + 8, pl.y + 1);
      ctx.lineTo(pl.x + 3, pl.y + 7);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(pl.x + pl.w + 7, pl.y - 2);
      ctx.lineTo(pl.x + pl.w - 8, pl.y + 1);
      ctx.lineTo(pl.x + pl.w - 3, pl.y + 7);
      ctx.closePath();
      ctx.fill();

      // 下方木托斗拱支撑
      if (!isInvert) {
        ctx.fillStyle = 'rgba(26, 30, 38, 0.72)';
        var brkL = pl.x + Math.min(26, pl.w * 0.2);
        var brkR = pl.x + pl.w - Math.min(26, pl.w * 0.2);
        ctx.fillRect(brkL - 5, pl.y + 11, 10, 7);
        ctx.fillRect(brkR - 5, pl.y + 11, 10, 7);
        // 柔和木纹/石阶高光
        ctx.strokeStyle = 'rgba(244, 236, 222, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pl.x + 14, pl.y + 6);
        ctx.lineTo(pl.x + pl.w * 0.44, pl.y + 6);
        ctx.moveTo(pl.x + pl.w * 0.56, pl.y + 7);
        ctx.lineTo(pl.x + pl.w - 16, pl.y + 7);
        ctx.stroke();
        // 梁下柔雾阴影（双带轻墨零渐变分配）
        ctx.fillStyle = 'rgba(20, 24, 30, 0.17)';
        ctx.fillRect(pl.x + 8, pl.y + 12, pl.w - 16, 5);
        ctx.fillStyle = 'rgba(20, 24, 30, 0.07)';
        ctx.fillRect(pl.x + 12, pl.y + 17, pl.w - 24, 5);
      }

      // 朱漆顶边细线
      ctx.fillStyle = isInvert ? '#d43828' : 'rgba(208, 56, 40, 0.72)';
      ctx.fillRect(pl.x + 2, pl.y, pl.w - 4, 2.2);

      // 暖光石灯笼（使用预烘焙琥珀光晕精灵，0 逐帧渐变分配）
      if (!isInvert && pl.w >= 130) {
        var lx = pl.x + (i % 2 === 0 ? 18 : pl.w - 18);
        var ly = pl.y;
        var flick = 0.88 + Math.sin(state.realTime * 5.2 + i * 1.9) * 0.12;
        if (fxSprites.lanternGlow) {
          ctx.globalAlpha = flick;
          ctx.drawImage(fxSprites.lanternGlow, lx - 23, ly - 34, 46, 46);
          ctx.globalAlpha = 1;
        }

        // 石灯底座、灯身、翘檐顶盖
        ctx.fillStyle = '#29303a';
        ctx.fillRect(lx - 5.5, ly - 3, 11, 3);
        ctx.fillRect(lx - 4, ly - 14, 8, 11);
        ctx.beginPath();
        ctx.moveTo(lx - 8, ly - 14);
        ctx.quadraticCurveTo(lx, ly - 21, lx + 8, ly - 14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 222, 138, ' + (0.95 * flick).toFixed(2) + ')';
        ctx.fillRect(lx - 2.4, ly - 11.5, 4.8, 6.2);
        // 石灯纸窗细木格纹
        ctx.strokeStyle = 'rgba(42, 34, 28, 0.55)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(lx, ly - 11.5); ctx.lineTo(lx, ly - 5.3);
        ctx.moveTo(lx - 2.4, ly - 8.4); ctx.lineTo(lx + 2.4, ly - 8.4);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 平台飞檐落雨水晕微漪
    if (!isInvert && state.rainRipples.length > 0) {
      ctx.save();
      for (var rp = 0; rp < state.rainRipples.length; rp++) {
        var rpl = state.rainRipples[rp];
        var rProg = 1 - clamp(rpl.life / rpl.maxLife, 0, 1);
        var rRad = 2 + rpl.maxR * rProg;
        ctx.strokeStyle = 'rgba(250, 244, 232, ' + ((1 - rProg) * 0.48).toFixed(2) + ')';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(rpl.x, rpl.y, rRad, rRad * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (!isInvert) {
      for (var d = 0; d < state.inkDecals.length; d++) {
        var dc = state.inkDecals[d];
        ctx.save();
        ctx.globalAlpha = clamp(dc.life / dc.maxLife, 0, 1) * 0.72;
        ctx.fillStyle = dc.color;
        if (dc.drops && dc.drops.length) {
          for (var dp = 0; dp < dc.drops.length; dp++) {
            var dr = dc.drops[dp];
            ctx.beginPath();
            ctx.ellipse(dc.x + dr.ox, dc.y + dr.oy, dr.rx, dr.ry, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          ctx.beginPath();
          ctx.ellipse(dc.x, dc.y, dc.w * 0.5, 2.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // ==================== 场景可劈裂朱砂油灯 / 玄墨陶坛绘制 ====================
  function drawProps(isInvert) {
    if (!state.props || !state.props.length) return;
    var p = state.player;
    for (var i = 0; i < state.props.length; i++) {
      var pr = state.props[i];
      if (!pr || !pr.intact) continue;
      var cy = getPropCenterY(pr);
      var nearPlayer = p && Math.hypot(p.x - pr.x, p.y - cy) <= 235;
      var pulse = 0.5 + 0.5 * Math.sin(state.realTime * 6.4 + pr.phase);

      ctx.save();
      if (pr.type === 'lantern') {
        var sway = Math.sin(state.realTime * 2.6 + pr.phase) * 0.08;
        ctx.translate(pr.x, cy);
        // 预烘焙朱金暖焰光晕
        if (!isInvert && fxSprites.fireGlow) {
          ctx.globalAlpha = 0.72 + pulse * 0.26;
          ctx.drawImage(fxSprites.fireGlow, -38, -38, 76, 76);
          ctx.globalAlpha = 1;
        }
        // 细悬绳与铁环
        ctx.strokeStyle = isInvert ? '#efe6d4' : 'rgba(32, 26, 22, 0.76)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.lineTo(0, -14);
        ctx.stroke();

        ctx.rotate(sway);
        // 飘动朱砂灯穗
        ctx.strokeStyle = '#c83022';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(0, 13);
        ctx.quadraticCurveTo(Math.sin(state.realTime * 5 + pr.phase) * 4, 21, Math.sin(state.realTime * 4 + pr.phase) * 5, 28);
        ctx.stroke();

        // 灯笼主体（饱满朱砂纸灯 + 亮金灯芯 + 竹骨弧线）
        ctx.fillStyle = isInvert ? '#ffffff' : '#cf3324';
        ctx.beginPath();
        ctx.ellipse(0, 0, 12.5, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isInvert ? '#ff6248' : 'rgba(255, 224, 136, ' + (0.72 + pulse * 0.22).toFixed(2) + ')';
        ctx.beginPath();
        ctx.ellipse(0, 0, 6.2, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
        // 竹骨纹路
        ctx.strokeStyle = 'rgba(92, 20, 14, 0.58)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(0, 0, 6.8, 13.5, 0, 0, Math.PI * 2);
        ctx.moveTo(-12, 0); ctx.lineTo(12, 0);
        ctx.stroke();
        // 上下漆木灯托与铜边
        ctx.fillStyle = '#1e1915';
        ctx.fillRect(-7.5, -15.5, 15, 3.6);
        ctx.fillRect(-6.5, 11.8, 13, 3.4);
        ctx.strokeStyle = '#e8b954';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-7.5, -15.5, 15, 3.6);

        if (nearPlayer && !isInvert) {
          ctx.rotate(-sway);
          ctx.strokeStyle = 'rgba(232, 185, 84, ' + (0.36 + pulse * 0.42).toFixed(2) + ')';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, 21 + pulse * 2.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      } else {
        // 玄墨陶坛（稳坐平台，釉面高光 + 朱金「墨」字封条）
        ctx.translate(pr.x, pr.y);
        // 底部接触影
        if (!isInvert) {
          ctx.fillStyle = 'rgba(20, 24, 30, 0.26)';
          ctx.beginPath();
          ctx.ellipse(0, 0.5, 14, 3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // 鼓腹黑陶坛身
        ctx.fillStyle = isInvert ? '#ffffff' : '#1e222b';
        ctx.beginPath();
        ctx.moveTo(-8.5, 0);
        ctx.quadraticCurveTo(-15.5, -10, -12, -21);
        ctx.lineTo(-7, -25.5);
        ctx.lineTo(7, -25.5);
        ctx.lineTo(12, -21);
        ctx.quadraticCurveTo(15.5, -10, 8.5, 0);
        ctx.closePath();
        ctx.fill();
        // 坛口卷沿与泥封红布
        ctx.fillStyle = isInvert ? '#d43828' : '#b82c20';
        ctx.fillRect(-8.2, -27.5, 16.4, 3.5);
        ctx.strokeStyle = '#e8b954';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-8, -23.5); ctx.lineTo(8, -23.5);
        ctx.stroke();
        // 釉面左侧暖白高光弧
        if (!isInvert) {
          ctx.strokeStyle = 'rgba(248, 240, 224, 0.42)';
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-9.5, -18);
          ctx.quadraticCurveTo(-11.5, -12, -8, -5);
          ctx.stroke();
        }
        // 正中朱砂菱形「墨」字签
        ctx.fillStyle = '#cf3324';
        ctx.beginPath();
        ctx.moveTo(0, -20.5); ctx.lineTo(7.5, -13); ctx.lineTo(0, -5.5); ctx.lineTo(-7.5, -13);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f5dfb2';
        ctx.lineWidth = 1.0;
        ctx.stroke();
        ctx.fillStyle = '#fff6e4';
        ctx.font = '800 9.5px "STSong", "Songti SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('墨', 0, -12.6);

        if (nearPlayer && !isInvert) {
          ctx.strokeStyle = 'rgba(212, 56, 40, ' + (0.34 + pulse * 0.42).toFixed(2) + ')';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(0, -13, 21 + pulse * 2.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      ctx.restore();
    }
  }

  function drawPropBlasts() {
    if (!state.propBlasts || !state.propBlasts.length) return;
    for (var i = 0; i < state.propBlasts.length; i++) {
      var pb = state.propBlasts[i];
      var prog = 1 - clamp(pb.life / pb.maxLife, 0, 1);
      var fade = clamp(pb.life / pb.maxLife, 0, 1);
      var eased = 1 - Math.pow(1 - prog, 2.8);
      var r = pb.maxR * (0.16 + 0.84 * eased);
      var isLantern = pb.type === 'lantern';

      ctx.save();
      ctx.translate(pb.x, pb.y);
      ctx.globalAlpha = fade * 0.78;
      // 外层爆裂墨气/火浪主环
      ctx.strokeStyle = isLantern ? '#d43828' : '#181c24';
      ctx.lineWidth = Math.max(1.8, 9 * fade);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      // 内层耀金/朱红气环
      ctx.strokeStyle = isLantern ? '#ffd166' : '#c83224';
      ctx.lineWidth = Math.max(1.2, 4 * fade);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      // 柔和气浪内晕
      ctx.fillStyle = isLantern ? 'rgba(255, 212, 112, 0.16)' : 'rgba(24, 28, 36, 0.14)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 毛笔干笔飞白斩击绘制（微弧刀势 + 渐收主墨锋 + 2~3 条断续飞白细丝 + 亮白刀芯）
  function drawTaperedBrushSlash(x1, y1, x2, y2, halfW, fillStyle, bowFactor) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy);
    if (len < 1) return;
    var ux = dx / len;
    var uy = dy / len;
    var px = -uy;
    var py = ux;
    var bow = (bowFactor || 0) * Math.min(22, len * 0.12);
    // 笔锋重心偏后 38% 形成「起笔锐、中腹厚、收锋长」的书法撇势
    var cx1 = x1 + dx * 0.36 + px * (halfW + bow);
    var cy1 = y1 + dy * 0.36 + py * (halfW + bow);
    var cx2 = x1 + dx * 0.36 + px * (-halfW * 0.82 + bow);
    var cy2 = y1 + dy * 0.36 + py * (-halfW * 0.82 + bow);
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx1, cy1, x2, y2);
    ctx.quadraticCurveTo(cx2, cy2, x1, y1);
    ctx.closePath();
    ctx.fill();
  }

  function drawDryBrushFilaments(x1, y1, x2, y2, halfW, color, bowFactor) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy);
    if (len < 12) return;
    var px = -dy / len;
    var py = dx / len;
    var bow = (bowFactor || 0) * Math.min(22, len * 0.12);
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    var offsets = [-1.15, 0.92, 1.38];
    var starts = [0.08, 0.18, 0.34];
    var ends = [0.84, 0.95, 0.78];
    for (var f = 0; f < offsets.length; f++) {
      var off = offsets[f] * halfW;
      var s = starts[f];
      var e = ends[f];
      var m = (s + e) * 0.5;
      ctx.lineWidth = f === 1 ? 1.5 : 0.95;
      ctx.setLineDash(f === 2 ? [11, 7] : [18, 6]);
      ctx.beginPath();
      ctx.moveTo(x1 + dx * s + px * (off + bow * 0.4), y1 + dy * s + py * (off + bow * 0.4));
      ctx.quadraticCurveTo(
        x1 + dx * m + px * (off * 1.15 + bow),
        y1 + dy * m + py * (off * 1.15 + bow),
        x1 + dx * e + px * (off * 0.45 + bow * 0.3),
        y1 + dy * e + py * (off * 0.45 + bow * 0.3)
      );
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  function drawEchoTrails() {
    var theme = getSealBladeTheme();
    for (var i = 0; i < state.echoTrails.length; i++) {
      var tr = state.echoTrails[i];
      var ratio = clamp(tr.life / tr.maxLife, 0, 1);
      var pulse = 0.55 + 0.45 * Math.sin(state.realTime * 18);
      ctx.save();
      if (tr.fired) ctx.globalAlpha = Math.min(0.76, (tr.life / 1.15) * 0.76);
      if (tr.triggered) {
        drawTaperedBrushSlash(tr.x1, tr.y1, tr.x2, tr.y2, 5.8, 'rgba(214, 152, 36, ' + (0.68 + pulse * 0.32).toFixed(2) + ')', 0.16);
        drawDryBrushFilaments(tr.x1, tr.y1, tr.x2, tr.y2, 4.4, rgbaArr(theme.echo, 0.58), 0.16);
        drawTaperedBrushSlash(tr.x1, tr.y1, tr.x2, tr.y2, 1.9, rgbaArr(theme.core, 0.96), 0.16);
      } else {
        drawTaperedBrushSlash(tr.x1, tr.y1, tr.x2, tr.y2, 2.9, rgbaArr(theme.echo, ratio * 0.54), 0.14);
        drawTaperedBrushSlash(tr.x1, tr.y1, tr.x2, tr.y2, 0.95, rgbaArr(theme.core, ratio * 0.70), 0.14);
      }
      ctx.restore();
    }
  }

  function drawLotusEffects() {
    // 未引爆的交错朱砂莲印（旋转六瓣花印，清晰提示交错节点）
    for (var i = 0; i < state.lotusNodes.length; i++) {
      var nd = state.lotusNodes[i];
      if (nd.detonated) continue;
      var pulse = 0.85 + 0.25 * Math.sin(state.realTime * 20);
      ctx.save();
      ctx.translate(nd.x, nd.y);
      ctx.rotate(state.realTime * 2.4);
      for (var p = 0; p < 6; p++) {
        ctx.rotate(Math.PI / 3);
        ctx.fillStyle = p % 2 === 0 ? 'rgba(212, 56, 40, 0.82)' : 'rgba(214, 152, 36, 0.82)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(5 * pulse, -8 * pulse, 0, -16 * pulse);
        ctx.quadraticCurveTo(-5 * pulse, -8 * pulse, 0, 0);
        ctx.fill();
      }
      ctx.fillStyle = '#fff7e6';
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 引爆后的墨莲绽放冲击波（8 瓣干笔金红莲花 + 水墨晕染环；柔和透度绝不遮挡敌方致命红光）
    for (var b = 0; b < state.lotusBursts.length; b++) {
      var lb = state.lotusBursts[b];
      var prog = 1 - clamp(lb.life / lb.maxLife, 0, 1);
      var fade = clamp(lb.life / lb.maxLife, 0, 1);
      var r = lb.maxR * (0.28 + 0.72 * (1 - Math.pow(1 - prog, 3)));
      ctx.save();
      ctx.translate(lb.x, lb.y);
      ctx.globalAlpha = fade * 0.64;

      ctx.strokeStyle = 'rgba(30, 25, 21, 0.58)';
      ctx.lineWidth = Math.max(1.4, 5 * fade);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(prog * 0.9);
      for (var k = 0; k < 8; k++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = k % 2 === 0 ? 'rgba(191, 47, 34, 0.52)' : 'rgba(218, 172, 74, 0.56)';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.16);
        ctx.quadraticCurveTo(r * 0.20, -r * 0.56, 0, -r * 0.92);
        ctx.quadraticCurveTo(-r * 0.20, -r * 0.56, 0, -r * 0.16);
        ctx.fill();
      }
      ctx.restore();
    }

    // 惊蛰印 · 雷墨震波扩散环
    for (var s = 0; s < state.shockwaveRings.length; s++) {
      var sw = state.shockwaveRings[s];
      var sProg = 1 - clamp(sw.life / sw.maxLife, 0, 1);
      var sFade = clamp(sw.life / sw.maxLife, 0, 1);
      var sr = sw.maxR * (0.18 + 0.82 * (1 - Math.pow(1 - sProg, 2.6)));
      ctx.save();
      ctx.translate(sw.x, sw.y);
      ctx.globalAlpha = sFade * 0.78;
      ctx.strokeStyle = '#d43828';
      ctx.lineWidth = Math.max(1.5, 5.5 * sFade);
      ctx.beginPath();
      ctx.arc(0, 0, sr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#e8b954';
      ctx.lineWidth = Math.max(1.0, 2.6 * sFade);
      ctx.setLineDash([14, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, sr * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 演练第 2 步「三痕成阵」朱砂虚线引导三角（包住三具三角木傀，一划即懂！）
  function drawDrillTriSealGuide() {
    if (!state.drill || !state.drill.active || state.drill.step !== 'triseal') return;
    var pulse = 0.5 + 0.5 * Math.sin(state.realTime * 6.5);
    var v1 = { x: 64, y: 504 };
    var v2 = { x: 386, y: 504 };
    var v3 = { x: 225, y: 264 };
    var activeCount = 0;
    for (var i = 0; i < state.echoTrails.length; i++) {
      if (state.echoTrails[i] && !state.echoTrails[i].triUsed && state.echoTrails[i].life > 0.08) activeCount++;
    }
    ctx.save();
    ctx.fillStyle = 'rgba(196, 40, 28, ' + (0.045 + pulse * 0.04).toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(v1.x, v1.y);
    ctx.lineTo(v2.x, v2.y);
    ctx.lineTo(v3.x, v3.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(212, 56, 40, ' + (0.58 + pulse * 0.28).toFixed(2) + ')';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -state.realTime * 36;
    ctx.beginPath();
    ctx.moveTo(v1.x, v1.y);
    ctx.lineTo(v2.x, v2.y);
    ctx.lineTo(v3.x, v3.y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;

    // 三个顶点标出「一 / 二 / 三」引导落笔顺序
    var labels = ['一', '二', '三'];
    var pts = [v1, v3, v2];
    for (var k = 0; k < 3; k++) {
      var done = k < activeCount;
      ctx.fillStyle = done ? '#d69824' : 'rgba(176, 30, 20, 0.88)';
      ctx.strokeStyle = '#fff5dc';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pts[k].x, pts[k].y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff8e8';
      ctx.font = '800 11px "PingFang SC", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[k], pts[k].x, pts[k].y + 0.5);
    }

    ctx.fillStyle = 'rgba(168, 28, 18, 0.90)';
    ctx.font = '800 12.5px "PingFang SC", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('划三刀围成三角 · 一斩封杀 (' + Math.min(activeCount, 3) + '/3)', 225, 424);
    ctx.restore();
  }

  // 「三痕成阵 · 墨狱封杀」朱砂篆纹闭合三角阵 + 十字绝杀斩演出
  function drawTriSealEffects() {
    if (!state.triSealEffects || !state.triSealEffects.length) return;
    for (var i = 0; i < state.triSealEffects.length; i++) {
      var te = state.triSealEffects[i];
      var t = clamp(te.age / te.dur, 0, 1);
      var fade = 1 - clamp((t - 0.55) / 0.45, 0, 1);
      var freezeGlow = te.age < 0.14 ? 1.0 : Math.max(0.32, 1 - (te.age - 0.14) * 1.4);

      ctx.save();
      ctx.globalAlpha = fade;

      // 1. 阵内朱砂墨狱半透底光
      ctx.fillStyle = 'rgba(188, 36, 24, ' + (0.24 * freezeGlow).toFixed(2) + ')';
      ctx.beginPath();
      ctx.moveTo(te.p1.x, te.p1.y);
      ctx.lineTo(te.p2.x, te.p2.y);
      ctx.lineTo(te.p3.x, te.p3.y);
      ctx.closePath();
      ctx.fill();

      // 2. 外框粗笔朱砂篆纹边界 + 金丝内框
      drawTaperedBrushSlash(te.p1.x, te.p1.y, te.p2.x, te.p2.y, 5.2 * fade + 1.5, 'rgba(191, 38, 26, ' + (0.92 * fade).toFixed(2) + ')', 0.04);
      drawTaperedBrushSlash(te.p2.x, te.p2.y, te.p3.x, te.p3.y, 5.2 * fade + 1.5, 'rgba(191, 38, 26, ' + (0.92 * fade).toFixed(2) + ')', 0.04);
      drawTaperedBrushSlash(te.p3.x, te.p3.y, te.p1.x, te.p1.y, 5.2 * fade + 1.5, 'rgba(191, 38, 26, ' + (0.92 * fade).toFixed(2) + ')', 0.04);
      ctx.strokeStyle = 'rgba(255, 232, 154, ' + (0.94 * fade).toFixed(2) + ')';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(te.p1.x, te.p1.y);
      ctx.lineTo(te.p2.x, te.p2.y);
      ctx.lineTo(te.p3.x, te.p3.y);
      ctx.closePath();
      ctx.stroke();

      // 3. 三角阵心旋转篆纹法圆 + 石刻朱砂「封」印
      ctx.save();
      ctx.translate(te.cx, te.cy);
      var sealPop = easeOutBack(clamp(te.age / 0.14, 0, 1));
      ctx.scale(sealPop, sealPop);
      ctx.save();
      ctx.rotate(te.age * 2.4);
      ctx.strokeStyle = 'rgba(244, 198, 92, ' + (0.82 * fade).toFixed(2) + ')';
      ctx.lineWidth = 2.0;
      ctx.setLineDash([10, 6, 3, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(54, te.r), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.fillStyle = 'rgba(176, 30, 20, ' + (0.92 * fade).toFixed(2) + ')';
      ctx.strokeStyle = 'rgba(255, 240, 202, ' + (0.92 * fade).toFixed(2) + ')';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-15, -15, 30, 30);
      ctx.strokeRect(-15, -15, 30, 30);
      ctx.fillStyle = '#fff6e2';
      ctx.font = '900 18px "Kaiti SC", "STKaiti", "STSong", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('封', 0, 1);
      ctx.restore();

      // 4. 顶角三枚阵眼朱金结印点
      var corners = [te.p1, te.p2, te.p3];
      for (var c = 0; c < 3; c++) {
        ctx.fillStyle = '#ffd866';
        ctx.strokeStyle = '#942016';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(corners[c].x, corners[c].y, 5.2 * fade + 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 5. 110ms 定格之后迸发的十字绝杀刀光！
      for (var s = 0; s < te.slashes.length; s++) {
        var sl = te.slashes[s];
        var sAge = te.age - sl.delay;
        if (sAge < 0 || sAge > 0.36) continue;
        var sFade = 1 - sAge / 0.36;
        drawTaperedBrushSlash(sl.x1, sl.y1, sl.x2, sl.y2, 7.2 * sFade + 1.6, 'rgba(22, 18, 15, ' + (0.86 * sFade).toFixed(2) + ')', 0.08);
        drawTaperedBrushSlash(sl.x1, sl.y1, sl.x2, sl.y2, 3.8 * sFade + 0.8, 'rgba(228, 56, 36, ' + (0.94 * sFade).toFixed(2) + ')', 0.08);
        drawTaperedBrushSlash(sl.x1, sl.y1, sl.x2, sl.y2, 1.6 * sFade + 0.5, 'rgba(255, 252, 236, ' + sFade.toFixed(2) + ')', 0.08);
      }

      ctx.restore();
    }
  }

  // 完美弹反专属书法毛笔「弹！」光环 + 金红迸裂星芒
  function drawParryHalos() {
    if (!state.parryHalos || !state.parryHalos.length) return;
    for (var i = 0; i < state.parryHalos.length; i++) {
      var ph = state.parryHalos[i];
      var prog = 1 - clamp(ph.life / ph.maxLife, 0, 1);
      var fade = clamp(ph.life / ph.maxLife, 0, 1);
      var pop = easeOutBack(clamp(prog / 0.24, 0, 1));
      var ringR = 26 + prog * 48;

      ctx.save();
      ctx.translate(ph.x, ph.y);
      ctx.globalAlpha = fade;

      drawCalligraphicArc(ringR, -prog * 5.2, Math.PI * 1.48, 5.4 * fade + 1.2, 'rgba(232, 178, 54, ' + (fade * 0.90).toFixed(2) + ')', 1.4);
      drawCalligraphicArc(ringR * 0.84, prog * 4.4 + 1.2, Math.PI * 1.18, 3.2 * fade + 0.8, 'rgba(216, 48, 34, ' + (fade * 0.86).toFixed(2) + ')', 3.8);

      ctx.save();
      ctx.translate(0, -34 - prog * 14);
      ctx.scale(pop, pop);
      ctx.font = '900 24px "Kaiti SC", "STKaiti", "STSong", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4.2;
      ctx.strokeStyle = 'rgba(26, 18, 14, ' + (fade * 0.88).toFixed(2) + ')';
      ctx.strokeText('弹！', 0, 0);
      ctx.fillStyle = '#ffe182';
      ctx.fillText('弹！', 0, 0);
      ctx.restore();

      ctx.restore();
    }
  }

  // 双印共鸣 · 朱印横批（轻量悬浮于顶栏之下，零阻塞战斗操作）
  function drawSynergyBanner() {
    var sb = state.synergyBanner;
    if (!sb) return;
    var prog = 1 - clamp(sb.life / sb.maxLife, 0, 1);
    var alpha = clamp(prog / 0.14, 0, 1) * clamp(sb.life / 0.34, 0, 1);
    var y = 156 - (1 - alpha) * 8;
    ctx.save();
    ctx.translate(LOGICAL_W * 0.5, y);
    ctx.globalAlpha = alpha;
    drawTaperedBrushSlash(-142, 0, 142, 0, 21, 'rgba(28, 20, 16, 0.88)', 0.05);
    ctx.strokeStyle = 'rgba(226, 178, 76, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-112, -13); ctx.lineTo(112, -13);
    ctx.moveTo(-112, 13); ctx.lineTo(112, 13);
    ctx.stroke();
    ctx.fillStyle = '#fae19c';
    ctx.font = '900 14.5px "STSong", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sb.title, 0, -2);
    ctx.fillStyle = 'rgba(248, 236, 212, 0.88)';
    ctx.font = '700 9.8px "STSong", "Songti SC", serif';
    ctx.fillText(sb.sub, 0, 10);
    ctx.restore();
  }

  function drawCombatMarks() {
    var p = state.player;
    if (!p || state.mode !== 'playing') return;
    ctx.save();
    if (state.surgeTime > 0) {
      ctx.translate(p.x, p.y);
      drawCalligraphicArc(31, state.realTime * 6, Math.PI * 1.03, 3.6, '#f5bd57', 1.3);
      drawCalligraphicArc(34, state.realTime * 6 + Math.PI, 1.96, 2, '#a8321b', 0.9);
      ctx.translate(-p.x, -p.y);
    }
    // 第一折新手演练 Step 1（连续划斩）：国风虚线剑路指引
    if (state.drill && state.drill.active && state.drill.step === 'chain' && state.drill.transitionTimer <= 0 && state.enemies.length > 0) {
      var drNext = null;
      var drBestD = Infinity;
      for (var di = 0; di < state.enemies.length; di++) {
        var de = state.enemies[di];
        if (!de || de.hp <= 0) continue;
        var dd = Math.hypot(de.x - p.x, de.y - p.y);
        if (dd < drBestD) { drBestD = dd; drNext = de; }
      }
      if (drNext) {
        var drPulse = 0.5 + 0.5 * Math.sin(state.realTime * 10);
        // 目标木傀朱金锁定圈
        ctx.strokeStyle = 'rgba(20, 16, 13, 0.85)';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.arc(drNext.x, drNext.y, drNext.r + 12 + drPulse * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = state.drill.chainProgress > 0 ? '#ffd84d' : '#ff402a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(drNext.x, drNext.y, drNext.r + 12 + drPulse * 3, 0, Math.PI * 2);
        ctx.stroke();

        // 剑路虚线弧（墨底 + 金朱芯）
        var mx = (p.x + drNext.x) * 0.5;
        var my = (p.y + drNext.y) * 0.5 - 22;
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = 'rgba(22, 18, 15, 0.72)';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(mx, my, drNext.x, drNext.y);
        ctx.stroke();
        ctx.strokeStyle = state.drill.chainProgress > 0 ? '#ffe066' : '#ff4d36';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(mx, my, drNext.x, drNext.y);
        ctx.stroke();
        ctx.setLineDash([]);

        var stepTag = state.drill.chainProgress > 0
          ? '趁滞空 · 立即续划第二刀！'
          : (isTouchPrimary ? '向木傀划屏出刀' : '向木傀拖鼠出刀');
        var tagCX = clamp(drNext.x, 96, LOGICAL_W - 96);
        var tagCY = Math.max(156, drNext.y - 44);
        ctx.fillStyle = state.drill.chainProgress > 0 ? 'rgba(168, 34, 22, 0.94)' : 'rgba(24, 19, 15, 0.90)';
        ctx.fillRect(tagCX - 86, tagCY - 13, 172, 23);
        ctx.strokeStyle = '#ffe07d';
        ctx.lineWidth = 1.3;
        ctx.strokeRect(tagCX - 84.5, tagCY - 11.5, 169, 20);
        ctx.fillStyle = '#fff9ea';
        ctx.font = '800 11.5px "STSong", "Songti SC", "PingFang SC", serif';
        ctx.textAlign = 'center';
        ctx.fillText(stepTag, tagCX, tagCY + 2);
      }
    }

    if (state.ch2CoachActive && state.ch2CoachArrow) {
      var cArrow = state.ch2CoachArrow;
      var cDist = Math.hypot(cArrow.x - p.x, cArrow.y - p.y);
      var inZone = cDist <= 104;
      var ringR = 88;
      var pulse = 0.5 + 0.5 * Math.sin(state.realTime * (inZone ? 26 : 12));

      // 发光金色弹反圈（进入可弹区即亮金闪烁，未到前配外圈收缩示距）
      var glowG = ctx.createRadialGradient(p.x, p.y, ringR - 14, p.x, p.y, ringR + 14);
      glowG.addColorStop(0, 'rgba(240, 190, 79, 0)');
      glowG.addColorStop(0.5, inZone ? ('rgba(255, 214, 102, ' + (0.32 + pulse * 0.28).toFixed(2) + ')') : 'rgba(224, 174, 68, 0.16)');
      glowG.addColorStop(1, 'rgba(240, 190, 79, 0)');
      ctx.fillStyle = glowG;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ringR + 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = inZone ? ('rgba(255, 224, 128, ' + (0.85 + pulse * 0.15).toFixed(2) + ')') : 'rgba(214, 152, 36, 0.72)';
      ctx.lineWidth = inZone ? 4.2 : 2.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = inZone ? 'rgba(255, 252, 234, 0.96)' : 'rgba(255, 245, 212, 0.65)';
      ctx.lineWidth = inZone ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ringR - 3.5, 0, Math.PI * 2);
      ctx.stroke();

      if (cDist > ringR) {
        ctx.strokeStyle = 'rgba(212, 56, 40, 0.52)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.min(185, cDist), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 宣纸乌丝题签提示（区分「等待入圈」与「此刻弹反！」）
      var coachLabel = inZone
        ? (isTouchPrimary ? '此刻！轻点或迎箭划斩弹反' : '此刻！按空格/轻点/迎箭划斩')
        : '箭尖入金圈时弹反';
      var coachX = clamp(p.x, 126, LOGICAL_W - 126);
      var coachY = Math.max(152, p.y - 110);
      ctx.fillStyle = inZone ? 'rgba(176, 30, 20, 0.96)' : 'rgba(24, 19, 15, 0.90)';
      ctx.fillRect(coachX - 112, coachY - 15, 224, 26);
      ctx.strokeStyle = inZone ? '#ffe678' : 'rgba(232, 188, 92, 0.88)';
      ctx.lineWidth = inZone ? 1.6 : 1.3;
      ctx.strokeRect(coachX - 110.5, coachY - 13.5, 221, 23);
      ctx.fillStyle = '#fff9eb';
      ctx.font = '800 12px "STSong", "Songti SC", "PingFang SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText(coachLabel, coachX, coachY + 2.5);
    } else if (p.canCounter && !p.dashAnim) {
      var pulseR = 37 + Math.sin(state.realTime * 22) * 2.5;
      ctx.strokeStyle = 'rgba(182, 42, 28, 0.90)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pulseR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 243, 200, 0.95)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pulseR - 2.6, 0, Math.PI * 2);
      ctx.stroke();

      // 零挡手画布弹反微印提示（来袭飞矢/近战红光进入弹反圈自动浮现，不占屏幕按钮位）
      var tagX = clamp(p.x, 54, LOGICAL_W - 54);
      var tagY = Math.max(96, p.y - 54);
      ctx.fillStyle = 'rgba(166, 37, 25, 0.92)';
      ctx.fillRect(tagX - 42, tagY - 14, 84, 21);
      ctx.strokeStyle = 'rgba(255, 236, 186, 0.85)';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(tagX - 40.5, tagY - 12.5, 81, 18);
      ctx.fillStyle = '#fff8e6';
      ctx.font = '800 11.5px "PingFang SC", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText(isTouchPrimary ? '轻点 · 弹反' : '空格 · 弹反', tagX, tagY + 1);
    }
    ctx.restore();
  }

  function easeOutBack(k) {
    var t = clamp(k, 0, 1);
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var m = t - 1;
    return 1 + c3 * m * m * m + c1 * m * m;
  }

  // 残墨大将「终焉一刀」收刀跪倒化墨剪影（避免击杀瞬删导致大将凭空蒸发）
  function drawBossDeathActor(isInvert) {
    var bd = state.bossDeathActor;
    if (!bd || isInvert) return;
    var age = bd.age;
    if (age >= 1.72) return;
    var fallT = clamp((age - 0.72) / 0.85, 0, 1);
    var easedFall = 1 - Math.pow(1 - fallT, 3);
    var fade = 1 - clamp((age - 1.08) / 0.60, 0, 1);
    if (fade <= 0.01) return;

    ctx.save();
    ctx.translate(bd.x, bd.y + easedFall * 26);
    ctx.scale(bd.facing, 1);
    ctx.rotate(easedFall * 0.24);
    ctx.globalAlpha = fade;

    // 破损残墨披风与宽肩重铠剪影（0.30s 后浮现朱砂断痕）
    ctx.fillStyle = age < 0.30 ? '#1c1815' : '#231e1b';
    ctx.beginPath();
    ctx.moveTo(-22, 28 - easedFall * 10);
    ctx.lineTo(-20, -14);
    ctx.lineTo(-30, -16);
    ctx.lineTo(-24, -24);
    ctx.lineTo(24, -24);
    ctx.lineTo(30, -16);
    ctx.lineTo(20, -14);
    ctx.lineTo(22, 28 - easedFall * 10);
    ctx.closePath();
    ctx.fill();

    // 双角战兜头盔
    ctx.beginPath();
    ctx.arc(0, -24, 12.5, Math.PI, 0);
    ctx.lineTo(12.5, -15); ctx.lineTo(-12.5, -15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c49132';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-8, -28); ctx.quadraticCurveTo(-18, -38, -14, -45);
    ctx.moveTo(8, -28); ctx.quadraticCurveTo(18, -38, 14, -45);
    ctx.stroke();

    // 玄铁大太刀缓缓收垂入鞘（从斜举过渡到垂地支身）
    ctx.strokeStyle = '#181412';
    ctx.lineWidth = 5.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(24 - easedFall * 16, -26 + easedFall * 54);
    ctx.stroke();
    ctx.strokeStyle = '#e8dec8';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 0.30s 绝影斩落后的胸甲朱砂裂光
    if (age >= 0.30 && age < 1.25) {
      var crackA = clamp(1 - (age - 0.30) / 0.95, 0, 1);
      ctx.strokeStyle = 'rgba(220, 48, 34, ' + crackA.toFixed(2) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-24, -12); ctx.lineTo(24, 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 收刀与残墨大将「终焉一刀」演出
  function drawFinisher(ending) {
    if (!ending.last && ending.swapped) return;
    var hit = ending.hit;
    if (!hit) return;
    var age = ending.age;

    // ==================== 终折 Boss「终焉一刀」电影级四幕仪式 ====================
    if (ending.last) {
      // 1. 0.00s -> 1.55s：天地褪色为素白宣纸水墨残韵，随后迎晓阳渐渐回暖
      var washIn = clamp(age / 0.14, 0, 1);
      var washOut = 1 - clamp((age - 0.95) / 0.62, 0, 1);
      var washA = washIn * washOut * 0.62;
      if (washA > 0.01) {
        ctx.save();
        ctx.fillStyle = 'rgba(246, 240, 228, ' + washA.toFixed(3) + ')';
        ctx.fillRect(view.minX - 60, view.minY - 60, (view.maxX - view.minX) + 120, (view.maxY - view.minY) + 120);
        ctx.restore();
      }

      // 2. 0.30s -> 1.10s：一道极细再撕裂天地的朱砂刀线贯穿画面与大将身躯
      if (age >= 0.30 && age <= 1.20) {
        var cutAge = age - 0.30;
        var cutGrow = clamp(cutAge / 0.07, 0, 1);
        var cutFade = 1 - clamp((cutAge - 0.22) / 0.68, 0, 1);
        var cxB = state.bossDeathActor ? state.bossDeathActor.x : hit.x;
        var cyB = state.bossDeathActor ? state.bossDeathActor.y : hit.y;
        var spanB = 640 * (0.35 + 0.65 * cutGrow);
        var dxB = Math.cos(hit.angle) * spanB;
        var dyB = Math.sin(hit.angle) * spanB;
        ctx.save();
        ctx.globalAlpha = cutFade;
        // 焦墨裂空外缘
        drawTaperedBrushSlash(cxB - dxB, cyB - dyB, cxB + dxB, cyB + dyB, 16 * cutFade + 2, 'rgba(30, 24, 20, 0.92)', 0.06);
        drawDryBrushFilaments(cxB - dxB, cyB - dyB, cxB + dxB, cyB + dyB, 14 * cutFade + 1, 'rgba(30, 24, 20, 0.68)', 0.06);
        // 朱砂贯穿主刀线
        drawTaperedBrushSlash(cxB - dxB, cyB - dyB, cxB + dxB, cyB + dyB, 7.5 * cutFade + 1.5, '#d43324', 0.06);
        // 亮白炽热刀芯
        drawTaperedBrushSlash(cxB - dxB, cyB - dyB, cxB + dxB, cyB + dyB, 2.4 * cutFade + 0.6, '#fffdf5', 0.06);
        ctx.restore();
      }

      // 3. 1.52s -> 2.48s：「古 印 归 山」墨锋横幅 + 过冲重盖通关朱砂大印！
      if (age >= 1.52) {
        var bIn = clamp((age - 1.52) / 0.16, 0, 1);
        var bOut = clamp(state.transitionTimer / 0.22, 0, 1);
        var sealPop = easeOutBack((age - 1.62) / 0.20);
        ctx.save();
        ctx.translate(225, 310);
        ctx.globalAlpha = bIn * bOut;
        drawTaperedBrushSlash(-174 * bIn, 4, 174 * bIn, -4, 36, 'rgba(26, 20, 16, 0.94)', 0.10);
        drawDryBrushFilaments(-176 * bIn, 4, 176 * bIn, -4, 32, 'rgba(26, 20, 16, 0.70)', 0.10);
        ctx.textAlign = 'center';
        ctx.font = '900 25px "STSong","Songti SC","SimSun",serif';
        ctx.fillStyle = '#fff2d2';
        ctx.fillText('古  印  归  山', -20, 8);
        if (age >= 1.62) {
          ctx.translate(72, -6);
          ctx.rotate(-0.07);
          ctx.scale(sealPop, sealPop);
          ctx.fillStyle = '#b4261a';
          ctx.fillRect(-19, -19, 38, 38);
          ctx.strokeStyle = '#f5dfb2';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(-16, -16, 32, 32);
          ctx.font = '900 22px "STSong","Songti SC","SimSun",serif';
          ctx.fillStyle = '#fff6e4';
          ctx.fillText(state.finishRank, 0, 8);
        }
        ctx.restore();
      }
      return;
    }

    // ==================== 普通折通关收刀墨锋与盖印 ====================
    var t = Math.min(1, age / 0.36);
    var span = 238;
    var dx = Math.cos(hit.angle) * span, dy = Math.sin(hit.angle) * span;
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.86;
    drawTaperedBrushSlash(hit.x - dx, hit.y - dy, hit.x + dx, hit.y + dy, 11, '#1e1915', 0.14);
    drawTaperedBrushSlash(hit.x - dx, hit.y - dy, hit.x + dx, hit.y + dy, 5, '#ffe2a0', 0.14);
    ctx.restore();
    if (age < 0.10) return;
    var fade = clamp((age - 0.10) / 0.10, 0, 1) * clamp((0.46 - age) / 0.10, 0, 1);
    if (fade <= 0.01) return;
    var sPop = easeOutBack((age - 0.12) / 0.18);
    ctx.save();
    var cy = state.player.y < 340 ? 465 : 260;
    ctx.translate(225, cy);
    ctx.globalAlpha = fade;
    drawTaperedBrushSlash(-163, 4, 163, -5, 33, 'rgba(30,25,21,0.94)', 0.12);
    drawDryBrushFilaments(-166, 4, 166, -5, 31, 'rgba(26,21,18,0.72)', 0.12);
    ctx.textAlign = 'center';
    ctx.font = '900 23px "STSong","Songti SC","SimSun",serif';
    ctx.fillStyle = '#fff1ce';
    ctx.fillText(state.chapterDamaged ? '破 阵' : '无 伤 破 阵', -18, 7);
    ctx.translate(60, -8); ctx.rotate(-0.08); ctx.scale(sPop, sPop);
    ctx.fillStyle = '#b4261a'; ctx.fillRect(-16, -16, 32, 32);
    ctx.strokeStyle = '#f5dfb2'; ctx.lineWidth = 1.2; ctx.strokeRect(-13.5, -13.5, 27, 27);
    ctx.font = 'bold 20px "STSong","Songti SC","SimSun",serif'; ctx.fillStyle = '#fff6e4';
    ctx.fillText(state.finishRank, 0, 7);
    ctx.restore();
  }

  function wrapChineseLine(text, maxW) {
    var lines = [];
    var cur = '';
    for (var i = 0; i < text.length; i++) {
      var test = cur + text[i];
      if (ctx.measureText(test).width > maxW && cur.length > 0) {
        lines.push(cur);
        cur = text[i];
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  // 零打断非阻塞转场：「一刃劈幕 · 墨裂换景」（0.96s 舒缓斜劈滑裂，全程不锁操作、不遮 HUD！）
  function drawBladeSplitTransition() {
    var bc = state.bladeCut;
    if (!bc || !cutSnap.canvas) return;
    var age = bc.age;
    var dur = bc.dur || 0.96;
    var cw = canvas.width;
    var ch = canvas.height;
    var bladeT = clamp(age / 0.16, 0, 1);
    var splitT = clamp((age - 0.12) / (dur - 0.12), 0, 1);
    var easedSplit = 1 - Math.pow(1 - splitT, 2.2);
    var halfAlpha = 1 - clamp((splitT - 0.55) / 0.45, 0, 1);

    var ang = -0.40; // ~ -23°
    var dx = Math.cos(ang);
    var dy = Math.sin(ang);
    var nx = -dy;
    var ny = dx;
    var midX = cw * 0.5;
    var midY = ch * 0.5;
    var far = Math.hypot(cw, ch) * 1.15;
    var lx1 = midX - dx * far, ly1 = midY - dy * far;
    var lx2 = midX + dx * far, ly2 = midY + dy * far;

    var slideAlong = easedSplit * far * 0.22;
    var sepNormal = easedSplit * far * 0.48;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    if (halfAlpha > 0.01) {
      // 上半片（沿刀线向右上方疾速滑裂）
      ctx.save();
      ctx.globalAlpha = halfAlpha;
      ctx.translate(dx * slideAlong - nx * sepNormal, dy * slideAlong - ny * sepNormal);
      ctx.beginPath();
      ctx.moveTo(lx1, ly1);
      ctx.lineTo(lx2, ly2);
      ctx.lineTo(lx2 - nx * far, ly2 - ny * far);
      ctx.lineTo(lx1 - nx * far, ly1 - ny * far);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(cutSnap.canvas, 0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(26, 20, 16, 0.92)';
      ctx.lineWidth = 7 * view.dpr;
      ctx.beginPath(); ctx.moveTo(lx1, ly1); ctx.lineTo(lx2, ly2); ctx.stroke();
      ctx.strokeStyle = 'rgba(205, 52, 36, 0.88)';
      ctx.lineWidth = 2.2 * view.dpr;
      ctx.stroke();
      ctx.restore();

      // 下半片（沿刀线向左下方疾速滑裂）
      ctx.save();
      ctx.globalAlpha = halfAlpha;
      ctx.translate(-dx * slideAlong + nx * sepNormal, -dy * slideAlong + ny * sepNormal);
      ctx.beginPath();
      ctx.moveTo(lx1, ly1);
      ctx.lineTo(lx2, ly2);
      ctx.lineTo(lx2 + nx * far, ly2 + ny * far);
      ctx.lineTo(lx1 + nx * far, ly1 + ny * far);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(cutSnap.canvas, 0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(26, 20, 16, 0.92)';
      ctx.lineWidth = 7 * view.dpr;
      ctx.beginPath(); ctx.moveTo(lx1, ly1); ctx.lineTo(lx2, ly2); ctx.stroke();
      ctx.strokeStyle = 'rgba(232, 185, 84, 0.88)';
      ctx.lineWidth = 2.0 * view.dpr;
      ctx.stroke();
      ctx.restore();
    }

    // 炽白朱砂斜劈刀锋舒缓收敛
    if (age <= 0.44) {
      var slashFade = 1 - clamp((age - 0.12) / 0.32, 0, 1);
      var curX2 = lx1 + (lx2 - lx1) * bladeT;
      var curY2 = ly1 + (ly2 - ly1) * bladeT;
      ctx.save();
      ctx.globalAlpha = slashFade;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(204, 42, 28, 0.92)';
      ctx.lineWidth = (9 * slashFade + 2) * view.dpr;
      ctx.beginPath(); ctx.moveTo(lx1, ly1); ctx.lineTo(curX2, curY2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 250, 232, 0.98)';
      ctx.lineWidth = (3.4 * slashFade + 1) * view.dpr;
      ctx.beginPath(); ctx.moveTo(lx1, ly1); ctx.lineTo(curX2, curY2); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawPendingSpawns() {
    for (var i = 0; i < state.pendingSpawns.length; i++) {
      var sp = state.pendingSpawns[i];
      var prog = 1 - clamp(sp.timer / sp.maxTimer, 0, 1);
      ctx.save();
      ctx.strokeStyle = 'rgba(212, 56, 40, ' + (0.35 + prog * 0.65).toFixed(2) + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sp.def.x, sp.def.y, 34 * (1 - prog * 0.58), 0, Math.PI * 2);
      ctx.stroke();
      ctx.translate(sp.def.x, sp.def.y);
      ctx.globalAlpha = 0.2 + prog * 0.52;
      ctx.fillStyle = '#171d25';
      ctx.beginPath(); ctx.moveTo(-13, 16); ctx.lineTo(-6, -8); ctx.lineTo(6, -8); ctx.lineTo(13, 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = sp.def.type === 'assassin' || sp.def.type === 'umbrella' ? '#b02b1b' : '#171d25';
      ctx.beginPath(); ctx.moveTo(-19, -11); ctx.quadraticCurveTo(0, -24, 19, -11); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function drawSkyBlades() {
    for (var i = 0; i < state.skyBlades.length; i++) {
      var sb = state.skyBlades[i];
      ctx.save();
      if (!sb.struck) {
        var prog = 1 - sb.timer / sb.maxTimer;
        ctx.strokeStyle = 'rgba(212, 56, 40, ' + (0.25 + prog * 0.6).toFixed(2) + ')';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(sb.x, 80);
        ctx.lineTo(sb.x, 665);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = 'rgba(22, 26, 33, 0.86)';
        ctx.fillRect(sb.x - 10, 80, 20, 585);
        ctx.fillStyle = '#fff5e0';
        ctx.fillRect(sb.x - 3, 80, 6, 585);
      }
      ctx.restore();
    }
  }

  // 「三痕成阵」慢镜凝神实时准闭合预影（呼吸脉冲朱砂金丝三角 + 阵内敌兵红圈标锁 + 极简浮标「结阵！」）
  function drawTriSealPreview(triPrev) {
    if (!triPrev) return;
    var pulse = 0.5 + 0.5 * Math.sin(state.realTime * 11.5);
    var p1 = triPrev.p1;
    var p2 = triPrev.p2;
    var p3 = triPrev.p3;

    ctx.save();
    // 1. 呼吸脉冲半透朱砂结界底色
    ctx.fillStyle = 'rgba(196, 40, 28, ' + (0.11 + pulse * 0.09).toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    ctx.fill();

    // 2. 朱砂外框 + 流动金丝虚线内框
    ctx.strokeStyle = 'rgba(212, 52, 36, ' + (0.70 + pulse * 0.26).toFixed(2) + ')';
    ctx.lineWidth = 3.0 + pulse * 0.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 224, 126, ' + (0.82 + pulse * 0.18).toFixed(2) + ')';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([10, 6]);
    ctx.lineDashOffset = -state.realTime * 34;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;

    // 3. 三处三角阵眼金红锁点
    var verts = [p1, p2, p3];
    for (var v = 0; v < 3; v++) {
      ctx.fillStyle = '#ffe07d';
      ctx.strokeStyle = '#a62216';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(verts[v].x, verts[v].y, 4.4 + pulse * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 4. 阵内敌兵红圈标锁（高亮提示松手即刻封杀！）
    if (triPrev.enemies && triPrev.enemies.length > 0) {
      for (var ei = 0; ei < triPrev.enemies.length; ei++) {
        var en = triPrev.enemies[ei];
        if (!en || en.hp <= 0) continue;
        var lr = en.r + 10 + pulse * 3.2;
        ctx.strokeStyle = 'rgba(255, 246, 226, 0.88)';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.arc(en.x, en.y, lr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(228, 36, 26, ' + (0.84 + pulse * 0.16).toFixed(2) + ')';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(en.x, en.y, lr, 0, Math.PI * 2);
        ctx.stroke();
        // 四方十字准星微刻
        var tkIn = lr - 3.5;
        var tkOut = lr + 4.5;
        ctx.strokeStyle = '#ffe38a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(en.x - tkOut, en.y); ctx.lineTo(en.x - tkIn, en.y);
        ctx.moveTo(en.x + tkIn, en.y); ctx.lineTo(en.x + tkOut, en.y);
        ctx.moveTo(en.x, en.y - tkOut); ctx.lineTo(en.x, en.y - tkIn);
        ctx.moveTo(en.x, en.y + tkIn); ctx.lineTo(en.x, en.y + tkOut);
        ctx.stroke();
      }
    }

    // 5. 极简朱砂金边浮标「结阵！」
    var bx = clamp(triPrev.cx, 48, LOGICAL_W - 48);
    var by = clamp(triPrev.cy, 126, LOGICAL_H - 138);
    var sc = 0.96 + pulse * 0.08;
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(172, 26, 18, 0.94)';
    ctx.fillRect(-34, -13, 68, 25);
    ctx.strokeStyle = '#ffe38a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-32.5, -11.5, 65, 22);
    ctx.fillStyle = '#fff9ea';
    ctx.font = '900 13px "Kaiti SC", "STKaiti", "STSong", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('结阵！', 1, 0.5);
    ctx.restore();

    ctx.restore();
  }

  function drawAimTrajectory() {
    if (!state.pointerActive || (!state.dragMoved && !state.holdSlowMo) || !state.player) return;
    var p = state.player;

    ctx.save();
    // 原地长按进入凝神慢镜：亮起金色凝神环 + 轻提示「拖动瞄准」
    if (state.holdSlowMo && !state.dragMoved) {
      var holdFrac = clamp(p.focus, 0, 1);
      var holdLow = holdFrac <= 0.30 && state.surgeTime <= 0;
      ctx.strokeStyle = holdFrac <= 0.01 ? 'rgba(212, 56, 40, 0.58)' : 'rgba(30, 25, 21, 0.26)';
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 31, 0, Math.PI * 2);
      ctx.stroke();
      if (holdFrac > 0.01) {
        var hEnd = -Math.PI * 0.5 + Math.PI * 2 * holdFrac;
        ctx.strokeStyle = holdLow ? '#d43828' : '#e2a832';
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 31, -Math.PI * 0.5, hEnd);
        ctx.stroke();
        ctx.fillStyle = '#fff8e6';
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(hEnd) * 31, p.y + Math.sin(hEnd) * 31, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.font = '800 11px "STSong", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(246, 239, 224, 0.92)';
      var holdLabel = holdFrac <= 0.01 ? '凝神耗尽 · 实速' : (holdLow ? '凝神将尽 · 速出刀' : '凝神中 · 拖动出刀');
      ctx.strokeText(holdLabel, clamp(p.x, 56, LOGICAL_W - 56), p.y - 40);
      ctx.fillStyle = holdLow ? '#a62519' : '#8c5e18';
      ctx.fillText(holdLabel, clamp(p.x, 56, LOGICAL_W - 56), p.y - 40);
      ctx.restore();
      return;
    }
    // 回鞘取消态：拖回起点死区内清晰反馈，松手保留气力
    if (state.dragCanceled) {
      ctx.strokeStyle = 'rgba(103, 109, 117, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 29, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '800 12px "PingFang SC", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(246, 239, 224, 0.94)';
      ctx.strokeText('松手 · 回鞘取消', p.x, p.y - 42);
      ctx.fillStyle = '#3a424e';
      ctx.fillText('松手 · 回鞘取消', p.x, p.y - 42);
      ctx.restore();
      return;
    }

    // 校验锁敌目标实时存活且未切入红光杀招，杜绝残留锁定导致的瞄准线假警
    if (state.aimLockedTarget && state.aimLockedTarget.ref) {
      var lref = state.aimLockedTarget.ref;
      var stillValid = (state.enemies.indexOf(lref) !== -1 && lref.hp > 0 && !isRedLethalAttack(lref)) ||
        (state.projectiles.indexOf(lref) !== -1 && !lref.deflected) ||
        (state.props.indexOf(lref) !== -1 && lref.intact);
      if (!stillValid) state.aimLockedTarget = null;
    }

    var endPt = computeDashEndpoint(p, state.aimAngle, state.aimLockedTarget);
    var blockPrev = previewDashBlock(p.x, p.y, endPt.x, endPt.y, state.aimAngle);
    var drawEndX = blockPrev ? blockPrev.x : endPt.x;
    var drawEndY = blockPrev ? blockPrev.y : endPt.y;

    // 实时三痕准闭合预影：场上 >=2 条活跃回响剑痕且未冷却时，预测松手是否立成闭合三角阵！
    var triPrev = (!blockPrev && state.echoTrails.length >= 2 && state.triSealCooldown <= 0)
      ? findTriSealCandidate(p.x, p.y, drawEndX, drawEndY, null, hasCombatTargetAlongDash(p.x, p.y, drawEndX, drawEndY))
      : null;
    if (triPrev) {
      if (!state.triPreviewActive) {
        state.triPreviewActive = true;
        if (global.BladeAudio && typeof global.BladeAudio.playTriPreviewLock === 'function') {
          global.BladeAudio.playTriPreviewLock();
        }
      }
      drawTriSealPreview(triPrev);
    } else {
      state.triPreviewActive = false;
    }

    // 凝神慢镜精力底槽 + 动态金弧与流光端珠（按真实时间清晰回落，低余量朱红警示！）
    var fFrac = clamp(p.focus, 0, 1);
    var fLow = fFrac <= 0.30 && state.surgeTime <= 0;
    ctx.strokeStyle = fFrac <= 0.01 ? 'rgba(212, 56, 40, 0.58)' : 'rgba(22, 26, 33, 0.26)';
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 31, 0, Math.PI * 2);
    ctx.stroke();

    if (fFrac > 0.01) {
      var fEnd = -Math.PI * 0.5 + Math.PI * 2 * fFrac;
      ctx.strokeStyle = fLow ? '#d43828' : '#e2a832';
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 31, -Math.PI * 0.5, fEnd);
      ctx.stroke();
      ctx.fillStyle = '#fff8e6';
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(fEnd) * 31, p.y + Math.sin(fEnd) * 31, 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (fLow) {
        ctx.font = '800 10.5px "STSong", "Songti SC", serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(246, 239, 224, 0.92)';
        ctx.strokeText('凝神将尽', clamp(p.x, 50, LOGICAL_W - 50), p.y - 39);
        ctx.fillStyle = '#a62519';
        ctx.fillText('凝神将尽', clamp(p.x, 50, LOGICAL_W - 50), p.y - 39);
      }
    } else {
      ctx.font = '800 10.5px "PingFang SC", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(246, 239, 224, 0.92)';
      ctx.strokeText('凝神耗尽 · 实速', clamp(p.x, 50, LOGICAL_W - 50), p.y - 39);
      ctx.fillStyle = '#a62519';
      ctx.fillText('凝神耗尽 · 实速', clamp(p.x, 50, LOGICAL_W - 50), p.y - 39);
    }

    // 上层平台垂直下滑提示「落刃下台」（若即将触发三痕结阵，优先结阵绝不误切落台！）
    var rawDownAng = Math.atan2(state.dragCurrY - state.dragStartY, state.dragCurrX - state.dragStartX);
    if (!blockPrev && !triPrev && !state.aimLockedTarget && Math.sin(rawDownAng) > 0.72 && getStandingUpperPlatform(p) && !hasCombatTargetAlongDash(p.x, p.y, endPt.x, endPt.y)) {
      ctx.font = '800 11px "STSong", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(246, 239, 224, 0.94)';
      ctx.strokeText('松手 · 落刃下台', clamp(p.x, 56, LOGICAL_W - 56), p.y + 42);
      ctx.fillStyle = '#355e52';
      ctx.fillText('松手 · 落刃下台', clamp(p.x, 56, LOGICAL_W - 56), p.y + 42);
    }

    ctx.strokeStyle = blockPrev
      ? (blockPrev.isRedClash ? '#ff2a1f' : '#c97a16')
      : (triPrev ? '#e8a82e' : (state.aimLockedTarget ? '#d43828' : 'rgba(22, 26, 33, 0.72)'));
    ctx.lineWidth = blockPrev && blockPrev.isRedClash ? 3.2 : ((triPrev || state.aimLockedTarget) ? 3.2 : 2.4);
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(drawEndX, drawEndY);
    ctx.stroke();
    ctx.setLineDash([]);

    if (blockPrev) {
      // 红光突刺警告 / 撞盾截断点「✕」+ 反弹方向箭头
      ctx.strokeStyle = blockPrev.isRedClash ? '#ff2a1f' : '#d43828';
      ctx.lineWidth = blockPrev.isRedClash ? 3.6 : 3;
      ctx.beginPath();
      ctx.moveTo(drawEndX - 8, drawEndY - 8); ctx.lineTo(drawEndX + 8, drawEndY + 8);
      ctx.moveTo(drawEndX + 8, drawEndY - 8); ctx.lineTo(drawEndX - 8, drawEndY + 8);
      ctx.stroke();

      var rbX = drawEndX + Math.cos(blockPrev.reboundAngle) * 34;
      var rbY = drawEndY + Math.sin(blockPrev.reboundAngle) * 34;
      ctx.strokeStyle = blockPrev.isRedClash ? '#ff3b2f' : '#d69824';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(drawEndX, drawEndY);
      ctx.lineTo(rbX, rbY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.save();
      ctx.translate(rbX, rbY);
      ctx.rotate(blockPrev.reboundAngle);
      ctx.fillStyle = blockPrev.isRedClash ? '#ff3b2f' : '#d69824';
      ctx.beginPath();
      ctx.moveTo(7, 0); ctx.lineTo(-4, -4.5); ctx.lineTo(-4, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.font = '800 11px "PingFang SC", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(246, 239, 224, 0.92)';
      var blockText = blockPrev.isRedClash
        ? (isTouchPrimary ? '红光勿撞 · 轻点弹反' : '红光勿撞 · 空格弹反')
        : (blockPrev.enemy.type === 'boss' ? '弹箭 或 三痕封铠' : '绕背或纵斩');
      ctx.strokeText(blockText, clamp(drawEndX, 60, LOGICAL_W - 60), drawEndY - 14);
      ctx.fillStyle = '#a62519';
      ctx.fillText(blockText, clamp(drawEndX, 60, LOGICAL_W - 60), drawEndY - 14);
    } else {
      var ang = Math.atan2(drawEndY - p.y, drawEndX - p.x);
      ctx.save();
      ctx.translate(drawEndX, drawEndY);
      ctx.rotate(ang);
      ctx.fillStyle = state.aimLockedTarget ? '#d43828' : '#161a21';
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-5, -5.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (state.aimLockedTarget) {
      var lt = state.aimLockedTarget;
      ctx.strokeStyle = blockPrev ? '#d69824' : '#d43828';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(lt.x, lt.y, 25 + Math.sin(state.realTime * 16) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      // 锁敌目标为无破绽的持伞铁傀时，在其护盾正面勾勒清晰琥珀盾弧，一眼区分正面防劈与绕背破伞侧！
      if (lt.ref && lt.ref.type === 'umbrella' && lt.ref.shieldIntact && !(lt.ref.flawTimer > 0)) {
        var f = lt.ref.facing;
        ctx.strokeStyle = 'rgba(232, 174, 58, 0.90)';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(lt.x, lt.y, 33, f > 0 ? -0.95 : Math.PI - 0.95, f > 0 ? 0.95 : Math.PI + 0.95);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 连斩阶梯气场层（画在实体与置顶预警层之下：50 连金色剑气，80 连墨莲环绕）
  function drawComboAuraLayer(isInvert) {
    var p = state.player;
    if (!p || isInvert || state.comboTier < 50) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    // 50+ 连斩：柔和旋绕金色剑气双弧
    var r50 = 30 + Math.sin(state.realTime * 10) * 2.5;
    drawCalligraphicArc(r50, state.realTime * 3.8, Math.PI * 0.95, 2.4, 'rgba(218, 166, 56, 0.42)', 1.7);
    drawCalligraphicArc(r50 + 5, -state.realTime * 2.9 + Math.PI, Math.PI * 0.85, 1.8, 'rgba(191, 47, 34, 0.34)', 3.1);

    // 80+ 连斩：五瓣半透明墨金莲瓣环绕护身（低透明度绝不遮挡敌方红光！）
    if (state.comboTier >= 80) {
      ctx.rotate(state.realTime * 1.45);
      for (var lp = 0; lp < 5; lp++) {
        ctx.rotate((Math.PI * 2) / 5);
        ctx.fillStyle = lp % 2 === 0 ? 'rgba(30, 25, 21, 0.26)' : 'rgba(191, 47, 34, 0.28)';
        ctx.beginPath();
        ctx.moveTo(0, -24);
        ctx.quadraticCurveTo(6.5, -34, 0, -45);
        ctx.quadraticCurveTo(-6.5, -34, 0, -24);
        ctx.fill();
        ctx.strokeStyle = 'rgba(224, 178, 78, 0.42)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 百斩封神 · 万剑归鞘虚刃与书法横印
  function drawSheathBladesEffect() {
    if (state.sheathBlades.length > 0) {
      ctx.save();
      for (var i = 0; i < state.sheathBlades.length; i++) {
        var sb = state.sheathBlades[i];
        var prog = 1 - clamp(sb.life / sb.maxLife, 0, 1);
        var fade = clamp(sb.life / sb.maxLife, 0, 1);
        var curX = sb.x1 + (sb.x2 - sb.x1) * Math.min(1, prog * 1.45);
        var curY = sb.y1 + (sb.y2 - sb.y1) * Math.min(1, prog * 1.45);
        var tailX = sb.x1 + (sb.x2 - sb.x1) * Math.max(0, prog * 1.45 - 0.55);
        var tailY = sb.y1 + (sb.y2 - sb.y1) * Math.max(0, prog * 1.45 - 0.55);
        drawTaperedBrushSlash(tailX, tailY, curX, curY, 4.6 * fade, sb.gold ? 'rgba(240, 190, 79, ' + (fade * 0.85).toFixed(2) + ')' : 'rgba(30, 25, 21, ' + (fade * 0.82).toFixed(2) + ')', 0.08);
        drawTaperedBrushSlash(tailX, tailY, curX, curY, 1.6 * fade, 'rgba(255, 250, 232, ' + fade.toFixed(2) + ')', 0.08);
      }
      ctx.restore();
    }
    if (state.combo100BannerTimer > 0) {
      var bt = state.combo100BannerTimer;
      var alpha = clamp((1.75 - bt) / 0.14, 0, 1) * clamp(bt / 0.28, 0, 1);
      ctx.save();
      ctx.translate(LOGICAL_W * 0.5, 194);
      ctx.globalAlpha = alpha;
      drawTaperedBrushSlash(-154, 2, 154, -3, 25, 'rgba(26, 20, 16, 0.90)', 0.08);
      ctx.fillStyle = '#fce5a8';
      ctx.font = '900 18.5px "STSong", "Songti SC", "SimSun", serif';
      ctx.textAlign = 'center';
      ctx.fillText('百 斩 封 神 · 万 剑 归 鞘', 0, 6);
      ctx.restore();
    }
  }

  // 无尽特殊天象氛围层（使用预烘焙精灵，0 逐帧渐变分配）
  function drawEndlessWeatherOverlay(bx, by, bw, bh) {
    if (state.runType !== 'endless' || state.mode !== 'playing') return;
    if (state.endlessWeather === 'thunder') {
      ctx.fillStyle = 'rgba(24, 34, 48, 0.14)';
      ctx.fillRect(bx, by, bw, bh);
    } else if (state.endlessWeather === 'bloodwind' && fxSprites.bloodwindVig) {
      ctx.drawImage(fxSprites.bloodwindVig, bx, by, bw, bh);
    } else if (state.endlessWeather === 'surge' && state.surgeTime > 0 && fxSprites.surgeVig) {
      ctx.drawImage(fxSprites.surgeVig, bx, by, bw, bh);
    }
  }

  function drawAfterimages() {
    var redEcho = state.comboTier >= 30;
    for (var i = 0; i < state.afterimages.length; i++) {
      var af = state.afterimages[i];
      var alpha = Math.max(0, af.life / af.maxLife) * (redEcho ? 0.36 : 0.28);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(af.x, af.y);
      if (redEcho) {
        // 30+ 连斩：朱砂残影金边轮廓，疾闪如绯色流星！
        ctx.fillStyle = 'rgba(191, 47, 34, 0.85)';
        ctx.beginPath();
        ctx.ellipse(0, 2, 16, 19, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(240, 190, 79, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      drawSwordsmanSprite(0, 0, af.facing, 1.18, 0.84, false, false, 'dash');
      ctx.restore();
    }
  }

  function drawSlashArcs() {
    var tier = state.comboTier || 0;
    var crowdDim = state.enemies.length >= 5 ? 0.82 : 1.0;
    var theme = getSealBladeTheme();
    var hasCustomSeal = state.activeSeals && state.activeSeals.length > 0;
    for (var i = 0; i < state.slashArcs.length; i++) {
      var s = state.slashArcs[i];
      var ratio = Math.max(0, s.life / s.maxLife);
      ctx.save();
      ctx.globalAlpha = crowdDim;
      var boostW = (!s.isEcho && tier >= 10) ? 1.18 : 1.0;
      var baseW = s.width * boostW * (0.28 + 0.72 * ratio);
      var bow = s.isEcho ? -0.22 : 0.24;
      // 外层渐收焦墨/墨印主锋（择印后即刻呈现对应色相/质感蜕变！）
      var outerCol = s.isEcho
        ? 'rgba(214, 152, 36, ' + (ratio * 0.84).toFixed(2) + ')'
        : (hasCustomSeal ? rgbaArr(theme.outer, ratio * 0.88)
          : (tier >= 50 ? 'rgba(194, 138, 28, ' + (ratio * 0.86).toFixed(2) + ')' : 'rgba(26, 22, 18, ' + (ratio * 0.86).toFixed(2) + ')'));
      drawTaperedBrushSlash(s.x1, s.y1, s.x2, s.y2, baseW * 0.80, outerCol, bow);
      // 干笔飞白断续毛刷丝
      drawDryBrushFilaments(
        s.x1, s.y1, s.x2, s.y2, baseW * 0.68,
        s.isEcho ? rgbaArr(theme.echo, ratio * 0.70)
          : (hasCustomSeal ? rgbaArr(theme.filament, ratio * 0.78)
            : (tier >= 30 ? 'rgba(191, 47, 34, ' + (ratio * 0.72).toFixed(2) + ')' : 'rgba(26, 22, 18, ' + (ratio * 0.62).toFixed(2) + ')')),
        bow
      );
      // 中层朱砂/墨印流光锋芒
      drawTaperedBrushSlash(
        s.x1, s.y1, s.x2, s.y2, baseW * 0.42,
        s.isEcho ? 'rgba(255, 230, 140, ' + (ratio * 0.92).toFixed(2) + ')'
          : (hasCustomSeal ? rgbaArr(theme.mid, ratio * 0.94)
            : (tier >= 50 ? 'rgba(255, 230, 140, ' + (ratio * 0.92).toFixed(2) + ')' : 'rgba(212, 56, 40, ' + (ratio * 0.92).toFixed(2) + ')')),
        bow
      );
      // 惊雷青电（惊蛰印）专属电弧锯齿细闪
      if (!s.isEcho && hasCustomSeal && theme.fx === 'lightning' && ratio > 0.28) {
        var dxL = s.x2 - s.x1;
        var dyL = s.y2 - s.y1;
        var lenL = Math.hypot(dxL, dyL);
        if (lenL > 28) {
          var nxL = -dyL / lenL;
          var nyL = dxL / lenL;
          ctx.strokeStyle = 'rgba(182, 255, 250, ' + (ratio * 0.90).toFixed(2) + ')';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(s.x1, s.y1);
          for (var seg = 1; seg <= 4; seg++) {
            var f = seg / 5;
            var zig = (seg % 2 === 0 ? 1 : -1) * (6 + ratio * 5);
            ctx.lineTo(s.x1 + dxL * f + nxL * zig, s.y1 + dyL * f + nyL * zig);
          }
          ctx.lineTo(s.x2, s.y2);
          ctx.stroke();
        }
      }
      // 最内层亮白飞白刀芯
      drawTaperedBrushSlash(
        s.x1, s.y1, s.x2, s.y2, Math.max(2.0, Math.min(3.2, baseW * 0.22)),
        rgbaArr(theme.core, ratio * 0.96),
        bow
      );
      ctx.restore();
    }
  }

  function drawPlayer(isInvert) {
    var p = state.player;
    if (!p) return;

    // 双层随速度甩动毛笔朱红飘带（主幅浓朱 + 内芯金红流光）
    if (p.sashPoints.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var i = 0; i < p.sashPoints.length - 1; i++) {
        var frac = 1 - i / (p.sashPoints.length - 1);
        ctx.strokeStyle = isInvert ? '#ff5240' : '#c82d20';
        ctx.lineWidth = Math.max(1.2, 6.2 * frac);
        ctx.globalAlpha = 0.32 + 0.68 * frac;
        ctx.beginPath();
        ctx.moveTo(p.sashPoints[i].x, p.sashPoints[i].y);
        ctx.lineTo(p.sashPoints[i + 1].x, p.sashPoints[i + 1].y);
        ctx.stroke();
        if (i < 8) {
          ctx.strokeStyle = isInvert ? '#fff3d2' : '#f28b50';
          ctx.lineWidth = Math.max(0.7, 2.0 * frac);
          ctx.globalAlpha = 0.45 * frac;
          ctx.beginPath();
          ctx.moveTo(p.sashPoints[i].x, p.sashPoints[i].y - 0.6);
          ctx.lineTo(p.sashPoints[i + 1].x, p.sashPoints[i + 1].y - 0.6);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 圆斩水墨笔触环 + 完美弹反 110ms 金白闪锋
    if (p.parryTimer > 0) {
      var pr = p.parryTimer / 0.18;
      ctx.save();
      ctx.translate(p.x, p.y);
      drawCalligraphicArc(66 * (1.12 - pr * 0.22), -state.realTime * 14, Math.PI * 1.65, 6.5 * pr + 2, 'rgba(214, 152, 36, ' + (0.4 + pr * 0.6).toFixed(2) + ')', 2.1);
      drawCalligraphicArc(58 * (1.12 - pr * 0.22), -state.realTime * 14 + 0.4, Math.PI * 1.2, 2.5 * pr + 1, 'rgba(255, 250, 232, ' + (0.45 + pr * 0.55).toFixed(2) + ')', 4.3);
      ctx.restore();
    }
    if (p.perfectParryFlash > 0) {
      var pf = p.perfectParryFlash / 0.11;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.strokeStyle = 'rgba(255, 250, 224, ' + (0.85 * pf).toFixed(2) + ')';
      ctx.lineWidth = 3.2;
      var cr = 42 + (1 - pf) * 32;
      ctx.beginPath();
      ctx.moveTo(-cr, 0); ctx.lineTo(cr, 0);
      ctx.moveTo(0, -cr * 0.72); ctx.lineTo(0, cr * 0.72);
      ctx.stroke();
      ctx.restore();
    }

    var pose = 'idle';
    if (p.dashAnim) pose = 'dash';
    else if (p.parryTimer > 0) pose = 'parry';
    else if (state.pointerActive && (state.dragMoved || state.holdSlowMo) && !state.dragCanceled) pose = 'aim';

    ctx.save();
    ctx.translate(p.x, p.y);
    // 落地墨韵接触影（增强脚踏实地的实体重心感）
    if (p.grounded && !isInvert) {
      ctx.fillStyle = 'rgba(22, 26, 33, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 16, 15, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // 高连斩（>=3 连）周身升腾朱金剑意流气
    if (state.combo >= 3 && !isInvert) {
      ctx.strokeStyle = 'rgba(214, 152, 36, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 26 + Math.sin(state.realTime * 14) * 2.5, state.realTime * 4, state.realTime * 4 + Math.PI * 1.1);
      ctx.stroke();
    }
    // 入场/恢复墨盾光环（柔墨青金双弧护身，零每帧渐变）
    if (p.spawnShieldTimer > 0 && !isInvert) {
      var shFade = clamp(p.spawnShieldTimer / 0.35, 0, 1);
      ctx.save();
      ctx.globalAlpha = shFade;
      ctx.fillStyle = 'rgba(53, 94, 82, 0.14)';
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.fill();
      drawCalligraphicArc(28, state.realTime * 2.4, Math.PI * 1.15, 2.8, 'rgba(53, 94, 82, 0.68)', 0.7);
      drawCalligraphicArc(31, -state.realTime * 2.0 + Math.PI, Math.PI * 0.95, 1.9, 'rgba(218, 174, 78, 0.74)', 2.4);
      ctx.restore();
    }
    if (p.invulnTimer > 0 && p.spawnShieldTimer <= 0 && Math.floor(state.realTime * 18) % 2 === 0 && !p.dashAnim) {
      ctx.globalAlpha = 0.52;
    }
    drawSwordsmanSprite(0, 0, p.facing, p.scaleX, p.scaleY, p.hurtFlash > 0 || isInvert, true, pose);

    // 拔刀出鞘残光（冲刺收刀 280ms 内，刀锋拖曳冷白/墨印专属色相残光弧！）
    if (p.bladeFlashTimer > 0 && !isInvert) {
      var bf = clamp(p.bladeFlashTimer / 0.28, 0, 1);
      var bfTheme = getSealBladeTheme();
      ctx.save();
      ctx.scale(p.facing, 1);
      ctx.globalAlpha = bf * 0.88;
      ctx.strokeStyle = bfTheme.flash || '#d43828';
      ctx.lineWidth = 4.2 * bf;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(8, 2);
      ctx.quadraticCurveTo(22, -6, 36, -12);
      ctx.stroke();
      ctx.strokeStyle = '#fffdf5';
      ctx.lineWidth = 2.0 * bf;
      ctx.beginPath();
      ctx.moveTo(10, 1.5);
      ctx.quadraticCurveTo(22, -6.5, 36, -12);
      ctx.stroke();
      ctx.restore();
    }

    // 凝神蓄势锁敌时刀镡金星微闪
    if (pose === 'aim' && state.aimLockedTarget) {
      var gx = p.facing * 9;
      var gy = 4;
      var gr = 6 + Math.sin(state.realTime * 24) * 2.5;
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx - gr, gy); ctx.lineTo(gx + gr, gy);
      ctx.moveTo(gx, gy - gr); ctx.lineTo(gx, gy + gr);
      ctx.stroke();
    }

    // 凝神慢镜随身微槽（非瞄准且未满时贴合斗笠上方轻显，眼神不离人物即可掌握慢镜余量）
    if (p.focus < 0.99 && !(state.pointerActive && (state.dragMoved || state.holdSlowMo))) {
      var mw = 26;
      var mx = -mw * 0.5;
      var my = -33;
      ctx.fillStyle = 'rgba(22, 26, 33, 0.24)';
      ctx.fillRect(mx, my, mw, 3.4);
      if (p.focus > 0.01) {
        ctx.fillStyle = p.focus < 0.25 ? '#d43828' : '#e0a229';
        ctx.fillRect(mx, my, mw * clamp(p.focus, 0, 1), 3.4);
      }
      ctx.strokeStyle = 'rgba(255, 248, 235, 0.85)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(mx - 0.4, my - 0.4, mw + 0.8, 4.2);
    }
    ctx.restore();
  }

  // 国画水墨剑客（支持 静立 / 居合蓄势 / 极速出刀 / 圆斩弹反 四姿态 + 飘动分叉衣摆 + 编竹斗笠 + 微弧唐横刀）
  function drawSwordsmanSprite(x, y, facing, sx, sy, flashWhite, withBlade, pose) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing * sx, sy);

    var isAim = pose === 'aim';
    var isDash = pose === 'dash';
    var isParry = pose === 'parry';
    var wind = Math.sin(state.realTime * 6.5) * 3.2;

    if (isAim) {
      // 拔刀居合压低重心预备姿态
      ctx.translate(0, 4.5);
      ctx.rotate(0.18);
    } else if (isDash) {
      ctx.rotate(0.28);
    } else if (isParry) {
      ctx.rotate(-0.12);
    }

    var ink = flashWhite ? '#ffffff' : '#161a21';
    var cloak = flashWhite ? '#f3e8d6' : '#232934';

    // 后摆迎风写意披风（6~10px 动态分叉墨边）
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.quadraticCurveTo(-18 - (isDash ? 8 : 0), 2, -23 - (isDash ? 7 : 0), 14 + wind * 0.6);
    ctx.quadraticCurveTo(-15, 11 + wind * 0.3, -12, 17);
    ctx.quadraticCurveTo(-7, 13, -3, 16);
    ctx.closePath();
    ctx.fill();

    // 劲装身躯与分叉下摆
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(-11, 16);
    ctx.quadraticCurveTo(-10, 2, -7, -8);
    ctx.lineTo(7, -8);
    ctx.quadraticCurveTo(10, 3, 13, 16);
    ctx.lineTo(5, 14);
    ctx.lineTo(1, 17);
    ctx.lineTo(-4, 14);
    ctx.closePath();
    ctx.fill();

    // 肩部玄布短披肩
    ctx.fillStyle = flashWhite ? '#ffffff' : '#2b313d';
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.quadraticCurveTo(0, -11, 11, -5);
    ctx.lineTo(9, 1);
    ctx.quadraticCurveTo(0, -2, -10, 1);
    ctx.closePath();
    ctx.fill();

    // 朱砂腰带 + 垂结
    ctx.fillStyle = '#d43828';
    ctx.beginPath();
    ctx.moveTo(-8, 2);
    ctx.lineTo(9, 1);
    ctx.lineTo(8, 5.5);
    ctx.lineTo(-8, 6);
    ctx.closePath();
    ctx.fill();

    // 斜挎刀鞘
    ctx.strokeStyle = flashWhite ? '#d43828' : '#403127';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-16, 11);
    ctx.lineTo(7, 3);
    ctx.stroke();

    // 编竹斗笠（顶结 + 弧笠檐 + 竹篾纹理 + 金边 + 朱红笠绳）
    ctx.fillStyle = flashWhite ? '#ffffff' : '#2a231c';
    ctx.beginPath();
    ctx.moveTo(-24, -5);
    ctx.quadraticCurveTo(0, -27, 24, -5);
    ctx.quadraticCurveTo(0, -1.5, -24, -5);
    ctx.closePath();
    ctx.fill();

    // 斗笠顶结与辐射竹篾筋
    ctx.strokeStyle = flashWhite ? '#d43828' : 'rgba(214, 152, 36, 0.55)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.lineTo(-13, -5);
    ctx.moveTo(0, -16); ctx.lineTo(0, -4);
    ctx.moveTo(0, -16); ctx.lineTo(13, -5);
    ctx.stroke();

    ctx.strokeStyle = '#d69824';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-24, -5);
    ctx.quadraticCurveTo(0, -1.5, 24, -5);
    ctx.stroke();

    ctx.fillStyle = '#d43828';
    ctx.beginPath();
    ctx.arc(0, -16.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // 微弧唐横刀（随姿态变化：蓄势压鞘 / 拔刀斜举 / 冲刺平斩）
    if (withBlade) {
      ctx.save();
      if (isAim) {
        // 拔刀居合预备：左手按鞘、右手蓄劲按柄，鞘口鲤口迸发脉冲寒芒！
        ctx.strokeStyle = '#1b2029';
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.moveTo(4, 4.5);
        ctx.quadraticCurveTo(12, 2.5, 18, -0.5);
        ctx.stroke();
        ctx.strokeStyle = '#fffdf5';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(5, 4);
        ctx.quadraticCurveTo(12.5, 2, 18.5, -0.8);
        ctx.stroke();
        // 鲤口出鞘星芒
        var glintR = 4.5 + Math.sin(state.realTime * 22) * 2.0;
        ctx.strokeStyle = '#fff5cf';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(8 - glintR, 3); ctx.lineTo(8 + glintR, 3);
        ctx.moveTo(8, 3 - glintR * 0.8); ctx.lineTo(8, 3 + glintR * 0.8);
        ctx.stroke();
      } else {
        var bx = isDash ? 32 : (isParry ? 28 : 28);
        var by = isDash ? -2 : (isParry ? -14 : -9);
        // 暗墨刀背描边
        ctx.strokeStyle = '#1b2029';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(5, 3);
        ctx.quadraticCurveTo(16, (3 + by) * 0.5 - 2.5, bx, by);
        ctx.stroke();
        // 寒铁亮刃
        ctx.strokeStyle = '#fbf6ea';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(6, 2.5);
        ctx.quadraticCurveTo(16, (3 + by) * 0.5 - 3, bx, by);
        ctx.stroke();
      }
      // 黄铜刀镡 + 朱红刀穗
      ctx.strokeStyle = '#d69824';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(4, -0.5);
      ctx.lineTo(7, 6.5);
      ctx.stroke();
      ctx.strokeStyle = '#d43828';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(3, 5);
      ctx.quadraticCurveTo(-2, 10, -5, 13 + wind * 0.4);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawEnemies(isInvert) {
    for (var i = state.enemies.length - 1; i >= 0; i--) {
      var en = state.enemies[i];
      if (!en) continue;
      ctx.save();
      ctx.translate(en.x, en.y);
      ctx.scale(en.facing * en.scaleX, en.scaleY);

      var fill = (en.hurtFlash > 0 || isInvert) ? '#ffffff' : '#1b2029';
      var capeWave = Math.sin(state.realTime * 5.2 + en.id * 10) * 5;
      if (en.type === 'boss') {
        // ==================== 残墨大将 · 终极墨铠战将重绘 ====================
        // 1. 翻涌破损残墨披风（多层有机波浪残摆）
        ctx.fillStyle = (en.hurtFlash > 0 || isInvert) ? 'rgba(255,255,255,0.85)' : 'rgba(22, 26, 34, 0.84)';
        ctx.beginPath();
        ctx.moveTo(-18, -16);
        ctx.quadraticCurveTo(-42, 4 + capeWave * 0.5, -44, 34 + capeWave);
        ctx.lineTo(-32, 28 + capeWave * 0.6);
        ctx.lineTo(-26, 38 - capeWave * 0.5);
        ctx.lineTo(-14, 30);
        ctx.lineTo(14, 30);
        ctx.lineTo(24, 37 + capeWave * 0.4);
        ctx.lineTo(34, 24 - capeWave * 0.4);
        ctx.quadraticCurveTo(30, -2, 18, -16);
        ctx.closePath();
        ctx.fill();

        // 2. 宽肩重铠身躯 + 锯齿破损双肩甲
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(-22, 28);
        ctx.lineTo(-20, -14);
        ctx.lineTo(-32, -16);
        ctx.lineTo(-26, -25);
        ctx.lineTo(-12, -22);
        ctx.lineTo(12, -22);
        ctx.lineTo(26, -25);
        ctx.lineTo(32, -16);
        ctx.lineTo(20, -14);
        ctx.lineTo(22, 28);
        ctx.closePath();
        ctx.fill();

        // 胸甲朱砂战纹、肩甲青铜镶金边与升腾墨焰流气
        ctx.strokeStyle = '#d69824';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-30, -16); ctx.lineTo(-25, -24); ctx.lineTo(-13, -21);
        ctx.moveTo(30, -16); ctx.lineTo(25, -24); ctx.lineTo(13, -21);
        ctx.stroke();
        ctx.strokeStyle = en.stunTimer > 0 ? '#8fa1b3' : '#d43828';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-12, -8); ctx.lineTo(0, 2); ctx.lineTo(12, -8);
        ctx.moveTo(-14, 8); ctx.lineTo(14, 8);
        ctx.stroke();
        // 胸前赤色朱砂战印
        if (en.stunTimer <= 0) {
          ctx.fillStyle = '#d43828';
          ctx.fillRect(-3.5, -3, 7, 7);
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 1.0;
          ctx.strokeRect(-3.5, -3, 7, 7);
        }

        // 3. 双角战兜头盔 + 烈焰朱砂战翎
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(0, -24, 13, Math.PI, 0);
        ctx.lineTo(13, -15);
        ctx.lineTo(-13, -15);
        ctx.closePath();
        ctx.fill();
        // 弯曲青铜双角
        ctx.strokeStyle = '#d69824';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-9, -28); ctx.quadraticCurveTo(-20, -39, -15, -47);
        ctx.moveTo(9, -28); ctx.quadraticCurveTo(20, -39, 15, -47);
        ctx.stroke();
        // 飘扬赤缨战翎
        ctx.strokeStyle = '#d43828';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(0, -35);
        ctx.quadraticCurveTo(-10, -48, -22, -44 + capeWave * 0.6);
        ctx.stroke();

        // 4. 玄铁大太刀（蓄力时高举过顶，常态斜负）
        ctx.save();
        var raiseBlade = (en.aiState === 'iaido_windup' || en.aiState === 'volley_windup' || en.aiState === 'rain_windup');
        ctx.strokeStyle = '#14171d';
        ctx.lineWidth = 6.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (raiseBlade) {
          ctx.moveTo(12, -6);
          ctx.quadraticCurveTo(28, -28, 38, -46);
        } else {
          ctx.moveTo(-24, 14);
          ctx.quadraticCurveTo(6, -6, 36, -24);
        }
        ctx.stroke();
        ctx.strokeStyle = raiseBlade ? '#ff5240' : '#f3ead8';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();

        // 5. 护体分层墨铠符环（随剩余层数呈现裂口缺口！）
        if (en.shieldIntact) {
          var segCount = 6;
          var intactSegs = en.armorHits >= en.maxArmorHits ? segCount : Math.max(3, segCount - 2);
          for (var sg = 0; sg < intactSegs; sg++) {
            var a0 = state.realTime * 1.4 + (sg / segCount) * Math.PI * 2;
            drawCalligraphicArc(44, a0, (Math.PI * 2 / segCount) * 0.72, 4.2, sg % 2 === 0 ? 'rgba(214, 152, 36, 0.88)' : 'rgba(212, 56, 40, 0.75)', sg);
          }
          for (var ah = 0; ah < en.armorHits; ah++) {
            var aAng = -state.realTime * 2.2 + ah * Math.PI;
            ctx.fillStyle = '#ffd166';
            ctx.strokeStyle = '#a62519';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(Math.cos(aAng) * 44, Math.sin(aAng) * 44, 5.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          // 二阶/三阶双层墨铠：若隐若现暗金三角封阵纹，暗示「三痕成阵」可一击全碎墨铠！
          if (en.bossPhase >= 2) {
            var triPulse = 0.5 + 0.5 * Math.sin(state.realTime * 4.8);
            var trR = 64 + triPulse * 4;
            ctx.save();
            ctx.rotate(state.realTime * 0.35);
            ctx.strokeStyle = 'rgba(232, 185, 84, ' + (0.28 + triPulse * 0.24).toFixed(2) + ')';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([7, 6]);
            ctx.beginPath();
            for (var tv = 0; tv < 3; tv++) {
              var ta = -Math.PI * 0.5 + tv * (Math.PI * 2 / 3);
              var tx = Math.cos(ta) * trR;
              var ty = Math.sin(ta) * trR;
              if (tv === 0) ctx.moveTo(tx, ty);
              else ctx.lineTo(tx, ty);
            }
            ctx.closePath();
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }
        }
        // 猩红双目裂隙
        ctx.fillStyle = en.stunTimer > 0 ? '#8fa1b3' : '#ff3b2f';
        ctx.fillRect(3, -23, 8, 3.2);
      } else {
        // ==================== 五类小兵国画剪影重绘（含悬空道袍墨符咒师） ====================
        var isWinding = (en.aiState === 'windup' || en.aiState === 'aim' || en.aiState === 'lunge' || en.aiState === 'cast');
        if (en.aiState === 'lunge') ctx.rotate(0.22);
        else if (en.aiState === 'windup') ctx.rotate(-0.14);

        if (en.type === 'sorcerer') {
          // 墨符咒师：悬空玄青宽袖道袍 + 金簪道冠 + 三枚绕身朱砂灵符
          var robeSway = Math.sin(state.realTime * 4.6 + en.id * 7) * 3.5;
          ctx.fillStyle = (en.hurtFlash > 0 || isInvert) ? '#ffffff' : '#1b2330';
          ctx.beginPath();
          ctx.moveTo(-9, -6);
          ctx.lineTo(9, -6);
          ctx.quadraticCurveTo(15, 6, 17 + robeSway * 0.4, 20);
          ctx.lineTo(7, 16 + robeSway * 0.3);
          ctx.lineTo(0, 22 - robeSway * 0.2);
          ctx.lineTo(-8, 16 + robeSway * 0.2);
          ctx.lineTo(-17 + robeSway * 0.5, 20);
          ctx.quadraticCurveTo(-14, 5, -9, -6);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = (en.hurtFlash > 0 || isInvert) ? '#d43828' : 'rgba(246, 236, 214, 0.78)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-7, -5); ctx.lineTo(1, 5); ctx.lineTo(7, -5);
          ctx.stroke();
          ctx.fillStyle = '#c82d20';
          ctx.fillRect(-8, 4, 16, 3.2);
          ctx.fillStyle = (en.hurtFlash > 0 || isInvert) ? '#ffffff' : '#253142';
          ctx.beginPath();
          ctx.moveTo(6, -4);
          ctx.quadraticCurveTo(18, -2, 16, 9);
          ctx.lineTo(8, 5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.arc(0, -11, 7.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(-4.5, -24, 9, 8);
          ctx.strokeStyle = '#e8b954';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(-10, -20.5); ctx.lineTo(10, -20.5);
          ctx.stroke();
          var orbSpin = state.realTime * (en.aiState === 'cast' ? 6.5 : 2.5) + en.id * 4;
          var orbRad = en.aiState === 'cast' ? 19 : 24;
          for (var tf = 0; tf < 3; tf++) {
            var ta = orbSpin + (tf * Math.PI * 2) / 3;
            var tx = Math.cos(ta) * orbRad;
            var ty = Math.sin(ta) * (orbRad * 0.56) - 2;
            ctx.save();
            ctx.translate(tx, ty);
            ctx.rotate(Math.sin(ta) * 0.35);
            ctx.fillStyle = en.aiState === 'cast' ? '#ff4632' : '#d43828';
            ctx.strokeStyle = '#f8e2a4';
            ctx.lineWidth = 0.9;
            ctx.fillRect(-3.5, -6, 7, 12);
            ctx.strokeRect(-3.5, -6, 7, 12);
            ctx.restore();
          }
          ctx.fillStyle = en.aiState === 'cast' ? '#ff4030' : '#f2c968';
          ctx.beginPath();
          ctx.arc(3.8, -11, 2.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 统一有笔意的武者身躯与动态衣摆（告别对称保龄球瓶！）
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(-14, 18);
          ctx.quadraticCurveTo(-12, 4, -8, -5);
          ctx.lineTo(8, -5);
          ctx.quadraticCurveTo(11, 5, 13, 18);
          ctx.lineTo(5, 15);
          ctx.lineTo(0, 18);
          ctx.lineTo(-6, 15);
          ctx.closePath();
          ctx.fill();

          // 头颅
          ctx.beginPath();
          ctx.arc(0, -10, 8.5, 0, Math.PI * 2);
          ctx.fill();
        }

        if (en.type === 'footman') {
          // 步卒：铁檐阵笠 + 顶部冷银斗笠高光 + 朱红领巾 + 锐利寒铁长刀
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(-20, -13);
          ctx.quadraticCurveTo(0, -26.5, 20, -13);
          ctx.quadraticCurveTo(0, -9.5, -20, -13);
          ctx.closePath();
          ctx.fill();
          // 斗笠顶面冷白/琥珀边沿高光，暗墨背景下极强辨识度
          ctx.strokeStyle = 'rgba(255, 245, 220, 0.72)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-17, -14.5);
          ctx.quadraticCurveTo(0, -25, 17, -14.5);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(214, 152, 36, 0.72)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(-20, -13);
          ctx.quadraticCurveTo(0, -9.5, 20, -13);
          ctx.stroke();
          // 铁肩甲 + 朱红脖巾
          ctx.fillStyle = (en.hurtFlash > 0 || isInvert) ? '#ffffff' : '#2c333f';
          ctx.fillRect(-11, -5, 22, 5);
          ctx.fillStyle = '#b4261a';
          ctx.fillRect(-7, -6.5, 14, 2.4);
          // 弧形腰刀（强化刃背反光）
          var bx2 = en.aiState === 'windup' ? 22 : 26;
          var by2 = en.aiState === 'windup' ? -18 : -7;
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#141820';
          ctx.lineWidth = 4.6;
          ctx.beginPath();
          ctx.moveTo(4, 3);
          ctx.quadraticCurveTo(15, (3 + by2) * 0.5 - 3, bx2, by2);
          ctx.stroke();
          ctx.strokeStyle = en.aiState === 'windup' ? '#ff3b2f' : '#fffdf4';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        } else if (en.type === 'archer') {
          // 机弩手：青黛斗篷兜帽（顶缘亮青白描边）+ 耀金铜背反曲弓 + 朱羽劲箭
          ctx.fillStyle = (en.hurtFlash > 0 || isInvert) ? '#ffffff' : '#25313d';
          ctx.beginPath();
          ctx.moveTo(-12, -12);
          ctx.quadraticCurveTo(-2, -24.5, 10, -14);
          ctx.lineTo(-16, 7);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(180, 218, 204, 0.68)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(-11, -12);
          ctx.quadraticCurveTo(-2, -23.5, 9, -14);
          ctx.stroke();
          var pull = en.aiState === 'aim' ? (1 - clamp(en.telegraphTimer / 0.85, 0, 1)) * 7 : 1;
          // 弓弦
          ctx.strokeStyle = 'rgba(255, 248, 232, 0.90)';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(10, -17);
          ctx.lineTo(6 - pull, -2);
          ctx.lineTo(10, 13);
          ctx.stroke();
          // 反曲金铜弓臂 + 亮金高光
          ctx.strokeStyle = '#c88c24';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(10, -17);
          ctx.quadraticCurveTo(23, -2, 10, 13);
          ctx.stroke();
          ctx.strokeStyle = '#ffebb3';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(11, -15);
          ctx.quadraticCurveTo(21.5, -2, 11, 11);
          ctx.stroke();
          // 搭弦羽箭（白金箭杆 + 朱红尾羽）
          ctx.strokeStyle = en.aiState === 'aim' ? '#ff4433' : '#fff7e0';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(6 - pull, -2);
          ctx.lineTo(25 - pull * 0.4, -2);
          ctx.stroke();
          ctx.fillStyle = '#d43828';
          ctx.beginPath();
          ctx.moveTo(6 - pull, -2);
          ctx.lineTo(2 - pull, -5);
          ctx.lineTo(2 - pull, 1);
          ctx.closePath();
          ctx.fill();
        } else if (en.type === 'umbrella') {
          // 红伞铁傀：铁甲傀儡肩甲 + 7 根辐射竹骨朱砂油纸伞 + 金珠伞顶！
          ctx.fillStyle = (en.hurtFlash > 0 || isInvert) ? '#ffffff' : '#2c333f';
          ctx.beginPath();
          ctx.moveTo(-13, -6); ctx.lineTo(11, -6); ctx.lineTo(9, 2); ctx.lineTo(-12, 2);
          ctx.closePath();
          ctx.fill();
          // 傀儡赤冠
          ctx.fillStyle = '#9c2519';
          ctx.fillRect(-9, -20, 18, 4);
          if (en.shieldIntact) {
            // 木伞柄
            ctx.strokeStyle = '#3b2b22';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(-2, 2); ctx.lineTo(16, 0);
            ctx.stroke();
            // 油纸红伞面（略呈穹弧形）
            ctx.fillStyle = '#cc3224';
            ctx.beginPath();
            ctx.moveTo(11, -21);
            ctx.quadraticCurveTo(32, -13, 33, 0);
            ctx.quadraticCurveTo(32, 13, 11, 21);
            ctx.quadraticCurveTo(15, 0, 11, -21);
            ctx.closePath();
            ctx.fill();
            // 7 根清晰辐射竹骨（伞骨！）
            ctx.strokeStyle = 'rgba(255, 240, 212, 0.72)';
            ctx.lineWidth = 1.1;
            var ribYs = [-19, -13, -6.5, 0, 6.5, 13, 19];
            for (var rb = 0; rb < ribYs.length; rb++) {
              ctx.beginPath();
              ctx.moveTo(31, 0);
              ctx.quadraticCurveTo(22, ribYs[rb] * 0.65, 12, ribYs[rb]);
              ctx.stroke();
            }
            // 伞缘暗红滚边 + 伞顶黄铜金珠
            ctx.strokeStyle = '#6c1610';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(11, -21);
            ctx.quadraticCurveTo(15, 0, 11, 21);
            ctx.stroke();
            ctx.fillStyle = '#e8b954';
            ctx.beginPath();
            ctx.arc(33, 0, 3.0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // 破伞后残铁短刃
            ctx.strokeStyle = '#262d36';
            ctx.lineWidth = 3.6;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(6, 4); ctx.lineTo(19, -5);
            ctx.stroke();
            ctx.strokeStyle = '#f2e8d5';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
        } else if (en.type === 'assassin') {
          // 影刃刺客：翻卷墨鸦斗篷 + 赤色面巾 + 反手双月弯刀
          ctx.fillStyle = '#14171d';
          ctx.beginPath();
          ctx.moveTo(-6, -12);
          ctx.quadraticCurveTo(-22, -4, -24, 15 + capeWave * 0.5);
          ctx.lineTo(-10, 12);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#d43828';
          ctx.beginPath();
          ctx.moveTo(-17, -15);
          ctx.quadraticCurveTo(0, -27, 17, -15);
          ctx.closePath();
          ctx.fill();
          // 双月弯刀
          ctx.strokeStyle = '#f7f2e6';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(6, 3); ctx.quadraticCurveTo(17, 1, 21, -7);
          ctx.moveTo(-5, 6); ctx.quadraticCurveTo(-15, 9, -19, 2);
          ctx.stroke();
        }

        if (en.type !== 'sorcerer') {
          ctx.fillStyle = isWinding ? '#ff3b2f' : '#e8b954';
          ctx.beginPath();
          ctx.arc(4.5, -10.5, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // 精英怪（红伞铁傀 / 影刃刺客）多格血珠清晰提示
        if (en.maxHp > 1 && !en.isDrillArcher) {
          ctx.scale(en.facing, 1);
          for (var hpI = 0; hpI < en.maxHp; hpI++) {
            var hx = (hpI - (en.maxHp - 1) * 0.5) * 8;
            ctx.fillStyle = hpI < en.hp ? '#d43828' : 'rgba(22, 26, 33, 0.25)';
            ctx.beginPath();
            ctx.arc(hx, -28, 2.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      ctx.restore();

      // 居合「破绽」旋转朱砂圆印 + 正向石刻「破」字小印（不受 facing 镜像影响，Boss 与杂兵通用）
      if (en.flawTimer > 0) {
        ctx.save();
        ctx.translate(en.x, en.y);
        var flawR = en.r + 13 + Math.sin(state.realTime * 11) * 1.8;
        ctx.save();
        ctx.rotate(state.realTime * 2.6);
        ctx.strokeStyle = 'rgba(212, 56, 40, 0.92)';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([12, 6, 4, 6]);
        ctx.beginPath();
        ctx.arc(0, -2, flawR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(232, 185, 84, 0.82)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, -2, flawR - 4.5, 0.3, Math.PI * 1.55);
        ctx.stroke();
        ctx.restore();

        var stampX = en.r + 9;
        var stampY = -en.r - 11;
        ctx.fillStyle = '#b4261a';
        ctx.strokeStyle = '#fbf3e4';
        ctx.lineWidth = 1.4;
        ctx.fillRect(stampX - 8, stampY - 8, 16, 16);
        ctx.strokeRect(stampX - 8, stampY - 8, 16, 16);
        ctx.fillStyle = '#fbf3e4';
        ctx.font = '700 10.5px "STSong", "Songti SC", "KaiTi", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('破', stampX, stampY + 0.5);
        ctx.restore();
      }
    }
  }

  // ==================== 「一刀两断」斜切错位残躯 + 锋锐斩击光痕 ====================
  function drawSlicedHalfSilhouette(sc, isFlash) {
    var fill = isFlash ? '#fffdf6' : '#181c24';
    ctx.scale(sc.facing, 1);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(-14, 18);
    ctx.quadraticCurveTo(-12, 4, -8, -5);
    ctx.lineTo(8, -5);
    ctx.quadraticCurveTo(11, 5, 13, 18);
    ctx.lineTo(5, 15);
    ctx.lineTo(0, 18);
    ctx.lineTo(-6, 15);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -10, 8.5, 0, Math.PI * 2);
    ctx.fill();
    if (sc.type === 'footman') {
      ctx.beginPath();
      ctx.moveTo(-20, -13);
      ctx.quadraticCurveTo(0, -26.5, 20, -13);
      ctx.quadraticCurveTo(0, -9.5, -20, -13);
      ctx.closePath();
      ctx.fill();
    } else if (sc.type === 'archer') {
      ctx.beginPath();
      ctx.moveTo(-12, -12);
      ctx.quadraticCurveTo(-2, -24.5, 10, -14);
      ctx.lineTo(-16, 7);
      ctx.closePath();
      ctx.fill();
    } else if (sc.type === 'assassin') {
      ctx.fillStyle = isFlash ? '#fff5dc' : '#b82c20';
      ctx.beginPath();
      ctx.moveTo(-17, -15);
      ctx.quadraticCurveTo(0, -27, 17, -15);
      ctx.closePath();
      ctx.fill();
    } else if (sc.type === 'umbrella') {
      ctx.fillStyle = isFlash ? '#fff5dc' : '#9c2519';
      ctx.fillRect(-9, -20, 18, 4);
    } else if (sc.type === 'sorcerer') {
      ctx.fillRect(-4.5, -24, 9, 8);
      ctx.fillStyle = isFlash ? '#fff5dc' : '#c82d20';
      ctx.fillRect(-8, 4, 16, 3.2);
    }
  }

  function drawSlicedCorpses(isInvert) {
    if (!state.slicedCorpses || !state.slicedCorpses.length) return;
    for (var i = 0; i < state.slicedCorpses.length; i++) {
      var sc = state.slicedCorpses[i];
      var t = clamp(sc.age / sc.dur, 0, 1);
      var isFlash = sc.age < 0.085 || isInvert;
      // 0..85ms 瞬时闪白凝滞，随后沿真实斩击切线错位滑开并化墨散落
      var slideT = clamp((sc.age - 0.065) / (sc.dur - 0.065), 0, 1);
      var easedSlide = 1 - Math.pow(1 - slideT, 2.2);
      var fade = 1 - clamp((t - 0.42) / 0.58, 0, 1);
      if (fade <= 0.01) continue;

      var slideAlong = easedSlide * 19;
      var sepNormal = easedSlide * 12;
      var dropY = easedSlide * easedSlide * 22;
      var dx = Math.cos(sc.angle);
      var dy = Math.sin(sc.angle);
      var nx = -dy;
      var ny = dx;

      for (var half = 0; half < 2; half++) {
        var dir = half === 0 ? -1 : 1;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(
          sc.x + dx * slideAlong * (-dir) + nx * sepNormal * dir,
          sc.y + dy * slideAlong * (-dir) + ny * sepNormal * dir + (half === 1 ? dropY : dropY * 0.45)
        );
        ctx.rotate(sc.angle);
        ctx.beginPath();
        if (half === 0) ctx.rect(-46, -46, 92, 46);
        else ctx.rect(-46, 0, 92, 46);
        ctx.clip();
        ctx.rotate(-sc.angle + dir * easedSlide * 0.24 * sc.spinDir);
        drawSlicedHalfSilhouette(sc, isFlash);
        ctx.restore();
      }

      // 断口处炽亮朱白切线闪光（强化「一刀两断」视觉快感）
      if (sc.age < 0.26) {
        var seamA = 1 - sc.age / 0.26;
        ctx.save();
        ctx.translate(sc.x, sc.y);
        ctx.rotate(sc.angle);
        ctx.globalAlpha = seamA;
        ctx.strokeStyle = '#d43828';
        ctx.lineWidth = 4.2 * seamA;
        ctx.beginPath();
        ctx.moveTo(-26, 0); ctx.lineTo(26, 0);
        ctx.stroke();
        ctx.strokeStyle = '#fffdf5';
        ctx.lineWidth = 1.8 * seamA;
        ctx.beginPath();
        ctx.moveTo(-24, 0); ctx.lineTo(24, 0);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawCutGlints() {
    if (!state.cutGlints || !state.cutGlints.length) return;
    for (var i = 0; i < state.cutGlints.length; i++) {
      var cg = state.cutGlints[i];
      var a = clamp(cg.life / cg.maxLife, 0, 1);
      var len = cg.len * (0.55 + 0.45 * (1 - a));
      ctx.save();
      ctx.translate(cg.x, cg.y);
      ctx.rotate(cg.angle);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fffdf5';
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.quadraticCurveTo(0, -3.6 * a, len, 0);
      ctx.quadraticCurveTo(0, 3.6 * a, -len, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawProjectiles() {
    for (var i = 0; i < state.projectiles.length; i++) {
      var pr = state.projectiles[i];
      var ang = Math.atan2(pr.vy, pr.vx);
      if (pr.isTalisman) {
        // 墨符咒师追踪朱砂墨符弹（弹反后化为耀金诛邪符彗星！）
        ctx.save();
        ctx.translate(pr.x, pr.y);
        var pulseT = 0.88 + 0.16 * Math.sin(state.realTime * 18);
        ctx.save();
        ctx.rotate(ang);
        ctx.strokeStyle = pr.deflected ? 'rgba(255, 214, 102, 0.88)' : 'rgba(200, 42, 28, 0.72)';
        ctx.lineWidth = pr.deflected ? 7.5 : 5.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-28, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate(pr.rot || 0);
        ctx.strokeStyle = pr.deflected ? '#ffe894' : 'rgba(28, 22, 18, 0.82)';
        ctx.lineWidth = 2.0;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 14 * pulseT, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = pr.deflected ? '#f4c048' : '#c82d20';
        ctx.strokeStyle = '#fff5dc';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-7.5, -10.5, 15, 21);
        ctx.strokeRect(-7.5, -10.5, 15, 21);
        ctx.restore();

        ctx.fillStyle = pr.deflected ? '#2b1608' : '#fff7e4';
        ctx.font = '900 10.5px "Kaiti SC", "STKaiti", "STSong", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('符', 0, 0.5);
        ctx.restore();
        continue;
      }

      var isGolden = !!(pr.deflected || pr.isGold || pr.isCoachArrow || pr.isDrillArrow);
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);

      ctx.strokeStyle = isGolden
        ? (fxSprites.arrowGoldGrad || 'rgba(214, 152, 36, 0.95)')
        : (fxSprites.arrowRedGrad || 'rgba(212, 56, 40, 0.95)');
      ctx.lineWidth = pr.deflected ? 6 : 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-32, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();

      ctx.fillStyle = '#fff9eb';
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-2, -4.5);
      ctx.lineTo(-2, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // 方向性水墨水滴与飞溅粒子（告别呆板圆点！）
  function drawParticles() {
    for (var i = 0; i < state.particles.length; i++) {
      var pt = state.particles[i];
      var a = clamp(pt.life / pt.maxLife, 0, 1);
      var r = pt.size * (0.35 + 0.65 * a) + 0.4;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      if (pt.streak) {
        var sp = Math.hypot(pt.vx, pt.vy);
        var ang = Math.atan2(pt.vy, pt.vx);
        var stretch = clamp(1 + sp / 150, 1.2, 3.2);
        ctx.translate(pt.x, pt.y);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(r * stretch, 0);
        ctx.quadraticCurveTo(0, -r * 0.85, -r * stretch * 0.7, 0);
        ctx.quadraticCurveTo(0, r * 0.85, r * stretch, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 独立置顶致命预警层：永远绘制在刀光、墨莲、粒子与得分飘字之上，混战一眼识破杀招！
  function drawTopThreatLayer() {
    if (state.mode !== 'playing') return;
    for (var i = 0; i < state.enemies.length; i++) {
      var en = state.enemies[i];
      ctx.save();
      ctx.translate(en.x, en.y);
      if (en.type === 'archer' && en.aiState === 'aim') {
        var txA = Math.cos(en.aimAngle) * 320;
        var tyA = Math.sin(en.aimAngle) * 320;
        ctx.setLineDash([7, 5]);
        ctx.strokeStyle = 'rgba(24, 20, 16, 0.82)';
        ctx.lineWidth = en.telegraphTimer < 0.22 ? 4.2 : 3.2;
        ctx.beginPath();
        ctx.moveTo(0, -4); ctx.lineTo(txA, -4 + tyA);
        ctx.stroke();
        ctx.strokeStyle = en.telegraphTimer < 0.22 ? '#ffe484' : 'rgba(246, 213, 122, 0.96)';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(0, -4); ctx.lineTo(txA, -4 + tyA);
        ctx.stroke();
        ctx.setLineDash([]);
        var gxA = Math.cos(en.aimAngle) * 20;
        var gyA = -4 + Math.sin(en.aimAngle) * 20;
        ctx.fillStyle = '#ffe484';
        ctx.beginPath();
        ctx.moveTo(gxA, gyA - 5); ctx.lineTo(gxA + 5, gyA); ctx.lineTo(gxA, gyA + 5); ctx.lineTo(gxA - 5, gyA);
        ctx.closePath();
        ctx.fill();
      } else if ((en.type === 'footman' || en.type === 'umbrella') && en.aiState === 'windup') {
        var urg = 1 - clamp(en.telegraphTimer / 0.55, 0, 1);
        // 外层宣纸白描边衬底，在任何黑墨刀光上都极其清晰！
        ctx.strokeStyle = 'rgba(255, 248, 232, 0.85)';
        ctx.lineWidth = 4.6 + urg * 1.4;
        ctx.beginPath();
        ctx.arc(en.facing * 6, 0, 26 + (1 - urg) * 8, en.facing > 0 ? -0.9 : Math.PI - 0.9, en.facing > 0 ? 0.9 : Math.PI + 0.9);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(235, 38, 28, ' + (0.65 + urg * 0.35).toFixed(2) + ')';
        ctx.lineWidth = 2.8 + urg * 1.5;
        ctx.beginPath();
        ctx.arc(en.facing * 6, 0, 26 + (1 - urg) * 8, en.facing > 0 ? -0.9 : Math.PI - 0.9, en.facing > 0 ? 0.9 : Math.PI + 0.9);
        ctx.stroke();
        var gx = en.facing * 20;
        var gy = -12;
        var sr = 6 + urg * 6.5;
        ctx.strokeStyle = '#ff2a1f';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(gx - sr, gy); ctx.lineTo(gx + sr, gy);
        ctx.moveTo(gx, gy - sr); ctx.lineTo(gx, gy + sr);
        ctx.stroke();
      } else if (en.type === 'assassin' && en.aiState === 'windup') {
        var bxRel = en.blinkTargetX - en.x;
        var byRel = en.blinkTargetY - en.y;
        var aMax = en.telegraphMax || 0.44;
        var aFrac = clamp(en.telegraphTimer / aMax, 0, 1);
        var inParryWin = en.telegraphTimer <= ASSASSIN_PARRY_WINDOW;
        ctx.strokeStyle = 'rgba(255, 245, 224, 0.85)';
        ctx.lineWidth = inParryWin ? 4.8 : 3.6;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(bxRel, byRel);
        ctx.stroke();
        ctx.strokeStyle = inParryWin ? 'rgba(255, 42, 31, 0.98)' : 'rgba(218, 56, 42, 0.78)';
        ctx.lineWidth = inParryWin ? 2.6 : 1.9;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(bxRel, byRel);
        ctx.stroke();
        ctx.setLineDash([]);
        // 收窄预判外环：随 telegraphTimer 线性收缩至落点圈，进入有效弹反窗即亮起朱金双环与十字芒！
        var shrinkR = 18 + aFrac * 26;
        ctx.strokeStyle = inParryWin ? 'rgba(255, 224, 130, 0.95)' : 'rgba(235, 58, 44, 0.65)';
        ctx.lineWidth = inParryWin ? 2.4 : 1.6;
        ctx.beginPath();
        ctx.arc(bxRel, byRel, shrinkR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = inParryWin ? 'rgba(255, 36, 26, 0.98)' : 'rgba(220, 48, 36, 0.86)';
        ctx.lineWidth = inParryWin ? 2.8 : 2.0;
        ctx.beginPath();
        ctx.arc(bxRel, byRel, 18, 0, Math.PI * 2);
        ctx.stroke();
        if (inParryWin) {
          var glR = 7 + Math.sin(state.realTime * 34) * 2;
          ctx.strokeStyle = '#ffe699';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(bxRel - glR, byRel); ctx.lineTo(bxRel + glR, byRel);
          ctx.moveTo(bxRel, byRel - glR); ctx.lineTo(bxRel, byRel + glR);
          ctx.stroke();
        }
      } else if (en.type === 'sorcerer' && en.aiState === 'cast') {
        var cProg = 1 - clamp(en.telegraphTimer / (en.telegraphMax || 0.68), 0, 1);
        var fxC = en.facing * 20;
        var fyC = -4;
        ctx.save();
        ctx.translate(fxC, fyC);
        ctx.rotate(state.realTime * 6.5);
        ctx.strokeStyle = 'rgba(255, 244, 214, 0.85)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, 18 - cProg * 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ff3b2f';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, 18 - cProg * 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (en.type === 'boss' && en.aiState === 'volley_windup') {
        ctx.strokeStyle = 'rgba(214, 152, 36, 0.88)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, 44 + (1 - en.telegraphTimer) * 18, 0, Math.PI * 2);
        ctx.stroke();
      } else if (en.type === 'boss' && en.aiState === 'iaido_windup') {
        ctx.strokeStyle = 'rgba(255, 245, 224, 0.78)';
        ctx.lineWidth = 6.2;
        ctx.setLineDash([9, 5]);
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(en.dashTargetX - en.x, en.dashTargetY - en.y);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(235, 38, 28, 0.96)';
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(en.dashTargetX - en.x, en.dashTargetY - en.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (isRedLethalAttack(en)) {
        var lr = en.r + 9 + Math.sin(state.realTime * 36) * 2.5;
        ctx.strokeStyle = 'rgba(255, 248, 232, 0.90)';
        ctx.lineWidth = 5.4;
        ctx.beginPath();
        ctx.arc(0, 0, lr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 34, 24, 0.98)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, lr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 240, 200, 0.96)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(en.facing * 8, 0, en.r + 4, en.facing > 0 ? -0.95 : Math.PI - 0.95, en.facing > 0 ? 0.95 : Math.PI + 0.95);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawFloatingTexts(onlySeal) {
    for (var i = 0; i < state.floatingTexts.length; i++) {
      var ft = state.floatingTexts[i];
      if (!!ft.isSeal !== !!onlySeal) continue;
      var a = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.save();
      if (ft.isSeal) {
        var fadeIn = clamp((ft.maxLife - ft.life) / 0.16, 0, 1);
        var fadeOut = a > 0.35 ? 1 : a / 0.35;
        ctx.globalAlpha = fadeIn * fadeOut;
        var padW = ft.half + 10;
        var pillH = 30;
        var py = ft.y - 19;
        var g = ctx.createLinearGradient(ft.x - padW, py, ft.x + padW, py);
        g.addColorStop(0, 'rgba(248, 241, 226, 0)');
        g.addColorStop(0.16, 'rgba(248, 241, 226, 0.92)');
        g.addColorStop(0.84, 'rgba(248, 241, 226, 0.92)');
        g.addColorStop(1, 'rgba(248, 241, 226, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(ft.x - padW, py, padW * 2, pillH);
        ctx.strokeStyle = 'rgba(180, 38, 26, 0.58)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(ft.x - padW * 0.72, py + 1);
        ctx.lineTo(ft.x + padW * 0.72, py + 1);
        ctx.moveTo(ft.x - padW * 0.72, py + pillH - 1);
        ctx.lineTo(ft.x + padW * 0.72, py + pillH - 1);
        ctx.stroke();
        ctx.font = '900 ' + Math.round(16 * ft.scale) + 'px "STSong", "Songti SC", "PingFang SC", serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = 'rgba(252, 247, 236, 0.96)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      } else {
        ctx.globalAlpha = Math.min(ft.minor ? 0.72 : 1.0, a * 1.55);
        ctx.font = (ft.minor ? '700 ' : '900 ') + Math.round(16 * ft.scale) + 'px "STSong", "Songti SC", "PingFang SC", serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = ft.minor ? 2.2 : 3;
        ctx.strokeStyle = 'rgba(246, 239, 224, 0.88)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.restore();
    }
  }

  function drawRainAndLeaves() {
    var ch = global.BladeLevels.CHAPTERS[state.chapterIndex] || global.BladeLevels.CHAPTERS[0];
    var bossStorm = state.bossPhaseSky > 0.2 ? (0.14 * state.bossPhaseSky) : 0;
    var rainAlpha = state.mode === 'title' ? 0.14 : Math.min(0.40, ch.palette.rain * 0.34 + bossStorm);
    var rainSlant = 0.18 + (state.bossPhaseSky > 0.2 ? 0.10 * state.bossPhaseSky : 0);
    ctx.save();
    // 雨丝单一 beginPath/stroke 批量合批（1 次 Draw Call）
    ctx.strokeStyle = state.bossPhaseSky > 0.45
      ? ('rgba(44, 24, 26, ' + rainAlpha.toFixed(2) + ')')
      : ('rgba(38, 50, 62, ' + rainAlpha.toFixed(2) + ')');
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (var r = 0; r < state.rainDrops.length; r++) {
      var d = state.rainDrops[r];
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.len * rainSlant, d.y + d.len);
    }
    ctx.stroke();

    // 飘落竹叶单一 beginPath/fill 批量合批（消除 18~24 次逐叶 save/restore/fill Draw Call）
    ctx.fillStyle = 'rgba(34, 48, 42, 0.48)';
    ctx.beginPath();
    for (var l = 0; l < state.leaves.length; l++) {
      var lf = state.leaves[l];
      var c = Math.cos(lf.rot);
      var sn = Math.sin(lf.rot);
      var s = lf.size;
      var sx = s * c;
      var sy = s * sn;
      var wx = s * 0.35 * sn;
      var wy = s * 0.35 * c;
      ctx.moveTo(lf.x - sx, lf.y - sy);
      ctx.quadraticCurveTo(lf.x + wx, lf.y - wy, lf.x + sx, lf.y + sy);
      ctx.quadraticCurveTo(lf.x - wx, lf.y + wy, lf.x - sx, lf.y - sy);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  // 极轻前景微风摇曳竹梢（仅 3 枝角落前景竹影，< 0.12ms 逐帧开销，找回水墨生机且零遮挡核心战场）
  function drawForegroundBambooTips(bx, by, bw, bh) {
    var windBoost = (state.runType === 'endless' && (state.endlessWeather === 'bloodwind' || state.endlessWeather === 'thunder')) ? 1.85 : 1.0;
    var t = state.realTime * (1.35 * windBoost);
    var leftEdge = Math.min(-6, view.minX + 4);
    var rightEdge = Math.max(LOGICAL_W + 6, view.maxX - 4);
    var topEdge = Math.max(by, view.minY - 8);
    var botEdge = Math.min(by + bh, view.maxY + 8);
    var branches = [
      { ox: leftEdge - 14, oy: topEdge + 54, dir: 1, len: 74, phase: 0.4, scale: 1.0 },
      { ox: rightEdge + 14, oy: topEdge + 92, dir: -1, len: 68, phase: 2.3, scale: 0.94 },
      { ox: leftEdge - 12, oy: botEdge - 132, dir: 1, len: 58, phase: 4.1, scale: 0.86 }
    ];
    ctx.save();
    for (var i = 0; i < branches.length; i++) {
      var br = branches[i];
      var sway = Math.sin(t + br.phase) * 0.065 * windBoost;
      ctx.save();
      ctx.translate(br.ox, br.oy);
      ctx.rotate(sway);
      ctx.strokeStyle = 'rgba(22, 31, 30, 0.24)';
      ctx.lineWidth = 2.0 * br.scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(br.dir * br.len * 0.52, -10 * br.scale, br.dir * br.len, 8 * br.scale);
      ctx.stroke();

      ctx.fillStyle = 'rgba(24, 34, 32, 0.25)';
      var nodes = [
        { x: br.dir * br.len * 0.54, y: -3 * br.scale, a: br.dir * 0.48, l: 26 * br.scale },
        { x: br.dir * br.len * 0.82, y: 3 * br.scale, a: br.dir * 0.14, l: 30 * br.scale },
        { x: br.dir * br.len * 0.96, y: 7 * br.scale, a: br.dir * 0.72, l: 22 * br.scale }
      ];
      for (var n = 0; n < nodes.length; n++) {
        var nd = nodes[n];
        ctx.save();
        ctx.translate(nd.x, nd.y);
        ctx.rotate(nd.a + sway * 1.4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(br.dir * nd.l * 0.38, -3.6 * br.scale, br.dir * nd.l, 0.8);
        ctx.quadraticCurveTo(br.dir * nd.l * 0.42, 3.2 * br.scale, 0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // ==================== 输入绑定（等比逆变换 + 回鞘取消 + 轻点弹反） ====================
  function clientToLogical(clientX, clientY) {
    if (!view.rect || view.rect.width < 1) syncCanvasMetrics();
    var px = (clientX - view.rect.left) * view.dpr;
    var py = (clientY - view.rect.top) * view.dpr;
    return {
      x: (px - view.ox) / view.scale,
      y: (py - view.oy) / view.scale
    };
  }

  // 阻断移动端 iOS/Android 下拉刷新、橡皮筋滚动及长按菜单对划斩的劫持
  canvas.addEventListener('touchstart', function (e) {
    if (state.mode === 'playing') e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', function (e) {
    if (state.mode === 'playing') e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('contextmenu', function (e) {
    e.preventDefault();
  });
  canvas.addEventListener('dragstart', function (e) {
    e.preventDefault();
  });
  canvas.addEventListener('selectstart', function (e) {
    if (state.mode === 'playing') e.preventDefault();
  });

  function updateDragFromClient(clientX, clientY) {
    var pt = clientToLogical(clientX, clientY);
    state.dragCurrX = pt.x;
    state.dragCurrY = pt.y;
    return refreshAim();
  }

  function refreshAim() {
    var dx = state.dragCurrX - state.dragStartX;
    var dy = state.dragCurrY - state.dragStartY;
    var dist = Math.hypot(dx, dy);
    if (dist > state.dragMaxDist) state.dragMaxDist = dist;
    if (!state.dragEntered && dist >= 11) {
      state.dragEntered = true;
      state.dragMoved = true;
    }
    if (state.dragEntered) {
      // 真滞回判定：仅当先明显拉出 (>=42px) 再刻意收回起点 (<=20px) 才进入回鞘取消，彻底根治短促大拇指轻划被误吞！
      if (state.dragMaxDist >= 42 && dist <= 20) {
        state.dragCanceled = true;
        state.aimLockedTarget = null;
      } else {
        state.dragCanceled = false;
        if (dist >= 6) {
          var raw = Math.atan2(dy, dx);
          state.aimAngle = computeAssistedAngle(raw);
        }
      }
    }
    return dist;
  }

  function resetPointerState() {
    var wasDrag = state.dragMoved || state.holdSlowMo;
    state.pointerActive = false;
    state.pointerId = null;
    state.pointerDownAt = 0;
    state.dragMaxDist = 0;
    state.dragEntered = false;
    state.dragMoved = false;
    state.dragCanceled = false;
    state.holdSlowMo = false;
    state.slowMoHoldReal = 0;
    state.focusWarnedThisPress = false;
    state.aimLockedTarget = null;
    state.triPreviewActive = false;
    if (wasDrag) state.lastDragEndMs = performance.now();
    if (ui.hudBar) ui.hudBar.classList.remove('dragging');
    if (ui.drillPanel) ui.drillPanel.classList.remove('dragging');
    global.BladeAudio.setSlowMo(false);
  }

  function triggerTitleOmenEasterEgg(cutX, cutY) {
    state.titleSwipe.omenTriggered = true;
    state.titleSwipe.bladePulse = 0.48;
    var cx = LOGICAL_W * 0.5;
    var cy = 338;
    state.titleOmen = { age: 0, dur: 2.15, x: cx, y: cy };
    // 18 片金色竹叶自圆相四周环散飞舞
    for (var i = 0; i < 18; i++) {
      var ang = (i / 18) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      var spd = 95 + Math.random() * 115;
      var startR = 32 + Math.random() * 26;
      state.titleGoldenLeaves.push({
        x: cx + Math.cos(ang) * startR,
        y: cy + Math.sin(ang) * startR,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 36,
        rot: ang + Math.random() * 1.2,
        vrot: (i % 2 === 0 ? 1 : -1) * (3.6 + Math.random() * 4.4),
        size: 8.5 + Math.random() * 5.2,
        bright: i % 2 === 0,
        life: 1.45 + Math.random() * 0.55,
        maxLife: 2.0
      });
    }
    if (state.titleGoldenLeaves.length > 36) {
      state.titleGoldenLeaves.splice(0, state.titleGoldenLeaves.length - 36);
    }
    spawnParticles(cx, cy, 18, '#ffd866', 85, 250, 2.0, 4.8, 65);
    spawnParticles(cutX || cx, cutY || cy, 10, '#d43828', 65, 200, 1.8, 4.2, 85);
    triggerHaptic([8, 18]);
    if (global.BladeAudio && typeof global.BladeAudio.playTitleOmen === 'function') {
      global.BladeAudio.playTitleOmen();
    }
  }

  // ==================== 卷首活体试斩（标题画面直接划切飘落竹叶） ====================
  function handleTitleSwipeSegment(x1, y1, x2, y2) {
    var segLen = Math.hypot(x2 - x1, y2 - y1);
    if (segLen < 4) return;
    var cutAng = Math.atan2(y2 - y1, x2 - x1);
    state.titleTrail.push({ x: x2, y: y2, life: 0.42, maxLife: 0.42, breakTrail: false });
    if (state.titleTrail.length > 32) state.titleTrail.shift();

    if (segLen >= 9 && global.BladeAudio && typeof global.BladeAudio.playTitleSwipe === 'function') {
      global.BladeAudio.playTitleSwipe(clamp(segLen / 32, 0.5, 1.25));
    }

    var minX = Math.min(-60, view.minX - 40);
    var maxX = Math.max(LOGICAL_W + 60, view.maxX + 40);
    var minY = Math.min(-60, view.minY - 40);
    var hitLeaf = false;
    for (var l = 0; l < state.leaves.length; l++) {
      var lf = state.leaves[l];
      if (pointToSegmentDist(lf.x, lf.y, x1, y1, x2, y2) <= lf.size + 18) {
        hitLeaf = true;
        var cutX = lf.x;
        var cutY = lf.y;
        var nx = -Math.sin(cutAng);
        var ny = Math.cos(cutAng);
        for (var half = 0; half < 2; half++) {
          var side = half === 0 ? -1 : 1;
          state.slicedLeaves.push({
            x: lf.x + nx * side * 3,
            y: lf.y + ny * side * 3,
            vx: lf.vx * 0.4 + Math.cos(cutAng) * 45 + nx * side * (62 + Math.random() * 35),
            vy: lf.vy * 0.3 + Math.sin(cutAng) * 45 + ny * side * (55 + Math.random() * 30) - 24,
            rot: lf.rot,
            vrot: side * (5.5 + Math.random() * 4.5),
            size: lf.size * 1.05,
            half: half,
            life: 0.72,
            maxLife: 0.72
          });
        }
        if (state.slicedLeaves.length > 36) state.slicedLeaves.splice(0, 2);
        state.cutGlints.push({ x: lf.x, y: lf.y, angle: cutAng, len: 30, life: 0.14, maxLife: 0.14 });
        spawnParticles(lf.x, lf.y, 5, '#2b473b', 55, 165, 1.6, 3.6, 120, cutAng, 0.9);
        spawnParticles(lf.x, lf.y, 3, '#fff6df', 75, 195, 1.2, 2.6, 80, cutAng, 0.6);

        // 削碎后在画幅上/中带优雅续生新叶，保证落叶绵延不绝且易于连续削叶
        lf.x = Math.random() < 0.65
          ? (60 + Math.random() * (LOGICAL_W - 120))
          : (minX + Math.random() * (maxX - minX));
        lf.y = minY - Math.random() * 26;
        lf.vx = -25 - Math.random() * 35;
        lf.vy = 20 + Math.random() * 28;

        // 首次划切飘叶：优雅淡出「轻划竹叶试刃」微光轻引
        if (!state.titleSwipe.hintDismissed) {
          state.titleSwipe.hintDismissed = true;
          if (ui.titleSlashHint) ui.titleSlashHint.classList.add('is-dismissed');
        }

        state.titleSwipe.chain += 1;
        state.titleSwipe.chainTimer = 1.4;
        state.titleSwipe.leafCuts += 1;
        if (state.titleSwipe.leafCuts === 3 && !state.titleSwipe.omenTriggered) {
          triggerTitleOmenEasterEgg(cutX, cutY);
        } else if (global.BladeAudio && typeof global.BladeAudio.playLeafCut === 'function') {
          global.BladeAudio.playLeafCut(state.titleSwipe.chain - 1);
        }
      }
    }

    // 刀光扫过封面剑客圆相时触发剑客微颤拔刀响应
    var heroX = LOGICAL_W * 0.5;
    var heroY = 338;
    if (state.titleSwipe.bladePulse <= 0 && pointToSegmentDist(heroX, heroY, x1, y1, x2, y2) <= 74) {
      state.titleSwipe.bladePulse = 0.28;
      spawnParticles(heroX, heroY, 8, '#ffd866', 70, 210, 1.5, 3.5, 70, cutAng, 1.4);
      if (!hitLeaf && global.BladeAudio && typeof global.BladeAudio.playLeafCut === 'function') {
        global.BladeAudio.playLeafCut(4);
      }
    }
  }

  function isTitleInteractiveOpen() {
    return state.mode === 'title' &&
      ui.screenPause.classList.contains('hidden') &&
      ui.screenCodex.classList.contains('hidden');
  }

  if (ui.stageFrame) {
    ui.stageFrame.addEventListener('pointerdown', function (e) {
      if (!isTitleInteractiveOpen()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('button, input, label, .paper-card')) return;
      global.BladeAudio.ensure();
      var pt = clientToLogical(e.clientX, e.clientY);
      state.titleSwipe.active = true;
      state.titleSwipe.pointerId = e.pointerId;
      state.titleSwipe.lastX = pt.x;
      state.titleSwipe.lastY = pt.y;
      state.titleTrail.push({ x: pt.x, y: pt.y, life: 0.42, maxLife: 0.42, breakTrail: true });
    });

    ui.stageFrame.addEventListener('touchmove', function (e) {
      if (state.mode === 'title' && state.titleSwipe.active && ui.screenTitle && ui.screenTitle.scrollHeight <= ui.screenTitle.clientHeight + 4) {
        e.preventDefault();
      }
    }, { passive: false });
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (state.mode !== 'playing') return;
    // 若大拇指正在划斩瞄准中，忽略掌缘/副指误触，防止覆盖当前 pointerId 导致松手吞刀
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (state.pointerActive && (performance.now() - state.pointerDownAt < 3500)) {
      return;
    }
    e.preventDefault();
    global.BladeAudio.ensure();
    var pt = clientToLogical(e.clientX, e.clientY);
    state.pointerActive = true;
    state.pointerId = e.pointerId;
    state.pointerDownAt = performance.now();
    state.dragStartX = pt.x;
    state.dragStartY = pt.y;
    state.dragCurrX = pt.x;
    state.dragCurrY = pt.y;
    state.dragMaxDist = 0;
    state.dragEntered = false;
    state.dragMoved = false;
    state.dragCanceled = false;
    state.slowMoHoldReal = 0;
    state.focusWarnedThisPress = false;
    if (ui.hudBar) ui.hudBar.classList.add('dragging');
    if (ui.drillPanel) ui.drillPanel.classList.add('dragging');
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });

  global.addEventListener('pointermove', function (e) {
    if (state.titleSwipe.active && e.pointerId === state.titleSwipe.pointerId) {
      if (!isTitleInteractiveOpen()) {
        state.titleSwipe.active = false;
        state.titleSwipe.pointerId = null;
        return;
      }
      var tpt = clientToLogical(e.clientX, e.clientY);
      handleTitleSwipeSegment(state.titleSwipe.lastX, state.titleSwipe.lastY, tpt.x, tpt.y);
      state.titleSwipe.lastX = tpt.x;
      state.titleSwipe.lastY = tpt.y;
      return;
    }
    if (!state.pointerActive || e.pointerId !== state.pointerId || state.mode !== 'playing') return;
    updateDragFromClient(e.clientX, e.clientY);
  });

  global.addEventListener('pointerup', function (e) {
    if (state.titleSwipe.active && e.pointerId === state.titleSwipe.pointerId) {
      state.titleSwipe.active = false;
      state.titleSwipe.pointerId = null;
      return;
    }
    if (!state.pointerActive || e.pointerId !== state.pointerId) return;
    // 松手瞬间补算终态位移与角度，确保超快单帧大拇指疾划零漏判！
    if (state.mode === 'playing') {
      updateDragFromClient(e.clientX, e.clientY);
    }
    var entered = state.dragEntered;
    var canceled = state.dragCanceled;
    var wasHoldSlow = state.holdSlowMo;
    var rawDx = state.dragCurrX - state.dragStartX;
    var rawDy = state.dragCurrY - state.dragStartY;
    var rawAng = Math.atan2(rawDy, rawDx);
    var ang = state.aimAngle;
    var locked = state.aimLockedTarget;
    resetPointerState();
    if (state.mode !== 'playing') return;

    if (entered && canceled) {
      // 回鞘取消：不斩击、不扣气力、不误触弹反
      return;
    }
    if (entered) {
      var p = state.player;
      if (p && !locked && Math.sin(rawAng) > 0.72 && getStandingUpperPlatform(p)) {
        var downEnd = computeDashEndpoint(p, ang, null);
        var willCloseTri = state.echoTrails.length >= 2 && state.triSealCooldown <= 0 &&
          !!findTriSealCandidate(p.x, p.y, downEnd.x, downEnd.y, null, false);
        if (!willCloseTri && !hasCombatTargetAlongDash(p.x, p.y, downEnd.x, downEnd.y)) {
          triggerPlatformDrop(p);
          return;
        }
      }
      tryExecuteDash(ang, locked);
    } else if (!wasHoldSlow) {
      tryExecuteParry();
    }
  });

  global.addEventListener('pointercancel', function (e) {
    if (state.titleSwipe.active && e.pointerId === state.titleSwipe.pointerId) {
      state.titleSwipe.active = false;
      state.titleSwipe.pointerId = null;
      return;
    }
    if (!state.pointerActive || e.pointerId !== state.pointerId) return;
    var shouldCommit = state.mode === 'playing' && state.dragEntered && !state.dragCanceled && state.dragMaxDist >= 20;
    var ang = state.aimAngle;
    var locked = state.aimLockedTarget;
    resetPointerState();
    if (shouldCommit) {
      tryExecuteDash(ang, locked);
    }
  });

  global.addEventListener('keydown', function (e) {
    state.keys[e.code] = true;

    if (e.code === 'Escape' || (e.code === 'KeyP' && !e.repeat && (state.mode === 'playing' || state.mode === 'paused'))) {
      if (state.mode === 'oath_draft' && e.code === 'Escape') {
        if (performance.now() >= state.oathDraftLockUntil) { e.preventDefault(); declineOathDraft(); }
        return;
      }
      if (!ui.screenCodex.classList.contains('hidden')) ui.screenCodex.classList.add('hidden');
      else if (!ui.screenPause.classList.contains('hidden')) closePause();
      else if (state.mode === 'playing') openPause();
      return;
    }

    if (state.mode === 'seal_draft') {
      if (performance.now() < state.sealDraftLockUntil) return;
      if (!e.repeat) {
        if (e.code === 'Digit1' || e.code === 'Numpad1') { e.preventDefault(); chooseSealOption(0); }
        else if (e.code === 'Digit2' || e.code === 'Numpad2') { e.preventDefault(); chooseSealOption(1); }
        else if (e.code === 'Digit3' || e.code === 'Numpad3') { e.preventDefault(); chooseSealOption(2); }
      }
      return;
    }

    if (state.mode === 'oath_draft') {
      if (performance.now() < state.oathDraftLockUntil) return;
      if (!e.repeat) {
        if (e.code === 'Digit1' || e.code === 'Numpad1') { e.preventDefault(); chooseOathOption(0); }
        else if (e.code === 'Digit2' || e.code === 'Numpad2') { e.preventDefault(); chooseOathOption(1); }
        else if (e.code === 'Digit0' || e.code === 'Numpad0') { e.preventDefault(); declineOathDraft(); }
      }
      return;
    }

    if (state.mode === 'result') {
      if (performance.now() < state.resultLockUntil) return;
      if (!e.repeat && (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        ui.btnResPrimary.click();
      }
      return;
    }

    if (state.mode !== 'playing') return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.code) !== -1) {
      e.preventDefault();
    }
    if (e.repeat && (e.code === 'Space' || e.code === 'KeyK' || e.code === 'KeyJ' || e.code === 'Enter' || e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'KeyS' || e.code === 'ArrowDown')) return;
    global.BladeAudio.ensure();

    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      state.keySlowMo = true;
      state.focusWarnedThisPress = false;
    } else if (e.code === 'Space' || e.code === 'KeyK') {
      if (!tryExecuteParry()) queueBufferedAction('parry', null);
    } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      if (state.player && !state.player.dashAnim && (state.player.grounded || state.player.coyoteTimer > 0)) {
        state.player.vy = -385;
        state.player.grounded = false;
        state.player.coyoteTimer = 0;
        state.player.scaleX = 0.82;
        state.player.scaleY = 1.24;
      } else {
        queueBufferedAction('jump', null);
      }
    } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      if (!triggerPlatformDrop(state.player)) {
        if (state.player && !state.player.grounded && !state.player.dashAnim) {
          state.player.vy = Math.max(state.player.vy, 320);
          state.player.dropThroughY = state.player.y + state.player.r + 120;
          state.player.dropThroughTimer = Math.max(state.player.dropThroughTimer || 0, 0.24);
        }
        queueBufferedAction('drop', null);
      }
    } else if (e.code === 'KeyJ' || e.code === 'Enter') {
      var ang = computeKeyboardDashAngle();
      if (!tryExecuteDash(ang, state.aimLockedTarget)) {
        queueBufferedAction('dash', null);
      }
      state.aimLockedTarget = null;
    }
  });

  global.addEventListener('keyup', function (e) {
    state.keys[e.code] = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      state.keySlowMo = false;
      state.slowMoHoldReal = 0;
    }
  });

  function updateMuteUI() {
    var muted = global.BladeAudio.muted;
    if (saveData.muted !== muted) { saveData.muted = muted; persistSave(); }
    var ico = ui.btnMute.querySelector('.ico-sound');
    if (ico) ico.textContent = muted ? '静' : '音';
    else ui.btnMute.textContent = muted ? '静' : '音';
    ui.btnMute.classList.toggle('muted', muted);
    ui.btnTitleMute.textContent = muted ? '音效：关' : '音效：开';
    ui.optSound.checked = !muted;
    if (ui.audioSlidersBox) ui.audioSlidersBox.classList.toggle('is-muted', muted);
  }

  var resetArmed = false;
  var resetArmTimer = 0;

  function disarmResetSave() {
    if (resetArmTimer) {
      global.clearTimeout(resetArmTimer);
      resetArmTimer = 0;
    }
    resetArmed = false;
    if (ui.btnResetSave) {
      ui.btnResetSave.classList.remove('confirming');
      ui.btnResetSave.textContent = '重归初鞘 · 清除本地战绩';
    }
  }

  function refreshPauseSubtitle() {
    if (!ui.pauseSubtitle) return;
    if (state.mode === 'paused') {
      var diffLabel = getRunDiffConfig().label + '档';
      var nextHint = (saveData.difficulty !== state.runDifficulty) ? ('（下局：' + getDiffConfig().label + '档）') : '';
      if (state.runType === 'endless') {
        ui.pauseSubtitle.textContent = '修罗无尽 · 第 ' + state.endlessWave + ' 波 · ' + diffLabel + nextHint;
      } else {
        var ch = global.BladeLevels.CHAPTERS[state.chapterIndex];
        ui.pauseSubtitle.textContent = ch.name + ' · 第 ' + (state.waveIndex + 1) + '/' + ch.waves.length + ' 波 · ' + diffLabel + nextHint;
      }
    } else {
      ui.pauseSubtitle.textContent = '听觉分轨 · 敌阵难度与触感调校';
    }
  }

  function toggleMute() {
    global.BladeAudio.setMuted(!global.BladeAudio.muted);
    if (!global.BladeAudio.muted) {
      global.BladeAudio.ensure();
      playUiFoley('toggle');
    }
    updateMuteUI();
  }

  function resetInput() {
    resetPointerState();
    state.bufferedDash = null;
    state.bufferedParryUntil = 0;
    state.inputBuffer = [];
    state.keySlowMo = false;
    state.keys = {};
  }

  var bgSuspended = false;
  function cancelScheduledFrame() {
    if (frameHandle) {
      global.cancelAnimationFrame(frameHandle);
      frameHandle = 0;
    }
  }
  function suspendLoopForBackground() {
    bgSuspended = true;
    perfGuard.slowStreak = 0;
    resetInput();
    cancelScheduledFrame();
    if (state.mode === 'playing') openPause();
  }
  function resumeLoopFromForeground() {
    if (document.hidden) return;
    bgSuspended = false;
    perfGuard.slowStreak = 0;
    lastTime = performance.now();
    accum = 0;
    if (state.mode !== 'paused') scheduleFrame();
  }

  global.addEventListener('blur', suspendLoopForBackground);
  global.addEventListener('pagehide', suspendLoopForBackground);
  global.addEventListener('focus', resumeLoopFromForeground);
  global.addEventListener('pageshow', resumeLoopFromForeground);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      suspendLoopForBackground();
    } else {
      resumeLoopFromForeground();
    }
  });

  function openPause() {
    if (state.mode === 'playing') {
      state.mode = 'paused';
      resetInput();
      disarmResetSave();
      setCombatOverlayControlsVisible(false);
      if (ui.pauseSeal) ui.pauseSeal.textContent = '歇';
      ui.pauseHeading.textContent = '收刀歇息';
      refreshPauseSubtitle();
      ui.btnResume.textContent = '继续挥刃';
      ui.btnRestartStage.textContent = state.runType === 'endless' ? '从第一波重开' : '重战本折';
      ui.btnRestartStage.classList.remove('hidden');
      if (ui.btnStartDrill) {
        ui.btnStartDrill.classList.toggle('hidden', state.runType !== 'story' || !!(state.drill && state.drill.active));
      }
      ui.btnBackTitle.classList.remove('hidden');
      if (ui.btnResetSave) ui.btnResetSave.classList.add('hidden');
      syncSettingsUI();
      ui.screenPause.classList.remove('hidden');
      ui.btnResume.focus();
    }
  }

  function closePause() {
    disarmResetSave();
    ui.screenPause.classList.add('hidden');
    if (state.mode === 'paused') {
      state.mode = 'playing';
      setCombatOverlayControlsVisible(true);
      // 恢复战斗赠予 0.8s 墨盾保护，杜绝解除暂停瞬间遭偷袭
      grantSpawnShield(0.8);
      perfGuard.slowStreak = 0;
      lastTime = performance.now();
      accum = 0;
      state.keys = {};
      state.inputBuffer = [];
      state.keySlowMo = false;
      scheduleFrame();
    }
  }

  function openCodex() {
    var html = '';
    var pipsHtml = '';
    var clearedCount = 0;
    var list = global.BladeLevels.CHAPTERS;
    for (var i = 0; i < list.length; i++) {
      var ch = list[i];
      var meta = CHAPTER_META[i] || { accent: '#4e635b', tag: '竹林隘口' };
      var unlocked = ch.id <= saveData.unlockedChapter;
      var rank = saveData.chapterRanks[ch.id];
      if (rank) clearedCount++;
      var pipCls = rank === '神' ? 'god' : (rank ? 'cleared' : (unlocked ? 'open' : 'locked'));
      pipsHtml += '<span class="codex-pip ' + pipCls + '" title="' + ch.name + '">' + ch.seal + '</span>';

      var tagCls = !unlocked ? 'rank-lock'
        : (!rank ? 'rank-open'
          : (rank === '神' ? 'rank-god' : (rank === '甲' ? 'rank-a' : 'rank-b')));
      var tagText = rank ? ('印·' + rank) : (unlocked ? '出鞘' : '未解');

      html += '<button type="button" class="chapter-btn' + (unlocked ? '' : ' locked') + (ch.isBoss ? ' is-boss' : '') +
        '" data-ch="' + i + '" style="--ch-accent:' + meta.accent + '">' +
        '<span class="chapter-num-seal" aria-hidden="true">' + ch.seal + '</span>' +
        '<div class="chapter-body">' +
        '<div class="chapter-btn-head">' +
        '<span class="chapter-btn-title">' + ch.name + '</span>' +
        '<span class="chapter-meta-tag">' + meta.tag + '</span>' +
        '</div>' +
        '<div class="chapter-btn-sub">' + ch.story + '</div>' +
        '</div>' +
        '<span class="chapter-btn-tag ' + tagCls + '">' + tagText + '</span>' +
        '</button>';
    }
    if (ui.codexProgress) {
      ui.codexProgress.innerHTML =
        '<span class="codex-prog-text">归印进度 · <strong>' + clearedCount + ' / ' + list.length + '</strong> 折</span>' +
        '<div class="codex-pips">' + pipsHtml + '</div>';
    }
    ui.codexList.innerHTML = html;
    ui.screenCodex.classList.remove('hidden');
  }

  ui.codexList.addEventListener('click', function (e) {
    var btn = e.target.closest('.chapter-btn');
    if (!btn) return;
    var idx = parseInt(btn.getAttribute('data-ch'), 10);
    if (idx + 1 > saveData.unlockedChapter) return;
    global.BladeAudio.ensure();
    playUiFoley('primary');
    ui.screenCodex.classList.add('hidden');
    ui.screenTitle.classList.add('hidden');
    state.runType = 'story';
    loadChapter(idx, 'full');
  });

  document.getElementById('btn-start-story').addEventListener('click', function () {
    global.BladeAudio.ensure();
    playUiFoley('primary');
    ui.screenTitle.classList.add('hidden');
    state.runType = 'story';
    loadChapter(0, 'full');
  });

  document.getElementById('btn-start-endless').addEventListener('click', function () {
    global.BladeAudio.ensure();
    playUiFoley('primary');
    ui.screenTitle.classList.add('hidden');
    startEndless();
  });

  document.getElementById('btn-open-codex').addEventListener('click', function () {
    playUiFoley('default');
    openCodex();
  });
  document.getElementById('btn-close-codex').addEventListener('click', function () {
    playUiFoley('default');
    ui.screenCodex.classList.add('hidden');
  });

  ui.btnMute.addEventListener('click', function () {
    if (this && typeof this.blur === 'function') this.blur();
    toggleMute();
  });
  ui.btnTitleMute.addEventListener('click', toggleMute);

  if (ui.btnTitleDiff) {
    ui.btnTitleDiff.addEventListener('click', function () {
      var order = ['gentle', 'normal', 'shura'];
      var next = order[(order.indexOf(saveData.difficulty) + 1) % order.length];
      saveData.difficulty = next;
      syncSettingsUI();
      refreshPauseSubtitle();
      persistSave();
      playUiFoley('toggle');
      triggerHaptic(5);
    });
  }

  document.getElementById('btn-title-settings').addEventListener('click', function () {
    playUiFoley('default');
    disarmResetSave();
    if (ui.pauseSeal) ui.pauseSeal.textContent = '设';
    ui.pauseHeading.textContent = '手感与音轨';
    refreshPauseSubtitle();
    ui.btnResume.textContent = '收起设置';
    ui.btnRestartStage.classList.add('hidden');
    if (ui.btnStartDrill) ui.btnStartDrill.classList.add('hidden');
    ui.btnBackTitle.classList.add('hidden');
    if (ui.btnResetSave) ui.btnResetSave.classList.remove('hidden');
    syncSettingsUI();
    ui.screenPause.classList.remove('hidden');
  });

  ui.screenCodex.addEventListener('click', function (e) {
    if (e.target === ui.screenCodex) {
      playUiFoley('default');
      ui.screenCodex.classList.add('hidden');
    }
  });

  ui.screenPause.addEventListener('click', function (e) {
    if (e.target === ui.screenPause) {
      playUiFoley('default');
      closePause();
    }
  });

  document.getElementById('btn-pause').addEventListener('click', function () {
    if (state.pointerActive || (performance.now() - state.lastDragEndMs < 250)) return;
    if (this && typeof this.blur === 'function') this.blur();
    playUiFoley('default');
    openPause();
  });
  ui.btnResume.addEventListener('click', function () {
    playUiFoley('primary');
    closePause();
  });

  ui.btnRestartStage.addEventListener('click', function () {
    playUiFoley('primary');
    ui.screenPause.classList.add('hidden');
    if (state.runType === 'endless') startEndless();
    else {
      var targetIdx = (state.drill && state.drill.active && typeof state.drill.returnChapterIndex === 'number')
        ? state.drill.returnChapterIndex
        : state.chapterIndex;
      loadChapter(targetIdx, 'retry');
    }
    lastTime = performance.now();
    scheduleFrame();
  });

  if (ui.btnSkipDrill) {
    ui.btnSkipDrill.addEventListener('click', function () {
      if (!state.drill || !state.drill.active) return;
      if (this && typeof this.blur === 'function') this.blur();
      playUiFoley('default');
      completeCh1Drill(true);
    });
  }

  if (ui.btnStartDrill) {
    ui.btnStartDrill.addEventListener('click', function () {
      var prevCh = state.chapterIndex;
      playUiFoley('primary');
      ui.screenPause.classList.add('hidden');
      state.runType = 'story';
      loadChapter(0, 'retry', { forceDrill: true, returnChapterIndex: prevCh });
      lastTime = performance.now();
      scheduleFrame();
    });
  }

  function returnToTitle() {
    clearTransientState();
    lastTime = performance.now();
    scheduleFrame();
    global.BladeAudio.setBossMode(false);
    global.BladeAudio.setRainIntensity(0.25);
    state.mode = 'title';
    state.runType = 'story';
    state.chapterIndex = 0;
    state.activeSeals = [];
    state.player = null;
    state.runDifficulty = saveData.difficulty || 'gentle';
    state.sunriseProgress = 0;
    ui.screenPause.classList.add('hidden');
    ui.screenResult.classList.add('hidden');
    if (ui.screenSealDraft) ui.screenSealDraft.classList.add('hidden');
    if (ui.screenOathDraft) ui.screenOathDraft.classList.add('hidden');
    if (ui.titleSlashHint) ui.titleSlashHint.classList.remove('is-dismissed');
    syncActiveSealsUI();
    ui.surge.hidden = true;
    ui.hudBar.classList.add('hidden');
    ui.bossHud.classList.add('hidden');
    ui.comboBadge.classList.add('hidden');
    ui.banner.classList.add('hidden');
    if (ui.drillPanel) ui.drillPanel.classList.add('hidden');
    if (ui.comboBadge) ui.comboBadge.classList.remove('drill-active');
    setCombatOverlayControlsVisible(false);
    syncOathBadgeUI();
    ui.screenTitle.classList.remove('hidden');
  }

  ui.btnBackTitle.addEventListener('click', function () {
    playUiFoley('default');
    returnToTitle();
  });
  document.getElementById('btn-result-title').addEventListener('click', function () {
    if (performance.now() < state.resultLockUntil) return;
    playUiFoley('default');
    returnToTitle();
  });

  ui.btnResPrimary.addEventListener('click', function () {
    if (performance.now() < state.resultLockUntil) return;
    ui.screenResult.classList.add('hidden');
    global.BladeAudio.ensure();
    playUiFoley('primary');
    if (state.runType === 'endless') startEndless();
    else if (state.player && state.player.hp <= 0) loadChapter(state.chapterIndex, 'retry');
    else { state.sunriseProgress = 0; loadChapter(0, 'full'); }
  });

  document.getElementById('btn-result-endless').addEventListener('click', function () {
    if (performance.now() < state.resultLockUntil) return;
    ui.screenResult.classList.add('hidden');
    global.BladeAudio.ensure();
    playUiFoley('primary');
    startEndless();
  });

  ui.optSound.addEventListener('change', function () {
    global.BladeAudio.setMuted(!ui.optSound.checked);
    if (ui.optSound.checked) {
      global.BladeAudio.ensure();
      playUiFoley('toggle');
    }
    updateMuteUI();
  });

  function bindVolumeSlider(inputEl, valEl, key) {
    if (!inputEl) return;
    inputEl.addEventListener('input', function () {
      var v = clamp(parseInt(inputEl.value, 10) || 0, 0, 100);
      saveData[key] = v;
      syncSliderControl(inputEl, valEl, v);
      if (v > 0 && global.BladeAudio.muted) {
        global.BladeAudio.setMuted(false);
        global.BladeAudio.ensure();
        updateMuteUI();
      }
      syncAudioVolumes();
      persistSave();
    });
  }
  bindVolumeSlider(ui.optVolMusic, ui.valVolMusic, 'volMusic');
  bindVolumeSlider(ui.optVolSfx, ui.valVolSfx, 'volSfx');
  bindVolumeSlider(ui.optVolRain, ui.valVolRain, 'volRain');

  if (ui.sealDraftList) {
    ui.sealDraftList.addEventListener('click', function (e) {
      if (performance.now() < state.sealDraftLockUntil) return;
      var btn = e.target.closest('.seal-choice-btn');
      if (!btn) return;
      var idx = parseInt(btn.getAttribute('data-seal-idx'), 10);
      if (!isNaN(idx)) {
        global.BladeAudio.ensure();
        chooseSealOption(idx);
      }
    });
  }

  if (ui.oathDraftList) {
    ui.oathDraftList.addEventListener('click', function (e) {
      if (performance.now() < state.oathDraftLockUntil) return;
      var btn = e.target.closest('.oath-choice-btn');
      if (!btn) return;
      var idx = parseInt(btn.getAttribute('data-oath-idx'), 10);
      if (!isNaN(idx)) {
        global.BladeAudio.ensure();
        chooseOathOption(idx);
      }
    });
  }

  if (ui.btnOathDecline) {
    ui.btnOathDecline.addEventListener('click', function () {
      if (performance.now() < state.oathDraftLockUntil) return;
      global.BladeAudio.ensure();
      declineOathDraft();
    });
  }

  if (ui.optDifficulty) {
    ui.optDifficulty.addEventListener('click', function (e) {
      var btn = e.target.closest('.ink-seg-btn');
      if (!btn) return;
      var d = btn.getAttribute('data-diff');
      if (!DIFF_CONFIGS[d] || saveData.difficulty === d) return;
      saveData.difficulty = d;
      // 局中切换难度严禁篡改当前局难度与花瓣上限（重战本折与后续折均锁定开局档位，新开一局生效！）
      if (state.mode === 'title') {
        state.runDifficulty = d;
      }
      syncSettingsUI();
      if (state.mode === 'paused' && ui.pauseSubtitle) {
        ui.pauseSubtitle.textContent = '已保存「' + DIFF_CONFIGS[d].label + '」档 · 新开一局生效（本局维持「' + getRunDiffConfig().label + '」档）';
      } else {
        refreshPauseSubtitle();
      }
      persistSave();
      playUiFoley('toggle');
      triggerHaptic(5);
    });
  }

  if (ui.optHaptics) {
    ui.optHaptics.addEventListener('change', function () {
      saveData.haptics = ui.optHaptics.checked;
      persistSave();
      playUiFoley('toggle');
      if (saveData.haptics) triggerHaptic(6);
    });
  }

  ui.optReduceShake.addEventListener('change', function () {
    saveData.reduceShake = ui.optReduceShake.checked;
    persistSave();
    playUiFoley('toggle');
  });
  ui.optReduceFlash.addEventListener('change', function () {
    saveData.reduceFlash = ui.optReduceFlash.checked;
    persistSave();
    playUiFoley('toggle');
  });

  if (ui.btnResetSave) {
    ui.btnResetSave.addEventListener('click', function () {
      playUiFoley('danger');
      if (!resetArmed) {
        resetArmed = true;
        ui.btnResetSave.classList.add('confirming');
        ui.btnResetSave.textContent = '再次点击确认清除全部战绩（3秒取消）';
        resetArmTimer = global.setTimeout(disarmResetSave, 3200);
        return;
      }
      disarmResetSave();
      saveData.unlockedChapter = 1;
      saveData.bestStoryScore = 0;
      saveData.bestEndlessScore = 0;
      saveData.bestEndlessWave = 0;
      saveData.chapterRanks = {};
      saveData.ch1DrillDone = false;
      try {
        var store = getSafeStorage();
        if (store && typeof store.removeItem === 'function') store.removeItem(STORAGE_KEY);
      } catch (e) {}
      persistSave();
      refreshTitleBest();
      ui.btnResetSave.textContent = '已重归初鞘 · 战绩已清空';
      resetArmTimer = global.setTimeout(disarmResetSave, 1600);
    });
  }

  function clamp(v, min, max) { return v < min ? min : (v > max ? max : v); }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    var t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function roundRectPath(c, x, y, w, h, r) {
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
  }

  var lastTime = performance.now();
  var accum = 0;

  function loop(now) {
    frameHandle = 0;
    if (bgSuspended || document.hidden || state.mode === 'paused') return;
    var frameDeltaMs = now - lastTime;
    // 轻量滚动帧耗监控：连续 20 帧耗时 > 36ms 且渲染 DPR > 1.25 时平滑降档至 1.25 并重建离屏缓存
    if (!perfGuard.downgraded && view.dpr > 1.25) {
      if (frameDeltaMs > 36 && frameDeltaMs < 250) {
        perfGuard.slowStreak += 1;
        if (perfGuard.slowStreak >= 20) {
          perfGuard.downgraded = true;
          perfGuard.maxDprCap = 1.25;
          perfGuard.slowStreak = 0;
          bgCache.key = '';
          syncCanvasMetrics();
        }
      } else if (frameDeltaMs <= 36) {
        perfGuard.slowStreak = 0;
      }
    }
    var rawDt = Math.min(0.05, Math.max(0, frameDeltaMs / 1000));
    lastTime = now;
    accum += rawDt;
    while (accum >= FIXED_DT) {
      stepSimulation(FIXED_DT);
      accum -= FIXED_DT;
    }
    render();
    scheduleFrame();
  }

  var frameHandle = 0;
  function scheduleFrame() {
    if (!frameHandle && !bgSuspended && !document.hidden) {
      frameHandle = global.requestAnimationFrame(loop);
    }
  }

  if (global.ResizeObserver) {
    new global.ResizeObserver(syncCanvasMetrics).observe(canvas);
  }
  global.addEventListener('resize', syncCanvasMetrics);

  syncCanvasMetrics();
  createPaperTexture();
  createFxSprites();
  initControlTipText();
  initEnvironment();
  loadSave();
  updateMuteUI();
  scheduleFrame();
})(window);
