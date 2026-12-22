/** Every word the player reads, in Kazakh, Russian and English. */
import type { Language } from '../Client/settings.ts';
import type { Text3 } from '../Maps/types.ts';

const t = (kk: string, ru: string, en: string): Text3 => ({ kk, ru, en });
export const TEXT = {
  // ---- first screen and pause
  withBots: t('Боттармен ойнау', 'Играть с ботами', 'Play with bots'), practice: t('Жаттығу', 'Тренировка', 'Practice'), begin: t('Бастау', 'Начать', 'Start'), leaveMatch: t('Матчтан шығу', 'Выйти из матча', 'Leave the match'), toFirst: t('Басты бетке', 'На главную', 'To the first page'), taken: t('Дайын', 'Готово', 'Done'), resume: t('Жалғастыру', 'Продолжить', 'Continue'), again: t('Басынан бастау', 'Начать заново', 'Start over'), back: t('Артқа', 'Назад', 'Back'),
  paused: t('Ойын кідіріп тұр.', 'Игра на паузе.', 'The game is paused.'), full: t('Толық экран', 'Во весь экран', 'Full screen'), window: t('Терезеге оралу', 'Выйти из полного экрана', 'Leave full screen'),
  // ---- match with bots
  mode: t('Ойын түрі', 'Режим', 'Mode'), free: t('Әркім өзі үшін', 'Каждый за себя', 'Everyone for themselves'), teams: t('Екі команда', 'Две команды', 'Two teams'), howMany: t('Боттар саны', 'Сколько ботов', 'How many bots'), strength: t('Боттардың күші', 'Сила ботов', 'Strength of the bots'), easy: t('Жеңіл', 'Лёгкие', 'Easy'), hard: t('Қиын', 'Сильные', 'Hard'), pro: t('Профи', 'Профи', 'Pro'),
  freeRule: t('Кім бірінші болып {0} қарсыласты құлатса, сол жеңеді.', 'Побеждает тот, кто первым свалит {0} соперников.', 'The first to bring down {0} rivals wins.'), teamRule: t('Қай жақ бірінші болып {0} рет құлатса, сол жеңеді.', 'Побеждает сторона, которая первой свалит {0} соперников.', 'The side that first brings down {0} rivals wins.'),
  // ---- loading
  files: t('Файлдар жүктеліп жатыр', 'Загружаются файлы', 'Loading files'), map: t('Қала тұрғызылып жатыр', 'Строится город', 'Building the town'), textures: t('Кірпіш, ағаш пен тас дайындалып жатыр', 'Готовятся кирпич, дерево и камень', 'Preparing brick, wood and stone'),
  level: t('Күн сәулесі түсіп жатыр', 'Восходит солнце', 'Letting the sun in'), warm: t('Соңғы дайындық', 'Последние приготовления', 'Last preparations'),
  // ---- rack
  rack: t('Қару сөресі', 'Оружейная стойка', 'Weapon rack'), primary: t('Негізгі қару', 'Основное оружие', 'Main weapon'), sidearm: t('Тапанша', 'Пистолет', 'Sidearm'), inHand: t('Қолыңызда', 'У вас в руках', 'In your hands'),
  damage: t('Зақымы', 'Урон', 'Damage'), magazine: t('Оқжатары', 'Магазин', 'Magazine'), rate: t('Минутына оқ', 'Выстрелов в минуту', 'Shots per minute'), speed: t('Жүгіру жылдамдығы', 'Скорость бега', 'Running speed'), scoped: t('Көздеуіші бар', 'Есть прицел', 'Has a scope'), pick: t('Сөреден бір негізгі қару мен бір тапанша алыңыз.', 'Возьмите со стойки одно основное оружие и один пистолет.', 'Take one main weapon and one sidearm from the rack.'),
  // ---- settings
  settings: t('Баптаулар', 'Настройки', 'Settings'), language: t('Тіл', 'Язык', 'Language'), sensitivity: t('Тінтуір сезімталдығы', 'Чувствительность мыши', 'Mouse sensitivity'), touchSense: t('Бұрылу жылдамдығы', 'Скорость поворота', 'Turning speed'), invert: t('Жоғары мен төменді ауыстыру', 'Поменять верх и низ', 'Swap up and down'),
  master: t('Жалпы дыбыс', 'Общая громкость', 'Overall volume'), effects: t('Атыс пен қадам', 'Выстрелы и шаги', 'Shots and steps'), ambience: t('Қаланың дыбысы', 'Звуки города', 'Sounds of the town'), brightness: t('Жарықтық', 'Яркость', 'Brightness'), quality: t('Сурет сапасы', 'Качество картинки', 'Picture quality'),
  auto: t('Авто', 'Авто', 'Auto'), low: t('Төмен', 'Низкое', 'Low'), medium: t('Орташа', 'Среднее', 'Medium'), high: t('Жоғары', 'Высокое', 'High'), ultra: t('Ең жоғары', 'Наивысшее', 'Highest'), apply: t('Қаланы қайта жүктеп қолдану', 'Применить и загрузить город заново', 'Apply and load the town again'),
  // ---- keys
  keyMove: t('Жүру', 'Идти', 'Walk'), keyFire: t('Ату', 'Стрелять', 'Fire'), keyAim: t('Көздеу, сұғу', 'Прицел, укол', 'Scope, stab'), keyJump: t('Секіру', 'Прыжок', 'Jump'), keyDuck: t('Еңкею', 'Присесть', 'Crouch'), keySlow: t('Дыбыссыз жүру', 'Идти тихо', 'Walk silently'), keyReload: t('Оқтау', 'Перезарядить', 'Reload'), keyWeapon: t('Қару ауыстыру', 'Сменить оружие', 'Change weapon'), keyLast: t('Алдыңғы қару', 'Прошлое оружие', 'Previous weapon'), keyTable: t('Есеп кестесі', 'Таблица счёта', 'Score table'), keyInspect: t('Қаруды қарау', 'Осмотреть оружие', 'Look at the weapon'), keyPause: t('Кідірту', 'Пауза', 'Pause'),
  mouse: t('Тінтуір', 'Мышь', 'Mouse'), leftButton: t('Сол жақ батырма', 'Левая кнопка', 'Left button'), rightButton: t('Оң жақ батырма', 'Правая кнопка', 'Right button'), space: t('Бос орын', 'Пробел', 'Space'), look: t('Қарау', 'Смотреть', 'Look around'),
  touchHelp: t('Экранның сол жағымен жүресіз, оң жағымен қарайсыз. Қалғанына батырмалар бар.', 'Левой стороной экрана вы идёте, правой смотрите. Для остального есть кнопки.', 'Walk with the left side of the screen, look with the right. There are buttons for the rest.'),
  // ---- display
  health: t('Денсаулық', 'Здоровье', 'Health'), rounds: t('Оқ', 'Патроны', 'Rounds'), accuracy: t('Дәлдік', 'Точность', 'Accuracy'), targets: t('Құлаған нысана', 'Мишеней сбито', 'Targets down'), heads: t('Басқа тигені', 'В голову', 'Headshots'), reloadHint: t('{0} — оқтау', '{0} — перезарядить', '{0} — reload'), matchHint: t('Tab — есеп кестесі, B — қару сөресі, Esc — кідірту', 'Tab — таблица счёта, B — стойка с оружием, Esc — пауза', 'Tab shows the score, B the weapon rack, Esc pauses'), rackHint: t('B — қару сөресі, Esc — кідірту', 'B — оружейная стойка, Esc — пауза', 'B — weapon rack, Esc — pause'),
  fell: t('Тым биіктен құладыңыз. Қазір қайта басталады.', 'Вы упали с большой высоты. Сейчас начнём заново.', 'You fell from too high. Starting again in a moment.'),
  // ---- match
  you: t('Сіз', 'Вы', 'You'), friend: t('Дос', 'Друг', 'Friend'), rival: t('Қарсылас', 'Соперник', 'Rival'), ourSide: t('Біздің жақ', 'Наша сторона', 'Our side'), theirSide: t('Қарсылас жақ', 'Соперники', 'Other side'), goal: t('Мақсат', 'Цель', 'Goal'), kills: t('Құлатты', 'Свалил', 'Downed'), deaths: t('Құлады', 'Упал', 'Fell'), height: t('биіктен', 'с высоты', 'from high up'),
  downed: t('{0} құлады', 'Минус {0}', '{0} is down'), downedBy: t('Сізді {0} құлатты', 'Вас подстрелили: {0}', '{0} brought you down'), fellFar: t('Тым биіктен құладыңыз', 'Вы упали с большой высоты', 'You fell from too high'), backIn: t('Қайта шығуға {0} с', 'Снова в бой через {0} с', 'Back in {0} s'),
  youWin: t('Сіз жеңдіңіз', 'Вы победили', 'You win'), nameWins: t('{0} жеңді', 'Победа: {0}', '{0} wins'), ourWin: t('Біздің жақ жеңді', 'Наша сторона победила', 'Our side wins'), theirWin: t('Қарсылас жақ жеңді', 'Победили соперники', 'The other side wins'), nextRound: t('Келесі раундқа {0} с', 'Следующий раунд через {0} с', 'Next round in {0} s'),
  // ---- when something is wrong
  noWebgl: t('Бұл браузер үш өлшемді суретті көрсете алмайды (WebGL 2 керек). Chrome, Edge не Firefox-тың жаңа нұсқасын ашып, баптауларынан аппараттық жеделдетуді қосыңыз.', 'Этот браузер не показывает трёхмерную графику (нужен WebGL 2). Откройте новую версию Chrome, Edge или Firefox и включите в настройках аппаратное ускорение.', 'This browser cannot show 3D graphics (WebGL 2 is needed). Open a recent Chrome, Edge or Firefox and turn on hardware acceleration in its settings.'),
  noFiles: t('Қала файлдары жүктелмеді. Байланысты тексеріп, қайта жүктеңіз.', 'Файлы города не загрузились. Проверьте соединение и загрузите заново.', 'The files of the town did not load. Check the connection and load again.'), lost: t('Видеокарта суретті салуды тоқтатты. Қаланы қайта жүктеңіз.', 'Видеокарта перестала рисовать. Загрузите город заново.', 'The graphics card stopped drawing. Load the town again.'), broken: t('Ойын іске қосылмады. Қайта жүктеп көріңіз.', 'Игра не запустилась. Попробуйте загрузить заново.', 'The game did not start. Try to load it again.'), reload: t('Қайта жүктеу', 'Загрузить заново', 'Load again'),
} satisfies Record<string, Text3>;
export type TextKey = keyof typeof TEXT;

let now: Language = 'kk';
export function setLanguage(l: Language): void { now = l; }
export const language = (): Language => now;
/** The text in the chosen language; {0}, {1}.. are replaced by the values. */
export const say = (k: TextKey | Text3, ...v: (string | number)[]): string => (typeof k === 'string' ? TEXT[k] : k)[now].replace(/\{(\d)\}/g, (_, i: string) => String(v[+i] ?? ''));
