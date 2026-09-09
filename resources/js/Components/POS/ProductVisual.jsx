import React from "react";
import { IconShoppingBag } from "@tabler/icons-react";

export default function ProductVisual({ product, compact = false, className = "" }) {
    const productName = product?.title?.trim() || "Produk";

    return (
        <div
            className={`relative isolate flex items-center justify-center overflow-hidden bg-gradient-to-br from-primary-50 via-primary-100 to-primary-200 dark:from-primary-950 dark:via-primary-900/70 dark:to-primary-800/70 ${className}`}
            aria-hidden="true"
        >
            <span className="absolute -right-6 -top-8 h-20 w-20 rounded-full bg-primary-400/20" />
            <span className="absolute -bottom-8 -left-5 h-16 w-16 rounded-full bg-white/60 dark:bg-primary-500/10" />
            <div
                className={`${
                    compact
                        ? "max-w-[90%] px-1 text-[9px] leading-tight line-clamp-2"
                        : "max-w-full px-5 text-sm leading-snug line-clamp-4"
                } relative z-10 text-center font-extrabold text-primary-900 dark:text-primary-200`}
            >
                {productName}
            </div>
            {!compact && (
                <IconShoppingBag
                    size={16}
                    className="absolute bottom-3 right-3 text-primary-700/45 dark:text-primary-300/40"
                />
            )}
        </div>
    );
}
