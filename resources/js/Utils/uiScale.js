export const UI_SCALE_KEY = "ui_scale";
export const DEFAULT_UI_SCALE = 100;
export const MIN_UI_SCALE = 25;
export const MAX_UI_SCALE = 150;
export const PRESET_UI_SCALES = [25, 50, 75, 100, 125, 150];

export const getUiScale = () => {
    if (typeof window === "undefined") return DEFAULT_UI_SCALE;
    try {
        const stored = localStorage.getItem(UI_SCALE_KEY);
        if (stored) {
            const num = parseInt(stored, 10);
            if (!isNaN(num) && num >= MIN_UI_SCALE && num <= MAX_UI_SCALE) {
                return num;
            }
        }
    } catch (_) {}
    return DEFAULT_UI_SCALE;
};

export const setUiScale = (scale) => {
    const clamped = Math.min(
        MAX_UI_SCALE,
        Math.max(MIN_UI_SCALE, Math.round(Number(scale) || DEFAULT_UI_SCALE)),
    );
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
