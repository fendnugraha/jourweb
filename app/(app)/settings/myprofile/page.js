"use client";

import { useAuth } from "@/app/utils/auth";
import MainContent from "../../main";
import imageCompression from "browser-image-compression";
import { motion, AnimatePresence } from "motion/react";
import useSWR from "swr";
import { eachDayOfInterval, format, parseISO } from "date-fns";
import idLocale from "date-fns/locale/id";
import {
    Mail,
    ShieldCheck,
    Building2,
    Wallet,
    MapPin,
    Clock,
    ExternalLink,
    Calendar as CalendarIcon,
    BadgeCheck,
    CheckCircle2,
    XCircle,
    Navigation,
    KeyRound,
    ChevronLeft,
    ChevronRight,
    AlertTriangle,
    Camera,
    ClockAlert,
    Star,
    AlarmClockPlus,
    Check,
    Briefcase,
    UserCheck,
    CalendarCheck2,
    Loader2,
    Contact2,
    EyeOff,
    Eye,
    Bed,
    CalendarDays,
} from "lucide-react";
import { calculateWorkDuration, DateTimeNow, formatDateTime, formatRupiah } from "@/app/utils/format";
import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import Modal from "@/app/components/Modal";
import { useUserAttendanceByContactMonthly } from "@/app/hooks/useUserAttendance";
import MobileNavDrawer from "@/app/components/MobileNavDrawer";
import axios from "@/app/utils/axios";
import Notification from "@/app/components/Notification";

export default function MyProfile() {
    const { user, mutate, logout } = useAuth();
    const { today } = DateTimeNow();

    // State untuk Tab (Profil vs Absensi)
    const [activeTab, setActiveTab] = useState("profile"); // 'profile' | 'attendance'

    const [isVisible, setIsVisible] = useState(false);

    // Helper function untuk masking/sensor teks
    const renderMaskedValue = (value) => {
        return isVisible ? value : "••••••••";
    };

    // State Kalender & Modal Absensi
    const [currentDate, setCurrentDate] = useState(new Date(today));
    const [selectedAttendance, setSelectedAttendance] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);

    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const daysInMonth = new Date(year, month + 1, 0, 12).getDate();
    const firstDayOfWeek = new Date(year, month, 1, 12).getDay();

    // Navigasi bulan
    const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1, 12));
    const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1, 12));

    // Fetching Data Absensi
    const { contactMonthly } = useUserAttendanceByContactMonthly({
        contactId: user?.contact_id,
        year,
        month: month + 1,
    });

    const attendanceMap = (contactMonthly?.attendances || []).reduce((acc, curr) => {
        if (curr?.date) {
            const cleanDate = curr.date.slice(0, 10);
            acc[cleanDate] = curr;
        }
        return acc;
    }, {});

    // Destrukturisasi Data User
    const contact = user?.contact;
    const employee = contact?.employee;
    const warehouse = user?.warehouse;
    const warning = employee?.warning_active;

    // Fetching Jadwal Libur pribadi khusus karyawan yang sedang login (tanpa company_event karena event kantor bisa berupa lembur wajib)
    const { data: rawMySchedules = [], isLoading: scheduleLoading } = useSWR(
        employee?.id ? ["/api/employee-schedules", employee.id] : null,
        ([url, empId]) =>
            axios
                .get(url, { params: { employee_id: empId } })
                .then((res) => (Array.isArray(res.data) ? res.data : [])),
        {
            revalidateOnFocus: false,
            fallbackData: [],
        },
    );

    const SCHEDULE_TYPE_CONFIG = {
        weekly_off: {
            label: "Libur",
            fullLabel: "Libur Mingguan",
            priority: 1,
            Icon: Bed,
            dot: "bg-amber-500",
            color: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30",
        },
        leave: {
            label: "Cuti",
            fullLabel: "Cuti / Izin",
            priority: 2,
            Icon: CalendarDays,
            dot: "bg-rose-500",
            color: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30",
        },
    };

    // Map jadwal libur pribadi per tanggal (YYYY-MM-DD -> array of items, utamakan weekly_off)
    const scheduleMap = useMemo(() => {
        const map = {};
        const pushItem = (dateKey, item) => {
            if (!map[dateKey]) map[dateKey] = [];
            map[dateKey].push({ ...item, date: dateKey });
            map[dateKey].sort(
                (a, b) => (SCHEDULE_TYPE_CONFIG[a.type]?.priority ?? 99) - (SCHEDULE_TYPE_CONFIG[b.type]?.priority ?? 99),
            );
        };

        (rawMySchedules || []).forEach((item) => {
            // Utamakan hanya jadwal libur mingguan (dan cuti pribadi yang tidak ditolak), abaikan company_event
            if (!item?.date || item.status === "rejected" || item.type === "company_event") return;
            const startStr = item.date.slice(0, 10);
            const endStr = item.end_date ? item.end_date.slice(0, 10) : null;

            if (endStr && endStr > startStr) {
                try {
                    const days = eachDayOfInterval({
                        start: parseISO(startStr),
                        end: parseISO(endStr),
                    });
                    days.forEach((d) => pushItem(format(d, "yyyy-MM-dd"), item));
                    return;
                } catch {
                    // fallback single date
                }
            }
            pushItem(startStr, item);
        });

        return map;
    }, [rawMySchedules]);

    // Ringkasan jadwal libur bulan ini (untuk kartu di Tab Profil) & bulan aktif kalender (untuk Tab Kalender)
    const currentRealMonthPrefix = today?.slice(0, 7) || format(new Date(), "yyyy-MM");
    const activeCalMonthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;

    const myThisMonthSchedules = useMemo(() => {
        const list = [];
        Object.entries(scheduleMap).forEach(([dateKey, items]) => {
            if (!dateKey.startsWith(currentRealMonthPrefix)) return;
            items.forEach((it) => list.push({ ...it, date: dateKey }));
        });
        return list.sort((a, b) => a.date.localeCompare(b.date));
    }, [scheduleMap, currentRealMonthPrefix]);

    const myActiveCalMonthSchedules = useMemo(() => {
        const list = [];
        Object.entries(scheduleMap).forEach(([dateKey, items]) => {
            if (!dateKey.startsWith(activeCalMonthPrefix)) return;
            items.forEach((it) => list.push({ ...it, date: dateKey }));
        });
        return list.sort((a, b) => a.date.localeCompare(b.date));
    }, [scheduleMap, activeCalMonthPrefix]);

    const nextUpcomingOff = useMemo(() => {
        const todayStr = today?.slice(0, 10) || format(new Date(), "yyyy-MM-dd");
        const futureDates = Object.keys(scheduleMap)
            .filter((d) => d >= todayStr)
            .sort();
        if (futureDates.length === 0) return null;
        const firstDate = futureDates[0];
        return {
            date: firstDate,
            isToday: firstDate === todayStr,
            items: scheduleMap[firstDate],
        };
    }, [scheduleMap, today]);

    const [profileDraft, setProfileDraft] = useState({});
    const [notification, setNotification] = useState(null);

    const userName = profileDraft.userName ?? user?.name ?? "";
    const contactName = profileDraft.contactName ?? contact?.name ?? "";
    const contactEmail = profileDraft.contactEmail ?? user?.email ?? "";
    const contactPhone = profileDraft.contactPhone ?? contact?.phone ?? "";
    const contactAddress = profileDraft.contactAddress ?? contact?.address ?? "";
    const telegramChatId = profileDraft.telegramChatId ?? contact?.telegram_chat_id ?? "";

    const setUserName = (val) => setProfileDraft((prev) => ({ ...prev, userName: val }));
    const setContactName = (val) => setProfileDraft((prev) => ({ ...prev, contactName: val }));
    const setContactEmail = (val) => setProfileDraft((prev) => ({ ...prev, contactEmail: val }));
    const setContactPhone = (val) => setProfileDraft((prev) => ({ ...prev, contactPhone: val }));
    const setContactAddress = (val) => setProfileDraft((prev) => ({ ...prev, contactAddress: val }));
    const setTelegramChatId = (val) => setProfileDraft((prev) => ({ ...prev, telegramChatId: val }));

    const STATUS_CONFIG = {
        Late: {
            label: "Telat",
            Icon: ClockAlert,
            color: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400 border-rose-200/60 dark:border-rose-500/20",
            iconStyle: "w-3 h-3",
        },
        Good: {
            label: "Excellent",
            Icon: Star,
            color: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border-amber-200/60 dark:border-amber-500/20",
            iconStyle: "w-3 h-3 fill-amber-400 text-amber-500",
        },
        Overtime: {
            label: "Overtime",
            Icon: AlarmClockPlus,
            color: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300 border-violet-200/60 dark:border-violet-500/20",
            iconStyle: "w-3 h-3",
        },
        Normal: {
            label: "Normal",
            Icon: Check,
            color: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-500/20",
            iconStyle: "w-3 h-3",
        },
    };

    const formatDateOnly = (dateString) => {
        if (!dateString) return "-";
        return new Date(dateString).toLocaleDateString("id-ID", {
            day: "numeric",
            month: "long",
            year: "numeric",
        });
    };

    const navTabs = [
        { id: "profile", label: "Detail Profil & Penugasan", icon: UserCheck },
        { id: "attendance", label: "Kalender Absensi & Libur", icon: CalendarCheck2 },
    ];

    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef(null);

    const handlePhotoChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file || !user?.contact?.id) return;

        const compressionOptions = {
            maxSizeMB: 1,
            maxWidthOrHeight: 1024,
            useWebWorker: true,
            fileType: "image/jpeg",
        };

        try {
            setUploading(true);

            const compressedFile = await imageCompression(file, compressionOptions);
            const cleanBaseName = (file.name || "profile").replace(/\.[^/.]+$/, "");
            const uploadFileName = `${cleanBaseName}.jpg`;

            const formData = new FormData();
            formData.append("photo", compressedFile, uploadFileName);
            formData.append("photo_only", "1");
            formData.append("_method", "PUT");

            await axios.post(`/api/contacts/${user.contact.id}`, formData);

            if (typeof mutate === "function") await mutate();
            setNotification("Foto profil berhasil diperbarui!");
        } catch (error) {
            console.error("Gagal mengompres/mengunggah foto:", error);
            const validationErr = error.response?.data?.errors
                ? Object.values(error.response.data.errors)?.[0]?.[0]
                : null;
            setNotification(validationErr || error.response?.data?.message || "Gagal memperbarui foto profil.");
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    // State loading untuk tombol
    const [updatingContact, setUpdatingContact] = useState(false);

    const handleUpdateContact = async () => {
        if (!user?.contact?.id) return;
        try {
            setUpdatingContact(true);

            const formData = new FormData();
            formData.append("name", contactName || contact?.name || user?.name || "");
            formData.append("uname", userName || user?.name || "");
            formData.append("email", contactEmail || user?.email || "");
            formData.append("phone", contactPhone ?? "");
            formData.append("telegram_chat_id", telegramChatId ?? "");
            formData.append("address", contactAddress ?? "");

            // Method spoofing agar Laravel membaca FormData
            formData.append("_method", "PUT");

            await axios.post(`/api/contacts/${user.contact.id}`, formData);

            if (typeof mutate === "function") await mutate();
            setProfileDraft({});
            setNotification("Informasi pribadi berhasil diperbarui!");
        } catch (error) {
            console.error("Gagal mengupdate informasi kontak:", error);
            const validationErr = error.response?.data?.errors
                ? Object.values(error.response.data.errors)?.[0]?.[0]
                : null;
            setNotification(validationErr || error.response?.data?.message || "Gagal memperbarui profil.");
        } finally {
            setUpdatingContact(false);
        }
    };

    return (
        <MainContent headerTitle="My Profile">
            {notification && <Notification message={notification} onClose={() => setNotification(null)} />}
            <div className="max-w-6xl mx-auto space-y-6 pb-12 text-slate-800 dark:text-slate-100">
                {/* 1. HEADER PROFILE */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 shadow-xs relative overflow-hidden">
                    {/* Hidden File Input */}
                    <input type="file" ref={fileInputRef} onChange={handlePhotoChange} accept="image/png, image/jpeg, image/webp" className="hidden" />

                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 relative z-10">
                        <div className="flex items-center gap-4">
                            {/* Avatar Container dengan Overlay Kamera */}
                            <div className="relative group shrink-0">
                                {user?.contact?.contact_photo_url ? (
                                    <Image
                                        src={user.contact.contact_photo_url}
                                        alt="Profile"
                                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-slate-100 dark:border-slate-800"
                                        width={80}
                                        height={80}
                                        unoptimized
                                    />
                                ) : (
                                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-linear-to-tr from-indigo-600 to-violet-500 text-white font-bold text-2xl sm:text-3xl flex items-center justify-center shadow-md shadow-indigo-500/20">
                                        {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
                                    </div>
                                )}

                                {/* Overlay Action Button */}
                                <button
                                    type="button"
                                    disabled={uploading || !user?.contact?.id || user?.contact?.id === 1}
                                    onClick={() => fileInputRef.current?.click()}
                                    className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs rounded-2xl flex flex-col items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity duration-200 cursor-pointer disabled:cursor-not-allowed"
                                    title="Ubah Foto Profil"
                                >
                                    {uploading ? (
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                    ) : (
                                        <>
                                            <Camera className="w-5 h-5" />
                                            <span className="text-[10px] font-medium mt-0.5">Ubah</span>
                                        </>
                                    )}
                                </button>

                                {/* Mobile Badge Trigger (Agat mudah ditekan di layar HP tanpa hover) */}
                                <button
                                    type="button"
                                    disabled={uploading || !user?.contact?.id || user?.contact?.id === 1}
                                    onClick={() => fileInputRef.current?.click()}
                                    className="sm:hidden absolute -bottom-1 -right-1 p-1.5 bg-indigo-600 text-white rounded-xl shadow-md cursor-pointer"
                                >
                                    {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                                </button>
                            </div>

                            <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h1 className="text-xl sm:text-2xl font-bold capitalize tracking-tight text-slate-900 dark:text-white">
                                        {user?.contact?.name || user?.name}
                                    </h1>
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-900/40">
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                        {user?.role}
                                    </span>
                                    {user?.is_active === 1 && (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-900/40">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                            Aktif
                                        </span>
                                    )}
                                </div>

                                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-mono">
                                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                                    {user?.email}
                                    {user?.email_verified_at ? (
                                        <BadgeCheck className="w-4 h-4 text-sky-500 inline shrink-0" title="Terverifikasi" />
                                    ) : (
                                        <span className="text-[10px] text-amber-500 font-sans font-medium">(Belum Verifikasi)</span>
                                    )}
                                </p>
                            </div>
                        </div>

                        {/* Card Status Check-in Hari Ini */}
                        <div className="w-full sm:w-auto bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between sm:justify-start gap-4">
                            <div className="text-left">
                                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
                                    Status Absensi Hari Ini
                                </span>
                                <div className="flex items-center gap-1.5 mt-0.5 font-semibold text-xs">
                                    {user?.has_checked_in ? (
                                        <>
                                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                            <span className="text-emerald-600 dark:text-emerald-400">Sudah Check-in</span>
                                        </>
                                    ) : (
                                        <>
                                            <XCircle className="w-4 h-4 text-amber-500" />
                                            <span className="text-amber-600 dark:text-amber-400">Belum Check-in</span>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* 2. ALERT SANSI / WARNING (Jika Ada SP) */}
                {warning && (
                    <div className="bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-2xl p-4 flex items-start gap-3.5 shadow-xs">
                        <div className="p-2 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 shrink-0">
                            <AlertTriangle className="w-5 h-5" />
                        </div>
                        <div className="space-y-1 flex-1 text-xs">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                                <h3 className="font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                                    Sanksi Aktif: {warning.level} ({warning.letter_number})
                                </h3>
                                <span className="font-medium text-rose-600 dark:text-rose-400 bg-rose-100/80 dark:bg-rose-900/50 px-2 py-0.5 rounded">
                                    Berlaku s/d {formatDateOnly(warning.expired_date)}
                                </span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-300 font-medium">
                                Alasan: <span className="italic">{warning.reason}</span>
                            </p>
                        </div>
                    </div>
                )}

                <MobileNavDrawer menuList={navTabs} activeTab={activeTab} setActiveTab={setActiveTab} />

                {/* 4. TAB CONTENT 1: PROFIL & PENUGASAN */}
                <AnimatePresence mode="wait">
                    {activeTab === "profile" && (
                        <motion.div
                            key="profile"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.15 }}
                            className="space-y-6"
                        >
                            <div className="space-y-6">
                                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                    {/* KOLOM KIRI (2-SPAN): DETAIL PEGAWAI & CABANG */}
                                    <div className="lg:col-span-2 space-y-6">
                                        {/* CARD DETAIL PEGAWAI */}
                                        {contact && (
                                            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                                                <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3">
                                                    <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                                                        <Briefcase className="w-4 h-4" />
                                                    </div>
                                                    <div>
                                                        <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">Informasi Pribadi</h2>
                                                        <p className="text-[11px] text-slate-400">Informasi kontak dan user login</p>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                                                    <div>
                                                        <h1 className="text-slate-400 block text-[11px]">
                                                            Alamat Email{" "}
                                                            <span className="font-bold text-emerald-500">
                                                                ({user.email_verified_at ? "Terverifikasi" : "Belum Terverifikasi"})
                                                            </span>
                                                        </h1>
                                                        <input
                                                            type="email"
                                                            value={contactEmail}
                                                            onChange={(e) => setContactEmail(e.target.value)}
                                                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500"
                                                            required
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-slate-400 block text-[11px]">Username</span>
                                                        <input
                                                            type="text"
                                                            value={userName}
                                                            onChange={(e) => setUserName(e.target.value)}
                                                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500"
                                                            required
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-slate-400 block text-[11px]">No. Telepon</span>
                                                        <input
                                                            type="tel"
                                                            value={contactPhone}
                                                            onChange={(e) => setContactPhone(e.target.value)}
                                                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500"
                                                            required
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-slate-400 block text-[11px]">Telegram Chat ID</span>
                                                        <input
                                                            type="text"
                                                            value={telegramChatId}
                                                            onChange={(e) => setTelegramChatId(e.target.value)}
                                                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500"
                                                            required
                                                        />
                                                    </div>
                                                    <div className="sm:col-span-2">
                                                        <span className="text-slate-400 block text-[11px]">Alamat</span>
                                                        <input
                                                            type="text"
                                                            value={contactAddress}
                                                            onChange={(e) => setContactAddress(e.target.value)}
                                                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500"
                                                            required
                                                        />
                                                    </div>
                                                </div>

                                                {/* Action Button dengan Status Loading */}
                                                <div className="flex justify-end pt-2">
                                                    <button
                                                        type="button"
                                                        disabled={updatingContact}
                                                        onClick={handleUpdateContact}
                                                        className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold py-2.5 px-4 rounded-xl transition duration-200 disabled:opacity-50 cursor-pointer"
                                                    >
                                                        {updatingContact ? (
                                                            <>
                                                                <Loader2 className="w-4 h-4 animate-spin" />
                                                                <span>Menyimpan...</span>
                                                            </>
                                                        ) : (
                                                            <span>Simpan Perubahan</span>
                                                        )}
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        {employee && (
                                            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                                                {/* Header Card dengan Tombol Toggle Mata */}
                                                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                                                            <Briefcase className="w-4 h-4" />
                                                        </div>
                                                        <div>
                                                            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">Data Kepegawaian</h2>
                                                            <p className="text-[11px] text-slate-400">Informasi pribadi dan status kerja</p>
                                                        </div>
                                                    </div>

                                                    {/* Tombol Icon Mata */}
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsVisible(!isVisible)}
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                                        title={isVisible ? "Sembunyikan Informasi" : "Tampilkan Informasi"}
                                                    >
                                                        {isVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                                    </button>
                                                </div>

                                                {/* Content Data Kepegawaian */}
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                                                    <div>
                                                        <span className="text-slate-400 block text-[11px]">Tempat, Tgl Lahir</span>
                                                        <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                                                            {renderMaskedValue(`${employee.place_of_birth || "-"}, ${formatDateOnly(employee.birth_date)}`)}
                                                        </p>
                                                    </div>

                                                    <div>
                                                        <span className="text-slate-400 block text-[11px]">Agama</span>
                                                        <p className="font-semibold text-slate-800 dark:text-slate-200 capitalize mt-0.5">
                                                            {renderMaskedValue(employee.religion || "-")}
                                                        </p>
                                                    </div>

                                                    <div>
                                                        <span className="text-slate-400 block text-[11px]">Status Pernikahan</span>
                                                        <p className="font-semibold text-slate-800 dark:text-slate-200 capitalize mt-0.5">
                                                            {renderMaskedValue(employee.marital_status || "-")}
                                                        </p>
                                                    </div>

                                                    <div>
                                                        <span className="text-slate-400 block text-[11px]">Tanggal Bergabung</span>
                                                        <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                                                            {isVisible ? (
                                                                <>
                                                                    {formatDateOnly(employee.hire_date)}{" "}
                                                                    <span className="text-slate-400 font-normal">{`(${calculateWorkDuration(employee.hire_date)})`}</span>
                                                                </>
                                                            ) : (
                                                                "••••••••"
                                                            )}
                                                        </p>
                                                    </div>

                                                    <div>
                                                        <span className="text-slate-400 block text-[11px]">Tipe Pekerjaan</span>
                                                        <p className="font-semibold text-slate-800 dark:text-slate-200 uppercase mt-0.5">
                                                            {isVisible ? (
                                                                <>
                                                                    {employee.employment_type?.replace("_", " ")}{" "}
                                                                    <span className="text-slate-400 font-normal capitalize">
                                                                        {employee.employment_type === "contract" &&
                                                                            "(Berakhir: " + formatDateOnly(employee.contract_end) + ")"}
                                                                    </span>
                                                                </>
                                                            ) : (
                                                                "••••••••"
                                                            )}
                                                        </p>
                                                    </div>

                                                    <div>
                                                        <span className="text-slate-400 block text-[11px]">Gaji Pokok</span>
                                                        <p className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                                                            {renderMaskedValue(formatRupiah(employee.base_salary))}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* CARD CABANG PENUGASAN */}
                                        {warehouse && (
                                            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                                                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                                                            <Building2 className="w-4 h-4" />
                                                        </div>
                                                        <div>
                                                            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">Cabang Penugasan</h2>
                                                            <p className="text-[11px] text-slate-400">Informasi lokasi unit kerja aktif</p>
                                                        </div>
                                                    </div>
                                                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                                        KODE: {warehouse.code}
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                                                    <div>
                                                        <span className="text-slate-400 block text-[11px] mb-1">Nama Outlet / Konter</span>
                                                        <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm">{warehouse.name}</p>
                                                    </div>

                                                    <div>
                                                        <span className="text-slate-400 block text-[11px] mb-1">Jam Operasional & Status</span>
                                                        <div className="flex items-center gap-2 font-medium">
                                                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                                                            <span>Buka Pukul {warehouse.opening_time} WIB</span>
                                                        </div>
                                                    </div>

                                                    <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                                                        <span className="text-slate-400 block text-[11px] mb-1">Alamat Lengkap</span>
                                                        <p className="text-slate-700 dark:text-slate-300 flex items-start gap-1.5 leading-relaxed">
                                                            <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                                                            {warehouse.address}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* KOLOM KANAN (1-SPAN): JADWAL LIBUR, KAS UTAMA & DETAIL AKUN */}
                                    <div className="space-y-6">
                                        {/* CARD JADWAL LIBUR SAYA */}
                                        {employee && (
                                            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                                                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400">
                                                            <Bed className="w-4 h-4" />
                                                        </div>
                                                        <div>
                                                            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                                                                Jadwal Libur Saya
                                                            </h2>
                                                            <p className="text-[10px] text-slate-400 capitalize">
                                                                Bulan {format(new Date(), "MMMM yyyy", { locale: idLocale })}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-500/30">
                                                        {myThisMonthSchedules.length} Hari
                                                    </span>
                                                </div>

                                                {/* Highlight Libur Terdekat */}
                                                {nextUpcomingOff && (
                                                    <div
                                                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                                                            nextUpcomingOff.isToday
                                                                ? "bg-emerald-50/90 dark:bg-emerald-500/12 border-emerald-200 dark:border-emerald-500/30"
                                                                : "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-800"
                                                        }`}
                                                    >
                                                        <div>
                                                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                                                {nextUpcomingOff.isToday ? "Status Hari Ini" : "Libur Terdekat"}
                                                            </span>
                                                            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 capitalize">
                                                                {format(parseISO(nextUpcomingOff.date), "EEEE, dd MMM yyyy", { locale: idLocale })}
                                                            </span>
                                                        </div>
                                                        <span
                                                            className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border shrink-0 ${
                                                                SCHEDULE_TYPE_CONFIG[nextUpcomingOff.items[0]?.type]?.color ||
                                                                SCHEDULE_TYPE_CONFIG.weekly_off.color
                                                            }`}
                                                        >
                                                            {nextUpcomingOff.items[0]?.title ||
                                                                SCHEDULE_TYPE_CONFIG[nextUpcomingOff.items[0]?.type]?.fullLabel ||
                                                                "Libur"}
                                                        </span>
                                                    </div>
                                                )}

                                                {/* Daftar Tanggal Libur Bulan Ini */}
                                                {scheduleLoading ? (
                                                    <div className="py-4 flex items-center justify-center gap-2 text-xs text-slate-400">
                                                        <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                                                        <span>Memuat jadwal libur...</span>
                                                    </div>
                                                ) : myThisMonthSchedules.length > 0 ? (
                                                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                                                        {myThisMonthSchedules.map((item, i) => {
                                                            const cfg = SCHEDULE_TYPE_CONFIG[item.type] || SCHEDULE_TYPE_CONFIG.weekly_off;
                                                            const isPast = item.date < (today?.slice(0, 10) || "");

                                                            return (
                                                                <div
                                                                    key={`${item.id}-${item.date}-${i}`}
                                                                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                                                                        isPast
                                                                            ? "bg-slate-50/60 dark:bg-slate-800/30 border-slate-100 dark:border-slate-800/60 opacity-65"
                                                                            : "bg-white dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-700/60"
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        <span className={`w-2 h-2 rounded-full shrink-0 ${cfg.dot}`} />
                                                                        <span className="font-semibold text-slate-700 dark:text-slate-200 capitalize truncate">
                                                                            {format(parseISO(item.date), "EEE, dd MMM", { locale: idLocale })}
                                                                        </span>
                                                                    </div>
                                                                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${cfg.color}`}>
                                                                        {item.title || cfg.fullLabel}
                                                                    </span>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                ) : (
                                                    <p className="text-xs text-slate-400 italic text-center py-2">
                                                        Belum ada jadwal libur tercatat di bulan ini.
                                                    </p>
                                                )}

                                                <button
                                                    type="button"
                                                    onClick={() => setActiveTab("attendance")}
                                                    className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700/80 text-xs font-semibold text-indigo-600 dark:text-indigo-400 transition-colors cursor-pointer"
                                                >
                                                    Lihat di Kalender Bulanan →
                                                </button>
                                            </div>
                                        )}

                                        {/* CARD KAS UTAMA & LIMIT */}
                                        {(() => {
                                            const empReceivable = parseFloat(user?.contact?.employee_receivables_sum?.total || 0);
                                            const instReceivable = parseFloat(user?.contact?.installment_receivables_sum?.total || 0);
                                            const totalReceivables = empReceivable + instReceivable;

                                            if (totalReceivables <= 0) return null;

                                            return (
                                                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                                                    {/* Card Header */}
                                                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                                                        <div className="flex items-center gap-2.5">
                                                            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                                                                <Wallet className="w-4 h-4" />
                                                            </div>
                                                            <div>
                                                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                                                                    Hutang Piutang
                                                                </h2>
                                                                <p className="text-[10px] text-slate-400">Rincian Piutang Karyawan</p>
                                                            </div>
                                                        </div>
                                                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200/50 dark:border-amber-900/50">
                                                            Aktif
                                                        </span>
                                                    </div>

                                                    {/* Total Balance Highlight */}
                                                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Sisa Piutang</span>
                                                        <span className="text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
                                                            {formatRupiah(totalReceivables)}
                                                        </span>
                                                    </div>

                                                    {/* Itemized Breakdown */}
                                                    <div className="space-y-2 text-xs">
                                                        <div className="flex items-center justify-between py-1">
                                                            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                                                                Piutang Kasbon / Langsung
                                                            </span>
                                                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                                                                {formatRupiah(empReceivable)}
                                                            </span>
                                                        </div>

                                                        <div className="flex items-center justify-between py-1">
                                                            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                                                Piutang Cicilan
                                                            </span>
                                                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                                                                {formatRupiah(instReceivable)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })()}

                                        {/* CARD DETAIL INFORMASI AKUN */}
                                        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-800 pb-2">
                                                Detail Akun Sistem
                                            </h3>

                                            <div className="space-y-3 text-xs">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                                        <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                                                        User ID
                                                    </span>
                                                    <span className="font-mono font-bold text-slate-700 dark:text-slate-300">#{user?.id}</span>
                                                </div>

                                                <div className="flex items-center justify-between">
                                                    <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                                        <Contact2 className="w-3.5 h-3.5 text-slate-400" />
                                                        Contact ID
                                                    </span>
                                                    <span className="font-mono font-bold text-slate-700 dark:text-slate-300">#{user?.contact_id}</span>
                                                </div>

                                                <div className="flex items-center justify-between">
                                                    <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                                        <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
                                                        Terdaftar Sejak
                                                    </span>
                                                    <span className="font-semibold text-slate-700 dark:text-slate-300">{formatDateTime(user?.created_at)}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <button
                                            className="w-full sm:w-auto sm:hidden text-sm px-4 py-2 bg-red-100 hover:bg-red-200 text-red-600 dark:text-red-400 font-medium rounded-xl transition"
                                            onClick={logout}
                                        >
                                            Keluar
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    )}

                    {/* 5. TAB CONTENT 2: KALENDER ABSENSI BULANAN */}
                    {activeTab === "attendance" && (
                        <motion.div
                            key="attendance"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.15 }}
                            className="space-y-6"
                        >
                            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                                    <div className="flex items-center gap-2.5">
                                        <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                                            <CalendarIcon className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h2 className="text-base font-bold text-slate-900 dark:text-white">Kalender Kehadiran & Jadwal Libur</h2>
                                            <p className="text-xs text-slate-400">
                                                Pantau jadwal libur bulanan Anda beserta riwayat presensi & koordinat GPS
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 self-end sm:self-auto">
                                        <button
                                            onClick={prevMonth}
                                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                                        >
                                            <ChevronLeft className="w-4 h-4" />
                                        </button>
                                        <span className="text-xs font-bold font-mono min-w-32 text-center capitalize">
                                            {currentDate.toLocaleDateString("id-ID", {
                                                month: "long",
                                                year: "numeric",
                                            })}
                                        </span>
                                        <button
                                            onClick={nextMonth}
                                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                                        >
                                            <ChevronRight className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>

                                {/* Ringkasan Jadwal Libur pada Bulan Kalender Aktif */}
                                {employee && (
                                    <div className="rounded-xl border border-amber-200/70 dark:border-amber-500/25 bg-amber-50/50 dark:bg-amber-500/8 p-3 space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                                                <Bed className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                                Jadwal Libur Bulan Ini ({myActiveCalMonthSchedules.length} Hari)
                                            </span>
                                        </div>
                                        {myActiveCalMonthSchedules.length > 0 ? (
                                            <div className="flex flex-wrap gap-1.5">
                                                {myActiveCalMonthSchedules.map((sch, i) => {
                                                    const cfg = SCHEDULE_TYPE_CONFIG[sch.type] || SCHEDULE_TYPE_CONFIG.weekly_off;
                                                    return (
                                                        <span
                                                            key={`${sch.id}-${sch.date}-${i}`}
                                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${cfg.color}`}
                                                        >
                                                            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                                                            <span className="capitalize">
                                                                {format(parseISO(sch.date), "EEE, dd MMM", { locale: idLocale })}
                                                            </span>
                                                            <span className="opacity-80">• {sch.title || cfg.fullLabel}</span>
                                                        </span>
                                                    );
                                                })}
                                            </div>
                                        ) : (
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                                                Tidak ada jadwal libur atau cuti tercatat pada bulan ini.
                                            </p>
                                        )}
                                    </div>
                                )}

                                {/* Indikator Legenda */}
                                <div className="flex items-center gap-3.5 text-xs font-medium text-slate-500 pt-1 flex-wrap">
                                    <div className="flex items-center gap-1.5">
                                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                                        <span>Tepat Waktu</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                                        <span>Telat / Cuti</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                                        <span>Excellent / Libur Mingguan</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <span className="w-2.5 h-2.5 rounded-full bg-violet-500" />
                                        <span>Overtime</span>
                                    </div>
                                </div>

                                {/* Matriks Grid Kalender */}
                                <div className="grid grid-cols-7 gap-1.5 sm:gap-2 pt-2">
                                    {["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].map((day, idx) => (
                                        <div key={idx} className="text-center text-[11px] font-semibold text-slate-400 py-1">
                                            {day}
                                        </div>
                                    ))}

                                    {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
                                        <div key={`empty-${idx}`} className="min-h-16 sm:min-h-22 rounded-xl bg-slate-50/40 dark:bg-slate-800/20" />
                                    ))}

                                    {Array.from({ length: daysInMonth }).map((_, idx) => {
                                        const dayNum = idx + 1;
                                        const dateFormatted = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
                                        const attendance = attendanceMap[dateFormatted];
                                        const daySchedules = scheduleMap[dateFormatted] || [];
                                        const primarySchedule = daySchedules[0];

                                        return (
                                            <div
                                                key={dayNum}
                                                onClick={() => {
                                                    if (attendance) {
                                                        setSelectedAttendance(attendance);
                                                        setIsModalOpen(true);
                                                    }
                                                }}
                                                className={`min-h-16 sm:min-h-22 p-1.5 rounded-xl border transition flex flex-col justify-between text-left relative ${
                                                    attendance
                                                        ? "cursor-pointer hover:border-indigo-500 hover:shadow-xs border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80"
                                                        : primarySchedule
                                                          ? "border-amber-200/90 dark:border-amber-500/30 bg-amber-50/30 dark:bg-amber-500/8"
                                                          : "border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-slate-900/40"
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-1">
                                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{dayNum}</span>
                                                    {attendance && (
                                                        <span className="hidden sm:inline font-semibold text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                                            {attendance.time_in?.slice(0, 5)}
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="space-y-1 mt-1">
                                                    {primarySchedule && (() => {
                                                        const schCfg =
                                                            SCHEDULE_TYPE_CONFIG[primarySchedule.type] || SCHEDULE_TYPE_CONFIG.weekly_off;
                                                        const SchIcon = schCfg.Icon;
                                                        return (
                                                            <span
                                                                title={primarySchedule.title || schCfg.fullLabel}
                                                                className={`px-1 sm:px-1.5 py-0.5 rounded text-[9.5px] sm:text-[10px] font-bold flex items-center gap-1 border ${schCfg.color}`}
                                                            >
                                                                <SchIcon className="w-2.5 h-2.5 shrink-0 hidden sm:inline" />
                                                                <span className="truncate">
                                                                    {primarySchedule.type === "company_event"
                                                                        ? primarySchedule.title || schCfg.label
                                                                        : schCfg.label}
                                                                </span>
                                                            </span>
                                                        );
                                                    })()}

                                                    {attendance &&
                                                        (() => {
                                                            const config = STATUS_CONFIG[attendance.approval_status] || STATUS_CONFIG.Normal;
                                                            const { Icon, label, color, iconStyle } = config;

                                                            return (
                                                                <span
                                                                    className={`px-1 sm:px-1.5 py-0.5 rounded text-[9.5px] sm:text-[10px] font-bold flex items-center justify-between border ${color}`}
                                                                >
                                                                    <Icon className={`${iconStyle} hidden sm:inline`} />
                                                                    <span className="truncate">{label}</span>
                                                                </span>
                                                            );
                                                        })()}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
                {/* 6. MODAL DETAIL ABSENSI */}
                <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Detail Kehadiran">
                    <div className="space-y-4">
                        <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3">
                            <Camera className="w-5 h-5 text-indigo-500" />
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                Detail Kehadiran ({formatDateTime(selectedAttendance?.date)})
                            </h3>
                        </div>

                        {selectedAttendance?.photo_url && (
                            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 aspect-video bg-slate-100 dark:bg-slate-800 relative">
                                <Image
                                    src={selectedAttendance?.photo_url}
                                    alt="Bukti Absensi"
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                        e.target.style.display = "none";
                                    }}
                                    width={400}
                                    height={225}
                                    unoptimized
                                />
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-lg">
                                <span className="text-slate-400 block mb-0.5">Jam Masuk</span>
                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200 text-sm">{selectedAttendance?.time_in} WIB</span>
                            </div>

                            <div className="bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-lg">
                                <span className="text-slate-400 block mb-0.5">Status Approval</span>
                                <span className="font-bold text-amber-600 dark:text-amber-400">{selectedAttendance?.approval_status}</span>
                            </div>

                            <div className="col-span-2 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-lg space-y-1">
                                <span className="text-slate-400 block">Koordinat GPS Absen:</span>
                                <a
                                    href={`https://maps.google.com/?q=${selectedAttendance?.latitude},${selectedAttendance?.longitude}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-mono text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:underline font-semibold"
                                >
                                    <Navigation className="w-3.5 h-3.5" />
                                    {selectedAttendance?.latitude}, {selectedAttendance?.longitude}
                                    <ExternalLink className="w-3 h-3 ml-auto" />
                                </a>
                            </div>
                        </div>
                    </div>
                </Modal>
            </div>
        </MainContent>
    );
}
