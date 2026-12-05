"use client";
import Dropdown from "@/app/components/Dropdown";
import { useGetFinanceByContactId } from "@/app/hooks/useGetFinanceByContactId";
import axios from "@/app/utils/axios";
import { DateTimeNow, formatNumber } from "@/app/utils/format";
import { AlertCircle, Calendar, CreditCard, DollarSign, Loader2, PiggyBank, UserCheck, Wallet } from "lucide-react";
import { useMemo, useState } from "react";

const DepositWithdraw = ({ accounts = [], type = "Saving", contactId, contactName: contactNameProp, notification, fetchFinance, isModalOpen }) => {
    const { today } = DateTimeNow();
    const [formData, setFormData] = useState({
        date_issued: today,
        contact_id: contactId,
        account_id: "",
        amount: "",
        notes: "",
    });
    const [formError, setFormError] = useState("");
    const { financeData = [], mutate } = useGetFinanceByContactId({ contactId, type: "Saving" });
    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState(null);

    const accountOptions = useMemo(
        () => [
            { value: "", label: "-- Pilih Rekening Sumber Dana --" },
            ...accounts
                .filter((account) => account.warehouse_id === 1)
                .map((account) => ({
                    value: account.id,
                    label: account.name,
                })),
        ],
        [accounts],
    );

    // Hitung total saldo tabungan aktif milik kontak ini
    const totalSavingBalance = useMemo(
        () => (financeData || []).reduce((sum, item) => sum + Number(item.sisa || 0), 0),
        [financeData],
    );

    const contactName = contactNameProp || financeData[0]?.contact?.name || "Karyawan Terpilih";

    const setPercentageAmount = (percentage) => {
        if (totalSavingBalance <= 0) return;
        const calculated = Math.round((totalSavingBalance * percentage) / 100);
        setFormData((prev) => ({ ...prev, amount: String(calculated) }));
        if (formError) setFormError("");
    };

    const numericAmount = parseFloat(formData.amount) || 0;
    const isOverdrawing = totalSavingBalance > 0 && numericAmount > totalSavingBalance;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError("");
        setErrors(null);

        if (!formData.account_id) {
            setFormError("Silakan pilih rekening sumber pembayaran.");
            return;
        }
        if (numericAmount <= 0) {
            setFormError("Nominal penarikan harus lebih dari Rp 0.");
            return;
        }
        if (numericAmount > totalSavingBalance) {
            setFormError(`Nominal melebihi saldo tabungan tersedia (Maks: Rp ${formatNumber(totalSavingBalance)}).`);
            return;
        }

        setLoading(true);
        try {
            const response = await axios.post("/api/deposit-withdraw", {
                ...formData,
                contact_id: contactId,
                notes: formData.notes.trim() || undefined,
            });
            notification(response.data?.message || "Penarikan tabungan berhasil dicatat.");
            await Promise.all([mutate?.(), fetchFinance?.()]);
            isModalOpen?.(false);
        } catch (error) {
            const msg = error.response?.data?.message || "Gagal menyimpan transaksi penarikan tabungan.";
            setFormError(msg);
            setErrors(error.response?.data?.errors || null);
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            {/* Context Badge Kontak & Status */}
            <div className="flex items-center justify-between rounded-xl bg-indigo-50/60 p-3 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-2 rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-900/60 dark:text-indigo-300 shrink-0">
                        <UserCheck className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">Pemilik Tabungan</p>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{contactName}</p>
                    </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 dark:bg-indigo-900/60 px-2.5 py-1 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                    <PiggyBank className="h-3 w-3" />
                    <span>Penarikan Tabungan</span>
                </span>
            </div>

            {/* Error Notification Alert */}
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

            {/* Highlight Card Total Saldo Tabungan */}
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-900/40 dark:bg-emerald-950/20 flex items-center justify-between gap-2">
                <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Saldo Tabungan Tersedia
                    </p>
                    <p className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
                        Rp {formatNumber(totalSavingBalance)}
                    </p>
                </div>
                {totalSavingBalance > 0 && (
                    <button
                        type="button"
                        onClick={() => setPercentageAmount(100)}
                        className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 transition-colors cursor-pointer"
                    >
                        Tarik Semua
                    </button>
                )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                    <label htmlFor="withdraw-date" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>Tanggal Penarikan</span>
                    </label>
                    <input
                        id="withdraw-date"
                        type="datetime-local"
                        required
                        value={formData.date_issued}
                        onChange={(e) => setFormData({ ...formData, date_issued: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 transition-colors"
                    />
                </div>

                <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <Wallet className="h-3.5 w-3.5 text-slate-400" />
                        <span>Rekening Sumber Dana</span>
                        <span className="text-rose-500">*</span>
                    </label>
                    <Dropdown
                        id="withdraw-account"
                        label="Pilih Rekening"
                        options={accountOptions}
                        selectedValue={formData.account_id}
                        onChange={(val) => {
                            setFormData({ ...formData, account_id: val });
                            if (formError) setFormError("");
                        }}
                    />
                </div>
            </div>

            <hr className="border-slate-100 dark:border-slate-800" />

            {/* Nominal Penarikan & Presets */}
            <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                    <label htmlFor="withdraw-amount" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <DollarSign className="h-3.5 w-3.5 text-slate-400" />
                        <span>Jumlah Penarikan</span>
                        <span className="text-rose-500">*</span>
                    </label>

                    {totalSavingBalance > 0 && (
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
                    <span className="pointer-events-none absolute left-3.5 font-mono text-xs font-bold text-slate-400">Rp</span>
                    <input
                        id="withdraw-amount"
                        type="number"
                        min="1"
                        max={totalSavingBalance || undefined}
                        step="any"
                        required
                        value={formData.amount}
                        onChange={(e) => {
                            setFormData({ ...formData, amount: e.target.value });
                            if (formError) setFormError("");
                        }}
                        placeholder="0"
                        className={`w-full rounded-xl border bg-white py-2.5 pl-9 pr-3.5 text-base font-bold font-mono text-slate-800 placeholder-slate-300 focus:outline-hidden focus:ring-2 dark:bg-slate-800 dark:text-slate-100 transition-colors ${
                            isOverdrawing
                                ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                                : "border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:ring-indigo-500/20"
                        }`}
                    />
                </div>

                {numericAmount > 0 && (
                    <div className="flex items-center justify-between text-[11px] font-mono px-1">
                        <span className={isOverdrawing ? "text-rose-600 font-bold" : "text-emerald-600 dark:text-emerald-400 font-semibold"}>
                            {isOverdrawing ? "Melebihi saldo tabungan!" : `Terbaca: Rp ${formatNumber(numericAmount)}`}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                            Sisa Saldo: Rp {formatNumber(Math.max(0, totalSavingBalance - numericAmount))}
                        </span>
                    </div>
                )}
            </div>

            {/* Catatan Opsional */}
            <div className="space-y-1">
                <label htmlFor="withdraw-desc" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                    <span>Catatan / Keterangan</span>
                    <span className="text-[10px] font-normal text-slate-400">(Opsional)</span>
                </label>
                <input
                    id="withdraw-desc"
                    type="text"
                    maxLength={160}
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Contoh: Pencairan tabungan karyawan via Transfer"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 transition-colors"
                />
            </div>

            {/* Form Action Buttons */}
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
                    disabled={loading || !formData.account_id || numericAmount <= 0 || isOverdrawing || totalSavingBalance <= 0}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-500 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed min-w-34"
                >
                    {loading ? (
                        <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Memproses...</span>
                        </>
                    ) : (
                        <span>Simpan Penarikan</span>
                    )}
                </button>
            </div>
        </form>
    );
};

export default DepositWithdraw;
