"use client";
import Dropdown from "@/app/components/Dropdown";
import useEmployee from "@/app/hooks/useEmployee";
import axios from "@/app/utils/axios";
import { DateTimeNow, formatNumber } from "@/app/utils/format";
import { AlertCircle, Calendar, CheckCircle2, FileText, Loader2, Search, Store, Users, Wallet, X } from "lucide-react";
import { useMemo, useState } from "react";

const extractErrorMessage = (error, fallback = "Gagal menyimpan simpanan karyawan.") => {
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

const CreateSaving = ({ accounts = [], notification, mutate, onClose }) => {
    const { today } = DateTimeNow();
    const [formData, setFormData] = useState({
        date_issued: today,
        amount: "",
        debt_id: "",
        description: "",
        type: "Saving",
    });
    const { employees = [], loading: loadingEmployees } = useEmployee();
    const [formError, setFormError] = useState("");
    const [loading, setLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);

    // Hanya karyawan berstatus "active" yang memiliki contact_id valid
    const activeEmployees = useMemo(
        () => (employees || []).filter((emp) => emp.status === "active" && emp.contact_id),
        [employees],
    );

    const visibleEmployees = useMemo(() => {
        if (!searchTerm.trim()) return activeEmployees;
        const term = searchTerm.toLowerCase();
        return activeEmployees.filter(
            (emp) =>
                emp.contact?.name?.toLowerCase().includes(term) ||
                emp.user?.warehouse?.name?.toLowerCase().includes(term),
        );
    }, [activeEmployees, searchTerm]);

    const handleToggleEmpSelect = (contactId) => {
        setSelectedEmployeeIds((prev) =>
            prev.includes(contactId) ? prev.filter((id) => id !== contactId) : [...prev, contactId],
        );
        if (formError) setFormError("");
    };

    const handleSelectAllVisible = () => {
        const visibleIds = visibleEmployees.map((emp) => emp.contact_id);
        setSelectedEmployeeIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
        if (formError) setFormError("");
    };

    const accountOptions = useMemo(
        () => [
            { value: "", label: "-- Pilih Rekening Penerima --" },
            ...accounts
                .filter((account) => account.warehouse_id === 1)
                .map((account) => ({
                    value: account.id,
                    label: account.name,
                })),
        ],
        [accounts],
    );

    const numericAmount = parseFloat(formData.amount) || 0;
    const totalBatchAmount = numericAmount * selectedEmployeeIds.length;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError("");

        if (!formData.debt_id) {
            setFormError("Silakan pilih rekening tujuan simpanan.");
            return;
        }
        if (numericAmount <= 0) {
            setFormError("Nominal simpanan per karyawan harus lebih dari Rp 0.");
            return;
        }
        if (selectedEmployeeIds.length === 0) {
            setFormError("Pilih minimal 1 karyawan aktif terlebih dahulu.");
            return;
        }

        setLoading(true);
        try {
            const response = await axios.post("/api/store-saving-multiple", {
                ...formData,
                description: formData.description.trim() || undefined,
                contact_ids: selectedEmployeeIds,
            });
            notification(response.data?.message || `Simpanan ${selectedEmployeeIds.length} karyawan berhasil dicatat.`);
            await mutate?.();
            setSelectedEmployeeIds([]);
            onClose?.();
        } catch (error) {
            const msg = extractErrorMessage(error);
            setFormError(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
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
                    <label htmlFor="saving-date" className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>Tanggal Setoran</span>
                    </label>
                    <input
                        id="saving-date"
                        type="datetime-local"
                        required
                        value={formData.date_issued}
                        onChange={(e) => setFormData({ ...formData, date_issued: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                    />
                </div>

                {/* Rekening */}
                <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <Wallet className="h-3.5 w-3.5 text-slate-400" />
                        <span>Rekening Penerima</span>
                        <span className="text-rose-500">*</span>
                    </label>
                    <Dropdown
                        id="saving-debt_id"
                        label="Pilih Rekening"
                        options={accountOptions}
                        selectedValue={formData.debt_id}
                        onChange={(val) => {
                            setFormData({ ...formData, debt_id: val });
                            if (formError) setFormError("");
                        }}
                    />
                </div>
            </div>

            {/* Nominal per Karyawan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                    <div className="flex items-center justify-between">
                        <label htmlFor="saving-amount" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            Nominal per Karyawan <span className="text-rose-500">*</span>
                        </label>
                        <div className="flex gap-1">
                            {[50000, 100000].map((preset) => (
                                <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setFormData((prev) => ({ ...prev, amount: String(preset) }))}
                                    className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 cursor-pointer"
                                >
                                    {preset / 1000}rb
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-3 font-mono text-xs font-bold text-slate-400">Rp</span>
                        <input
                            id="saving-amount"
                            type="number"
                            min="1"
                            required
                            value={formData.amount}
                            onChange={(e) => {
                                setFormData({ ...formData, amount: e.target.value });
                                if (formError) setFormError("");
                            }}
                            placeholder="50000"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-2 pl-9 pr-3 text-sm font-bold font-mono text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                        />
                    </div>
                </div>

                <div className="space-y-1">
                    <label htmlFor="saving-note" className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <FileText className="h-3.5 w-3.5 text-slate-400" />
                        <span>Keterangan (Opsional)</span>
                    </label>
                    <input
                        id="saving-note"
                        type="text"
                        maxLength={120}
                        value={formData.description}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        placeholder="Default: Simpanan Wajib Karyawan"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                    />
                </div>
            </div>

            {/* Daftar Karyawan Aktif */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="relative flex-1">
                        <Search className="absolute inset-y-0 left-3 my-auto h-3.5 w-3.5 text-slate-400" />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Cari nama karyawan atau cabang..."
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-1.5 pl-8 pr-7 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20"
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => setSearchTerm("")}
                                className="absolute inset-y-0 right-2.5 my-auto text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                                <X size={12} />
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onClick={handleSelectAllVisible}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                            Pilih Semua Aktif ({visibleEmployees.length})
                        </button>
                        {selectedEmployeeIds.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setSelectedEmployeeIds([])}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-200/70 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                                Reset
                            </button>
                        )}
                    </div>
                </div>

                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
                    {loadingEmployees ? (
                        <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                            <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
                            <span>Memuat data karyawan...</span>
                        </div>
                    ) : visibleEmployees.length > 0 ? (
                        visibleEmployees.map((employee) => {
                            const isChecked = selectedEmployeeIds.includes(employee.contact_id);
                            const branchName = employee.user?.warehouse?.name?.replace(/^konter\s+/i, "");

                            return (
                                <button
                                    type="button"
                                    key={employee.contact_id}
                                    onClick={() => handleToggleEmpSelect(employee.contact_id)}
                                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                                        isChecked
                                            ? "border-indigo-500/70 bg-indigo-50/70 dark:bg-indigo-950/40 dark:border-indigo-500/50 text-indigo-950 dark:text-indigo-100"
                                            : "border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-slate-300"
                                    }`}
                                >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <CheckCircle2
                                            size={16}
                                            className={`shrink-0 ${isChecked ? "text-indigo-600 dark:text-indigo-400" : "text-slate-300 dark:text-slate-600"}`}
                                        />
                                        <span className="font-semibold truncate">{employee.contact?.name}</span>
                                    </div>
                                    {branchName && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 text-[10px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                                            <Store size={10} /> {branchName}
                                        </span>
                                    )}
                                </button>
                            );
                        })
                    ) : (
                        <p className="py-6 text-center text-xs text-slate-400 italic">Tidak ada karyawan aktif yang cocok.</p>
                    )}
                </div>

                {/* Footer Kalkulasi Batch */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                        <Users size={13} className="text-indigo-500" />
                        {selectedEmployeeIds.length} karyawan dipilih
                    </span>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        Total: Rp {formatNumber(totalBatchAmount)}
                    </span>
                </div>
            </div>

            {/* Form Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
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
                    disabled={loading || selectedEmployeeIds.length === 0 || !formData.debt_id || numericAmount <= 0}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-500 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {loading ? (
                        <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Memproses...</span>
                        </>
                    ) : (
                        <span>Simpan Simpanan ({selectedEmployeeIds.length})</span>
                    )}
                </button>
            </div>
        </form>
    );
};

export default CreateSaving;
