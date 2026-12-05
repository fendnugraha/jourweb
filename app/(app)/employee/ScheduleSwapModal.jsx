"use client";

import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import idLocale from "date-fns/locale/id";
import {
    AlertCircle,
    AlertTriangle,
    ArrowLeftRight,
    Check,
    CheckCircle2,
    Clock,
    History,
    Loader2,
    Lock,
    Send,
    ShieldAlert,
    User,
    X,
} from "lucide-react";
import Dropdown from "@/app/components/Dropdown";
import Modal from "@/app/components/Modal";
import TabSwitcher from "@/app/components/TabSwitcher";
import axios from "@/app/utils/axios";

const getTodayStr = () => format(new Date(), "yyyy-MM-dd");

const formatIndoDate = (dateStr) => {
    if (!dateStr) return "-";
    try {
        return format(parseISO(String(dateStr).slice(0, 10)), "EEEE, dd MMM yyyy", { locale: idLocale });
    } catch {
        return dateStr;
    }
};

const SWAP_STATUS_BADGE = {
    pending_peer: {
        label: "Menunggu Konfirmasi Rekan",
        style: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    },
    waiting_admin: {
        label: "Hari-H • Menunggu Admin",
        style: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30",
    },
    approved: {
        label: "Disetujui & Tertukar",
        style: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
    },
    rejected: {
        label: "Ditolak",
        style: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
    },
    cancelled: {
        label: "Dibatalkan",
        style: "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
    },
};

export default function ScheduleSwapModal({
    isOpen,
    onClose,
    defaultTab = "form",
    myEmployeeId,
    myEmployeeName,
    canManageSchedule,
    employeeOptions = [],
    rawSchedules = [],
    swaps = [],
    actionableCount = 0,
    onSuccess,
}) {
    const todayStr = useMemo(() => getTodayStr(), []);
    const [activeTab, setActiveTab] = useState(defaultTab); // "form" | "list"

    const [requesterEmpId, setRequesterEmpId] = useState(myEmployeeId ? Number(myEmployeeId) : "");
    const [requesterScheduleId, setRequesterScheduleId] = useState("");
    const [targetEmpId, setTargetEmpId] = useState("");
    const [targetScheduleId, setTargetScheduleId] = useState("");
    const [reason, setReason] = useState("");

    const [submitting, setSubmitting] = useState(false);
    const [busySwapId, setBusySwapId] = useState(null);
    const [formError, setFormError] = useState("");

    const effectiveRequesterId = canManageSchedule ? Number(requesterEmpId || 0) : Number(myEmployeeId || 0);

    // Kumpulkan pengajuan yang sedang berjalan (pending_peer / waiting_admin)
    const { lockedScheduleIds, busyEmployeeIds, activeOngoingSwap } = useMemo(() => {
        const scheduleSet = new Set();
        const empSet = new Set();
        let currentEmpOngoing = null;

        swaps.forEach((sw) => {
            if (sw.status === "pending_peer" || sw.status === "waiting_admin") {
                if (sw.requester_schedule_id) scheduleSet.add(Number(sw.requester_schedule_id));
                if (sw.target_schedule_id) scheduleSet.add(Number(sw.target_schedule_id));
                if (sw.requester_employee_id) empSet.add(Number(sw.requester_employee_id));
                if (sw.target_employee_id) empSet.add(Number(sw.target_employee_id));

                if (
                    effectiveRequesterId &&
                    !currentEmpOngoing &&
                    (Number(sw.requester_employee_id) === effectiveRequesterId ||
                        Number(sw.target_employee_id) === effectiveRequesterId)
                ) {
                    currentEmpOngoing = sw;
                }
            }
        });

        return {
            lockedScheduleIds: scheduleSet,
            busyEmployeeIds: empSet,
            activeOngoingSwap: currentEmpOngoing,
        };
    }, [swaps, effectiveRequesterId]);

    // Lock seluruh form bila pemohon yang dipilih (atau user karyawan yang login) masih punya proses penukaran berjalan
    const isFormLockedByOngoingSwap = Boolean(activeOngoingSwap);

    // Opsi jadwal libur mingguan milik pemohon (>= hari ini & belum terkunci pengajuan lain)
    const requesterScheduleOptions = useMemo(() => {
        if (!effectiveRequesterId) {
            return [{ value: "", label: "-- Pilih karyawan pemohon dulu --" }];
        }

        const list = rawSchedules
            .filter(
                (s) =>
                    Number(s.employee_id) === effectiveRequesterId &&
                    s.type === "weekly_off" &&
                    s.status === "approved" &&
                    s.date >= todayStr &&
                    !lockedScheduleIds.has(Number(s.id)),
            )
            .sort((a, b) => a.date.localeCompare(b.date));

        if (list.length === 0) {
            return [{ value: "", label: "-- Tidak ada jadwal Libur Mingguan mendatang --" }];
        }

        return [
            { value: "", label: "-- Pilih Tanggal Libur Anda --" },
            ...list.map((s) => ({
                value: Number(s.id),
                label: `${formatIndoDate(s.date)}${s.date === todayStr ? " (HARI INI)" : ""}`,
                date: s.date,
            })),
        ];
    }, [rawSchedules, effectiveRequesterId, todayStr, lockedScheduleIds]);

    // Opsi rekan tujuan (hanya karyawan aktif yang tidak sedang punya proses tukar berjalan)
    const targetEmployeeOptions = useMemo(() => {
        return [
            { value: "", label: "-- Pilih Rekan Karyawan --" },
            ...employeeOptions.filter(
                (opt) => Number(opt.value) !== effectiveRequesterId && !busyEmployeeIds.has(Number(opt.value)),
            ),
        ];
    }, [employeeOptions, effectiveRequesterId, busyEmployeeIds]);

    const selectedReqSchedule = useMemo(
        () => rawSchedules.find((s) => Number(s.id) === Number(requesterScheduleId)) || null,
        [rawSchedules, requesterScheduleId],
    );

    const targetScheduleOptions = useMemo(() => {
        if (!targetEmpId) {
            return [{ value: "", label: "-- Pilih rekan karyawan dulu --" }];
        }

        const list = rawSchedules
            .filter(
                (s) =>
                    Number(s.employee_id) === Number(targetEmpId) &&
                    s.type === "weekly_off" &&
                    s.status === "approved" &&
                    s.date >= todayStr &&
                    (!selectedReqSchedule || s.date !== selectedReqSchedule.date) &&
                    !lockedScheduleIds.has(Number(s.id)),
            )
            .sort((a, b) => a.date.localeCompare(b.date));

        if (list.length === 0) {
            return [{ value: "", label: "-- Rekan belum memiliki jadwal Libur Mingguan tersedia --" }];
        }

        return [
            { value: "", label: "-- Pilih Tanggal Libur Rekan --" },
            ...list.map((s) => ({
                value: Number(s.id),
                label: `${formatIndoDate(s.date)}${s.date === todayStr ? " (HARI INI)" : ""}`,
                date: s.date,
            })),
        ];
    }, [rawSchedules, targetEmpId, todayStr, selectedReqSchedule, lockedScheduleIds]);

    const selectedTargetSchedule = useMemo(
        () => rawSchedules.find((s) => Number(s.id) === Number(targetScheduleId)) || null,
        [rawSchedules, targetScheduleId],
    );

    const isSameDaySelection =
        selectedReqSchedule?.date === todayStr || selectedTargetSchedule?.date === todayStr;

    const handleCreateSwap = async (e) => {
        e.preventDefault();
        if (isFormLockedByOngoingSwap) return;
        setFormError("");

        if (!effectiveRequesterId) {
            setFormError("Akun Anda belum terhubung ke data karyawan aktif.");
            return;
        }
        if (!requesterScheduleId) {
            setFormError("Pilih tanggal libur yang ingin Anda tukar.");
            return;
        }
        if (!targetEmpId) {
            setFormError("Pilih rekan karyawan yang ingin diajak tukar.");
            return;
        }
        if (!targetScheduleId) {
            setFormError("Pilih tanggal libur milik rekan tersebut.");
            return;
        }

        setSubmitting(true);
        try {
            const response = await axios.post("/api/employee-schedule-swaps", {
                ...(canManageSchedule ? { requester_employee_id: effectiveRequesterId } : {}),
                requester_schedule_id: Number(requesterScheduleId),
                target_employee_id: Number(targetEmpId),
                target_schedule_id: Number(targetScheduleId),
                reason: reason.trim() || null,
            });

            setRequesterScheduleId("");
            setTargetScheduleId("");
            setReason("");
            await onSuccess?.(response.data?.message || "Pengajuan tukar libur berhasil dikirim!");
            setActiveTab("list");
        } catch (err) {
            setFormError(
                err.response?.data?.message ||
                    Object.values(err.response?.data?.errors || {})?.[0]?.[0] ||
                    "Gagal mengirim pengajuan tukar libur.",
            );
        } finally {
            setSubmitting(false);
        }
    };

    const handlePeerRespond = async (swapId, action) => {
        setBusySwapId(swapId);
        try {
            const response = await axios.post(`/api/employee-schedule-swaps/${swapId}/respond`, { action });
            await onSuccess?.(response.data?.message || "Status konfirmasi diperbarui.");
        } catch (err) {
            alert(err.response?.data?.message || "Gagal memproses konfirmasi.");
        } finally {
            setBusySwapId(null);
        }
    };

    const handleAdminRespond = async (swapId, action) => {
        setBusySwapId(swapId);
        try {
            const response = await axios.post(`/api/employee-schedule-swaps/${swapId}/admin-respond`, { action });
            await onSuccess?.(response.data?.message || "Keputusan Admin berhasil disimpan.");
        } catch (err) {
            alert(err.response?.data?.message || "Gagal memproses persetujuan Admin.");
        } finally {
            setBusySwapId(null);
        }
    };

    const handleCancelSwap = async (swapId) => {
        if (!confirm("Yakin ingin membatalkan pengajuan tukar libur ini?")) return;
        setBusySwapId(swapId);
        try {
            const response = await axios.post(`/api/employee-schedule-swaps/${swapId}/cancel`);
            await onSuccess?.(response.data?.message || "Pengajuan tukar libur dibatalkan.");
        } catch (err) {
            alert(err.response?.data?.message || "Gagal membatalkan pengajuan.");
        } finally {
            setBusySwapId(null);
        }
    };

    const tabButtons = [
        {
            value: "form",
            icon: ArrowLeftRight,
            label: "Ajukan Tukar",
        },
        {
            value: "list",
            icon: History,
            label: actionableCount > 0 ? `Konfirmasi (${actionableCount})` : `Riwayat (${swaps.length})`,
        },
    ];

    const employeeInfoMap = useMemo(() => {
        const map = new Map();
        employeeOptions.forEach((opt) => {
            map.set(Number(opt.value), opt);
        });
        return map;
    }, [employeeOptions]);

    const requesterOptionsForAdmin = useMemo(
        () => [{ value: "", label: "-- Pilih Karyawan Pemohon --" }, ...employeeOptions],
        [employeeOptions],
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !submitting && onClose()}
            title="Tukar Hari Libur Antar Karyawan"
            maxWidth="max-w-2xl"
            fullscreenOnMobile={false}
        >
            <TabSwitcher buttonList={tabButtons} activeTab={activeTab} setActiveTab={setActiveTab}>
                {activeTab === "form" ? (
                    <form onSubmit={handleCreateSwap} className="space-y-4 text-xs">
                        {/* Banner Lock bila masih ada proses penukaran berjalan */}
                        {isFormLockedByOngoingSwap && (
                            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300/80 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-start gap-2.5">
                                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                    <div>
                                        <p className="font-bold">
                                            Proses Penukaran Sedang Berjalan (#{activeOngoingSwap.id})
                                        </p>
                                        <p className="text-[11px] opacity-90 leading-relaxed">
                                            Form pengajuan baru dinonaktifkan sementara hingga proses penukaran antara{" "}
                                            <strong>{activeOngoingSwap.requester_employee?.contact?.name || "Pemohon"}</strong> &{" "}
                                            <strong>{activeOngoingSwap.target_employee?.contact?.name || "Rekan"}</strong> selesai dikonfirmasi atau dibatalkan.
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab("list")}
                                    className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                                >
                                    Lihat Proses →
                                </button>
                            </div>
                        )}

                        {formError && (
                            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center gap-2 font-medium">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span>{formError}</span>
                            </div>
                        )}

                        {/* Pihak 1: Pemohon & Tanggal Liburnya */}
                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 space-y-3">
                            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                <User className="w-3.5 h-3.5 text-indigo-500" />
                                <span>1. Jadwal Libur Pemohon</span>
                            </div>

                            {canManageSchedule ? (
                                <div className="space-y-1">
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                        Karyawan Pemohon
                                    </label>
                                    <Dropdown
                                        id="swap-requester-emp"
                                        label="Karyawan Pemohon"
                                        options={requesterOptionsForAdmin}
                                        selectedValue={requesterEmpId}
                                        onChange={(val) => {
                                            setRequesterEmpId(val);
                                            setRequesterScheduleId("");
                                            if (Number(val) === Number(targetEmpId)) {
                                                setTargetEmpId("");
                                                setTargetScheduleId("");
                                            }
                                        }}
                                    />
                                </div>
                            ) : (
                                <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                                    <span className="text-slate-400">Pemohon</span>
                                    <span className="font-bold text-slate-800 dark:text-slate-100">
                                        {myEmployeeName || "Akun belum terhubung ke karyawan"}
                                    </span>
                                </div>
                            )}

                            <div className="space-y-1">
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    Pilih Tanggal Libur yang Ingin Ditukar <span className="text-rose-500">*</span>
                                </label>
                                <Dropdown
                                    id="swap-requester-schedule"
                                    label="Tanggal Libur Pemohon"
                                    disabled={isFormLockedByOngoingSwap || submitting}
                                    options={requesterScheduleOptions}
                                    selectedValue={requesterScheduleId}
                                    onChange={(val) => {
                                        setRequesterScheduleId(val);
                                        setTargetScheduleId("");
                                    }}
                                />
                            </div>
                        </div>

                        {/* Pihak 2: Rekan Tujuan & Tanggal Liburnya */}
                        <div className="p-3.5 rounded-2xl bg-indigo-50/40 dark:bg-indigo-500/8 border border-indigo-200/70 dark:border-indigo-500/25 space-y-3">
                            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                                <ArrowLeftRight className="w-3.5 h-3.5" />
                                <span>2. Rekan Tujuan & Tanggal Pengganti</span>
                            </div>

                            <div className="space-y-1">
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    Pilih Rekan Karyawan Aktif <span className="text-rose-500">*</span>
                                </label>
                                <Dropdown
                                    id="swap-target-emp"
                                    label="Rekan Tujuan"
                                    disabled={isFormLockedByOngoingSwap || submitting}
                                    options={targetEmployeeOptions}
                                    selectedValue={targetEmpId}
                                    onChange={(val) => {
                                        setTargetEmpId(val);
                                        setTargetScheduleId("");
                                    }}
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    Pilih Tanggal Libur Milik Rekan <span className="text-rose-500">*</span>
                                </label>
                                <Dropdown
                                    id="swap-target-schedule"
                                    label="Tanggal Libur Rekan"
                                    disabled={isFormLockedByOngoingSwap || submitting}
                                    options={targetScheduleOptions}
                                    selectedValue={targetScheduleId}
                                    onChange={(val) => setTargetScheduleId(val)}
                                />
                            </div>
                        </div>

                        {/* Info Peringatan Aturan Hari-H */}
                        {isSameDaySelection && !isFormLockedByOngoingSwap && (
                            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 flex items-start gap-2.5 leading-relaxed">
                                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                <div>
                                    <p className="font-bold">Pengajuan Tukar di Hari-H Terdeteksi</p>
                                    <p className="text-[11px] opacity-90">
                                        {canManageSchedule
                                            ? "Karena Anda login sebagai Admin, pengajuan Hari-H ini otomatis ditandai disetujui Admin dan akan langsung aktif begitu rekan mengonfirmasi."
                                            : "Sesuai aturan, tukar libur di Hari-H tidak langsung aktif setelah rekan setuju, melainkan wajib disetujui oleh Administrator / Super Admin."}
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* Alasan */}
                        <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                Alasan / Catatan (Opsional)
                            </label>
                            <input
                                type="text"
                                disabled={isFormLockedByOngoingSwap || submitting}
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="Contoh: Ada keperluan keluarga mendadak..."
                                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-400 dark:disabled:bg-slate-800/60"
                            />
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={onClose}
                                className="flex-1 sm:flex-initial justify-center px-4 py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                            >
                                Tutup
                            </button>
                            <button
                                type="submit"
                                disabled={submitting || !effectiveRequesterId || isFormLockedByOngoingSwap}
                                className="flex-2 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-5 py-2.5 sm:py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                                <span>{submitting ? "Mengirim..." : "Ajukan Tukar Libur"}</span>
                            </button>
                        </div>
                    </form>
                ) : (
                    /* ── TAB 2: DAFTAR KONFIRMASI & RIWAYAT TUKAR LIBUR ── */
                    <div className="space-y-2.5 max-h-108 overflow-y-auto pr-1 text-xs">
                        {swaps.length > 0 ? (
                            swaps.map((sw) => {
                                const reqName = sw.requester_employee?.contact?.name || `Karyawan #${sw.requester_employee_id}`;
                                const targetName = sw.target_employee?.contact?.name || `Karyawan #${sw.target_employee_id}`;
                                const reqOpt = employeeInfoMap.get(Number(sw.requester_employee_id));
                                const targetOpt = employeeInfoMap.get(Number(sw.target_employee_id));
                                const statusMeta = SWAP_STATUS_BADGE[sw.status] || SWAP_STATUS_BADGE.pending_peer;
                                const isBusy = busySwapId === sw.id;

                                const isMyIncomingConfirm =
                                    sw.status === "pending_peer" &&
                                    myEmployeeId &&
                                    Number(sw.target_employee_id) === Number(myEmployeeId);

                                const needsAdminDecision = sw.status === "waiting_admin" && canManageSchedule;

                                const canCancel =
                                    (sw.status === "pending_peer" || sw.status === "waiting_admin") &&
                                    ((myEmployeeId && Number(sw.requester_employee_id) === Number(myEmployeeId)) || canManageSchedule);

                                const isSameDay =
                                    String(sw.requester_date).slice(0, 10) === todayStr ||
                                    String(sw.target_date).slice(0, 10) === todayStr;

                                return (
                                    <div
                                        key={sw.id}
                                        className={`p-3.5 rounded-2xl border space-y-2.5 transition-all ${
                                            isMyIncomingConfirm || needsAdminDecision
                                                ? "border-amber-300 bg-amber-50/50 dark:border-amber-500/50 dark:bg-amber-500/10"
                                                : "border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900/70"
                                        }`}
                                    >
                                        {/* Top Row: Status Badge */}
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusMeta.style}`}>
                                                    {statusMeta.label}
                                                </span>
                                                {isSameDay && sw.status !== "approved" && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
                                                        <ShieldAlert className="w-2.5 h-2.5" /> Hari-H
                                                    </span>
                                                )}
                                            </div>
                                            <span className="text-[10px] font-mono text-slate-400">#{sw.id}</span>
                                        </div>

                                        {/* Swap Visual Pair */}
                                        <div className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-center p-2.5 sm:p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                                            <div className="sm:col-span-5">
                                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Pemohon</span>
                                                <p className="font-bold text-slate-800 dark:text-slate-100">{reqName}</p>
                                                {reqOpt?.warehouse_short && (
                                                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                                        {reqOpt.warehouse_short}
                                                        {reqOpt.zone_name ? ` • ${reqOpt.zone_name}` : ""}
                                                    </p>
                                                )}
                                                <p className="text-[11px] font-mono text-amber-600 dark:text-amber-400 mt-0.5">
                                                    {formatIndoDate(sw.requester_date)}
                                                </p>
                                            </div>

                                            <div className="sm:col-span-1 flex items-center justify-center py-0.5 sm:py-0 text-indigo-500">
                                                <span className="p-1 rounded-full bg-indigo-100/70 dark:bg-indigo-500/20">
                                                    <ArrowLeftRight className="w-3.5 h-3.5" />
                                                </span>
                                            </div>

                                            <div className="sm:col-span-5 sm:text-right border-t sm:border-t-0 border-slate-200/60 dark:border-slate-700/60 pt-2 sm:pt-0">
                                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Rekan Tujuan</span>
                                                <p className="font-bold text-slate-800 dark:text-slate-100">{targetName}</p>
                                                {targetOpt?.warehouse_short && (
                                                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                                        {targetOpt.warehouse_short}
                                                        {targetOpt.zone_name ? ` • ${targetOpt.zone_name}` : ""}
                                                    </p>
                                                )}
                                                <p className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 mt-0.5">
                                                    {formatIndoDate(sw.target_date)}
                                                </p>
                                            </div>
                                        </div>

                                        {sw.reason && (
                                            <p className="text-[11px] text-slate-600 dark:text-slate-300 italic">
                                                Alasan: &ldquo;{sw.reason}&rdquo;
                                            </p>
                                        )}

                                        {sw.approver?.name && sw.status === "approved" && (
                                            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
                                                <CheckCircle2 className="w-3 h-3" /> Disetujui Admin: {sw.approver.name}
                                            </p>
                                        )}

                                        {/* Action Buttons */}
                                        {(isMyIncomingConfirm || needsAdminDecision || canCancel) && (
                                            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800">
                                                {/* 1. Konfirmasi Rekan Tujuan */}
                                                {isMyIncomingConfirm && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() => handlePeerRespond(sw.id, "reject")}
                                                            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-rose-50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 font-semibold cursor-pointer disabled:opacity-50"
                                                        >
                                                            <X className="w-3.5 h-3.5" /> Tolak
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() => handlePeerRespond(sw.id, "accept")}
                                                            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3.5 py-2 sm:py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-2xs cursor-pointer disabled:opacity-50"
                                                        >
                                                            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                                            <span>Setujui Tukar</span>
                                                        </button>
                                                    </>
                                                )}

                                                {/* 2. Persetujuan Admin khusus Tukar Hari-H */}
                                                {needsAdminDecision && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() => handleAdminRespond(sw.id, "reject")}
                                                            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-rose-50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 font-semibold cursor-pointer disabled:opacity-50"
                                                        >
                                                            <X className="w-3.5 h-3.5" /> Tolak (Admin)
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() => handleAdminRespond(sw.id, "approve")}
                                                            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3.5 py-2 sm:py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-2xs cursor-pointer disabled:opacity-50"
                                                        >
                                                            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                                            <span>Approve Hari-H</span>
                                                        </button>
                                                    </>
                                                )}

                                                {/* 3. Batalkan oleh Pengaju / Admin */}
                                                {canCancel && !isMyIncomingConfirm && !needsAdminDecision && (
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => handleCancelSwap(sw.id)}
                                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-rose-400 font-semibold cursor-pointer disabled:opacity-50"
                                                    >
                                                        {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Clock className="w-3 h-3" />}
                                                        <span>Batalkan Pengajuan</span>
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })
                        ) : (
                            <div className="py-12 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-slate-400 space-y-1">
                                <ArrowLeftRight className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
                                <p>Belum ada permintaan atau riwayat tukar hari libur.</p>
                            </div>
                        )}
                    </div>
                )}
            </TabSwitcher>
        </Modal>
    );
}
