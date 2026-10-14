export const UI_SCALE_KEY = "ui_scale";
export const DEFAULT_UI_SCALE = 100;
export const PRESET_UI_SCALES = [80, 90, 100, 110, 125, 150];

export const getUiScale = () => {
    if (typeof window === "undefined") return DEFAULT_UI_SCALE;
    try {
        const stored = localStorage.getItem(UI_SCALE_KEY);
        if (stored) {
            const num = parseInt(stored, 10);
            if (!isNaN(num) && num >= 50 && num <= 200) {
                return num;
            }
        }
    } catch (_) {}
    return DEFAULT_UI_SCALE;
};

export const setUiScale = (scale) => {
    const clamped = Math.min(200, Math.max(50, Math.round(Number(scale) || DEFAULT_UI_SCALE)));
    if (typeof document !== "undefined") {
        document.documentElement.style.setProperty("--ui-scale", `${clamped}%`);
        document.documentElement.style.fontSize = `${clamped}%`;
    }
    if (typeof window !== "undefined") {
        try {
            localStorage.setItem(UI_SCALE_KEY, String(clamped));
            window.dispatchEvent(
                new CustomEvent("ui-scale-change", { detail: { scale: clamped } })
            );
        } catch (_) {}
    }
    return clamped;
};

export const resetUiScale = () => {
    return setUiScale(DEFAULT_UI_SCALE);
};
