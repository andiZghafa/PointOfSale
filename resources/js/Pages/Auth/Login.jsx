import { useEffect, useRef, useState } from "react";
import { Head, Link, useForm, usePage } from "@inertiajs/react";
import { useTranslation } from "react-i18next";
import AuthBotGuardFields from "@/Components/AuthBotGuardFields";
import {
    IconMail,
    IconLock,
    IconEye,
    IconEyeOff,
    IconLoader2,
} from "@tabler/icons-react";

export default function Login({ status, canResetPassword, canRegister, botGuard }) {
    const { t } = useTranslation();
    const { storeProfile } = usePage().props;
    const loginLogo = storeProfile?.login_logo || "/images/logo-apk.png";
    const appTitle = storeProfile?.name || t("auth.login.appName");
    const honeypotField = botGuard?.honeypot_field || "company_website";
    const tokenField = botGuard?.token_field || "bot_guard_token";
    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({
        email: "",
        password: "",
        remember: false,
        [honeypotField]: "",
        [tokenField]: botGuard?.token || "",
    });
    const [showPassword, setShowPassword] = useState(false);
    const emailInputRef = useRef(null);
    const passwordInputRef = useRef(null);

    useEffect(() => {
        return () => reset("password");
    }, []);

    useEffect(() => {
        const cs = getComputedStyle(document.documentElement);
        const ms = (name, fb) => {
            const v = parseFloat(cs.getPropertyValue(name));
            return Number.isFinite(v) ? v : fb;
        };
        const shakeMs = ms("--shake-dur-a", 80) * 2 + ms("--shake-dur-b", 60) * 2;
        const timers = [];

        const replayShake = (el) => {
            if (!el) return;
            el.classList.remove("is-shaking");
            void el.offsetWidth;
            el.classList.add("is-shaking");
            timers.push(setTimeout(() => el.classList.remove("is-shaking"), shakeMs + 20));
        };

        if (errors.email) replayShake(emailInputRef.current);
        if (errors.password) replayShake(passwordInputRef.current);

        return () => timers.forEach(clearTimeout);
    }, [errors]);

    const fillDemo = (email) => {
        setData((prev) => ({
            ...prev,
            email,
            password: "password",
        }));
        clearErrors("email", "password");
    };

    const submit = (e) => {
        e.preventDefault();
        post(route("login"));
    };

    return (
        <>
            <Head title={`${appTitle} — ${t("auth.login.title")}`} />

            <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 px-4 py-10 dark:bg-slate-950 sm:px-6">
                <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-primary-200/60 blur-3xl dark:bg-primary-900/30" />
                <div className="absolute -bottom-28 -right-24 h-80 w-80 rounded-full bg-primary-300/50 blur-3xl dark:bg-primary-800/20" />

                <div className="relative w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-6 shadow-2xl shadow-slate-300/40 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/20 sm:p-8">
                        {/* Logo */}
                        <div className="mb-8 text-center">
                            <Link
                                href="/"
                                className="-mb-2 inline-block h-36 w-36"
                            >
                                <img
                                    src={loginLogo}
                                    alt={appTitle}
                                    className="h-full w-full object-contain"
                                />
                            </Link>
                            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                                {t("auth.login.subtitle")}
                            </h1>
                            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                                {t("auth.login.description")}
                            </p>
                        </div>

                        {/* Status Message */}
                        {status && (
                            <div className="mb-6 p-4 rounded-xl bg-success-50 dark:bg-success-950/50 text-success-700 dark:text-success-400 text-sm">
                                {status}
                            </div>
                        )}

                        {/* Form */}
                        <form onSubmit={submit} className="space-y-5">
                            <AuthBotGuardFields
                                botGuard={botGuard}
                                data={data}
                                setData={setData}
                            />
                            {errors.human && (
                                <div className="rounded-xl bg-danger-50 px-4 py-3 text-sm text-danger-600 dark:bg-danger-950/40 dark:text-danger-300">
                                    {errors.human}
                                </div>
                            )}
                            {/* Email */}
                            <div className={`t-input-wrap ${errors.email ? "is-error" : ""}`}>
                                <label
                                    htmlFor="email"
                                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
                                >
                                    {t("auth.login.email")}
                                </label>
                                <div className="relative">
                                    <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                                        <IconMail size={20} />
                                    </div>
                                    <input
                                        ref={emailInputRef}
                                        id="email"
                                        type="email"
                                        name="email"
                                        autoComplete="email"
                                        value={data.email}
                                        aria-invalid={Boolean(errors.email)}
                                        aria-describedby={errors.email ? "email-error" : undefined}
                                        onChange={(e) => {
                                            setData("email", e.target.value);
                                            if (errors.email) clearErrors("email");
                                        }}
                                        placeholder={t("auth.login.emailPlaceholder")}
                                        className={`t-input w-full h-12 pl-12 pr-4 rounded-xl border-2 ${
                                            errors.email
                                                ? "is-error border-danger-500 focus:border-danger-500"
                                                : "border-slate-200 dark:border-slate-700 focus:border-primary-600"
                                        } bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:ring-4 focus:ring-primary-500/20`}
                                    />
                                </div>
                                {errors.email && (
                                    <p
                                        id="email-error"
                                        role="alert"
                                        className="t-error-msg mt-1.5 text-sm text-danger-600 dark:text-danger-400"
                                    >
                                        {errors.email}
                                    </p>
                                )}
                            </div>

                            {/* Password */}
                            <div className={`t-input-wrap ${errors.password ? "is-error" : ""}`}>
                                <label
                                    htmlFor="password"
                                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2"
                                >
                                    {t("auth.login.password")}
                                </label>
                                <div className="relative">
                                    <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                                        <IconLock size={20} />
                                    </div>
                                    <input
                                        ref={passwordInputRef}
                                        id="password"
                                        type={showPassword ? "text" : "password"}
                                        name="password"
                                        autoComplete="current-password"
                                        value={data.password}
                                        aria-invalid={Boolean(errors.password)}
                                        aria-describedby={errors.password ? "password-error" : undefined}
                                        onChange={(e) => {
                                            setData("password", e.target.value);
                                            if (errors.password) clearErrors("password");
                                        }}
                                        placeholder={t("auth.login.passwordPlaceholder")}
                                        className={`t-input w-full h-12 pl-12 pr-12 rounded-xl border-2 ${
                                            errors.password
                                                ? "is-error border-danger-500 focus:border-danger-500"
                                                : "border-slate-200 dark:border-slate-700 focus:border-primary-600"
                                        } bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:ring-4 focus:ring-primary-500/20`}
                                    />
                                    <button
                                        type="button"
                                        aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                                        aria-pressed={showPassword}
                                        onClick={() =>
                                            setShowPassword(!showPassword)
                                        }
                                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                                    >
                                        {showPassword ? (
                                            <IconEyeOff size={20} />
                                        ) : (
                                            <IconEye size={20} />
                                        )}
                                    </button>
                                </div>
                                {errors.password && (
                                    <p
                                        id="password-error"
                                        role="alert"
                                        className="t-error-msg mt-1.5 text-sm text-danger-600 dark:text-danger-400"
                                    >
                                        {errors.password}
                                    </p>
                                )}
                            </div>

                            {/* Remember & Forgot */}
                            <div className="flex items-center justify-between">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={data.remember}
                                        onChange={(e) =>
                                            setData(
                                                "remember",
                                                e.target.checked
                                            )
                                        }
                                        className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-primary-700 focus:ring-primary-600"
                                    />
                                    <span className="text-sm text-slate-600 dark:text-slate-400">
                                        {t("auth.login.remember")}
                                    </span>
                                </label>

                                {canResetPassword && (
                                    <Link
                                        href={route("password.request")}
                                        className="text-sm text-primary-700 hover:text-primary-800 dark:text-primary-400 dark:hover:text-primary-300 font-medium"
                                    >
                                        {t("auth.login.forgotPassword")}
                                    </Link>
                                )}
                            </div>

                            {/* Submit */}
                            <button
                                type="submit"
                                disabled={processing}
                                className="w-full h-12 rounded-xl bg-gradient-to-r from-primary-700 to-primary-800 text-white font-semibold hover:from-primary-800 hover:to-primary-900 focus:ring-4 focus:ring-primary-500/30 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                            >
                                {processing ? (
                                    <>
                                        <IconLoader2
                                            size={20}
                                            className="animate-spin"
                                        />
                                        {t("common.labels.processing")}
                                    </>
                                ) : (
                                    t("auth.login.submit")
                                )}
                            </button>

                            {/* Quick Demo Access */}
                            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                                <p className="mb-2.5 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Isi cepat akun demo
                                </p>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => fillDemo("arya@gmail.com")}
                                        className="rounded-xl border border-slate-200 px-3 py-2 text-left transition-colors hover:border-primary-600 hover:bg-primary-50/60 dark:border-slate-700 dark:hover:border-primary-500 dark:hover:bg-slate-800"
                                    >
                                        <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                                            Admin Demo
                                        </span>
                                        <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                                            arya@gmail.com
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => fillDemo("cashier@gmail.com")}
                                        className="rounded-xl border border-slate-200 px-3 py-2 text-left transition-colors hover:border-primary-600 hover:bg-primary-50/60 dark:border-slate-700 dark:hover:border-primary-500 dark:hover:bg-slate-800"
                                    >
                                        <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                                            Kasir Demo
                                        </span>
                                        <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                                            cashier@gmail.com
                                        </span>
                                    </button>
                                </div>
                            </div>

                            {/* Register Link */}
                            {canRegister && (
                                <p className="text-center text-sm text-slate-600 dark:text-slate-400">
                                    {t("auth.login.noAccount")}{" "}
                                    <Link
                                        href="/register"
                                        className="text-primary-700 hover:text-primary-800 dark:text-primary-400 dark:hover:text-primary-300 font-semibold"
                                    >
                                        {t("auth.login.registerLink")}
                                    </Link>
                                </p>
                            )}
                        </form>
                </div>
            </div>
        </>
    );
}
