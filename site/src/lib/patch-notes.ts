export interface PatchNote {
    version: string;
    date: string;
    commit: string;
    href: string;
    releaseHref?: string;
    /** Per-repo release commits (e.g. client + common); rendered instead of the single commit link. */
    commits?: Array<{
        label: string;
        commit: string;
        href?: string;
    }>;
    title: string;
    impact: string;
    stats: Array<{
        value: string;
        label: string;
    }>;
    sections: Array<{
        title: string;
        items: string[];
    }>;
    roster: Array<{
        faction: string;
        units: Array<{
            name: string;
            abilities: string;
        }>;
    }>;
    closing: string;
}

const releaseCandidateRoster: PatchNote["roster"] = [
    {
        faction: "Life",
        units: [
            { name: "Squire", abilities: "Stun" },
            { name: "Peasant", abilities: "Bitter Experience, Absorb Penalties Aura" },
            { name: "Arbalester", abilities: "Sniper, Leather Armor, Limited Supply" },
            { name: "Pikeman", abilities: "Aggr, Skewer Strike, Wardguard" },
            { name: "Valkyrie", abilities: "War Anger Aura, Wind Flow" },
            { name: "Healer", abilities: "Book of Healing; spells: Heal, Spiritual Armor, Blessing, Mass Heal" },
            { name: "Crusader", abilities: "Double Punch, Sharpened Weapons Aura" },
            { name: "Griffin", abilities: "Range Null Field Aura, Sky Runner, Deep Wounds Level 2" },
            { name: "Tsar Cannon", abilities: "Mechanism, No Melee, Through Shot" },
            { name: "Angel", abilities: "Resurrection, Arrows Wingshield Aura" },
        ],
    },
    {
        faction: "Nature",
        units: [
            { name: "Fairy", abilities: "Shadow Touch, Small Species" },
            { name: "Wolf", abilities: "Double Punch, Deep Wounds Level 1" },
            { name: "Leprechaun", abilities: "Luck Aura, Lucky Strike" },
            { name: "White Tiger", abilities: "Disguise Aura, Deep Wounds Level 2" },
            { name: "Elf", abilities: "Double Shot" },
            { name: "Satyr", abilities: "Forest Spellbook; spells: Courage, Helping Hand, Summon Wolves" },
            { name: "Unicorn", abilities: "One in the Field, Blindness" },
            { name: "Mantis", abilities: "Paralysis" },
            { name: "Gargantuan", abilities: "Double Shot, Area Throw" },
            { name: "Pegasus", abilities: "Pegasus Might Aura, Pegasus Light" },
        ],
    },
    {
        faction: "Chaos",
        units: [
            { name: "Scavenger", abilities: "Backstab, Dodge" },
            { name: "Orc", abilities: "Stun" },
            { name: "Troglodyte", abilities: "Madness, Blind Fury, Miner" },
            { name: "Medusa", abilities: "Endless Quiver, Petrifying Gaze" },
            { name: "Troll", abilities: "Wild Regeneration" },
            { name: "Beholder", abilities: "Spit Ball" },
            { name: "Efreet", abilities: "Fire Element, Made of Fire, Fire Shield" },
            { name: "Goblin Knight", abilities: "Heavy Armor" },
            { name: "Black Dragon", abilities: "Fire Element, Enchanted Skin, Fire Breath" },
            { name: "Hydra", abilities: "Lightning Spin" },
        ],
    },
    {
        faction: "Might",
        units: [
            { name: "Berserker", abilities: "AI Driven, Double Punch" },
            { name: "Centaur", abilities: "Handyman, Piercing Spear, Boost Health" },
            { name: "Wolf Rider", abilities: "Wolf Trail Aura, Rapid Charge" },
            { name: "Nomad", abilities: "Shatter Armor, Rapid Charge" },
            { name: "Harpy", abilities: "Shadow Touch, Castling" },
            { name: "Hyena", abilities: "Penetrating Bite" },
            { name: "Ogre Mage", abilities: "Tome of Might; spells: Riot, Magic Mirror, Mass Riot, Mass Magic Mirror" },
            { name: "Cyclops", abilities: "Large Caliber" },
            { name: "Thunderbird", abilities: "Wind Element, Chain Lightning" },
            { name: "Behemoth", abilities: "Unyielding Power, Battle Roar, Deep Wounds Level 3" },
        ],
    },
];

/** The same roster with the game's Russian names (`RU_NAMES`); the faction stays the English key for the page. */
const releaseCandidateRosterRu: PatchNote["roster"] = [
    {
        faction: "Life",
        units: [
            { name: "Оруженосец", abilities: "«Оглушение»" },
            { name: "Крестьянин", abilities: "«Горький опыт», «Аура поглощения штрафов»" },
            { name: "Арбалетчик", abilities: "«Снайпер», «Кожаная броня», «Ограниченный запас»" },
            { name: "Копейщик", abilities: "«Агр», «Удар насквозь», «Страж-оберег»" },
            { name: "Валькирия", abilities: "«Аура боевого гнева», «Поток ветра»" },
            {
                name: "Целитель",
                abilities:
                    "«Книга исцеления»; заклинания: «Лечение», «Духовная броня», «Благословение», «Массовое лечение»",
            },
            { name: "Крестоносец", abilities: "«Двойной удар», «Аура заточенного оружия»" },
            {
                name: "Грифон",
                abilities: "«Аура подавления стрельбы», «Небесный бегун», «Глубокие раны, уровень 2»",
            },
            { name: "Царь-пушка", abilities: "«Механизм», «Без ближнего боя», «Сквозной выстрел»" },
            { name: "Ангел", abilities: "«Воскрешение», «Аура крылатого щита от стрел»" },
        ],
    },
    {
        faction: "Nature",
        units: [
            { name: "Фея", abilities: "«Касание тени», «Мелкий вид»" },
            { name: "Волк", abilities: "«Двойной удар», «Глубокие раны, уровень 1»" },
            { name: "Лепрекон", abilities: "«Аура удачи», «Удачный удар»" },
            { name: "Белый тигр", abilities: "«Аура маскировки», «Глубокие раны, уровень 2»" },
            { name: "Эльф", abilities: "«Двойной выстрел»" },
            {
                name: "Сатир",
                abilities: "«Лесная книга заклинаний»; заклинания: «Храбрость», «Рука помощи», «Призыв волков»",
            },
            { name: "Единорог", abilities: "«И один в поле воин», «Слепота»" },
            { name: "Богомол", abilities: "«Паралич»" },
            { name: "Исполин", abilities: "«Двойной выстрел», «Бросок по площади»" },
            { name: "Пегас", abilities: "«Аура мощи пегаса», «Свет пегаса»" },
        ],
    },
    {
        faction: "Chaos",
        units: [
            { name: "Падальщик", abilities: "«Удар в спину», «Уклонение»" },
            { name: "Орк", abilities: "«Оглушение»" },
            { name: "Троглодит", abilities: "«Безумие», «Слепая ярость», «Рудокоп»" },
            { name: "Медуза", abilities: "«Бесконечный колчан», «Окаменяющий взгляд»" },
            { name: "Тролль", abilities: "«Дикая регенерация»" },
            { name: "Созерцатель", abilities: "«Плевок»" },
            { name: "Ифрит", abilities: "«Стихия огня», «Сотканный из огня», «Огненный щит»" },
            { name: "Гоблин-рыцарь", abilities: "«Тяжёлая броня»" },
            { name: "Чёрный дракон", abilities: "«Стихия огня», «Зачарованная кожа», «Огненное дыхание»" },
            { name: "Гидра", abilities: "«Молниеносный вихрь»" },
        ],
    },
    {
        faction: "Might",
        units: [
            { name: "Берсерк", abilities: "«Под управлением ИИ», «Двойной удар»" },
            { name: "Кентавр", abilities: "«Мастер на все руки», «Пробивающее копьё», «Усиленное здоровье»" },
            { name: "Наездник на волке", abilities: "«Аура волчьей тропы», «Стремительный натиск»" },
            { name: "Кочевник", abilities: "«Сокрушение брони», «Стремительный натиск»" },
            { name: "Гарпия", abilities: "«Касание тени», «Рокировка»" },
            { name: "Гиена", abilities: "«Пронзающий укус»" },
            {
                name: "Огр-маг",
                abilities:
                    "«Том Силы»; заклинания: «Буйство», «Магическое зеркало», «Массовое буйство», «Массовое магическое зеркало»",
            },
            { name: "Циклоп", abilities: "«Крупный калибр»" },
            { name: "Птица грома", abilities: "«Стихия ветра», «Цепная молния»" },
            { name: "Бегемот", abilities: "«Несгибаемая мощь», «Боевой рёв», «Глубокие раны, уровень 3»" },
        ],
    },
];

/** The same roster with the game's Chinese names (`ZH_NAMES`); the faction stays the English key for the page. */
const releaseCandidateRosterZh: PatchNote["roster"] = [
    {
        faction: "Life",
        units: [
            { name: "侍从", abilities: "眩晕" },
            { name: "农民", abilities: "惨痛教训、吸收惩罚光环" },
            { name: "弩手", abilities: "狙击手、皮甲、补给有限" },
            { name: "枪兵", abilities: "激进、贯穿打击、结界守卫" },
            { name: "女武神", abilities: "战怒光环、风之流" },
            { name: "治疗师", abilities: "治愈之书；法术：治疗、灵魂护甲、祝福、群体治疗" },
            { name: "十字军", abilities: "双重重拳、利刃光环" },
            { name: "狮鹫", abilities: "禁射力场光环、天行者、深度创伤（2级）" },
            { name: "沙皇炮", abilities: "机械、无法近战、贯穿射击" },
            { name: "天使", abilities: "复活、箭矢翼盾光环" },
        ],
    },
    {
        faction: "Nature",
        units: [
            { name: "仙子", abilities: "暗影之触、小型生物" },
            { name: "狼", abilities: "双重重拳、深度创伤（1级）" },
            { name: "矮妖精", abilities: "幸运光环、幸运一击" },
            { name: "白虎", abilities: "伪装光环、深度创伤（2级）" },
            { name: "精灵", abilities: "双重射击" },
            { name: "半羊人", abilities: "森林法术书；法术：勇气、援手、召唤狼群" },
            { name: "独角兽", abilities: "一人成军、致盲" },
            { name: "螳螂", abilities: "麻痹" },
            { name: "庞然巨兽", abilities: "双重射击、范围投掷" },
            { name: "天马", abilities: "天马之力光环、天马之光" },
        ],
    },
    {
        faction: "Chaos",
        units: [
            { name: "食腐者", abilities: "背刺、闪避" },
            { name: "兽人", abilities: "眩晕" },
            { name: "穴居人", abilities: "疯狂、盲目狂怒、矿工" },
            { name: "美杜莎", abilities: "无尽箭袋、石化凝视" },
            { name: "巨魔", abilities: "野性再生" },
            { name: "眼魔", abilities: "唾液弹" },
            { name: "伊夫利特", abilities: "火元素、火焰之躯、火焰护盾" },
            { name: "地精骑士", abilities: "重甲" },
            { name: "黑龙", abilities: "火元素、魔化皮肤、火焰吐息" },
            { name: "九头蛇", abilities: "闪电回旋" },
        ],
    },
    {
        faction: "Might",
        units: [
            { name: "狂战士", abilities: "AI 操控、双重重拳" },
            { name: "半人马", abilities: "能工巧匠、穿刺长矛、强健体魄" },
            { name: "狼骑兵", abilities: "狼迹光环、迅猛冲锋" },
            { name: "游牧民", abilities: "碎甲、迅猛冲锋" },
            { name: "鹰身女妖", abilities: "暗影之触、王车易位" },
            { name: "鬣狗", abilities: "穿透撕咬" },
            { name: "食人魔法师", abilities: "力量典籍；法术：暴乱、魔镜、群体暴乱、群体魔镜" },
            { name: "独眼巨人", abilities: "大口径" },
            { name: "雷鸟", abilities: "风元素、连锁闪电" },
            { name: "比蒙巨兽", abilities: "不屈之力、战吼、深度创伤（3级）" },
        ],
    },
];

const version018 = {
    releaseHref: "https://github.com/o1dstaRs/heroes-of-crypto-client/releases/tag/v0.1.8",
    client: {
        commit: "ee86f183",
        href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/ee86f18381ace2513c251c14dbc3d726078ed0e4",
    },
    common: {
        commit: "b60b2ab6",
        href: "https://github.com/o1dstaRs/heroes-of-crypto-common/commit/b60b2ab6c9516b1eaa5c8f286522dac4e4f797d4",
    },
    server: { commit: "026ce7d9" },
};

export const patchNotes = {
    en: [
        {
            version: "v0.1.8",
            date: "11/25/2026",
            ...version018.client,
            releaseHref: version018.releaseHref,
            commits: [
                { label: "client", ...version018.client },
                { label: "common", ...version018.common },
                { label: "server", ...version018.server },
            ],
            title: "Army blessings, a sharper AI, and flyers brought down to earth",
            impact: "Five creature auras now bless the whole army, the strongest AI reads your draft and plays against it, a flyer can be forced to walk, and a match downloads about a quarter of the art it used to.",
            stats: [
                { value: "57", label: "creatures" },
                { value: "109", label: "abilities" },
                { value: "60", label: "spells" },
                { value: "28", label: "artifacts" },
            ],
            sections: [
                {
                    title: "Blessings for the whole army",
                    items: [
                        "Five auras that reached allies within 2 cells now bless the whole army while their creature is alive, and only the strongest source of each counts. Crusader's Sharpened Weapons gives every allied melee and magic unit +18% base attack. Leprechaun's Luck gives every ally +2 to +10 luck by stack power, up to 10, while the Leprechaun is not Broken.",
                        "Satyr's Sylvan Focus adds 3% to 15% magic damage to every ally by stack power instead of a flat 15%. Wolf Rider's Wolf Trail gives every ally 0.2 to 1 movement. Champion's Tie up the Horses gives non-flying allies 0.42 to 2.1 movement by stack power, raised by the Champion's luck, instead of a flat 2 to allies nearby.",
                        "Hydra brings Ember Covenant: at the start of the battle every allied stack gets a shared ring of fire. Fire damage passes without breaking it. The first other hit is absorbed, and then every ring dissolves. Water attacks and water magic go straight through and break the rings. A summoned ally joins a ring that is still whole.",
                    ],
                },
                {
                    title: "Flyers, fire, and the rules",
                    items: [
                        "Gravebound, from the Gravechain artifact, and Hamstrung, from the Dryad's Hamstring, now ground a flying unit as well as slowing it by 25% and 30%. Until the debuff ends it cannot fly: it walks around units and obstacles, and the sidebar shows it as a walking unit. Quagmire still only slows.",
                        "Fireball blasts the 3×3 square centred on the cell it strikes, and a thrown fire spell stops at the first target in its path. Fire Wall burns a ground unit that cuts diagonally across its corner. Counter-shots from Cyclops and Gargantuan break the barrels caught in the blast.",
                        "When a Hydra's Lightning Spin hits a unit with Fire Shield, the burn it takes back is shown, with a number, a flame, and a death if it kills. The damage was always applied.",
                        "Rallying Volley no longer goes to units that cannot shoot. Thunderbird's Chain Lightning still arcs after a shield absorbs its blow. A Chakram stops at a unit under Arrows Wingshield. Dead stacks no longer block later arrows. A freely aimed Through Shot into empty ground is a legal shot, and Harpy's Castling reaches one cell past its movement, as the rules say.",
                    ],
                },
                {
                    title: "The same armies, tuned",
                    items: [
                        "Crusader: armor 26, damage 15–20. Arbalester: attack 8. Hydra: 180 health, armor 32, damage 40–60. Abomination: 525 health, armor 47. Cyclops: 75 health, armor 20, damage 19–23. Thunderbird: 140 health.",
                        "Battle Mage: 11 health, armor 8, damage 2–4. Blacksmith: armor 12. Healer: 14 health, armor 13. Mermaid: 12 health. Zena: attack 23. Satyr experience is 26.79, so 1,000 experience buys 38 creatures. Wandering Mage experience is 7.2, so it buys 139.",
                        "Aegis of the Arcane's separate magic-defense roll is 20%. Pendant of Vitality gives +22% health for −11% attack. Quiver of Echoes gives a 35% chance of an extra attack, plus luck.",
                    ],
                },
                {
                    title: "A stronger AI opponent",
                    items: [
                        "The Brutal AI takes each doctrine a third of the time and uses what that doctrine, the bans and the map let it see. Once your army reads melee it drafts counters, it plans its last level-4 pick as one, and it takes Magic Dragon against an Arachna Queen it can see.",
                        "It picks artifacts for the army it has, Crown of Command when it has fewer than two shooters, and never Lava Striders on a map without lava. An army without shooters spends its Sniper point on Movement. Against an army that isn't melee it rushes: Placement 2 and Movement 2, strikers on the front edge, and Valkyries with them.",
                        "In the fight it searches deeper, with each move capped at about 4 seconds. It no longer walks up to an enemy without attacking, ignores one-creature decoy stacks while a real stack is in reach, gives Wild Regeneration only to stronger creatures, and keeps its blessing carriers with the army early on.",
                    ],
                },
                {
                    title: "Draft, ranked, and Premium",
                    items: [
                        "Bans dock in a rail beside the board for Scout and Spymaster, with portraits 50% larger. Spymaster sees the map with the starting bundle choice; the other doctrines still see it at the first level-3 pick.",
                        "The results screen shows each army's doctrine, artifacts, and synergy levels, and after a game against the AI you can choose the doctrine for the next one. The player portal searches your match history by creature, artifact, or opponent.",
                        "A unit no longer loses its turn after a run of stun or blind skips, accepted matches reach the draft reliably, the game moves straight on past poison deaths, and public replays stay available after the session ends. Replays open on a still board and start sooner. A lobby that expires unfilled after 24 hours refunds its opening fee in gold.",
                        'Premium shows a movable draft planner board with the formation, upgrade plan, and stack splits, marks top picks with gold, silver, and bronze medals, and follows the current AI. "What should I do this turn?" returns one legal best turn, and shot advice accounts for barrels.',
                    ],
                },
                {
                    title: "What you see and hear",
                    items: [
                        "Dryad, Valkyrie, White Tiger, Wyvern, Griffin, and Pegasus have new aura art on the floor, and the Arachna Queen's web is rebuilt. About 35 abilities have their own effect art over the unit. Stun and Blindness show orbiting stars, Paralysis is an electric field under the unit, and \"Resist\" pops when an attack's debuff is resisted.",
                        "Damage numbers and effect icons sit in one row over the unit. Units and their portraits keep facing the way they last moved or attacked. Fireball visibly flies, Fireforged Sword leaves a hot slash, Harpy's Castling plays twice as fast, and close-range shots no longer fly backwards.",
                        "14 creatures have movement sounds, and Black Dragon, Behemoth, and Wolf Rider have a loop while their turn waits. Fireball, Fire Strike, Meteor Shower, Craft, misses, summons, splits, and shield breaks have sounds, and about 30 creatures have new attack and hurt recordings. Counterattacks are quiet. Music plays only in the Ranked Arena and in matches, 50% louder.",
                    ],
                },
                {
                    title: "Phones, accounts, and loading",
                    items: [
                        "Phones and tablets play in landscape with a touch top bar and action bar. In portrait the game turns itself, and a combat action is confirmed in a bubble where you tapped.",
                        "Crypto-wallet sign-in is gone: sign in with email and password or with Google. Season prizes go to verified email accounts that finished calibration.",
                        "A match downloads about 77 MB of art instead of 301 MB, creature textures take about half the memory, and a ranked match loads 2.1 MB of JavaScript instead of 5.2 MB for players without Premium. The loading bar finishes and fades into a ready board.",
                    ],
                },
                {
                    title: "The site",
                    items: [
                        "The top bar is Players, Seasons, Premium, News, and Knowledge Base, and the logo takes you to the game. Players is the former Top page. The homepage has a tavern hero with one Play Now button and a game modes section, and link previews use new art.",
                        "The rules page walks through your first match in six steps. The Knowledge Base adds battlefield footprints, Ember Covenant, and the new blessings. The Premium page has a crew planner: pick six units against an enemy crew for artifacts, synergies, a formation, and recorded battle history.",
                    ],
                },
            ],
            roster: [],
            closing:
                "Version 0.1.8 keeps the same four factions and 57 creatures, turns five auras into army blessings, and makes the strongest AI draft, set up, and fight against what you bring.",
        },
        {
            version: "v0.1.7",
            date: "10/20/2026",
            commit: "fcabde35",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/fcabde357cb811e175b10cd3b405b9f4df665cf0",
            commits: [
                {
                    label: "client",
                    commit: "fcabde35",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/fcabde357cb811e175b10cd3b405b9f4df665cf0",
                },
                {
                    label: "common",
                    commit: "e9568286",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-common/commit/e95682869bcce881195a0a1d31208fe89189170c",
                },
            ],
            title: "Live aim, four artifacts, and a clearer board",
            impact: "You can see where the other player is aiming, new artifacts change how a fight ends, and the same board is easier to read on a smaller screen.",
            stats: [
                { value: "57", label: "creatures" },
                { value: "109", label: "abilities" },
                { value: "54", label: "spells" },
                { value: "28", label: "artifacts" },
            ],
            sections: [
                {
                    title: "A fight you can read",
                    items: [
                        "The other player's aim shows on your board: a move, a shot, a spell, and the direction of a Through Shot. Moving the pointer off the board clears the aimed cell, and an armed spell stays selected. A shot taken after a move is drawn from the landing footprint, not from the cell the shooter left.",
                        "A Cyclops shot that destroys more than one stack plays the burst for each stack it finishes. Area Throw and other area shots land on the first cell of a large body they touch, and an area counterattack records every victim.",
                        "An intact Water Shield still absorbs a non-fire hit. Fire spells, Fire Breath, Fire Shield, and a Fireforged burn pass through it. Helping Hand stays tied to the living stacks it binds.",
                        "Sidebars stay wide enough to read, at least 256 pixels when the screen can spare them. Ranked and premium controls wrap onto another line instead of shrinking away. While you choose augments, you can see the artifacts the other player drafted.",
                        "Splitting a stack copies its whole spellbook and quiver onto the new stack, including a one-creature split and a single-charge spell such as Resurrection. The original keeps its own casts and arrows. Merging keeps the larger remaining count of each spell and does not add the books or quivers together.",
                    ],
                },
                {
                    title: "Artifacts",
                    items: [
                        "Quiver of Echoes gives a ranged unit a 40% chance of one extra attack. Gravechain is cursed: an attack has a 50% chance per enemy to bind Gravebound along up to 3 links, slowing those units by 25% for 3 laps, and every unit in your army loses 1 movement step.",
                        "Aegis of the Arcane gives the whole army a separate 18% magic-defense roll, combined with the defense the unit already has. Last Fuse makes an enemy stack your army destroys explode into other enemies beside it, for 25% of the killing blow or 25 damage per point of the attacker's stack power, whichever is higher. Your own units are not hurt. Resurrection cancels the burst, and a Water Shield can absorb one.",
                        "Farsight Quiver lets allied archers ignore range falloff and deal full damage. A shot through Smoke is still halved. Tome of Amplification is a tier 1 artifact and raises non-healing buffs you cast on allies by 35%. Rime Charm is tier 1: a 30% chance, plus the attacker's luck, to slow the target for 3 laps.",
                    ],
                },
                {
                    title: "The same armies, tuned",
                    items: [
                        "Arachna Spider is attack 31 and damage 55–70. Arachna Queen keeps attack 32 and damage 54–78, with armor 40 and 200 health.",
                        "Cyclops is attack 22, damage 18–23, 72 health, and armor 19. Dryad experience is 11. Wandering Mage experience is 6.466, so 1,000 experience buys 155 creatures. Scavenger stays at 6.1.",
                    ],
                },
            ],
            roster: [],
            closing:
                "Version 0.1.7 keeps the same four factions and 57 creatures, and makes the aim, the artifacts, and the numbers on the board the ones the fight uses.",
        },
        {
            version: "v0.1.6",
            date: "10/04/2026",
            commit: "74ee648a",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/74ee648a73cb2fc241e19bbc939e4ef01bd31713",
            commits: [
                {
                    label: "client",
                    commit: "74ee648a",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/74ee648a73cb2fc241e19bbc939e4ef01bd31713",
                },
                {
                    label: "common",
                    commit: "5b09bbd",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-common/commit/5b09bbd7269a73ed2e6e47498db1ed258220ad79",
                },
            ],
            title: "Barrels, blessings, and a ranked season on the record",
            impact: "The board is more physical, ranked play keeps a public account of leaving, reputation, and prizes, and the site answers questions about the game you are actually playing.",
            stats: [
                { value: "57", label: "creatures" },
                { value: "109", label: "abilities" },
                { value: "52", label: "spells" },
                { value: "24", label: "artifacts" },
            ],
            sections: [
                {
                    title: "A more physical board",
                    items: [
                        "On the Barrels map, the match rolls 9 to 12 barrels, so both players and the server see the same obstacles. Barrel Barricade, a Tier 1 artifact, places two more barrels with the army that drafted it.",
                        "Skewer Strike, Fire Breath, Area Throw, Lightning Spin, and the Cyclops's Large Caliber shot strike barrels as well as units. Splash and lines still reach the units behind the barrel they hit.",
                        "Fire Wall is aimed as a line of four cells and burns a unit that crosses it, including every cell a large body enters. A flyer pays for the cells where it lands.",
                        "The Ash Moth is now the Wandering Mage and carries one bursting Fireball. Blindness blinds the enemy a Unicorn strikes. Castling swaps two units of the same footprint, up to one cell beyond the caster's movement.",
                        "Arcane Ward, Warding Mane, Arrows Wingshield, and Angelic Host are blessings on the whole army, and they last while the creature that grants them is alive. Offensive spell damage is the number of living creatures in the stack times the spell's power. Abomination no longer brings Stun Aura.",
                    ],
                },
                {
                    title: "Ranked, on the record",
                    items: [
                        "Leaving a ranked match has public rules. An early exit is stored with the casualties it resolved at, and the same rules are on the site and in the client.",
                        "Reputation, player reports, lock notices, and appeals are part of ranked play. Season prize rules say how a prize is claimed, and every finished season has a results page.",
                        "Profiles show doctrine, league, gold, and a fuller match history. Gold and prediction wording follows the glossary: you see total gold, and a wager spends gold that is available.",
                    ],
                },
                {
                    title: "Your screen and a shared sandbox",
                    items: [
                        "Choose which side of the battlefield your army sits on. The mirror is only on your screen; replays, spectators, and the other player keep the true sides. Your army can wear a colour you pick.",
                        "Combat plays creature sounds for the fight.",
                        "Invite a friend into a co-op sandbox, ready up, and fight the same board. A friend's live game can be spectated, a connection badge shows a drop, and a banner brings you back to a match you left.",
                    ],
                },
                {
                    title: "The site",
                    items: [
                        "The Knowledge Base was checked against the engine: abilities, spells, artifacts, counters, and which armies an artifact is best with. The Russian edition covers the same entries.",
                        "Ask the AI in English or Russian and the answer comes back in the language of the question.",
                        "In the player portal, hovering a unit, artifact, augment, synergy, or doctrine opens its card, and the header buttons take clicks again.",
                    ],
                },
            ],
            roster: [],
            closing:
                "Version 0.1.6 keeps the same four factions and 57 creatures, and makes the fights, the season, and the public rules agree with each other.",
        },
        {
            version: "v0.1.5",
            date: "08/16/2026",
            commit: "2c4952f6",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/2c4952f6bff904e820a9c5bad5a649870554a923",
            commits: [
                {
                    label: "client",
                    commit: "2c4952f6",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/2c4952f6bff904e820a9c5bad5a649870554a923",
                },
                {
                    label: "common",
                    commit: "68b879b",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-common/commit/68b879bc779904e8d469be053ef28b129af74167",
                },
            ],
            title: "A new engine, ranked play, and an expanded battlefield",
            impact: "The largest Heroes of Crypto update yet: the battle client now runs on PixiJS, online ranked play is live, and every army has more ways to fight and progress.",
            stats: [
                { value: "57", label: "creatures" },
                { value: "110", label: "abilities" },
                { value: "49", label: "spells" },
                { value: "24", label: "artifacts" },
            ],
            sections: [
                {
                    title: "A rebuilt battle client",
                    items: [
                        "Combat presentation has moved to PixiJS, with smoother rendering, clearer targeting and effects, a redesigned HUD, and more faithful replays.",
                        "Ranked battles are now resolved authoritatively by the game server, with reconnect support and consistent recovery of the live match state.",
                        "New battlefields add obstacles, destructible terrain, elemental interactions, and Armageddon as fights run long.",
                    ],
                },
                {
                    title: "More ways to build an army",
                    items: [
                        "Seventeen creatures joined the four factions, including Blacksmith, Dryad, Arachna Queen, Abomination, Mermaid, and Frenzied Boar.",
                        "The catalog now contains 110 abilities and 49 spells, adding elemental attacks and defenses, crafting and runes, poison, vines, summons, fire terrain, new auras, and control effects.",
                        "Twenty-four Tier 1 and Tier 2 artifacts, including cursed tradeoffs, join doctrines, team augments, and faction synergies as meaningful pre-battle choices.",
                    ],
                },
                {
                    title: "Ranked, AI, and progression",
                    items: [
                        "Online ranked play now covers matchmaking, pick and ban, hidden army setup, placement, combat, reconnection, spectating, and replay.",
                        "Practice vs AI uses a new self-play-trained opponent with stronger drafting, placement, spell use, and combat decisions.",
                        "Calibration, leagues, promotions, seasonal gold, predictions, and optional gold wagers give every match a wider competitive context.",
                    ],
                },
                {
                    title: "Profiles and presentation",
                    items: [
                        "Player profiles now bring together rank, match history, replays, fight statistics, gold activity, and prediction records; friends and chat are available through the social dock.",
                        "The arena, draft, setup, combat interface, portal, and Knowledge Base were redesigned for clearer decisions across desktop and mobile.",
                        "This release also includes extensive combat-correctness fixes, balance work, localization, accessibility improvements, and visual polish.",
                    ],
                },
            ],
            roster: [],
            closing:
                "Version 0.1.5 turns the original combat testbed into a complete competitive loop, with a larger sandbox for every kind of player.",
        },
        {
            version: "v0.1.4",
            date: "10/27/2024",
            commit: "97a9a2c",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/97a9a2c8885f1a095e0baae478af73f2f507d5b9",
            title: "Team augments and faction synergies",
            impact: "A strategy-layer update: teams now make meaningful pre-fight investment choices before the first unit moves.",
            stats: [
                { value: "6", label: "augment points per team" },
                { value: "5", label: "upgrade paths" },
                { value: "4", label: "faction synergy families" },
            ],
            sections: [
                {
                    title: "Major features",
                    items: [
                        "Team augments are live. Each team starts with 6 augment points to customize its strategy.",
                        "Placement upgrades improve board control with enhanced formation options.",
                        "Armor upgrades boost unit durability, reaching up to +21% armor.",
                        "Might upgrades strengthen melee combat, reaching up to +27% attack.",
                        "Sniper upgrades improve ranged pressure, reaching up to +24% attack and +70% range.",
                        "Movement upgrades increase tactical mobility, reaching up to +2 movement steps.",
                    ],
                },
                {
                    title: "Faction synergies",
                    items: [
                        "Life teams can unlock Supply Boost for stronger battle starts and Morale for army-wide power.",
                        "Chaos teams gain mobility bonuses and Break on Attack chances that can disable enemy abilities.",
                        "Might teams extend aura range and amplify stack-ability power.",
                        "Nature teams improve board control with additional placement and add armor for flying units.",
                    ],
                },
                {
                    title: "Placement and balance",
                    items: [
                        "Placement was simplified around upgradeable wide formations.",
                        "Synergy effects now scale with same-faction unit counts: 2, 4, and 6 units for levels 1, 2, and 3.",
                        "The augment-point system creates clearer resource allocation decisions before battle.",
                        "Placement upgrades are now tied into augments instead of living as a separate tactical layer.",
                    ],
                },
            ],
            roster: [],
            closing:
                "Choose augments carefully, stack faction bonuses deliberately, and the battlefield opens up in new ways.",
        },
        {
            version: "v0.1.3",
            date: "10/13/2024",
            commit: "a9c9b0d",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/a9c9b0ded050d62d3a78f5119734c3fb0f81a527",
            title: "Final release-candidate roster",
            impact: "The first release-candidate army list is locked: four factions, 40 units, and the ability set that defines the initial match meta.",
            stats: [
                { value: "20", label: "spells ready" },
                { value: "40", label: "units implemented" },
                { value: "8", label: "effects available" },
                { value: "10", label: "aura effects ready" },
                { value: "67", label: "unique abilities" },
            ],
            sections: [
                {
                    title: "Release-candidate scope",
                    items: [
                        "The final creature list for the first release candidate is in place.",
                        "Abilities, spells, auras, and effects now form the baseline content set for public match balancing.",
                        "The update also includes UI enhancements, bug fixes, gameplay balancing, new map types, and general polish.",
                    ],
                },
            ],
            roster: releaseCandidateRoster,
            closing:
                "This roster, spell, ability, and aura package is the final content baseline for the initial release candidate.",
        },
        {
            version: "v0.1.2",
            date: "06/12/2024",
            commit: "b779327",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/b7793274821690a0c7d707f9e8ff04f93426c9c1",
            title: "AI and core mechanics updates",
            impact: "A mechanics-heavy update focused on prediction battles, clearer turn pacing, new unit identities, and attack correctness.",
            stats: [
                { value: "5", label: "new units" },
                { value: "7", label: "new abilities" },
                { value: "60s", label: "max team lap" },
            ],
            sections: [
                {
                    title: "AI and battle flow",
                    items: [
                        "Predictable melee-unit AI was added for Prediction Battles.",
                        "The same auto-battle behavior is available behind a new AI button for testing.",
                        "Turn timing was recalculated with a max 60-second team lap, minimum 3-second action time, and maximum 15-second action time.",
                    ],
                },
                {
                    title: "New units",
                    items: [
                        "Chaos: Troll.",
                        "Chaos: Goblin Knight.",
                        "Chaos: Efreet.",
                        "Life: Crusader.",
                        "Nature: Leprechaun.",
                    ],
                },
                {
                    title: "New abilities",
                    items: [
                        "Piercing Spear lets Centaur ignore enemy armor on any attack.",
                        "Boost Health increases Centaur HP by 10-50% based on stack power.",
                        "Heavy Armor gives Goblin Knight 50% more armor while taking 50% more spell damage.",
                        "Fire Element makes units resist Fire attacks while taking 50% more Water damage.",
                        "Fire Shield lets Efreet reflect up to 40% of incoming damage as Fire damage.",
                        "Wild Regeneration lets Troll recover to full HP at the beginning of its turn.",
                        "Stun gives Squire and Orc a 30% chance to disable an enemy.",
                    ],
                },
                {
                    title: "Fixes and improvements",
                    items: [
                        "Fixed Handyman behavior to prevent doubling ranged attacks.",
                        "Switched random number generation to crypto-based randomness.",
                        "Improved attack-animation handling so animation timing matches actual attacks.",
                        "Corrected double-shot and double-punch animations.",
                        "Double Shot can now affect multiple lined-up targets.",
                        "Orc no longer has the Handyman ability.",
                        "Minor unit-stat adjustments were applied across the roster.",
                    ],
                },
            ],
            roster: [],
            closing:
                "The result is a cleaner combat loop, more readable tests, and stronger foundations for AI battles.",
        },
        {
            version: "v0.1.1",
            date: "04/13/2024",
            commit: "",
            href: "",
            title: "New units and abilities",
            impact: "A content and performance update that added marquee abilities while making the game much lighter to load.",
            stats: [
                { value: "7x", label: "smaller game bundle" },
                { value: "2", label: "new late-game units" },
                { value: "6+", label: "ability and map fixes" },
            ],
            sections: [
                {
                    title: "New units and abilities",
                    items: [
                        "Added Angel for Life and Behemoth for Might.",
                        "Added Fire Breath for Black Dragon, dealing Fire damage to units behind the target, including teammates.",
                        "Added Lightning Spin for Hydra so it attacks or responds to all enemy targets around it.",
                        "Added Sniper so Arbalester deals full ranged damage regardless of distance.",
                        "Added Leather Armor so Arbalester has only 50% ranged armor.",
                        "Added Limited Supply so Arbalester shots scale from stack size: number_of_shots = stack_size * 2.",
                        "Updated Double Punch and Double Shot icons so they share the same design language.",
                    ],
                },
                {
                    title: "Map and gameplay polish",
                    items: [
                        "Units now move properly toward center when the map shrinks.",
                        "If a shrinking row or column is fully loaded, the unit there is destroyed.",
                        "Trees are replaced by space tiles as the map narrows.",
                        "Luck is now used as an addendum in total ability-power computation.",
                        "Full-damage areas for ranged units are visible before the fight starts.",
                    ],
                },
                {
                    title: "Performance and stability",
                    items: [
                        "All image assets moved from PNG to WebP, reducing the total game bundle size by 7x.",
                        "FPS and unit movement are smoother because web-app state reloads only when needed.",
                        "Major bug fixes and improvements moved the project closer to open source and AI Prediction Battles.",
                    ],
                },
            ],
            roster: [],
            closing:
                "This update made the game feel faster, clearer, and closer to the intended public combat experience.",
        },
        {
            version: "v0.1.0",
            date: "01/11/2024",
            commit: "",
            href: "",
            title: "First public testbed",
            impact: "The first public testbed opened the battlefield so players could try the core fight loop in-browser.",
            stats: [
                { value: "4", label: "factions" },
                { value: "3", label: "unit roles" },
                { value: "9", label: "initial abilities and spells" },
            ],
            sections: [
                {
                    title: "Initial testbed scope",
                    items: [
                        "Created the first public fight testbed where anyone could try the available factions and units.",
                        "Added Chaos, Might, Life, and Nature factions with their first unit sets.",
                        "Added ranged, melee, and magic unit roles.",
                        "Implemented early ability logic for One in the Field, Shadow Touch, Double Punch, Double Shot, Handyman, Endless Quiver, and Enchanted Skin.",
                        "Implemented early spell logic for Summon Wolves and Helping Hand.",
                    ],
                },
            ],
            roster: [],
            closing: "This was the foundation for the browser-first tactical game that the later releases built on.",
        },
    ] satisfies PatchNote[],
    ru: [
        {
            version: "v0.1.8",
            date: "25.11.2026",
            ...version018.client,
            releaseHref: version018.releaseHref,
            commits: [
                { label: "клиент", ...version018.client },
                { label: "common", ...version018.common },
                { label: "сервер", ...version018.server },
            ],
            title: "Благословения для всей армии, более сильный ИИ и летающие, прижатые к земле",
            impact: "Пять аур существ теперь благословляют всю армию, сильнейший ИИ читает ваш драфт и играет против него, летающее существо можно заставить идти пешком, а матч скачивает примерно четверть прежнего объёма графики.",
            stats: [
                { value: "57", label: "существ" },
                { value: "109", label: "способностей" },
                { value: "60", label: "заклинаний" },
                { value: "28", label: "артефактов" },
            ],
            sections: [
                {
                    title: "Благословения для всей армии",
                    items: [
                        "Пять аур, которые действовали на союзников в радиусе 2 клеток, теперь благословляют всю армию, пока жив их владелец, и у каждого благословения учитывается только самый сильный источник. «Благословение заточенного оружия» Крестоносца даёт каждому союзному отряду ближнего боя и каждому магу +18% к базовой атаке. «Благословение удачи» Лепрекона даёт каждому союзнику от +2 до +10 удачи в зависимости от силы отряда, но не больше 10, пока Лепрекон не под «Разломом».",
                        "«Благословение лесной силы» Сатира добавляет каждому союзнику от 3% до 15% магического урона в зависимости от силы отряда вместо постоянных 15%. «Благословение волчьей тропы» Наездника на волке даёт каждому союзнику от 0,2 до 1 шага передвижения. «Благословение «Запрягай коней»» Чемпиона даёт нелетающим союзникам от 0,42 до 2,1 шага в зависимости от силы отряда, с прибавкой от удачи Чемпиона, вместо постоянных 2 шагов союзникам поблизости.",
                        "Гидра приносит «Благословение огненного обета»: в начале боя каждый союзный отряд получает общее огненное кольцо. Огненный урон проходит сквозь него, не разрушая. Первый удар любого другого рода поглощается, после чего исчезают все кольца. Водные атаки и магия воды проходят насквозь и разрушают кольца. Призванный союзник присоединяется к кольцу, если оно ещё цело.",
                    ],
                },
                {
                    title: "Летающие, огонь и правила",
                    items: [
                        "«Могильные узы» от артефакта «Могильная цепь» и «Подрезанные сухожилия» от «Подрезания сухожилий» Дриады теперь не только замедляют летающее существо на 25% и 30%, но и прижимают его к земле. Пока действует отрицательный эффект, оно не может летать: ходит пешком, обходя отряды и препятствия, а боковая панель показывает его как наземное. «Трясина» по-прежнему только замедляет.",
                        "«Огненный шар» бьёт по квадрату 3×3 с центром в клетке попадания, а брошенное огненное заклинание останавливается на первой цели на своём пути. «Огненная стена» обжигает наземный отряд, который срезает её угол по диагонали. Ответные выстрелы Циклопа и Исполина разбивают бочки, попавшие под взрыв.",
                        "Когда «Молниеносный вихрь» Гидры задевает отряд с «Огненным щитом», ответный ожог теперь виден: число, пламя и гибель, если ожог убивает. Урон наносился и раньше.",
                        "«Благословение слаженного залпа» больше не достаётся отрядам, которые не могут стрелять. «Цепная молния» Птицы грома продолжает бить по цепочке, даже если щит поглотил её удар. «Чакрам» останавливается на отряде под «Благословением крылатого щита от стрел». Погибшие отряды больше не задерживают следующие стрелы. Свободно нацеленный «Сквозной выстрел» в пустую землю считается допустимым выстрелом, а «Рокировка» Гарпии достаёт на клетку дальше её запаса хода, как и сказано в правилах.",
                    ],
                },
                {
                    title: "Те же армии, другие числа",
                    items: [
                        "Крестоносец: броня 26, урон 15–20. Арбалетчик: атака 8. Гидра: 180 здоровья, броня 32, урон 40–60. Мерзость: 525 здоровья, броня 47. Циклоп: 75 здоровья, броня 20, урон 19–23. Птица грома: 140 здоровья.",
                        "Боевой маг: 11 здоровья, броня 8, урон 2–4. Кузнец: броня 12. Целитель: 14 здоровья, броня 13. Русалка: 12 здоровья. Зена: атака 23. Опыт Сатира — 26,79, поэтому 1000 опыта дают 38 существ. Опыт Странствующего мага — 7,2, поэтому та же тысяча опыта даёт 139.",
                        "Отдельный бросок магической защиты «Эгиды тайной магии» — 20%. «Кулон жизненной силы» даёт +22% здоровья ценой −11% атаки. «Колчан эха» даёт 35% шанс на дополнительную атаку, к которому прибавляется удача.",
                    ],
                },
                {
                    title: "Более сильный ИИ",
                    items: [
                        "ИИ уровня «Беспощадный» берёт каждый перк в трети игр и использует всё, что ему позволяют увидеть перк, запреты и карта. Когда ваша армия похожа на армию ближнего боя, он выбирает существ, которые ей противостоят, так же планирует свой последний выбор 4-го уровня и берёт Волшебного дракона против Королевы арахн, если видит её.",
                        "Он выбирает артефакты под свою армию: «Корону командования», если у него меньше двух стрелков, и никогда — «Лавоходов» на карте без лавы. Армия без стрелков тратит очко «Усиления стрельбы» на «Усиление передвижения». Против армии не ближнего боя он идёт в натиск: усиление расстановки 2-го уровня и усиление передвижения 2-го уровня, ударные отряды на переднем краю и Валькирии рядом с ними.",
                        "В бою он просчитывает глубже, тратя на каждый ход не больше примерно 4 секунд. Он больше не подходит к врагу, не атакуя, не отвлекается на отряды-приманки из одного существа, пока в досягаемости есть настоящий отряд, отдаёт «Дикую регенерацию» только более сильным существам и в начале боя держит носителей благословений рядом с армией.",
                    ],
                },
                {
                    title: "Драфт, рейтинг и Премиум",
                    items: [
                        "С перками «Разведчик» и «Мастер шпионажа» запреты показываются в колонке рядом с полем, а портреты стали на 50% крупнее. «Мастер шпионажа» видит карту уже при выборе стартового набора; остальные перки по-прежнему узнают её при первом выборе 3-го уровня.",
                        "Экран результатов показывает перк, артефакты и уровни синергий каждой армии, а после игры против ИИ можно выбрать перк на следующую игру. В кабинете игрока историю матчей можно искать по существу, артефакту или сопернику.",
                        "Отряд больше не теряет ход после серии пропусков из-за оглушения или слепоты, принятые матчи надёжно доходят до драфта, игра сразу продолжается после гибели отрядов от яда, а публичные повторы остаются доступны после конца сессии. Повторы открываются на неподвижном поле и начинаются быстрее. Лобби, которое не заполнилось за 24 часа, возвращает плату за открытие золотом.",
                        "Премиум показывает подвижную панель планирования драфта с расстановкой, планом усилений и разделением отрядов, отмечает лучшие выборы золотой, серебряной и бронзовой медалью и следует текущему ИИ. Вопрос «Что мне делать в этот ход?» возвращает один допустимый лучший ход, а советы по выстрелам учитывают бочки.",
                    ],
                },
                {
                    title: "Что видно и слышно",
                    items: [
                        "У Дриады, Валькирии, Белого тигра, Виверны, Грифона и Пегаса новые ауры на земле, а паутина Королевы арахн сделана заново. Около 35 способностей получили собственный эффект над отрядом. «Оглушение» и «Слепота» показывают кружащиеся звёзды, «Паралич» — электрическое поле под отрядом, а когда отряд сопротивляется отрицательному эффекту атаки, всплывает надпись «Сопротивление».",
                        "Числа урона и значки эффектов стоят в один ряд над отрядом. Отряды и их портреты смотрят туда, куда последний раз двигались или атаковали. «Огненный шар» теперь видно в полёте, «Огнекованый меч» оставляет раскалённый след, «Рокировка» Гарпии проигрывается вдвое быстрее, а выстрелы с близкой дистанции больше не летят назад.",
                        "У 14 существ появились звуки передвижения, а у Чёрного дракона, Бегемота и Наездника на волке — звуковая петля, пока их ход ждёт. Свои звуки получили «Огненный шар», «Огненный удар», «Метеоритный дождь», «Ковка», промахи, призывы, разделения отрядов и разрушение щитов, а около 30 существ — новые звуки атаки и ранения. Ответные удары звучат тихо. Музыка играет только на Рейтинговой арене и в матчах и стала на 50% громче.",
                    ],
                },
                {
                    title: "Телефоны, аккаунты и загрузка",
                    items: [
                        "На телефонах и планшетах игра идёт в альбомной ориентации с сенсорной верхней панелью и панелью действий. В портретной ориентации игра поворачивается сама, а действие в бою подтверждается во всплывающем окошке там, где вы коснулись экрана.",
                        "Вход через криптокошелёк убран: входите по почте и паролю или через Google. Призы сезона получают аккаунты с подтверждённой почтой, прошедшие калибровку.",
                        "Матч скачивает около 77 МБ графики вместо 301 МБ, текстуры существ занимают примерно вдвое меньше памяти, а рейтинговый матч без Премиума загружает 2,1 МБ JavaScript вместо 5,2 МБ. Полоса загрузки доходит до конца и плавно сменяется готовым полем.",
                    ],
                },
                {
                    title: "Сайт",
                    items: [
                        "В верхней панели теперь «Игроки», «Сезоны», «Премиум», «Новости» и «База знаний», а логотип ведёт в игру. «Игроки» — это бывшая страница «Топ». На главной — таверна с одной кнопкой «Играть сейчас» и раздел режимов игры, а превью ссылок используют новую графику.",
                        "Страница правил проводит через первый матч за шесть шагов. В Базе знаний появились размеры отрядов на поле, «Благословение огненного обета» и новые благословения. На странице Премиума есть планировщик армии: выберите шесть существ против армии соперника и получите артефакты, синергии, расстановку и записанную историю боёв.",
                    ],
                },
            ],
            roster: [],
            closing:
                "Версия 0.1.8 сохраняет те же четыре фракции и 57 существ, превращает пять аур в благословения армии и учит сильнейший ИИ выбирать армию, расставляться и сражаться против того, что принесли вы.",
        },
        {
            version: "v0.1.7",
            date: "20.10.2026",
            commit: "fcabde35",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/fcabde357cb811e175b10cd3b405b9f4df665cf0",
            commits: [
                {
                    label: "клиент",
                    commit: "fcabde35",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/fcabde357cb811e175b10cd3b405b9f4df665cf0",
                },
                {
                    label: "common",
                    commit: "e9568286",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-common/commit/e95682869bcce881195a0a1d31208fe89189170c",
                },
            ],
            title: "Живой прицел, четыре артефакта и более понятное поле",
            impact: "Видно, куда целится другой игрок, новые артефакты меняют то, чем заканчивается бой, а то же поле легче читать на небольшом экране.",
            stats: [
                { value: "57", label: "существ" },
                { value: "109", label: "способностей" },
                { value: "54", label: "заклинания" },
                { value: "28", label: "артефактов" },
            ],
            sections: [
                {
                    title: "Бой, который можно прочитать",
                    items: [
                        "Прицел другого игрока виден на вашем поле: передвижение, выстрел, заклинание и направление «Сквозного выстрела». Если увести указатель с поля, клетка прицела гаснет, а выбранное заклинание остаётся выбранным. Выстрел после передвижения рисуется от места, куда встал стрелок, а не от клетки, которую он покинул.",
                        "Выстрел Циклопа, уничтожающий больше одного отряда, показывает взрыв для каждого добитого отряда. «Бросок по площади» и другие выстрелы по площади попадают в первую задетую клетку крупного существа, а контратака по площади записывает каждую жертву.",
                        "Целый «Водный щит» по-прежнему поглощает неогненный удар. Огненные заклинания, «Огненное дыхание», «Огненный щит» и ожог «Огнекованого меча» проходят сквозь него. «Рука помощи» остаётся привязанной к живым отрядам, которые она связывает.",
                        "Боковые панели остаются достаточно широкими для чтения — не меньше 256 пикселей, если экран это позволяет. Кнопки рейтинга и Премиума переносятся на следующую строку, а не сжимаются. Пока вы выбираете усиления, видны артефакты, которые выбрал другой игрок.",
                        "Разделение отряда копирует всю книгу заклинаний и колчан в новый отряд, в том числе при отделении одного существа и для заклинания с единственным зарядом, например «Воскрешения». У исходного отряда остаются свои заряды и стрелы. Объединение сохраняет большее оставшееся число зарядов каждого заклинания и не складывает книги и колчаны.",
                    ],
                },
                {
                    title: "Артефакты",
                    items: [
                        "«Колчан эха» даёт стрелку 40% шанс на одну дополнительную атаку. «Могильная цепь» проклята: атака с вероятностью 50% для каждого врага накладывает «Могильные узы» по цепочке до 3 звеньев, замедляя эти отряды на 25% на 3 круга, а каждый отряд вашей армии теряет 1 шаг передвижения.",
                        "«Эгида тайной магии» даёт всей армии отдельный бросок магической защиты 18%, который сочетается с уже имеющейся защитой отряда. «Последний фитиль» взрывает вражеский отряд, уничтоженный вашей армией, и задевает других врагов рядом: 25% добивающего удара или 25 урона за каждую единицу силы отряда атакующего — смотря что больше. Ваши отряды не страдают. «Воскрешение» отменяет взрыв, а «Водный щит» может поглотить один такой взрыв.",
                        "«Колчан дальнозоркости» избавляет союзных стрелков от потери урона с расстоянием: они бьют в полную силу. Выстрел сквозь «Дым» по-прежнему наносит вдвое меньше урона. «Том усиления» — артефакт 1-го уровня: он на 35% усиливает нелечащие положительные эффекты, которые вы накладываете на союзников. «Талисман инея» — тоже 1-го уровня: шанс 30% плюс удача атакующего замедлить цель на 3 круга.",
                    ],
                },
                {
                    title: "Те же армии, другие числа",
                    items: [
                        "Паук-арахна: атака 31, урон 55–70. Королева арахн сохраняет атаку 32 и урон 54–78 при броне 40 и 200 здоровья.",
                        "Циклоп: атака 22, урон 18–23, 72 здоровья, броня 19. Опыт Дриады — 11. Опыт Странствующего мага — 6,466, поэтому 1000 опыта дают 155 существ. У Падальщика по-прежнему 6,1.",
                    ],
                },
            ],
            roster: [],
            closing:
                "Версия 0.1.7 сохраняет те же четыре фракции и 57 существ, а прицел, артефакты и числа на поле теперь совпадают с теми, по которым идёт бой.",
        },
        {
            version: "v0.1.6",
            date: "04.10.2026",
            commit: "74ee648a",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/74ee648a73cb2fc241e19bbc939e4ef01bd31713",
            commits: [
                {
                    label: "клиент",
                    commit: "74ee648a",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/74ee648a73cb2fc241e19bbc939e4ef01bd31713",
                },
                {
                    label: "common",
                    commit: "5b09bbd",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-common/commit/5b09bbd7269a73ed2e6e47498db1ed258220ad79",
                },
            ],
            title: "Бочки, благословения и рейтинговый сезон по открытым правилам",
            impact: "Поле боя стало осязаемее, рейтинговый режим ведёт публичный учёт выходов из матча, репутации и призов, а сайт отвечает на вопросы о той игре, в которую вы действительно играете.",
            stats: [
                { value: "57", label: "существ" },
                { value: "109", label: "способностей" },
                { value: "52", label: "заклинания" },
                { value: "24", label: "артефакта" },
            ],
            sections: [
                {
                    title: "Более осязаемое поле боя",
                    items: [
                        "На карте «Бочки» матч выбрасывает от 9 до 12 бочек, поэтому оба игрока и сервер видят одни и те же препятствия. Артефакт 1-го уровня «Баррикада из бочек» ставит ещё две бочки для армии, которая его выбрала.",
                        "«Удар насквозь», «Огненное дыхание», «Бросок по площади», «Молниеносный вихрь» и выстрел «Крупного калибра» Циклопа бьют не только по отрядам, но и по бочкам. Урон по площади и по линии всё равно достаёт отряды за бочкой, в которую попали.",
                        "«Огненная стена» ставится линией из четырёх клеток и обжигает отряд, который её пересекает, включая каждую клетку, в которую входит крупное существо. Летающее существо платит за клетки, на которые приземляется.",
                        "Пепельная моль стала Странствующим магом и несёт один разрывной «Огненный шар». «Слепота» ослепляет врага, по которому ударил Единорог. «Рокировка» меняет местами два отряда одного размера — не дальше одной клетки за пределом запаса хода заклинателя.",
                        "«Благословение тайного оберега», «Благословение оберегающей гривы», «Благословение крылатого щита от стрел» и «Благословение ангельского воинства» теперь действуют на всю армию, пока живо существо, которое их даёт. Урон атакующих заклинаний равен числу живых существ в отряде, умноженному на силу заклинания. У Мерзости больше нет «Ауры оглушения».",
                    ],
                },
                {
                    title: "Рейтинг по открытым правилам",
                    items: [
                        "У выхода из рейтингового матча есть публичные правила. Досрочный выход сохраняется вместе с потерями, на которых он был засчитан, и те же правила опубликованы на сайте и в клиенте.",
                        "Репутация, жалобы игроков, уведомления о блокировке и апелляции стали частью рейтинговой игры. Правила сезонных призов объясняют, как получить приз, а у каждого завершённого сезона есть страница результатов.",
                        "Профили показывают перк, лигу, золото и более полную историю матчей. Формулировки о золоте и прогнозах следуют глоссарию: вы видите всё своё золото, а ставка тратит доступное золото.",
                    ],
                },
                {
                    title: "Ваш экран и общая песочница",
                    items: [
                        "Можно выбрать, с какой стороны поля стоит ваша армия. Зеркальное отображение есть только на вашем экране; повторы, зрители и другой игрок видят настоящие стороны. Армию можно окрасить в выбранный вами цвет.",
                        "В бою слышны звуки существ.",
                        "Друга можно пригласить в совместную песочницу, подтвердить готовность и сразиться на одном поле. Живой матч друга можно смотреть, значок связи показывает обрыв, а баннер возвращает в покинутый матч.",
                    ],
                },
                {
                    title: "Сайт",
                    items: [
                        "База знаний сверена с движком: способности, заклинания, артефакты, контрмеры и то, с какими армиями артефакт работает лучше всего. Русская версия содержит те же записи.",
                        "Вопрос ИИ можно задать по-английски или по-русски, и ответ придёт на языке вопроса.",
                        "В кабинете игрока наведение на существо, артефакт, усиление, синергию или перк открывает его карточку, а кнопки в шапке снова нажимаются.",
                    ],
                },
            ],
            roster: [],
            closing:
                "Версия 0.1.6 сохраняет те же четыре фракции и 57 существ и приводит бои, сезон и публичные правила в согласие друг с другом.",
        },
        {
            version: "v0.1.5",
            date: "16.08.2026",
            commit: "2c4952f6",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/2c4952f6bff904e820a9c5bad5a649870554a923",
            commits: [
                {
                    label: "клиент",
                    commit: "2c4952f6",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/2c4952f6bff904e820a9c5bad5a649870554a923",
                },
                {
                    label: "common",
                    commit: "68b879b",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-common/commit/68b879bc779904e8d469be053ef28b129af74167",
                },
            ],
            title: "Новый движок, рейтинговый режим и расширенное поле боя",
            impact: "Крупнейшее обновление Heroes of Crypto: боевой клиент перешёл на PixiJS, открылся рейтинговый онлайн-режим, а у каждой армии стало больше способов сражаться и развиваться.",
            stats: [
                { value: "57", label: "существ" },
                { value: "110", label: "способностей" },
                { value: "49", label: "заклинаний" },
                { value: "24", label: "артефакта" },
            ],
            sections: [
                {
                    title: "Перестроенный боевой клиент",
                    items: [
                        "Отображение боя перешло на PixiJS: отрисовка стала плавнее, выбор целей и эффекты — понятнее, интерфейс боя переработан, а повторы точнее воспроизводят матч.",
                        "Исход рейтинговых боёв теперь рассчитывает игровой сервер; добавлены переподключение и надёжное восстановление текущего состояния матча.",
                        "Новые поля боя добавляют препятствия, разрушаемый ландшафт, взаимодействия стихий и Армагеддон для затянувшихся сражений.",
                    ],
                },
                {
                    title: "Больше способов собрать армию",
                    items: [
                        "К четырём фракциям присоединились 17 существ, среди них Кузнец, Дриада, Королева арахн, Мерзость, Русалка и Бешеный вепрь.",
                        "Теперь в игре 110 способностей и 49 заклинаний: стихийные атаки и защиты, ковка и руны, яд, лозы, призывы, огненный ландшафт, новые ауры и эффекты контроля.",
                        "Двадцать четыре артефакта 1-го и 2-го уровней, включая проклятые артефакты с ценой за силу, вместе с перками, командными усилениями и синергиями фракций стали весомым выбором перед боем.",
                    ],
                },
                {
                    title: "Рейтинг, ИИ и прогресс",
                    items: [
                        "Рейтинговый онлайн-режим охватывает поиск соперника, выбор и запреты, скрытую сборку армии, расстановку, бой, переподключение, просмотр чужих матчей и повторы.",
                        "В тренировке против ИИ появился новый соперник, обученный на играх против самого себя: он лучше выбирает армию, расставляет её, применяет заклинания и принимает решения в бою.",
                        "Калибровка, лиги, повышения, сезонное золото, прогнозы и необязательные ставки золотом дают каждому матчу более широкий соревновательный контекст.",
                    ],
                },
                {
                    title: "Профили и оформление",
                    items: [
                        "Профили игроков теперь объединяют рейтинг, историю матчей, повторы, статистику боёв, операции с золотом и прогнозы; друзья и чат доступны на социальной панели.",
                        "Арена, драфт, подготовка армии, боевой интерфейс, кабинет игрока и База знаний переработаны, чтобы решения было проще принимать и на компьютере, и на телефоне.",
                        "Релиз также включает множество исправлений боевой логики, работу над балансом, локализацию, улучшения доступности и визуальную полировку.",
                    ],
                },
            ],
            roster: [],
            closing:
                "Версия 0.1.5 превращает первоначальный боевой полигон в цельный соревновательный цикл с более широкой песочницей для любого игрока.",
        },
        {
            version: "v0.1.4",
            date: "27.10.2024",
            commit: "97a9a2c",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/97a9a2c8885f1a095e0baae478af73f2f507d5b9",
            title: "Командные усиления и синергии фракций",
            impact: "Обновление стратегического слоя: ещё до первого хода команды делают весомый выбор, во что вложиться перед боем.",
            stats: [
                { value: "6", label: "очков усилений на команду" },
                { value: "5", label: "направлений усилений" },
                { value: "4", label: "семейства синергий фракций" },
            ],
            sections: [
                {
                    title: "Главные изменения",
                    items: [
                        "Командные усиления введены в игру. Каждая команда начинает с 6 очками усилений, чтобы настроить свою стратегию.",
                        "«Усиление расстановки» улучшает контроль над полем за счёт расширенных вариантов построения.",
                        "«Усиление брони» повышает живучесть отрядов — до +21% брони.",
                        "«Усиление мощи» укрепляет ближний бой — до +27% атаки.",
                        "«Усиление стрельбы» усиливает давление дальнего боя — до +24% атаки и +70% дальности.",
                        "«Усиление передвижения» повышает тактическую подвижность — до +2 шагов передвижения.",
                    ],
                },
                {
                    title: "Синергии фракций",
                    items: [
                        "Армии Жизни могут открыть прибавку к запасу для более сильного начала боя и мораль для усиления всей армии.",
                        "Армии Хаоса получают бонусы к передвижению и шанс «Разлома» при атаке, который отключает способности врагов.",
                        "Армии Мощи увеличивают радиус аур и силу способностей отрядов.",
                        "Армии Природы усиливают контроль над полем дополнительной расстановкой и добавляют броню летающим отрядам.",
                    ],
                },
                {
                    title: "Расстановка и баланс",
                    items: [
                        "Расстановка упрощена: теперь она строится вокруг широких построений, которые можно улучшать.",
                        "Эффекты синергий теперь зависят от числа отрядов одной фракции: 2, 4 и 6 отрядов для уровней 1, 2 и 3.",
                        "Система очков усилений делает распределение ресурсов перед боем понятнее.",
                        "Улучшения расстановки теперь входят в усиления, а не существуют отдельным тактическим слоем.",
                    ],
                },
            ],
            roster: [],
            closing:
                "Выбирайте усиления тщательно, собирайте бонусы фракций осознанно — и поле боя раскроется по-новому.",
        },
        {
            version: "v0.1.3",
            date: "13.10.2024",
            commit: "a9c9b0d",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/a9c9b0ded050d62d3a78f5119734c3fb0f81a527",
            title: "Финальный состав армий релиз-кандидата",
            impact: "Состав армий первого релиз-кандидата утверждён: четыре фракции, 40 отрядов и набор способностей, который определяет первоначальный расклад сил в матчах.",
            stats: [
                { value: "20", label: "заклинаний готово" },
                { value: "40", label: "существ реализовано" },
                { value: "8", label: "эффектов доступно" },
                { value: "10", label: "эффектов аур готово" },
                { value: "67", label: "уникальных способностей" },
            ],
            sections: [
                {
                    title: "Состав релиз-кандидата",
                    items: [
                        "Финальный список существ для первого релиз-кандидата готов.",
                        "Способности, заклинания, ауры и эффекты теперь составляют базовый набор контента для балансировки публичных матчей.",
                        "Обновление также включает улучшения интерфейса, исправления ошибок, баланс игрового процесса, новые типы карт и общую полировку.",
                    ],
                },
            ],
            roster: releaseCandidateRosterRu,
            closing:
                "Этот состав армий, заклинания, способности и ауры — финальная контентная база первого релиз-кандидата.",
        },
        {
            version: "v0.1.2",
            date: "12.06.2024",
            commit: "b779327",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/b7793274821690a0c7d707f9e8ff04f93426c9c1",
            title: "ИИ и обновления базовых механик",
            impact: "Обновление механик: предсказательные бои, более понятный темп ходов, новые роли отрядов и правильные атаки.",
            stats: [
                { value: "5", label: "новых существ" },
                { value: "7", label: "новых способностей" },
                { value: "60 с", label: "максимум на круг команды" },
            ],
            sections: [
                {
                    title: "ИИ и ход боя",
                    items: [
                        "Для предсказательных боёв добавлен предсказуемый ИИ отрядов ближнего боя.",
                        "То же автоматическое поведение в бою доступно для тестирования через новую кнопку ИИ.",
                        "Время хода пересчитано: не больше 60 секунд на круг команды, не меньше 3 и не больше 15 секунд на действие.",
                    ],
                },
                {
                    title: "Новые существа",
                    items: [
                        "Хаос: Тролль.",
                        "Хаос: Гоблин-рыцарь.",
                        "Хаос: Ифрит.",
                        "Жизнь: Крестоносец.",
                        "Природа: Лепрекон.",
                    ],
                },
                {
                    title: "Новые способности",
                    items: [
                        "«Пробивающее копьё» позволяет Кентавру игнорировать броню врага при любой атаке.",
                        "«Усиленное здоровье» увеличивает здоровье Кентавра на 10–50% в зависимости от силы отряда.",
                        "«Тяжёлая броня» даёт Гоблину-рыцарю на 50% больше брони, но он получает на 50% больше урона от заклинаний.",
                        "«Стихия огня» даёт отряду сопротивление огненным атакам, но он получает на 50% больше урона водой.",
                        "«Огненный щит» позволяет Ифриту отражать до 40% входящего урона огнём.",
                        "«Дикая регенерация» восстанавливает Троллю всё здоровье в начале его хода.",
                        "«Оглушение» даёт Оруженосцу и Орку 30% шанс вывести врага из строя.",
                    ],
                },
                {
                    title: "Исправления и улучшения",
                    items: [
                        "Исправлено поведение «Мастера на все руки»: дальние атаки больше не удваиваются.",
                        "Генерация случайных чисел переведена на криптографическую случайность.",
                        "Анимации атак теперь совпадают по времени с настоящими атаками.",
                        "Исправлены анимации «Двойного выстрела» и «Двойного удара».",
                        "«Двойной выстрел» теперь может задеть несколько целей на одной линии.",
                        "У Орка больше нет способности «Мастер на все руки».",
                        "Характеристики существ по всему составу немного скорректированы.",
                    ],
                },
            ],
            roster: [],
            closing: "В итоге боевой цикл стал чище, тесты — понятнее, а основа для боёв ИИ — крепче.",
        },
        {
            version: "v0.1.1",
            date: "13.04.2024",
            commit: "",
            href: "",
            title: "Новые существа и способности",
            impact: "Обновление контента и производительности: яркие новые способности и заметно более лёгкая загрузка игры.",
            stats: [
                { value: "в 7 раз", label: "меньше размер сборки" },
                { value: "2", label: "новых существа для поздней игры" },
                { value: "6+", label: "исправлений способностей и карт" },
            ],
            sections: [
                {
                    title: "Новые существа и способности",
                    items: [
                        "Добавлены Ангел для Жизни и Бегемот для Мощи.",
                        "Добавлено «Огненное дыхание» Чёрного дракона: огненный урон по отрядам за целью, включая союзников.",
                        "Добавлен «Молниеносный вихрь» Гидры: она атакует всех врагов вокруг себя или отвечает им всем.",
                        "Добавлен «Снайпер»: Арбалетчик наносит полный урон в дальнем бою независимо от расстояния.",
                        "Добавлена «Кожаная броня»: у Арбалетчика только 50% брони против дальних атак.",
                        "Добавлен «Ограниченный запас»: выстрелы Арбалетчика зависят от размера отряда, число выстрелов = размер отряда × 2.",
                        "Значки «Двойного удара» и «Двойного выстрела» обновлены в едином стиле.",
                    ],
                },
                {
                    title: "Карта и игровой процесс",
                    items: [
                        "Отряды теперь правильно сдвигаются к центру, когда карта сужается.",
                        "Если сжимающийся ряд или столбец полностью занят, стоящий там отряд уничтожается.",
                        "По мере сужения карты деревья заменяются пустыми клетками.",
                        "Удача теперь учитывается как надбавка при расчёте общей силы способностей.",
                        "Зоны полного урона стрелков видны ещё до начала боя.",
                    ],
                },
                {
                    title: "Производительность и стабильность",
                    items: [
                        "Все изображения переведены с PNG на WebP, и общий размер сборки игры уменьшился в 7 раз.",
                        "Частота кадров и движение отрядов стали плавнее: состояние веб-приложения перезагружается только при необходимости.",
                        "Крупные исправления и улучшения приблизили проект к открытому исходному коду и предсказательным боям ИИ.",
                    ],
                },
            ],
            roster: [],
            closing: "Это обновление сделало игру быстрее, понятнее и ближе к задуманному публичному боевому опыту.",
        },
        {
            version: "v0.1.0",
            date: "11.01.2024",
            commit: "",
            href: "",
            title: "Первое публичное тестовое поле",
            impact: "Первое публичное тестовое поле открыло бой в браузере: игроки смогли попробовать основной боевой цикл.",
            stats: [
                { value: "4", label: "фракции" },
                { value: "3", label: "боевые роли" },
                { value: "9", label: "стартовых способностей и заклинаний" },
            ],
            sections: [
                {
                    title: "Состав первого тестового поля",
                    items: [
                        "Создано первое публичное тестовое поле боя, где любой мог попробовать доступные фракции и отряды.",
                        "Добавлены фракции Хаос, Мощь, Жизнь и Природа с первыми наборами отрядов.",
                        "Добавлены роли дальнего боя, ближнего боя и магии.",
                        "Реализована ранняя логика способностей «И один в поле воин», «Касание тени», «Двойной удар», «Двойной выстрел», «Мастер на все руки», «Бесконечный колчан» и «Зачарованная кожа».",
                        "Реализована ранняя логика заклинаний «Призыв волков» и «Рука помощи».",
                    ],
                },
            ],
            roster: [],
            closing: "Это стало фундаментом браузерной тактической игры, на котором строились следующие релизы.",
        },
    ] satisfies PatchNote[],
    zh: [
        {
            version: "v0.1.8",
            date: "2026年11月25日",
            ...version018.client,
            releaseHref: version018.releaseHref,
            commits: [
                { label: "客户端", ...version018.client },
                { label: "common", ...version018.common },
                { label: "服务器", ...version018.server },
            ],
            title: "全军祝福、更强的 AI，以及被拉回地面的飞行单位",
            impact: "五种生物光环如今会祝福全军，最强的 AI 会读懂你的征召并针对出招，飞行单位可以被迫步行，一场对局需要下载的美术资源也只剩原来的四分之一左右。",
            stats: [
                { value: "57", label: "种生物" },
                { value: "109", label: "项技能" },
                { value: "60", label: "种法术" },
                { value: "28", label: "件神器" },
            ],
            sections: [
                {
                    title: "全军祝福",
                    items: [
                        "五种原本只作用于2格内友军的光环，现在只要其生物存活便会祝福全军，每种祝福只计算最强的来源。十字军的「利刃祝福」使所有友方近战与魔法单位的基础攻击+18%。矮妖精的「幸运祝福」按部队强度为所有友军提供+2至+10幸运（最多10），前提是矮妖精未处于「破势」状态。",
                        "半羊人的「森林专注祝福」按部队强度为所有友军增加3%至15%魔法伤害，取代原先固定的15%。狼骑兵的「狼迹祝福」为所有友军提供0.2至1点移动。冠军的「备马祝福」按部队强度为非飞行友军提供0.42至2.1点移动，并随冠军的幸运提高，取代原先对附近友军固定提供的2点。",
                        "九头蛇带来「余烬盟约祝福」：战斗开始时，每支友方部队都会获得一道共享的火环。火焰伤害会穿过火环而不将其打破；其他攻击的第一击会被吸收，随后所有火环一同消散。水系攻击与水系魔法会直接穿透并打破火环。被召唤的友军若在火环完好时出现，也会加入其中。",
                    ],
                },
                {
                    title: "飞行、火焰与规则",
                    items: [
                        "「墓链」神器的「墓缚」与树精的「断筋」，现在除了分别使目标减速25%和30%外，还会让飞行单位落地。减益持续期间，该单位无法飞行：只能绕开单位和障碍步行，侧边栏也会将其显示为步行单位。「泥沼」仍然只有减速效果。",
                        "「火球术」会轰击以命中格为中心的3×3区域，投掷类火焰法术会停在路径上的第一个目标处。地面单位斜穿「火墙」的角落时也会被灼烧。独眼巨人和庞然巨兽的反击射击会击碎爆炸范围内的木桶。",
                        "九头蛇的「闪电回旋」击中带有「火焰护盾」的单位时，反弹回来的灼烧伤害现在会显示出来：伤害数字、火焰效果，若致死还会显示死亡。这部分伤害此前也一直生效。",
                        "「齐射号令祝福」不再赋予无法射击的单位。护盾吸收雷鸟的「连锁闪电」后，闪电仍会继续跳跃。「环刃」会停在受「箭矢翼盾祝福」保护的单位处。阵亡的部队不再阻挡后续箭矢。自由瞄准空地的「贯穿射击」属于合法射击；鹰身女妖的「王车易位」可以到达移动范围外一格，与规则描述一致。",
                    ],
                },
                {
                    title: "同样的军队，新的数值",
                    items: [
                        "十字军：护甲26，伤害15–20。弩手：攻击8。九头蛇：生命值180，护甲32，伤害40–60。憎恶：生命值525，护甲47。独眼巨人：生命值75，护甲20，伤害19–23。雷鸟：生命值140。",
                        "战斗法师：生命值11，护甲8，伤害2–4。铁匠：护甲12。治疗师：生命值14，护甲13。美人鱼：生命值12。泽娜：攻击23。半羊人的经验值为26.79，因此1000经验可换得38个生物。流浪法师的经验值为7.2，可换得139个。",
                        "「奥术神盾」的独立魔法防御判定为20%。「活力吊坠」提供+22%生命值，代价是−11%攻击。「回响箭袋」提供35%的额外攻击几率，并受幸运加成。",
                    ],
                },
                {
                    title: "更强的 AI 对手",
                    items: [
                        "残酷难度的 AI 每种战略各有三分之一的概率选用，并充分利用该战略、禁用情况和地图所透露的信息。一旦判断你的军队以近战为主，它就会征召克制单位，把最后一个4级选择也规划为克制，并在能看到蛛魔女王时选择魔法龙应对。",
                        "它会根据现有军队挑选神器：射手少于两个时选「统御王冠」，在没有熔岩的地图上绝不选「熔岩行者」。没有射手的军队会把狙击强化的点数投入移动强化。面对非近战军队时，它会发动突袭：布阵强化2级与移动强化2级，突击单位部署在最前沿，女武神与之并肩。",
                        "战斗中它会搜索得更深，每一步的思考时间上限约为4秒。它不再走到敌人身边却不攻击；只要有真正的部队可打，它就会无视只有一个生物的诱饵部队；「野性再生」只留给更强的生物；开局阶段也会让祝福的提供者跟随大军行动。",
                    ],
                },
                {
                    title: "征召、排位与高级版",
                    items: [
                        "在「侦察」与「谍报大师」战略下，禁用名单会停靠在战场旁的侧栏中，头像放大50%。「谍报大师」在选择起始组合时就能看到地图；其他战略仍在第一次3级选择时才能看到。",
                        "结算界面会显示双方军队的战略、神器和羁绊等级；与 AI 对战结束后，你可以为下一局选择战略。玩家中心可按生物、神器或对手搜索你的对局历史。",
                        "单位在因眩晕或致盲连续跳过行动后不再丢失回合；已接受的对局能够稳定进入征召；部队中毒死亡后游戏会立即继续；公开回放在会话结束后仍可观看。回放打开时战场保持静止，开始播放也更快。开设后24小时内未满员而过期的大厅，会以金币退还开设费用。",
                        "高级版提供可移动的征召规划面板，显示阵型、强化方案和部队拆分；用金、银、铜牌标出最佳选择，并与当前 AI 保持一致。「这回合我该怎么做？」会给出一个合法的最佳回合，射击建议也会把木桶考虑在内。",
                    ],
                },
                {
                    title: "所见所闻",
                    items: [
                        "树精、女武神、白虎、双足飞龙、狮鹫和天马拥有全新的地面光环特效，蛛魔女王的蛛网也经过重制。约35个技能在单位上方拥有专属特效。「眩晕」和「致盲」会显示环绕的星星，「麻痹」表现为单位脚下的电场；攻击附带的减益被抵抗时，会弹出「抵抗」字样。",
                        "伤害数字与效果图标在单位上方排成一行。单位及其头像会保持最后一次移动或攻击时的朝向。「火球术」现在能清楚地看到飞行过程，「火铸之剑」会留下炽热的斩痕，鹰身女妖的「王车易位」播放速度提高一倍，近距离射击也不再向后飞。",
                        "14种生物新增了移动音效，黑龙、比蒙巨兽和狼骑兵在等待行动时会播放循环音效。「火球术」「火焰打击」「流星雨」「锻造」、未命中、召唤、拆分和护盾破碎都有了音效，约30种生物换上了新的攻击与受伤录音。反击的音效更轻。音乐只在排位竞技场和对局中播放，音量提高50%。",
                    ],
                },
                {
                    title: "手机、账号与加载",
                    items: [
                        "手机和平板以横屏进行游戏，配有触控顶栏和操作栏。竖屏时游戏会自动旋转，战斗操作会在你点击的位置弹出气泡供你确认。",
                        "加密钱包登录已移除：请使用邮箱和密码或 Google 登录。赛季奖励发放给已完成定级赛且邮箱已验证的账号。",
                        "一场对局需下载的美术资源从301 MB降至约77 MB，生物纹理占用的内存减少约一半；对未开通高级版的玩家，排位对局加载的 JavaScript 从5.2 MB降至2.1 MB。加载条会走满，然后淡出，呈现准备就绪的战场。",
                    ],
                },
                {
                    title: "官网",
                    items: [
                        "顶栏现在包含「玩家」「赛季」「高级版」「新闻」和「知识库」，点击标志即可进入游戏。「玩家」即原来的「排行榜」页面。首页新增酒馆主视觉，只有一个「立即开始」按钮，另有游戏模式介绍；链接预览也换上了新图。",
                        "规则页面用六个步骤带你走完第一场对局。知识库新增了战场占地、「余烬盟约祝福」和各项新祝福。高级版页面加入阵容规划器：针对敌方阵容挑选六个单位，即可获得神器、羁绊、阵型以及已记录的战斗历史。",
                    ],
                },
            ],
            roster: [],
            closing:
                "0.1.8版本保留了同样的四大阵营和57种生物，把五种光环变为全军祝福，并让最强的 AI 针对你的阵容进行征召、布阵和战斗。",
        },
        {
            version: "v0.1.7",
            date: "2026年10月20日",
            commit: "fcabde35",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/fcabde357cb811e175b10cd3b405b9f4df665cf0",
            commits: [
                {
                    label: "客户端",
                    commit: "fcabde35",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/fcabde357cb811e175b10cd3b405b9f4df665cf0",
                },
                {
                    label: "common",
                    commit: "e9568286",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-common/commit/e95682869bcce881195a0a1d31208fe89189170c",
                },
            ],
            title: "实时瞄准、四件神器与更清晰的战场",
            impact: "你能看到对手瞄准的位置，新神器改变了战斗的收尾方式，同一个战场在小屏幕上也更易读。",
            stats: [
                { value: "57", label: "种生物" },
                { value: "109", label: "项技能" },
                { value: "54", label: "种法术" },
                { value: "28", label: "件神器" },
            ],
            sections: [
                {
                    title: "看得懂的战斗",
                    items: [
                        "对手的瞄准会显示在你的战场上：移动、射击、法术，以及「贯穿射击」的方向。指针移出战场会清除瞄准格，已选中的法术保持选中。移动后的射击从落点所占的格子画出，而不是从射手离开的格子。",
                        "独眼巨人的一次射击消灭多支部队时，会为每支被消灭的部队播放爆炸效果。「范围投掷」等范围射击会落在所触及的大体型单位的第一个格子上，范围反击会记录每一个受害者。",
                        "完好的「水之护盾」仍会吸收非火焰攻击。火焰法术、「火焰吐息」「火焰护盾」以及「火铸之剑」的灼烧会穿透它。「援手」始终与它所连接的存活部队绑定。",
                        "侧边栏会保持足以阅读的宽度——屏幕允许时至少256像素。排位与高级版控件会换行显示，而不是被压缩。选择强化时，你可以看到对手征召的神器。",
                        "拆分部队会把整本法术书和箭袋复制到新部队上，包括只拆出一个生物的情况，以及「复活」这类只能施放一次的法术。原部队保留自己的施放次数和箭矢。合并时，每个法术保留剩余次数较多的一方，法术书和箭袋不会叠加。",
                    ],
                },
                {
                    title: "神器",
                    items: [
                        "「回响箭袋」使远程单位有40%的几率额外攻击一次。「墓链」是诅咒神器：每次攻击对每个敌人有50%的几率沿最多3个链节施加「墓缚」，使这些单位减速25%，持续3轮；同时你军队中的每个单位减少1点移动步数。",
                        "「奥术神盾」为全军提供一次独立的18%魔法防御判定，与单位原有的防御叠加。「最后的引信」会让被你军队消灭的敌方部队爆炸，波及旁边的其他敌人，伤害取致命一击的25%与攻击方部队强度每点25伤害中的较高者。你自己的单位不会受伤。「复活」可以取消爆炸，「水之护盾」可以吸收一次爆炸。",
                        "「远视箭袋」让友方弓箭手无视距离衰减，造成全额伤害。穿过「烟雾」的射击伤害仍然减半。「增幅典籍」为一阶神器，使你对友军施放的非治疗增益效果提高35%。「霜华护符」同为一阶神器：有30%的几率（加上攻击者的幸运）使目标减速，持续3轮。",
                    ],
                },
                {
                    title: "同样的军队，新的数值",
                    items: [
                        "蛛魔：攻击31，伤害55–70。蛛魔女王保持攻击32、伤害54–78，护甲40，生命值200。",
                        "独眼巨人：攻击22，伤害18–23，生命值72，护甲19。树精经验值为11。流浪法师经验值为6.466，因此1000经验可换得155个生物。食腐者仍为6.1。",
                    ],
                },
            ],
            roster: [],
            closing:
                "0.1.7版本保留了同样的四大阵营和57种生物，让瞄准、神器以及战场上的数字都与战斗实际使用的保持一致。",
        },
        {
            version: "v0.1.6",
            date: "2026年10月4日",
            commit: "74ee648a",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/74ee648a73cb2fc241e19bbc939e4ef01bd31713",
            commits: [
                {
                    label: "客户端",
                    commit: "74ee648a",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/74ee648a73cb2fc241e19bbc939e4ef01bd31713",
                },
                {
                    label: "common",
                    commit: "5b09bbd",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-common/commit/5b09bbd7269a73ed2e6e47498db1ed258220ad79",
                },
            ],
            title: "木桶、祝福与有据可查的排位赛季",
            impact: "战场更有实体感，排位模式公开记录退出、声望和奖励，官网也能解答与你实际所玩游戏相关的问题。",
            stats: [
                { value: "57", label: "种生物" },
                { value: "109", label: "项技能" },
                { value: "52", label: "种法术" },
                { value: "24", label: "件神器" },
            ],
            sections: [
                {
                    title: "更有实体感的战场",
                    items: [
                        "在「木桶」地图上，每局会随机生成9至12个木桶，双方玩家与服务器看到的障碍完全一致。一阶神器「木桶路障」会为征召它的一方额外放置两个木桶。",
                        "「贯穿打击」「火焰吐息」「范围投掷」「闪电回旋」以及独眼巨人的「大口径」射击，既能击中单位，也能击中木桶。溅射和直线攻击仍会波及被击中木桶后方的单位。",
                        "「火墙」以一条4格的直线施放，会灼烧穿过它的单位，大体型单位进入的每一格都会计算在内。飞行单位只为其落地的格子承受伤害。",
                        "灰烬飞蛾现已改为流浪法师，携带一发会爆裂的「火球术」。独角兽攻击的敌人会被「致盲」。「王车易位」可交换两个占地相同的单位，最远可达施法者移动范围外一格。",
                        "「奥术结界祝福」「护佑鬃毛祝福」「箭矢翼盾祝福」和「天使军团祝福」现在作用于全军，只要提供祝福的生物存活便持续生效。攻击法术的伤害等于部队中存活生物数量乘以法术强度。憎恶不再拥有「眩晕光环」。",
                    ],
                },
                {
                    title: "有据可查的排位",
                    items: [
                        "退出排位对局有了公开规则。提前退出会连同结算时的伤亡一并记录，同样的规则也在官网和客户端中公示。",
                        "声望、玩家举报、封禁通知和申诉成为排位的一部分。赛季奖励规则说明了领奖方式，每个结束的赛季都有结果页面。",
                        "个人资料显示战略、段位、金币和更完整的对局历史。金币与预测的措辞遵循术语表：你看到的是金币总额，赌注花费的是可用金币。",
                    ],
                },
                {
                    title: "你的屏幕与共享沙盒",
                    items: [
                        "你可以选择己方军队位于战场的哪一侧。镜像只作用于你的屏幕；回放、观众和对手看到的仍是真实的左右位置。你还可以为军队挑选颜色。",
                        "战斗中会播放生物音效。",
                        "邀请好友进入合作沙盒，双方准备就绪后在同一战场上对战。你可以观看好友正在进行的对局，连接标识会提示掉线，横幅可带你返回离开的对局。",
                    ],
                },
                {
                    title: "官网",
                    items: [
                        "知识库已对照引擎核对：技能、法术、神器、克制关系，以及每件神器最适合哪些军队。俄文版收录了同样的条目。",
                        "用英语或俄语向 AI 提问，回答会使用提问时的语言。",
                        "在玩家中心将鼠标悬停在单位、神器、强化、羁绊或战略上即可打开其卡片，页头按钮也恢复了响应。",
                    ],
                },
            ],
            roster: [],
            closing: "0.1.6版本保留了同样的四大阵营和57种生物，让战斗、赛季与公开规则彼此一致。",
        },
        {
            version: "v0.1.5",
            date: "2026年8月16日",
            commit: "2c4952f6",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/2c4952f6bff904e820a9c5bad5a649870554a923",
            commits: [
                {
                    label: "客户端",
                    commit: "2c4952f6",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/2c4952f6bff904e820a9c5bad5a649870554a923",
                },
                {
                    label: "common",
                    commit: "68b879b",
                    href: "https://github.com/o1dstaRs/heroes-of-crypto-common/commit/68b879bc779904e8d469be053ef28b129af74167",
                },
            ],
            title: "全新引擎、排位模式与更广阔的战场",
            impact: "Heroes of Crypto 迄今最大的更新：战斗客户端改用 PixiJS，在线排位正式上线，每支军队都有了更多战斗与成长的方式。",
            stats: [
                { value: "57", label: "种生物" },
                { value: "110", label: "项技能" },
                { value: "49", label: "种法术" },
                { value: "24", label: "件神器" },
            ],
            sections: [
                {
                    title: "重建的战斗客户端",
                    items: [
                        "战斗表现迁移至 PixiJS：渲染更流畅，目标选择与特效更清晰，界面全面重新设计，回放也更忠实于原局。",
                        "排位战斗现在由游戏服务器权威结算，支持断线重连，并能稳定恢复进行中的对局状态。",
                        "新战场加入了障碍、可破坏地形、元素互动，以及在战斗拖长时降临的末日审判。",
                    ],
                },
                {
                    title: "更多组建军队的方式",
                    items: [
                        "17种生物加入四大阵营，包括铁匠、树精、蛛魔女王、憎恶、美人鱼和狂暴野猪。",
                        "图鉴现有110个技能和49个法术，新增元素攻击与防御、锻造与符文、中毒、藤蔓、召唤、火焰地形、新光环和控制效果。",
                        "24件一阶与二阶神器（包括有代价的诅咒神器）与战略、队伍强化和阵营羁绊一起，成为战前的重要抉择。",
                    ],
                },
                {
                    title: "排位、AI 与成长",
                    items: [
                        "在线排位现已涵盖匹配、选择与禁用、隐藏的军队配置、布阵、战斗、重连、观战和回放。",
                        "AI 练习赛采用经自我对弈训练的新对手，在征召、布阵、法术运用和战斗决策上都更强。",
                        "定级赛、段位、晋级、赛季金币、预测以及可选的金币赌注，让每场对局都有更广阔的竞技背景。",
                    ],
                },
                {
                    title: "个人资料与界面表现",
                    items: [
                        "玩家资料现在汇集了段位、对局历史、回放、战斗统计、金币记录和预测记录；好友与聊天可通过社交栏使用。",
                        "竞技场、征召、战前配置、战斗界面、玩家中心和知识库都经过重新设计，让你在桌面端和移动端都能更清楚地做出决策。",
                        "本次更新还包括大量战斗正确性修复、平衡调整、本地化、无障碍改进和视觉打磨。",
                    ],
                },
            ],
            roster: [],
            closing: "0.1.5版本把最初的战斗试验场变成了完整的竞技循环，为每一类玩家提供了更大的沙盒。",
        },
        {
            version: "v0.1.4",
            date: "2024年10月27日",
            commit: "97a9a2c",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/97a9a2c8885f1a095e0baae478af73f2f507d5b9",
            title: "队伍强化与阵营羁绊",
            impact: "一次策略层面的更新：各队现在要在第一个单位行动之前，做出有分量的战前投入选择。",
            stats: [
                { value: "6", label: "每队强化点数" },
                { value: "5", label: "条强化路线" },
                { value: "4", label: "个阵营羁绊系列" },
            ],
            sections: [
                {
                    title: "主要功能",
                    items: [
                        "队伍强化上线。每支队伍开局拥有6点强化点数，用于定制自己的战略。",
                        "布阵强化提供更多阵型选择，提升对战场的控制。",
                        "护甲强化提高单位耐久，最高+21%护甲。",
                        "力量强化增强近战，最高+27%攻击。",
                        "狙击强化增强远程压制，最高+24%攻击与+70%射程。",
                        "移动强化提高战术机动性，最高+2移动步数。",
                    ],
                },
                {
                    title: "阵营羁绊",
                    items: [
                        "生命阵营可解锁兵力加成，让开局更强势，还能解锁士气，强化全军。",
                        "混沌阵营获得机动加成，以及攻击附带「破势」的几率，可使敌方技能失效。",
                        "力量阵营扩大光环范围，并提升部队的技能强度。",
                        "自然阵营通过额外的布阵空间提升战场控制，并为飞行单位增加护甲。",
                    ],
                },
                {
                    title: "布阵与平衡",
                    items: [
                        "布阵简化为围绕可升级的宽阵型展开。",
                        "羁绊效果现在随同阵营单位数量提升：2、4、6个单位分别对应1、2、3级。",
                        "强化点数系统让战前的资源分配更加清晰。",
                        "布阵升级现已并入强化，不再是独立的战术层。",
                    ],
                },
            ],
            roster: [],
            closing: "谨慎选择强化，有意识地叠加阵营加成，战场将以全新的方式为你展开。",
        },
        {
            version: "v0.1.3",
            date: "2024年10月13日",
            commit: "a9c9b0d",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/a9c9b0ded050d62d3a78f5119734c3fb0f81a527",
            title: "候选发布版最终阵容",
            impact: "首个候选发布版的军队名单已锁定：四大阵营、40个单位，以及决定初始对局环境的技能组合。",
            stats: [
                { value: "20", label: "个法术就绪" },
                { value: "40", label: "个单位已实装" },
                { value: "8", label: "种可用效果" },
                { value: "10", label: "种光环效果就绪" },
                { value: "67", label: "项独特技能" },
            ],
            sections: [
                {
                    title: "候选发布版内容",
                    items: [
                        "首个候选发布版的最终生物名单已经确定。",
                        "技能、法术、光环和效果构成了公开对局平衡的基础内容。",
                        "本次更新还包括界面改进、错误修复、玩法平衡、新地图类型和整体打磨。",
                    ],
                },
            ],
            roster: releaseCandidateRosterZh,
            closing: "这套阵容、法术、技能与光环，构成了首个候选发布版的最终内容基线。",
        },
        {
            version: "v0.1.2",
            date: "2024年6月12日",
            commit: "b779327",
            href: "https://github.com/o1dstaRs/heroes-of-crypto-client/commit/b7793274821690a0c7d707f9e8ff04f93426c9c1",
            title: "AI 与核心机制更新",
            impact: "一次以机制为主的更新，聚焦预测对战、更清晰的回合节奏、新的单位定位以及正确的攻击结算。",
            stats: [
                { value: "5", label: "个新单位" },
                { value: "7", label: "项新技能" },
                { value: "60秒", label: "队伍每轮上限" },
            ],
            sections: [
                {
                    title: "AI 与战斗流程",
                    items: [
                        "为预测对战加入了行为可预测的近战单位 AI。",
                        "同样的自动战斗行为可通过新的 AI 按钮进行测试。",
                        "重新计算了回合计时：队伍每轮最长60秒，每次行动最短3秒、最长15秒。",
                    ],
                },
                {
                    title: "新单位",
                    items: ["混沌：巨魔。", "混沌：地精骑士。", "混沌：伊夫利特。", "生命：十字军。", "自然：矮妖精。"],
                },
                {
                    title: "新技能",
                    items: [
                        "「穿刺长矛」让半人马在任何攻击中无视敌方护甲。",
                        "「强健体魄」按部队强度使半人马的生命值提高10–50%。",
                        "「重甲」使地精骑士的护甲提高50%，但受到的法术伤害也提高50%。",
                        "「火元素」使单位抵抗火焰攻击，但受到的水系伤害提高50%。",
                        "「火焰护盾」让伊夫利特将最多40%的所受伤害以火焰伤害反弹。",
                        "「野性再生」让巨魔在其回合开始时恢复全部生命值。",
                        "「眩晕」使侍从和兽人有30%的几率令敌人无法行动。",
                    ],
                },
                {
                    title: "修复与改进",
                    items: [
                        "修复了「能工巧匠」的行为，远程攻击不再翻倍。",
                        "随机数生成改为基于密码学的随机源。",
                        "改进了攻击动画处理，动画时机与实际攻击一致。",
                        "修正了「双重射击」和「双重重拳」的动画。",
                        "「双重射击」现在可以命中同一直线上的多个目标。",
                        "兽人不再拥有「能工巧匠」技能。",
                        "对全体单位的属性做了小幅调整。",
                    ],
                },
            ],
            roster: [],
            closing: "最终，战斗循环更加干净，测试更易读懂，AI 对战的基础也更加牢固。",
        },
        {
            version: "v0.1.1",
            date: "2024年4月13日",
            commit: "",
            href: "",
            title: "新单位与新技能",
            impact: "一次内容与性能更新：加入了标志性技能，同时让游戏加载轻快了许多。",
            stats: [
                { value: "7倍", label: "游戏包体缩减" },
                { value: "2", label: "个后期新单位" },
                { value: "6+", label: "项技能与地图修复" },
            ],
            sections: [
                {
                    title: "新单位与新技能",
                    items: [
                        "为生命阵营加入天使，为力量阵营加入比蒙巨兽。",
                        "为黑龙加入「火焰吐息」，对目标身后的单位（包括友军）造成火焰伤害。",
                        "为九头蛇加入「闪电回旋」，使其攻击或反击周围所有敌方目标。",
                        "加入「狙击手」：弩手无论距离远近都造成全额远程伤害。",
                        "加入「皮甲」：弩手对远程攻击只有50%护甲。",
                        "加入「补给有限」：弩手的射击次数取决于部队规模，射击次数 = 部队规模 × 2。",
                        "更新了「双重重拳」和「双重射击」的图标，使两者设计风格一致。",
                    ],
                },
                {
                    title: "地图与玩法打磨",
                    items: [
                        "地图缩小时，单位现在会正确地向中心移动。",
                        "如果正在收缩的行或列已被完全占满，位于其中的单位会被消灭。",
                        "地图收窄时，树木会被替换为空白格。",
                        "幸运现在作为附加项计入技能强度的总计算。",
                        "战斗开始前即可看到远程单位的全额伤害区域。",
                    ],
                },
                {
                    title: "性能与稳定性",
                    items: [
                        "所有图片资源由 PNG 改为 WebP，游戏总包体缩小了7倍。",
                        "Web 应用状态只在必要时重新加载，因此帧率和单位移动更加流畅。",
                        "大量错误修复与改进，让项目离开源和 AI 预测对战更近了一步。",
                    ],
                },
            ],
            roster: [],
            closing: "这次更新让游戏更快、更清晰，也更接近预想中的公开战斗体验。",
        },
        {
            version: "v0.1.0",
            date: "2024年1月11日",
            commit: "",
            href: "",
            title: "首个公开试验场",
            impact: "首个公开试验场开放了战场，让玩家可以在浏览器中体验核心战斗循环。",
            stats: [
                { value: "4", label: "大阵营" },
                { value: "3", label: "种单位定位" },
                { value: "9", label: "个初始技能与法术" },
            ],
            sections: [
                {
                    title: "初始试验场内容",
                    items: [
                        "推出首个公开战斗试验场，任何人都可以试玩现有的阵营和单位。",
                        "加入混沌、力量、生命和自然四大阵营及其首批单位。",
                        "加入远程、近战和魔法三种单位定位。",
                        "实现了「一人成军」「暗影之触」「双重重拳」「双重射击」「能工巧匠」「无尽箭袋」和「魔化皮肤」的早期技能逻辑。",
                        "实现了「召唤狼群」和「援手」的早期法术逻辑。",
                    ],
                },
            ],
            roster: [],
            closing: "这为之后各个版本所依托的、以浏览器为先的战术游戏奠定了基础。",
        },
    ] satisfies PatchNote[],
};
