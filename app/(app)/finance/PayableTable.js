"use client";
import { formatNumber } from "@/app/utils/format";
import { ArrowUpRight, CheckCircle2, Users, X } from "lucide-react";
import { useMemo } from "react";

const getInitials = (name = "") => {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
};

const getActionLabel = (financeType) => {
    if (financeType === "Saving") return "Tarik";
    if (String(financeType || "").includes("Receivable")) return "Terima";
    return "Bayar";
};

const PayableTable = ({
    financeGroup = [],
    selectedContactId,
    setSelectedContactId,
    searchTerm = "",
    setIsPaymentActive,
    setIsModalOpen,
    setModalTitle,
    onPayClick,
    financeType = "Payable",
    loading = false,
}) => {
    const searchedGroup = useMemo(() => {
        if (!Array.isArray(financeGroup)) return [];
        if (!searchTerm.trim()) return financeGroup;

        const term = searchTerm.toLowerCase();
        return financeGroup.filter((f) => f.contact_name?.toLowerCase().includes(term));
    }, [financeGroup, searchTerm]);

    const actionLabel = getActionLabel(financeType);

    const handleTriggerPay = (e, finance) => {
        e.stopPropagation();
        if (onPayClick) {
            onPayClick(finance);
            return;
        }
        setSelectedContactId?.(finance.contact_id);
        setIsPaymentActive?.(true);
        setIsModalOpen?.(true);
        setModalTitle?.(
            financeType === "Saving"
                ? "Penarikan Tabungan Karyawan"
                : String(financeType || "").includes("Receivable")
                  ? "Catat Pelunasan Piutang"
                  : "Catat Pembayaran Hutang",
        );
    };

    return (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900 flex flex-col h-full">
            {/* Header Daftar Kontak */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-indigo-500" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        Daftar Kontak
                    </h3>
                    <span className="rounded-full bg-slate-200/70 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        {searchedGroup.length}
                    </span>
                </div>

                {selectedContactId !== "All" && (
                    <button
                        type="button"
                        onClick={() => setSelectedContactId("All")}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 px-2 py-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-300 transition-colors cursor-pointer"
                    >
                        <X className="h-3 w-3" />
                        <span>Semua</span>
                    </button>
                )}
            </div>

            {/* List Kontak */}
            <div className="max-h-135 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
                {loading && searchedGroup.length === 0 ? (
                    <div className="p-4 space-y-3">
                        {Array.from({ length: 5 }).map((_, idx) => (
                            <div key={idx} className="animate-pulse flex items-center justify-between gap-3 py-2">
                                <div className="flex items-center gap-2.5 flex-1">
                                    <div className="h-8 w-8 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
                                    <div className="space-y-1.5 flex-1">
                                        <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                                        <div className="h-2 w-20 rounded bg-slate-100 dark:bg-slate-800/60" />
                                    </div>
                                </div>
                                <div className="h-6 w-16 rounded-lg bg-slate-200 dark:bg-slate-800" />
                            </div>
                        ))}
                    </div>
                ) : searchedGroup.length > 0 ? (
                    searchedGroup.map((finance) => {
                        const isSelected = Number(selectedContactId) === Number(finance.contact_id);
                        const sisa = Number(finance.sisa || 0);
                        const tagihan = Number(finance.tagihan || 0);
                        const terbayar = Number(finance.terbayar || 0);
                        const isPaidOff = sisa <= 0;
                        const progressPct = tagihan > 0 ? Math.min(100, Math.round((terbayar / tagihan) * 100)) : 0;

                        return (
                            <div
                                key={finance.contact_id}
                                onClick={() => setSelectedContactId(finance.contact_id)}
                                className={`group px-4 py-3 cursor-pointer transition-all flex items-center justify-between gap-3 ${
                                    isSelected
                                        ? "bg-indigo-50/80 dark:bg-indigo-950/35 border-l-3 border-l-indigo-600 dark:border-l-indigo-400"
                                        : "hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                                }`}
                            >
                                {/* Kiri: Avatar + Nama + Progress */}
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                    <div
                                        className={`h-9 w-9 rounded-xl flex items-center justify-center text-[11px] font-bold shrink-0 transition-colors ${
                                            isSelected
                                                ? "bg-indigo-600 text-white shadow-xs"
                                                : isPaidOff
                                                  ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
                                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                        }`}
                                    >
                                        {getInitials(finance.contact_name)}
                                    </div>

                                    <div className="min-w-0 flex-1 space-y-1">
                                        <p
                                            className={`text-xs truncate ${
                                                isSelected
                                                    ? "font-bold text-indigo-950 dark:text-indigo-100"
                                                    : "font-semibold text-slate-800 dark:text-slate-200"
                                            }`}
                                        >
                                            {finance.contact_name}
                                        </p>

                                        {financeType !== "Saving" && tagihan > 0 ? (
                                            <div className="flex items-center gap-2">
                                                <div className="h-1 flex-1 max-w-24 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full ${isPaidOff ? "bg-emerald-500" : "bg-indigo-500"}`}
                                                        style={{ width: `${progressPct}%` }}
                                                    />
                                                </div>
                                                <span className="text-[10px] font-mono text-slate-400">{progressPct}%</span>
                                            </div>
                                        ) : (
                                            <p className="text-[10px] text-slate-400 truncate">
                                                Total Masuk: Rp {formatNumber(tagihan)}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {/* Kanan: Nominal Sisa & Tombol Aksi */}
                                <div className="flex items-center gap-2.5 shrink-0">
                                    <div className="text-right">
                                        <span
                                            className={`block font-mono text-xs font-bold ${
                                                isPaidOff
                                                    ? "text-emerald-600 dark:text-emerald-400"
                                                    : "text-slate-800 dark:text-slate-100"
                                            }`}
                                        >
                                            Rp {formatNumber(sisa)}
                                        </span>
                                        <span className="block text-[9px] uppercase tracking-wider font-semibold text-slate-400">
                                            {isPaidOff ? "Lunas" : financeType === "Saving" ? "Saldo" : "Sisa"}
                                        </span>
                                    </div>

                                    {!isPaidOff ? (
                                        <button
                                            type="button"
                                            onClick={(e) => handleTriggerPay(e, finance)}
                                            className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-2xs transition-colors cursor-pointer"
                                        >
                                            <span>{actionLabel}</span>
                                            <ArrowUpRight className="h-3 w-3" />
                                        </button>
                                    ) : (
                                        <span className="inline-flex items-center justify-center h-7 w-7 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                        </span>
                                    )}
                                </div>
                            </div>
                        );
                    })
                ) : (
                    <div className="px-4 py-12 text-center space-y-1">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Kontak tidak ditemukan</p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500">
                            Coba ubah filter status atau kata kunci pencarian.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default PayableTable;
