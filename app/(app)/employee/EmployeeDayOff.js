/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { eachDayOfInterval, endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import idLocale from "date-fns/locale/id";
import Calendar from "@/app/components/Calendar";
import Dropdown from "@/app/components/Dropdown";
import Modal from "@/app/components/Modal";
import Notification from "@/app/components/Notification";
import useEmployee from "@/app/hooks/useEmployee";
import axios from "@/app/utils/axios";
import { useAuth } from "@/app/utils/auth";
import {
    Bed,
    CalendarDays,
    CalendarPlus,
    CheckCircle2,
    FileSpreadsheet,
    Filter,
    Loader2,
    Plus,
    Sparkles,
    Trash2,
    UserCheck,
    X,
} from "lucide-react";

const TYPE_CONFIG = {
    weekly_off: {
        label: "Libur Mingguan",
        dot: "bg-amber-400",
        badge: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30",
        activeCard:
            "border-amber-400 bg-amber-50/80 text-amber-900 ring-2 ring-amber-400/20 dark:border-amber-500/60 dark:bg-amber-500/15 dark:text-amber-200",
        Icon: Bed,
    },
    leave: {
        label: "Cuti",
        dot: "bg-rose-500",
        badge: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30",
        activeCard:
            "border-rose-400 bg-rose-50/80 text-rose-900 ring-2 ring-rose-400/20 dark:border-rose-500/60 dark:bg-rose-500/15 dark:text-rose-200",
        Icon: CalendarDays,
    },
    company_event: {
        label: "Event Perusahaan",
        dot: "bg-indigo-500",
        badge: "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30",
        activeCard:
            "border-indigo-500 bg-indigo-50/80 text-indigo-900 ring-2 ring-indigo-500/20 dark:border-indigo-500/60 dark:bg-indigo-500/15 dark:text-indigo-200",
        Icon: Sparkles,
    },
    holiday: {
        label: "Hari Libur",
        dot: "bg-amber-500",
        badge: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30",
        activeCard: "",
        Icon: CalendarDays,
    },
    attendance: {
        label: "Absensi",
        dot: "bg-emerald-500",
        badge: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30",
        activeCard: "",
        Icon: CheckCircle2,
    },
};

const STATUS_CONFIG = {
    approved: {
        label: "Disetujui",
        style: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-500/25",
    },
    pending: {
        label: "Menunggu",
        style: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 border border-amber-200/60 dark:border-amber-500/25",
    },
    rejected: {
        label: "Ditolak",
        style: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 border border-rose-200/60 dark:border-rose-500/25",
    },
    Hadir: {
        label: "Hadir",
        style: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-500/25",
    },
    Telat: {
        label: "Telat",
        style: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 border border-rose-200/60 dark:border-rose-500/25",
    },
    Alpha: {
        label: "Alpha",
        style: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 border border-rose-200/60 dark:border-rose-500/25",
    },
    Lembur: {
        label: "Lembur",
        style: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300 border border-violet-200/60 dark:border-violet-500/25",
    },
    Good: {
        label: "Good",
        style: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 border border-amber-200/60 dark:border-amber-500/25",
    },
};

const normalizeScheduleItem = (item) => ({
    id: item.id,
    date: item.date,
    end_date: item.end_date || null,
    type: item.type,
    title: item.title,
    name: item.title || TYPE_CONFIG[item.type]?.label || item.type,
    status: item.status,
    employee_id: item.employee_id ? Number(item.employee_id) : null,
    employee_name: item.employee?.contact?.name || item.employee_name || "Nama tidak ditemukan",
});

export default function EmployeeDayOff({ userRole, employees: employeesProp }) {
    const router = useRouter();
    const { user } = useAuth();
    const { employees: fetchedEmployees = [] } = useEmployee();
    const employees = employeesProp?.length ? employeesProp : fetchedEmployees;

    const effectiveRole = userRole || user?.role;
    const canManageSchedule = ["Administrator", "Super Admin"].includes(effectiveRole);

    const [rawSchedules, setRawSchedules] = useState([]);
    const [loading, setLoading] = useState(true);
    const [deletingId, setDeletingId] = useState(null);
    const [selectedDate, setSelectedDate] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [notification, setNotification] = useState("");

    // State Filter Karyawan & Sinkronisasi Bulan Aktif Kalender
    const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
    const [includeCompanyEvents, setIncludeCompanyEvents] = useState(false);
    const [activeMonth, setActiveMonth] = useState(() => new Date());

    // State Modal Form Buat Event / Jadwal Libur
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState("");
    const [dateMode, setDateMode] = useState("range"); // "range" | "multiple"
    const [multiDateInput, setMultiDateInput] = useState("");
    const [formData, setFormData] = useState({
        type: "weekly_off",
        employee_id: "",
        date: format(new Date(), "yyyy-MM-dd"),
        end_date: "",
        dates: [],
        title: "",
        status: "approved",
    });

    const fetchSchedules = useCallback(async () => {
        try {
            setLoading(true);
            const response = await axios.get("/api/employee-schedules");
            const list = Array.isArray(response.data) ? response.data.map(normalizeScheduleItem) : [];
            setRawSchedules(list);
        } catch (err) {
            console.error("Gagal memuat data jadwal:", err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSchedules();
    }, [fetchSchedules]);

    // Opsi karyawan gabungan dari master employees + data jadwal agar selalu lengkap
    const employeeOptions = useMemo(() => {
        const map = new Map();

        (employees || []).forEach((emp) => {
            if (!emp?.id) return;
            const name = emp.contact?.name || emp.name || `Karyawan #${emp.id}`;
            map.set(Number(emp.id), name);
        });

        rawSchedules.forEach((item) => {
            if (item.employee_id && !map.has(Number(item.employee_id)) && item.employee_name !== "Nama tidak ditemukan") {
                map.set(Number(item.employee_id), item.employee_name);
            }
        });

        return Array.from(map.entries())
            .map(([id, name]) => ({ value: id, label: name }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [employees, rawSchedules]);

    const filterEmployeeOptions = useMemo(
        () => [{ value: "", label: "Semua Karyawan" }, ...employeeOptions],
        [employeeOptions],
    );

    const createEmployeeOptions = useMemo(
        () => [{ value: "", label: "-- Pilih Karyawan --" }, ...employeeOptions],
        [employeeOptions],
    );

    const selectedEmployeeOption = useMemo(
        () => employeeOptions.find((opt) => Number(opt.value) === Number(selectedEmployeeId)) || null,
        [employeeOptions, selectedEmployeeId],
    );

    // Filter jadwal & konversi ke struktur { [yyyy-MM-dd]: [...] } untuk Calendar
    const calendarData = useMemo(() => {
        const formatted = {};

        const pushToDate = (dateKey, item) => {
            if (!formatted[dateKey]) {
                formatted[dateKey] = [];
            }
            formatted[dateKey].push({ ...item, date: dateKey });
        };

        rawSchedules.forEach((item) => {
            if (selectedEmployeeId) {
                const isSelectedEmp = Number(item.employee_id) === Number(selectedEmployeeId);
                const isCompanyEvent = item.type === "company_event" && includeCompanyEvents;
                if (!isSelectedEmp && !isCompanyEvent) return;
            }

            if (item.end_date && item.end_date > item.date) {
                try {
                    const days = eachDayOfInterval({
                        start: parseISO(item.date),
                        end: parseISO(item.end_date),
                    });
                    days.forEach((d) => pushToDate(format(d, "yyyy-MM-dd"), item));
                    return;
                } catch {
                    // Fallback ke single date bila format tidak valid
                }
            }

            pushToDate(item.date, item);
        });

        return formatted;
    }, [rawSchedules, selectedEmployeeId, includeCompanyEvents]);

    // Ringkasan tanggal libur karyawan terpilih pada bulan kalender yang sedang dilihat
    const filteredEmployeeSummary = useMemo(() => {
        if (!selectedEmployeeId) return null;

        const mStart = startOfMonth(activeMonth);
        const mEnd = endOfMonth(activeMonth);
        const itemsInMonth = [];

        Object.entries(calendarData).forEach(([dateKey, items]) => {
            try {
                const parsed = parseISO(dateKey);
                if (parsed < mStart || parsed > mEnd) return;

                items.forEach((it) => {
                    if (Number(it.employee_id) === Number(selectedEmployeeId)) {
                        itemsInMonth.push({ ...it, date: dateKey, parsedDate: parsed });
                    }
                });
            } catch {
                // ignore invalid date
            }
        });

        itemsInMonth.sort((a, b) => a.parsedDate - b.parsedDate);

        const weeklyOffCount = itemsInMonth.filter((i) => i.type === "weekly_off").length;
        const leaveCount = itemsInMonth.filter((i) => i.type === "leave").length;

        return {
            monthLabel: format(activeMonth, "MMMM yyyy", { locale: idLocale }),
            total: itemsInMonth.length,
            weeklyOffCount,
            leaveCount,
            items: itemsInMonth,
        };
    }, [selectedEmployeeId, calendarData, activeMonth]);

    const openCreateModal = (prefillDate = null) => {
        if (!canManageSchedule) return;
        const defaultDate = prefillDate || format(new Date(), "yyyy-MM-dd");
        setFormError("");
        setDateMode("range");
        setMultiDateInput(defaultDate);
        setFormData({
            type: "weekly_off",
            employee_id: selectedEmployeeId ? Number(selectedEmployeeId) : "",
            date: defaultDate,
            end_date: "",
            dates: prefillDate ? [prefillDate] : [],
            title: "",
            status: "approved",
        });
        setIsCreateModalOpen(true);
    };

    const handleAddMultiDate = (dateValue) => {
        const target = dateValue || multiDateInput;
        if (!target) return;
        setFormData((prev) => {
            if (prev.dates.includes(target)) return prev;
            const nextDates = [...prev.dates, target].sort();
            return { ...prev, dates: nextDates };
        });
    };

    const handleRemoveMultiDate = (dateToRemove) => {
        setFormData((prev) => ({
            ...prev,
            dates: prev.dates.filter((d) => d !== dateToRemove),
        }));
    };

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        if (!canManageSchedule) return;
        setFormError("");

        const needsEmployee = formData.type === "weekly_off" || formData.type === "leave";
        if (needsEmployee && !formData.employee_id) {
            setFormError("Silakan pilih karyawan terlebih dahulu.");
            return;
        }

        if (formData.type === "company_event" && !formData.title.trim()) {
            setFormError("Nama / keterangan Event Perusahaan wajib diisi.");
            return;
        }

        if (dateMode === "multiple" && formData.dates.length === 0) {
            setFormError("Tambahkan minimal 1 tanggal pada daftar tanggal libur.");
            return;
        }

        if (dateMode === "range" && !formData.date) {
            setFormError("Tanggal wajib diisi.");
            return;
        }

        if (dateMode === "range" && formData.end_date && formData.end_date < formData.date) {
            setFormError("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.");
            return;
        }

        const payload = {
            type: formData.type,
            employee_id: needsEmployee ? Number(formData.employee_id) : null,
            title: formData.title.trim() || null,
            status: formData.status,
            ...(dateMode === "multiple"
                ? { dates: formData.dates }
                : {
                      date: formData.date,
                      end_date: formData.end_date || null,
                  }),
        };

        try {
            setSaving(true);
            const response = await axios.post("/api/employee-schedules", payload);
            const savedItemsRaw = Array.isArray(response.data?.data)
                ? response.data.data
                : response.data?.id
                  ? [response.data]
                  : [];

            if (savedItemsRaw.length > 0) {
                const normalizedSaved = savedItemsRaw.map((item) => {
                    const normalized = normalizeScheduleItem(item);
                    if (normalized.employee_id && normalized.employee_name === "Nama tidak ditemukan") {
                        const opt = employeeOptions.find((o) => Number(o.value) === Number(normalized.employee_id));
                        if (opt) normalized.employee_name = opt.label;
                    }
                    return normalized;
                });

                setRawSchedules((prev) => {
                    const updatedIds = new Set(normalizedSaved.map((s) => s.id));
                    const filteredPrev = prev.filter((p) => !updatedIds.has(p.id));
                    return [...filteredPrev, ...normalizedSaved];
                });

                // Sinkronkan modal detail tanggal jika sedang terbuka pada tanggal yang sama
                if (selectedDate?.date) {
                    const matchingForSelectedDate = normalizedSaved.filter((s) => s.date === selectedDate.date);
                    if (matchingForSelectedDate.length > 0) {
                        setSelectedDate((prev) => {
                            if (!prev) return prev;
                            const existingList = Array.isArray(prev.data) ? prev.data : prev.data ? [prev.data] : [];
                            const updatedIds = new Set(matchingForSelectedDate.map((s) => s.id));
                            return {
                                ...prev,
                                data: [...existingList.filter((x) => !updatedIds.has(x.id)), ...matchingForSelectedDate],
                            };
                        });
                    }
                }
            } else {
                await fetchSchedules();
            }

            setNotification(response.data?.message || "Jadwal/event berhasil disimpan.");
            setIsCreateModalOpen(false);
        } catch (err) {
            const apiMsg =
                err.response?.data?.message ||
                Object.values(err.response?.data?.errors || {})?.[0]?.[0] ||
                "Gagal menyimpan jadwal/event.";
            setFormError(apiMsg);
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteSchedule = async (item, dateKey) => {
        if (!canManageSchedule || !item?.id) return;

        const targetDate = dateKey || item.date || selectedDate?.date;
        const label =
            item.type === "company_event"
                ? item.title || item.name
                : `${item.employee_name || ""} (${item.title || item.name || item.type})`.trim();

        if (!confirm(`Yakin ingin menghapus jadwal/event "${label}" pada tanggal ${targetDate}?`)) {
            return;
        }

        try {
            setDeletingId(item.id);
            await axios.delete(`/api/employee-schedules/${item.id}`);

            setRawSchedules((prev) => prev.filter((ev) => ev.id !== item.id));

            setSelectedDate((prev) => {
                if (!prev || prev.date !== targetDate) return prev;
                const currentList = Array.isArray(prev.data) ? prev.data : prev.data ? [prev.data] : [];
                const remaining = currentList.filter((ev) => ev.id !== item.id);
                return { ...prev, data: remaining };
            });

            setNotification("Jadwal/event berhasil dihapus.");
        } catch (err) {
            console.error("Gagal menghapus jadwal:", err);
            alert(err.response?.data?.message || "Gagal menghapus jadwal/event.");
        } finally {
            setDeletingId(null);
        }
    };

    const handleDateClick = (dateString, dataOnThisDate) => {
        setSelectedDate({ date: dateString, data: dataOnThisDate });
        setIsModalOpen(true);
    };

    // Pastikan data aman berupa array untuk modal detail
    const itemsList = Array.isArray(selectedDate?.data) ? selectedDate.data : selectedDate?.data ? [selectedDate.data] : [];

    return (
        <div className="p-4 sm:p-6 space-y-4">
            <Notification message={notification} onClose={() => setNotification("")} />

            {/* ── Baris Atas: Legend & Tombol Aksi Admin ── */}
            <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
                <div className="flex flex-wrap gap-1.5">
                    {Object.entries(TYPE_CONFIG)
                        .filter(([key]) => !["attendance", "holiday"].includes(key))
                        .map(([key, cfg]) => (
                            <span
                                key={key}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-400 shadow-xs"
                            >
                                <span className={`w-2 h-2 rounded-full shrink-0 ${cfg.dot}`} />
                                {cfg.label}
                            </span>
                        ))}
                </div>

                {canManageSchedule && (
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => openCreateModal()}
                            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-xs shadow-indigo-600/20 transition-all cursor-pointer"
                        >
                            <CalendarPlus size={14} /> Buat Event / Libur
                        </button>
                        <button
                            type="button"
                            onClick={() => router.push("/employee/employee-schedules-import")}
                            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-xs shadow-emerald-600/20 transition-all cursor-pointer"
                        >
                            <FileSpreadsheet size={14} /> Import Excel
                        </button>
                    </div>
                )}
            </div>

            {/* ── Filter Karyawan Bar ── */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 sm:p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-1 max-w-md">
                    <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                        <Filter size={15} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <Dropdown
                            id="filter-employee-schedule"
                            label="Filter Karyawan"
                            options={filterEmployeeOptions}
                            selectedValue={selectedEmployeeId}
                            onChange={(val) => setSelectedEmployeeId(val)}
                        />
                    </div>
                </div>

                {selectedEmployeeId ? (
                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={includeCompanyEvents}
                                onChange={(e) => setIncludeCompanyEvents(e.target.checked)}
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <span>Tampilkan Event Perusahaan</span>
                        </label>

                        <button
                            type="button"
                            onClick={() => setSelectedEmployeeId("")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        >
                            <X size={13} /> Reset Filter
                        </button>
                    </div>
                ) : (
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 sm:text-right">
                        Menampilkan seluruh jadwal karyawan & event perusahaan
                    </p>
                )}
            </div>

            {/* ── Ringkasan Hari Libur Karyawan Terpilih (Bulan Aktif) ── */}
            {selectedEmployeeOption && filteredEmployeeSummary && (
                <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/8 p-3.5 sm:p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <span className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs shrink-0">
                                <UserCheck size={15} />
                            </span>
                            <div>
                                <h3 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                                    Jadwal Libur {selectedEmployeeOption.label} —{" "}
                                    <span className="capitalize text-indigo-600 dark:text-indigo-400">
                                        {filteredEmployeeSummary.monthLabel}
                                    </span>
                                </h3>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Total <span className="font-bold text-slate-700 dark:text-slate-200">{filteredEmployeeSummary.total} hari</span>
                                    {" "}({filteredEmployeeSummary.weeklyOffCount} Libur Mingguan, {filteredEmployeeSummary.leaveCount} Cuti)
                                </p>
                            </div>
                        </div>

                        {canManageSchedule && (
                            <button
                                type="button"
                                onClick={() => openCreateModal(format(activeMonth, "yyyy-MM-dd"))}
                                className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                                <Plus size={13} /> Tambah Libur {selectedEmployeeOption.label}
                            </button>
                        )}
                    </div>

                    {filteredEmployeeSummary.items.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {filteredEmployeeSummary.items.map((item, idx) => {
                                const cfg = TYPE_CONFIG[item.type] || TYPE_CONFIG.weekly_off;
                                return (
                                    <button
                                        key={`${item.id}-${item.date}-${idx}`}
                                        type="button"
                                        onClick={() => handleDateClick(item.date, calendarData[item.date] || [item])}
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-transform hover:scale-[1.02] cursor-pointer ${cfg.badge}`}
                                    >
                                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} />
                                        <span className="font-bold capitalize">
                                            {format(item.parsedDate, "EEE, dd MMM", { locale: idLocale })}
                                        </span>
                                        <span className="opacity-80">• {item.title || cfg.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                            Belum ada jadwal libur atau cuti tercatat untuk {selectedEmployeeOption.label} pada bulan {filteredEmployeeSummary.monthLabel}.
                        </p>
                    )}
                </div>
            )}

            {/* ── Kalender ── */}
            {loading ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl py-24 flex flex-col items-center justify-center gap-2 text-slate-400 shadow-xs">
                    <Loader2 size={22} className="animate-spin text-emerald-500" />
                    <span className="text-xs">Memuat kalender...</span>
                </div>
            ) : (
                <Calendar
                    data={calendarData}
                    maxWidth="max-w-full"
                    className="rounded-2xl"
                    onDateClick={handleDateClick}
                    onDeleteEvent={canManageSchedule ? handleDeleteSchedule : undefined}
                    onMonthChange={setActiveMonth}
                    userRole={effectiveRole}
                    deletingId={deletingId}
                />
            )}

            {/* ── Modal Detail Tanggal (Support Multi-Item) ── */}
            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Detail Tanggal" maxWidth="max-w-md">
                {selectedDate && (
                    <div className="space-y-4 text-xs">
                        {/* Tanggal pill + aksi tambah cepat */}
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Tanggal</span>
                                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{selectedDate.date}</span>
                            </div>

                            {canManageSchedule && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsModalOpen(false);
                                        openCreateModal(selectedDate.date);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/30 text-[11px] font-semibold transition-colors cursor-pointer"
                                >
                                    <Plus size={12} /> Tambah di Tanggal Ini
                                </button>
                            )}
                        </div>

                        {/* List Event/Jadwal di Tanggal Tersebut */}
                        {itemsList.length > 0 ? (
                            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                                {itemsList.map((item, idx) => {
                                    const typeConfig = item.type ? TYPE_CONFIG[item.type] : null;
                                    const statusConfig = item.status ? STATUS_CONFIG[item.status] : null;

                                    return (
                                        <div
                                            key={item.id ?? idx}
                                            className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 space-y-2"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex flex-wrap gap-1.5 items-center">
                                                    {typeConfig ? (
                                                        <span
                                                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[10px] font-semibold ${typeConfig.badge}`}
                                                        >
                                                            <span className={`w-1.5 h-1.5 rounded-full ${typeConfig.dot}`} />
                                                            {typeConfig.label}
                                                        </span>
                                                    ) : (
                                                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-slate-100 text-slate-500">
                                                            Hari Normal
                                                        </span>
                                                    )}
                                                    {statusConfig && (
                                                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold ${statusConfig.style}`}>
                                                            {statusConfig.label}
                                                        </span>
                                                    )}
                                                </div>

                                                {canManageSchedule && item.id && (
                                                    <button
                                                        type="button"
                                                        disabled={deletingId === item.id}
                                                        onClick={() => handleDeleteSchedule(item, selectedDate.date)}
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200/70 dark:border-rose-500/30 transition-colors cursor-pointer disabled:opacity-50"
                                                        title="Hapus Jadwal/Event"
                                                    >
                                                        {deletingId === item.id ? (
                                                            <Loader2 size={11} className="animate-spin" />
                                                        ) : (
                                                            <Trash2 size={11} />
                                                        )}
                                                        <span>Hapus</span>
                                                    </button>
                                                )}
                                            </div>

                                            <div className="space-y-1">
                                                {item.name && (
                                                    <div>
                                                        <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">Keterangan</span>
                                                        <span className="text-slate-700 dark:text-slate-200 font-medium">{item.name}</span>
                                                    </div>
                                                )}
                                                {item.employee_id && (
                                                    <div>
                                                        <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">Karyawan</span>
                                                        <span className="font-mono text-slate-700 dark:text-slate-200 font-medium">{item.employee_name}</span>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <p className="text-slate-400 italic text-center py-4">Tidak ada catatan khusus pada tanggal ini.</p>
                        )}
                    </div>
                )}
            </Modal>

            {/* ── Modal Form Buat Event / Jadwal Libur ── */}
            <Modal
                isOpen={canManageSchedule && isCreateModalOpen}
                onClose={() => !saving && setIsCreateModalOpen(false)}
                title="Buat Event / Jadwal Libur"
                maxWidth="max-w-lg"
                fullscreenOnMobile={false}
            >
                <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs">
                    {formError && (
                        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 font-medium">
                            {formError}
                        </div>
                    )}

                    {/* 1. Pilih Tipe Jadwal / Event */}
                    <div className="space-y-1.5">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Jenis Jadwal / Event
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                            {["weekly_off", "leave", "company_event"].map((typeKey) => {
                                const cfg = TYPE_CONFIG[typeKey];
                                const IconComp = cfg.Icon;
                                const isSelected = formData.type === typeKey;

                                return (
                                    <button
                                        key={typeKey}
                                        type="button"
                                        onClick={() => setFormData((prev) => ({ ...prev, type: typeKey }))}
                                        className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border text-center font-semibold transition-all cursor-pointer ${
                                            isSelected
                                                ? cfg.activeCard
                                                : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                                        }`}
                                    >
                                        <IconComp size={16} />
                                        <span className="text-[11px] leading-tight">{cfg.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* 2. Pilih Karyawan (Hanya untuk Libur Mingguan / Cuti) */}
                    {formData.type !== "company_event" && (
                        <div className="space-y-1.5">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Karyawan <span className="text-rose-500">*</span>
                            </label>
                            <Dropdown
                                id="create-schedule-employee"
                                label="Pilih Karyawan"
                                options={createEmployeeOptions}
                                selectedValue={formData.employee_id}
                                onChange={(val) => setFormData((prev) => ({ ...prev, employee_id: val }))}
                            />
                        </div>
                    )}

                    {/* 3. Pengaturan Tanggal (1 / Rentang Tanggal vs Pilih Banyak Tanggal) */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Tanggal <span className="text-rose-500">*</span>
                            </label>
                            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                                <button
                                    type="button"
                                    onClick={() => setDateMode("range")}
                                    className={`px-2.5 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                                        dateMode === "range"
                                            ? "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xs"
                                            : "text-slate-500 dark:text-slate-400"
                                    }`}
                                >
                                    1 / Rentang Tanggal
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setDateMode("multiple");
                                        if (formData.dates.length === 0 && formData.date) {
                                            setFormData((prev) => ({ ...prev, dates: [prev.date] }));
                                        }
                                    }}
                                    className={`px-2.5 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                                        dateMode === "multiple"
                                            ? "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xs"
                                            : "text-slate-500 dark:text-slate-400"
                                    }`}
                                >
                                    Pilih Banyak Tanggal
                                </button>
                            </div>
                        </div>

                        {dateMode === "range" ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Dari Tanggal</span>
                                    <input
                                        type="date"
                                        required
                                        value={formData.date}
                                        onChange={(e) => setFormData((prev) => ({ ...prev, date: e.target.value }))}
                                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                                        Sampai Tanggal <span className="text-slate-400">(Opsional)</span>
                                    </span>
                                    <input
                                        type="date"
                                        min={formData.date}
                                        value={formData.end_date}
                                        onChange={(e) => setFormData((prev) => ({ ...prev, end_date: e.target.value }))}
                                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3">
                                <div className="flex items-center gap-2">
                                    <input
                                        type="date"
                                        value={multiDateInput}
                                        onChange={(e) => setMultiDateInput(e.target.value)}
                                        className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => handleAddMultiDate(multiDateInput)}
                                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-colors cursor-pointer shrink-0"
                                    >
                                        <Plus size={14} /> Tambah
                                    </button>
                                </div>

                                {formData.dates.length > 0 ? (
                                    <div className="flex flex-wrap gap-1.5">
                                        {formData.dates.map((d) => (
                                            <span
                                                key={d}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                                            >
                                                <span>
                                                    {(() => {
                                                        try {
                                                            return format(parseISO(d), "EEE, dd MMM yyyy", { locale: idLocale });
                                                        } catch {
                                                            return d;
                                                        }
                                                    })()}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveMultiDate(d)}
                                                    className="text-slate-400 hover:text-rose-500 cursor-pointer"
                                                >
                                                    <X size={12} />
                                                </button>
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-[11px] text-slate-400 italic">
                                        Pilih tanggal lalu tekan Tambah (cocok untuk input jadwal libur mingguan 1 bulan sekaligus).
                                    </p>
                                )}
                            </div>
                        )}
                    </div>

                    {/* 4. Keterangan / Nama Event */}
                    <div className="space-y-1.5">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Keterangan / Nama Event {formData.type === "company_event" && <span className="text-rose-500">*</span>}
                        </label>
                        <input
                            type="text"
                            required={formData.type === "company_event"}
                            placeholder={
                                formData.type === "company_event"
                                    ? "Contoh: Lembur Wajib / Event Toko / Rapat..."
                                    : formData.type === "leave"
                                      ? "Contoh: Cuti Acara Keluarga / Sakit (opsional)..."
                                      : "Kosongkan untuk default 'Libur Mingguan'..."
                            }
                            value={formData.title}
                            onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>

                    {/* 5. Status Persetujuan */}
                    {formData.type !== "company_event" && (
                        <div className="space-y-1.5">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Status
                            </label>
                            <div className="grid grid-cols-3 gap-2">
                                {["approved", "pending", "rejected"].map((st) => (
                                    <button
                                        key={st}
                                        type="button"
                                        onClick={() => setFormData((prev) => ({ ...prev, status: st }))}
                                        className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                                            formData.status === st
                                                ? STATUS_CONFIG[st].style
                                                : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400"
                                        }`}
                                    >
                                        {STATUS_CONFIG[st].label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => setIsCreateModalOpen(false)}
                            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold transition-colors cursor-pointer"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-xs shadow-indigo-600/20 transition-colors cursor-pointer disabled:opacity-60"
                        >
                            {saving && <Loader2 size={14} className="animate-spin" />}
                            <span>{saving ? "Menyimpan..." : "Simpan Jadwal"}</span>
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
