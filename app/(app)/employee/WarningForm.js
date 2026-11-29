import Dropdown from "@/app/components/Dropdown";
import TabSwitcher from "@/app/components/TabSwitcher";
import axios from "@/app/utils/axios";
import { formatLongDate } from "@/app/utils/format";
import { AlertCircle, AlertTriangle, Calendar, CheckCircle2, Clock, Edit2, FileWarning, History, Loader2, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import useSWR from "swr";

const getTodayDateStr = () => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const addMonthsToDateStr = (dateStr, months) => {
    if (!dateStr) return "";
    const parts = String(dateStr).slice(0, 10).split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return "";
    const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
    d.setMonth(d.getMonth() + Number(months));
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const LEVEL_STYLES = {
    SP1: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    SP2: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30",
    SP3: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
};

const DURATION_PRESETS = [
    { label: "3 Bln", months: 3 },
    { label: "6 Bln", months: 6 },
];

const WarningForm = ({ isModalOpen, notification, employee, mutate, defaultTab = "form" }) => {
    const todayStr = useMemo(() => getTodayDateStr(), []);
    const [activeTab, setActiveTab] = useState(defaultTab); // "form" | "history"

    // Fetch riwayat peringatan karyawan (fallback langsung dari employee.warnings agar instan)
    const {
        data: warningsData,
        isLoading: warningsLoading,
        mutate: mutateWarnings,
    } = useSWR(
        employee?.id ? [`/api/employee-warnings`, employee.id] : null,
        ([url, empId]) => axios.get(url, { params: { employee_id: empId } }).then((res) => res.data?.data || []),
        {
            fallbackData: employee?.warnings || [],
            revalidateOnFocus: false,
        },
    );

    const warnings = Array.isArray(warningsData) ? warningsData : [];

    const [editingWarning, setEditingWarning] = useState(null);
    const [loading, setLoading] = useState(false);
    const [deletingId, setDeletingId] = useState(null);
    const [formError, setFormError] = useState("");
    const [selectedDuration, setSelectedDuration] = useState(3);

    const [formData, setFormData] = useState(() => ({
        issued_date: todayStr,
        expired_date: addMonthsToDateStr(todayStr, 3),
        employee_id: employee?.id,
        level: "",
        reason: "",
        is_active: true,
    }));

    const resetToCreateMode = () => {
        setEditingWarning(null);
        setFormError("");
        setSelectedDuration(3);
        setFormData({
            issued_date: todayStr,
            expired_date: addMonthsToDateStr(todayStr, 3),
            employee_id: employee?.id,
            level: "",
            reason: "",
            is_active: true,
        });
    };

    const handleStartEdit = (warn) => {
        const issued = warn.issued_date ? String(warn.issued_date).slice(0, 10) : todayStr;
        const expired = warn.expired_date ? String(warn.expired_date).slice(0, 10) : addMonthsToDateStr(issued, 3);
        setEditingWarning(warn);
        setFormError("");
        setSelectedDuration(null);
        setFormData({
            issued_date: issued,
            expired_date: expired,
            employee_id: employee?.id,
            level: warn.level || "SP1",
            reason: warn.reason || "",
            is_active: Boolean(warn.is_active),
        });
        setActiveTab("form");
    };

    const handleApplyDurationPreset = (months) => {
        setSelectedDuration(months);
        const computed = addMonthsToDateStr(formData.issued_date || todayStr, months);
        setFormData((prev) => ({
            ...prev,
            expired_date: computed,
            is_active: computed >= todayStr ? true : prev.is_active,
        }));
    };

    const handleIssuedDateChange = (newIssued) => {
        setFormData((prev) => {
            const nextExpired = selectedDuration
                ? addMonthsToDateStr(newIssued, selectedDuration)
                : prev.expired_date && prev.expired_date < newIssued
                  ? newIssued
                  : prev.expired_date;
            return {
                ...prev,
                issued_date: newIssued,
                expired_date: nextExpired,
            };
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError("");

        if (!formData.level) {
            setFormError("Silakan pilih level Surat Peringatan (SP1 / SP2 / SP3).");
            return;
        }

        if (!formData.expired_date || formData.expired_date < formData.issued_date) {
            setFormError("Tanggal berakhir SP tidak boleh lebih awal dari tanggal terbit.");
            return;
        }

        setLoading(true);
        try {
            if (editingWarning) {
                const response = await axios.put(`/api/employee-warnings/${editingWarning.id}`, {
                    level: formData.level,
                    issued_date: formData.issued_date,
                    expired_date: formData.expired_date,
                    reason: formData.reason,
                    is_active: formData.is_active,
                });
                notification(response.data?.message || "Surat Peringatan berhasil diperbarui.");
                await Promise.all([mutateWarnings(), mutate?.()]);
                resetToCreateMode();
                setActiveTab("history");
            } else {
                const response = await axios.post("/api/employee-warnings", {
                    employee_id: employee?.id,
                    level: formData.level,
                    issued_date: formData.issued_date,
                    expired_date: formData.expired_date,
                    reason: formData.reason,
                });
                notification(response.data?.message || "Surat Peringatan berhasil diterbitkan.");
                await Promise.all([mutateWarnings(), mutate?.()]);
                resetToCreateMode();
                setActiveTab("history");
            }
        } catch (error) {
            const msg =
                error.response?.data?.message ||
                Object.values(error.response?.data?.errors || {})?.[0]?.[0] ||
                "Terjadi kesalahan saat menyimpan Surat Peringatan.";
            notification(msg);
            setFormError(msg);
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteWarning = async (warn) => {
        if (!warn?.id) return;
        if (!confirm(`Yakin ingin menghapus ${warn.level} (${warn.letter_number || "-"}) milik ${employee?.contact?.name || "karyawan ini"}?`)) {
            return;
        }

        try {
            setDeletingId(warn.id);
            const response = await axios.delete(`/api/employee-warnings/${warn.id}`);
            notification(response.data?.message || "Surat Peringatan berhasil dihapus.");
            if (editingWarning?.id === warn.id) {
                resetToCreateMode();
            }
            await Promise.all([mutateWarnings(), mutate?.()]);
        } catch (error) {
            notification(error.response?.data?.message || "Gagal menghapus Surat Peringatan.");
        } finally {
            setDeletingId(null);
        }
    };

    const levelOptions = [
        { value: "", label: "-- Pilih Level SP --" },
        { value: "SP1", label: "Peringatan 1 (SP1)" },
        { value: "SP2", label: "Peringatan 2 (SP2)" },
        { value: "SP3", label: "Peringatan 3 (SP3)" },
    ];

    const tabButtons = [
        {
            value: "form",
            icon: FileWarning,
            label: editingWarning ? `Edit ${editingWarning.level}` : "Form SP",
        },
        {
            value: "history",
            icon: History,
            label: `Riwayat SP (${warnings.length})`,
        },
    ];

    return (
        <TabSwitcher buttonList={tabButtons} activeTab={activeTab} setActiveTab={setActiveTab}>
            {activeTab === "form" ? (
                /* ── 1. TAB FORM TERBITKAN / EDIT SURAT PERINGATAN ── */
                <form
                    onSubmit={handleSubmit}
                    className={`p-4 rounded-2xl border space-y-3.5 transition-colors ${
                        editingWarning
                            ? "bg-amber-50/50 border-amber-200/90 dark:bg-amber-500/8 dark:border-amber-500/30"
                            : "bg-slate-50/70 border-slate-200/80 dark:bg-slate-800/40 dark:border-slate-700/70"
                    }`}
                >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-700/70">
                        <div className="flex items-center gap-2">
                            <FileWarning className={`w-4 h-4 ${editingWarning ? "text-amber-600 dark:text-amber-400" : "text-rose-500"}`} />
                            <div>
                                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                    {editingWarning ? `Edit ${editingWarning.level} (${editingWarning.letter_number})` : "Terbitkan Surat Peringatan Baru"}
                                </h4>
                                <p className="text-[11px] text-slate-400">
                                    {editingWarning ? "Ubah durasi masa berlaku, level, atau alasan SP" : "Atur level, durasi masa berlaku, dan alasan SP"}
                                </p>
                            </div>
                        </div>

                        {editingWarning && (
                            <button
                                type="button"
                                onClick={() => {
                                    resetToCreateMode();
                                    setActiveTab("history");
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                            >
                                <X className="w-3 h-3" /> Batal Edit
                            </button>
                        )}
                    </div>

                {formError && (
                    <div className="p-3 bg-rose-50 text-rose-700 text-xs rounded-xl flex items-center gap-2 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-900/50">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{formError}</span>
                    </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3">
                    {/* Tanggal Terbit */}
                    <div className="space-y-1">
                        <label htmlFor="sp-issued-date" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            Tanggal Terbit
                        </label>
                        <input
                            id="sp-issued-date"
                            type="date"
                            required
                            value={formData.issued_date}
                            onChange={(e) => handleIssuedDateChange(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>

                    {/* Level SP */}
                    <div className="space-y-1">
                        <label id="tx-level-label" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            Level SP
                        </label>
                        <Dropdown
                            id="tx-level"
                            label="Pilih Level SP"
                            options={levelOptions}
                            selectedValue={formData.level}
                            onChange={(val) => setFormData((prev) => ({ ...prev, level: val }))}
                        />
                    </div>
                </div>

                {/* Durasi Masa Berlaku SP & Tanggal Berakhir */}
                <div className="space-y-2 p-3 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/80">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-indigo-500" />
                            <span>Durasi & Masa Berlaku SP</span>
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                            {DURATION_PRESETS.map((preset) => (
                                <button
                                    key={preset.months}
                                    type="button"
                                    onClick={() => handleApplyDurationPreset(preset.months)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                        selectedDuration === preset.months
                                            ? "bg-indigo-600 border-indigo-600 text-white shadow-2xs"
                                            : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                                    }`}
                                >
                                    +{preset.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 items-center pt-1">
                        <div>
                            <label htmlFor="sp-expired-date" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                Berlaku Sampai Tanggal
                            </label>
                            <input
                                id="sp-expired-date"
                                type="date"
                                required
                                min={formData.issued_date}
                                value={formData.expired_date}
                                onChange={(e) => {
                                    setSelectedDuration(null);
                                    const val = e.target.value;
                                    setFormData((prev) => ({
                                        ...prev,
                                        expired_date: val,
                                        is_active: val >= todayStr ? prev.is_active : false,
                                    }));
                                }}
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono font-semibold text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        {editingWarning ? (
                            <div>
                                <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Status SP</span>
                                <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                        type="button"
                                        disabled={formData.expired_date < todayStr}
                                        onClick={() => setFormData((prev) => ({ ...prev, is_active: true }))}
                                        className={`py-1.5 px-2.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer disabled:opacity-40 ${
                                            formData.is_active && formData.expired_date >= todayStr
                                                ? "bg-rose-600 border-rose-600 text-white"
                                                : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500"
                                        }`}
                                    >
                                        SP Aktif
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFormData((prev) => ({ ...prev, is_active: false }))}
                                        className={`py-1.5 px-2.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                                            !formData.is_active || formData.expired_date < todayStr
                                                ? "bg-emerald-600 border-emerald-600 text-white"
                                                : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500"
                                        }`}
                                    >
                                        Selesai / Cabut
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 sm:pt-4">
                                <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                <span>
                                    Berakhir: <strong className="text-slate-700 dark:text-slate-200">{formatLongDate(formData.expired_date) || "-"}</strong>
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Alasan */}
                <div className="space-y-1">
                    <label htmlFor="tx-reason" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Alasan Peringatan
                    </label>
                    <input
                        id="tx-reason"
                        type="text"
                        required
                        value={formData.reason}
                        placeholder="Alasan diberikan surat peringatan..."
                        onChange={(e) => setFormData((prev) => ({ ...prev, reason: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                    />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                    <button
                        type="button"
                        onClick={() => isModalOpen(false)}
                        className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                    >
                        Tutup
                    </button>
                    <button
                        type="submit"
                        disabled={loading}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 ${
                            editingWarning ? "bg-amber-600 hover:bg-amber-500" : "bg-indigo-600 hover:bg-indigo-500"
                        }`}
                    >
                        {loading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : editingWarning ? (
                            <Edit2 className="w-3.5 h-3.5" />
                        ) : (
                            <Plus className="w-3.5 h-3.5" />
                        )}
                        <span>{loading ? "Menyimpan..." : editingWarning ? "Simpan Perubahan SP" : "Terbitkan SP"}</span>
                    </button>
                </div>
                </form>
            ) : (
                /* ── 2. TAB RIWAYAT SURAT PERINGATAN (HISTORY SP) ── */
                <div className="space-y-2.5">
                    {warningsLoading && warnings.length === 0 ? (
                        <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                            <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                            <span>Memuat riwayat peringatan...</span>
                        </div>
                    ) : warnings.length > 0 ? (
                        <div className="space-y-2.5 max-h-104 overflow-y-auto pr-1">
                        {warnings.map((warn) => {
                            const issuedStr = warn.issued_date ? String(warn.issued_date).slice(0, 10) : "-";
                            const expiredStr = warn.expired_date ? String(warn.expired_date).slice(0, 10) : null;
                            const isCurrentlyActive = Boolean(warn.is_active) && (!expiredStr || expiredStr >= todayStr);

                            let remainingDays = null;
                            if (expiredStr) {
                                const end = new Date(`${expiredStr}T12:00:00`);
                                const now = new Date(`${todayStr}T12:00:00`);
                                remainingDays = Math.round((end - now) / (1000 * 60 * 60 * 24));
                            }

                            const isBeingEdited = editingWarning?.id === warn.id;

                            return (
                                <div
                                    key={warn.id}
                                    className={`p-3.5 rounded-2xl border text-xs space-y-2 transition-all ${
                                        isBeingEdited
                                            ? "border-amber-400 bg-amber-50/40 dark:border-amber-500/60 dark:bg-amber-500/10 ring-1 ring-amber-400/30"
                                            : isCurrentlyActive
                                              ? "border-rose-200/80 bg-rose-50/30 dark:border-rose-900/50 dark:bg-rose-950/20"
                                              : "border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900/70"
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span
                                                className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold border ${
                                                    LEVEL_STYLES[warn.level] || LEVEL_STYLES.SP1
                                                }`}
                                            >
                                                {warn.level}
                                            </span>
                                            <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                                {warn.letter_number || "-"}
                                            </span>
                                            {isCurrentlyActive ? (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white">
                                                    <AlertTriangle className="w-2.5 h-2.5" />
                                                    <span>Aktif{remainingDays !== null && remainingDays >= 0 ? ` • ${remainingDays} hr lagi` : ""}</span>
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500" />
                                                    <span>Berakhir</span>
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleStartEdit(warn)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 border border-indigo-200/70 dark:border-indigo-500/30 transition-colors cursor-pointer"
                                                title="Edit Durasi / Detail SP"
                                            >
                                                <Edit2 className="w-3 h-3" />
                                                <span>Edit</span>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={deletingId === warn.id}
                                                onClick={() => handleDeleteWarning(warn)}
                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200/70 dark:border-rose-500/30 transition-colors cursor-pointer disabled:opacity-50"
                                                title="Hapus SP"
                                            >
                                                {deletingId === warn.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                                            </button>
                                        </div>
                                    </div>

                                    <p className="text-slate-700 dark:text-slate-200 font-medium leading-relaxed">{warn.reason || "-"}</p>

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400">
                                        <span className="font-mono">
                                            Terbit: <strong className="text-slate-700 dark:text-slate-300">{formatLongDate(issuedStr)}</strong>
                                            {" → "}
                                            Exp: <strong className="text-slate-700 dark:text-slate-300">{expiredStr ? formatLongDate(expiredStr) : "-"}</strong>
                                        </span>
                                        {warn.issuer?.name && (
                                            <span>
                                                Oleh: <strong className="text-slate-600 dark:text-slate-300">{warn.issuer.name}</strong>
                                            </span>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="py-10 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                        Belum ada riwayat Surat Peringatan (SP) untuk karyawan ini.
                    </div>
                )}
                </div>
            )}
        </TabSwitcher>
    );
};

export default WarningForm;
