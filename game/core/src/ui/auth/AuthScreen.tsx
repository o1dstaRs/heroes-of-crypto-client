import React, { useEffect, useId, useRef } from "react";

import battlefield from "../../../../../site/public/assets/images/home/hero/moonlit_battle_armies_2048x1152.webp";
import "../forgeFont.css";
import "./authExperience.css";

export function AuthScreen({
    title,
    children,
    footer,
}: {
    title: string;
    children: React.ReactNode;
    footer?: React.ReactNode;
}) {
    const titleId = useId();
    const heading = useRef<HTMLHeadingElement>(null);
    const previousTitle = useRef(title);
    useEffect(() => {
        if (previousTitle.current !== title) heading.current?.focus();
        previousTitle.current = title;
    }, [title]);
    return (
        <main className="hoc-auth-view hoc-auth-view--game" aria-labelledby={titleId}>
            <div className="hoc-auth-art" aria-hidden="true">
                <img src={battlefield} alt="" />
            </div>
            <div className="hoc-auth-frame">
                <div className="hoc-auth-card">
                    <h1 id={titleId} className="hoc-auth-title" ref={heading} tabIndex={-1}>
                        {title}
                    </h1>
                    {children}
                </div>
                {footer && <div className="hoc-auth-nav">{footer}</div>}
            </div>
        </main>
    );
}
