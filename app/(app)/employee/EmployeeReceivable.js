import Dropdown from "@/app/components/Dropdown";
import Notification from "@/app/components/Notification";
import useContacts from "@/app/hooks/useContacts";
import { useFinances } from "@/app/hooks/useFinance";
import { DateTimeNow, formatRupiah } from "@/app/utils/format";
import { Plus, Search, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import PayableTable from "../finance/PayableTable";
import FinanceMutationHistory from "../finance/FinanceMutationHistory";
import Modal from "@/app/components/Modal";
import ReceivableForm from "./ReceivableForm";
import ConfirmDialog from "@/app/components/ConfirmDialog";
import axios from "@/app/utils/axios";
import { useAccounts } from "@/app/hooks/useAccounts";
import EmployeeRcvPayment from "./EmployeeRcvPayment";
import DateFilterDropdown from "@/app/components/DateFilterDropdown";
import EmpReceivableReqTable from "./EmpReceivableReqTable";

const EmployeeReceivable = () => {
    const { today } = DateTimeNow();
    const [selectedContactId, setSelectedContactId] = useState("All");

    // Default ke 'EmployeeReceivable'
    const [financeType, setFinanceType] = useState("EmployeeReceivable");
    const [notification, setNotification] = useState(null);
    const { contacts = [] } = useContacts();

    const [dateFilter, setDateFilter] = useState({
        preset: "today",
        startDate: today,
        endDate: today,
    });

    const targetTypes = financeType === "Request" ? ["EmployeeReceivable R", "InstallmentReceivable R"] : financeType;

    const { finances, financeGroup, loading, error, mutate } = useFinances({
        contact: "All",
        financeType: targetTypes, // Hook useFinances akan memproses array ini
        start: dateFilter.startDate,
        end: dateFilter.endDate,
    });

    // --- Search & Filter State ---
    const [searchTerm, setSearchTerm] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isPaymentActive, setIsPaymentActive] = useState(false);
    const [modalTitle, setModalTitle] = useState("Add Finance Mutation");
    const [journalToDelete, setJournalToDelete] = useState(null);
    const [status, setStatus] = useState("unpaid");

    const statusOptions = [
        { value: "all", label: "All Status" },
        { value: "paid", label: "Paid" },
        { value: "unpaid", label: "Unpaid" },
    ];

    const { accounts = [] } = useAccounts();

    const filteredFinances = useMemo(() => {
        if (!financeGroup) return [];
        return financeGroup.filter((finance) => {
            const paid = Number(finance.sisa) === 0;
            const unpaid = Number(finance.sisa) > 0;

            if (status === "all") return true;
            if (status === "paid") return paid;
            if (status === "unpaid") return unpaid;
            return false;
        });
    }, [financeGroup, status]);

    const findContact =
        selectedContactId !== "All"
            ? financeGroup?.find((f) => f.contact_id === selectedContactId) || {
                  contact_name: "Tidak Ditemukan",
                  sisa: "-",
              }
            : { contact_name: "All", sisa: "-" };

    const handleDeleteFinance = async (id) => {
        try {
            const response = await axios.delete(`/api/finance/${id}`);
            setNotification(response.data.message);
            mutate();
        } catch (error) {
            setNotification(error.response?.data?.message || "Gagal menghapus data keuangan.");
        }
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setIsPaymentActive(false);
    };

    return (
        <div className="space-y-6">
            <Notification message={notification} onClose={() => setNotification(null)} />

            {/* 3 Tab Utama */}
            <div className="grid sm:grid-cols-3 gap-4">
                {[
                    { id: "EmployeeReceivable", title: "Piutang Karyawan" },
                    { id: "InstallmentReceivable", title: "Piutang Cicilan" },
                    { id: "Request", title: "Pengajuan Pinjaman" }, // Tab gabungan 2 tipe "R"
                ].map((item) => {
                    const isSelected = financeType === item.id;
                    return (
                        <motion.button
                            key={item.id}
                            type="button"
                            whileHover={{ y: -2, transition: { duration: 0.15 } }}
                            whileTap={{ scale: 0.98 }}
                            className={`flex flex-col gap-4 text-left cursor-pointer sm:flex-row sm:items-center sm:justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-xs transition-colors ${
                                isSelected ? "ring-2 ring-indigo-500 border-transparent" : ""
                            }`}
                            onClick={() => {
                                setFinanceType(item.id);
                                setSelectedContactId("All");
                            }}
                        >
                            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{item.title}</h2>
                            <AnimatePresence mode="wait">
                                {isSelected && (
                                    <motion.p
                                        initial={{ opacity: 0, y: -4 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -4 }}
                                        transition={{ duration: 0.15 }}
                                        className="text-xs font-semibold text-slate-500 dark:text-slate-400"
                                    >
                                        Sisa: {formatRupiah(financeGroup?.reduce((acc, f) => acc + Number(f.sisa), 0) || 0)}
                                    </motion.p>
                                )}
                            </AnimatePresence>
                        </motion.button>
                    );
                })}
            </div>

            {/* Filter Bar */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between p-4 rounded-xl bg-white border border-slate-100 dark:bg-slate-900 dark:border-slate-800">
                <div className="flex-1 grid gap-3 sm:grid-cols-3 max-w-3xl">
                    <div className="relative">
                        <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400 dark:text-slate-500">
                            <Search className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Search .."
                            aria-label="Search list"
                            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-4 text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
                        />
                    </div>
                    <div>
                        <Dropdown
                            id="stock-status-filter"
                            label="Stock Status Filter"
                            options={statusOptions}
                            selectedValue={status}
                            onChange={(val) => setStatus(val)}
                            ariaLabel="Filter inventory by status"
                        />
                    </div>
                    <div className="w-full">
                        <DateFilterDropdown
                            selectedPreset={dateFilter.preset}
                            customStartDate={dateFilter.startDate}
                            customEndDate={dateFilter.endDate}
                            onChange={(val) => setDateFilter(val)}
                            label="Transaction Date"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap gap-2.5">
                    {financeType !== "Request" && (
                        <button
                            type="button"
                            onClick={() => {
                                setIsPaymentActive(true);
                                setIsModalOpen(true);
                                setModalTitle(
                                    financeType === "InstallmentReceivable"
                                        ? "Bayar Manual Piutang Cicilan"
                                        : "Bayar Manual Piutang Karyawan",
                                );
                            }}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-500 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-emerald-500 transition-colors cursor-pointer"
                        >
                            <Wallet className="h-4 w-4" />
                            <span>Bayar Manual</span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => {
                            setIsPaymentActive(false);
                            setIsModalOpen(true);
                            setModalTitle("Add Employee Receivable");
                        }}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-500 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500 dark:bg-indigo-600 dark:hover:bg-indigo-500 transition-colors cursor-pointer"
                    >
                        <Plus className="h-4 w-4" />
                        <span>Piutang Karyawan</span>
                    </button>
                </div>
            </div>

            {/* Tables */}
            {financeType !== "Request" && (
                <div className="grid sm:grid-cols-2 gap-4">
                    <PayableTable
                        finances={finances}
                        financeGroup={filteredFinances}
                        selectedContactId={selectedContactId}
                        setSelectedContactId={setSelectedContactId}
                        searchTerm={searchTerm}
                        setIsPaymentActive={setIsPaymentActive}
                        setIsModalOpen={setIsModalOpen}
                        setModalTitle={setModalTitle}
                        financeType={financeType}
                    />
                    <div className="space-y-4">
                        <FinanceMutationHistory
                            finances={finances}
                            findContact={findContact}
                            selectedContactId={selectedContactId}
                            setJournalToDelete={setJournalToDelete}
                            financeType={financeType}
                            onQuickAction={() => {
                                setIsPaymentActive(true);
                                setIsModalOpen(true);
                                setModalTitle(
                                    financeType === "InstallmentReceivable"
                                        ? "Bayar Manual Piutang Cicilan"
                                        : "Bayar Manual Piutang Karyawan",
                                );
                            }}
                        />
                    </div>
                </div>
            )}

            {financeType === "Request" && <EmpReceivableReqTable finances={finances} notification={setNotification} mutate={mutate} />}

            {/* Modal */}
            <Modal isOpen={isModalOpen} onClose={handleCloseModal} title={modalTitle} maxWidth="max-w-xl">
                {isPaymentActive ? (
                    <EmployeeRcvPayment
                        key={`${financeType}-${selectedContactId}`}
                        accounts={accounts}
                        financeGroup={financeGroup}
                        type={financeType}
                        contactId={selectedContactId}
                        notification={setNotification}
                        fetchFinance={mutate}
                        isModalOpen={handleCloseModal}
                        finances={finances}
                    />
                ) : (
                    <ReceivableForm setIsModalOpen={handleCloseModal} mutate={mutate} notification={setNotification} />
                )}
            </Modal>

            <ConfirmDialog
                isOpen={journalToDelete !== null}
                onClose={() => setJournalToDelete(null)}
                onConfirm={() => {
                    if (journalToDelete) {
                        handleDeleteFinance(journalToDelete);
                        setJournalToDelete(null);
                    }
                }}
                title="Hapus Jurnal Hutang/Piutang"
                description="Apakah Anda yakin ingin menghapus entri buku besar ini? Tindakan ini akan memengaruhi laporan pendapatan kumulatif dan bersifat irreversibel."
            />
        </div>
    );
};

export default EmployeeReceivable;
