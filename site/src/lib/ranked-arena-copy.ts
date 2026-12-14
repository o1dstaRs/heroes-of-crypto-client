import type { Language } from "./site-data";

export interface RankedArenaCopy {
    eyebrow: string;
    title: string;
    body: string;
    connecting: string;
    live: string;
    partial: string;
    unavailable: string;
    updated: string;
    seasonEndsIn: string;
    refresh: string;
    refreshing: string;
    playersTab: string;
    gamesTab: string;
    leaguesTab: string;
    searchLabel: string;
    searchPlaceholder: string;
    clearSearch: string;
    filterLabel: string;
    sortLabel: string;
    allLeagues: string;
    /** Field label for a single standing ("League: Champion"). */
    leagueLabel: string;
    /** League display names indexed 1..5 (worst -> best), mirroring the server's LEAGUE_NAMES. */
    leagueNames: readonly [string, string, string, string, string];
    /** Field label for the gold third a player sits in inside their league. */
    wealthLabel: string;
    /** Wealth tier names indexed 1..3 (poorest -> richest), mirroring the server's WEALTH_NAMES. */
    wealthNames: readonly [string, string, string];
    allStages: string;
    pickStage: string;
    placementStage: string;
    fightStage: string;
    sortRank: string;
    sortRating: string;
    sortGold: string;
    gold: string;
    bansLabel: string;
    bansNone: string;
    marketTitle: string;
    marketTotal: string;
    marketBets: string;
    marketPredict: string;
    marketBetOn: string;
    marketSignInHint: string;
    marketPlace: string;
    marketPlacing: string;
    marketCancel: string;
    marketAmountPlaceholder: string;
    marketPreview: string;
    marketPreviewHint: string;
    marketRules: string;
    marketYourBet: string;
    marketToReturn: string;
    marketSignIn: string;
    /** Shown when a prediction is refused for a reason the page cannot name. */
    marketError: string;
    sortWinRate: string;
    sortWins: string;
    sortStreak: string;
    position: string;
    player: string;
    rating: string;
    record: string;
    winRate: string;
    peakRating: string;
    currentStreak: string;
    lastBattle: string;
    winStreak: string;
    lossStreak: string;
    noStreak: string;
    unranked: string;
    upperDivision: string;
    middleDivision: string;
    lowerDivision: string;
    noDivision: string;
    timeNow: string;
    timeMinutes: string;
    timeHours: string;
    timeDays: string;
    playRanked: string;
    noPlayers: string;
    calibratingHeading: string;
    calibratingProgress: string;
    recalibratingBadge: string;
    noGames: string;
    noLeagues: string;
    rankedGame: string;
    casualGame: string;
    watchLive: string;
    notWatchable: string;
    started: string;
    versus: string;
    aiLabel: string;
    leaguePlayers: string;
    ratingBand: string;
    viewPlayers: string;
    topPlayers: string;
    activePlayers: string;
    calibratingPlayers: string;
    collapsedTitle: string;
    collapsedBody: string;
    errorTitle: string;
    errorBody: string;
    retry: string;
    noJs: string;
    heroLadderEyebrow: string;
    heroLadderTitle: string;
    heroLadderBody: string;
    previousPlayers: string;
    nextPlayers: string;
    viewFullLadder: string;
    showingRanks: string;
    loadingTopPlayers: string;
    viewProfile: string;
    gamesPlayed: string;
    ladderRank: string;
    rankedStatus: string;
    recentForm: string;
    resultWin: string;
    resultLoss: string;
    resultDraw: string;
    resultUnavailable: string;
    showMoreGames: string;
}

export const rankedArenaCopy = {
    en: {
        eyebrow: "Ranked arena",
        title: "Meet the players defining the meta",
        body: "Follow the strongest players, discover battles in progress, and see how every league is taking shape.",
        connecting: "Connecting to the arena",
        live: "Live",
        partial: "Some arena data is unavailable",
        unavailable: "Arena unavailable",
        updated: "Updated {time}",
        seasonEndsIn: "ends in {days}d",
        refresh: "Refresh arena",
        refreshing: "Refreshing arena",
        playersTab: "Full standings",
        gamesTab: "Active games",
        leaguesTab: "Leagues",
        searchLabel: "Search the ranked arena",
        searchPlaceholder: "Search players, games, or leagues",
        clearSearch: "Clear search",
        filterLabel: "Filter",
        sortLabel: "Sort by",
        allLeagues: "All leagues",
        leagueLabel: "League",
        leagueNames: ["Aspirant", "Vanguard", "Marshal", "Overlord", "Demigod"],
        wealthLabel: "Purse",
        wealthNames: ["Ragged", "Stacked", "Whale"],
        allStages: "All stages",
        pickStage: "Picking",
        placementStage: "Placement",
        fightStage: "Battle",
        sortRank: "Rank",
        sortRating: "MMR",
        sortGold: "Gold",
        gold: "Gold",
        bansLabel: "Bans",
        bansNone: "Not picked",
        marketTitle: "Prediction market",
        marketTotal: "Total",
        marketBets: "{n} predictions",
        marketPredict: "Predict",
        marketBetOn: "Predict a win for",
        marketSignInHint: "Pick a side and sign in. Predictions use {currency}.",
        marketPlace: "Predict",
        marketPlacing: "Placing…",
        marketCancel: "Cancel",
        marketAmountPlaceholder: "Amount · {currency}",
        marketPreview: "{stake} on {side} returns {total} (+{profit} profit) at the current pools.",
        marketPreviewHint: "Pick a side and an amount to see the payout.",
        marketRules:
            "One prediction per game, final once made. No commission — winners split the losing pool. A draw forfeits every prediction.",
        marketYourBet: "Your prediction: {amount} on {side}",
        marketToReturn: "Returns {amount}",
        marketSignIn: "Sign in to predict",
        marketError: "Could not place the prediction",
        sortWinRate: "Win rate",
        sortWins: "Wins",
        sortStreak: "Streak",
        position: "Position",
        player: "Player",
        rating: "MMR",
        record: "Record",
        winRate: "Win rate",
        peakRating: "Peak MMR",
        currentStreak: "Current streak",
        lastBattle: "Last battle",
        winStreak: "{n} win streak",
        lossStreak: "{n} loss streak",
        noStreak: "No active streak",
        unranked: "Unranked",
        upperDivision: "Upper division",
        middleDivision: "Middle division",
        lowerDivision: "Lower division",
        noDivision: "No division",
        timeNow: "now",
        timeMinutes: "{n}m",
        timeHours: "{n}h",
        timeDays: "{n}d",
        playRanked: "Play ranked",
        noPlayers: "No ranked players match this search yet.",
        calibratingHeading: "In calibration",
        calibratingProgress: "Calibration {played}/{required}",
        recalibratingBadge: "returning",
        noGames: "No active games match this search right now.",
        noLeagues: "No leagues match this search yet.",
        rankedGame: "Ranked game",
        casualGame: "Casual game",
        watchLive: "Watch live",
        notWatchable: "Spectating unavailable",
        started: "Started {time}",
        versus: "vs",
        aiLabel: "AI {version}",
        leaguePlayers: "{n} players",
        ratingBand: "{min}–{max} MMR",
        viewPlayers: "View players",
        topPlayers: "Top {n}",
        activePlayers: "{n} active players",
        calibratingPlayers: "{n} calibrating",
        collapsedTitle: "One shared league is active",
        collapsedBody:
            "The ranked population is still growing, so every active player currently competes in one league.",
        errorTitle: "The arena could not be reached",
        errorBody: "Live ranked data is temporarily unavailable. Try again in a moment.",
        retry: "Try again",
        noJs: "Enable JavaScript to load live standings, active games, and league populations.",
        heroLadderEyebrow: "Live ranked ladder",
        heroLadderTitle: "Top players",
        heroLadderBody: "The sharpest minds currently fighting for the crown.",
        previousPlayers: "Previous ranked players",
        nextPlayers: "Next ranked players",
        viewFullLadder: "Explore the full ladder",
        showingRanks: "Ranks {start}–{end} of {total}",
        loadingTopPlayers: "Finding the top players",
        viewProfile: "View player profile",
        gamesPlayed: "Ranked games",
        ladderRank: "Ladder rank",
        rankedStatus: "Ranked status",
        recentForm: "Last 5 games",
        resultWin: "Win",
        resultLoss: "Loss",
        resultDraw: "Draw",
        resultUnavailable: "No game",
        showMoreGames: "Show {n} more · {remaining} remaining",
    },
    ru: {
        eyebrow: "Рейтинговая арена",
        title: "Игроки, которые определяют мету",
        body: "Следите за сильнейшими игроками, находите идущие бои и наблюдайте, как формируется каждая лига.",
        connecting: "Подключаемся к арене",
        live: "В эфире",
        partial: "Часть данных арены недоступна",
        unavailable: "Арена недоступна",
        updated: "Обновлено {time}",
        seasonEndsIn: "до конца {days} дн.",
        refresh: "Обновить арену",
        refreshing: "Обновляем арену",
        playersTab: "Полный рейтинг",
        gamesTab: "Активные игры",
        leaguesTab: "Лиги",
        searchLabel: "Поиск по рейтинговой арене",
        searchPlaceholder: "Игроки, игры или лиги",
        clearSearch: "Очистить поиск",
        filterLabel: "Фильтр",
        sortLabel: "Сортировка",
        allLeagues: "Все лиги",
        leagueLabel: "Лига",
        leagueNames: ["Новобранец", "Авангард", "Маршал", "Владыка", "Полубог"],
        wealthLabel: "Кошелёк",
        // Prefixed onto the league name ("Зажиточный Маршал"); "Кит" is the community's own term.
        wealthNames: ["Нищий", "Зажиточный", "Кит"],
        allStages: "Все стадии",
        pickStage: "Выбор армии",
        placementStage: "Расстановка",
        fightStage: "Бой",
        sortRank: "Место",
        sortRating: "MMR",
        sortGold: "Золото",
        gold: "Золото",
        bansLabel: "Запрет",
        bansNone: "Не выбрано",
        marketTitle: "Рынок прогнозов",
        marketTotal: "Всего",
        marketBets: "{n} {прогноз|прогноза|прогнозов}",
        marketPredict: "Прогноз",
        marketBetOn: "Прогноз на победу",
        marketSignInHint: "Выберите сторону и войдите. Валюта прогнозов: {currency}.",
        marketPlace: "Сделать прогноз",
        marketPlacing: "Отправляем…",
        marketCancel: "Отмена",
        marketAmountPlaceholder: "Сумма · {currency}",
        marketPreview: "При текущих банках прогноз {stake} на {side} вернёт {total} (+{profit} прибыли).",
        marketPreviewHint: "Выберите сторону и сумму, чтобы увидеть выплату.",
        marketRules:
            "Один прогноз на игру, изменить нельзя. Без комиссии — угадавшие делят банк проигравшей стороны. При ничьей все прогнозы теряются.",
        marketYourBet: "Ваш прогноз: {amount} на {side}",
        marketToReturn: "Вернёт {amount}",
        marketSignIn: "Войдите, чтобы делать прогнозы",
        marketError: "Не удалось сделать прогноз",
        sortWinRate: "Процент побед",
        sortWins: "Победы",
        sortStreak: "Серия",
        position: "Место",
        player: "Игрок",
        rating: "MMR",
        record: "Результат",
        winRate: "Процент побед",
        peakRating: "Пиковый MMR",
        currentStreak: "Текущая серия",
        lastBattle: "Последний бой",
        winStreak: "Побед подряд: {n}",
        lossStreak: "Поражений подряд: {n}",
        noStreak: "Нет активной серии",
        unranked: "Без рейтинга",
        upperDivision: "Высший дивизион",
        middleDivision: "Средний дивизион",
        lowerDivision: "Нижний дивизион",
        noDivision: "Без дивизиона",
        timeNow: "сейчас",
        timeMinutes: "{n} мин",
        timeHours: "{n} ч",
        timeDays: "{n} дн",
        playRanked: "Играть в рейтинг",
        noPlayers: "По этому запросу рейтинговые игроки не найдены.",
        calibratingHeading: "На калибровке",
        calibratingProgress: "Калибровка {played}/{required}",
        recalibratingBadge: "возвращение",
        noGames: "Сейчас нет активных игр по этому запросу.",
        noLeagues: "По этому запросу лиги не найдены.",
        rankedGame: "Рейтинговая игра",
        casualGame: "Обычная игра",
        watchLive: "Смотреть бой",
        notWatchable: "Просмотр недоступен",
        started: "Начало {time}",
        versus: "против",
        aiLabel: "ИИ {version}",
        leaguePlayers: "{n} {игрок|игрока|игроков}",
        ratingBand: "MMR {min}–{max}",
        viewPlayers: "Показать игроков",
        topPlayers: "Топ-{n}",
        activePlayers: "Активных игроков: {n}",
        calibratingPlayers: "На калибровке: {n}",
        collapsedTitle: "Сейчас действует одна общая лига",
        collapsedBody: "Рейтинговая аудитория ещё растёт, поэтому все активные игроки пока соревнуются в одной лиге.",
        errorTitle: "Не удалось связаться с ареной",
        errorBody: "Рейтинговые данные временно недоступны. Повторите попытку через несколько секунд.",
        retry: "Повторить",
        noJs: "Включите JavaScript, чтобы загрузить рейтинг, активные игры и состав лиг.",
        heroLadderEyebrow: "Рейтинг в реальном времени",
        heroLadderTitle: "Лучшие игроки",
        heroLadderBody: "Сильнейшие стратеги, которые прямо сейчас сражаются за корону.",
        previousPlayers: "Предыдущие игроки рейтинга",
        nextPlayers: "Следующие игроки рейтинга",
        viewFullLadder: "Открыть весь рейтинг",
        showingRanks: "Места {start}–{end} из {total}",
        loadingTopPlayers: "Ищем лучших игроков",
        viewProfile: "Открыть профиль игрока",
        gamesPlayed: "Рейтинговые игры",
        ladderRank: "Место в рейтинге",
        rankedStatus: "Статус в рейтинге",
        recentForm: "Последние 5 игр",
        resultWin: "Победа",
        resultLoss: "Поражение",
        resultDraw: "Ничья",
        resultUnavailable: "Нет игры",
        showMoreGames: "Показать ещё {n} · осталось {remaining}",
    },
    zh: {
        eyebrow: "排位竞技场",
        title: "认识引领版本风向的玩家",
        body: "关注最强玩家，发现正在进行的战斗，看看每个段位如何成形。",
        connecting: "正在连接竞技场",
        live: "直播中",
        partial: "部分竞技场数据暂不可用",
        unavailable: "竞技场暂不可用",
        updated: "{time}更新",
        seasonEndsIn: "{days}天后结束",
        refresh: "刷新竞技场",
        refreshing: "正在刷新竞技场",
        playersTab: "完整排名",
        gamesTab: "进行中的对局",
        leaguesTab: "段位",
        searchLabel: "搜索排位竞技场",
        searchPlaceholder: "搜索玩家、对局或段位",
        clearSearch: "清除搜索",
        filterLabel: "筛选",
        sortLabel: "排序方式",
        allLeagues: "全部段位",
        leagueLabel: "段位",
        leagueNames: ["新秀", "先锋", "元帅", "霸主", "半神"],
        wealthLabel: "财富",
        // Joined to the league name without a space ("落魄新秀", "半神巨鲸"), as the game writes them.
        wealthNames: ["落魄", "富足", "巨鲸"],
        allStages: "全部阶段",
        pickStage: "征召",
        placementStage: "布阵",
        fightStage: "战斗",
        sortRank: "排名",
        sortRating: "MMR",
        sortGold: "金币",
        gold: "金币",
        bansLabel: "禁用",
        bansNone: "未选择",
        marketTitle: "预测市场",
        marketTotal: "总计",
        marketBets: "{n}笔预测",
        marketPredict: "预测",
        marketBetOn: "预测获胜",
        marketSignInHint: "选择一方并登录。预测使用{currency}。",
        marketPlace: "提交预测",
        marketPlacing: "正在提交……",
        marketCancel: "取消",
        marketAmountPlaceholder: "金额 · {currency}",
        marketPreview: "按当前奖池，为 {side} 投入{stake}可获回报{total}（盈利+{profit}）。",
        marketPreviewHint: "选择一方并输入金额，即可查看回报。",
        marketRules: "每局限预测一次，提交后不可更改。不收手续费——猜中的一方瓜分失败方的奖池。平局时所有预测均被没收。",
        marketYourBet: "你的预测：{side}（{amount}）",
        marketToReturn: "回报{amount}",
        marketSignIn: "登录后即可预测",
        marketError: "预测提交失败",
        sortWinRate: "胜率",
        sortWins: "胜场",
        sortStreak: "连胜/连败",
        position: "名次",
        player: "玩家",
        rating: "MMR",
        record: "战绩",
        winRate: "胜率",
        peakRating: "最高 MMR",
        currentStreak: "当前连续战绩",
        lastBattle: "最近一战",
        winStreak: "{n}连胜",
        lossStreak: "{n}连败",
        noStreak: "无连续战绩",
        unranked: "未定级",
        upperDivision: "上游梯队",
        middleDivision: "中游梯队",
        lowerDivision: "下游梯队",
        noDivision: "无梯队",
        timeNow: "刚刚",
        timeMinutes: "{n}分钟前",
        timeHours: "{n}小时前",
        timeDays: "{n}天前",
        playRanked: "开始排位",
        noPlayers: "暂无符合搜索条件的排位玩家。",
        calibratingHeading: "定级中",
        calibratingProgress: "定级赛{played}/{required}",
        recalibratingBadge: "重返天梯",
        noGames: "当前没有符合搜索条件的进行中对局。",
        noLeagues: "暂无符合搜索条件的段位。",
        rankedGame: "排位对局",
        casualGame: "休闲对局",
        watchLive: "实时观战",
        notWatchable: "暂不可观战",
        started: "{time}开始",
        versus: "对阵",
        aiLabel: "AI {version}",
        leaguePlayers: "{n}名玩家",
        ratingBand: "MMR {min}–{max}",
        viewPlayers: "查看玩家",
        topPlayers: "前{n}名",
        activePlayers: "活跃玩家：{n}",
        calibratingPlayers: "定级中：{n}",
        collapsedTitle: "目前只开放一个共同段位",
        collapsedBody: "排位玩家数量仍在增长，因此目前所有活跃玩家都在同一段位中竞争。",
        errorTitle: "无法连接竞技场",
        errorBody: "实时排位数据暂时不可用，请稍后重试。",
        retry: "重试",
        noJs: "请启用 JavaScript，以加载实时排名、进行中的对局和各段位人数。",
        heroLadderEyebrow: "实时排位天梯",
        heroLadderTitle: "顶尖玩家",
        heroLadderBody: "此刻正在争夺王冠的最强策略家。",
        previousPlayers: "上一组排位玩家",
        nextPlayers: "下一组排位玩家",
        viewFullLadder: "查看完整天梯",
        showingRanks: "第{start}–{end}名，共{total}名",
        loadingTopPlayers: "正在寻找顶尖玩家",
        viewProfile: "查看玩家资料",
        gamesPlayed: "排位场次",
        ladderRank: "天梯排名",
        rankedStatus: "排位状态",
        recentForm: "最近5场",
        resultWin: "胜利",
        resultLoss: "失败",
        resultDraw: "平局",
        resultUnavailable: "无对局",
        showMoreGames: "再显示{n}场 · 剩余{remaining}场",
    },
} satisfies Record<Language, RankedArenaCopy>;

export type RankedArenaLanguage = keyof typeof rankedArenaCopy;

/**
 * A standing as one label: the wealth tier joined to the league. The two lower tiers are adjectives and lead
 * ("Ragged Aspirant"); the top tier is a noun and trails ("Demigod Whale"). Chinese writes the two words together
 * ("落魄新秀", "半神巨鲸"), like the game's standingLabel.
 */
export const joinStanding = (
    language: RankedArenaLanguage,
    league: string,
    tier: string,
    tierTrails: boolean,
): string => {
    if (!tier) return league;
    const space = language === "zh" ? "" : " ";
    return tierTrails ? `${league}${space}${tier}` : `${tier}${space}${league}`;
};

/** A league name the server sent in English ("Marshal", "Unranked") in the page language; unknown names pass through. */
export const localizedLeagueName = (language: RankedArenaLanguage, englishName: string): string => {
    const name = englishName.trim();
    const index = rankedArenaCopy.en.leagueNames.findIndex((league) => league === name);
    if (index >= 0) return rankedArenaCopy[language].leagueNames[index];
    return name === rankedArenaCopy.en.unranked ? rankedArenaCopy[language].unranked : englishName;
};

/** The prediction market's refusals, as the server words them, in the other languages. */
const PREDICTION_ERRORS: Readonly<Record<string, Readonly<Record<Exclude<RankedArenaLanguage, "en">, string>>>> = {
    "Invalid prediction amount": { ru: "Недопустимая сумма прогноза", zh: "预测金额无效" },
    "Game not found": { ru: "Игра не найдена", zh: "未找到该对局" },
    "Predictions run on ranked games only": {
        ru: "Прогнозы доступны только в рейтинговых играх",
        zh: "只有排位对局可以预测",
    },
    "Predictions close when the draft ends": {
        ru: "Прогнозы закрываются, когда заканчивается драфт",
        zh: "征召结束后预测即关闭",
    },
    "Players cannot predict their own game": {
        ru: "Игроки не могут делать прогноз на свою игру",
        zh: "玩家不能预测自己的对局",
    },
    "Accounts that sign in on the same device as a player cannot predict their game": {
        ru: "Аккаунты, которые входят с того же устройства, что и игрок, не могут делать прогноз на его игру",
        zh: "与该玩家在同一设备上登录的账号不能预测其对局",
    },
    "Unknown side for this prediction": { ru: "Неизвестная сторона прогноза", zh: "预测的一方无效" },
    "You already predicted this game": { ru: "Вы уже сделали прогноз на эту игру", zh: "你已预测过这场对局" },
    "Not enough gold for that prediction": {
        ru: "Недостаточно золота для этого прогноза",
        zh: "金币不足，无法提交此预测",
    },
};

/**
 * A refused prediction's message for the page. English shows the server's own words; the other languages show the
 * known refusals translated and anything else as the generic failure, never untranslated server text.
 */
export const localizedPredictionError = (language: RankedArenaLanguage, message: string): string => {
    if (language === "en") return message || rankedArenaCopy.en.marketError;
    return PREDICTION_ERRORS[message.trim()]?.[language] ?? rankedArenaCopy[language].marketError;
};
