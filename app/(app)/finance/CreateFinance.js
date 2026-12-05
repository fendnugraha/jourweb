"use client";
import Dropdown from "@/app/components/Dropdown";
import TabSwitcher from "@/app/components/TabSwitcher";
import axios from "@/app/utils/axios";
import { DateTimeNow, formatNumber } from "@/app/utils/format";
import { AlertCircle, ArrowRight, Calendar, CreditCard, FileText, Loader2, User, Wallet2 } from "lucide-react";
import { useMemo, useState } from "react";

const QUICK_AMOUNTS = [100000, 500000, 1000000, 5000000];

const extractErrorMessage = (error, fallback = "Gagal menyimpan transaksi keuangan.") => {
    const errObj = error?.response?.data?.errors;
    if (Array.isArray(errObj) && errObj.length > 0) return String(errObj[0]);
    if (errObj && typeof errObj === "object") {
        const firstField = Object.values(errObj)[0];
        if (Array.isArray(firstField) && firstField.length > 0) return String(firstField[0]);
        if (typeof firstField === "string") return firstField;
    }
    if (typeof errObj === "string") return errObj;
    return error?.response?.data?.message || fallback;
};

const CreateFinance = ({ contacts, accounts = [], defaultType = "Payable", notification, mutate, onClose }) => {
    const { today } = DateTimeNow();
    const initialType = defaultType === "Receivable" ? "Receivable" : "Payable";
    const [type, setType] = useState(initialType);
    const [loading, setLoading] = useState(false);
    const [formError, setFormError] = useState("");
    const [formData, setFormData] = useState({
        date_issued: today,
        contact_id: "",
        amount: "",
        description: "",
        debt_id: "",
        cred_id: "",
        type: initialType,
    });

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

    const payableOptions = useMemo(
        () => [
            { value: "", label: `-- Pilih Akun ${type === "Payable" ? "Hutang" : "Piutang"} --` },
            ...accounts
                .filter((account) => (type === "Payable" ? account.account_id === 19 : account.account_id === 4))
                .map((account) => ({
                    value: account.id,
                    label: account.name,
                })),
        ],
        [accounts, type],
    );

    const handleSwitchType = (nextType) => {
        setType(nextType);
        setFormError("");
        setFormData((prev) => ({
            ...prev,
            type: nextType,
            debt_id: "",
            cred_id: "",
        }));
    };

    const tabList = [
        {
            icon: Wallet2,
            value: "Payable",
            label: "Hutang Usaha",
            onClick: () => handleSwitchType("Payable"),
        },
        {
            icon: CreditCard,
            value: "Receivable",
            label: "Piutang Usaha",
            onClick: () => handleSwitchType("Receivable"),
        },
    ];

    const selectedLedgerAccId = type === "Payable" ? formData.cred_id : formData.debt_id;
    const selectedCashBankId = type === "Payable" ? formData.debt_id : formData.cred_id;

    const selectedLedgerLabel = payableOptions.find((o) => Number(o.value) === Number(selectedLedgerAccId))?.label;
    const selectedCashLabel = accountOptions.find((o) => Number(o.value) === Number(selectedCashBankId))?.label;

    const handleAddQuickAmount = (val) => {
        const current = parseFloat(formData.amount) || 0;
        setFormData((prev) => ({ ...prev, amount: String(current + val) }));
        if (formError) setFormError("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError("");

        if (!formData.contact_id) {
            setFormError("Silakan pilih kontak terlebih dahulu.");
            return;
        }
        if (!selectedLedgerAccId) {
            setFormError(`Silakan pilih akun ${type === "Payable" ? "hutang" : "piutang"}.`);
            return;
        }
        if (!selectedCashBankId) {
            setFormError("Silakan pilih rekening kas/bank.");
            return;
        }
        const numAmount = parseFloat(formData.amount);
        if (isNaN(numAmount) || numAmount <= 0) {
            setFormError("Nominal harus lebih besar dari Rp 0.");
            return;
        }
        if (!formData.description || formData.description.trim().length < 5) {
            setFormError("Keterangan wajib diisi minimal 5 karakter.");
            return;
        }

        setLoading(true);
        try {
            const response = await axios.post("/api/finance", {
                ...formData,
                description: formData.description.trim(),
            });
            notification(response.data?.message || `${type === "Payable" ? "Hutang" : "Piutang"} berhasil dicatat.`);
            await mutate?.();
            setFormData({
                date_issued: today,
                contact_id: "",
                amount: "",
                description: "",
                debt_id: "",
                cred_id: "",
                type,
            });
            onClose?.();
        } catch (error) {
            const errorMsg = extractErrorMessage(error);
            setFormError(errorMsg);
        } finally {
            setLoading(false);
        }
    };

    const numericAmount = parseFloat(formData.amount) || 0;

    return (
        <div className="space-y-4">
            <TabSwitcher buttonList={tabList} activeTab={type} setActiveTab={handleSwitchType} />

            {/* Info Ringkas Alur Akuntansi */}
            <div
                className={`rounded-xl border p-3 text-xs flex items-center justify-between gap-2 ${
                    type === "Payable"
                        ? "bg-rose-50/60 border-rose-200/70 text-rose-900 dark:bg-rose-950/25 dark:border-rose-900/40 dark:text-rose-200"
                        : "bg-emerald-50/60 border-emerald-200/70 text-emerald-900 dark:bg-emerald-950/25 dark:border-emerald-900/40 dark:text-emerald-200"
                }`}
            >
                <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                        {type === "Payable" ? "Pencatatan Hutang Baru (Dana Masuk)" : "Pencatatan Piutang Baru (Dana Keluar)"}
                    </p>
                    <p className="font-semibold truncate mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>Debit: {type === "Payable" ? selectedCashLabel || "Rekening Kas/Bank" : selectedLedgerLabel || "Akun Piutang"}</span>
                        <ArrowRight className="h-3 w-3 shrink-0 opacity-60" />
                        <span>Kredit: {type === "Payable" ? selectedLedgerLabel || "Akun Hutang" : selectedCashLabel || "Rekening Sumber"}</span>
                    </p>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
                {formError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2 dark:bg-rose-950/40 dark:border-rose-900/50 dark:text-rose-300 font-medium">
                        <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                        <span>{formError}</span>
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Date input */}
                    <div className="space-y-1">
                        <label htmlFor="tx-date" className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            <span>Tanggal Transaksi</span>
                        </label>
                        <input
                            id="tx-date"
                            type="datetime-local"
                            required
                            value={formData.date_issued}
                            onChange={(e) => setFormData({ ...formData, date_issued: e.target.value })}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                        />
                    </div>

                    {/* Contact */}
                    <div className="space-y-1">
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <User className="h-3.5 w-3.5 text-slate-400" />
                            <span>Kontak / Relasi</span>
                            <span className="text-rose-500">*</span>
                        </label>
                        <Dropdown
                            id="tx-contact_id"
                            label="Pilih Kontak"
                            options={contacts}
                            selectedValue={formData.contact_id}
                            onChange={(val) => {
                                setFormData({ ...formData, contact_id: val });
                                if (formError) setFormError("");
                            }}
                        />
                    </div>
                </div>

                {/* Accounts */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                            Akun {type === "Payable" ? "Hutang" : "Piutang"} <span className="text-rose-500">*</span>
                        </label>
                        <Dropdown
                            id="tx-payable"
                            label="Pilih Akun Buku Besar"
                            options={payableOptions}
                            selectedValue={selectedLedgerAccId}
                            onChange={(val) => {
                                setFormData({ ...formData, [type === "Payable" ? "cred_id" : "debt_id"]: val });
                                if (formError) setFormError("");
                            }}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {type === "Payable" ? "Rekening Penerima" : "Rekening Sumber Dana"} <span className="text-rose-500">*</span>
                        </label>
                        <Dropdown
                            id="tx-rekening"
                            label="Pilih Rekening"
                            options={accountOptions}
                            selectedValue={selectedCashBankId}
                            onChange={(val) => {
                                setFormData({ ...formData, [type === "Payable" ? "debt_id" : "cred_id"]: val });
                                if (formError) setFormError("");
                            }}
                        />
                    </div>
                </div>

                {/* Amount input */}
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                        <label htmlFor="tx-amount" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            Nominal {type === "Payable" ? "Hutang" : "Piutang"} <span className="text-rose-500">*</span>
                        </label>
                        <div className="flex items-center gap-1 flex-wrap">
                            {QUICK_AMOUNTS.map((amt) => (
                                <button
                                    key={amt}
                                    type="button"
                                    onClick={() => handleAddQuickAmount(amt)}
                                    className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer"
                                >
                                    +{amt >= 1000000 ? `${amt / 1000000}jt` : `${amt / 1000}rb`}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-3.5 font-mono text-xs font-bold text-slate-400">Rp</span>
                        <input
                            id="tx-amount"
                            type="number"
                            min="1"
                            required
                            value={formData.amount}
                            onChange={(e) => {
                                setFormData({ ...formData, amount: e.target.value });
                                if (formError) setFormError("");
                            }}
                            placeholder="0"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-2.5 pl-9 pr-3.5 text-base font-bold font-mono text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                        />
                    </div>
                    {numericAmount > 0 && (
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-mono font-semibold px-1">
                            Terbaca: Rp {formatNumber(numericAmount)}
                        </p>
                    )}
                </div>

                {/* Description input */}
                <div className="space-y-1">
                    <label htmlFor="tx-desc" className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <FileText className="h-3.5 w-3.5 text-slate-400" />
                        <span>Keterangan / Memo</span>
                        <span className="text-rose-500">*</span>
                    </label>
                    <input
                        id="tx-desc"
                        type="text"
                        required
                        minLength={5}
                        maxLength={160}
                        value={formData.description}
                        onChange={(e) => {
                            setFormData({ ...formData, description: e.target.value });
                            if (formError) setFormError("");
                        }}
                        placeholder={type === "Payable" ? "Contoh: Pinjaman modal operasional supplier..." : "Contoh: Piutang talangan mitra konter..."}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                    />
                </div>

                {/* Form Actions */}
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                        type="button"
                        disabled={loading}
                        onClick={() => onClose?.()}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                    >
                        Batal
                    </button>
                    <button
                        type="submit"
                        disabled={loading}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-500 transition-colors cursor-pointer disabled:opacity-50"
                    >
                        {loading ? (
                            <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                <span>Menyimpan...</span>
                            </>
                        ) : (
                            <span>Simpan {type === "Payable" ? "Hutang" : "Piutang"}</span>
                        )}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default CreateFinance;
