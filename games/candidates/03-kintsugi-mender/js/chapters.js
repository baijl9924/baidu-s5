(function (global) {
  'use strict';

  var FINISHES = {
    gold: {
      id: 'gold',
      name: '24K 鎏金',
      veinWord: '金纹',
      powderWord: '金粉',
      color: '#f3ca63',
      highlight: '#fff3c4',
      glow: 'rgba(243, 202, 99, 0.72)',
      tone: 'warm',
      summaryWord: '耀眼温热的鎏金'
    },
    silver: {
      id: 'silver',
      name: '月白素银',
      veinWord: '银纹',
      powderWord: '银粉',
      color: '#dce6ee',
      highlight: '#ffffff',
      glow: 'rgba(216, 232, 245, 0.68)',
      tone: 'serene',
      summaryWord: '克制清雅的素银'
    },
    vermilion: {
      id: 'vermilion',
      name: '朱漆嵌梅',
      veinWord: '朱漆纹',
      powderWord: '朱砂漆',
      color: '#df6550',
      highlight: '#ffbaab',
      glow: 'rgba(223, 101, 80, 0.68)',
      tone: 'vivid',
      summaryWord: '明朗热烈的朱漆'
    }
  };

  var NIGHTS = [
    {
      id: 0,
      nightLabel: '第一夜 · 1/5',
      relicName: '裂口青瓷茶碗',
      pieceName: '青瓷碎片',
      shape: 'bowl',
      shardCount: 3, // 难度递进：第1夜3片入门 -> 第2-3夜4片 -> 第4-5夜5片！
      baseColor: '#6fa89b',
      rimColor: '#a8d3c8',
      guest: '林外婆',
      mood: '细雨叩门',
      inscriptionShort: '岁岁安暖',
      inscription: '碗底刻字：「岁岁安暖 · 小满」',
      introLine: '「掌柜的，外孙女考去北方那天，临走给我泡完最后一杯茉莉茶，手一抖把这只老青瓷碗摔裂成了三片……她说回来买套新的，可我只认这一只。」',
      dustRevealLine: '拂去陈年茶渍，碗底露出浅浅的刻字「岁岁安暖 · 小满」——那是外孙女十岁学写字时笨拙刻下的。',
      shardLines: [
        '「她走那天行李箱拉链崩了，蹲在门口急得直哭，还是这碗热茶把她哄稳的。」',
        '「其实她不是不想留下来，年轻人的路总要往远方去。」',
        '「拼回来了……原来碎成三瓣，凑在一起还是圆的。」'
      ],
      goldTemplate: '温热的生漆顺着裂痕流淌，拂上{powder}的一瞬，残缺的瓷口竟长出一条温柔的{vein}。',
      choices: [
        {
          labelTemplate: '「这道{vein}最耐热，下回她回来还能喝您泡的茉莉茶。」',
          warmth: 2,
          keepsake: '一盒温热的桂花糖',
          replyTemplate: '林外婆接过碗轻轻摩挲着{vein}，眼角舒展开来：「对，碎过再补好的碗，比新碗更懂人心。掌柜的，这盒桂花糖留给你配茶。」',
          letterTemplate: '三天后门缝塞进明信片：北方下了初雪，外孙女在视频里盯着那只{vein}青瓷碗笑出了眼泪。'
        },
        {
          labelTemplate: '「裂痕不藏着，反倒借{vein}把这份牵挂照得更亮。」',
          warmth: 1,
          keepsake: '一小罐新炒茉莉茶',
          replyTemplate: '林外婆点点头，把茶碗裹进蓝印花布：「思念哪能藏得住。这罐新茶送你——对了，你铺门外挂的半块青玉铃，像极了我年轻时见过的老匠人手艺。」',
          letterTemplate: '外婆托人捎来纸条：谢谢你用{vein}把旧时光温柔留住。'
        }
      ]
    },
    {
      id: 1,
      nightLabel: '第二夜 · 2/5',
      relicName: '断角黑胶唱片盘',
      pieceName: '黑胶残片',
      shape: 'vinyl',
      shardCount: 4,
      baseColor: '#252933',
      rimColor: '#c95343',
      guest: '乐手阿泽',
      mood: '微醺骤雨',
      inscriptionShort: '雨巷四重奏',
      inscription: '盘心手写：「雨巷四重奏 · 唯一母盘」',
      introLine: '「听人说你什么都敢修？这是我们乐队攒了两年生活费压的第一张黑胶，昨晚在排练房大吵一架，我亲手把它摔成了四瓣……其实我后悔了。」',
      dustRevealLine: '软刷扫过密纹，暗红盘心浮出四个歪斜的签名与「雨巷四重奏」字样——当年写下绝不散伙的墨水仍微微发亮。',
      shardLines: [
        '「贝斯手要去深圳上班，鼓手家里催婚，只有我还死抱着这破吉他不放。」',
        '「我说他们背叛了梦想，其实最怕一个人留在排练房的是我自己。」',
        '「哪怕修好了放不出声音也行……我不想让那三年像垃圾一样被扫进撮箕。」',
        '「四片居然严丝合缝……那道裂口刚好切在副歌高潮的位置。」'
      ],
      goldTemplate: '在漆黑的音轨间描上一道星河般的{vein}，不再能转动发声的唱片，却凝固成了最滚烫的勋章。',
      choices: [
        {
          labelTemplate: '「放不出声音不要紧，带着这道{vein}约他们好好吃顿散伙饭吧。」',
          warmth: 2,
          keepsake: '一枚磨秃的吉他拨片',
          replyTemplate: '阿泽怔了半晌，忽然咧嘴笑出声：「哈，他们肯定骂我矫情……但我今晚就约他们！这枚旧拨片放你柜台镇店！」',
          letterTemplate: '一周后你收到一盘手机清唱小样，四个人齐声喊：“谢谢修物老板，新歌叫《{vein}里的副歌》！”'
        },
        {
          labelTemplate: '「乐队会散，但你们在二十岁发过的光已经和{vein}一起刻进盘里了。」',
          warmth: 1,
          keepsake: '半张手写和弦谱',
          replyTemplate: '阿泽把唱片抱在怀里深深鞠躬，留下一张手写和弦谱：「走前听老琴行提过，这条巷子当年有位姓沈的修玉老匠人，和你一样从不嫌弃碎东西。」',
          letterTemplate: '阿泽搬去海边城市做调音师，把那枚带{vein}的黑胶挂在了工作室最显眼的墙上。'
        }
      ]
    },
    {
      id: 2,
      nightLabel: '第三夜 · 3/5',
      relicName: '碎面青花珐琅怀表',
      pieceName: '珐琅碎面',
      shape: 'watch',
      shardCount: 4,
      baseColor: '#dce3eb',
      rimColor: '#3a5d93',
      guest: '老钟表匠陈师傅',
      mood: '深夜薄雾',
      inscriptionShort: '十点十分见',
      inscription: '表盖内刻：「致阿岚 · 十点十分见」',
      introLine: '「我修了一辈子表，却偏偏修不好妻子留下的这只珐琅面。十年前她走那天，我把表停在了十点十分；上个月失手摔碎成四片，我夜夜睡不着。」',
      dustRevealLine: '拂尽铜绿与微尘，表盘内圈「十点十分见」的细楷在暖灯下清晰如昨——那是他们初遇在渡口的时间。',
      shardLines: [
        '「她总笑我手里只有齿轮和发条，连约会都要精确到分秒。」',
        '「我一直以为，只要把指针永远停在十点十分，她就还在渡口等我。」',
        '「可前几天孙子问我，爷爷你的表为什么不走了，我突然答不上来。」',
        '「四片青花表盘合拢了，十点十分的指针还亮着，真好。」'
      ],
      goldTemplate: '一道细柔的{vein}横跨表盘，像替停滞十年的时光搭起一座桥——既留住了旧日，也允许明天继续往前走。',
      choices: [
        {
          labelTemplate: '「表盘借{vein}重圆了，明天试着给发条重新上一次弦吧。」',
          warmth: 2,
          keepsake: '一枚黄铜小齿轮',
          playTick: true,
          replyTemplate: '陈师傅眼眶发红，缓缓拧动表冠，清脆的“滴答”声时隔十年在木屋里重新响起，他把一枚黄铜小齿轮放在案头：「阿岚，我带孙子看江风去啦。」',
          letterTemplate: '晴日午后，陈师傅牵着小孙子从铺门前路过，笑着扬了扬那只重新走动的{vein}怀表。'
        },
        {
          labelTemplate: '「就让它伴着{vein}停在十点十分也无妨，怀念不必催促。」',
          warmth: 1,
          keepsake: '一枚旧发条书签',
          replyTemplate: '陈师傅长舒一口气，留下一枚旧发条书签：「谢谢你不逼我忘掉。老街旧档里记着，你师父当年留了半枚青玉，说等修完四件人心碎物便会重逢。」',
          letterTemplate: '陈师傅回信写道：停住的是指针，带着{vein}往前走的是心。'
        }
      ]
    },
    {
      id: 3,
      nightLabel: '第四夜 · 4/5',
      relicName: '断柄红泥朱壶',
      pieceName: '红泥碎片',
      shape: 'teapot',
      shardCount: 5,
      baseColor: '#b5563d',
      rimColor: '#e2a376',
      guest: '插画师苏禾',
      mood: '疲惫初霁',
      inscriptionShort: '画己所爱',
      inscription: '壶底落款：「画己所爱 · 2022」',
      introLine: '「对不起这么晚敲门……这是我刚毕业攒钱买的第一把红泥壶。刚才甲方第八次毙掉我的画稿，我一失手把它从画桌碰碎成了五片。我是不是根本不适合画画？」',
      dustRevealLine: '拂去干涸颜料与灰尘，壶心显出她刚毕业时亲手刻下的「画己所爱」四个字。',
      shardLines: [
        '「这两年每天都在照着流量模板改图，改到最后连我自己都认不出哪笔是我的。」',
        '「看着红泥壶碎在地上，我居然觉得……它跟我现在一模一样，空有一堆碎片。」',
        '「原来裂口对接上去，比我想象中要牢固得多。」',
        '「每一道磕碰都有它独一无二的形状，没有两片是一样的。」',
        '「你看，五片红泥重新立成圆壶了，一点也没有歪。」'
      ],
      goldTemplate: '温润红泥配着亮泽{vein}，昔日的磕碰不再是狼狈败笔，反而成了世间独一无二的笔触。',
      choices: [
        {
          labelTemplate: '「修物从不遮掩伤痕，这道{vein}就像你走过的弯路——独一无二。」',
          warmth: 2,
          keepsake: '一页雨夜旧物铺速写',
          replyTemplate: '苏禾盯着掌心发亮的朱泥壶，迅速在速写本上画下你的工作台撕下来留给你：「对啊！哪怕裂过，只要笔还在手里，就永远能画出自己的画！」',
          letterTemplate: '雨过天晴，苏禾寄来她独立出版的绘本，扉页画着那把缀满{vein}的红泥朱壶与雨夜暖灯。'
        },
        {
          labelTemplate: '「累了就先泡一壶热茶歇三天，让这道{vein}替你慢下来。」',
          warmth: 1,
          keepsake: '一张青玉草图明信片',
          replyTemplate: '苏禾轻笑着擦掉眼泪，把刚画的青玉草图留给你：「谢谢掌柜的，好久没听见有人让我歇一歇了。你看这张草图，像不像你柜台深处那半块残玉？」',
          letterTemplate: '苏禾休了半个月长假，寄来山间茶园明信片：谢谢那晚你用{vein}接住了快碎掉的我。'
        }
      ]
    },
    {
      id: 4,
      nightLabel: '第五夜 · 终章 5/5',
      relicName: '双合青云古玉佩',
      pieceName: '青玉残片',
      shape: 'jade',
      shardCount: 5,
      baseColor: '#76bca3',
      rimColor: '#c9f0df',
      guest: '铺门风铃与你自己',
      mood: '雨歇星明',
      inscriptionShort: '心暖即归处',
      inscription: '玉背合铭：「器碎犹可缮，心暖即归处」',
      introLine: '第五夜雨停了，再无来客敲门。工作台角落静静躺着前四位夜客留下的信物——{keepsakes}。看着它们，你终于鼓起勇气捧出师父当年留给你的那枚碎成五片的青云古玉。今晚，轮到你修补自己的那件旧物。',
      dustRevealLine: '拂去经年木屑与旧尘，残玉背面「心暖即归处」五个篆字在暖灯下温润生辉。',
      shardLines: [
        '外婆的青瓷碗让你记起：思念不必完整无瑕，带着裂纹也能盛满热茶。',
        '阿泽的黑胶盘让你记起：告别不是毁灭，曾并肩发光的岁月永不褪色。',
        '陈师傅的怀表让你记起：时间可以温柔停驻，也可以在准备好时重新滴答。',
        '苏禾的红泥壶让你记起：真正的匠心，是从不羞于展示曾经碎过的地方。',
        '五片残玉合而为一，原来师父留给你的从来不是一块破玉，而是一颗能接住缺憾的心。'
      ],
      goldTemplate: '最后一笔{vein}落下，青云玉佩重归圆满。檐外云散月出，巷口暖灯远远映着你的旧物铺。',
      choices: [
        {
          labelTemplate: '将合璧青玉挂上铺门，从此不论晴雨皆为有缘人点灯。',
          warmth: 2,
          keepsake: '铺门青玉风铃',
          replyTemplate: '晚风吹过檐下，缀着{vein}的青玉发出清越鸣响。你泡上一壶新茶，听见巷口再度传来轻快的脚步声。',
          letterTemplate: '从此，缀着{vein}的青云玉铃悬在檐下，旧巷尽头的金缮旧物铺成了一座不打烊的微光驿站。'
        },
        {
          labelTemplate: '把青玉收入锦囊，背起漆箱推门远行，去别处继续修补旧物。',
          warmth: 0,
          keepsake: '锦囊青云玉',
          replyTemplate: '你吹熄工作台上的暖灯，把四夜夜客留下的信物与{vein}漆盒一并装入行囊。下一场雨正在远方的山城落下。',
          letterTemplate: '木门虚掩，案头余着一缕{vein}清香与门牌字句：「行至水穷处，携艺缮山河。」'
        }
      ]
    }
  ];

  var ENDINGS = {
    golden_hall: {
      id: 'golden_hall',
      badge: '治愈真结局 · 1/3',
      title: '满室生金',
      hint: '多以温暖积极的寄语鼓舞夜客，并在第五夜选择挂玉留店继续点灯。',
      prose: '五夜雨落，五件旧物借你亲手描下的{toneSummary}重焕微光。林外婆寄来北方初雪的照片，阿泽把修好的黑胶挂进海边录音室，{watchEnding}，苏禾的独立绘本印上了你小铺的暖灯。而你以{jadeVein}亲手合璧的青云玉佩正悬在铺门之上——原来我们修补的从不只是瓷与玉，更是每一个曾以为自己再也好不起来的普通夜晚。'
    },
    river_of_light: {
      id: 'river_of_light',
      badge: '温润结局 · 2/3',
      title: '微光成河',
      hint: '以温柔留白与不催促的态度陪伴夜客，并在第五夜选择留守旧物铺。',
      prose: '你以克制而温柔的留白对待每一道裂痕，不强求彻底遗忘，也不催促破镜重圆。五件旧物带着你亲手描下的{toneSummary}流回人海，门檐下那枚缀着{jadeVein}的青云玉佩也在雨后轻声应和。或许世间本就没有毫无缺憾的圆满，但经你之手缝合过的岁月，都已拥有了继续向前的底气。'
    },
    wandering_craft: {
      id: 'wandering_craft',
      badge: '行者结局 · 3/3',
      title: '携艺远行',
      hint: '完成五夜修补后，在终章选择将青玉收入锦囊、背起漆箱远行他乡。',
      prose: '终章之夜你收好缀着{jadeVein}的合璧青玉与漆盒，推开雨后初霁的巷门走向远方。旧物铺虽暂时熄灯，陈列架上那五件流转着{toneSummary}的器物，早已化作你行囊里最沉实的回响。下一座城市的某个雨夜，仍会有人捧着心爱的碎片，等来一盏熟悉的暖灯。'
    }
  };

  global.KintsugiData = {
    FINISHES: FINISHES,
    NIGHTS: NIGHTS,
    ENDINGS: ENDINGS
  };
})(window);
