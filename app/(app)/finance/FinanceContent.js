"use client";
import { useMemo, useState } from "react";
import PayableTable from "./PayableTable";
import { CreditCard, PiggyBank, Plus, RefreshCw, Search, Wallet, X } from "lucide-react";
import { useFinances } from "@/app/hooks/useFinance";
import { formatRupiah } from "@/app/utils/format";
import Modal from "@/app/components/Modal";
import { useAccounts } from "@/app/hooks/useAccounts";
import useContacts from "@/app/hooks/useContacts";
import CreateFinance from "./CreateFinance";
import Notification from "@/app/components/Notification";
import FinanceMutationHistory from "./FinanceMutationHistory";
import PaymentForm from "./PaymentForm";
import CreateSaving from "./CreateSaving";
import axios from "@/app/utils/axios";
import ConfirmDialog from "@/app/components/ConfirmDialog";
import DateFilterDropdown, { getDatePresetRange } from "@/app/components/DateFilterDropdown";
import DepositWithdraw from "./DepositWithdraw";

const TAB_ITEMS = [
    {
        id: "payable",
        title: "Hutang Usaha",
        subtitle: "Kewajiban ke supplier / pihak ketiga",
        type: "Payable",
        icon: Wallet,
        iconBg: "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border-rose-200/60 dark:border-rose-900/50",
        activeRing: "border-rose-500/80 ring-2 ring-rose-500/15",
        barColor: "bg-rose-500",
    },
    {
        id: "receivable",
        title: "Piutang Usaha",
        subtitle: "Tagihan mitra / pihak ketiga",
        type: "Receivable",
        icon: CreditCard,
        iconBg: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/60 dark:border-emerald-900/50",
        activeRing: "border-emerald-500/80 ring-2 ring-emerald-500/15",
        barColor: "bg-emerald-500",
    },
    {
        id: "saving",
        title: "Tabungan Karyawan",
        subtitle: "Dana simpanan wajib & sukarela",
        type: "Saving",
        icon: PiggyBank,
        iconBg: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200/60 dark:border-indigo-900/50",
        activeRing: "border-indigo-500/80 ring-2 ring-indigo-500/15",
        barColor: "bg-indigo-500",
    },
];

const FinanceContent = () => {
    const defaultMonthRange = useMemo(() => getDatePresetRange("this-month"), []);
    const [selectedContactId, setSelectedContactId] = useState("All");
    const [financeType, setFinanceType] = useState("Payable");
    const [notification, setNotification] = useState(null);

    // Default ke "Bulan Ini" agar riwayat buku besar di kanan langsung relevan saat klik kontak
    const [dateFilter, setDateFilter] = useState({
        preset: "this-month",
        startDate: defaultMonthRange.startDate,
        endDate: defaultMonthRange.endDate,
    });

    const {
        finances = [],
        financeGroup = [],
        summaryByType = {},
        loading,
        isValidating,
        mutate,
    } = useFinances({
        contact: "All",
        financeType,
        start: dateFilter.startDate,
        end: dateFilter.endDate,
    });

    const { accounts = [] } = useAccounts();
    const { contacts = [] } = useContacts();

    // --- Filter & Modal State (Terpisah dari financeType agar tab halaman tidak pernah lompat) ---
    const [searchTerm, setSearchTerm] = useState("");
    const [status, setStatus] = useState("unpaid");
    const [modalState, setModalState] = useState({
        mode: null, // null | "create-finance" | "create-saving" | "payment" | "withdraw"
        title: "",
        contactId: null,
        contactName: "",
        targetType: "Payable",
    });

    const [journalToDelete, setJournalToDelete] = useState(null);
    const [deletingId, setDeletingId] = useState(null);

    const closeModal = () => {
        setModalState((prev) => ({ ...prev, mode: null }));
    };

    const openCreateFinanceModal = () => {
        const defaultTab = financeType === "Receivable" ? "Receivable" : "Payable";
        setModalState({
            mode: "create-finance",
            title: "Catat Hutang / Piutang Baru",
            contactId: null,
            contactName: "",
            targetType: defaultTab,
        });
    };

    const openCreateSavingModal = () => {
        setModalState({
            mode: "create-saving",
            title: "Catat Simpanan Karyawan",
            contactId: null,
            contactName: "",
            targetType: "Saving",
        });
    };

    const openSettlementModal = (contactRow) => {
        if (!contactRow?.contact_id) return;
        setSelectedContactId(contactRow.contact_id);
        if (financeType === "Saving") {
            setModalState({
                mode: "withdraw",
                title: "Penarikan Tabungan Karyawan",
                contactId: contactRow.contact_id,
                contactName: contactRow.contact_name || "",
                targetType: "Saving",
            });
        } else {
            setModalState({
                mode: "payment",
                title: financeType === "Receivable" ? "Catat Pelunasan Piutang" : "Catat Pembayaran Hutang",
                contactId: contactRow.contact_id,
                contactName: contactRow.contact_name || "",
                targetType: financeType,
            });
        }
    };

    const contactOption = useMemo(
        () => [
            { value: "", label: "-- Pilih Kontak --" },
            ...(contacts?.map((contact) => ({
                value: contact.id,
                label: contact.name,
            })) || []),
        ],
        [contacts],
    );

    const statusCounts = useMemo(() => {
        if (!Array.isArray(financeGroup)) return { all: 0, unpaid: 0, paid: 0 };
        let unpaid = 0;
        let paid = 0;
        financeGroup.forEach((f) => {
            if (Number(f.sisa) > 0) unpaid += 1;
            else paid += 1;
        });
        return { all: financeGroup.length, unpaid, paid };
    }, [financeGroup]);

    const filteredFinances = useMemo(() => {
        if (!Array.isArray(financeGroup)) return [];
        return financeGroup.filter((finance) => {
            const isPaid = Number(finance.sisa) <= 0;
            if (status === "paid") return isPaid;
            if (status === "unpaid") return !isPaid;
            return true;
        });
    }, [financeGroup, status]);

    const findContact = useMemo(() => {
        if (selectedContactId !== "All" && Array.isArray(financeGroup)) {
            return (
                financeGroup.find((f) => Number(f.contact_id) === Number(selectedContactId)) || {
                    contact_id: selectedContactId,
                    contact_name: "Kontak Terpilih",
                    sisa: 0,
                    tagihan: 0,
                    terbayar: 0,
                }
            );
        }
        return { contact_name: "All", sisa: 0, tagihan: 0, terbayar: 0 };
    }, [financeGroup, selectedContactId]);

    const currentGroupTotalSisa = useMemo(() => {
        if (!Array.isArray(financeGroup)) return 0;
        return financeGroup.reduce((acc, f) => acc + Number(f.sisa || 0), 0);
    }, [financeGroup]);

    const selectedEntryToDelete = useMemo(
        () => finances.find((f) => f.id === journalToDelete) || null,
        [finances, journalToDelete],
    );

    const handleDeleteFinance = async (id) => {
        if (!id || deletingId) return;
        setDeletingId(id);
        try {
            const response = await axios.delete(`/api/finance/${id}`);
            setNotification(response.data?.message || "Data keuangan berhasil dihapus.");
            await mutate();
        } catch (err) {
            setNotification(err.response?.data?.message || "Gagal menghapus data keuangan.");
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <div className="space-y-5">
            <Notification message={notification} onClose={() => setNotification(null)} />

            {/* ── 1. Executive KPI Cards (Seluruh Tab Menampilkan Saldo Real-Time) ── */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                {TAB_ITEMS.map((item) => {
                    const isSelected = financeType === item.type;
                    const IconComponent = item.icon;
                    const stat = summaryByType?.[item.type];
                    const sisaValue = stat !== undefined ? Number(stat.sisa || 0) : isSelected ? currentGroupTotalSisa : null;
                    const tagihanValue = Number(stat?.tagihan || 0);
                    const terbayarValue = Number(stat?.terbayar || 0);
                    const activeContacts = stat?.active_contacts ?? (isSelected ? statusCounts.unpaid : 0);
                    const ratio = tagihanValue > 0 ? Math.min(100, Math.round((terbayarValue / tagihanValue) * 100)) : 0;

                    return (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                                setFinanceType(item.type);
                                setSelectedContactId("All");
                            }}
                            className={`relative flex flex-col justify-between gap-3 p-4 sm:p-5 rounded-2xl border text-left cursor-pointer transition-all duration-200 ${
                                isSelected
                                    ? `bg-white dark:bg-slate-900 shadow-sm ${item.activeRing}`
                                    : "bg-white/80 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                            }`}
                        >
                            <div className="flex items-start justify-between gap-3 w-full">
                                <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                                            {item.title}
                                        </span>
                                        {isSelected && (
                                            <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-[9px] font-extrabold uppercase">
                                                Aktif
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-lg sm:text-xl font-bold font-mono text-slate-900 dark:text-slate-50 truncate">
                                        {sisaValue !== null ? formatRupiah(sisaValue) : "—"}
                                    </p>
                                </div>

                                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${item.iconBg}`}>
                                    <IconComponent className="h-5 w-5" />
                                </div>
                            </div>

                            <div className="space-y-1.5 w-full pt-1 border-t border-slate-100 dark:border-slate-800/80">
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                    <span>{activeContacts} kontak belum lunas</span>
                                    <span className="font-mono font-semibold">
                                        {item.type === "Saving" ? `Cair ${ratio}%` : `Lunas ${ratio}%`}
                                    </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                    <div className={`h-full rounded-full transition-all duration-300 ${item.barColor}`} style={{ width: `${ratio}%` }} />
                                </div>
                            </div>
                        </button>
                    );
                })}
            </div>

            {/* ── 2. Filter & Action Toolbar ── */}
            <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs dark:bg-slate-900 dark:border-slate-800">
                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 flex-1">
                    {/* Search Input */}
                    <div className="relative flex-1 min-w-48">
                        <Search className="absolute inset-y-0 left-3 my-auto h-4 w-4 text-slate-400" />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Cari nama kontak..."
                            aria-label="Cari kontak keuangan"
                            className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-8 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-100 transition-all"
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => setSearchTerm("")}
                                className="absolute inset-y-0 right-2.5 my-auto text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Segmented Status Filter Pills */}
                    <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/60 dark:border-slate-800">
                        {[
                            { key: "unpaid", label: financeType === "Saving" ? "Aktif" : "Belum Lunas", count: statusCounts.unpaid },
                            { key: "paid", label: financeType === "Saving" ? "Habis" : "Lunas", count: statusCounts.paid },
                            { key: "all", label: "Semua", count: statusCounts.all },
                        ].map((tab) => {
                            const active = status === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setStatus(tab.key)}
                                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                                        active
                                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                                            : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                                    }`}
                                >
                                    <span>{tab.label}</span>
                                    <span
                                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                                            active
                                                ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                                                : "bg-slate-200/70 text-slate-500 dark:bg-slate-700 dark:text-slate-400"
                                        }`}
                                    >
                                        {tab.count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Date Filter */}
                    <div className="sm:w-52">
                        <DateFilterDropdown
                            selectedPreset={dateFilter.preset}
                            customStartDate={dateFilter.startDate}
                            customEndDate={dateFilter.endDate}
                            onChange={(val) => setDateFilter(val)}
                            label="Periode Mutasi"
                        />
                    </div>
                </div>

                {/* Action Buttons */}
                <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                    {isValidating && !loading && (
                        <span className="hidden xl:inline-flex items-center gap-1 text-[11px] font-medium text-indigo-500 mr-1">
                            <RefreshCw className="h-3 w-3 animate-spin" /> Sync
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={openCreateFinanceModal}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-indigo-500 transition-colors cursor-pointer"
                    >
                        <Plus className="h-4 w-4 shrink-0" />
                        <span className="truncate">Hutang / Piutang</span>
                    </button>
                    <button
                        type="button"
                        onClick={openCreateSavingModal}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition-colors cursor-pointer"
                    >
                        <PiggyBank className="h-4 w-4 shrink-0 text-indigo-400" />
                        <span className="truncate">Simpanan</span>
                    </button>
                </div>
            </div>

            {/* ── 3. Split Master-Detail Workspace ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-5 xl:col-span-4">
                    <PayableTable
                        financeGroup={filteredFinances}
                        selectedContactId={selectedContactId}
                        setSelectedContactId={setSelectedContactId}
                        searchTerm={searchTerm}
                        financeType={financeType}
                        loading={loading}
                        onPayClick={openSettlementModal}
                    />
                </div>
                <div className="lg:col-span-7 xl:col-span-8">
                    <FinanceMutationHistory
                        finances={finances}
                        findContact={findContact}
                        selectedContactId={selectedContactId}
                        setJournalToDelete={setJournalToDelete}
                        financeType={financeType}
                        deletingId={deletingId}
                        onQuickAction={openSettlementModal}
                    />
                </div>
            </div>

            {/* ── 4. Modal Transaksi (Tidak Mengubah Tab Halaman) ── */}
            <Modal
                isOpen={modalState.mode !== null}
                onClose={closeModal}
                title={modalState.title}
                maxWidth="max-w-xl"
                fullscreenOnMobile={false}
            >
                {modalState.mode === "create-finance" && (
                    <CreateFinance
                        key={`create-fin-${modalState.targetType}`}
                        contacts={contactOption}
                        accounts={accounts}
                        defaultType={modalState.targetType}
                        notification={setNotification}
                        mutate={mutate}
                        onClose={closeModal}
                    />
                )}

                {modalState.mode === "create-saving" && (
                    <CreateSaving
                        accounts={accounts}
                        notification={setNotification}
                        mutate={mutate}
                        onClose={closeModal}
                    />
                )}

                {modalState.mode === "payment" && (
                    <PaymentForm
                        key={`pay-${modalState.contactId}-${modalState.targetType}`}
                        accounts={accounts}
                        type={modalState.targetType}
                        contactId={modalState.contactId}
                        contactName={modalState.contactName}
                        notification={setNotification}
                        fetchFinance={mutate}
                        isModalOpen={(val) => {
                            if (!val) closeModal();
                        }}
                    />
                )}

                {modalState.mode === "withdraw" && (
                    <DepositWithdraw
                        key={`wd-${modalState.contactId}`}
                        accounts={accounts}
                        type="Saving"
                        contactId={modalState.contactId}
                        contactName={modalState.contactName}
                        notification={setNotification}
                        fetchFinance={mutate}
                        isModalOpen={(val) => {
                            if (!val) closeModal();
                        }}
                    />
                )}
            </Modal>

            <ConfirmDialog
                isOpen={journalToDelete !== null}
                onClose={() => setJournalToDelete(null)}
                onConfirm={() => {
                    if (journalToDelete) {
                        handleDeleteFinance(journalToDelete);
                    }
                }}
                title="Hapus Transaksi Keuangan"
                description={
                    selectedEntryToDelete
                        ? `Apakah Anda yakin ingin menghapus "${selectedEntryToDelete.description}" (${formatRupiah(Number(selectedEntryToDelete.bill_amount || selectedEntryToDelete.payment_amount || 0))})? Jurnal terkait pada buku besar akan ikut dihapus.`
                        : "Apakah Anda yakin ingin menghapus entri buku besar ini? Jurnal terkait akan ikut dihapus."
                }
            />
        </div>
    );
};

export default FinanceContent;
