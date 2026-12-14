import type { KnowledgeAiLanguage } from "./knowledge-ai-client";

/**
 * Labels of the Knowledge Base AI answer panel, in every site language. The panel speaks the language of the
 * answer, not of the page: a Russian question asked on the English page gets a Russian answer, and its
 * status line, source list, disclaimer and errors switch to Russian with it (a Chinese question, to Chinese).
 */
export interface KnowledgeAiPanelCopy {
    title: string;
    stop: string;
    sources: string;
    disclaimer: string;
    thinking: string;
    /** Shown when nothing has arrived for a while: players took a silent wait for a hang and re-asked. */
    slow: string;
    verySlow: string;
    searching: string;
    reading: string;
    listing: string;
    answering: string;
    done: string;
    cached: string;
    stopped: string;
    errorGeneric: string;
    errorRate: string;
    errorBusy: string;
    errorBudget: string;
    errorLong: string;
}

export const KNOWLEDGE_AI_PANEL_COPY: Readonly<Record<KnowledgeAiLanguage, KnowledgeAiPanelCopy>> = {
    en: {
        title: "AI answer",
        stop: "Stop",
        sources: "Sources",
        disclaimer:
            "Written by an AI from the game's own rules and data; it can still make mistakes — follow the links to verify.",
        thinking: "Searching the knowledge base…",
        slow: "Still working — this can take a few more seconds…",
        verySlow: "The assistant is busy right now — your answer is still coming.",
        searching: "Searching",
        reading: "Reading",
        listing: "Listing",
        answering: "Answering…",
        done: "Done",
        cached: "Done · cached",
        stopped: "Stopped",
        errorGeneric: "The AI assistant is unavailable right now. The regular search below still works.",
        errorRate: "Too many questions in a row. Try again in {seconds} s.",
        errorBusy: "The AI assistant is busy with other questions. Try again in a few seconds.",
        errorBudget: "The AI assistant has reached today's question limit. The regular search below still works.",
        errorLong: "That question is too long. Keep it to a few sentences.",
    },
    ru: {
        title: "Ответ ИИ",
        stop: "Остановить",
        sources: "Источники",
        disclaimer:
            "Ответ составлен ИИ по правилам и данным игры и всё же может содержать ошибки — проверяйте по ссылкам.",
        thinking: "Ищу ответ в базе знаний…",
        slow: "Ещё работаю — это может занять несколько секунд…",
        verySlow: "Помощник сейчас загружен — ответ всё равно придёт.",
        searching: "Ищу",
        reading: "Читаю",
        listing: "Собираю список",
        answering: "Отвечаю…",
        done: "Готово",
        cached: "Готово · из кеша",
        stopped: "Остановлено",
        errorGeneric: "ИИ-помощник сейчас недоступен. Обычный поиск ниже работает как обычно.",
        errorRate: "Слишком много вопросов подряд. Попробуйте снова через {seconds} с.",
        errorBusy: "ИИ-помощник занят другими вопросами. Попробуйте через несколько секунд.",
        errorBudget: "Дневной лимит вопросов к ИИ исчерпан. Обычный поиск ниже работает.",
        errorLong: "Вопрос слишком длинный. Сократите его до нескольких предложений.",
    },
    zh: {
        title: "AI 回答",
        stop: "停止",
        sources: "来源",
        disclaimer: "本回答由 AI 根据游戏规则和数据生成，仍可能出错，请点击链接核实。",
        thinking: "正在检索知识库……",
        slow: "仍在处理，可能还需要几秒钟……",
        verySlow: "AI 助手当前较忙，回答仍在路上。",
        searching: "正在搜索",
        reading: "正在阅读",
        listing: "正在整理列表",
        answering: "正在回答……",
        done: "完成",
        cached: "完成 · 来自缓存",
        stopped: "已停止",
        errorGeneric: "AI 助手暂时无法使用。下方的常规搜索仍可正常使用。",
        errorRate: "提问过于频繁，请在{seconds}秒后重试。",
        errorBusy: "AI 助手正忙于回答其他问题，请几秒后重试。",
        errorBudget: "AI 助手今日的提问次数已用完。下方的常规搜索仍可正常使用。",
        errorLong: "问题太长了，请控制在几句话以内。",
    },
};
