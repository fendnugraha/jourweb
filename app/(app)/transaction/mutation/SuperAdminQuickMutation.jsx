"use client";

import { useMemo, useState } from "react";
import {
    AlertCircle,
    ArrowDownLeft,
    ArrowUpRight,
    Check,
    Landmark,
    Loader2,
    Plus,
    Wallet,
    X,
} from "lucide-react";
import Modal from "@/app/components/Modal";
import Dropdown from "@/app/components/Dropdown";
import { useAccounts } from "@/app/hooks/useAccounts";
import axios from "@/app/utils/axios";
import { DateTimeNow, formatNumber, formatRupiah } from "@/app/utils/format";

const QUICK_CHIPS = [
    { label: "+500rb", value: 500000 },
    { label: "+1jt", value: 1000000 },
    { label: "+5jt", value: 5000000 },
];

const cleanBranchName = (warehouse) => {
    if (!warehouse) return "";
    if (warehouse.code === "HQT" || Number(warehouse.id) === 1) return "Pusat";
    return String(warehouse.name || warehouse.code || "")
        .replace(/^konter\s+/i, "")
        .trim();
};

function QuickTransferForm({
    anchorAccount,
    accounts = [],
    accountBalance,
    allBranchesBalance,
    warehouses = [],
    activeWarehouseId,
    onClose,
    onSuccess,
    onNotify,
}) {
    const { today } = DateTimeNow();
    const { accounts: fetchedAccounts = [] } = useAccounts();
    const allRawAccounts = accounts?.length > 0 ? accounts : fetchedAccounts;

    const anchorBalance = Number(anchorAccount?.balance ?? 0);
    const anchorLimit = anchorAccount?.limit?.limit_amount ? Number(anchorAccount.limit.limit_amount) : null;
    const anchorDeficit =
        anchorLimit !== null && anchorLimit > 0 && anchorLimit > anchorBalance
            ? Math.round(anchorLimit - anchorBalance)
            : anchorBalance < 0
              ? Math.round(Math.abs(anchorBalance))
              : 0;

    const warehouseMap = useMemo(() => {
        const map = new Map();
        (warehouses || []).forEach((w) => {
            if (w?.id) map.set(Number(w.id), w);
        });
        return map;
    }, [warehouses]);

    const liveBalanceMap = useMemo(() => {
        const map = new Map();
        (allBranchesBalance?.data?.chartOfAccounts || []).forEach((acc) => {
            if (acc?.id) map.set(Number(acc.id), Number(acc.balance ?? 0));
        });
        (accountBalance?.data?.chartOfAccounts || []).forEach((acc) => {
            if (acc?.id) map.set(Number(acc.id), Number(acc.balance ?? 0));
        });
        return map;
    }, [allBranchesBalance, accountBalance]);

    const cashBankAccounts = useMemo(() => {
        const source =
            allRawAccounts?.length > 0
                ? allRawAccounts
                : allBranchesBalance?.data?.chartOfAccounts || accountBalance?.data?.chartOfAccounts || [];

        return source
            .filter((a) => [1, 2].includes(Number(a.account_id)) && a.warehouse_id)
            .map((a) => {
                const wh = a.warehouse || warehouseMap.get(Number(a.warehouse_id)) || null;
                const branchLabel = cleanBranchName(wh);
                const liveBalance = liveBalanceMap.has(Number(a.id))
                    ? liveBalanceMap.get(Number(a.id))
                    : typeof a.balance === "number"
                      ? Number(a.balance)
                      : null;
                const baseName = a.name && a.name !== a.group ? `${a.group} · ${a.name}` : a.group || a.name;

                return {
                    ...a,
                    id: Number(a.id),
                    warehouse_id: Number(a.warehouse_id),
                    branchLabel,
                    baseName,
                    liveBalance,
                };
            });
    }, [allRawAccounts, allBranchesBalance, accountBalance, warehouseMap, liveBalanceMap]);

    // Bila saldo kurang dari limit, otomatis siapkan mode Top Up dari Pusat (grup sama) + nominal pas limit
    const isTopUpSuggested = anchorDeficit > 0;
    const isAnchorDifferentFromActive =
        activeWarehouseId &&
        activeWarehouseId !== "all" &&
        Number(anchorAccount?.warehouse_id) !== Number(activeWarehouseId);

    const [direction, setDirection] = useState(isTopUpSuggested ? "in" : "out");
    const [scope, setScope] = useState(() => {
        if (!activeWarehouseId || activeWarehouseId === "all") return "all";
        if (isTopUpSuggested && Number(anchorAccount?.warehouse_id) !== 1) return "all";
        if (isAnchorDifferentFromActive) return "all";
        return "branch";
    });
    const [counterpartyId, setCounterpartyId] = useState(() => {
        if (!isTopUpSuggested || Number(anchorAccount?.warehouse_id) === 1) return "";
        const anchorGroupUpper = String(anchorAccount?.group || "").trim().toUpperCase();
        const hqSameGroup = cashBankAccounts.find(
            (a) =>
                Number(a.warehouse_id) === 1 &&
                Number(a.id) !== Number(anchorAccount?.id) &&
                String(a.group || "").trim().toUpperCase() === anchorGroupUpper,
        );
        return hqSameGroup ? hqSameGroup.id : "";
    });
    const [amount, setAmount] = useState(() => (isTopUpSuggested ? String(anchorDeficit) : ""));
    const [showExtras, setShowExtras] = useState(false);
    const [adminFee, setAdminFee] = useState(0);
    const [description, setDescription] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");

    const anchorWh =
        anchorAccount?.warehouse || warehouseMap.get(Number(anchorAccount?.warehouse_id)) || null;
    const anchorBranchLabel = cleanBranchName(anchorWh);

    const targetWhId = anchorAccount?.warehouse_id || activeWarehouseId;
    const hasBranchFilter = Boolean(targetWhId && targetWhId !== "all");
    const effectiveScope = hasBranchFilter ? scope : "all";

    const counterpartyOptions = useMemo(() => {
        const anchorGroupUpper = String(anchorAccount?.group || "").trim().toUpperCase();

        const filtered = cashBankAccounts
            .filter((a) => {
                if (Number(a.id) === Number(anchorAccount?.id)) return false;
                if (effectiveScope === "branch" && targetWhId && targetWhId !== "all") {
                    return Number(a.warehouse_id) === Number(targetWhId) || Number(a.id) === Number(counterpartyId);
                }
                return true;
            })
            .sort((a, b) => {
                const aSameGroup = String(a.group || "").trim().toUpperCase() === anchorGroupUpper ? 1 : 0;
                const bSameGroup = String(b.group || "").trim().toUpperCase() === anchorGroupUpper ? 1 : 0;
                const aIsHq = Number(a.warehouse_id) === 1 ? 1 : 0;
                const bIsHq = Number(b.warehouse_id) === 1 ? 1 : 0;

                // Prioritaskan Pusat dengan group sama di urutan paling atas
                const aScore = aIsHq * 2 + aSameGroup * 3;
                const bScore = bIsHq * 2 + bSameGroup * 3;
                if (bScore !== aScore) return bScore - aScore;
                return String(a.branchLabel || "").localeCompare(String(b.branchLabel || ""));
            });

        return [
            {
                value: "",
                label: direction === "out" ? "Pilih rekening tujuan..." : "Pilih rekening sumber...",
            },
            ...filtered.map((a) => {
                const prefix = effectiveScope === "all" && a.branchLabel ? `[${a.branchLabel}] ` : "";
                const bal = a.liveBalance !== null ? ` (${formatRupiah(a.liveBalance)})` : "";
                return {
                    value: a.id,
                    label: `${prefix}${a.baseName}${bal}`,
                };
            }),
        ];
    }, [cashBankAccounts, anchorAccount, targetWhId, effectiveScope, counterpartyId, direction]);

    const counterpartyAccount = useMemo(
        () => cashBankAccounts.find((a) => Number(a.id) === Number(counterpartyId)) || null,
        [cashBankAccounts, counterpartyId],
    );

    const credAccount = direction === "out" ? anchorAccount : counterpartyAccount;
    const debtAccount = direction === "out" ? counterpartyAccount : anchorAccount;

    const credLiveBalance =
        direction === "out"
            ? anchorBalance
            : counterpartyAccount?.liveBalance !== null && counterpartyAccount?.liveBalance !== undefined
              ? counterpartyAccount.liveBalance
              : null;

    const numericAmount = parseFloat(amount) || 0;
    const numericFee = parseFloat(adminFee) || 0;
    const totalOutflow = numericAmount + numericFee;

    const isInsufficient = credLiveBalance !== null && totalOutflow > 0 && totalOutflow > credLiveBalance;

    const AnchorIcon = Number(anchorAccount?.account_id) === 1 ? Wallet : Landmark;

    const handleAddChip = (val) => {
        const next = Math.max(0, Math.round((parseFloat(amount) || 0) + val));
        setAmount(String(next));
        setErrorMsg("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErrorMsg("");

        if (!counterpartyId) {
            setErrorMsg(direction === "out" ? "Pilih rekening tujuan." : "Pilih rekening sumber.");
            return;
        }
        if (numericAmount <= 0) {
            setErrorMsg("Masukkan nominal transfer.");
            return;
        }

        const credId = direction === "out" ? Number(anchorAccount.id) : Number(counterpartyId);
        const debtId = direction === "out" ? Number(counterpartyId) : Number(anchorAccount.id);

        const isCrossBranch =
            credAccount?.warehouse_id &&
            debtAccount?.warehouse_id &&
            Number(credAccount.warehouse_id) !== Number(debtAccount.warehouse_id);

        const credBranch = cleanBranchName(credAccount?.warehouse || warehouseMap.get(Number(credAccount?.warehouse_id)));
        const debtBranch = cleanBranchName(debtAccount?.warehouse || warehouseMap.get(Number(debtAccount?.warehouse_id)));

        const memo =
            description.trim() ||
            (isCrossBranch
                ? `Mutasi ${credAccount?.group || "Kas"} (${credBranch || "Asal"} -> ${debtBranch || "Tujuan"})`
                : "Mutasi Kas");

        setSubmitting(true);
        try {
            const response = await axios.post("/api/create-mutation", {
                date_issued: today,
                cred_id: credId,
                debt_id: debtId,
                amount: numericAmount,
                fee_amount: 0,
                admin_fee: numericFee > 0 ? numericFee : 0,
                trx_type: "Mutasi Kas",
                description: memo,
                is_confirmed: true,
                confirmation: 1,
                warehouse_id: credAccount?.warehouse_id || activeWarehouseId || 1,
            });

            onNotify?.(
                response.data?.message ||
                    `Transfer ${formatRupiah(numericAmount)} (${credAccount?.group} → ${debtAccount?.group}) berhasil`,
            );
            await onSuccess?.();
            onClose?.();
        } catch (err) {
            const msg =
                Object.values(err.response?.data?.errors || {})?.[0]?.[0] ||
                err.response?.data?.message ||
                "Gagal memproses transfer.";
            setErrorMsg(msg);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            {/* Selected Account Mini Card */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div
                            className={`p-2.5 rounded-xl shrink-0 ${
                                Number(anchorAccount?.account_id) === 1
                                    ? "bg-amber-100/80 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400"
                                    : "bg-indigo-100/80 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400"
                            }`}
                        >
                            <AnchorIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                    {anchorAccount?.group}
                                </p>
                                {anchorBranchLabel && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                                        {anchorBranchLabel}
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-slate-400 truncate">{anchorAccount?.name}</p>
                        </div>
                    </div>

                    <div className="text-right shrink-0">
                        <p className="text-[10px] font-medium text-slate-400">Saldo Saat Ini</p>
                        <p
                            className={`text-sm font-extrabold font-mono ${
                                anchorBalance < 0
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-slate-900 dark:text-slate-50"
                            }`}
                        >
                            {formatRupiah(anchorBalance)}
                        </p>
                        {anchorLimit > 0 && (
                            <p className="text-[10px] font-mono text-slate-400">
                                Limit: {formatNumber(anchorLimit)}
                            </p>
                        )}
                    </div>
                </div>

                {/* 1-Tap Direction Switcher */}
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900/80">
                    <button
                        type="button"
                        onClick={() => {
                            setDirection("out");
                            setErrorMsg("");
                        }}
                        className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            direction === "out"
                                ? "bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 shadow-2xs"
                                : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                        }`}
                    >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>Kirim Dana</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setDirection("in");
                            setErrorMsg("");
                        }}
                        className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            direction === "in"
                                ? "bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-2xs"
                                : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                        }`}
                    >
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                        <span>Terima / Top Up</span>
                    </button>
                </div>
            </div>

            {errorMsg && (
                <div className="px-3 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span className="flex-1">{errorMsg}</span>
                </div>
            )}

            {/* Field 1: Counterparty Account */}
            <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                    <label htmlFor="quick-counterparty" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {direction === "out" ? "Transfer Ke Rekening" : "Ambil Dari Rekening"}
                    </label>

                    {hasBranchFilter && (
                        <button
                            type="button"
                            onClick={() => setScope((prev) => (prev === "branch" ? "all" : "branch"))}
                            className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                            {effectiveScope === "branch" ? "Lihat Semua Cabang" : "Hanya Cabang Ini"}
                        </button>
                    )}
                </div>

                <Dropdown
                    id="quick-counterparty"
                    label={direction === "out" ? "Rekening Tujuan" : "Rekening Sumber"}
                    options={counterpartyOptions}
                    selectedValue={counterpartyId}
                    onChange={(val) => {
                        setCounterpartyId(val);
                        setErrorMsg("");
                    }}
                />
            </div>

            {/* Field 2: Nominal */}
            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <label htmlFor="quick-amount" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Nominal Transfer
                    </label>
                    {numericAmount > 0 && (
                        <span className="text-[11px] font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                            {formatRupiah(numericAmount)}
                        </span>
                    )}
                </div>

                <div className="relative flex items-center">
                    <span className="pointer-events-none absolute left-3.5 text-sm font-bold font-mono text-slate-400">
                        Rp
                    </span>
                    <input
                        id="quick-amount"
                        type="number"
                        inputMode="numeric"
                        min="1"
                        step="any"
                        value={amount}
                        onChange={(e) => {
                            setAmount(e.target.value);
                            setErrorMsg("");
                        }}
                        placeholder="0"
                        className={`w-full rounded-xl border bg-white dark:bg-slate-800 py-2.5 pl-10 pr-9 text-base font-bold font-mono text-slate-900 dark:text-slate-100 placeholder-slate-300 dark:placeholder-slate-600 focus:outline-hidden focus:ring-2 transition-colors ${
                            isInsufficient
                                ? "border-amber-400 focus:ring-amber-500/20"
                                : "border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:ring-indigo-500/20"
                        }`}
                    />
                    {amount && (
                        <button
                            type="button"
                            onClick={() => setAmount("")}
                            className="absolute right-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            aria-label="Clear nominal"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    )}
                </div>

                {/* Minimal Quick Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                    {QUICK_CHIPS.map((chip) => (
                        <button
                            key={chip.label}
                            type="button"
                            onClick={() => handleAddChip(chip.value)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-semibold font-mono text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                        >
                            {chip.label}
                        </button>
                    ))}

                    {direction === "in" && anchorDeficit > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                setAmount(String(anchorDeficit));
                                setErrorMsg("");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 transition-colors cursor-pointer"
                        >
                            Pas Limit ({formatNumber(anchorDeficit)})
                        </button>
                    )}

                    {direction === "out" && anchorBalance > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                setAmount(String(Math.max(0, Math.floor(anchorBalance - numericFee))));
                                setErrorMsg("");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 transition-colors cursor-pointer"
                        >
                            Semua Saldo
                        </button>
                    )}
                </div>

                {/* Subtle Live Balance Preview */}
                {numericAmount > 0 && (
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-0.5 font-mono">
                        <span>
                            {direction === "out" ? "Estimasi sisa saldo:" : "Estimasi saldo akhir:"}
                        </span>
                        <span
                            className={`font-bold ${
                                direction === "out"
                                    ? isInsufficient
                                        ? "text-amber-600 dark:text-amber-400"
                                        : "text-slate-700 dark:text-slate-200"
                                    : "text-emerald-600 dark:text-emerald-400"
                            }`}
                        >
                            {direction === "out"
                                ? formatRupiah(anchorBalance - totalOutflow)
                                : formatRupiah(anchorBalance + numericAmount)}
                        </span>
                    </div>
                )}
            </div>

            {/* Minimal Collapsible Extras (Catatan & Admin Bank) */}
            {!showExtras ? (
                <button
                    type="button"
                    onClick={() => setShowExtras(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors cursor-pointer"
                >
                    <Plus className="w-3 h-3" />
                    <span>Tambah catatan atau biaya admin bank</span>
                </button>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-[130px_1fr] gap-2.5 pt-1">
                    <div className="space-y-1">
                        <label htmlFor="quick-fee" className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Admin Bank (Rp)
                        </label>
                        <input
                            id="quick-fee"
                            type="number"
                            inputMode="numeric"
                            min="0"
                            value={adminFee}
                            onChange={(e) => setAdminFee(e.target.value)}
                            placeholder="0"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20"
                        />
                    </div>
                    <div className="space-y-1">
                        <label htmlFor="quick-note" className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Catatan (Opsional)
                        </label>
                        <input
                            id="quick-note"
                            type="text"
                            maxLength={120}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Mutasi Kas"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20"
                        />
                    </div>
                </div>
            )}

            {/* Primary Submit Button */}
            <button
                type="submit"
                disabled={submitting || !counterpartyId || numericAmount <= 0}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.99] py-2.5 px-4 text-sm font-bold text-white shadow-sm shadow-indigo-600/20 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
                {submitting ? (
                    <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Memproses...</span>
                    </>
                ) : (
                    <>
                        <Check className="w-4 h-4" />
                        <span>{direction === "out" ? "Kirim Sekarang" : "Terima Sekarang"}</span>
                    </>
                )}
            </button>
        </form>
    );
}

export default function SuperAdminQuickMutation({
    anchorAccount,
    onClose,
    accounts = [],
    accountBalance,
    allBranchesBalance,
    warehouses = [],
    activeWarehouseId,
    onSuccess,
    onNotify,
}) {
    return (
        <Modal
            isOpen={Boolean(anchorAccount)}
            onClose={onClose}
            title="Quick Transfer"
            maxWidth="max-w-md"
            fullscreenOnMobile={false}
        >
            {anchorAccount && (
                <QuickTransferForm
                    key={anchorAccount.id}
                    anchorAccount={anchorAccount}
                    accounts={accounts}
                    accountBalance={accountBalance}
                    allBranchesBalance={allBranchesBalance}
                    warehouses={warehouses}
                    activeWarehouseId={activeWarehouseId}
                    onClose={onClose}
                    onSuccess={onSuccess}
                    onNotify={onNotify}
                />
            )}
        </Modal>
    );
}
