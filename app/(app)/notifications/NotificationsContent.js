"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
    AlertTriangle,
    Bell,
    Bike,
    Check,
    CheckCheck,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    Info,
    Loader2,
    MailOpen,
    Search,
    Trash2,
    Wallet2,
    X,
} from "lucide-react";
import ConfirmDialog from "@/app/components/ConfirmDialog";
import Notification from "@/app/components/Notification";
import useNotifications from "@/app/hooks/useNotifications";

const getTypeMeta = (type) => {
    switch (type) {
        case "success":
            return {
                Icon: CheckCircle2,
                box: "bg-emerald-50 text-emerald-600 border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
            };
        case "delivery_tasks":
            return {
                Icon: Bike,
                box: "bg-emerald-50 text-emerald-600 border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
            };
        case "receivable_request":
            return {
                Icon: Wallet2,
                box: "bg-indigo-50 text-indigo-600 border-indigo-200/70 dark:bg-indigo-500/15 dark:text-indigo-400 dark:border-indigo-500/30",
            };
        case "receivable_request_rejected":
        case "employee_warnings":
        case "danger":
            return {
                Icon: AlertTriangle,
                box: "bg-rose-50 text-rose-600 border-rose-200/70 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30",
            };
        case "fee_mismatch":
        case "warning":
            return {
                Icon: AlertTriangle,
                box: "bg-amber-50 text-amber-600 border-amber-200/70 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30",
            };
        default:
            return {
                Icon: Info,
                box: "bg-indigo-50 text-indigo-600 border-indigo-200/70 dark:bg-indigo-500/15 dark:text-indigo-400 dark:border-indigo-500/30",
            };
    }
};

const formatFullDateTime = (dateString) => {
    if (!dateString) return "-";
    const d = new Date(dateString);
    return d.toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
};

export default function NotificationsContent() {
    const [filter, setFilter] = useState("all"); // "all" | "unread" | "read"
    const [page, setPage] = useState(1);
    const [searchTerm, setSearchTerm] = useState("");
    const [toastMsg, setToastMsg] = useState("");
    const [busyAction, setBusyAction] = useState(false);
    const [deletingId, setDeletingId] = useState(null);
    const [confirmBulkDelete, setConfirmBulkDelete] = useState(null); // null | "all" | "read"

    const {
        notifications,
        unreadCount,
        totalCount,
        pagination,
        isLoading,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        deleteAllNotifications,
    } = useNotifications({ page, perPage: 15, filter });

    const readCount = Math.max(0, totalCount - unreadCount);

    const filteredList = useMemo(() => {
        if (!searchTerm.trim()) return notifications;
        const q = searchTerm.toLowerCase().trim();
        return notifications.filter((item) => {
            const title = String(item.data?.title || "").toLowerCase();
            const body = String(item.data?.body || item.data?.message || "").toLowerCase();
            return title.includes(q) || body.includes(q);
        });
    }, [notifications, searchTerm]);

    const handleFilterChange = (nextFilter) => {
        setFilter(nextFilter);
        setPage(1);
    };

    const handleMarkAllRead = async () => {
        if (busyAction || unreadCount === 0) return;
        setBusyAction(true);
        try {
            await markAllAsRead();
            setToastMsg("Semua notifikasi ditandai sudah dibaca.");
        } finally {
            setBusyAction(false);
        }
    };

    const handleSingleDelete = async (id) => {
        setDeletingId(id);
        try {
            await deleteNotification(id);
            setToastMsg("Notifikasi dihapus.");
        } finally {
            setDeletingId(null);
        }
    };

    const handleConfirmBulkDelete = async () => {
        if (!confirmBulkDelete) return;
        setBusyAction(true);
        try {
            const onlyRead = confirmBulkDelete === "read";
            await deleteAllNotifications({ onlyRead });
            setPage(1);
            setToastMsg(onlyRead ? "Seluruh notifikasi yang sudah dibaca berhasil dihapus." : "Semua notifikasi berhasil dihapus.");
            setConfirmBulkDelete(null);
        } finally {
            setBusyAction(false);
        }
    };

    const currentPage = pagination?.current_page || 1;
    const lastPage = pagination?.last_page || 1;

    return (
        <div className="max-w-4xl mx-auto space-y-4">
            <Notification message={toastMsg} onClose={() => setToastMsg("")} />

            {/* ── HEADER CONTROLS: FILTER TABS & BULK ACTIONS ── */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {/* Filter Pills */}
                    <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 self-start">
                        {[
                            { id: "all", label: `Semua (${totalCount})` },
                            { id: "unread", label: `Belum Dibaca (${unreadCount})` },
                            { id: "read", label: `Dibaca (${readCount})` },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => handleFilterChange(tab.id)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                    filter === tab.id
                                        ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs"
                                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Bulk Actions: Read All & Delete */}
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            disabled={busyAction || unreadCount === 0}
                            onClick={handleMarkAllRead}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/30 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                            <CheckCheck className="w-3.5 h-3.5" />
                            <span>Tandai Semua Dibaca</span>
                        </button>

                        {readCount > 0 && (
                            <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => setConfirmBulkDelete("read")}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45"
                            >
                                <MailOpen className="w-3.5 h-3.5" />
                                <span>Hapus yg Dibaca</span>
                            </button>
                        )}

                        <button
                            type="button"
                            disabled={busyAction || totalCount === 0}
                            onClick={() => setConfirmBulkDelete("all")}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 dark:text-rose-400 border border-rose-200/70 dark:border-rose-500/30 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus Semua</span>
                        </button>
                    </div>
                </div>

                {/* Search Input */}
                <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Cari judul atau isi notifikasi..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 py-2 pl-9 pr-9 text-xs font-medium text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                    />
                    {searchTerm && (
                        <button
                            type="button"
                            onClick={() => setSearchTerm("")}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* ── LIST NOTIFIKASI ── */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
                {isLoading ? (
                    <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                        <span className="text-xs font-medium">Memuat daftar notifikasi...</span>
                    </div>
                ) : filteredList.length > 0 ? (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        <AnimatePresence initial={false}>
                            {filteredList.map((item) => {
                                const isUnread = !item.read_at;
                                const title = item.data?.title || "Notifikasi";
                                const message = item.data?.body || item.data?.message || "-";
                                const type = item.data?.extra_data?.type || "info";
                                const { Icon, box } = getTypeMeta(type);
                                const isDeleting = deletingId === item.id;

                                return (
                                    <motion.div
                                        key={item.id}
                                        layout
                                        initial={{ opacity: 0, y: 6 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, x: -20 }}
                                        transition={{ duration: 0.15 }}
                                        className={`p-4 sm:p-5 flex items-start gap-3.5 transition-colors ${
                                            isUnread
                                                ? "bg-indigo-50/45 dark:bg-indigo-500/8"
                                                : "bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                                        }`}
                                    >
                                        {/* Category Icon */}
                                        <div className={`p-2.5 rounded-xl border shrink-0 mt-0.5 ${box}`}>
                                            <Icon className="w-4 h-4" />
                                        </div>

                                        {/* Content */}
                                        <div className="flex-1 min-w-0 space-y-1.5">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <h3
                                                        className={`text-xs sm:text-sm truncate ${
                                                            isUnread
                                                                ? "font-bold text-slate-900 dark:text-white"
                                                                : "font-semibold text-slate-700 dark:text-slate-300"
                                                        }`}
                                                    >
                                                        {title}
                                                    </h3>
                                                    {isUnread && (
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white shrink-0">
                                                            Baru
                                                        </span>
                                                    )}
                                                </div>

                                                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 shrink-0">
                                                    <Clock className="w-3 h-3" />
                                                    {formatFullDateTime(item.created_at)}
                                                </span>
                                            </div>

                                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                                {message}
                                            </p>

                                            {/* Per-item Action Buttons */}
                                            <div className="flex items-center gap-2 pt-1">
                                                {isUnread && (
                                                    <button
                                                        type="button"
                                                        onClick={() => markAsRead(item.id)}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 transition-colors cursor-pointer"
                                                    >
                                                        <Check className="w-3 h-3" />
                                                        <span>Tandai Dibaca</span>
                                                    </button>
                                                )}

                                                <button
                                                    type="button"
                                                    disabled={isDeleting}
                                                    onClick={() => handleSingleDelete(item.id)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-500/15 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-rose-600 dark:text-rose-400 transition-colors cursor-pointer disabled:opacity-50"
                                                >
                                                    {isDeleting ? (
                                                        <Loader2 className="w-3 h-3 animate-spin" />
                                                    ) : (
                                                        <Trash2 className="w-3 h-3" />
                                                    )}
                                                    <span>Hapus</span>
                                                </button>
                                            </div>
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </AnimatePresence>
                    </div>
                ) : (
                    <div className="py-20 text-center space-y-2 px-4">
                        <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                            <Bell className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Tidak ada notifikasi</p>
                        <p className="text-xs text-slate-400">
                            {filter === "unread"
                                ? "Semua notifikasi Anda sudah dibaca."
                                : searchTerm
                                  ? "Tidak ada notifikasi yang cocok dengan kata kunci pencarian."
                                  : "Belum ada riwayat notifikasi untuk akun Anda."}
                        </p>
                    </div>
                )}

                {/* ── PAGINATION ── */}
                {lastPage > 1 && (
                    <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between text-xs">
                        <span className="text-slate-500 dark:text-slate-400 font-medium">
                            Halaman <strong className="text-slate-800 dark:text-slate-200">{currentPage}</strong> dari{" "}
                            <strong className="text-slate-800 dark:text-slate-200">{lastPage}</strong>
                        </span>

                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                disabled={currentPage <= 1}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                                <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                            </button>
                            <button
                                type="button"
                                disabled={currentPage >= lastPage}
                                onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                                Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            <ConfirmDialog
                isOpen={confirmBulkDelete !== null}
                onClose={() => !busyAction && setConfirmBulkDelete(null)}
                onConfirm={handleConfirmBulkDelete}
                title={confirmBulkDelete === "read" ? "Hapus Notifikasi yang Sudah Dibaca?" : "Hapus Semua Notifikasi?"}
                description={
                    confirmBulkDelete === "read"
                        ? "Seluruh notifikasi yang sudah pernah dibaca akan dihapus permanen. Notifikasi yang belum dibaca tetap tersimpan."
                        : "Seluruh riwayat notifikasi Anda (baik yang sudah dibaca maupun belum dibaca) akan dihapus permanen."
                }
                confirmLabel={busyAction ? "Menghapus..." : "Ya, Hapus"}
                cancelLabel="Batal"
            />
        </div>
    );
}
