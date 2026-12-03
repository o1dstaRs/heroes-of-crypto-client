import React from "react";

export function WaitDenialSlash() {
    return (
        <span
            aria-hidden="true"
            style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: "76%",
                height: "8%",
                minHeight: 2,
                transform: "translate(-50%, -50%) rotate(-45deg)",
                borderRadius: 999,
                backgroundColor: "#ff5b50",
                boxShadow: "0 0 0 1px rgba(22, 6, 3, .62)",
                pointerEvents: "none",
                zIndex: 5,
            }}
        />
    );
}
