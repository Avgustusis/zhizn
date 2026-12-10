# Радио «Общая волна»: станции и музыка

Этап 5в-4, 04.12.2026. Код — `src/ui/game/radio.ts` (станции, правила, сводка) и `src/ui/game/Radio.tsx` (полоса и шкала).
Здесь — станции, правила переключения, где делать музыку, как, и 100 промтов: 10 станций по 10 треков, примерно по 3 минуты, без слов.

## Станции

Имя станции рождено строем: в нём нет ни страны, ни названия идеологии. Порядок — по шкале приёмника.

| Частота | Станция | Строй | Позывные | Музыка |
|---|---|---|---|---|
| 88,9 | «Родная земля» | Национализм | Земля помнит своих | марши и переложенные народные напевы |
| 90,1 | «Ставка» | Военная диктатура | Слушать приказ | военный оркестр: марши, барабаны, горн |
| 92,7 | «Благовест» | Теократия | Слушай и внимай | соборные хоры и орган, напев с башни, госпел, духовный рок |
| 94,8 | «Без хозяина» | Вольница | Здесь никто не командует | гармонь, гитара у костра, вольные отряды, степь, Дикий край |
| 96,4 | «Общий дом» | Социал-демократия | Музыка для всех и каждого | эстрада, лёгкая поп-музыка |
| 98,6 | «Трудовая заря» | Госсоциализм | План, труд, песня | днём хор с оркестром, вечером гитара, скрипка, гармоника на кухне |
| 100,0 | «Всё спокойно» | Полицейское государство | Отдыхайте. Мы на посту | гимн каждый час, между ним — самая разная спокойная музыка |
| 101,2 | «Свободный эфир» | Либеральная демократия | Выбирай, что слушать | рок-н-ролл, ду-воп, соул, сёрф, кантри 50–70-х |
| 104,5 | «Престиж» | Клептократия | Для тех, кто может себе позволить | шансон, блюз, мандолина «семейных» застолий, ночные кланы |
| 107,3 | «Импульс» | Технократия | Будущее — по расписанию | синтезатор, электро, техно, дабстеп, фонк; радио будущего, каким его видят сейчас |

## Правила переключения (решение Августа, 04.12)

| Режим | Что ловит приёмник |
|---|---|
| «Сказка» (Легенда, Сага) | все десять станций, всегда, в любой стране |
| «Быль» (Биография, Родословная) | только станции строёв, которые сейчас есть в мире |
| «Быль», своя страна — диктатура (Военная диктатура, Госсоциализм, Теократия, Полицейское государство) | только своя станция; чужие глушат; радио можно лишь выключить |

- Вещь «Радиоприёмник «Общая волна»» («Ловит то, что глушат. Слушать — под одеялом») в диктатуре ловит все станции мира (подтверждено Августом 05.12).
- Переворот, переезд или смена строя: если выбранная станция больше не ловится, приёмник сам возвращается на станцию своей страны.
- У каждого места за телефоном свой выбор станции; он помнится до новой партии. В партии нескольких людей на шкале есть выбор «Когда ход переходит к другому»: «у каждого своя станция» или «одна станция на всех» (Август, 08.12). Одна на всех не переключается, пока её ловят у нового игрока (служебную волну ловят все, в одной стране — вся шкала общая); не ловится — играет его родная.
- Смена игрока (Август, 08.12): радио нового игрока включается через 3 секунды после того, как его дело легло на стол, — не сразу после бросков. И само дело теперь меняется, только когда лист прежнего игрока убран в архив.
- Как настоящее радио (Август, 08.12): при переключении — 1–3 секунды шипения со свистом настройки; станция «уже играет» — ловим случайный трек с середины (8–70 % длины; гимн «Всё спокойно» в начале часа и особая редакция — с начала); дальше треки вразнобой: случайный из тех, что не звучали на станции последние полкруга, без повтора подряд, с семейной паузой. Общая громкость радио — 90 %: фон, а не концерт.
- «Всё спокойно»: гимн (трек 01) звучит в начале каждого часа по часам телефона, между гимнами — не звучит; при переключении станция играет, как все (Август, 08.12: раньше она всегда начиналась с гимна, и других треков было не услышать). Пока записан только гимн, он звучит при включении, а между часами станция молчит (одна сводка).
- Строка под шкалой — словами мира, без названий режимов (Август, 06.12): в «Сказке» — «Вы в сказке, а не в были: радио ловит все эфиры, даже тех, которых нет в мире.», в «Были» — «Вы в были, а не в сказке, чтобы радио ловило все эфиры, даже тех, которых нет в мире.»
- Приёмник с вещью в диктатуре ещё и вставляет в сводку пойманное из заглушённого — верх колоды «Мир» (правило вещи из движка).

## Где делать музыку (проверено 04.12.2026)

| Сервис | Чем хорош | Право использовать в игре | Итог |
|---|---|---|---|
| **Suno** (тарифы Pro и Premier) | лучше всех держит любой жанр: кантри, шансон, марш, госпел, фонк, дабстеп; режим «Instrumental» | на платных тарифах — да. С 3 сентября 2026 права есть только на скачанные треки: Pro — 20 скачиваний в месяц, Premier — 60; бесплатный тариф — только для себя | **основной**: 100 треков — Premier на 2 месяца или Pro на 5 |
| **ElevenLabs Eleven Music** | точная длина (ставишь 3:00), переключатель «только инструментал», чистое сведение | на платных тарифах — да, кроме кино, ТВ, радио и «студийных игр»: так названы игры, которые продают или монетизируют на нескольких платформах. Бесплатная веб-игра под это не подпадает; перед продажей или Steam — перечитать таблицу прав | **запасной**: для треков, где Suno упрямо добавляет голос |
| **Stable Audio** (сайт stableaudio.com; Stable Audio 3.0 с открытыми весами) | электроника, синтезаторы, эмбиент — «Импульс», «Всё спокойно» | по Community License при доходе меньше $1 млн выход ваш, коммерческое использование бесплатно | слабее в мелодии; свой сервер требует видеокарты — пользоваться сайтом |
| **AIVA** (тариф Pro) | оркестр, марши, народные инструменты; можно править ноты (MIDI) | на Pro авторские права ваши; на Standard — только с указанием AIVA и не для игр | если захочется поправить мелодию гимна или марша вручную |
| **Udio** | — | после мирового соглашения с Universal (октябрь 2025) скачивание отключили; новая платформа не даёт скачивать | **не подходит** |

Цены не пишу — они меняются, смотри страницу тарифов перед оплатой.

**Решение Августа (05.12):** всё делаем в Suno Premier. ElevenLabs — только для трека, где Suno упорно оставляет голос, и только если условия Eleven Music разрешают коммерческое использование игры. По условиям на 04.12 «студийные игры» (продаются или монетизируются на нескольких платформах) исключены: пока игра бесплатная и в браузере, трек можно взять, но перед продажей его придётся заменить. Поэтому каждый трек из ElevenLabs записывать здесь:

| Станция | Трек | Откуда |
|---|---|---|
| — | — | пока нет |

Две оговорки. Музыка, сделанная нейросетью, во многих странах не защищена авторским правом: любой сможет её переиспользовать; для бесплатной игры это неважно. И не пиши в промтах имена реальных музыкантов, песен, фильмов и игр: Suno их всё равно отклоняет, а нам нужна своя музыка, не подделка под чужую. В промтах ниже таких имён нет.

## Как делать: по шагам (Suno)

1. **Create → Advanced, модель v6** (не v6-mini). Отдельного переключателя «Instrumental» в новом Suno нет: **инструментал — это пустое поле Lyrics**. В **Styles** вставь промт целиком, в **More Options → Exclude styles** впиши `vocals, singing, voice`, Vocal Gender не трогай, подсказки-кнопки под Styles не нажимай. В **Song Title** — русское название трека, **Save to** — папка станции.
2. **Хоры без слов** (в промтах помечены 🎙). С пустым Lyrics Suno часто выкидывает хор. Тогда убери `vocals, singing, voice` из Exclude styles и в Lyrics вставь только гласные и пометки:
   ```
   [Intro]
   [Choir: wordless, vowels only]
   Aaah… Oooh…
   [Verse]
   Aaah… aaah… Oooh…
   [Bridge]
   Ooh… Aaah…
   [Outro]
   [Fade out]
   ```
   Если в припеве всё равно появились слова — сделай ещё вариант или возьми ElevenLabs с переключателем «только инструментал».
3. **Генерируй сколько угодно, скачивай лучшее.** Ограничены скачивания, а не генерации: на каждый трек сделай 2–4 варианта, слушай, скачивай один. Длина у Suno плавает: если вышло 4–5 минут — бери, обрежу сам.
4. **Скачивай MP3.** Назови файлы номерами `01.mp3` … `10.mp3` и разложи по папкам с кодом станции: `liberal`, `socdem`, `nation`, `theo`, `statesoc`, `military`, `klepto`, `techno`, `police`, `volnica`. Упакуй в архив и пришли в чат, можно частями.
5. **Остальное — на мне:** выровняю громкость всех треков (−16 LUFS), обрежу до ~3 минут с затуханием, сожму до ~96 кбит/с (около 2 МБ на трек, всё радио — около 200 МБ, в лимит GitHub Pages укладывается) и положу в игру. Кнопка «▶» у станции появится сама.

**ElevenLabs:** вкладка Music → вставь промт → длина 3:00 → включи «Instrumental» → сгенерируй 2–3 варианта → скачай MP3. Дальше — шаги 4–5.

## Промты: 10 станций × 10 треков

Промты на английском — генераторы понимают его лучше всего. В каждом: жанр и эпоха, инструменты, темп, сцена и настроение, концовка, «no vocals». Названия треков — те же, что в игре (`src/ui/game/radio.ts`).

### 101,2 «Свободный эфир» — Либеральная демократия · папка `liberal`

**01 · Кабриолет до рассвета**
```
1950s rock and roll instrumental, driving boogie-woogie piano, twangy electric guitar lead, slap upright bass, brushed drums, honking tenor sax solo, 168 BPM, carefree night drive with the top down, verse-chorus-solo form, clean ending on a big chord, no vocals
```
**02 · Закусочная у девятой трассы**
```
1950s jukebox rockabilly instrumental, slapback-echo electric guitar, walking upright bass, snare backbeat, playful piano fills, 150 BPM, chrome roadside diner with milkshakes and neon, bright and bouncy, tight ending, no vocals
```
**03 · Танцы в спортзале**
```
late 1950s doo-wop slow dance instrumental, 12/8 shuffle, tenor sax carrying the melody, soft organ, clean guitar arpeggios, gentle bass, 72 BPM, school prom under paper lanterns, tender and nostalgic, gentle fade-out, no vocals
```
**04 · Хромированное сердце**
```
1960s soul instrumental, punchy horn section, Hammond organ, tight funky drums, melodic bass line, tambourine on the backbeat, 112 BPM, confident city strut on a sunny day, soulful and bright, ends on a horn hit, no vocals
```
**05 · Банджо на веранде**
```
bluegrass and early country instrumental, fast banjo rolls, fiddle lead, flatpicked acoustic guitar, upright bass, 132 BPM, front porch of a farmhouse at sunset, joyful hoedown, call-and-response solos, ends with a fiddle lick, no vocals
```
**06 · Неоновая вывеска**
```
late 1950s cool jazz combo, muted trumpet melody, vibraphone, walking bass, ride cymbal, 120 BPM, neon-lit downtown evening, relaxed and stylish, head-solos-head form, soft ending, no vocals
```
**07 · Волна у пирса**
```
early 1960s surf rock instrumental, reverb-drenched staccato electric guitar, fast tremolo picking, combo organ, driving drums, 160 BPM, sunny pier and big waves, energetic and bright, abrupt fun ending, no vocals
```
**08 · Кино под открытым небом**
```
1950s lush orchestral pop instrumental, sweeping strings, harp glissandos, soft brass, gentle rhythm section, 90 BPM, drive-in movie theater under the stars, romantic and dreamy, warm cadence ending, no vocals
```
**09 · Пыльная дорога**
```
1970s outlaw country instrumental, pedal steel guitar, twangy electric guitar, harmonica, steady train-beat drums, 104 BPM, lonely two-lane highway across the plains, dusty and free, fades into the horizon, no vocals
```
**10 · Последний автобус в пригород**
```
1970s soft rock instrumental, electric piano, warm bass, gentle drums, clean guitar licks, light string pad, 86 BPM, late evening bus ride home to the suburbs, mellow and hopeful, soft ending, no vocals
```

### 96,4 «Общий дом» — Социал-демократия · папка `socdem`

**01 · Субботний рынок**
```
1970s European estrada pop instrumental, light orchestra, bright brass riffs, electric piano, bouncy bass, 118 BPM, cheerful Saturday market with flowers and fresh bread, sunny and friendly, neat ending, no vocals
```
**02 · Велосипед по набережной**
```
breezy easy-listening pop instrumental, flute melody, nylon guitar, light bossa groove, vibraphone, 104 BPM, cycling along a river embankment on a summer morning, carefree, no vocals
```
**03 · Летний отпуск**
```
upbeat 1970s holiday pop instrumental, accordion and mandolin touches, strings, glockenspiel, handclaps, 126 BPM, family summer vacation by the sea, joyful postcard mood, big finale, no vocals
```
**04 · Тёплый трамвай**
```
gentle 1960s cafe pop instrumental, celesta and accordion, pizzicato strings, brushed snare, 96 BPM, cozy old tram in light rain, warm and whimsical, soft ending, no vocals
```
**05 · Новая квартира**
```
optimistic 1980s synth-pop instrumental, warm analog pads, catchy synth lead, slap bass, electronic drums, 112 BPM, moving into a bright new apartment, hopeful and modern, no vocals
```
**06 · Полдень в парке**
```
light orchestral easy listening, oboe and clarinet melody, strings, harp, soft percussion, 92 BPM, sunny noon in a public park with fountains, calm and civil, gentle cadence, no vocals
```
**07 · Зонтик на двоих**
```
romantic 1970s estrada ballad instrumental, piano lead, lush strings, soft flugelhorn, gentle bass, 78 BPM, two people sharing an umbrella in the rain, tender and sweet, no vocals
```
**08 · Соседский праздник**
```
festive 1970s pop instrumental with a polka-disco feel, brass, accordion, four-on-the-floor beat, tambourine, 124 BPM, neighbors celebrating in a shared courtyard, warm community joy, no vocals
```
**09 · Огни в окнах**
```
smooth late 1970s city pop instrumental, electric piano, funky clean guitar, saxophone melody, soft drums, 100 BPM, evening lights turning on in apartment windows, nostalgic and cozy, no vocals
```
**10 · Вечер пятницы**
```
danceable late 1970s disco-pop instrumental, string stabs, octave bass, hi-hat groove, brass hits, 120 BPM, Friday evening dance at a community hall, happy and relaxed, fade-out, no vocals
```

### 88,9 «Родная земля» — Национализм · папка `nation`

**01 · Знамя над долиной**
```
patriotic brass band march in 2/4, snare drums, cymbals, tuba bass, piccolo countermelody, trio section, 116 BPM, proud parade under banners in a mountain valley, festive and heroic, triumphant ending, no vocals
```
**02 · Колыбельная пахаря**
```
rustic folk lullaby instrumental, solo fiddle and wooden flute over a soft drone, nylon-string guitar, 70 BPM, a ploughman's lullaby at dusk in a village, old folk melody arranged for a small ensemble, tender and earthy, no vocals
```
**03 · Марш пограничников**
```
military folk march, snare and field drums, brass, bagpipes joining in the second half, 112 BPM, border guards marching along a misty ridge, determined and stern, crisp ending, no vocals
```
**04 · Песня старого колодца**
```
traditional folk tune arranged for hurdy-gurdy, fiddle, frame drum and accordion, waltz in 3/4, 96 BPM, village square around an old well, nostalgic and warm, no vocals
```
**05 · Отцовская межа** 🎙
```
slow folk anthem, low wordless male choir humming, cello, French horn, timpani rolls, 66 BPM, fields inherited from forefathers, solemn and earthy, broad ending, no lyrics, no words
```
**06 · Праздник урожая**
```
lively folk dance instrumental, fast fiddle and accordion, stomping drums, tambourine, wooden spoons, 138 BPM, harvest festival with round dances, joyful, accelerating finale, no vocals
```
**07 · Шаг колонны**
```
heavy marching band piece, massed snare drums, low brass, cymbal crashes, steady 120 BPM, columns marching across a stone square, imposing and disciplined, no vocals
```
**08 · Плач по героям**
```
slow lament for fallen heroes, solo bagpipe over a drone, muffled snare, low strings, 60 BPM, mournful and dignified memorial, fades out, no vocals
```
**09 · Родник под горой**
```
pastoral folk instrumental, shepherd's flute, zither, soft hand drum, light strings, 84 BPM, spring water under a mountain at dawn, pure and peaceful, no vocals
```
**10 · Утро над родиной** 🎙
```
grand orchestral anthem built on a folk melody, strings, brass fanfares, wordless mixed choir singing vowels, timpani, 76 BPM, sunrise over the homeland, uplifting and solemn, majestic ending, no lyrics, no words
```

### 92,7 «Благовест» — Теократия · папка `theo`

**01 · Свет под куполом** 🎙
```
sacred cathedral choir, wordless polyphonic vocalise on vowels, pipe organ, long stone-church reverb, 60 BPM, light falling under a great dome, serene and awe-inspiring, fades into silence, no lyrics, no words
```
**02 · Утренний призыв** 🎙
```
solo male voice singing a long melismatic chant on vowels only, Middle Eastern maqam scale, heard from a high stone tower at dawn, soft oud and ney flute drone, wide reverb, free tempo, contemplative, no words
```
**03 · Хвала у реки** 🎙
```
joyful gospel, Hammond organ, piano, hand claps, tambourine, wordless choir oohs and hums in rich harmony, 104 BPM, Sunday celebration by the river, uplifting and soulful, no lyrics, no words
```
**04 · Тысяча свечей** 🎙
```
plainchant style, unison men's choir singing vowels only, soft organ drone, candle-lit monastery, deep reverb, slow 54 BPM, meditative and ancient, no lyrics, no words
```
**05 · Шаги паломника**
```
spiritual world music instrumental, frame drum walking rhythm, oud, ney flute, low drone, 88 BPM, pilgrims walking along a desert road toward a holy city, devout and hypnotic, no vocals
```
**06 · Колокол и орган**
```
majestic pipe organ toccata with church bells, full organ crescendos, 100 BPM, festive morning service in a cathedral, powerful and sacred, grand ending chord, no vocals
```
**07 · Воскресный хор** 🎙
```
slow gospel ballad, wordless choir humming in rich harmonies, Hammond organ swells, soft piano, 70 BPM, small wooden church on a Sunday, warm and comforting, no lyrics, no words
```
**08 · Голос с башни** 🎙
```
solemn chant by a solo voice, long melismatic phrases on "aa", microtonal maqam ornaments, low drone, sparse frame drum, free tempo, evening over a city of towers, no lyrics, no words
```
**09 · Огонь веры**
```
uplifting worship arena rock instrumental, soaring lead guitar melody, big drums, warm synth pads, driving bass, 128 BPM, light breaking through clouds, anthemic, big final chorus, no vocals
```
**10 · Вечерня** 🎙
```
evening vespers, a cappella mixed choir singing wordless vowels in slow chords, deep basses, candle-lit church, 56 BPM, peaceful and sacred, ends with a soft cadence on "ah", no lyrics, no words
```

Тяжёлые 11–13 (Август, 07.12): «Благовест» — не пацифисты; под хорал идёт пехота, а орден воюет под орган и пауэр-метал. Имён групп в промтах нет — Suno их не принимает; стиль — словами.

**11 · Воинство полуночи** 🎙
```
symphonic power metal, cathedral pipe organ intro, massive wordless male choir chanting on vowels, galloping double-kick drums, heavy palm-muted guitars, soaring twin-guitar melody, 150 BPM, an army of holy warriors marching under a full moon, epic and triumphant, no lyrics, no words
```
**12 · Ладан и железо** 🎙
```
heavy metal hymn with church organ and incense-smoke atmosphere, mid-tempo stomping drums, crunchy rhythm guitars, wordless monk choir answering the organ, 112 BPM, armoured knights kneeling before battle, solemn and mighty, huge final chorus on "ah", no lyrics, no words
```
**13 · Чаша гнева** 🎙
```
fast symphonic power metal, thunderous organ riffs, galloping drums, wordless choir shouts "oh" and "ah", blazing guitar solo, war bells, 168 BPM, a holy order charging into the night, fierce and glorious, no lyrics, no words
```

### 98,6 «Трудовая заря» — Госсоциализм · папка `statesoc`

**01 · Утренняя смена** 🎙
```
heroic orchestral march in the style of mid-century socialist realism, full symphony orchestra, brass fanfare, snare, wordless mixed choir singing vowels, 116 BPM, workers' morning shift at a giant factory, optimistic and grand, triumphant ending, no lyrics
```
**02 · Рассвет над плотиной** 🎙
```
epic symphonic poem, rising strings, French horns, timpani, wordless choir swelling, starts at 72 BPM and builds, sunrise over a huge hydroelectric dam, monumental and hopeful, no lyrics, no words
```
**03 · Перевыполнение**
```
brisk orchestral polka-march, piccolo, clarinets, brass, xylophone, snare, 132 BPM, a factory overfulfilling the plan, jubilant and slightly comic, no vocals
```
**04 · Северная кухня**
```
late-night kitchen music, a single acoustic guitar fingerpicking, soft violin melody, a little harmonica, 76 BPM, tired engineers drinking tea in a cozy kitchen in a northern city, snow outside the window, warm and melancholic, intimate room sound, no vocals
```
**05 · Чай после второй смены**
```
slow waltz in 3/4 on acoustic guitar and violin, quiet harmonica answers, 84 BPM, after the second shift, steam rising from tea glasses, gentle fatigue and friendship, no vocals
```
**06 · Огни новостройки** 🎙
```
lyrical orchestral song without words, strings and oboe melody, light choir humming, 90 BPM, lights of a new housing district at dusk, hopeful and slightly sentimental, no lyrics
```
**07 · Гармоника в общежитии**
```
folk instrumental, harmonica lead, acoustic guitar strumming, plucked balalaika, 100 BPM, young builders in a workers' dormitory, simple and cheerful, no vocals
```
**08 · Инженеры не спят**
```
quiet night instrumental, acoustic guitar arpeggios, muted violin, soft upright bass, faint radio static texture, 70 BPM, engineers working through the night at a research institute, thoughtful and tender, no vocals
```
**09 · Праздничная колонна** 🎙
```
grand spring workers' holiday parade music, massed brass band and orchestra, wordless choir, snare rolls, 120 BPM, festive columns with flags and balloons, rousing, big finale, no lyrics
```
**10 · Снег за окном лаборатории**
```
melancholic chamber piece, solo violin and acoustic guitar, soft harmonica in the distance, light piano, 66 BPM, snow falling past a laboratory window late at night, quiet hope, gentle ending, no vocals
```

### 90,1 «Ставка» — Военная диктатура · папка `military`

**01 · Подъём**
```
military bugle reveille followed by a brisk march, snare rolls, brass band, 120 BPM, dawn in an army barracks, strict and energetic, no vocals
```
**02 · Парадный расчёт**
```
ceremonial military parade march, full brass band, cymbals, bass drum, glockenspiel, trio section, 116 BPM, soldiers in perfect formation on a parade ground, grand and rigid, no vocals
```
**03 · Барабаны на плацу**
```
military drum corps cadence, snare line, tenor drums, bass drums, cymbals, crisp rudiments, 112 BPM, drill on a parade ground, relentless and precise, drums only, no vocals
```
**04 · Броня идёт**
```
heavy martial march, low brass, timpani, snare, ominous string ostinato, 100 BPM, armored columns moving through a city, menacing and powerful, no vocals
```
**05 · Сигнал к атаке**
```
fast military fanfare, trumpets and bugles, galloping snare, cymbal hits, 140 BPM, the signal to attack, urgent and fierce, abrupt ending, no vocals
```
**06 · Почётный караул**
```
slow ceremonial march for an honor guard, brass choir, muffled drums, 70 BPM, changing of the guard at a monument, stately and cold, no vocals
```
**07 · Отбой в гарнизоне**
```
evening taps on a solo bugle, then a soft brass chorale and a distant drum, 60 BPM, lights out in a remote garrison, lonely and dignified, fades out, no vocals
```
**08 · Траурный марш по павшим**
```
funeral march for fallen soldiers, muffled drums, low brass, minor key, slow 56 BPM, grief and duty, no vocals
```
**09 · Гимн генштаба** 🎙
```
solemn military anthem, brass band, deep low brass like an organ, timpani, wordless male choir humming, 72 BPM, general staff headquarters, authoritarian and grand, no lyrics, no words
```
**10 · Возвращение полка**
```
joyful victory march, brass band, piccolo, cymbals, bells, 126 BPM, a regiment returning home to cheering crowds, proud and relieved, triumphant ending, no vocals
```

### 104,5 «Престиж» — Клептократия · папка `klepto`

**01 · Чёрный лимузин**
```
smoky noir blues instrumental, slow electric guitar with bends, Hammond organ, brushed drums, upright bass, 70 BPM, a black limousine gliding through night streets, dangerous and luxurious, no vocals
```
**02 · Ресторан «Тихая гавань»**
```
restaurant chanson instrumental, accordion lead, nylon guitar, swing violin, upright bass, waltz in 3/4, 92 BPM, smoky expensive restaurant by the harbor, sentimental and shady, no vocals
```
**03 · Конверт под столом**
```
sly cabaret tango instrumental, bandoneon, piano, pizzicato strings, 112 BPM, an envelope of cash passed under the table, sneaky and elegant, no vocals
```
**04 · Блюз пустого сейфа**
```
slow 12-bar electric blues instrumental, harmonica, electric guitar, piano, shuffle drums, 66 BPM, an empty safe after the money vanished, gritty and ironic, no vocals
```
**05 · Свадьба в загородном доме**
```
old-world wedding music, tremolo mandolin and accordion, tarantella-flavored rhythm, acoustic guitar, tambourine, upright bass, 132 BPM, lavish wedding at a family villa in the hills, festive but watchful, no vocals
```
**06 · Мандолина для хозяина**
```
slow sentimental mandolin waltz, tremolo mandolin melody, accordion, soft strings, 80 BPM, an old patriarch in his garden, nostalgic with a menacing undertone, cinematic, no vocals
```
**07 · Клан ночного порта**
```
Japanese enka-noir instrumental, shamisen, shakuhachi, taiko hits, moody electric guitar, slow 76 BPM, a night harbor ruled by a secret clan, neon reflections on water, tense, no vocals
```
**08 · Золотые запонки**
```
lounge chanson instrumental, smooth saxophone, piano, light bossa rhythm, upright bass, 98 BPM, gold cufflinks and expensive cognac at a private club, smug and glamorous, no vocals
```
**09 · Яхта у чужого берега**
```
luxurious yacht lounge instrumental, electric piano, slick bass, soft percussion, saxophone, 94 BPM, a private yacht anchored off a foreign coast, hidden money, decadent and calm, no vocals
```
**10 · Последний счёт**
```
dramatic noir tango instrumental, bandoneon, violin, piano stabs, double bass, 118 BPM, the final reckoning in a closed restaurant at midnight, tense and stylish, sharp ending, no vocals
```

### 107,3 «Импульс» — Технократия · папка `techno`

**01 · Протокол рассвета**
```
1980s synthwave instrumental, analog polysynth pads, arpeggiated bass, gated reverb drums, bright synth lead, 104 BPM, a robotic city waking up at dawn, optimistic retro-futurism, no vocals
```
**02 · Ночная трасса**
```
drift phonk instrumental, heavy 808 bass, cowbell melody, distorted kicks, chopped retro synths, 140 BPM, illegal street racing on a neon highway at night, aggressive and hypnotic, no vocals
```
**03 · Нейросеть города**
```
classic techno, driving four-on-the-floor kick, hypnotic synth stabs, squelchy acid bass line, 128 BPM, the city's control network pulsing at night, cold and futuristic, no vocals
```
**04 · Индекс эффективности**
```
late 1970s electro-funk instrumental, robotic synth bass, vintage drum machine, bleeps and arpeggios, 112 BPM, efficiency charts climbing on green monitors, playful and mechanical, no vocals
```
**05 · Ускоритель частиц**
```
dubstep instrumental, half-time at 140 BPM, wobble bass drops, metallic synth growls, crisp snares, sci-fi risers, a particle accelerator spinning up, intense and futuristic, no vocals
```
**06 · Дрифт под эстакадой**
```
Memphis-style phonk, lo-fi cowbell riff, rattling hi-hats, deep 808 slides, dark synth, 130 BPM, drifting cars under a concrete overpass, gritty retro, no vocals
```
**07 · Холодный сервер**
```
minimal ambient techno, deep pulse, cold synth pads, glitch textures, 118 BPM, a vast server hall humming in blue light, detached and hypnotic, no vocals
```
**08 · Неоновый дождь**
```
1980s cyberpunk synth soundtrack, brooding analog bass, shimmering arpeggios, saxophone-like synth lead, 92 BPM, neon rain on a megacity street, melancholic and stylish, no vocals
```
**09 · Оптимизация**
```
upbeat 1980s electro instrumental, sequenced bass, drum machine claps, laser zaps, synth brass, 120 BPM, machines optimizing everything, bright and slightly unsettling, no vocals
```
**10 · Сигнал с орбиты**
```
spacey 1970s synthesizer instrumental, vintage monophonic synth lead, oscillator sweeps, slow sequencer, 96 BPM, a satellite signal arriving from orbit, wonder and cold precision, fades into static, no vocals
```

### 100,0 «Всё спокойно» — Полицейское государство · папка `police`

Гимн (01) короче остальных: 1,5–2 минуты. Всё остальное — самая разная спокойная музыка: «слушайте и расслабляйтесь, вы в безопасности, мы следим за порядком» (описание на шкале — Август, 08.12).

**01 · Гимн** 🎙
```
solemn state anthem, brass band and full orchestra, wordless choir singing vowels, timpani rolls, 70 BPM, official and reassuring, short and stately, about 1 minute 30 seconds, grand final chord, no lyrics, no words
```
**02 · Тихий вечер дома**
```
soft easy-listening instrumental, warm piano, gentle strings, brushed drums, upright bass, 80 BPM, a quiet evening at home with tea, safe and comfortable, no vocals
```
**03 · Всё хорошо**
```
light smooth jazz instrumental, mellow saxophone, electric piano, soft bass, light drums, 90 BPM, everything is fine, sunny boulevard, relaxed and pleasant, no vocals
```
**04 · Мягкий свет**
```
calm ambient piano piece, felt piano, soft string pad, 70 BPM, morning sun through curtains, peaceful and reassuring, no vocals
```
**05 · Лёгкий бриз**
```
bossa nova instrumental, nylon guitar, soft flute, light shaker, upright bass, 110 BPM, breeze on a tidy seaside promenade, carefree and safe, no vocals
```
**06 · Дождь по стеклу**
```
lo-fi jazz hop instrumental, mellow piano chords, soft vinyl crackle, slow boom-bap drums, 76 BPM, rain on the window, cozy and calming, no vocals
```
**07 · Доверие**
```
warm orchestral easy listening, strings, harp, oboe melody, 84 BPM, neighbors greeting each other in the morning, trusting and gentle, no vocals
```
**08 · Безопасная улица**
```
relaxed lounge instrumental, vibraphone, soft electric guitar, light percussion, 96 BPM, a clean well-lit street at night, safe and pleasant, no vocals
```
**09 · Колыбельная для взрослых**
```
slow lullaby for grown-ups, music box, celesta, soft strings, 60 BPM, drifting to sleep without worries, tender and slightly hypnotic, no vocals
```
**10 · Спокойной ночи, граждане**
```
late-night smooth jazz ballad, muted trumpet, piano, upright bass, brushes, 66 BPM, the city goes to sleep, calm and soothing, gentle fade-out, no vocals
```

### 94,8 «Без хозяина» — Вольница · папка `volnica`

**01 · Тачанка в степи**
```
fast Ukrainian-style folk instrumental, accordion and fiddle, plucked bandura, galloping drums, 150 BPM, a horse-drawn cart racing across the steppe with free riders, wild and joyful, no vocals
```
**02 · Костёр на заставе**
```
lonely acoustic guitar by a campfire, fingerpicked minor chords, distant wind, sparse harmonica, 72 BPM, wanderers resting in an abandoned exclusion zone at night, post-apocalyptic melancholy, no vocals
```
**03 · Гармонь на привале**
```
button accordion folk instrumental, playful polka-waltz, acoustic guitar strums, tambourine, 112 BPM, a free company resting by a river, carefree and brave, no vocals
```
**04 · Ничейная земля**
```
dark ambient folk instrumental, slide guitar, heavy reverb, creaking wind, soft drone, 66 BPM, no man's land among ruined factories, eerie and lonely, no vocals
```
**05 · Песня вольного отряда**
```
1930s Spanish militia march instrumental, flamenco guitar strumming, trumpet melody, snare, handclaps, 112 BPM, volunteers marching to defend the barricades, defiant and hopeful, no vocals
```
**06 · Пыль и револьвер**
```
spaghetti western instrumental, whistled melody, twangy reverb electric guitar, trumpet solo, galloping percussion, 100 BPM, a duel at noon on a dusty frontier street, epic and tense, no vocals
```
**07 · Ночь у разбитого моста**
```
melancholic nylon guitar ballad, minor key, slow fingerpicking, distant crows and wind, 68 BPM, night by a broken bridge in a forbidden zone, haunting and tender, no vocals
```
**08 · Степной ветер**
```
slow Cossack-style steppe ballad instrumental, bandura, fiddle, low accordion drone, 76 BPM, wind over endless grass, longing for freedom, no vocals
```
**09 · Баррикада на рассвете**
```
fiery flamenco-rumba instrumental, fast rasgueado guitar, cajon, palmas handclaps, trumpet, 128 BPM, rebels at a barricade at dawn, passionate and defiant, no vocals
```
**10 · Дорога без конца**
```
dusty frontier folk instrumental, banjo, harmonica, acoustic guitar, upright bass, light snare, 108 BPM, a wagon road with no end and no master, free and hopeful, fades into the distance, no vocals
```

### 108,0 «Служебная волна» — Бюро · папка `bureau`

Станция не строя (Август, 07.12): ловится везде и всегда, диктатуры её не глушат. Записи не нужны — эфир собирается в браузере (`src/ui/game/morse.ts`, `air.ts`): морзянкой (русская азбука, 16 слов в минуту, 680 Гц) — та же сводка, что бежит строкой, только без «бу-бу»; после каждых трёх сводок — шифровка (девять: «Каппа выдвинулась к Кедру. Отчёт через 48 часов», «Гранит передал последние данные переписи по Объекту 404 «Топаз». Слежка не обнаружена», «Объект 312 «Метроном» остановлен в 06:42…» и другие); между сообщениями по кругу — метроном, часы, импульсы осциллографа, чёткие шаги по коридору, короткая ровная очередь крупного калибра; фоном — тихие помехи. Между сообщениями 7–10 секунд; код на 15 % громче, перебивки — заметно громче прежнего (у щелчков — тон-«тело» под шумом, у очереди — низкий удар и хвост эха; Август, 08.12). Эфир начинается с первого касания экрана, если телефон не дал звуку проснуться раньше. В строке — точки и тире, ниже — расшифровка. Описание на шкале (Август, 08.12; слово «морзянка» в мире не звучит — оно от фамилии): «Статические помехи, непонятный шум — словно сигнал идёт из-за Ледника. Сводка мира, переданная кодом. А иногда — случайные звуки, словно из штаб-квартиры Бюро.» Если захочется живых записей (шаги, часы, очередь) — их можно положить сюда же, но морзянка останется живой: она передаёт свежую сводку.

### 102,8 «Семь земель» — культурная станция · папка `culture`

Станция не строя (Август, 07.12): решает только отношение страны к меньшинствам, а не строй (Август, 07.12): в многокультурной стране она в эфире при любом строе, даже в военной диктатуре; в однокультурной её глушат при любом строе, даже при либеральной демократии. Ловит заглушённую «Радиоприёмник «Общая волна»»; в «Сказке» — везде. Семь треков по 5 минут — по одному на культуру, музыка из звуков её земли. Эшвинов в списке Августа не было — предлагаю болото на сваях в Тихий день.

**01 · Эхо меловых скал** (Карвенцы)
```
ambient folk instrumental built from cave sounds, resonant quartz crystal tones, echoing drips in chalk caverns, deep stone resonance, slow bowed strings and soft frame drum, 66 BPM, underground gardens lit by mirrored sunlight, mysterious and serene, 5 minutes, no vocals
```
**02 · Плеск у плотов** (Олейцы)
```
ambient folk instrumental built from lake water sounds, gentle splashes against wooden rafts, creaking ropes, floating candles, zither and soft cello, 72 BPM, a floating city on a great lake at dusk, calm and tender, 5 minutes, no vocals
```
**03 · Лёд поёт** (Сарды)
```
ambient instrumental built from glacier sounds, cracking and singing ice, wind over snow, deep throat-drone-like low strings, frame drum like slow footsteps of herds, 60 BPM, nomads moving homes across a glacier under the northern lights, vast and cold, 5 minutes, no vocals
```
**04 · Пепельный дождь** (Веллийцы)
```
ambient instrumental built from volcanic island sounds, distant rumbling volcano, hot springs bubbling, warm rain falling on ash, slit drums and marimba, 78 BPM, a wedding in hot springs under a smoking mountain, warm and primal, 5 minutes, no vocals
```
**05 · Туман на террасах** (Тамирцы)
```
ambient folk instrumental built from forest and fog sounds, rustling falling leaves, birds in the mist, soft rain on tea terraces, bamboo flute and koto-like zither, 68 BPM, gardens on misty mountain terraces, gentle and hopeful, 5 minutes, no vocals
```
**06 · Ветер в каньоне** (Хаддры)
```
ambient instrumental built from canyon sounds, howling wind through red stone corridors, echoes, sand hissing, oud and low drone, sparse hand drums, 70 BPM, a labyrinth city in a canyon under the stars, ancient and vast, 5 minutes, no vocals
```
**07 · Тихий день на сваях** (Эшвины)
```
ambient instrumental built from marsh sounds, reeds in the wind, frogs and distant cranes, wooden stilts creaking, slow wind-pump turning, soft harmonium drone with long silences, 56 BPM, a city on stilts over a swamp keeping a day of silence, still and meditative, 5 minutes, no vocals
```

## Что записано

Август, 06.12.2026 — первая порция (по треку на станцию, у «Без хозяина» два); 06.12, вечер — вторая (архивы M2.1, M2.2); 08.12 — третья (Music1, Music2: по «03» на семь станций, «Воинство полуночи», две культуры); 09.12 — четвёртая (по «04» на пять станций); 10.12 — пятая (архив M: по «04» на пять станций, две культуры). Suno. Обработка: громкость −16 LUFS в два прохода `loudnorm`, тишина по краям срезана, теги и обложка убраны, MP3 96 кбит/с. Треки до 5 минут не обрезаются (Август, 08.12: длинные уравновешиваются короткими по минуте-полторы); концовка у Suno своя.

| Станция | Треки | Длина |
|---|---|---|
| «Свободный эфир» · `liberal` | 01 «Кабриолет до рассвета», 02 «Закусочная у девятой трассы», 03 «Танцы в спортзале», 04 «Хромированное сердце» | 2:43, 1:37, 3:19, 2:53 |
| «Общий дом» · `socdem` | 01 «Субботний рынок», 02 «Велосипед по набережной», 03 «Летний отпуск», 04 «Тёплый трамвай» | 2:49, 2:57, 2:27, 2:51 |
| «Родная земля» · `nation` | 01 «Знамя над долиной», 02 «Колыбельная пахаря», 03 «Марш пограничников», 04 «Песня старого колодца» | 1:46, 3:17, 1:54, 2:46 |
| «Благовест» · `theo` | 01 «Свет под куполом», 02 «Утренний призыв», 03 «Хвала у реки», 04 «Тысяча свечей», 11 «Воинство полуночи» | 1:58, 2:27, 2:13, 3:37, 3:03 |
| «Трудовая заря» · `statesoc` | 01 «Утренняя смена», 02 «Рассвет над плотиной», 02b «Рассвет над плотиной (хоровая редакция)», 03 «Перевыполнение», 04 «Северная кухня» | 2:22, 2:34, 2:35, 0:48, 3:07 |
| «Ставка» · `military` | 01 «Подъём», 02 «Парадный расчёт», 03 «Барабаны на плацу», 04 «Броня идёт» | 0:58, 2:01, 1:18, 2:14 |
| «Престиж» · `klepto` | 01 «Чёрный лимузин», 02 «Ресторан «Тихая гавань»», 03 «Конверт под столом», 04 «Блюз пустого сейфа» | 3:28, 3:03, 1:43, 3:53 |
| «Импульс» · `techno` | 01 «Протокол рассвета», 02 «Ночная трасса», 03 «Нейросеть города», 04 «Индекс эффективности» | 3:08, 2:12, 4:25, 2:35 |
| «Всё спокойно» · `police` | 01 «Гимн», 02 «Тихий вечер дома», 03 «Всё хорошо», 04 «Мягкий свет» | 0:53, 3:01, 4:09, 3:22 |
| «Без хозяина» · `volnica` | 01 «Тачанка в степи», 02 «Костёр на заставе», 03 «Гармонь на привале», 04 «Ничейная земля» | 1:49, 3:16, 2:06, 3:20 |
| «Семь земель» · `culture` | 01 «Эхо меловых скал» (Карвенцы), 02 «Плеск у плотов» (Олейцы), 03 «Лёд поёт» (Сарды), 04 «Пепельный дождь» (Веллийцы) | 4:13, 4:14, 2:59, 3:18 |

**Две редакции «Рассвета над плотиной»** (заметка соавтора, 06.12): в архиве — «V.1» и «V.2»; V.1 положена как оркестровая (`02`), V.2 — как хоровая (`02b`) — по порядку в заметке, на слух не сверено. Если наоборот — поменять файлы местами.

**Особый момент (решение Августа, 07.12).** Особая — V.2, хоровая (`02b`; подтверждено Августом 07.12) — она убрана из обычной ротации (`special` у станции). Она звучит один раз следующим треком «Трудовой зари», когда наступает любой повод: во всём мире остались только госсоциализм, социал-демократия и технократия в любом сочетании; кончилась мировая война; страна, где сейчас герой, сменила строй на госсоциализм. Одна партия — не больше одного раза на каждый повод (`specialMoments` в `radio.ts`; что уже сыграно — в памяти телефона по номеру партии).

**Семейная пауза.** У станции поле `families` (имя файла → семья; у обеих редакций — `rassvet`), у второй редакции название — в `editions`. Трек не звучит, если трек той же семьи был среди последних 40 % длины плейлиста станции (20 треков — не раньше чем через 8 других; не меньше одного); ждущий трек пропускается, порядок остальных не меняется. Пауза общая для всех станций (`PLAYED` в `radio.ts`). «Особый момент» (одна редакция — только на рассвете мировых часов, в конце войны, в Древности или в «Итоге жизни») — за Августом; пока обе в обычной ротации.

## Полка пластинок (Август, 09.12)

В шкафу Генерального инспектора (вкладка «Бюро», полка «Пластинки») стоят все записанные треки радио — по конвертам станций. Код — `src/ui/game/vinyl.ts` (конверты, цвета, флажок тишины) и `src/ui/game/Vinyl.tsx` (полка и проигрыватель).

- **Конверты подписаны рукой Предшественника**, не именами станций: «Дорога, закусочные, танцы до утра» (`liberal`), «Для кухни и набережной» (`socdem`), «Марши и напевы с полей» (`nation`), «Под куполом. Ставить негромко» (`theo`), «Днём хор, вечером кухня» (`statesoc`), «Строевые. Будят лучше будильника» (`military`), «Ресторанные. Для тех, кто решает вопросы» (`klepto`), «Будущее, каким его ждали» (`techno`), «Успокоительное» (`police`), «У костра, без начальства» (`volnica`), «Где поёт сама земля» (`culture`), «Служебное. В описи не значится» (`bureau`, в самом низу). Названия пластинок — те же, что в эфире; особая редакция «Рассвета» стоит на полке, как все.
- **Цвет винила — строя станции**, с жетонов соавтора (`reference/components/Tokens.dc.html`): ЛД `#E3B505`, СД `#E995AE`, национализм `#7A4A1E`, теократия `#2E8B57`, ГС `#C0282D`, ВД `#6B7A2E`, клептократия `#7B4A9E`, технократия `#2A7FA8`, полицейское `#3B4A66`, вольница `#D9772B`. Служебная — серая. «Культурная» — полосами всех десяти цветов, от самого светлого с краю к самому тёмному у яблока (по яркости).
- **Служебная пластинка** — «Служебная волна. Запись без даты»: файла нет, звучит синтез, как в приёмнике (морзянка шифровок и перебивки), три передачи — около трёх минут, — потом игла поднимается. Под названием — расшифровка того, что сейчас передаётся.
- **Проигрыватель:** касание пластинки — стук иглы и треск пыли, тонарм ложится на пластинку, она крутится (1,8 с на оборот), трек играет с начала, под названием идёт время. Второе касание — игла поднимается со щелчком, пластинка встаёт где была. Трек кончился — встаёт сама. Играет одна пластинка за раз; громкость — как у радио.
- **Только на полке:** закрыл полку (другая полка, другая вкладка, смена дела) — трек обрывается. Радио на столе молчит, пока полка открыта: при входе — короткая помеха (0,35 с), при уходе — приёмник снова ловит станцию, как при настройке (шипение и вход с середины трека). Пока молчит — в полосе радио «молчит: играет проигрыватель», кнопки «▶» нет.
- Новые треки появляются на полке сами, как только лежат в `src/assets/radio/<код>/`.

## Для Claude: куда класть файлы

`src/assets/radio/<код>/01.mp3` … `10.mp3`, другая запись той же пьесы — `02b.mp3` с названием в `editions` станции (подходят также `.m4a`, `.ogg`, `.opus`). Vite находит их сам (`import.meta.glob` в `radio.ts`), кнопка «▶» появляется у станции с файлами; тест `tests/ui.radio.test.ts` проверяет имена папок и файлов. Перед тем как класть: два прохода `loudnorm=I=-16:TP=-1.5:LRA=11` (первый меряет, второй с `measured_*` и `linear=true`), `silenceremove` по краям, `-vn -map_metadata -1`, `libmp3lame -b:a 96k`; ffmpeg запускать с `-nostdin` (иначе вне конвейера он ждёт ввода); затухание и обрезка — только если трек длиннее 5 минут (Август, 08.12); гимн не обрезать.

## Источники (проверено 04.12.2026)

- Suno: [обновление правил скачивания и условий](https://suno.com/blog/suno-updates-tos), [вопросы и ответы о лимитах](https://help.suno.com/en/articles/13614785), [как работают скачивания](https://help.suno.com/en/articles/13876865), [права на платной подписке](https://help.suno.com/en/articles/9601665), [Music Business Worldwide о лимите 20 скачиваний](https://www.musicbusinessworldwide.com/suno-limits-pro-subscribers-to-20-song-downloads-per-month).
- ElevenLabs: [условия Eleven Music](https://elevenlabs.io/eleven-music-model-specific-terms), [Eleven Music в API](https://elevenlabs.io/blog/eleven-music-now-available-in-the-api), [документация по музыке](https://elevenlabs.io/docs/product-guides/products/music).
- Udio: [соглашение с Universal и запрет скачивания](https://hollywoodreporter.com/music/music-industry-news/universal-music-group-announces-settlement-with-udio-1236414023), [окно для скачивания после соглашения](https://www.yahoo.com/news/articles/ai-song-generator-udio-offers-132621881.html).
- Stable Audio: [лицензии Stability AI](https://stability.ai/license), [сравнение лицензий Stable Audio](https://stability.ai/explainers/stable-audio-vs-competitors-licensing-export-rights-and-self-hosting-compared), [Stable Audio 3.0 с открытыми весами](https://stability.ai/news-updates/meet-stable-audio-3-the-model-family-built-for-artistic-experimentation-with-open-weight-models).
- AIVA: [условия AIVA](https://aiva.ai/legal/1), [обзор тарифов](https://artificial-intelligence-wiki.com/generative-ai/ai-music-generation/aiva-pricing-plans/).
