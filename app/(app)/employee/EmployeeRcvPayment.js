"use client";

import Dropdown from "@/app/components/Dropdown";
import axios from "@/app/utils/axios";
import { DateTimeNow, formatNumber } from "@/app/utils/format";
import {
    AlertCircle,
    Building2,
    Calendar,
    CheckCircle2,
    CreditCard,
    DollarSign,
    Loader2,
    UserCheck,
    Wallet,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useSWRConfig } from "swr";

export default function EmployeeRcvPayment({
    accounts = [],
    financeGroup = [],
    finances = [],
    isModalOpen,
    fetchFinance,
    notification,
    contactId,
    type = "EmployeeReceivable",
}) {
    const { today } = DateTimeNow();
    const { mutate: globalMutate } = useSWRConfig();

    const initialContactId = contactId && contactId !== "All" ? contactId : "";

    const [formData, setFormData] = useState({
        date_issued: today,
        contact_id: initialContactId,
        account_id: "",
        amount: "",
        notes: "",
    });
    const [formError, setFormError] = useState("");
    const [errors, setErrors] = useState(null);
    const [loading, setLoading] = useState(false);

    const activeContactId = formData.contact_id;
    const isInstallment = type === "InstallmentReceivable";

    // Jika tidak memilih akun (""), otomatis masuk ke Laba (ID = 1). Pilihan rekening lainnya dibatasi khusus Kas (1) & Bank (2) Pusat (warehouse_id = 1).
    const hqAccountOptions = useMemo(() => {
        const hqCashBank = (accounts || []).filter(
            (acc) =>
                Number(acc.id) !== 1 &&
                Number(acc.warehouse_id) === 1 &&
                [1, 2].includes(Number(acc.account_id)),
        );

        return [
            { value: "", label: "Masuk ke Laba (Tanpa Pilih Akun)" },
            ...hqCashBank.map((acc) => {
                const label =
                    acc.group && acc.name && acc.name !== acc.group
                        ? `${acc.group} — ${acc.name}`
                        : acc.name || acc.group;
                return {
                    value: acc.id,
                    label,
                };
            }),
        ];
    }, [accounts]);

    const isDirectToProfit = !formData.account_id || Number(formData.account_id) === 1;

    const unpaidContacts = useMemo(
        () => (financeGroup || []).filter((f) => Number(f.sisa) > 0),
        [financeGroup],
    );

    const contactOptions = useMemo(
        () => [
            {
                value: "",
                label:
                    unpaidContacts.length === 0
                        ? "-- Tidak ada piutang aktif --"
                        : "-- Pilih Karyawan --",
            },
            ...unpaidContacts.map((f) => ({
                value: f.contact_id,
                label: `${f.contact_name} • Sisa: Rp ${formatNumber(f.sisa)}`,
            })),
        ],
        [unpaidContacts],
    );

    const selectedContactSummary = useMemo(() => {
        if (!activeContactId) return null;
        return (
            (financeGroup || []).find((f) => Number(f.contact_id) === Number(activeContactId)) ||
            null
        );
    }, [financeGroup, activeContactId]);

    const contactName =
        selectedContactSummary?.contact_name ||
        finances?.find((f) => Number(f.contact_id) === Number(activeContactId))?.contact?.name ||
        "Karyawan";

    const maxSisa = Number(selectedContactSummary?.sisa || 0);
    const totalTagihan = Number(selectedContactSummary?.tagihan || 0);
    const totalTerbayar = Number(selectedContactSummary?.terbayar || 0);
    const paidRatio =
        totalTagihan > 0 ? Math.min(100, Math.round((totalTerbayar / totalTagihan) * 100)) : 0;

    const numericAmount = parseFloat(formData.amount) || 0;
    const isOverpaying = maxSisa > 0 && numericAmount > maxSisa;

    const setPercentageAmount = (pct) => {
        if (maxSisa <= 0) return;
        const calculated = Math.round((maxSisa * pct) / 100);
        setFormData((prev) => ({ ...prev, amount: String(calculated) }));
        if (formError) setFormError("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError("");
        setErrors(null);

        if (!activeContactId) {
            setFormError("Silakan pilih karyawan terlebih dahulu.");
            return;
        }
        if (numericAmount <= 0) {
            setFormError("Nominal pembayaran harus lebih dari Rp 0.");
            return;
        }
        if (maxSisa > 0 && numericAmount > maxSisa) {
            setFormError(`Nominal melebihi sisa piutang (Maks: Rp ${formatNumber(maxSisa)}).`);
            return;
        }

        const resolvedAccountId = formData.account_id ? Number(formData.account_id) : 1;

        setLoading(true);
        try {
            const payload = {
                date_issued: formData.date_issued,
                contact_id: Number(activeContactId),
                account_id: resolvedAccountId,
                amount: numericAmount,
                finance_type: type,
                notes: formData.notes.trim() || undefined,
            };

            const response = await axios.post("/api/employee-rcv-payment", payload);
            notification?.(response.data?.message || "Pembayaran piutang berhasil dicatat.");

            await Promise.all([
                fetchFinance?.(),
                globalMutate((key) => typeof key === "string" && key.startsWith("/api/employees")),
            ]);

            isModalOpen?.(false);
        } catch (error) {
            const msg = error.response?.data?.message || "Gagal menyimpan pembayaran piutang.";
            setFormError(msg);
            setErrors(error.response?.data?.errors || null);
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            {/* Pilih Karyawan (jika dibuka lewat tombol Bayar Manual tanpa pilih baris terlebih dahulu) */}
            {!initialContactId ? (
                <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                        <span>Pilih Karyawan</span>
                        <span className="text-rose-500">*</span>
                    </label>
                    <Dropdown
                        id="emp-rcv-contact"
                        label="Pilih Karyawan"
                        options={contactOptions}
                        selectedValue={activeContactId}
                        onChange={(val) => {
                            setFormData((prev) => ({ ...prev, contact_id: val, amount: "" }));
                            setFormError("");
                        }}
                    />
                </div>
            ) : (
                <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-2 rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400 shrink-0">
                            <UserCheck className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                Karyawan
                            </p>
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                {contactName}
                            </p>
                        </div>
                    </div>
                    <span className="rounded-full px-2.5 py-1 text-[10px] font-bold shrink-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {isInstallment ? "Pelunasan Piutang Cicilan" : "Pelunasan Piutang Karyawan"}
                    </span>
                </div>
            )}

            {/* Error Alert */}
            {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 space-y-1">
                    <div className="flex items-center gap-2 font-semibold">
                        <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                        <span>{formError}</span>
                    </div>
                    {errors && typeof errors === "object" && (
                        <ul className="pl-6 list-disc text-[11px] space-y-0.5 text-rose-600 dark:text-rose-400">
                            {Object.entries(errors).map(([key, errMsgs]) => (
                                <li key={key}>{Array.isArray(errMsgs) ? errMsgs[0] : String(errMsgs)}</li>
                            ))}
                        </ul>
                    )}
                </div>
            )}

            {/* Ringkasan Sisa Piutang & Tombol Bayar Lunas */}
            {selectedContactSummary && maxSisa > 0 && (
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-900/40 dark:bg-emerald-950/20 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                {isInstallment ? "Sisa Piutang Cicilan" : "Sisa Piutang Karyawan"}
                            </p>
                            <p className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
                                Rp {formatNumber(maxSisa)}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setPercentageAmount(100)}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 transition-colors cursor-pointer"
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Bayar Lunas</span>
                        </button>
                    </div>

                    <div className="space-y-1">
                        <div className="h-1.5 w-full rounded-full bg-emerald-200/60 dark:bg-slate-800 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-emerald-500 transition-all"
                                style={{ width: `${paidRatio}%` }}
                            />
                        </div>
                        <div className="flex justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            <span>
                                Terbayar: Rp {formatNumber(totalTerbayar)} ({paidRatio}%)
                            </span>
                            <span>Total Pinjaman: Rp {formatNumber(totalTagihan)}</span>
                        </div>
                    </div>
                </div>
            )}

            {/* Tanggal & Rekening Penerima (Khusus Pusat / warehouse_id = 1) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                    <label
                        htmlFor="emp-rcv-date"
                        className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>Tanggal Pembayaran</span>
                    </label>
                    <input
                        id="emp-rcv-date"
                        type="datetime-local"
                        required
                        value={formData.date_issued}
                        onChange={(e) => setFormData((prev) => ({ ...prev, date_issued: e.target.value }))}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 transition-colors"
                    />
                </div>

                <div className="space-y-1">
                    <label className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                            <Wallet className="h-3.5 w-3.5 text-slate-400" />
                            <span>Rekening Tujuan</span>
                            <span className="text-[10px] font-normal text-slate-400">(Opsional)</span>
                        </span>
                        {isDirectToProfit ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-700 dark:text-emerald-300">
                                Masuk Laba
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 text-[9.5px] font-bold text-indigo-600 dark:text-indigo-300">
                                <Building2 className="h-2.5 w-2.5" />
                                Pusat
                            </span>
                        )}
                    </label>
                    <Dropdown
                        id="emp-rcv-account"
                        label="Pilih Rekening Tujuan"
                        options={hqAccountOptions}
                        selectedValue={formData.account_id}
                        onChange={(val) => {
                            setFormData((prev) => ({ ...prev, account_id: val }));
                            if (formError) setFormError("");
                        }}
                    />
                    <p className="text-[10.5px] text-slate-400">
                        {isDirectToProfit
                            ? "Tidak memilih rekening: pembayaran otomatis dicatat masuk ke Laba (Pendapatan)."
                            : "Pembayaran akan menambah saldo rekening Kas / Bank Pusat yang dipilih."}
                    </p>
                </div>
            </div>

            <hr className="border-slate-100 dark:border-slate-800" />

            {/* Nominal Pembayaran & Preset Persentase */}
            <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                    <label
                        htmlFor="emp-rcv-amount"
                        className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                        <DollarSign className="h-3.5 w-3.5 text-slate-400" />
                        <span>Nominal Pembayaran</span>
                        <span className="text-rose-500">*</span>
                    </label>

                    {maxSisa > 0 && (
                        <div className="flex items-center gap-1">
                            {[25, 50, 75, 100].map((pct) => (
                                <button
                                    key={pct}
                                    type="button"
                                    onClick={() => setPercentageAmount(pct)}
                                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 transition-colors cursor-pointer"
                                >
                                    {pct}%
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="relative flex items-center">
                    <span className="pointer-events-none absolute left-3.5 font-mono text-xs font-bold text-slate-400">
                        Rp
                    </span>
                    <input
                        id="emp-rcv-amount"
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max={maxSisa || undefined}
                        step="any"
                        required
                        value={formData.amount}
                        onChange={(e) => {
                            setFormData((prev) => ({ ...prev, amount: e.target.value }));
                            if (formError) setFormError("");
                        }}
                        placeholder="0"
                        className={`w-full rounded-xl border bg-white py-2.5 pl-9 pr-3.5 text-base font-bold font-mono text-slate-800 placeholder-slate-300 focus:outline-hidden focus:ring-2 dark:bg-slate-800 dark:text-slate-100 transition-colors ${
                            isOverpaying
                                ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                                : "border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:ring-indigo-500/20"
                        }`}
                    />
                </div>

                {numericAmount > 0 && (
                    <div className="flex items-center justify-between text-[11px] font-mono px-1">
                        <span
                            className={
                                isOverpaying
                                    ? "text-rose-600 font-bold"
                                    : "text-emerald-600 dark:text-emerald-400 font-semibold"
                            }
                        >
                            {isOverpaying
                                ? "Melebihi sisa piutang!"
                                : `Terbaca: Rp ${formatNumber(numericAmount)}`}
                        </span>
                        {maxSisa > 0 && (
                            <span className="text-slate-500 dark:text-slate-400">
                                Sisa Akhir: Rp {formatNumber(Math.max(0, maxSisa - numericAmount))}
                            </span>
                        )}
                    </div>
                )}
            </div>

            {/* Catatan Opsional */}
            <div className="space-y-1">
                <label
                    htmlFor="emp-rcv-notes"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                    <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                    <span>Catatan / Keterangan</span>
                    <span className="text-[10px] font-normal text-slate-400">
                        (Opsional — terisi otomatis jika dikosongkan)
                    </span>
                </label>
                <input
                    id="emp-rcv-notes"
                    type="text"
                    maxLength={160}
                    value={formData.notes}
                    onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
                    placeholder={
                        isInstallment
                            ? "Contoh: Bayar angsuran cicilan via Transfer BRI Pusat"
                            : "Contoh: Pelunasan kasbon manual ke Kas Pusat"
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 transition-colors"
                />
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                    type="button"
                    onClick={() => isModalOpen?.(false)}
                    disabled={loading}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                    Batal
                </button>
                <button
                    type="submit"
                    disabled={
                        loading ||
                        !activeContactId ||
                        numericAmount <= 0 ||
                        isOverpaying
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-500 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed min-w-36"
                >
                    {loading ? (
                        <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Memproses...</span>
                        </>
                    ) : (
                        <span>Simpan Pembayaran</span>
                    )}
                </button>
            </div>
        </form>
    );
}
