import DashboardLayout from "@/Layouts/DashboardLayout";
import { Head, useForm } from "@inertiajs/react";
import Input from "@/Components/Dashboard/Input";
import Textarea from "@/Components/Dashboard/TextArea";
import toast from "react-hot-toast";
import { useState, useEffect } from "react";
import {
    IconBuildingStore,
    IconDeviceFloppy,
    IconPhone,
    IconMapPin,
    IconWorld,
    IconMail,
    IconPhoto,
    IconFileCertificate,
    IconReceiptTax,
} from "@tabler/icons-react";

export default function Store({ settings }) {
    const resolveLogoUrl = (logo) => {
        if (!logo) return null;

        return logo.startsWith("http") ||
            logo.startsWith("/storage") ||
            logo.startsWith("/assets") ||
            logo.startsWith("/images") ||
            logo.startsWith("blob:")
            ? logo
            : `/storage/${logo}`;
    };

    const { data, setData, post, processing, errors, reset } = useForm({
        store_name: settings.store_name || "",
        store_logo: null,
        store_login_logo: null,
        store_logo_white: null,
        store_address: settings.store_address || "",
        store_phone: settings.store_phone || "",
        store_email: settings.store_email || "",
        store_website: settings.store_website || "",
        store_city: settings.store_city || "",
        store_npwp: settings.store_npwp || "",
        store_nib: settings.store_nib || "",
        tax_default_rate: settings.tax_default_rate || "11.00",
    });

    const [logoPreview, setLogoPreview] = useState(settings.store_logo || null);
    const [loginLogoPreview, setLoginLogoPreview] = useState(
        settings.store_login_logo || "/images/logo-apk.png"
    );
    const [whiteLogoPreview, setWhiteLogoPreview] = useState(
        settings.store_logo_white || "/assets/logo/injourney-white.png"
    );

    useEffect(() => {
        return () => {
            if (logoPreview && logoPreview.startsWith("blob:")) {
                URL.revokeObjectURL(logoPreview);
            }
        };
    }, [logoPreview]);

    useEffect(() => {
        return () => {
            if (loginLogoPreview && loginLogoPreview.startsWith("blob:")) {
                URL.revokeObjectURL(loginLogoPreview);
            }
        };
    }, [loginLogoPreview]);

    useEffect(() => {
        return () => {
            if (whiteLogoPreview && whiteLogoPreview.startsWith("blob:")) {
                URL.revokeObjectURL(whiteLogoPreview);
            }
        };
    }, [whiteLogoPreview]);

    const submit = (e) => {
        e.preventDefault();
        post(route("settings.store.update"), {
            preserveScroll: true,
            onSuccess: () => {
                toast.success("Profil toko disimpan");
                reset("store_logo", "store_login_logo", "store_logo_white");
            },
            onError: () => toast.error("Gagal menyimpan profil toko"),
        });
    };

    return (
        <>
            <Head title="Profil Toko" />

            <div className="space-y-6">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                        Pengaturan Toko
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        Atur identitas toko yang muncul di struk dan laporan.
                    </p>
                </div>

                <form onSubmit={submit} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-6">
                    <div className="flex flex-col lg:flex-row gap-6">
                        {/* Logo */}
                        <div className="lg:w-3/5">
                            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                                <IconPhoto size={18} />
                                Logo Toko
                            </div>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                <div>
                                    <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                        Logo utama
                                    </p>
                                    <div className="mb-3 flex h-28 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
                                        {logoPreview ? (
                                            <img
                                                src={resolveLogoUrl(logoPreview)}
                                                alt="Logo berwarna"
                                                className="h-full w-full object-contain"
                                            />
                                        ) : (
                                            <IconBuildingStore size={36} className="text-slate-300" />
                                        )}
                                    </div>
                                    <input
                                        type="file"
                                        accept="image/*"
                                        className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-2 file:font-semibold file:text-primary-700"
                                        onChange={(e) => {
                                            const file = e.target.files[0];
                                            if (file) {
                                                setData("store_logo", file);
                                                setLogoPreview(URL.createObjectURL(file));
                                            }
                                        }}
                                    />
                                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                        Digunakan pada dashboard, laporan, dan dokumen.
                                    </p>
                                    {errors.store_logo && (
                                        <p className="mt-1 text-xs text-danger-500">{errors.store_logo}</p>
                                    )}
                                </div>

                                <div>
                                    <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                        Logo halaman login
                                    </p>
                                    <div className="mb-3 flex h-28 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
                                        <img
                                            src={resolveLogoUrl(loginLogoPreview)}
                                            alt="Logo halaman login"
                                            className="h-full w-full object-contain"
                                        />
                                    </div>
                                    <input
                                        type="file"
                                        accept="image/*"
                                        className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-2 file:font-semibold file:text-primary-700"
                                        onChange={(e) => {
                                            const file = e.target.files[0];
                                            if (file) {
                                                setData("store_login_logo", file);
                                                setLoginLogoPreview(URL.createObjectURL(file));
                                            }
                                        }}
                                    />
                                    {errors.store_login_logo && (
                                        <p className="mt-1 text-xs text-danger-500">{errors.store_login_logo}</p>
                                    )}
                                </div>

                                <div>
                                    <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                        Logo putih untuk receipt
                                    </p>
                                    <div className="mb-3 flex h-28 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-primary-300 bg-gradient-to-r from-primary-500 to-primary-700 p-4">
                                        <img
                                            src={resolveLogoUrl(whiteLogoPreview)}
                                            alt="Logo putih"
                                            className="h-full w-full object-contain"
                                        />
                                    </div>
                                    <input
                                        type="file"
                                        accept="image/png,image/webp"
                                        className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-2 file:font-semibold file:text-primary-700"
                                        onChange={(e) => {
                                            const file = e.target.files[0];
                                            if (file) {
                                                setData("store_logo_white", file);
                                                setWhiteLogoPreview(URL.createObjectURL(file));
                                            }
                                        }}
                                    />
                                    {errors.store_logo_white && (
                                        <p className="mt-1 text-xs text-danger-500">{errors.store_logo_white}</p>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Info */}
                        <div className="lg:flex-1 space-y-4">
                            <Input
                                label="Nama Toko"
                                value={data.store_name}
                                errors={errors.store_name}
                                onChange={(e) => setData("store_name", e.target.value)}
                                placeholder="Nama toko"
                            />
                            <Textarea
                                label="Alamat Lengkap"
                                value={data.store_address}
                                errors={errors.store_address}
                                onChange={(e) => setData("store_address", e.target.value)}
                                rows={3}
                            />
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Input
                                    label="Kota/Kabupaten"
                                    value={data.store_city}
                                    errors={errors.store_city}
                                    onChange={(e) => setData("store_city", e.target.value)}
                                    placeholder="contoh: Surabaya"
                                    icon={<IconMapPin size={16} />}
                                />
                                <Input
                                    label="Nomor Telepon"
                                    value={data.store_phone}
                                    errors={errors.store_phone}
                                    onChange={(e) => setData("store_phone", e.target.value)}
                                    placeholder="0812xxxxxxx"
                                    icon={<IconPhone size={16} />}
                                />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Input
                                    label="Email"
                                    type="email"
                                    value={data.store_email}
                                    errors={errors.store_email}
                                    onChange={(e) => setData("store_email", e.target.value)}
                                    placeholder="email@toko.com"
                                    icon={<IconMail size={16} />}
                                />
                                <Input
                                    label="Website / Sosial Media"
                                    value={data.store_website}
                                    errors={errors.store_website}
                                    onChange={(e) => setData("store_website", e.target.value)}
                                    placeholder="https://"
                                    icon={<IconWorld size={16} />}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Tax & Legal Section */}
                    <div className="border-t border-slate-100 dark:border-slate-800 pt-6">
                        <h2 className="text-lg font-semibold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
                            <IconReceiptTax size={20} className="text-primary-500" />
                            Informasi Pajak & Legal
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Input
                                label="NPWP Toko"
                                value={data.store_npwp}
                                errors={errors.store_npwp}
                                onChange={(e) => setData("store_npwp", e.target.value)}
                                placeholder="XX.XXX.XXX.X-XXX.XXX"
                                icon={<IconFileCertificate size={16} />}
                            />
                            <Input
                                label="NIB"
                                value={data.store_nib}
                                errors={errors.store_nib}
                                onChange={(e) => setData("store_nib", e.target.value)}
                                placeholder="Nomor Induk Berusaha"
                            />
                        </div>
                        <div className="mt-4">
                            <Input
                                label="Tarif PPN Default (%)"
                                type="number"
                                step="0.01"
                                min="0"
                                max="100"
                                value={data.tax_default_rate}
                                errors={errors.tax_default_rate}
                                onChange={(e) => setData("tax_default_rate", e.target.value)}
                                placeholder="11.00"
                            />
                            <p className="mt-1 text-xs text-slate-400">
                                Tarif default untuk produk baru. Dapat diubah per produk.
                            </p>
                        </div>
                    </div>

                    <div className="flex justify-end pt-4 border-t border-slate-100 dark:border-slate-800">
                        <button
                            type="submit"
                            disabled={processing}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-500 hover:bg-primary-600 text-white font-medium transition-colors disabled:opacity-50"
                        >
                            <IconDeviceFloppy size={18} />
                            {processing ? "Menyimpan..." : "Simpan Profil"}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}

Store.layout = (page) => <DashboardLayout children={page} />;
