import React, { useEffect, useState } from "react";
import {
    DEFAULT_UI_SCALE,
    MAX_UI_SCALE,
    MIN_UI_SCALE,
    PRESET_UI_SCALES,
    getUiScale,
    resetUiScale,
    setUiScale,
} from "@/Utils/uiScale";
import {
    IconArrowsMinimize,
    IconRefresh,
    IconTypography,
    IconX,
    IconZoomIn,
} from "@tabler/icons-react";

export function UiScaleControl({ compact = false }) {
    const [currentScale, setCurrentScale] = useState(getUiScale);

    useEffect(() => {
        const handler = (e) => {
            if (e.detail?.scale) {
                setCurrentScale(e.detail.scale);
            }
        };
        window.addEventListener("ui-scale-change", handler);
        return () => window.removeEventListener("ui-scale-change", handler);
    }, []);

    const handleSelectScale = (scale) => {
        const applied = setUiScale(scale);
        setCurrentScale(applied);
    };

    const handleReset = () => {
        const applied = resetUiScale();
        setCurrentScale(applied);
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="text-sm font-semibold text-slate-800 dark:text-white">
                        Skala Tampilan (Zoom UI)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        Sesuaikan ukuran teks & tombol aplikasi untuk layar tablet / WebView
                    </p>
                </div>
                <span className="px-2.5 py-1 text-xs font-bold rounded-lg bg-primary-100 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 font-mono">
                    {currentScale}%
                </span>
            </div>

            {/* Presets */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {PRESET_UI_SCALES.map((preset) => (
                    <button
                        key={preset}
                        type="button"
                        onClick={() => handleSelectScale(preset)}
                        className={`py-2 px-1 text-xs font-semibold rounded-xl border transition-all text-center ${
                            currentScale === preset
                                ? "bg-primary-600 border-primary-600 text-white shadow-sm"
                                : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
                        }`}
                    >
                        {preset}%
                    </button>
                ))}
            </div>

            {/* Slider */}
            <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-[11px] text-slate-400 font-medium">
                    <span>Kecil (25%)</span>
                    <span>Standar (100%)</span>
                    <span>Besar (150%)</span>
                </div>
                <input
                    type="range"
                    min={MIN_UI_SCALE}
                    max={MAX_UI_SCALE}
                    step="5"
                    value={currentScale}
                    onChange={(e) => handleSelectScale(Number(e.target.value))}
                    className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-primary-600"
                />
            </div>

            {/* Reset Button */}
            <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-400">
                    * Skala tersimpan khusus di perangkat ini dan tidak mempengaruhi struk cetak.
                </span>
                <button
                    type="button"
                    onClick={handleReset}
                    disabled={currentScale === DEFAULT_UI_SCALE}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-primary-600 dark:hover:text-primary-400 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                    <IconRefresh size={14} />
                    <span>Reset ke default</span>
                </button>
            </div>
        </div>
    );
}

export function UiScaleModalButton({ buttonClassName = "" }) {
    const [open, setOpen] = useState(false);
    const [scale, setScale] = useState(getUiScale);

    useEffect(() => {
        const handler = (e) => {
            if (e.detail?.scale) setScale(e.detail.scale);
        };
        window.addEventListener("ui-scale-change", handler);
        return () => window.removeEventListener("ui-scale-change", handler);
    }, []);

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className={
                    buttonClassName ||
                    "p-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-w-touch min-h-touch flex items-center justify-center text-slate-500"
                }
                title={`Skala Tampilan (${scale}%)`}
            >
                <IconTypography size={20} />
            </button>

            {open && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in"
                    onClick={() => setOpen(false)}
                >
                    <div
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 w-full max-w-md shadow-2xl space-y-4"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-2">
                                <div className="p-2 rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-950/50 dark:text-primary-400">
                                    <IconZoomIn size={18} />
                                </div>
                                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                    Skala Tampilan WebView
                                </h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                                <IconX size={18} />
                            </button>
                        </div>

                        <UiScaleControl />

                        <div className="pt-2 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                className="px-4 py-2 rounded-xl text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white transition-colors"
                            >
                                Selesai
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

export default UiScaleControl;
