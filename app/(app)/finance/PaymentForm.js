"use client";
import Dropdown from "@/app/components/Dropdown";
import { useGetFinanceByContactId } from "@/app/hooks/useGetFinanceByContactId";
import axios from "@/app/utils/axios";
import { DateTimeNow, formatNumber } from "@/app/utils/format";
import { AlertCircle, Calendar, CheckCircle2, CreditCard, DollarSign, FileCheck, Loader2, UserCheck, Wallet } from "lucide-react";
import { useMemo, useState } from "react";

const PaymentForm = ({ accounts = [], type, contactId, contactName: contactNameProp, notification, fetchFinance, isModalOpen }) => {
    const { today } = DateTimeNow();
    const { financeData = [], loading: loadingInvoices, mutate } = useGetFinanceByContactId({ contactId, type });

    const unpaidInvoices = useMemo(
        () => (financeData || []).filter((finance) => Number(finance.sisa) > 0),
        [financeData],
    );

    const [formData, setFormData] = useState({
        date_issued: today,
        contact_id: contactId,
        invoice: "",
        account_id: "",
        amount: "",
        notes: "",
    });
    const [formError, setFormError] = useState("");
    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState(null);

    // Bila hanya ada 1 invoice aktif dan user belum memilih, otomatis gunakan invoice tersebut
    const effectiveInvoice = formData.invoice || (unpaidInvoices.length === 1 ? unpaidInvoices[0].invoice : "");

    const accountOptions = useMemo(
        () => [
            { value: "", label: "-- Pilih Rekening Kas / Bank --" },
            ...accounts
                .filter((account) => account.warehouse_id === 1)
                .map((account) => ({
                    value: account.id,
                    label: account.name,
                })),
        ],
        [accounts],
    );

    const invoiceOptions = useMemo(
        () => [
            { value: "", label: unpaidInvoices.length === 0 ? "-- Tidak ada tagihan aktif --" : "-- Pilih Invoice Tagihan --" },
            ...unpaidInvoices.map((finance) => ({
                value: finance.invoice,
                label: `${finance.invoice} • Sisa: Rp ${formatNumber(finance.sisa)}`,
            })),
        ],
        [unpaidInvoices],
    );

    const selectedInvoiceData = useMemo(
        () => unpaidInvoices.find((finance) => finance.invoice === effectiveInvoice) || null,
        [unpaidInvoices, effectiveInvoice],
    );

    const contactName = contactNameProp || financeData[0]?.contact?.name || "Kontak Terpilih";
    const isReceivable = String(type || "").toLowerCase().includes("receivable");

    const setPercentageAmount = (percentage) => {
        if (!selectedInvoiceData?.sisa) return;
        const calculated = Math.round((Number(selectedInvoiceData.sisa) * percentage) / 100);
        setFormData((prev) => ({
            ...prev,
            invoice: effectiveInvoice,
            amount: String(calculated),
        }));
        if (formError) setFormError("");
    };

    const numericAmount = parseFloat(formData.amount) || 0;
    const maxSisa = Number(selectedInvoiceData?.sisa || 0);
    const isOverpaying = selectedInvoiceData && numericAmount > maxSisa;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError("");
        setErrors(null);

        if (!effectiveInvoice) {
            setFormError("Silakan pilih invoice tagihan terlebih dahulu.");
            return;
        }
        if (!formData.account_id) {
            setFormError("Silakan pilih rekening pembayaran.");
            return;
        }
        if (numericAmount <= 0) {
            setFormError("Nominal pembayaran harus lebih dari Rp 0.");
            return;
        }
        if (maxSisa > 0 && numericAmount > maxSisa) {
            setFormError(`Nominal melebihi sisa tagihan invoice (Maks: Rp ${formatNumber(maxSisa)}).`);
            return;
        }

        setLoading(true);
        try {
            const payload = {
                ...formData,
                contact_id: contactId,
                invoice: effectiveInvoice,
                notes: formData.notes.trim() || undefined,
            };
            const response = await axios.post("/api/store-payment", payload);
            notification(response.data?.message || "Pembayaran berhasil dicatat.");
            await Promise.all([mutate?.(), fetchFinance?.()]);
            isModalOpen?.(false);
        } catch (error) {
            const msg = error.response?.data?.message || "Gagal menyimpan transaksi pembayaran.";
            setFormError(msg);
            setErrors(error.response?.data?.errors || null);
        } finally {
            setLoading(false);
        }
    };

    const paidRatio = useMemo(() => {
        const tagihan = Number(selectedInvoiceData?.tagihan || 0);
        const terbayar = Number(selectedInvoiceData?.terbayar || 0);
        if (tagihan <= 0) return 0;
        return Math.min(100, Math.round((terbayar / tagihan) * 100));
    }, [selectedInvoiceData]);

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            {/* Context Badge Kontak & Status */}
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-2 rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400 shrink-0">
                        <UserCheck className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Kontak / Relasi</p>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{contactName}</p>
                    </div>
                </div>
                <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold shrink-0 ${
                        isReceivable
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                    }`}
                >
                    {isReceivable ? "Pelunasan Piutang" : "Pembayaran Hutang"}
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

            {/* SECTION 1: Detail Tagihan & Rekening */}
            <div className="space-y-3">
                <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <FileCheck className="h-3.5 w-3.5 text-slate-400" />
                        <span>Pilih Invoice Tagihan</span>
                        <span className="text-rose-500">*</span>
                    </label>
                    <Dropdown
                        id="tx-invoice"
                        label={loadingInvoices ? "Memuat invoice..." : "Pilih Invoice"}
                        options={invoiceOptions}
                        selectedValue={effectiveInvoice}
                        onChange={(val) => {
                            setFormData((prev) => ({ ...prev, invoice: val, amount: "" }));
                            if (formError) setFormError("");
                        }}
                    />
                </div>

                {/* Highlight Card Sisa Tagihan + Progress */}
                {selectedInvoiceData && (
                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-900/40 dark:bg-emerald-950/20 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    Sisa Tagihan Invoice Ini
                                </p>
                                <p className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
                                    Rp {formatNumber(selectedInvoiceData.sisa)}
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
                                <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${paidRatio}%` }} />
                            </div>
                            <div className="flex justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                <span>Terbayar: Rp {formatNumber(selectedInvoiceData.terbayar || 0)} ({paidRatio}%)</span>
                                <span>Total: Rp {formatNumber(selectedInvoiceData.tagihan || 0)}</span>
                            </div>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                        <label htmlFor="tx-date" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            <span>Tanggal Transaksi</span>
                        </label>
                        <input
                            id="tx-date"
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
                            <span>{isReceivable ? "Rekening Penerima" : "Rekening Pembayaran"}</span>
                            <span className="text-rose-500">*</span>
                        </label>
                        <Dropdown
                            id="tx-account"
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
            </div>

            <hr className="border-slate-100 dark:border-slate-800" />

            {/* SECTION 2: Nominal & Quick Presets */}
            <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                    <label htmlFor="tx-amount" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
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
                    <span className="pointer-events-none absolute left-3.5 font-mono text-xs font-bold text-slate-400">Rp</span>
                    <input
                        id="tx-amount"
                        type="number"
                        min="1"
                        max={maxSisa || undefined}
                        step="any"
                        required
                        value={formData.amount}
                        onChange={(e) => {
                            setFormData({ ...formData, invoice: effectiveInvoice, amount: e.target.value });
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
                        <span className={isOverpaying ? "text-rose-600 font-bold" : "text-emerald-600 dark:text-emerald-400 font-semibold"}>
                            {isOverpaying ? "Melebihi sisa tagihan!" : `Terbaca: Rp ${formatNumber(numericAmount)}`}
                        </span>
                        {selectedInvoiceData && (
                            <span className="text-slate-500 dark:text-slate-400">
                                Sisa Akhir: Rp {formatNumber(Math.max(0, maxSisa - numericAmount))}
                            </span>
                        )}
                    </div>
                )}
            </div>

            {/* SECTION 3: Catatan (Benar-benar Opsional) */}
            <div className="space-y-1">
                <label htmlFor="tx-desc" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                    <span>Catatan / Keterangan</span>
                    <span className="text-[10px] font-normal text-slate-400">(Opsional — terisi otomatis jika dikosongkan)</span>
                </label>
                <input
                    id="tx-desc"
                    type="text"
                    maxLength={160}
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Contoh: Pembayaran angsuran via Transfer BCA"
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
                    disabled={loading || !effectiveInvoice || !formData.account_id || numericAmount <= 0 || isOverpaying}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-500 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed min-w-34"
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
};

export default PaymentForm;
