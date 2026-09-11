import React from "react";

export default function InitialVisual({ name = "?", className = "" }) {
    const initial = Array.from(String(name).trim() || "?")[0].toUpperCase();

    return (
        <div
            className={`relative isolate flex items-center justify-center overflow-hidden bg-gradient-to-br from-primary-50 via-primary-100 to-primary-200 font-extrabold text-primary-900 dark:from-primary-950 dark:via-primary-900/70 dark:to-primary-800/70 dark:text-primary-200 ${className}`}
            aria-hidden="true"
        >
            <span className="absolute -right-3 -top-4 h-10 w-10 rounded-full bg-primary-400/20" />
            <span className="absolute -bottom-4 -left-3 h-9 w-9 rounded-full bg-white/60 dark:bg-primary-500/10" />
            <span className="relative z-10">{initial}</span>
        </div>
    );
}
