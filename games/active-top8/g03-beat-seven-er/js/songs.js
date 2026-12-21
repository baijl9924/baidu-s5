/* ==========================================================================
   《第七拍急诊》 - Five-Act Musical Charts, Tempo Maps & Narrative Data
   Strict ES5 compatible | Zero external dependencies
   ========================================================================== */
(function (global) {
  'use strict';

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function buildTempoClock(segments) {
    var segs = [];
    var i;
    for (i = 0; i < segments.length; i++) {
      var prev = i > 0 ? segs[i - 1] : null;
      var startSec = 0;
      if (prev) {
        startSec = prev.startSec + (segments[i].startBeat - prev.startBeat) * (60 / prev.bpm);
      }
      segs.push({
        startBeat: segments[i].startBeat,
        bpm: segments[i].bpm,
        startSec: startSec
      });
    }

    function beatToSec(beat) {
      var idx = 0;
      var k;
      for (k = 0; k < segs.length; k++) {
        if (segs[k].startBeat <= beat) {
          idx = k;
        }
      }
      var s = segs[idx];
      return s.startSec + (beat - s.startBeat) * (60 / s.bpm);
    }

    function secToBeat(sec) {
      if (sec <= 0) {
        return sec * (segs[0].bpm / 60);
      }
      var idx = 0;
      var k;
      for (k = 0; k < segs.length; k++) {
        if (segs[k].startSec <= sec) {
          idx = k;
        }
      }
      var s = segs[idx];
      return s.startBeat + (sec - s.startSec) * (s.bpm / 60);
    }

    function getBpmAtSec(sec) {
      var idx = 0;
      var k;
      for (k = 0; k < segs.length; k++) {
        if (segs[k].startSec <= sec) {
          idx = k;
        }
      }
      return segs[idx].bpm;
    }

    return {
      segments: segs,
      beatToSec: beatToSec,
      secToBeat: secToBeat,
      getBpmAtSec: getBpmAtSec
    };
  }

  function addEvent(list, clock, beat, kind, opts) {
    var ev = {
      beat: beat,
      time: clock.beatToSec(beat),
      kind: kind
    };
    if (opts) {
      var key;
      for (key in opts) {
        if (opts.hasOwnProperty(key)) {
          ev[key] = opts[key];
        }
      }
    }
    list.push(ev);
  }

  function addChord(list, clock, beat, instrument, midis, durBeats, vol) {
    var i;
    var durSec = clock.beatToSec(beat + durBeats) - clock.beatToSec(beat);
    for (i = 0; i < midis.length; i++) {
      addEvent(list, clock, beat, instrument, {
        freq: midiToFreq(midis[i]),
        dur: durSec,
        vol: vol / Math.sqrt(midis.length)
      });
    }
  }

  function addNote(list, clock, beat, instrument, midi, durBeats, vol) {
    var durSec = clock.beatToSec(beat + durBeats) - clock.beatToSec(beat);
    addEvent(list, clock, beat, instrument, {
      freq: midiToFreq(midi),
      dur: durSec,
      vol: vol
    });
  }

  /* Add standard 1-2-3-4-5-6-[7] ECG count cues for a phrase */
  function addPhraseCountCues(events, clock, phrase, keyRootMidi, cueStyle) {
    var b;
    var sb = phrase.startBeat;
    var mode = phrase.mode || 'standard';
    var pitchScale = phrase.isMinor ? [0, 0, 2, 2, 3, 7] : [0, 0, 2, 2, 4, 7];

    for (b = 0; b < 6; b++) {
      var localBeat = b + 1;
      var gBeat = sb + b;
      var cueMidi = keyRootMidi + 12 + pitchScale[b];
      var isPrep = (localBeat === 5 || localBeat === 6);

      if (cueStyle === 'watch') {
        addEvent(events, clock, gBeat, 'watch', {
          tickType: (b % 2 === 0) ? 'tick' : 'tock',
          vol: phrase.blackoutStart ? 0.56 : 0.44
        });
      } else if (cueStyle === 'blinker') {
        addEvent(events, clock, gBeat, 'blinker', {
          tickType: (b % 2 === 0) ? 'on' : 'off',
          vol: 0.3
        });
      }

      addEvent(events, clock, gBeat, 'cue', {
        freq: midiToFreq(cueMidi),
        step: localBeat,
        accent: isPrep,
        vol: phrase.blackoutStart && localBeat >= 4 ? 0.42 : (isPrep ? 0.34 : 0.25)
      });
    }

    if (mode === 'double') {
      /* Clear rhythmic prep ping on 5.5 and 6.5 guide */
      addEvent(events, clock, sb + 4.5, 'cue_prep', {
        freq: midiToFreq(keyRootMidi + 19),
        vol: 0.28
      });
      addEvent(events, clock, sb + 5.5, 'cue_seven', {
        freq: midiToFreq(keyRootMidi + (phrase.isMinor ? 20 : 21)),
        vol: 0.16
      });
      addEvent(events, clock, sb + 6.0, 'cue_seven', {
        freq: midiToFreq(keyRootMidi + 24),
        vol: 0.18
      });
    } else if (mode === 'sync_early') {
      /* Funky pick-up on 5.5 leading into 6.5 drop */
      addEvent(events, clock, sb + 4.5, 'rim', { vol: 0.36 });
      addEvent(events, clock, sb + 5.5, 'cue_seven', {
        freq: midiToFreq(keyRootMidi + 22),
        vol: 0.18
      });
    } else if (mode === 'sync_late') {
      /* Extra breath click on 6.5 hinting the delayed 7.5 landing */
      addEvent(events, clock, sb + 5.5, 'rim', { vol: 0.32 });
      addEvent(events, clock, sb + 6.5, 'cue_seven', {
        freq: midiToFreq(keyRootMidi + 24),
        vol: 0.18
      });
    } else {
      /* Subtle reference chime on beat 7 */
      addEvent(events, clock, sb + 6.0, 'cue_seven', {
        freq: midiToFreq(keyRootMidi + 24),
        vol: 0.15
      });
    }
  }

  /* Compile playable notes array from phrase specifications */
  function compileNotesFromPhrases(phrases, clock) {
    var notes = [];
    var noteId = 1;
    var i;
    for (i = 0; i < phrases.length; i++) {
      var p = phrases[i];
      var sb = p.startBeat;
      var mode = p.mode || 'standard';

      if (mode === 'double') {
        notes.push({
          id: noteId++,
          phraseIndex: i,
          track: p.track || 0,
          dualSync: !!p.dualSync,
          localBeat: 6.5,
          beat: sb + 5.5,
          time: clock.beatToSec(sb + 5.5),
          type: 'double_first',
          label: '连 6.5',
          tutorial: !!p.tutorial,
          judged: false,
          grade: null,
          errMs: 0
        });
        notes.push({
          id: noteId++,
          phraseIndex: i,
          track: p.track || 0,
          dualSync: !!p.dualSync,
          localBeat: 7.0,
          beat: sb + 6.0,
          time: clock.beatToSec(sb + 6.0),
          type: 'double_second',
          label: '7',
          tutorial: !!p.tutorial,
          judged: false,
          grade: null,
          errMs: 0
        });
      } else if (mode === 'sync_early') {
        notes.push({
          id: noteId++,
          phraseIndex: i,
          track: p.track || 0,
          dualSync: !!p.dualSync,
          localBeat: 6.5,
          beat: sb + 5.5,
          time: clock.beatToSec(sb + 5.5),
          type: 'sync_early',
          label: '抢 6.5',
          tutorial: !!p.tutorial,
          judged: false,
          grade: null,
          errMs: 0
        });
      } else if (mode === 'sync_late') {
        notes.push({
          id: noteId++,
          phraseIndex: i,
          track: p.track || 0,
          dualSync: !!p.dualSync,
          localBeat: 7.5,
          beat: sb + 6.5,
          time: clock.beatToSec(sb + 6.5),
          type: 'sync_late',
          label: '反 7.5',
          tutorial: !!p.tutorial,
          judged: false,
          grade: null,
          errMs: 0
        });
      } else {
        notes.push({
          id: noteId++,
          phraseIndex: i,
          track: p.track || 0,
          dualSync: !!p.dualSync,
          localBeat: 7.0,
          beat: sb + 6.0,
          time: clock.beatToSec(sb + 6.0),
          type: 'seven',
          label: '7',
          tutorial: !!p.tutorial,
          judged: false,
          grade: null,
          errMs: 0
        });
      }
    }
    return notes;
  }

  /* ==================== ACT 1: CHEN SHU (96 BPM LO-FI SWING) ==================== */
  function buildAct1() {
    var clock = buildTempoClock([{ startBeat: 0, bpm: 96 }]);
    var phrases = [];
    var subtitles = [
      '教学节拍：听着 1-2-3-4-5-6，第 7 拍稳稳按下！',
      '再试一次：光点抵达发光靶心就是第 7 拍！',
      '雨夜高架桥上，转向灯一闪一闪陪着陈叔……',
      '“明早七点，可不能耽误闺女进考场……”',
      '心率正在稳定！保持这股温暖的摇摆律动！',
      '保温杯里的红枣茶还冒着热气',
      '车灯穿过黎明前的细雨，节奏越来越稳',
      '“大夫，我好像不那么喘了……”',
      '危急双拍！听清 5.5 预警，6.5 + 7 连续双击起搏！',
      '平安抵达！明早准时送女儿去考场！'
    ];
    var i;
    for (i = 0; i < 10; i++) {
      phrases.push({
        index: i,
        startBeat: 2 + i * 8,
        endBeat: 10 + i * 8,
        track: 0,
        mode: i === 8 ? 'double' : 'standard',
        tutorial: i < 2,
        blackoutStart: 0,
        keyRootMidi: 65,
        isMinor: false,
        subtitle: subtitles[i]
      });
    }

    var events = [];
    /* 2-beat warm count-in */
    addEvent(events, clock, 0, 'kick', { vol: 0.48 });
    addEvent(events, clock, 0, 'blinker', { tickType: 'on', vol: 0.34 });
    addEvent(events, clock, 1, 'snare', { vol: 0.28 });
    addEvent(events, clock, 1, 'blinker', { tickType: 'off', vol: 0.3 });

    var chords = [
      [53, 57, 60, 64], /* Fmaj7 */
      [50, 53, 57, 60], /* Dm7 */
      [55, 58, 62, 65], /* Gm7 */
      [48, 55, 58, 62, 64] /* C9 */
    ];
    var bassRoots = [41, 38, 43, 36];
    var melodies = [
      [[0, 69, 1.5], [2, 67, 1], [3, 65, 1.5], [5, 64, 1], [6, 65, 1.5]],
      [[0, 72, 1.5], [2, 69, 1], [3, 67, 1], [4.5, 65, 1], [6, 69, 1.5]],
      [[0, 74, 1.5], [2, 72, 1], [3.5, 69, 1], [5, 67, 1], [6, 69, 1.5]],
      [[0, 72, 1], [1.5, 70, 1], [3, 69, 1.5], [5, 67, 1], [6, 65, 1.8]]
    ];

    for (i = 0; i < phrases.length; i++) {
      var p = phrases[i];
      var sb = p.startBeat;
      var isFinalAct1 = (i === phrases.length - 1);
      var cIdx = (i * 2) % 4;
      var cNext = isFinalAct1 ? 0 : ((cIdx + 1) % 4);

      addPhraseCountCues(events, clock, p, 53, 'blinker');

      /* Lo-fi chords (clean 4-chord progression across barlines, ii-V-I final cadence) */
      if (isFinalAct1) {
        addChord(events, clock, sb, 'epiano', chords[2], 1.9, 0.32);
        addChord(events, clock, sb + 2, 'epiano', chords[3], 1.9, 0.3);
        addChord(events, clock, sb + 4, 'epiano', chords[0], 3.8, 0.32);
      } else {
        addChord(events, clock, sb, 'epiano', chords[cIdx], 3.8, 0.32);
        addChord(events, clock, sb + 4, 'epiano', chords[cNext], 3.6, 0.3);
      }

      /* Warm bass */
      if (isFinalAct1) {
        addNote(events, clock, sb, 'bass', bassRoots[2], 1.9, 0.38);
        addNote(events, clock, sb + 2.0, 'bass', bassRoots[3], 1.9, 0.34);
        addNote(events, clock, sb + 4, 'bass', bassRoots[0], 2.0, 0.38);
        addNote(events, clock, sb + 6, 'bass', bassRoots[0], 1.8, 0.34);
      } else {
        addNote(events, clock, sb, 'bass', bassRoots[cIdx], 2.2, 0.38);
        addNote(events, clock, sb + 2.5, 'bass', bassRoots[cIdx] + 7, 1.2, 0.3);
        addNote(events, clock, sb + 4, 'bass', bassRoots[cNext], 2.2, 0.38);
        addNote(events, clock, sb + 6, 'bass', bassRoots[cNext] + 5, 1.5, 0.32);
      }

      /* Lo-fi swing drum groove with subtle beat accenting */
      var b;
      for (b = 0; b < 8; b++) {
        if (b === 0 || b === 4) {
          addEvent(events, clock, sb + b, 'kick', { vol: b === 0 ? 0.54 : 0.48 });
        }
        if (b === 1 || b === 3 || b === 5 || b === 7) {
          addEvent(events, clock, sb + b, 'hihat', {
            open: false,
            accent: (b === 1 || b === 5),
            vol: (b === 1 || b === 5) ? 0.17 : 0.135
          });
        }
        if (b === 2 || b === 6) {
          addEvent(events, clock, sb + b, 'snare', { vol: b === 6 ? 0.36 : 0.32 });
        }
      }
      addEvent(events, clock, sb + 2.6, 'kick', { vol: 0.38 });
      addEvent(events, clock, sb + 6.6, 'hihat', { open: true, vol: 0.16 });

      /* Enter nostalgic Rhodes melody from phrase 2 onwards */
      if (i >= 2) {
        var melIdx = (i - 2) % melodies.length;
        var mel = melodies[melIdx];
        var m;
        for (m = 0; m < mel.length; m++) {
          var melPitch = mel[m][1];
          if (melIdx === 3 && !isFinalAct1 && m === mel.length - 1) {
            melPitch = 67; /* G4 over C9 on non-final phrases */
          }
          addNote(events, clock, sb + mel[m][0], 'epiano', melPitch, mel[m][2], 0.24);
        }
      }
    }

    events.sort(function (a, b) { return a.time - b.time; });
    var notes = compileNotesFromPhrases(phrases, clock);
    var totalBeats = 2 + phrases.length * 8 + 2;

    return {
      id: 'act1',
      actNumber: 1,
      code: '01',
      shortName: '陈叔 · 夜班司机',
      title: '第一幕《陈叔 · 夜班出租车司机》',
      patientName: '陈叔',
      ageRole: '52岁 · 夜班出租车司机',
      bpmLabel: '96 BPM',
      genreLabel: '温柔 Lo-Fi 摇摆',
      mechanicTag: '7拍 · 危急双拍',
      mechanicDesc: '听清 1-6 拍，第 7 拍按下除颤！3/6 连完美触发超频回血，末段含 6.5+7 双拍高潮。',
      accentColor: '#2ef2a4',
      themeColor: '#f7b754',
      portraitId: 'chen',
      keyRootMidi: 65,
      finalKeyRootMidi: 65,
      isMinor: false,
      dualTrack: false,
      zoomPulse: false,
      storyLines: [
        { speaker: '值班护士', text: '陈叔连开了十四个钟头夜班，刚把车停在急诊灯箱下就胸闷滑下了座椅。', isDoctor: false },
        { speaker: '陈叔', text: '大夫……别让我睡过头……明早七点，我还得送闺女去高考考场呢……', isDoctor: false },
        { speaker: '07号医生(你)', text: '交给我。跟着转向灯和心电声，数到第七拍——我把你的心跳稳回来。', isDoctor: true }
      ],
      echoSub: '心率恢复平稳 · 72 BPM',
      echoText: '监护仪重新亮起温润的翡翠色。陈叔醒来后倒了半杯冒着热气的桂圆红枣茶，轻轻塞进你掌心，触到你指尖却微微一怔：“大夫您手这么冰，也熬了一整宿吧？趁热喝一口，天亮送闺女前我还在楼下歇会儿。”',
      failEchoText: '陈叔隔着雨声轻声安慰：“大夫别急，慢慢来。”听清 1-2-3-4-5-6 的清脆节拍，等脉冲抵达第 7 拍靶心时稳稳按下；若耳机有延迟，可在设置微调音画偏移。',
      clock: clock,
      phrases: phrases,
      notes: notes,
      audioEvents: events,
      duration: clock.beatToSec(totalBeats)
    };
  }

  /* ==================== ACT 2: LIN XIAOMAN (110 BPM STRING FUNK) ==================== */
  function buildAct2() {
    var clock = buildTempoClock([{ startBeat: 0, bpm: 110 }]);
    var modes = [
      'standard', 'standard', 'double', 'standard', 'double',
      'double', 'standard', 'double', 'standard', 'double', 'double'
    ];
    var subtitles = [
      '大提琴低音起弓，先稳住 110 BPM 的弦乐律动',
      '琴房灯光有些晃眼……留意下一乐句的急促双拍！',
      '急促连搏！6.5 拍与 7 拍轻快连按两下！',
      '很好！她紧握琴弓的指节开始慢慢放松',
      '连搏再来！接住她 6.5 与 7 拍的急促换气！',
      '连续快板！像大提琴顿弓一样果断连击！',
      '“每一次彩排，我都怕自己在终考漏掉那半拍……”',
      '6.5 & 7！别慌，你的节拍就是她的定音鼓！',
      '“原来慌乱漏掉半拍时，也会有人稳稳接住我……”',
      '高潮连搏！让琴弓与心跳同频起飞！',
      '最后一次华丽连搏，完成这场生命独奏！'
    ];
    var phrases = [];
    var i;
    for (i = 0; i < modes.length; i++) {
      phrases.push({
        index: i,
        startBeat: 2 + i * 8,
        endBeat: 10 + i * 8,
        track: 0,
        mode: modes[i],
        tutorial: false,
        blackoutStart: 0,
        keyRootMidi: 62,
        isMinor: true,
        subtitle: subtitles[i]
      });
    }

    var events = [];
    addEvent(events, clock, 0, 'kick', { vol: 0.5 });
    addEvent(events, clock, 0.5, 'hihat', { open: false, vol: 0.16 });
    addEvent(events, clock, 1, 'snare', { vol: 0.36 });
    addEvent(events, clock, 1.5, 'hihat', { open: true, vol: 0.18 });

    var chords = [
      [50, 53, 57, 60], /* Dm7 */
      [46, 50, 53, 57], /* Bbmaj7 */
      [43, 46, 50, 53], /* Gm7 */
      [45, 49, 52, 55]  /* A7 */
    ];
    var bassRoots = [38, 34, 43, 45];
    var celloRiffs = [
      [[0, 62, 1.5], [1.5, 65, 1], [2.5, 69, 1.5], [4, 67, 1.5], [5.5, 65, 0.5], [6, 62, 1.5]],
      [[0, 65, 1.5], [2, 69, 1], [3, 70, 1], [4, 69, 1.5], [5.5, 67, 0.5], [6, 64, 1.5]],
      [[0, 65, 1.5], [1.5, 69, 1], [3, 74, 1], [4, 72, 1.5], [5.5, 69, 0.5], [6, 74, 1.5]],
      [[0, 69, 1], [1, 67, 1], [2, 65, 1.5], [4, 61, 1.5], [5.5, 64, 0.5], [6, 69, 1.8]]
    ];

    for (i = 0; i < phrases.length; i++) {
      var p = phrases[i];
      var sb = p.startBeat;
      var cIdx = (i * 2) % 4;
      var cNext = (i === phrases.length - 1) ? 0 : ((cIdx + 1) % 4);

      addPhraseCountCues(events, clock, p, 50, 'standard');

      /* Expressive cello chord pad (clean 4-chord barline advance, tonic Dm7 close) */
      addChord(events, clock, sb, 'cello', chords[cIdx], 3.8, 0.28);
      addChord(events, clock, sb + 4, 'cello', chords[cNext], 3.6, 0.26);

      /* Funk bassline */
      var r = bassRoots[cIdx];
      var rNext = bassRoots[cNext];
      addNote(events, clock, sb, 'funkbass', r, 0.9, 0.44);
      addNote(events, clock, sb + 1.5, 'funkbass', r + 12, 0.6, 0.34);
      addNote(events, clock, sb + 2.5, 'funkbass', r + 7, 0.8, 0.38);
      addNote(events, clock, sb + 4, 'funkbass', rNext, 0.9, 0.44);
      addNote(events, clock, sb + 5.5, 'funkbass', cNext === 1 ? (rNext + 11) : (rNext + 10), 0.5, 0.36);
      addNote(events, clock, sb + 6, 'funkbass', rNext + 12, 1.0, 0.4);

      /* Crisp string-funk drums with beat accenting */
      var b;
      for (b = 0; b < 8; b++) {
        addEvent(events, clock, sb + b, 'hihat', {
          open: false,
          accent: (b === 0 || b === 4),
          vol: (b === 0 || b === 4) ? 0.175 : 0.145
        });
        addEvent(events, clock, sb + b + 0.5, 'hihat', { open: (b === 3), vol: (b === 3) ? 0.13 : 0.1 });
        if (b === 0 || b === 3 || b === 4) {
          addEvent(events, clock, sb + b, 'kick', { vol: b === 0 ? 0.54 : 0.49 });
        }
        if (b === 2 || b === 6) {
          addEvent(events, clock, sb + b, 'snare', { vol: b === 6 ? 0.4 : 0.36 });
        }
      }
      if (p.mode === 'double') {
        addEvent(events, clock, sb + 5.5, 'snare', { vol: 0.32 });
      }

      /* Cello solo riff */
      var riff = celloRiffs[i % 4];
      var m;
      for (m = 0; m < riff.length; m++) {
        addNote(events, clock, sb + riff[m][0], 'cello', riff[m][1], riff[m][2], 0.25);
      }
    }

    events.sort(function (a, b) { return a.time - b.time; });
    var notes = compileNotesFromPhrases(phrases, clock);
    var totalBeats = 2 + phrases.length * 8 + 2;

    return {
      id: 'act2',
      actNumber: 2,
      code: '02',
      shortName: '林小满 · 大提琴手',
      title: '第二幕《林小满 · 琴房大提琴手》',
      patientName: '林小满',
      ageRole: '20岁 · 音乐学院大提琴手',
      bpmLabel: '110 BPM',
      genreLabel: '优雅弦乐放克',
      mechanicTag: '急促双拍 6.5&7',
      mechanicDesc: '当轨道亮起青色【连 6.5】标记时，在 6.5 拍与第 7 拍轻快连按两下，接住她急促的琴弓呼吸！',
      accentColor: '#38e4ff',
      themeColor: '#f7b754',
      portraitId: 'xiaoman',
      keyRootMidi: 62,
      finalKeyRootMidi: 62,
      isMinor: true,
      dualTrack: false,
      zoomPulse: false,
      storyLines: [
        { speaker: '值班护士', text: '林小满是从音乐学院琴房赶来的，明早毕业独奏终考，刚拉到快板就突发阵发性心悸。', isDoctor: false },
        { speaker: '林小满', text: '刚才拉到快板，心脏突然像断了弦一样连跳了两下……我怕明早连琴弓都握不稳……', isDoctor: false },
        { speaker: '07号医生(你)', text: '深呼吸，小满。那是过度紧绷引来的急促连搏——别怕漏拍，我来接住你的每一次换气。', isDoctor: true }
      ],
      echoSub: '窦性心律恢复 · 弦音安定',
      echoText: '紧绷的肩膀终于松了下来。小满接过病历单时，目光悄悄落在你手背上：“您刚才按除颤键的指尖也在发颤呢……原来慌乱漏掉半拍时，有人稳稳接住你，就是最动听的和弦。”她在走廊长椅抱紧琴盒坐下，轻声说等天亮再回琴房。',
      failEchoText: '小满轻轻放稳琴弓：“没关系，漏掉的那半拍我们再合一次。”看到青色【连 6.5】标记时，在 6.5 拍与第 7 拍轻快连按两下，就能接住她的换气。',
      clock: clock,
      phrases: phrases,
      notes: notes,
      audioEvents: events,
      duration: clock.beatToSec(totalBeats)
    };
  }

  /* ==================== ACT 3: GRANDPA GU (102 BPM MUSIC BOX WALTZ) ==================== */
  function buildAct3() {
    var clock = buildTempoClock([{ startBeat: 0, bpm: 102 }]);
    /* blackoutStart: local beat where monitor veil covers beats 4..7 */
    var blackouts = [0, 0, 0, 4.7, 3.6, 3.6, 0, 3.6, 3.6, 3.6, 0];
    var subtitles = [
      '老怀表轻轻摇摆，先用身体记住这 102 BPM 的滴答声',
      '八音盒响起，这是顾爷爷与老伴最爱的老巷圆舞曲',
      '记牢每拍间隔——很快监护屏就会出现记忆断片！',
      '信号微断！跟着怀表滴答，在心中数完 5 - 6 - 7！',
      '白雾漫上视野！闭眼听怀表滴答，默数 4 - 5 - 6 - [7]！',
      '不要怀疑耳朵，你的内心节拍比眼睛更准！',
      '记忆短暂清晰——老伴微笑着坐在修表台边',
      '雪花又起……握紧怀表，听着滴答数到第七拍！',
      '“一、二、三、四、五、六……” 怀表从未停摆！',
      '最后一次穿过雪花雾霭，把顾爷爷带回温暖人间！',
      '雪花彻底消散！老怀表的金色齿轮在晨意里稳稳转动！'
    ];
    var phrases = [];
    var i;
    for (i = 0; i < blackouts.length; i++) {
      phrases.push({
        index: i,
        startBeat: 2 + i * 8,
        endBeat: 10 + i * 8,
        track: 0,
        mode: 'standard',
        tutorial: false,
        blackoutStart: blackouts[i],
        keyRootMidi: 60,
        isMinor: false,
        subtitle: subtitles[i]
      });
    }

    var events = [];
    addEvent(events, clock, 0, 'watch', { tickType: 'tick', vol: 0.5 });
    addEvent(events, clock, 1, 'watch', { tickType: 'tock', vol: 0.45 });

    /* Cmaj7 - Am7 - Fmaj7 - G7 */
    var arps = [
      [60, 64, 67, 71, 72, 71, 67, 64],
      [57, 60, 64, 67, 69, 67, 64, 60],
      [53, 57, 60, 64, 65, 64, 60, 57],
      [55, 59, 62, 65, 67, 65, 62, 59]
    ];
    var bassRoots = [48, 45, 41, 43];
    var boxMelodies = [
      [[0, 76, 1.4], [2, 74, 0.9], [3, 72, 1.5], [5, 71, 1.0], [6, 72, 1.8]],
      [[0, 72, 1.4], [2, 76, 0.9], [3, 79, 1.4], [5, 76, 1.0], [6, 74, 1.8]],
      [[0, 77, 1.4], [2, 76, 0.9], [3, 72, 1.4], [5, 69, 1.0], [6, 72, 1.8]],
      [[0, 74, 1.4], [2, 76, 0.9], [3, 74, 1.4], [5, 71, 1.0], [6, 72, 2.0]]
    ];

    for (i = 0; i < phrases.length; i++) {
      var p = phrases[i];
      var sb = p.startBeat;
      var cIdx = i % 4;
      var arp = arps[cIdx];

      addPhraseCountCues(events, clock, p, 48, 'watch');

      /* Gentle waltz triple-lilt accompaniment (0, +0.33, +0.67 feel) */
      var b;
      for (b = 0; b < 8; b++) {
        addNote(events, clock, sb + b, 'musicbox', arp[b % arp.length], 0.8, 0.2);
        addNote(events, clock, sb + b + 0.333, 'musicbox', arp[(b + 2) % arp.length], 0.55, 0.13);
        addNote(events, clock, sb + b + 0.666, 'musicbox', arp[(b + 1) % arp.length], 0.55, 0.12);
        if (b === 0 || b === 4) {
          addNote(events, clock, sb + b, 'epiano', bassRoots[cIdx], 3.5, 0.24);
          addEvent(events, clock, sb + b, 'kick', { vol: 0.32 });
        }
        if (b === 2 || b === 6) {
          addEvent(events, clock, sb + b, 'rim', { vol: 0.18 });
        }
      }

      /* Sparkling music box melody */
      var mel = boxMelodies[cIdx];
      var m;
      for (m = 0; m < mel.length; m++) {
        addNote(events, clock, sb + mel[m][0], 'musicbox', mel[m][1], mel[m][2], 0.24);
      }
    }

    /* Warm tonic resolution cadence (Cmaj7) */
    var act3CadBeat = 2 + phrases.length * 8;
    addChord(events, clock, act3CadBeat, 'epiano', [48, 52, 55, 59, 64], 2.2, 0.28);
    addNote(events, clock, act3CadBeat, 'musicbox', 72, 2.0, 0.22);
    addNote(events, clock, act3CadBeat + 0.16, 'musicbox', 76, 1.85, 0.19);
    addNote(events, clock, act3CadBeat + 0.32, 'musicbox', 79, 1.7, 0.16);
    addEvent(events, clock, act3CadBeat, 'watch', { tickType: 'tick', vol: 0.42 });

    events.sort(function (a, b) { return a.time - b.time; });
    var notes = compileNotesFromPhrases(phrases, clock);
    var totalBeats = 2 + phrases.length * 8 + 2.6;

    return {
      id: 'act3',
      actNumber: 3,
      code: '03',
      shortName: '顾爷爷 · 钟表匠',
      title: '第三幕《顾爷爷 · 老巷钟表匠》',
      patientName: '顾爷爷',
      ageRole: '78岁 · 老巷修表匠',
      bpmLabel: '102 BPM',
      genreLabel: '复古八音盒华尔兹',
      mechanicTag: '断片盲数',
      mechanicDesc: '后半段第 4、5、6 拍屏幕会出现信号断片遮罩——别慌，专心聆听怀表滴答，默数到第 7 拍按下！',
      accentColor: '#ffd166',
      themeColor: '#f7b754',
      portraitId: 'gu',
      keyRootMidi: 60,
      finalKeyRootMidi: 60,
      isMinor: false,
      dualTrack: false,
      zoomPulse: false,
      storyLines: [
        { speaker: '值班护士', text: '顾爷爷攥着铜怀表在诊室外坐了许久，说一阵阵头晕发花，连手边诊单都看不清了。', isDoctor: false },
        { speaker: '顾爷爷', text: '奇怪……我明明记得今天要去老槐树下接阿兰……可刚才那几秒，眼前全起了白雾，只剩怀表还在滴答响……', isDoctor: false },
        { speaker: '07号医生(你)', text: '顾爷爷别怕，眼前起白雾、监护屏也跟着发花，您怀表的滴答声一直都在——闭上眼，跟着声音数到七。', isDoctor: true }
      ],
      echoSub: '记忆微光重现 · 怀表嘀嗒如常',
      echoText: '铜怀表稳稳走过凌晨三点。表盖内侧夹着老槐树下的泛黄合照，顾爷爷眼角泛着温柔笑意：“阿兰走之前，总爱坐在修表台边替我数拍子——一、二、三、四、五、六、七。”他说外头夜露重，干脆在候诊长椅坐着等头班早车；起身前瞥见墙上停在三点的挂钟，又看向你按着胸口的手：“大夫，你的心跳比刚才急了半拍，别光顾着修别人的表呀。”',
      failEchoText: '顾爷爷笑着举起铜怀表：“别怕眼前起雾，耳朵比眼睛更准。”屏幕断片时放平呼吸，专心听怀表滴答，在心里默数 4-5-6-7。',
      clock: clock,
      phrases: phrases,
      notes: notes,
      audioEvents: events,
      duration: clock.beatToSec(totalBeats)
    };
  }

  /* ==================== ACT 4: A-ZHE (120 BPM NEON BREAKBEAT) ==================== */
  function buildAct4() {
    var clock = buildTempoClock([{ startBeat: 0, bpm: 120 }]);
    var modes = [
      'standard', 'standard', 'sync_early', 'sync_early',
      'standard', 'sync_late', 'sync_early', 'sync_late',
      'double', 'sync_early', 'sync_late', 'double'
    ];
    var subtitles = [
      '霓虹鼓点炸响！120 BPM 电子碎拍热身正拍 7！',
      '复健一整年憋着一口气——准备迎接半拍切分！',
      '抢半拍！霓虹靶心前移到了 [6.5 拍]！',
      '继续抢半拍 6.5！听 5.5 拍清脆反拍切入！',
      '回到正拍 7！感受张弛有度的街舞呼吸感',
      '滞空反拍！屏住呼吸，稳稳落在 [7.5 拍]！',
      '护膝再紧也不怯场——前抢 [6.5 拍]！',
      '悬空半拍定格——后落 [7.5 拍]！',
      '炫技连搏！6.5 & 7 连续炸场！',
      '“复健三百六十天，我还能回到聚光灯下！” [6.5]',
      '最后一记超帅滞空反拍 [7.5 拍]！',
      '像回到赛场压轴定格！6.5 & 7 踩出明早的全场欢呼！'
    ];
    var phrases = [];
    var i;
    for (i = 0; i < modes.length; i++) {
      phrases.push({
        index: i,
        startBeat: 2 + i * 8,
        endBeat: 10 + i * 8,
        track: 0,
        mode: modes[i],
        tutorial: false,
        blackoutStart: 0,
        keyRootMidi: 64,
        isMinor: true,
        subtitle: subtitles[i]
      });
    }

    var events = [];
    addEvent(events, clock, 0, 'kick', { vol: 0.56 });
    addEvent(events, clock, 0.5, 'hihat', { open: false, vol: 0.18 });
    addEvent(events, clock, 1, 'snare', { vol: 0.44 });
    addEvent(events, clock, 1.5, 'kick', { vol: 0.45 });

    /* E minor: Em7 - Cmaj7 - Am7 - B7 */
    var chords = [
      [52, 55, 59, 62],
      [48, 52, 55, 59],
      [45, 48, 52, 55],
      [47, 51, 54, 57]
    ];
    var bassRoots = [40, 36, 33, 35];
    var leadRiffs = [
      [[0, 76, 0.6], [0.75, 74, 0.6], [1.5, 71, 0.8], [3, 74, 0.8], [4, 76, 0.8], [5.5, 79, 0.6]],
      [[0, 79, 0.6], [1.5, 76, 0.8], [2.5, 74, 0.7], [4, 71, 0.8], [5.5, 75, 0.6]],
      [[0, 76, 0.7], [1, 74, 0.7], [2.5, 71, 0.8], [4, 72, 0.8], [5.5, 71, 0.6]],
      [[0, 76, 0.6], [1.5, 72, 0.8], [3, 69, 0.8], [4.5, 75, 0.9], [6, 78, 1.2]]
    ];

    for (i = 0; i < phrases.length; i++) {
      var p = phrases[i];
      var sb = p.startBeat;
      var cIdx = (i * 2) % 4;
      var cNext = (cIdx + 1) % 4;
      var r = bassRoots[cIdx];
      var rNext = bassRoots[cNext];

      addPhraseCountCues(events, clock, p, 52, 'standard');

      /* Punchy neon synth chord stabs (clean barline advance) */
      addChord(events, clock, sb, 'neosynth', chords[cIdx], 1.2, 0.2);
      addChord(events, clock, sb + 2.5, 'neosynth', chords[cIdx], 1.0, 0.17);
      addChord(events, clock, sb + 4, 'neosynth', chords[cNext], 1.4, 0.2);

      /* Breakbeat bass */
      addNote(events, clock, sb, 'funkbass', r, 0.8, 0.46);
      addNote(events, clock, sb + 1.5, 'funkbass', r + 7, 0.6, 0.36);
      addNote(events, clock, sb + 2.5, 'funkbass', r + 10, 0.7, 0.38);
      addNote(events, clock, sb + 4, 'funkbass', rNext, 0.8, 0.46);
      addNote(events, clock, sb + 5.5, 'funkbass', rNext + 12, 0.6, 0.4);

      /* Energetic breakbeat drums aligned to syncopated target beat */
      addEvent(events, clock, sb + 0, 'kick', { vol: 0.58 });
      addEvent(events, clock, sb + 1.5, 'kick', { vol: 0.46 });
      addEvent(events, clock, sb + 2, 'snare', { vol: 0.46 });
      addEvent(events, clock, sb + 3.5, 'kick', { vol: 0.42 });
      addEvent(events, clock, sb + 4, 'kick', { vol: 0.56 });
      if (p.mode === 'sync_early') {
        /* Move snare accent from Beat 7 (sb + 6) to 6.5 (sb + 5.5) */
        addEvent(events, clock, sb + 5.5, 'snare', { vol: 0.50 });
        addEvent(events, clock, sb + 6.5, 'kick', { vol: 0.36 });
      } else if (p.mode === 'sync_late') {
        /* Drop Beat 7 (sb + 6) snare for dramatic breath and land snare on 7.5 (sb + 6.5) */
        addEvent(events, clock, sb + 5.0, 'kick', { vol: 0.42 });
        addEvent(events, clock, sb + 6.5, 'snare', { vol: 0.52 });
      } else if (p.mode === 'double') {
        addEvent(events, clock, sb + 5.5, 'snare', { vol: 0.40 });
        addEvent(events, clock, sb + 6, 'snare', { vol: 0.48 });
      } else {
        addEvent(events, clock, sb + 5.5, 'kick', { vol: 0.44 });
        addEvent(events, clock, sb + 6, 'snare', { vol: 0.46 });
      }

      var h;
      for (h = 0; h < 16; h++) {
        addEvent(events, clock, sb + h * 0.5, 'hihat', {
          open: (h === 7 || h === 15),
          accent: (h % 4 === 0),
          vol: (h % 4 === 0) ? 0.175 : ((h % 2 === 0) ? 0.145 : 0.095)
        });
      }

      /* Neon lead synth (omit Beat-7 lead note on sync_late for a razor-sharp breath before 7.5) */
      var riff = leadRiffs[i % 4];
      var m;
      for (m = 0; m < riff.length; m++) {
        if (p.mode === 'sync_late' && Math.abs(riff[m][0] - 6) < 0.05) {
          continue;
        }
        addNote(events, clock, sb + riff[m][0], 'neosynth', riff[m][1], riff[m][2], 0.16);
      }
    }

    /* Triumphant tonic resolution cadence (Em9) */
    var act4CadBeat = 2 + phrases.length * 8;
    addChord(events, clock, act4CadBeat, 'neosynth', [52, 55, 59, 62, 66], 2.2, 0.24);
    addNote(events, clock, act4CadBeat, 'funkbass', 40, 2.0, 0.44);
    addEvent(events, clock, act4CadBeat, 'kick', { vol: 0.54 });
    addEvent(events, clock, act4CadBeat, 'hihat', { open: true, vol: 0.16 });

    events.sort(function (a, b) { return a.time - b.time; });
    var notes = compileNotesFromPhrases(phrases, clock);
    var totalBeats = 2 + phrases.length * 8 + 2.6;

    return {
      id: 'act4',
      actNumber: 4,
      code: '04',
      shortName: '阿哲 · 街舞少年',
      title: '第四幕《阿哲 · 街舞候场少年》',
      patientName: '阿哲',
      ageRole: '19岁 · 街舞复健舞者',
      bpmLabel: '120 BPM',
      genreLabel: '霓虹电子碎拍',
      mechanicTag: '半拍切分反拍',
      mechanicDesc: '盯紧霓虹靶心位置！除正拍 7 外，还会出现前抢【6.5 拍】与滞空反拍【7.5 拍】，跟着鼓点踩准错位！',
      accentColor: '#ff5666',
      themeColor: '#38e4ff',
      portraitId: 'azhe',
      keyRootMidi: 64,
      finalKeyRootMidi: 64,
      isMinor: true,
      dualTrack: false,
      zoomPulse: true,
      storyLines: [
        { speaker: '值班护士', text: '阿哲刚结束一年韧带复健，在赛场候场区热身太猛，心律一下子飙乱了。', isDoctor: false },
        { speaker: '阿哲', text: '韧带休养了一整年，刚才听见鼓点太燃，心跳直接飙错拍了……可这支复出舞我真想跳完！', isDoctor: false },
        { speaker: '07号医生(你)', text: '街舞最酷的本来就是意料之外的反拍错位。听紧鼓点，我把你这颗热血心脏踩回最强节奏！', isDoctor: true }
      ],
      echoSub: '爆发力律动回归 · 留院观察至破晓',
      echoText: '心率落回干脆利落的强拍。护士叮嘱阿哲在观察室留院到天亮，他把荧光护腕留在你值班桌上：“等天亮出院，复出第一支舞的头排，我留给你！”临出门他一把扶住晃神的你：“喂，大夫，你脸色比我还白——可别先倒下啊！”',
      failEchoText: '阿哲转了转鸭舌帽：“街舞本来就要多踩两遍才帅！”盯紧前抢【6.5】与滞空【7.5】的错位靶心，跟着碎拍鼓点再跳一次。',
      clock: clock,
      phrases: phrases,
      notes: notes,
      audioEvents: events,
      duration: clock.beatToSec(totalBeats)
    };
  }

  /* ==================== ACT 5: FINALE - DOCTOR 07 (112 -> 126 BPM ENSEMBLE) ==================== */
  function buildAct5() {
    /* Smooth tempo lift: 112 BPM -> 118 BPM (phrase 8) -> 126 BPM (phrase 10 dawn climax!) */
    var clock = buildTempoClock([
      { startBeat: 0, bpm: 112 },
      { startBeat: 2 + 8 * 8, bpm: 118 },
      { startBeat: 2 + 10 * 8, bpm: 126 }
    ]);

    var specs = [
      { track: 0, mode: 'standard', blackout: 0, cameo: 'chen', dualSync: false,
        sub: '凌晨五点零七分，过劳房颤袭来……先稳住你自己颤抖的翡翠心轨！' },
      { track: 1, mode: 'standard', blackout: 0, cameo: 'chen', dualSync: false,
        sub: '窗外双闪车灯亮起！陈叔握着红枣茶敲响转向灯替你打拍！' },
      { track: 0, mode: 'standard', blackout: 0, cameo: 'xiaoman', dualSync: false,
        sub: '小满抱起大提琴走近：“大夫，换我稳稳接住您慌乱的那半拍！”' },
      { track: 1, mode: 'double', blackout: 0, cameo: 'xiaoman', dualSync: false,
        sub: '窗外弦音连搏！6.5 & 7，小满的琴弓托起你发颤的指尖！' },
      { track: 0, mode: 'double', blackout: 0, cameo: 'xiaoman', dualSync: false,
        sub: '胸腔回应连搏！6.5 & 7，诊室内外两颗心开始共振！' },
      { track: 1, mode: 'standard', blackout: 4.5, cameo: 'gu', dualSync: false,
        sub: '顾爷爷把铜怀表贴在窗玻璃上：“像阿兰那样，替你数到七！”' },
      { track: 0, mode: 'standard', blackout: 3.6, cameo: 'gu', dualSync: false,
        sub: '白雾穿过诊室——窗外怀表与八音盒陪你默数 4-5-6-7！' },
      { track: 1, mode: 'sync_early', blackout: 0, cameo: 'azhe', dualSync: false,
        sub: '阿哲戴帽打响鼓点：“头排留给你，不许倒下！” [抢 6.5]' },
      { track: 0, mode: 'sync_early', blackout: 0, cameo: 'azhe', dualSync: false,
        sub: '心率提速 118 BPM！踩紧抢半拍 [6.5] 冲向破晓！' },
      { track: 1, mode: 'double', blackout: 0, cameo: 'all', dualSync: false,
        sub: '四位病友齐声合奏！6.5 & 7 全员托举冲刺 126 BPM！' },
      { track: 0, mode: 'double', blackout: 0, cameo: 'all', dualSync: true,
        sub: '破晓 126 BPM 双轨同频！6.5 & 7 五颗心奏响晨光交响！' },
      { track: 0, mode: 'standard', blackout: 0, cameo: 'all', dualSync: true,
        sub: '最后一拍——天亮了，守夜人也被稳稳接住！第 7 拍！' }
    ];

    var phrases = [];
    var i;
    for (i = 0; i < specs.length; i++) {
      phrases.push({
        index: i,
        startBeat: 2 + i * 8,
        endBeat: 10 + i * 8,
        track: specs[i].track,
        mode: specs[i].mode,
        tutorial: false,
        blackoutStart: specs[i].blackout,
        cameo: specs[i].cameo,
        dualSync: specs[i].dualSync,
        keyRootMidi: (i >= 10) ? 69 : 67,
        isMinor: false,
        subtitle: specs[i].sub
      });
    }

    var events = [];
    addEvent(events, clock, 0, 'kick', { vol: 0.5 });
    addEvent(events, clock, 0, 'blinker', { tickType: 'on', vol: 0.3 });
    addEvent(events, clock, 1, 'snare', { vol: 0.35 });
    addEvent(events, clock, 1, 'watch', { tickType: 'tock', vol: 0.35 });

    /* G Major -> A Major radiant key lift on phrases 10-11 */
    var gChords = [
      [55, 59, 62, 66], /* Gmaj7 */
      [52, 55, 59, 62], /* Em7 */
      [48, 52, 55, 59], /* Cmaj7 */
      [50, 54, 57, 60]  /* D7 */
    ];
    var gBass = [43, 40, 36, 38];

    var aChords = [
      [57, 61, 64, 68], /* Amaj7 */
      [54, 57, 61, 64], /* F#m7 */
      [50, 54, 57, 61], /* Dmaj7 */
      [52, 56, 59, 62]  /* E7 */
    ];
    var aBass = [45, 42, 38, 40];

    var dawnMels = [
      [[0, 71, 1.5], [2, 74, 1], [3, 76, 1.5], [5, 74, 1], [6, 79, 1.8]],
      [[0, 76, 1.5], [2, 74, 1], [3, 71, 1.5], [5, 74, 1], [6, 78, 1.8]],
      [[0, 79, 1.5], [2, 78, 1], [3, 74, 1.5], [5, 76, 1], [6, 79, 1.8]],
      [[0, 81, 1.2], [1.5, 79, 1], [3, 78, 1.5], [5, 74, 1], [6, 78, 1.8]]
    ];

    for (i = 0; i < phrases.length; i++) {
      var p = phrases[i];
      var sb = p.startBeat;
      var isKeyUp = (i >= 10);
      var keyRoot = isKeyUp ? 57 : 55;
      var chordSet = isKeyUp ? aChords : gChords;
      var bassSet = isKeyUp ? aBass : gBass;
      var cIdx = (i * 2) % 4;
      var cNext = (cIdx + 1) % 4;
      var cameo = p.cameo;

      var cueStyle = 'standard';
      if (cameo === 'chen') cueStyle = 'blinker';
      if (cameo === 'gu') cueStyle = 'watch';
      addPhraseCountCues(events, clock, p, keyRoot, cueStyle);

      /* Rebalance Act 5 Phrase 9-11 gains so full ensemble peaks stay clean and open */
      var isFinaleStack = (i >= 9);
      var epVol = isFinaleStack ? 0.19 : 0.27;
      var celloVol = isFinaleStack ? 0.16 : 0.21;
      var boxArpVol = isFinaleStack ? 0.115 : 0.155;
      var neoVol = isFinaleStack ? 0.115 : 0.155;
      var symVol = isFinaleStack ? 0.20 : 0.24;
      var bassGain = isFinaleStack ? 0.34 : 0.41;
      var kickGain = isFinaleStack ? 0.45 : 0.52;
      var snareGain = isFinaleStack ? 0.35 : 0.41;

      /* Base ensemble harmony (staggered voicings on finale stack to prevent Beat-1 pile-up!) */
      if (isFinaleStack) {
        addChord(events, clock, sb, 'epiano', [chordSet[cIdx][1], chordSet[cIdx][2], chordSet[cIdx][3]], 3.5, epVol);
        addChord(events, clock, sb + 4, 'epiano', [chordSet[cNext][1], chordSet[cNext][2], chordSet[cNext][3]], 3.4, epVol);
      } else {
        addChord(events, clock, sb, 'epiano', chordSet[cIdx], 3.8, epVol);
        addChord(events, clock, sb + 4, 'epiano', chordSet[cNext], 3.6, epVol);
      }

      /* Layer instruments as each patient joins! */
      if (i >= 2) {
        if (isFinaleStack) {
          /* Open fifth cello anchor under full dawn strings keeps low-mids spacious */
          addChord(events, clock, sb, 'cello', [chordSet[cIdx][0], chordSet[cIdx][2]], 3.6, celloVol);
          addChord(events, clock, sb + 4, 'cello', [chordSet[cNext][0], chordSet[cNext][2]], 3.4, celloVol);
        } else {
          addChord(events, clock, sb, 'cello', chordSet[cIdx], 3.8, celloVol);
          addChord(events, clock, sb + 4, 'cello', chordSet[cNext], 3.6, celloVol);
        }
      }
      if (i >= 5) {
        var bIdx;
        for (bIdx = 0; bIdx < 8; bIdx++) {
          var arChord = (bIdx < 4) ? chordSet[cIdx] : chordSet[cNext];
          var arNote = arChord[bIdx % 4] + 12;
          /* On finale stack, glitter on off-beats so Beat 1 & 5 stay open for melody & dawn strings */
          var arOffset = isFinaleStack ? (bIdx + 0.5) : bIdx;
          addNote(events, clock, sb + arOffset, 'musicbox', arNote, 0.7, boxArpVol);
        }
      }
      if (i >= 7) {
        /* Syncopated neon stabs on +1.5 & +4.5 avoid colliding with Beat-1 / Beat-5 downbeat pile-up */
        addChord(events, clock, sb + 1.5, 'neosynth', chordSet[cIdx], 1.1, neoVol);
        addChord(events, clock, sb + 4.5, 'neosynth', chordSet[cNext], 1.1, neoVol);
      }
      if (i >= 9) {
        /* Full dawn strings swell following both half-phrase chords */
        addChord(events, clock, sb, 'symphony', chordSet[cIdx], 3.8, symVol);
        addChord(events, clock, sb + 4, 'symphony', chordSet[cNext], 3.6, symVol);
      }

      /* Bassline */
      var r = bassSet[cIdx];
      var r2 = bassSet[cNext];
      addNote(events, clock, sb, 'funkbass', r, 1.4, bassGain);
      addNote(events, clock, sb + 2, 'funkbass', r + 7, 1.4, bassGain * 0.86);
      addNote(events, clock, sb + 4, 'funkbass', r2, 1.4, bassGain);
      addNote(events, clock, sb + 6, 'funkbass', r2 + 12, 1.4, bassGain * 0.9);

      /* Drums escalating across phases */
      var b;
      for (b = 0; b < 8; b++) {
        if (b === 0 || b === 4 || (i >= 7 && (b === 3 || b === 5))) {
          addEvent(events, clock, sb + b, 'kick', { vol: kickGain });
        }
        if (b === 2 || (b === 6 && p.mode !== 'sync_early')) {
          addEvent(events, clock, sb + b, 'snare', { vol: snareGain });
        }
        addEvent(events, clock, sb + b, 'hihat', {
          open: false,
          accent: (b === 0 || b === 4),
          vol: isFinaleStack ? ((b === 0 || b === 4) ? 0.14 : 0.115) : ((b === 0 || b === 4) ? 0.165 : 0.14)
        });
        if (i >= 7) {
          addEvent(events, clock, sb + b + 0.5, 'hihat', { open: (b === 7), vol: isFinaleStack ? 0.095 : 0.115 });
        }
      }
      if (p.mode === 'double') {
        addEvent(events, clock, sb + 5.5, 'snare', { vol: isFinaleStack ? 0.31 : 0.35 });
      } else if (p.mode === 'sync_early') {
        addEvent(events, clock, sb + 5.5, 'snare', { vol: isFinaleStack ? 0.38 : 0.44 });
      }

      /* Soaring ensemble melody */
      var mel = dawnMels[i % 4];
      var m;
      var transpose = isKeyUp ? 2 : 0;
      for (m = 0; m < mel.length; m++) {
        var inst = (cameo === 'gu') ? 'musicbox' : ((cameo === 'xiaoman') ? 'cello' : 'epiano');
        addNote(events, clock, sb + mel[m][0], inst, mel[m][1] + transpose, mel[m][2], isFinaleStack ? 0.20 : 0.23);
        if (i >= 9) {
          addNote(events, clock, sb + mel[m][0], 'musicbox', mel[m][1] + transpose + 12, mel[m][2], 0.11);
        }
      }
    }

    /* Triumphant sunrise resolution chord (A Major) */
    addChord(events, clock, 2 + phrases.length * 8, 'symphony', [57, 61, 64, 69, 73], 3.2, 0.28);

    events.sort(function (a, b) { return a.time - b.time; });
    var notes = compileNotesFromPhrases(phrases, clock);
    var totalBeats = 2 + phrases.length * 8 + 4;

    return {
      id: 'act5',
      actNumber: 5,
      code: '05',
      shortName: '07号医生 · 终章',
      title: '终章《07号值班医生（你自己）》',
      patientName: '07号医生',
      ageRole: '值班医生 · 破晓全员合奏',
      bpmLabel: '112→126 BPM',
      genreLabel: '全员合奏交响',
      mechanicTag: '双轨接力+全机制',
      mechanicDesc: '翡翠轨是你的心跳，琥珀轨是窗外四位病友的合奏接力！融合连搏、短盲数、抢半拍与 126 BPM 破晓提速，一律一键触发！',
      accentColor: '#2ef2a4',
      themeColor: '#ffd166',
      portraitId: 'doctor',
      keyRootMidi: 67,
      finalKeyRootMidi: 69,
      isMinor: false,
      dualTrack: true,
      zoomPulse: true,
      storyLines: [
        { speaker: '急诊室 · 05:07', text: '值班护士刚推着换药车去住院部巡房。守了一整夜的你突然眼前发黑，按住骤然失序的胸口，跌坐回值班桌旁……', isDoctor: false },
        { speaker: '窗外晨雾', text: '模糊视线里，急诊玻璃外亮起四道熟悉的身影——出租车转向灯、大提琴弓、铜怀表与荧光鸭舌帽在薄雾中齐齐举起。', isDoctor: false },
        { speaker: '四位病友', text: '大夫，你守了一整夜别人的心跳——现在天快亮了，换我们四个人替你数到第七拍！', isDoctor: true }
      ],
      echoSub: '晨光破晓 · 五颗心同频共振',
      echoText: '百叶窗透进第一缕金橘色朝阳。墙上那口老挂钟的指针仍静静停在凌晨三点，窗外的顾爷爷却隔着玻璃举起铜怀表，朝挂钟笑着比划了个“待会儿替你修”的手势。两条心电光轨终于汇成一条温润平稳的翡翠长波——你靠在窗边喝下温热的桂圆红枣茶，玻璃外四道挥手的身影镀着晨光。原来你一整夜托举过的每一颗心，都在黑夜尽头为你点亮了黎明。',
      failEchoText: '窗外四盏微光依然亮着：“大夫别怕，我们都在窗外替你数着拍子！”稳住呼吸，跟着翡翠与琥珀双轨接力，再冲一次破晓吧。',
      clock: clock,
      phrases: phrases,
      notes: notes,
      audioEvents: events,
      duration: clock.beatToSec(totalBeats)
    };
  }

  /* ==================== MULTI-ENDINGS ==================== */
  var ENDINGS = {
    true: {
      id: 'true',
      tier: '真结局 · 晨光满盈',
      title: '破晓交响',
      desc: '清晨七点，阳光斜斜漫过急诊室的白瓷砖。楼下传来两声温柔的启程喇叭，陈叔正载着女儿奔赴考场；病历夹里多出一张带着松香气息的毕业独奏会头排邀请卡；顾爷爷站在凳子上，把墙上停摆的老挂钟重新拨准了清晨七点；窗外树荫下，阿哲戴着荧光帽冲你跳完了一小段致谢的定格舞步。风拂过百叶窗，五颗平稳共振的心跳，合奏出这座城市最动人的破晓交响。'
    },
    warm: {
      id: 'warm',
      tier: '暖结局 · 平安交班',
      title: '清晨交班',
      desc: '漫长而炽热的夜班终于画上句号。换下白大褂时，交班桌上静静放着一杯刚被续满、仍冒热气的桂圆红枣茶，杯垫下整整齐齐压着四张字迹各异的便签——歪斜的出租车车牌号、一行手写五线谱、一枚画着齿轮的小怀表，还有一只涂鸦鸭舌帽。摘下听诊器望向初升的朝阳，你轻按胸口温稳的搏动，忽然明白：守夜的人，其实从来都不孤单。'
    },
    grit: {
      id: 'grit',
      tier: '坚韧结局 · 绝境生还',
      title: '心跳未停',
      desc: '这一夜有好几次，警报红光几乎吞没了整间诊室。指尖发麻、额角浸透冷汗，可你始终没有松开那枚带着余温的除颤键。清晨交班推开诊室门时，门缝旁静静摆着四样带着体温的小物——陈叔留下的保温杯、折了半页的大提琴乐谱、一枚温润的铜怀表链扣，还有一条亮着微光的荧光护腕。原来每一次几乎失拍的悬崖边，都是他们四个人在窗外把你牢牢拉了回来。只要心跳还在胸腔里执拗地跳动，任何深夜都终会迎来重新起拍的清晨。'
    }
  };

  var ACTS = [
    buildAct1(),
    buildAct2(),
    buildAct3(),
    buildAct4(),
    buildAct5()
  ];

  function getAct(index) {
    if (index < 0 || index >= ACTS.length) {
      return ACTS[0];
    }
    return ACTS[index];
  }

  function cloneActForPlay(index) {
    var src = getAct(index);
    var notesCopy = [];
    var i;
    for (i = 0; i < src.notes.length; i++) {
      var n = src.notes[i];
      notesCopy.push({
        id: n.id,
        phraseIndex: n.phraseIndex,
        track: n.track,
        dualSync: n.dualSync,
        localBeat: n.localBeat,
        beat: n.beat,
        time: n.time,
        type: n.type,
        label: n.label,
        tutorial: n.tutorial,
        judged: false,
        grade: null,
        errMs: 0
      });
    }
    return {
      id: src.id,
      actNumber: src.actNumber,
      code: src.code,
      shortName: src.shortName,
      title: src.title,
      patientName: src.patientName,
      ageRole: src.ageRole,
      bpmLabel: src.bpmLabel,
      genreLabel: src.genreLabel,
      mechanicTag: src.mechanicTag,
      mechanicDesc: src.mechanicDesc,
      accentColor: src.accentColor,
      themeColor: src.themeColor,
      portraitId: src.portraitId,
      keyRootMidi: src.keyRootMidi,
      finalKeyRootMidi: (typeof src.finalKeyRootMidi === 'number') ? src.finalKeyRootMidi : src.keyRootMidi,
      isMinor: !!src.isMinor,
      dualTrack: src.dualTrack,
      zoomPulse: src.zoomPulse,
      storyLines: src.storyLines,
      echoSub: src.echoSub,
      echoText: src.echoText,
      failEchoText: src.failEchoText || '',
      clock: src.clock,
      phrases: src.phrases,
      notes: notesCopy,
      audioEvents: src.audioEvents,
      duration: src.duration
    };
  }

  global.BeatSevenSongs = {
    ACTS: ACTS,
    ENDINGS: ENDINGS,
    getAct: getAct,
    cloneActForPlay: cloneActForPlay,
    midiToFreq: midiToFreq
  };
})(window);
