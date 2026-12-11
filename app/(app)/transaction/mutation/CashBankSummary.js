"use client";

import Dropdown from "@/app/components/Dropdown";
import { formatNumber, formatRupiah } from "@/app/utils/format";
import {
    ArrowDownLeft,
    ArrowLeftRight,
    ArrowUpRight,
    CheckCircle2,
    Coins,
    Landmark,
    Loader2,
    Wallet,
} from "lucide-react";
import React, { useCallback, useMemo, useState } from "react";
import MutationHistoryLog from "./MutationHistoryLog";

const accountBadgeConfig = {
    1: { bg: "bg-amber-50 dark:bg-amber-950/40", text: "text-amber-600 dark:text-amber-400", Icon: Wallet },
    2: { bg: "bg-indigo-50 dark:bg-indigo-950/40", text: "text-indigo-600 dark:text-indigo-400", Icon: Landmark },
};

const cleanBranchName = (warehouse) => {
    if (!warehouse) return "";
    if (warehouse.code === "HQT" || Number(warehouse.id) === 1) return "Pusat";
    return String(warehouse.name || warehouse.code || "")
        .replace(/^konter\s+/i, "")
        .trim();
};

const AccountBadge = ({ accountId }) => {
    const config = accountBadgeConfig[Number(accountId)] ?? {
        bg: "bg-slate-100 dark:bg-slate-800",
        text: "text-slate-500 dark:text-slate-400",
        Icon: Coins,
    };
    return (
        <div className={`p-2 rounded-xl shrink-0 ${config.bg} ${config.text}`}>
            <config.Icon className="w-4 h-4" />
        </div>
    );
};

const SummaryCard = ({ title, count, balance, inflow, outflow, percentage, accentColor, Icon }) => {
    const colorMap = {
        amber: {
            iconBg: "bg-amber-50 dark:bg-amber-950/40",
            iconText: "text-amber-600 dark:text-amber-400",
            badge: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400",
            bar: "bg-amber-500",
        },
        indigo: {
            iconBg: "bg-indigo-50 dark:bg-indigo-950/40",
            iconText: "text-indigo-600 dark:text-indigo-400",
            badge: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400",
            bar: "bg-indigo-500",
        },
    };
    const c = colorMap[accentColor];

    return (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`p-2 rounded-xl shrink-0 ${c.iconBg} ${c.iconText}`}>
                        <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider truncate">{title}</h4>
                            <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-extrabold font-mono shrink-0 ${c.badge}`}>
                                {percentage}%
                            </span>
                        </div>
                        <p className="text-[10px] text-slate-400 font-medium">{count} Akun Terdaftar</p>
                    </div>
                </div>
                <span className="text-sm sm:text-base font-bold font-mono text-slate-900 dark:text-slate-50 shrink-0">{formatNumber(balance)}</span>
            </div>

            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div className={`${c.bar} h-full rounded-full transition-all duration-500`} style={{ width: `${Math.min(100, percentage)}%` }} />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80 font-mono text-xs">
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                    <span className="text-[10px] text-slate-400 flex items-center gap-1 font-sans">
                        <ArrowDownLeft className="w-3 h-3 text-emerald-500" /> Masuk
                    </span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">{formatNumber(inflow)}</span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                    <span className="text-[10px] text-slate-400 flex items-center gap-1 font-sans">
                        <ArrowUpRight className="w-3 h-3 text-rose-500" /> Keluar
                    </span>
                    <span className="font-semibold text-rose-600 dark:text-rose-400">{formatNumber(outflow)}</span>
                </div>
            </div>
        </div>
    );
};

const CashBankSummary = ({
    journals = [],
    accountBalance,
    allBranchesBalance,
    isAllBranchesLoading = false,
    warehouses = [],
    setNotification,
    mutate,
    mutateBalance,
    userRole,
    onQuickTransfer,
}) => {
    const isSuperAdminView = userRole === "Super Admin";
    const canQuickTransfer = isSuperAdminView && typeof onQuickTransfer === "function";

    // Filter khusus Super Admin: viewMode ("branch" | "below_limit" | "all_branches") & groupFilter
    const [viewMode, setViewMode] = useState("branch");
    const [groupFilter, setGroupFilter] = useState("all");

    const mutationInSumById = useCallback(
        (acc_id) => journals.reduce((sum, j) => (Number(j.debt_id) === Number(acc_id) && j.trx_type === "Mutasi Kas" ? sum + Number(j.amount) : sum), 0),
        [journals],
    );

    const mutationOutSumById = useCallback(
        (acc_id) => journals.reduce((sum, j) => (Number(j.cred_id) === Number(acc_id) && j.trx_type === "Mutasi Kas" ? sum + Number(j.amount) : sum), 0),
        [journals],
    );

    const accounts = useMemo(() => accountBalance?.data?.chartOfAccounts || [], [accountBalance]);

    const warehouseMap = useMemo(() => {
        const map = new Map();
        (warehouses || []).forEach((w) => {
            if (w?.id) map.set(Number(w.id), w);
        });
        return map;
    }, [warehouses]);

    const enrichAccount = useCallback(
        (acc) => {
            const numBalance = Number(acc.balance ?? 0);
            const limitAmount = Number(acc.limit?.limit_amount ?? 0);
            const hasLimit = limitAmount > 0;
            const diff = hasLimit ? numBalance - limitAmount : null;
            const isBelowLimit = hasLimit && numBalance < limitAmount;
            const shortage = isBelowLimit ? limitAmount - numBalance : 0;
            const groupLabel = String(acc.group || "Lainnya").trim();
            const groupKey = groupLabel.toUpperCase();
            const wh = acc.warehouse || warehouseMap.get(Number(acc.warehouse_id)) || null;
            const branchLabel = cleanBranchName(wh);
            const isBranchOpen = wh && wh.is_open !== undefined ? Number(wh.is_open) === 1 : null;

            return {
                ...acc,
                numBalance,
                limitAmount,
                hasLimit,
                diff,
                isBelowLimit,
                shortage,
                groupLabel,
                groupKey,
                branchLabel,
                isBranchOpen,
            };
        },
        [warehouseMap],
    );

    const branchAccountsEnriched = useMemo(() => accounts.map(enrichAccount), [accounts, enrichAccount]);

    const allBranchesAccountsEnriched = useMemo(() => {
        const rawAll = allBranchesBalance?.data?.chartOfAccounts;
        const source = Array.isArray(rawAll) && rawAll.length > 0 ? rawAll : accounts;
        return source
            .filter((acc) => {
                const wh = acc.warehouse || warehouseMap.get(Number(acc.warehouse_id));
                if (wh && wh.status !== undefined && Number(wh.status) === 0) return false;
                return true;
            })
            .map(enrichAccount);
    }, [allBranchesBalance, accounts, warehouseMap, enrichAccount]);

    // Daftar pilihan Account Group (BRI, BCA, MANDIRI, KAS, dll.) beserta jumlah cabang yang kurang limit
    const { groupOptions, selectedGroupLabel, activeGroupBelowCount } = useMemo(() => {
        const groupStatsMap = new Map();
        let totalBelow = 0;

        allBranchesAccountsEnriched.forEach((acc) => {
            if (!acc.groupKey) return;
            const existing = groupStatsMap.get(acc.groupKey) || {
                key: acc.groupKey,
                label: acc.groupLabel,
                belowCount: 0,
            };
            if (acc.isBelowLimit) {
                existing.belowCount += 1;
                totalBelow += 1;
            }
            groupStatsMap.set(acc.groupKey, existing);
        });

        const sortedGroups = Array.from(groupStatsMap.values()).sort(
            (a, b) => b.belowCount - a.belowCount || a.label.localeCompare(b.label),
        );

        const options = [
            {
                value: "all",
                label: totalBelow > 0 ? `Semua Group (${totalBelow} kurang)` : "Semua Group Akun",
            },
            ...sortedGroups.map((g) => ({
                value: g.key,
                label: g.belowCount > 0 ? `${g.label} (${g.belowCount} kurang)` : g.label,
            })),
        ];

        const activeGroupObj = groupFilter === "all" ? null : groupStatsMap.get(groupFilter);

        return {
            groupOptions: options,
            selectedGroupLabel: activeGroupObj?.label || "Semua Group",
            activeGroupBelowCount: groupFilter === "all" ? totalBelow : (activeGroupObj?.belowCount ?? 0),
        };
    }, [allBranchesAccountsEnriched, groupFilter]);

    const handleGroupChange = (val) => {
        setGroupFilter(val);
        // Saat Super Admin memilih group tertentu (misal BRI), langsung tampilkan cabang yang kurang limit
        if (val !== "all" && viewMode === "branch") {
            setViewMode("below_limit");
        }
    };

    const isCrossBranchMode = isSuperAdminView && viewMode !== "branch";

    const displayedAccounts = useMemo(() => {
        if (!isSuperAdminView || viewMode === "branch") {
            if (!isSuperAdminView || groupFilter === "all") return branchAccountsEnriched;
            return branchAccountsEnriched.filter((a) => a.groupKey === groupFilter);
        }

        const byGroup =
            groupFilter === "all"
                ? allBranchesAccountsEnriched
                : allBranchesAccountsEnriched.filter((a) => a.groupKey === groupFilter);

        if (viewMode === "below_limit") {
            return byGroup.filter((a) => a.isBelowLimit).sort((a, b) => b.shortage - a.shortage);
        }

        // viewMode === "all_branches"
        return [...byGroup].sort(
            (a, b) => b.shortage - a.shortage || String(a.branchLabel).localeCompare(String(b.branchLabel)),
        );
    }, [isSuperAdminView, viewMode, groupFilter, branchAccountsEnriched, allBranchesAccountsEnriched]);

    const shortageSummary = useMemo(() => {
        if (!isCrossBranchMode) return { count: 0, totalShortage: 0 };
        const list =
            groupFilter === "all"
                ? allBranchesAccountsEnriched.filter((a) => a.isBelowLimit)
                : allBranchesAccountsEnriched.filter((a) => a.groupKey === groupFilter && a.isBelowLimit);

        return {
            count: list.length,
            totalShortage: list.reduce((sum, a) => sum + a.shortage, 0),
        };
    }, [isCrossBranchMode, groupFilter, allBranchesAccountsEnriched]);

    const totals = useMemo(() => {
        const kasAccounts = accounts.filter((a) => Number(a.account_id) === 1);
        const bankAccounts = accounts.filter((a) => Number(a.account_id) === 2);
        const sum = (arr, fn) => arr.reduce((s, a) => s + (Number(fn(a)) || 0), 0);

        const kasBalance = sum(kasAccounts, (a) => a.balance);
        const bankBalance = sum(bankAccounts, (a) => a.balance);
        const grandTotalBalance = sum(accounts, (a) => a.balance);

        return {
            kas: {
                balance: kasBalance,
                in: sum(kasAccounts, (a) => mutationInSumById(a.id)),
                out: sum(kasAccounts, (a) => mutationOutSumById(a.id)),
                count: kasAccounts.length,
                percentage: grandTotalBalance > 0 ? Math.max(0, (kasBalance / grandTotalBalance) * 100).toFixed(1) : "0.0",
            },
            bank: {
                balance: bankBalance,
                in: sum(bankAccounts, (a) => mutationInSumById(a.id)),
                out: sum(bankAccounts, (a) => mutationOutSumById(a.id)),
                count: bankAccounts.length,
                percentage: grandTotalBalance > 0 ? Math.max(0, (bankBalance / grandTotalBalance) * 100).toFixed(1) : "0.0",
            },
            grandTotalBalance,
        };
    }, [accounts, mutationInSumById, mutationOutSumById]);

    return (
        <div className="space-y-4">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                <SummaryCard
                    title="Total Kas"
                    count={totals.kas.count}
                    balance={totals.kas.balance}
                    inflow={totals.kas.in}
                    outflow={totals.kas.out}
                    percentage={totals.kas.percentage}
                    accentColor="amber"
                    Icon={Wallet}
                />
                <SummaryCard
                    title="Total Bank"
                    count={totals.bank.count}
                    balance={totals.bank.balance}
                    inflow={totals.bank.in}
                    outflow={totals.bank.out}
                    percentage={totals.bank.percentage}
                    accentColor="indigo"
                    Icon={Landmark}
                />

                <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-700 dark:bg-slate-900 text-white border border-slate-800 dark:border-indigo-900/50 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="p-2 rounded-xl bg-white/10 text-amber-400 shrink-0">
                                <Coins className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <h5 className="text-[11px] font-medium text-slate-300 truncate">Grand Total Saldo</h5>
                                <p className="text-[9px] text-slate-400 truncate">Akumulasi Seluruh Akun</p>
                            </div>
                        </div>
                        <span className="text-sm sm:text-base font-extrabold font-mono text-amber-400 shrink-0">{formatNumber(totals.grandTotalBalance)}</span>
                    </div>

                    <div className="pt-2 border-t border-white/10 space-y-1.5">
                        <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                            <span>Kas {totals.kas.percentage}%</span>
                            <span>Bank {totals.bank.percentage}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden flex">
                            <div className="bg-amber-400 h-full" style={{ width: `${Math.min(100, totals.kas.percentage)}%` }} />
                            <div className="bg-indigo-500 h-full" style={{ width: `${Math.min(100, totals.bank.percentage)}%` }} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Content Split: Account Table + Mutation Log */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Account Table */}
                <div className="lg:col-span-7 w-full overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    {/* Super Admin Only: Filter Account Group & Cek Kurang Limit Lintas Cabang */}
                    {isSuperAdminView && (
                        <div className="p-3.5 sm:px-4 sm:py-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                                <div className="w-full sm:w-56">
                                    <Dropdown
                                        id="superadmin-group-limit-filter"
                                        label="Filter Group Akun"
                                        options={groupOptions}
                                        selectedValue={groupFilter}
                                        onChange={handleGroupChange}
                                    />
                                </div>

                                <div className="inline-flex items-center rounded-xl p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 text-[11px] self-start sm:self-auto">
                                    <button
                                        type="button"
                                        onClick={() => setViewMode("branch")}
                                        className={`px-2.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                                            viewMode === "branch"
                                                ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-slate-100"
                                                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                                        }`}
                                    >
                                        Cabang Ini
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setViewMode("below_limit")}
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                                            viewMode === "below_limit"
                                                ? "bg-white text-rose-600 shadow-2xs dark:bg-slate-700 dark:text-rose-400"
                                                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                                        }`}
                                    >
                                        <span>Kurang Limit</span>
                                        {activeGroupBelowCount > 0 && (
                                            <span
                                                className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                                                    viewMode === "below_limit"
                                                        ? "bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300"
                                                        : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                                }`}
                                            >
                                                {activeGroupBelowCount}
                                            </span>
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setViewMode("all_branches")}
                                        className={`px-2.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                                            viewMode === "all_branches"
                                                ? "bg-white text-indigo-600 shadow-2xs dark:bg-slate-700 dark:text-indigo-300"
                                                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                                        }`}
                                    >
                                        Semua Cabang
                                    </button>
                                </div>
                            </div>

                            {isCrossBranchMode && shortageSummary.count > 0 && (
                                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-100 dark:border-rose-900/40 text-xs">
                                    <span className="text-slate-600 dark:text-slate-300 font-medium">
                                        <strong className="text-slate-900 dark:text-slate-100">{selectedGroupLabel}</strong>
                                        {" · "}
                                        {shortageSummary.count} cabang di bawah limit awal
                                    </span>
                                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                                        Total Kurang: {formatRupiah(shortageSummary.totalShortage)}
                                    </span>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="overflow-x-auto w-full">
                        {isCrossBranchMode ? (
                            <table className="w-full border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-950/25">
                                        <th className="px-4 py-3">Cabang & Akun</th>
                                        <th className="px-3 py-3 text-right">Saldo</th>
                                        <th className="px-3 py-3 text-right">Limit Awal</th>
                                        <th className="px-4 py-3 text-right">Kurang / Selisih</th>
                                        {canQuickTransfer && <th className="w-10 px-2 py-3 text-center" aria-label="Top Up" />}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                                    {isAllBranchesLoading && displayedAccounts.length === 0 ? (
                                        <tr>
                                            <td colSpan={canQuickTransfer ? 5 : 4} className="px-4 py-10 text-center text-slate-400">
                                                <div className="inline-flex items-center gap-2 text-xs font-medium">
                                                    <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                                                    <span>Memuat saldo & limit seluruh cabang...</span>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : displayedAccounts.length === 0 ? (
                                        <tr>
                                            <td colSpan={canQuickTransfer ? 5 : 4} className="px-4 py-10 text-center">
                                                <div className="flex flex-col items-center gap-1.5">
                                                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                                                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                                        Semua akun {groupFilter !== "all" ? selectedGroupLabel : ""} sudah memenuhi limit awal
                                                    </p>
                                                    {viewMode === "below_limit" && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setViewMode("all_branches")}
                                                            className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                                        >
                                                            Lihat saldo di semua cabang
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ) : (
                                        displayedAccounts.map((account, index) => (
                                            <tr
                                                key={account.id || index}
                                                className="group transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                                            >
                                                <td className="px-4 py-2.5 font-medium">
                                                    <div className="flex items-center gap-2.5">
                                                        <AccountBadge accountId={account.account_id} />
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                                                    {account.branchLabel || `Cabang #${account.warehouse_id}`}
                                                                </span>
                                                                {account.isBranchOpen !== null && (
                                                                    <span
                                                                        className={`inline-flex items-center px-1.5 py-0.2 rounded text-[9.5px] font-semibold shrink-0 ${
                                                                            account.isBranchOpen
                                                                                ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400"
                                                                                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                                                        }`}
                                                                    >
                                                                        {account.isBranchOpen ? "Buka" : "Tutup"}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <span className="text-[10px] text-slate-400 block truncate">
                                                                <strong className="text-slate-500 dark:text-slate-300">{account.group}</strong>
                                                                {account.name && account.name !== account.group ? ` · ${account.name}` : ""}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-2.5 text-right font-bold font-mono text-xs whitespace-nowrap">
                                                    {formatNumber(account.numBalance)}
                                                </td>
                                                <td className="px-3 py-2.5 text-right text-slate-500 dark:text-slate-400 font-mono text-xs whitespace-nowrap">
                                                    {account.hasLimit ? formatNumber(account.limitAmount) : "—"}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-bold font-mono text-xs whitespace-nowrap">
                                                    {account.isBelowLimit ? (
                                                        <span className="text-rose-600 dark:text-rose-400">
                                                            -{formatNumber(account.shortage)}
                                                        </span>
                                                    ) : account.hasLimit && account.diff > 0 ? (
                                                        <span className="text-emerald-600 dark:text-emerald-400">
                                                            +{formatNumber(account.diff)}
                                                        </span>
                                                    ) : account.hasLimit ? (
                                                        <span className="text-slate-400 font-semibold">Pas</span>
                                                    ) : (
                                                        <span className="text-slate-300 dark:text-slate-600">—</span>
                                                    )}
                                                </td>
                                                {canQuickTransfer && (
                                                    <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                                                        <button
                                                            type="button"
                                                            onClick={() => onQuickTransfer(account)}
                                                            title={
                                                                account.isBelowLimit
                                                                    ? `Top Up ${account.group} ${account.branchLabel} (+${formatRupiah(account.shortage)})`
                                                                    : `Quick Transfer (${account.group} ${account.branchLabel})`
                                                            }
                                                            aria-label={`Quick Transfer ${account.group} ${account.branchLabel}`}
                                                            className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border active:scale-95 transition-all cursor-pointer ${
                                                                account.isBelowLimit
                                                                    ? "border-indigo-200 bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 dark:border-indigo-800/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-600 dark:hover:text-white"
                                                                    : "border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-slate-400 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 dark:hover:text-indigo-400 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/50"
                                                            }`}
                                                        >
                                                            <ArrowLeftRight className="w-3.5 h-3.5" />
                                                        </button>
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        ) : (
                            <table className="w-full border-collapse text-left">
                                <thead>
                                    <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-950/25">
                                        <th className="px-4 py-3">Akun</th>
                                        <th className="px-3 py-3 text-right">Saldo</th>
                                        <th className="px-3 py-3 text-right">Masuk</th>
                                        <th className="px-4 py-3 text-right">Keluar</th>
                                        {canQuickTransfer && <th className="w-10 px-2 py-3 text-center" aria-label="Quick Transfer" />}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                                    {displayedAccounts.map((account, index) => (
                                        <tr
                                            key={account.id || index}
                                            className="group transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                                        >
                                            <td className="px-4 py-2.5 font-medium">
                                                <div className="flex items-center gap-2.5">
                                                    <AccountBadge accountId={account.account_id} />
                                                    <div className="min-w-0 flex-1">
                                                        <span className="font-bold block text-slate-800 dark:text-slate-100 truncate">
                                                            {account.group}
                                                        </span>
                                                        <span className="text-[10px] text-slate-400 block truncate">{account.name}</span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-bold font-mono text-xs whitespace-nowrap">
                                                {formatNumber(account.balance)}
                                                {account.balance - account.limit?.limit_amount < 0 && (
                                                    <h2
                                                        className={`text-xs ${
                                                            account.balance - account.limit?.limit_amount > 0
                                                                ? "text-green-600 dark:text-green-400"
                                                                : "text-red-600 dark:text-red-400"
                                                        } group-hover:scale-105 transition delay-100 duration-150 ease-out`}
                                                        hidden={!account.limit?.limit_amount}
                                                    >
                                                        {formatNumber(account.balance - account.limit?.limit_amount)}
                                                    </h2>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right text-emerald-600 dark:text-emerald-400 font-medium font-mono whitespace-nowrap">
                                                {formatNumber(mutationInSumById(account.id))}
                                            </td>
                                            <td className="px-4 py-2.5 text-right text-rose-600 dark:text-rose-400 font-medium font-mono whitespace-nowrap">
                                                {formatNumber(mutationOutSumById(account.id))}
                                            </td>
                                            {canQuickTransfer && (
                                                <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                                                    <button
                                                        type="button"
                                                        onClick={() => onQuickTransfer(account)}
                                                        title={`Quick Transfer (${account.group})`}
                                                        aria-label={`Quick Transfer ${account.group}`}
                                                        className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-slate-400 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 dark:hover:text-indigo-400 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/50 active:scale-95 transition-all cursor-pointer"
                                                    >
                                                        <ArrowLeftRight className="w-3.5 h-3.5" />
                                                    </button>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>

                {/* Mutation History Log */}
                <div className="lg:col-span-5 w-full">
                    <MutationHistoryLog
                        journals={journals}
                        accounts={accounts}
                        setNotification={setNotification}
                        mutate={mutate}
                        mutateBalance={mutateBalance}
                        userRole={userRole}
                    />
                </div>
            </div>
        </div>
    );
};

export default CashBankSummary;
