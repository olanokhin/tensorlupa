// TensorLupa — Copyright 2026 Alex Anokhin — Apache License 2.0 (LICENSE, NOTICE)
// Урок 1, «Тур по студии»: первое знакомство, бесплатно для всех. Это данные, а не код: проигрыватель (tour.js) и
// студия (editor.js, runTour) знают имена из этого файла.
//
// Шаг:
//   id       — имя шага (в счётчике тура и в проверке);
//   models   — для каких моделей шаг ('q3', 'q4'); без поля — для обеих;
//   anchor   — что подсветить: селектор, имя подсветки студии ('@имя') или их список;
//   prep     — подготовки студии перед шагом (имена: открыть панель, вкладку, нужный шаг истории…);
//   leave    — что вернуть при уходе с шага;
//   done     — событие студии, которое засчитывает задание и зажигает «Далее» (без него шаг только показывает);
//   live     — подсветка следит за окнами весь шаг; place — своё место карточки ('right-top', 'center');
//   title, body, task, after — тексты: { en, ru }, или по модели { q3: {…}, q4: {…} }, или список вариантов
//              [{ if: 'условие', en, ru }, …, { en, ru }] (берётся первый, чьё условие выполнено);
//              after — строка-реакция после задания, task — строка «Попробуйте».
// В текстах {имя} — число или слово из движка, никогда не вписанное руками; {имя|форма1|форма2|форма3} — число со
// словом в нужной форме (en: одна, много; ru: один, два, пять).
// Последний шаг: buttons — действия студии, links — уроки в Docs по тому, что человек видел.

export default {
  id: 'intro',
  steps: [
    {
      id: 'what', anchor: '#gen', prep: ['ready'],
      title: { en: 'A real language model, in your browser', ru: 'Настоящая языковая модель в браузере' },
      body: {
        q3: {
          en: 'This is micro-qwen3: the Qwen3 architecture rebuilt at {params} parameters, {ratio} times fewer than in the smallest Qwen3. It writes children’s stories from your three words. Nothing here is a mock-up: every number is computed right now, on your computer.',
          ru: 'Это micro-qwen3: архитектура Qwen3, собранная заново. В ней {params} параметров, в {ratio} раз меньше, чем в самой маленькой Qwen3. Она пишет детские истории по трём вашим словам. Здесь ничего не нарисовано: каждое число считается прямо сейчас, на вашем компьютере.',
        },
        q4: {
          en: 'This is micro-qwen4-UMoLT, a hybrid after the Qwen4 architecture: experts and a memory of fixed size. The loops are added on top, Qwen has none. It has {params} parameters, but each token wakes only {active} of them. Nothing here is a mock-up: every number is computed right now, on your computer.',
          ru: 'Это micro-qwen4-UMoLT, гибрид по образцу архитектуры Qwen4: эксперты и память постоянного размера. Петли добавлены сверху, в Qwen их нет. В нём {params} параметров, но каждый токен будит только {active} из них. Здесь ничего не нарисовано: каждое число считается прямо сейчас, на вашем компьютере.',
        },
      },
    },
    {
      id: 'story', anchor: '#story', prep: ['open:story'], done: 'cur.user',
      title: { en: 'The story, token by token', ru: 'История по токену' },
      body: {
        en: 'Each piece is a token: a word, part of a word or a sign. The model wrote this story one token at a time.',
        ru: 'Каждый кусочек это токен: слово, часть слова или знак. Модель написала эту историю по одному токену.',
      },
      task: { en: 'Click any token to jump to the moment it was chosen.', ru: 'Щёлкните любой токен, чтобы перейти в момент, когда он был выбран.' },
      after: {
        en: 'That is “{tok}”, token {k} of {n}. Every panel now shows this exact moment.',
        ru: 'Это «{tok}», токен {k} из {n}. Все панели теперь показывают ровно этот момент.',
      },
    },
    {
      // место для сравнения кандидатов (B4): здесь появится задание «щёлкните фаворита» и реакция со слоем, где пара разошлась
      id: 'logits', anchor: ['#logits', '#story'], prep: ['open:logits', 'open:story', 'cur:notFavourite'],
      title: { en: 'How it picks the next token', ru: 'Как выбирается следующий токен' },
      body: [
        { if: 'favWon',
          en: 'At every step the model scores all {vocab} tokens it knows. Here are the top five. Here the favourite “{out}” won with {pOut}%. It usually does, but the choice is a weighted random draw.',
          ru: 'На каждом шаге модель оценивает все {vocab} токенов, которые знает. Здесь пять лучших. Здесь фаворит «{out}» победил с {pOut}%. Так бывает чаще всего, но выбор устроен как взвешенный жребий.' },
        { en: 'At every step the model scores all {vocab} tokens it knows. Here are the top five. The favourite “{top}” had {pTop}%, yet the model wrote “{out}” with {pOut}%: the choice is a weighted random draw.',
          ru: 'На каждом шаге модель оценивает все {vocab} токенов, которые знает. Здесь пять лучших. У фаворита «{top}» было {pTop}%, а модель написала «{out}» с {pOut}%: выбор устроен как взвешенный жребий.' },
      ],
    },
    {
      // стоим на первом токене ответа: контекст (промпт) не меняется, и видно, как температура сплющивает и заостряет
      // одно и то же распределение. При уходе температура и демо-история возвращаются
      id: 'temp', anchor: ['@sampling', '#story', '#logits'], prep: ['open:story', 'open:logits', 'open:sampling', 'temp:remember', 'cur:firstGen'],
      leave: ['temp:restore'], done: 'set.temperature',
      title: { en: 'Try it: temperature', ru: 'Попробуйте: температура' },
      body: {
        en: 'Temperature decides how bold the draw is. We stand on the first word of the answer, so the context stays the same.',
        ru: 'Температура решает, насколько смел жребий. Мы стоим на первом слове ответа, поэтому контекст не меняется.',
      },
      task: { en: 'Drag the temperature slider left and right.', ru: 'Подвиньте ползунок температуры влево и вправо.' },
      after: {
        en: 'At {T} the favourite gets {pTop}%. Low temperature sharpens the bars, high flattens them, and the story rewrites itself. On Next we put {T0} back.',
        ru: 'При {T} у фаворита {pTop}%. Низкая температура заостряет столбики, высокая выравнивает, а история переписывается. По «Далее» мы вернём {T0}.',
      },
    },

    // ---------------------------------------------------------------- micro-qwen3: слои и внимание
    {
      id: 'layers', models: ['q3'], anchor: '#view-model', prep: ['tab:model', 'view:3d', 'cur:notFavourite'], done: 'model.plate',
      title: { en: 'Through the layers', ru: 'Сквозь слои' },
      body: {
        en: 'The token enters on the left, passes {layers|layer|layers} and comes out on the right as a prediction. The numbers above are the score of “{out}”: every block adds to it or takes away.',
        ru: 'Токен входит слева, проходит {layers|слой|слоя|слоёв} и справа выходит предсказанием. Числа сверху это счёт слова «{out}»: каждый блок что-то прибавляет или отнимает.',
      },
      task: [
        { if: 'no3d', en: '', ru: '' },
        { en: 'Click a plate to see the steps inside it.', ru: 'Щёлкните по пластине, чтобы увидеть шаги внутри неё.' },
      ],
      after: {
        en: '“{plate}”: its tiles now stand out as columns, and the card on the right tells what this block does.',
        ru: '«{plate}»: её плитки встали столбиками, а карточка справа рассказывает, что делает этот блок.',
      },
    },
    {
      id: 'heads', models: ['q3'], anchor: ['#view-attn', '#story'], prep: ['tab:attn', 'attn:none'], done: 'attn.head',
      title: { en: 'Where the model looks', ru: 'Куда смотрит модель' },
      body: {
        en: '{strips} strips, one per attention head: {layers|layer|layers} with {heads|head|heads} each. A bar shows how much the current token looks at one earlier token.',
        ru: '{strips} полос, по одной на голову attention: {layers|слой|слоя|слоёв} по {heads|голове|головы|голов}. Столбик показывает, сколько внимания текущий токен отдаёт одному из прошлых.',
      },
      task: { en: 'Click a strip to pick a head.', ru: 'Щёлкните по полосе, чтобы выбрать голову.' },
      after: {
        en: 'Head {head} of layer {headLayer} looks most at “{headTok}”. The story is tinted with its weights: the brighter, the more attention.',
        ru: 'Голова {head} слоя {headLayer} больше всего смотрит на «{headTok}». История окрашена её весами: чем ярче, тем больше внимания.',
      },
    },

    // ---------------------------------------------------------------- micro-qwen4-UMoLT: счёт, эксперты, память, петля
    {
      id: 'score', models: ['q4'], anchor: '#view-model', prep: ['tab:model', 'view:schema', 'cur:notFavourite'], leave: ['view:back'], done: 'q4.experts',
      title: { en: 'Where the score comes from', ru: 'Откуда берётся счёт' },
      body: {
        en: 'The written token “{out}” got its score in parts: the embedding, then in each of {layers} layers a mixer and the experts. Each bar starts where the previous one ended.',
        ru: 'Написанный токен «{out}» получил счёт по частям: эмбеддинг, затем в каждом из {layers} слоёв смешивание и эксперты. Каждый столбик начинается там, где кончился предыдущий.',
      },
      task: { en: 'Click the Experts row of any layer.', ru: 'Щёлкните строку «Эксперты» любого слоя.' },
      after: {
        en: 'Layer {expLayer}: the experts gave “{out}” {expDelta}. Next, who they are.',
        ru: 'Слой {expLayer}: эксперты дали слову «{out}» {expDelta}. Дальше посмотрим, кто они.',
      },
    },
    {
      id: 'experts', models: ['q4'], anchor: '#view-experts', prep: ['tab:experts'], done: 'experts.focus',
      title: { en: 'Each token picks its experts', ru: 'Каждый токен выбирает экспертов' },
      body: {
        en: 'In every layer a router gives each of {experts} experts a probability. The {topK} best work on this token, and a shared expert always works. The outlined cells are the picked ones.',
        ru: 'В каждом слое роутер даёт каждому из {experts} экспертов вероятность. Над этим токеном работают {topK} лучших, а общий эксперт работает всегда. Обведённые клетки это выбранные.',
      },
      task: { en: 'Click an outlined expert.', ru: 'Щёлкните по обведённому эксперту.' },
      after: [
        { if: 'habits',
          en: 'Expert {expert} of layer {expertLayer} usually takes tokens like {habit}. The story lights up where it worked.',
          ru: 'Эксперт {expert} слоя {expertLayer} обычно берёт токены вроде {habit}. История подсвечена там, где он работал.' },
        { en: 'Expert {expert} of layer {expertLayer}: the story lights up where it worked.',
          ru: 'Эксперт {expert} слоя {expertLayer}: история подсвечена там, где он работал.' },
      ],
    },
    {
      id: 'memory', models: ['q4'], anchor: '#view-memory', prep: ['tab:memory'], done: 'memory.head',
      title: { en: 'A memory that does not grow', ru: 'Память, которая не растёт' },
      body: {
        en: 'Layers {gdnLayers} are Gated DeltaNet. Each of their {gdnHeads} heads keeps one {dk}×{dv} table, the same size at any story length. At every token it forgets a little and writes the token in.',
        ru: 'Слои {gdnLayers} это Gated DeltaNet. Каждая из {gdnHeads} голов держит одну таблицу {dk}×{dv}, одного размера при любой длине истории. На каждом токене она немного забывает и вписывает токен.',
      },
      task: { en: 'Click the name of any head, for example “head 2”.', ru: 'Щёлкните по названию любой головы, например «голова 2».' },
      after: [
        { if: 'memShort',
          en: 'Head {memHead} of layer {memLayer} forgets almost at once: it holds mostly the current token. Pick another head to see a longer memory.',
          ru: 'Голова {memHead} слоя {memLayer} забывает почти сразу: в ней в основном текущий токен. Выберите другую голову, чтобы увидеть память длиннее.' },
        { if: 'memLong',
          en: 'Head {memHead} of layer {memLayer} remembers more than {halfLife|token|tokens}, longer than this story. The text is tinted by what is still in its table.',
          ru: 'Голова {memHead} слоя {memLayer} помнит больше {halfLife|токена|токенов|токенов}, дольше этой истории. Текст окрашен тем, что ещё осталось в её таблице.' },
        { en: 'Head {memHead} of layer {memLayer} remembers about {halfLife|token|tokens}. The text is tinted by what is still in its table.',
          ru: 'Голова {memHead} слоя {memLayer} помнит примерно {halfLife|токен|токена|токенов}. Текст окрашен тем, что ещё осталось в её таблице.' },
      ],
    },
    {
      id: 'loop', models: ['q4'], anchor: '#view-loop', prep: ['tab:loop', 'reveal:loopPlayer'], done: 'loop.play',
      title: { en: 'A second pass for free', ru: 'Второй проход бесплатно' },
      body: {
        en: 'Layers {encoder} leave every token a loop memory. Layers {readers} of later tokens read these memories, like a second pass over the text without running it twice.',
        ru: 'Слои {encoder} оставляют каждому токену память петли. Слои {readers} следующих токенов читают эти памяти, как второй проход по тексту, только без повторного прогона.',
      },
      task: { en: 'Press ▶ to replay the story pass by pass.', ru: 'Нажмите ▶, чтобы проиграть историю по проходам.' },
      after: [
        { if: 'noFlips',
          en: 'In this story pass 1 alone already agrees with the full model on every step. Another story may differ.',
          ru: 'В этой истории один первый проход уже везде согласен с полной моделью. В другой истории может быть иначе.' },
        { en: 'After pass 1 alone the model would have put another token first at {flips|step|steps} of this story. The dots below mark them.',
          ru: 'После одного первого прохода модель поставила бы первым другой токен на {flips|шаге|шагах|шагах} этой истории. Внизу они отмечены точками.' },
      ],
    },

    // ---------------------------------------------------------------- общий конец
    {
      // подчёркнутые термины: обе панели раскрыты, иначе термин свёрнутой панели подсветился бы на пустом месте
      id: 'terms', anchor: ['#logits-simple .ls-title [data-term]', '#story .vp-title [data-term]'], prep: ['open:logits', 'open:story'], done: 'term.tip',
      title: { en: 'Hover over underlined words', ru: 'Наводите на подчёркнутые слова' },
      body: {
        en: 'Every term in the studio explains itself in one sentence, with a link to the full lesson in Docs.',
        ru: 'Каждый термин в студии объясняет себя одной фразой, со ссылкой на полный урок в Docs.',
      },
      task: { en: 'Point at an underlined word, for example a panel title.', ru: 'Наведите на подчёркнутое слово, например на название панели.' },
      after: { en: 'That is how every term works here, in every panel.', ru: 'Так работает любой термин, в любой панели.' },
    },
    {
      id: 'end', place: 'center',
      title: { en: 'Your turn', ru: 'Теперь вы' },
      body: {
        q3: {
          en: 'Type your own words, ask for another story, or take this tour on micro-qwen4-UMoLT: experts, memory and loops. Every number and setting is in the Lab.',
          ru: 'Впишите свои слова, попросите другую историю или пройдите этот тур на micro-qwen4-UMoLT: эксперты, память и петли. Все числа и настройки есть в Лабе.',
        },
        q4: {
          en: 'Type your own words, ask for another story, or take this tour on micro-qwen3: attention heads and layers in 3D. Every number and setting is in the Lab.',
          ru: 'Впишите свои слова, попросите другую историю или пройдите этот тур на micro-qwen3: головы внимания и слои в 3D. Все числа и настройки есть в Лабе.',
        },
      },
      buttons: [
        { act: 'words', en: 'Type my own words', ru: 'Вписать свои слова' },
        { act: 'dice', en: 'Another story', ru: 'Другая история' },
        { act: 'otherModel', q3: { en: 'Tour on micro-qwen4-UMoLT', ru: 'Тур по micro-qwen4-UMoLT' }, q4: { en: 'Tour on micro-qwen3', ru: 'Тур по micro-qwen3' } },
        { act: 'lessons', en: 'More lessons', ru: 'Ещё уроки' },
      ],
      links: {
        title: { en: 'Lessons on what you saw:', ru: 'Уроки о том, что вы видели:' },
        q3: [{ page: 'token', en: 'Token', ru: 'Токен' }, { page: 'temperature', en: 'Temperature', ru: 'Температура' }, { page: 'attention', en: 'Attention', ru: 'Attention' }],
        q4: [{ page: 'mixture-of-experts', en: 'Mixture of experts', ru: 'Смесь экспертов' }, { page: 'gated-deltanet', en: 'Gated DeltaNet', ru: 'Gated DeltaNet' }, { page: 'loop-memory', en: 'Loop memory', ru: 'Память петли' }],
      },
      // «Ещё уроки»: урок 1 в Docs, пока уроки для зарегистрированных не готовы
      more: 'language-model',
    },
  ],
};
