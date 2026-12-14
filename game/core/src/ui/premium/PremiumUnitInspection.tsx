import React, { createContext, useContext } from "react";
import { Tooltip } from "../primitives/Tooltip";

import { PremiumButton } from "./PremiumButton";
import { useAskPremiumQuestion, type PremiumInspectionFocus } from "./PremiumSearchPromptContext";
import { premiumUnitQuestion } from "./premiumQuestions";
import { PremiumIcon } from "../PremiumIcon";
import { tf, useTranslation } from "../../i18n/i18n";

export const PremiumUnitInspectionContext = createContext<PremiumInspectionFocus | undefined>(undefined);

export const PremiumUnitQuestionButton: React.FC<{
    topic?: { kind: "ability" | "status"; name: string };
    iconOnly?: boolean;
}> = ({ topic, iconOnly = false }) => {
    const focus = useContext(PremiumUnitInspectionContext);
    const askQuestion = useAskPremiumQuestion();
    const { t } = useTranslation();
    if (!focus || !askQuestion) return null;
    const label = topic
        ? tf("Explain {topic} on {unit} with Premium", { topic: t(topic.name), unit: t(focus.name) })
        : tf("Explain {unit} with Premium", { unit: t(focus.name) });
    const button = (
        <PremiumButton
            size="sm"
            variant="plain"
            aria-label={label}
            startDecorator={iconOnly ? null : undefined}
            onClick={(event) => {
                event.stopPropagation();
                askQuestion(premiumUnitQuestion(focus.name, topic), focus);
            }}
            sx={{
                minHeight: iconOnly ? 22 : 24,
                minWidth: iconOnly ? 22 : undefined,
                px: iconOnly ? 0 : 0.5,
                py: 0,
                fontSize: 11,
                alignSelf: "center",
                flexShrink: 0,
            }}
        >
            {iconOnly ? <PremiumIcon size={16} /> : t(topic ? "Explain effect" : "Explain this unit")}
        </PremiumButton>
    );
    return iconOnly ? (
        <Tooltip title={label} describeChild>
            {button}
        </Tooltip>
    ) : (
        button
    );
};
