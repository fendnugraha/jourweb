"use client";
import { formatDateTime, formatRupiah } from "@/app/utils/format";
import {
    ArrowDownLeft,
    ArrowUpRight,
    Calendar,
    Contact2,
    FileText,
    Landmark,
    Loader2,
    ReceiptText,
    Trash2,
    UserCheck,
} from "lucide-react";
import { useMemo } from "react";

const resolveAccountLabel = (finance) => {
    const isPaymentRow = Number(finance.payment_amount || 0) > 0 || Number(finance.payment_nth || 0) > 0;

    if (isPaymentRow && (Number(finance.chart_of_account_id) === 1 || Number(finance.journal?.debt_id) === 1)) {
        return "Masuk Laba (Profit)";
    }

    if (isPaymentRow && finance.account?.name) {
        return finance.account.name;
    }

    const fType = String(finance.finance_type || "");
    if (fType === "Payable" || fType === "Saving") {
        return finance.journal?.debt?.name || finance.account?.name || "Akun Buku Besar";
    }

    if (finance.journal?.cred_id === 1) {
        return "Potong Laba (Profit)";
    }

    return finance.journal?.cred?.name || finance.account?.name || "Akun Buku Besar";
};

const getEntryBadge = (finance) => {
    const isBill = Number(finance.bill_amount || 0) > 0;
    const fType = String(finance.finance_type || "");

    if (fType === "Saving") {
        return isBill
            ? {
                  label: "Setoran Simpanan",
                  style: "bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50",
                  Icon: ArrowDownLeft,
              }
            : {
                  label: `Penarikan #${finance.payment_nth || 1}`,
                  style: "bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50",
                  Icon: ArrowUpRight,
              };
    }

    if (isBill) {
        return {
            label: fType === "Payable" ? "Hutang Baru" : "Piutang Baru",
            style: "bg-indigo-50 text-indigo-700 border-indigo-200/70 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900/50",
            Icon: FileText,
        };
    }

    return {
        label: `Pembayaran #${finance.payment_nth || 1}`,
        style: "bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50",
        Icon: ArrowUpRight,
    };
};

const FinanceMutationHistory = ({
    finances = [],
    findContact,
    selectedContactId,
    setJournalToDelete,
    financeType = "Payable",
    deletingId = null,
    onQuickAction,
}) => {
    const filteredFinances = useMemo(() => {
        if (!Array.isArray(finances)) return [];
        if (selectedContactId === "All") return finances;
        return finances.filter((finance) => Number(finance.contact_id) === Number(selectedContactId));
    }, [finances, selectedContactId]);

    // Cek invoice mana saja di list saat ini yang sudah memiliki pembayaran (agar tombol hapus tagihan induk diberi info jelas)
    const invoicesWithPayments = useMemo(() => {
        const set = new Set();
        (finances || []).forEach((f) => {
            if (Number(f.payment_nth || 0) > 0 && f.invoice) {
                set.add(f.invoice);
            }
        });
        return set;
    }, [finances]);

    const isAllContacts = selectedContactId === "All" || !findContact || findContact.contact_name === "All";
    const contactSisa = Number(findContact?.sisa) || 0;
    const contactTagihan = Number(findContact?.tagihan) || 0;
    const contactTerbayar = Number(findContact?.terbayar) || 0;

    const periodBillSum = useMemo(
        () => filteredFinances.reduce((acc, f) => acc + Number(f.bill_amount || 0), 0),
        [filteredFinances],
    );
    const periodPaySum = useMemo(
        () => filteredFinances.reduce((acc, f) => acc + Number(f.payment_amount || 0), 0),
        [filteredFinances],
    );

    const quickActionLabel =
        financeType === "Saving"
            ? "Tarik Tabungan"
            : String(financeType || "").includes("Receivable")
              ? "Terima Pelunasan"
              : "Bayar Tagihan";

    return (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            {/* Header Informasi Kontak Terpilih / Semua Kontak */}
            <div className="border-b border-slate-100 bg-slate-50/70 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-950/40 space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                            <UserCheck className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                                {isAllContacts ? "Semua Kontak (Buku Besar Mutasi)" : findContact?.contact_name}
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {filteredFinances.length} transaksi tercatat pada periode terpilih
                            </p>
                        </div>
                    </div>

                    {!isAllContacts && (
                        <div className="flex items-center justify-between sm:justify-end gap-3">
                            <div className="text-left sm:text-right">
                                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                                    {financeType === "Saving" ? "Saldo Tabungan" : "Sisa Tagihan Aktif"}
                                </span>
                                <span className="text-base sm:text-lg font-bold font-mono text-slate-900 dark:text-slate-100">
                                    {formatRupiah(contactSisa)}
                                </span>
                            </div>

                            {contactSisa > 0 && onQuickAction && (
                                <button
                                    type="button"
                                    onClick={() => onQuickAction(findContact)}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer shrink-0"
                                >
                                    <span>{quickActionLabel}</span>
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* Mini Stat Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                            {isAllContacts ? "Penambahan (Periode Ini)" : financeType === "Saving" ? "Total Setoran" : "Total Tagihan"}
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                            {formatRupiah(isAllContacts ? periodBillSum : contactTagihan)}
                        </span>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                            {isAllContacts ? "Pembayaran (Periode Ini)" : financeType === "Saving" ? "Total Penarikan" : "Total Terbayar"}
                        </span>
                        <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            {formatRupiah(isAllContacts ? periodPaySum : contactTerbayar)}
                        </span>
                    </div>
                    <div className="col-span-2 sm:col-span-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
                            {isAllContacts ? "Selisih Periode Ini" : "Persentase Lunas"}
                        </span>
                        <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                            {isAllContacts
                                ? formatRupiah(periodBillSum - periodPaySum)
                                : `${contactTagihan > 0 ? Math.min(100, Math.round((contactTerbayar / contactTagihan) * 100)) : 0}% Selesai`}
                        </span>
                    </div>
                </div>
            </div>

            {/* 1. MOBILE CARD LIST (< sm) */}
            <div className="block sm:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredFinances.length > 0 ? (
                    filteredFinances.map((finance) => {
                        const isBill = Number(finance.bill_amount || 0) > 0;
                        const amountValue = isBill ? Number(finance.bill_amount) : Number(finance.payment_amount);
                        const badge = getEntryBadge(finance);
                        const BadgeIcon = badge.Icon;
                        const accountLabel = resolveAccountLabel(finance);
                        const isDeleting = deletingId === finance.id;
                        const hasChildPayments =
                            isBill && Number(finance.payment_nth || 0) === 0 && (Number(finance.payment_status) === 1 || invoicesWithPayments.has(finance.invoice));

                        return (
                            <div key={finance.id} className="p-4 space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border ${badge.style}`}>
                                            <BadgeIcon className="h-3 w-3" />
                                            {badge.label}
                                        </span>
                                        {finance.invoice && (
                                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                                {finance.invoice}
                                            </span>
                                        )}
                                    </div>

                                    <button
                                        type="button"
                                        disabled={isDeleting || hasChildPayments}
                                        onClick={() => setJournalToDelete(finance.id)}
                                        title={
                                            hasChildPayments
                                                ? "Hapus cicilan/pembayaran terlebih dahulu sebelum menghapus tagihan utama"
                                                : "Hapus entri"
                                        }
                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                    >
                                        {isDeleting ? <Loader2 size={14} className="animate-spin text-rose-500" /> : <Trash2 size={14} />}
                                    </button>
                                </div>

                                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{finance.description}</p>

                                <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                                    <div className="space-y-0.5 text-slate-500 dark:text-slate-400 min-w-0">
                                        <div className="flex items-center gap-1 truncate">
                                            <Contact2 size={11} className="shrink-0" />
                                            <span className="font-medium truncate">{finance.contact?.name}</span>
                                        </div>
                                        <div className="flex items-center gap-1 truncate text-[10px]">
                                            <Landmark size={10} className="shrink-0" />
                                            <span className="truncate">{accountLabel}</span>
                                        </div>
                                        <div className="flex items-center gap-1 font-mono text-[10px] text-slate-400">
                                            <Calendar size={10} className="shrink-0" />
                                            <span>{formatDateTime(finance.date_issued)}</span>
                                        </div>
                                    </div>

                                    <span
                                        className={`font-mono text-xs font-bold shrink-0 px-2.5 py-1 rounded-lg ${
                                            isBill
                                                ? "bg-indigo-50/70 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300"
                                                : "bg-emerald-50/70 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                        }`}
                                    >
                                        {isBill ? "+" : "-"} {formatRupiah(amountValue)}
                                    </span>
                                </div>
                            </div>
                        );
                    })
                ) : (
                    <div className="px-6 py-12 text-center space-y-1.5">
                        <ReceiptText className="h-7 w-7 mx-auto text-slate-300 dark:text-slate-700" />
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            Belum ada mutasi pada rentang tanggal ini
                        </p>
                        <p className="text-[11px] text-slate-400">
                            Ubah filter tanggal di atas (mis. Bulan Lalu / Rentang Khusus) untuk melihat riwayat lebih lama.
                        </p>
                    </div>
                )}
            </div>

            {/* 2. DESKTOP TABLE (>= sm) */}
            <div className="hidden sm:block overflow-x-auto max-h-135 overflow-y-auto">
                <table className="w-full border-collapse text-left">
                    <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs">
                        <tr className="border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-800">
                            <th scope="col" className="px-5 py-3.5">
                                Detail Mutasi & Invoice
                            </th>
                            <th scope="col" className="px-4 py-3.5">
                                Akun / Rekening
                            </th>
                            <th scope="col" className="px-5 py-3.5 text-right">
                                Nominal
                            </th>
                            <th scope="col" className="px-4 py-3.5 text-center w-16">
                                Aksi
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800/60">
                        {filteredFinances.length > 0 ? (
                            filteredFinances.map((finance) => {
                                const isBill = Number(finance.bill_amount || 0) > 0;
                                const amountValue = isBill ? Number(finance.bill_amount) : Number(finance.payment_amount);
                                const badge = getEntryBadge(finance);
                                const BadgeIcon = badge.Icon;
                                const accountLabel = resolveAccountLabel(finance);
                                const isDeleting = deletingId === finance.id;
                                const hasChildPayments =
                                    isBill &&
                                    Number(finance.payment_nth || 0) === 0 &&
                                    (Number(finance.payment_status) === 1 || invoicesWithPayments.has(finance.invoice));

                                return (
                                    <tr key={finance.id} className="group hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                                        <td className="px-5 py-3.5">
                                            <div className="space-y-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span
                                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${badge.style}`}
                                                    >
                                                        <BadgeIcon className="h-2.5 w-2.5" />
                                                        {badge.label}
                                                    </span>
                                                    {finance.invoice && (
                                                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                                            {finance.invoice}
                                                        </span>
                                                    )}
                                                </div>

                                                <p className="font-semibold text-slate-800 dark:text-slate-100">{finance.description}</p>

                                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                                    <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                                                        <Contact2 size={12} className="text-slate-400" />
                                                        {finance.contact?.name}
                                                    </span>
                                                    <span className="text-slate-300 dark:text-slate-700">•</span>
                                                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400">
                                                        <Calendar size={11} />
                                                        {formatDateTime(finance.date_issued)}
                                                    </span>
                                                </div>
                                            </div>
                                        </td>

                                        <td className="px-4 py-3.5">
                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                                                <Landmark size={12} className="text-indigo-500 shrink-0" />
                                                <span className="truncate max-w-44">{accountLabel}</span>
                                            </span>
                                        </td>

                                        <td className="px-5 py-3.5 text-right whitespace-nowrap font-mono">
                                            <span
                                                className={`inline-block px-2.5 py-1 rounded-lg text-xs font-bold border ${
                                                    isBill
                                                        ? "bg-indigo-50/70 text-indigo-700 border-indigo-100 dark:bg-indigo-950/35 dark:text-indigo-300 dark:border-indigo-900/40"
                                                        : "bg-emerald-50/70 text-emerald-700 border-emerald-100 dark:bg-emerald-950/35 dark:text-emerald-300 dark:border-emerald-900/40"
                                                }`}
                                            >
                                                {isBill ? "+" : "-"} {formatRupiah(amountValue)}
                                            </span>
                                        </td>

                                        <td className="px-4 py-3.5 text-center">
                                            <button
                                                type="button"
                                                disabled={isDeleting || hasChildPayments}
                                                onClick={() => setJournalToDelete(finance.id)}
                                                title={
                                                    hasChildPayments
                                                        ? "Tagihan ini sudah memiliki pembayaran. Hapus pembayarannya terlebih dahulu."
                                                        : "Hapus transaksi"
                                                }
                                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                            >
                                                {isDeleting ? <Loader2 size={15} className="animate-spin text-rose-500" /> : <Trash2 size={15} />}
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })
                        ) : (
                            <tr>
                                <td colSpan={4} className="px-6 py-14 text-center">
                                    <div className="flex flex-col items-center justify-center gap-1.5 text-slate-400 dark:text-slate-500">
                                        <ReceiptText className="h-8 w-8 text-slate-300 dark:text-slate-700 stroke-[1.5]" />
                                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                                            Belum ada mutasi pada rentang tanggal ini
                                        </p>
                                        <p className="text-[11px] text-slate-400">
                                            Gunakan filter tanggal di atas untuk menampilkan riwayat dari bulan sebelumnya.
                                        </p>
                                    </div>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default FinanceMutationHistory;
