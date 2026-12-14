# Heroes of Crypto: localization glossary (English → Russian → Simplified Chinese)

Heroes of Crypto is a turn-based fantasy strategy game in the style of Heroes of Might and Magic, with an
auto-chess-like draft. Two players draft creature stacks (pick/ban), choose artifacts and augments, place their
army on a 16x16 grid, then fight turn by turn. Each "lap" is a full round in which every stack acts once.

Write natural, native game UI text: short, idiomatic, the way a professional localization studio writes for a
strategy game. Never translate word for word. Keep the established Russian terms below (they are already in the
game). For Chinese use Simplified Chinese (mainland), full-width punctuation (，。：！？（）「」) in prose,
no spaces between Chinese words, and Arabic numerals.

## Hard rules for every string
- Placeholders must survive exactly, same count: `{}` `[]` `<>` (live numbers, positional, keep their order) and
  named slots like `{count}` `{name}` `{amount}` (may move anywhere in the sentence). Never translate the
  name inside braces.
- Keep `\n` line breaks, emoji, arrows (→ ↔ ·), `%`, `+`/`−` signs, and leading/trailing spaces exactly.
- Keep brand/product names in Latin: "Heroes of Crypto", "Google", "HOCAI". "Premium" is translated
  (ru "Премиум", zh "高级版").
- ALL-CAPS English stays emphatic: Russian in capitals; Chinese has no case (just translate).
- Russian: when a noun follows a live number, use the plural group `{один|несколько|много}` right after the
  number token, e.g. `{} {круг|круга|кругов}`, `{count} {ход|хода|ходов}`. Prefer this over "кругов: {}".
- Russian: "ё" where it belongs; «ёлочки» for quotes; no English words inside Russian text (use the Russian
  game names from ruGameNames.ts, e.g. "Разлом" not "Break", "Стихия воды" not "Water Element").
- Game names (units, abilities, spells, effects, auras, artifacts) inside descriptions use the SAME translation
  as the name itself in the names table.
- Do NOT use crypto words for game gold: no "stake/staking/burn/lock". Russian "ставка" is fine.

## Core terms
| English | Russian | Chinese |
|---|---|---|
| stack (a group of identical creatures) | отряд | 部队 |
| unit | отряд (avoid "юнит") | 单位 |
| creature | существо | 生物 |
| army | армия | 军队 |
| ability | способность | 技能 |
| spell | заклинание | 法术 |
| spellbook | книга заклинаний | 法术书 |
| cast (a spell) | применить / наложить | 施放 |
| effect | эффект | 效果 |
| aura | аура | 光环 |
| buff / debuff | положительный эффект / отрицательный эффект | 增益 / 减益 |
| synergy | синергия | 羁绊 |
| augment | усиление | 强化 |
| artifact | артефакт | 神器 |
| Tier 1 / Tier 2 artifact | артефакт 1-го / 2-го уровня | 一阶 / 二阶神器 |
| doctrine | перк | 战略 |
| lap (a full round) | круг | 轮 (第 3 轮) |
| turn (one stack's or player's turn) | ход | 回合 |
| your turn | ваш ход | 你的回合 |
| wait (action) | ожидание / ждать | 等待 |
| defend / defense action | защита | 防御 |
| attack (stat and action) | атака | 攻击 |
| melee / ranged | ближний бой / дальний бой | 近战 / 远程 |
| shooter | стрелок | 射手 |
| flyer / flying | летающий | 飞行 |
| damage | урон | 伤害 |
| HP / health | здоровье (ОЗ in tight labels) | 生命值 |
| armor | защита / броня (as already used) | 护甲 |
| magic resist | сопротивление магии | 魔法抗性 |
| initiative | инициатива | 先攻 |
| luck | удача | 幸运 |
| Luck Shield | Щит удачи (keep existing ru) | 幸运护盾 |
| morale | мораль | 士气 |
| steps (movement) | шаги / запас хода | 步数 |
| shots | выстрелы | 射击次数 |
| shot range / range | дальность | 射程 |
| stack power | сила отряда | 部队强度 |
| ability power | сила способностей | 技能强度 |
| stun / paralysis / blindness | оглушение / паралич / слепота | 眩晕 / 麻痹 / 致盲 |
| poison / burn | яд / горение | 中毒 / 灼烧 |
| Break (effect: abilities disabled) | Разлом | 破势 |
| obstacle / barrel | препятствие / бочка | 障碍 / 木桶 |
| lava / water | лава / вода | 熔岩 / 水域 |
| board / battlefield | поле боя | 战场 |
| cell | клетка | 格 |
| placement (pre-fight) | расстановка | 布阵 |
| draft / pick / ban | выбор армии (драфт) / выбор / запрет | 征召 / 选择 / 禁用 |
| ranked | рейтинговый / рейтинг | 排位 |
| calibration | калибровка | 定级赛 |
| match / fight / battle | матч / бой / битва | 对局 / 战斗 / 战斗 |
| opponent | соперник | 对手 |
| AI | ИИ | AI |
| sandbox | песочница | 沙盒 |
| lobby | лобби | 大厅 |
| matchmaking / queue | поиск соперника / очередь | 匹配 / 排队 |
| replay | повтор | 回放 |
| gold | золото | 金币 |
| wager / wager amount | ставка / размер ставки | 赌注 / 赌注金额 |
| prediction (spectator gold on another match) | прогноз | 预测 |
| pot | банк | 奖池 |
| gold in play | золото в игре | 在局金币 |
| forfeited | потеряно | 已没收 |
| reputation | репутация | 声望 |
| friends / notifications | друзья / уведомления | 好友 / 通知 |
| settings | настройки | 设置 |
| green team / red team (LEFT / RIGHT) | зелёные / красные | 绿方 / 红方 |
| left / right side | левая / правая сторона | 左侧 / 右侧 |

## Factions
Life Жизнь 生命 · Chaos Хаос 混沌 · Might (as in ruGameNames.ts) 力量 · Nature Природа 自然 · Death Смерть 死亡 ·
Order Порядок 秩序 · System Система 系统 (spell book of global blessings)

## Leagues and wealth (ranked standing)
Leagues, worst to best: Aspirant Новобранец 新秀 · Vanguard Авангард 先锋 · Marshal Маршал 元帅 · Overlord (as in ru.ts) 霸主 ·
Demigod (as in ru.ts) 半神 · Unranked (as in ru.ts) 未定级.
Wealth tiers: Ragged Нищий 落魄 · Stacked Зажиточный 富足 · Whale Кит 巨鲸. "Ragged Aspirant" = "落魄新秀",
"Demigod Whale" = "半神巨鲸".

## Maps
Standard Обычная 标准 · FIRE PIT ОГНЕННАЯ ЯМА 火坑 · Barrels Бочки 木桶 · Water Вода 水域

## Names
Game names (units, abilities, spells, effects, auras, artifacts, factions) live in `ruGameNames.ts` and
`zhGameNames.ts`. Descriptions use exactly those names. The server's Premium AI keeps a copy of the Chinese names in
`src/knowledge_ai/names_zh.json`; re-export it when `zhGameNames.ts` changes.

## Checks
`coverage.test.ts` fails on any missing Russian or Chinese string (every literal `t()`/`tf()` key, every game name
and description template), on a translation that drops a `{}` / named slot / line, and on English words left in a
translation. Add the English key with both translations in the same change.
