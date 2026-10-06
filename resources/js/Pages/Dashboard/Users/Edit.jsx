import React from "react";
import { Head, usePage, useForm, Link } from "@inertiajs/react";
import DashboardLayout from "@/Layouts/DashboardLayout";
import {
    IconUserEdit,
    IconDeviceFloppy,
    IconArrowLeft,
    IconShield,
    IconBuildingStore,
} from "@tabler/icons-react";
import Input from "@/Components/Dashboard/Input";
import Checkbox from "@/Components/Dashboard/Checkbox";
import toast from "react-hot-toast";
import { useState } from "react";

export default function Edit() {
    const { roles, user, warehouses = [] } = usePage().props;

    const { data, setData, post, errors, processing } = useForm({
        name: user.name,
        email: user.email,
        password: "",
        password_confirmation: "",
        email_verified: user.email_verified_at !== null,
        is_sandbox: Boolean(user.is_sandbox),
        selectedRoles: user.roles.map((role) => role.name),
        warehouse_id: user.warehouse_id || "",
        all_warehouse_access: Boolean(user.all_warehouse_access),
        warehouse_ids: (user.accessible_warehouses || []).map((warehouse) => Number(warehouse.id)),
        avatar: null,
        _method: "PUT",
    });

    const [avatarPreview, setAvatarPreview] = useState(user.avatar || null);

    const setSelectedRoles = (e) => {
        let items = [...data.selectedRoles];
        if (items.includes(e.target.value)) {
            items = items.filter((name) => name !== e.target.value);
        } else {
            items.push(e.target.value);
        }
        setData("selectedRoles", items);
    };

    const toggleWarehouseAccess = (warehouseId) => {
        const id = Number(warehouseId);
        const allWarehouseIds = warehouses.map((warehouse) => Number(warehouse.id));
        const currentIds = data.all_warehouse_access
            ? allWarehouseIds
            : data.warehouse_ids;
        const warehouseIds = currentIds.includes(id)
            ? currentIds.filter((item) => item !== id)
            : [...currentIds, id];
        const selectsAll = allWarehouseIds.length > 0
            && warehouseIds.length === allWarehouseIds.length;

        setData({
            ...data,
            all_warehouse_access: selectsAll,
            warehouse_ids: selectsAll ? [] : warehouseIds,
        });
    };

    const submit = (e) => {
        e.preventDefault();
        post(route("users.update", user.id), {
            onSuccess: () => toast.success("Pengguna berhasil diperbarui"),
            onError: () => toast.error("Gagal memperbarui pengguna"),
        });
    };

    return (
        <>
            <Head title="Edit Pengguna" />

            <div className="mb-6">
                <Link
                    href={route("users.index")}
                    className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-primary-600 mb-3"
                >
                    <IconArrowLeft size={16} />
                    Kembali ke Pengguna
                </Link>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <IconUserEdit size={28} className="text-primary-500" />
                    Edit Pengguna
                </h1>
                <p className="text-sm text-slate-500 mt-1">
                    {user.name} • {user.email}
                </p>
            </div>

            <form onSubmit={submit}>
                <div className="max-w-2xl space-y-6">
                    {/* Account Info */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4">
                            Informasi Akun
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="md:col-span-2">
                                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                                    Avatar
                                </label>
                                <div className="flex items-center gap-3">
                                    <div className="w-14 h-14 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex items-center justify-center text-slate-600 font-semibold">
                                        {avatarPreview ? (
                                            <img
                                                src={avatarPreview}
                                                alt="Preview"
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <span>
                                                {user.name
                                                    ? user.name
                                                          .charAt(0)
                                                          .toUpperCase()
                                                    : "?"}
                                            </span>
                                        )}
                                    </div>
                                    <Input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => {
                                            const file = e.target.files[0];
                                            if (file) {
                                                setData("avatar", file);
                                                setAvatarPreview(
                                                    URL.createObjectURL(file)
                                                );
                                            }
                                        }}
                                        errors={errors.avatar}
                                    />
                                </div>
                            </div>
                            <Input
                                type="text"
                                label="Nama Lengkap"
                                placeholder="Nama pengguna"
                                value={data.name}
                                onChange={(e) =>
                                    setData("name", e.target.value)
                                }
                                errors={errors.name}
                            />
                            <Input
                                type="email"
                                label="Email"
                                value={data.email}
                                onChange={(e) =>
                                    setData("email", e.target.value)
                                }
                                errors={errors.email}
                                disabled
                                className="opacity-60"
                            />
                            <Input
                                type="password"
                                label="Kata Sandi Baru"
                                placeholder="Kosongkan jika tidak diubah"
                                value={data.password}
                                onChange={(e) =>
                                    setData("password", e.target.value)
                                }
                                errors={errors.password}
                            />
                            <Input
                                type="password"
                                label="Konfirmasi Kata Sandi"
                                placeholder="Ulangi kata sandi baru"
                                value={data.password_confirmation}
                                onChange={(e) =>
                                    setData(
                                        "password_confirmation",
                                        e.target.value
                                    )
                                }
                                errors={errors.password_confirmation}
                            />
                            <label className="md:col-span-2 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/70">
                                <Checkbox
                                    checked={data.email_verified}
                                    onChange={(event) =>
                                        setData("email_verified", event.target.checked)
                                    }
                                />
                                <span>
                                    <span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                                        Email sudah dikonfirmasi
                                    </span>
                                    <span className="mt-1 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                        Nonaktifkan untuk meminta pengguna melakukan verifikasi email kembali.
                                    </span>
                                </span>
                            </label>
                            {errors.email_verified && (
                                <p className="md:col-span-2 text-xs text-danger-500">
                                    {errors.email_verified}
                                </p>
                            )}
                            <label className="md:col-span-2 flex cursor-pointer items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
                                <Checkbox
                                    checked={data.is_sandbox}
                                    onChange={(event) =>
                                        setData("is_sandbox", event.target.checked)
                                    }
                                />
                                <span>
                                    <span className="block text-sm font-semibold text-amber-800 dark:text-amber-300">
                                        User Sandbox
                                    </span>
                                    <span className="mt-1 block text-xs leading-relaxed text-amber-700 dark:text-amber-400">
                                        Transaksi dan retur hanya untuk simulasi, tidak mengubah stok, omzet, settlement, loyalty, atau laporan.
                                    </span>
                                </span>
                            </label>
                            {errors.is_sandbox && (
                                <p className="md:col-span-2 text-xs text-danger-500">
                                    {errors.is_sandbox}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Outlet Assignment */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4 flex items-center gap-2">
                            <IconBuildingStore size={16} />
                            Penempatan Outlet
                        </h3>
                        <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                            Outlet Kasir
                        </label>
                        <select
                            value={data.warehouse_id}
                            onChange={(event) => setData("warehouse_id", event.target.value)}
                            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                            <option value="">Semua outlet / belum ditentukan</option>
                            {warehouses.map((warehouse) => (
                                <option key={warehouse.id} value={warehouse.id}>
                                    {warehouse.code} — {warehouse.name}
                                </option>
                            ))}
                        </select>
                        <p className="mt-2 text-xs text-slate-500">
                            Kasir yang ditempatkan hanya dapat membuka shift pada outlet ini.
                        </p>
                        {errors.warehouse_id && (
                            <p className="mt-2 text-xs text-danger-500">{errors.warehouse_id}</p>
                        )}
                    </div>

                    {/* Dashboard tenant scope */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4 flex items-center gap-2">
                            <IconBuildingStore size={16} />
                            Cakupan Data Dashboard
                        </h3>
                        <label className="flex items-start gap-3 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={data.all_warehouse_access}
                                onChange={(event) => setData({
                                    ...data,
                                    all_warehouse_access: event.target.checked,
                                    warehouse_ids: event.target.checked ? [] : data.warehouse_ids,
                                })}
                                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-500 focus:ring-primary-500"
                            />
                            <span>
                                <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">Akses semua tenant</span>
                                <span className="block text-xs text-slate-500">Berlaku untuk dashboard, laporan, riwayat transaksi, dan shift.</span>
                            </span>
                        </label>
                        <p className="mt-4 mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                            Pilih tenant yang dapat diakses
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {warehouses.map((warehouse) => (
                                <label key={warehouse.id} className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                                    <input
                                        type="checkbox"
                                        checked={data.all_warehouse_access || data.warehouse_ids.includes(Number(warehouse.id))}
                                        onChange={() => toggleWarehouseAccess(warehouse.id)}
                                        className="h-4 w-4 rounded border-slate-300 text-primary-500 focus:ring-primary-500"
                                    />
                                    <span className="text-sm text-slate-700 dark:text-slate-300">{warehouse.code} — {warehouse.name}</span>
                                </label>
                            ))}
                        </div>
                        {(errors.all_warehouse_access || errors.warehouse_ids) && (
                            <p className="mt-2 text-xs text-danger-500">{errors.all_warehouse_access || errors.warehouse_ids}</p>
                        )}
                    </div>

                    {/* Roles */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4 flex items-center gap-2">
                            <IconShield size={16} />
                            Akses Group
                        </h3>
                        <div className="flex flex-wrap gap-4">
                            {roles.map((role, i) => (
                                <label
                                    key={i}
                                    className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border cursor-pointer transition-all ${
                                        data.selectedRoles.includes(role.name)
                                            ? "border-primary-500 bg-primary-50 dark:bg-primary-950/50"
                                            : "border-slate-200 dark:border-slate-700 hover:border-primary-300"
                                    }`}
                                >
                                    <Checkbox
                                        value={role.name}
                                        onChange={setSelectedRoles}
                                        checked={data.selectedRoles.includes(
                                            role.name
                                        )}
                                    />
                                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300 capitalize">
                                        {role.name}
                                    </span>
                                </label>
                            ))}
                        </div>
                        {errors.selectedRoles && (
                            <p className="text-xs text-danger-500 mt-3">
                                {errors.selectedRoles}
                            </p>
                        )}
                    </div>

                    {/* Submit */}
                    <div className="flex justify-end gap-3">
                        <Link
                            href={route("users.index")}
                            className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium transition-colors"
                        >
                            Batal
                        </Link>
                        <button
                            type="submit"
                            disabled={processing}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-500 hover:bg-primary-600 text-white font-medium transition-colors disabled:opacity-50"
                        >
                            <IconDeviceFloppy size={18} />
                            {processing ? "Menyimpan..." : "Simpan Perubahan"}
                        </button>
                    </div>
                </div>
            </form>
        </>
    );
}

Edit.layout = (page) => <DashboardLayout children={page} />;
