"use client";

import { useId, useMemo, useState } from "react";
import { motion } from "motion/react";
import { Activity, ArrowLeftRight, BarChart3, Award, PieChart, ReceiptText, TrendingUp } from "lucide-react";
import { formatNumber, formatNumberToK, formatRupiah } from "@/app/utils/format";

const CHART_MODES = [
    { id: "profit", label: "Laba & Biaya", icon: TrendingUp },
    { id: "volume", label: "Transfer vs Tarik", icon: ArrowLeftRight },
    { id: "trx", label: "Jumlah Trx", icon: ReceiptText },
];

const formatShortIndoDate = (dateStr, withWeekday = false) => {
    if (!dateStr) return "-";
    const [y, m, d] = String(dateStr).slice(0, 10).split("-").map(Number);
    if (!y || !m || !d) return dateStr;
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString("id-ID", {
        ...(withWeekday ? { weekday: "short" } : {}),
        day: "2-digit",
        month: "short",
    });
};

export default function BranchRevenueCharts({ revenueList = [], totals = {}, isLoading = false, periodLabel = "" }) {
    const uid = useId();
    const [mode, setMode] = useState("profit");
    const [activeIdx, setActiveIdx] = useState(null);
    const [hoveredSegment, setHoveredSegment] = useState(null);

    // Pastikan urutan tanggal kronologis dari awal ke akhir bulan
    const dailyData = useMemo(() => {
        if (!Array.isArray(revenueList)) return [];
        return [...revenueList]
            .map((item) => ({
                date: String(item.date || "").slice(0, 10),
                dayLabel: String(item.date || "").slice(8, 10),
                transfer: Number(item.transfer || 0),
                tarikTunai: Number(item.tarikTunai || 0),
                voucher: Number(item.voucher || 0),
                deposit: Number(item.deposit || 0),
                trx: Number(item.trx || 0),
                expense: Math.abs(Number(item.expense || 0)),
                fee: Number(item.fee || 0),
            }))
            .sort((a, b) => a.date.localeCompare(b.date));
    }, [revenueList]);

    // Insight puncak laba harian & rata-rata
    const insights = useMemo(() => {
        if (dailyData.length === 0) return { bestDay: null, avgFee: 0, maxTrxDay: null };
        let bestDay = dailyData[0];
        let maxTrxDay = dailyData[0];
        let sumFee = 0;

        dailyData.forEach((d) => {
            sumFee += d.fee;
            if (d.fee > bestDay.fee) bestDay = d;
            if (d.trx > maxTrxDay.trx) maxTrxDay = d;
        });

        return {
            bestDay,
            maxTrxDay,
            avgFee: sumFee / dailyData.length,
        };
    }, [dailyData]);

    // Komposisi Omzet untuk Donut Chart
    const composition = useMemo(() => {
        const items = [
            {
                key: "transfer",
                label: "Transfer Uang",
                value: Number(totals.totalTransfer || 0),
                color: "#0ea5e9", // sky-500
                dotClass: "bg-sky-500",
                textClass: "text-sky-600 dark:text-sky-400",
            },
            {
                key: "tarikTunai",
                label: "Tarik Tunai",
                value: Number(totals.totalTarikTunai || 0),
                color: "#f59e0b", // amber-500
                dotClass: "bg-amber-500",
                textClass: "text-amber-600 dark:text-amber-400",
            },
            {
                key: "deposit",
                label: "Deposit",
                value: Number(totals.totalDeposit || 0),
                color: "#8b5cf6", // violet-500
                dotClass: "bg-violet-500",
                textClass: "text-violet-600 dark:text-violet-400",
            },
            {
                key: "voucher",
                label: "Voucher & SP",
                value: Number(totals.totalVoucher || 0),
                color: "#10b981", // emerald-500
                dotClass: "bg-emerald-500",
                textClass: "text-emerald-600 dark:text-emerald-400",
            },
        ];

        const totalVolume = items.reduce((acc, it) => acc + Math.max(0, it.value), 0);
        const radius = 56;
        const circumference = 2 * Math.PI * radius;
        let accumulatedPct = 0;

        const segments = items.map((it) => {
            const pct = totalVolume > 0 ? (Math.max(0, it.value) / totalVolume) * 100 : 0;
            const dashLength = (pct / 100) * circumference;
            const dashOffset = -((accumulatedPct / 100) * circumference);
            accumulatedPct += pct;
            return {
                ...it,
                pct,
                dashLength,
                dashOffset,
            };
        });

        return { totalVolume, radius, circumference, segments };
    }, [totals]);

    // Dimensi & kalkulasi koordinat SVG Trend Chart
    const svgLayout = useMemo(() => {
        const width = 760;
        const height = 240;
        const padLeft = 52;
        const padRight = 18;
        const padTop = 18;
        const padBottom = 30;
        const plotW = width - padLeft - padRight;
        const plotH = height - padTop - padBottom;

        if (dailyData.length === 0) {
            return { width, height, padLeft, padRight, padTop, padBottom, plotW, plotH, maxVal: 1, minVal: 0, yTicks: [], points: [] };
        }

        let rawValues = [];
        if (mode === "profit") {
            dailyData.forEach((d) => {
                rawValues.push(d.fee, d.expense);
            });
        } else if (mode === "volume") {
            dailyData.forEach((d) => {
                rawValues.push(d.transfer, d.tarikTunai);
            });
        } else {
            dailyData.forEach((d) => {
                rawValues.push(d.trx);
            });
        }

        const rawMax = Math.max(...rawValues, 1);
        const rawMin = Math.min(...rawValues, 0);
        const maxVal = rawMax * 1.12;
        const minVal = rawMin < 0 ? rawMin * 1.12 : 0;
        const valRange = Math.max(maxVal - minVal, 1);

        const toY = (v) => padTop + plotH - ((v - minVal) / valRange) * plotH;
        const zeroY = toY(0);

        const count = dailyData.length;
        const stepX = count > 1 ? plotW / count : plotW;

        const points = dailyData.map((d, idx) => {
            const centerX = padLeft + stepX * idx + stepX / 2;
            return {
                ...d,
                idx,
                x: centerX,
                colX: padLeft + stepX * idx,
                colW: stepX,
                feeY: toY(d.fee),
                expenseY: toY(d.expense),
                transferY: toY(d.transfer),
                tarikY: toY(d.tarikTunai),
                trxY: toY(d.trx),
            };
        });

        const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = minVal + valRange * t;
            return {
                val,
                y: toY(val),
            };
        });

        // Smooth cubic bezier untuk kurva laba bersih
        const profitLinePath = points.reduce((acc, pt, i, arr) => {
            if (i === 0) return `M ${pt.x},${pt.feeY}`;
            const prev = arr[i - 1];
            const cx = (prev.x + pt.x) / 2;
            return `${acc} C ${cx},${prev.feeY} ${cx},${pt.feeY} ${pt.x},${pt.feeY}`;
        }, "");

        const profitAreaPath =
            points.length > 0
                ? `${profitLinePath} L ${points[points.length - 1].x},${zeroY} L ${points[0].x},${zeroY} Z`
                : "";

        const avgFeeY = toY(insights.avgFee);

        return {
            width,
            height,
            padLeft,
            padRight,
            padTop,
            padBottom,
            plotW,
            plotH,
            zeroY,
            avgFeeY,
            yTicks,
            points,
            profitLinePath,
            profitAreaPath,
        };
    }, [dailyData, mode, insights.avgFee]);

    const activeDay = activeIdx !== null && dailyData[activeIdx] ? dailyData[activeIdx] : dailyData[dailyData.length - 1] || null;
    const activeDonutItem = composition.segments.find((s) => s.key === hoveredSegment) || null;

    const totalFeeNum = Number(totals.totalFee || 0);
    const totalExpenseNum = Math.abs(Number(totals.totalExpense || 0));
    const grossFeeNum = totalFeeNum + totalExpenseNum;
    const netMarginRatio = grossFeeNum > 0 ? Math.max(0, Math.min(100, Math.round((totalFeeNum / grossFeeNum) * 100))) : 0;

    if (isLoading) {
        return (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4 animate-pulse">
                    <div className="flex justify-between items-center">
                        <div className="h-5 w-48 bg-slate-200 dark:bg-slate-800 rounded-lg" />
                        <div className="h-8 w-52 bg-slate-100 dark:bg-slate-800 rounded-xl" />
                    </div>
                    <div className="h-60 w-full bg-slate-100 dark:bg-slate-800/60 rounded-xl" />
                </div>
                <div className="lg:col-span-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4 animate-pulse">
                    <div className="h-5 w-40 bg-slate-200 dark:bg-slate-800 rounded-lg" />
                    <div className="h-36 w-36 mx-auto rounded-full bg-slate-100 dark:bg-slate-800/60" />
                    <div className="space-y-2">
                        <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded" />
                        <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded" />
                    </div>
                </div>
            </div>
        );
    }

    if (dailyData.length === 0) {
        return null;
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* ── 1. GRAFIK TREN HARIAN (8 KOLOM DESKTOP) ── */}
            <div className="lg:col-span-8 rounded-2xl border border-slate-200/80 bg-white dark:bg-slate-900 dark:border-slate-800 p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-4">
                {/* Header & Switcher */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                            <BarChart3 className="h-4 w-4 text-indigo-500" />
                            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                Grafik Tren Harian Cabang
                            </h3>
                            {periodLabel && (
                                <span className="hidden sm:inline-block text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                    {periodLabel}
                                </span>
                            )}
                        </div>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500">
                            Arahkan kursor atau ketuk titik tanggal untuk melihat rincian harian
                        </p>
                    </div>

                    {/* Segmented Mode Switcher */}
                    <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/60 dark:border-slate-800 self-start sm:self-auto">
                        {CHART_MODES.map((m) => {
                            const IconComp = m.icon;
                            const isActive = mode === m.id;
                            return (
                                <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => setMode(m.id)}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                                        isActive
                                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                                            : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                                    }`}
                                >
                                    <IconComp className="h-3 w-3 shrink-0" />
                                    <span>{m.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Strip Detail Hari Terpilih / Hover */}
                {activeDay && (
                    <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-mono text-[11px] font-bold">
                                {formatShortIndoDate(activeDay.date, true)}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                                {formatNumber(activeDay.trx)} Trx
                            </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px]">
                            {mode === "profit" && (
                                <>
                                    <span className="flex items-center gap-1.5">
                                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                        <span className="text-slate-500 dark:text-slate-400 font-sans">Laba:</span>
                                        <strong className="text-emerald-600 dark:text-emerald-400">{formatRupiah(activeDay.fee)}</strong>
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <span className="h-2 w-2 rounded-full bg-rose-500" />
                                        <span className="text-slate-500 dark:text-slate-400 font-sans">Biaya:</span>
                                        <strong className="text-rose-600 dark:text-rose-400">{formatRupiah(activeDay.expense)}</strong>
                                    </span>
                                </>
                            )}

                            {mode === "volume" && (
                                <>
                                    <span className="flex items-center gap-1.5">
                                        <span className="h-2 w-2 rounded-full bg-sky-500" />
                                        <span className="text-slate-500 dark:text-slate-400 font-sans">Transfer:</span>
                                        <strong className="text-sky-600 dark:text-sky-400">{formatRupiah(activeDay.transfer)}</strong>
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <span className="h-2 w-2 rounded-full bg-amber-500" />
                                        <span className="text-slate-500 dark:text-slate-400 font-sans">Tarik Tunai:</span>
                                        <strong className="text-amber-600 dark:text-amber-400">{formatRupiah(activeDay.tarikTunai)}</strong>
                                    </span>
                                </>
                            )}

                            {mode === "trx" && (
                                <>
                                    <span className="flex items-center gap-1.5">
                                        <span className="h-2 w-2 rounded-full bg-indigo-500" />
                                        <span className="text-slate-500 dark:text-slate-400 font-sans">Volume Trx:</span>
                                        <strong className="text-indigo-600 dark:text-indigo-400">{formatNumber(activeDay.trx)} transaksi</strong>
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <span className="text-slate-500 dark:text-slate-400 font-sans">Laba:</span>
                                        <strong className="text-emerald-600 dark:text-emerald-400">{formatRupiah(activeDay.fee)}</strong>
                                    </span>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {/* SVG Interactive Canvas */}
                <div className="relative w-full overflow-x-auto">
                    <div className="min-w-125 sm:min-w-0">
                        <svg
                            viewBox={`0 0 ${svgLayout.width} ${svgLayout.height}`}
                            className="w-full h-56 sm:h-60 select-none overflow-visible"
                            onMouseLeave={() => setActiveIdx(null)}
                        >
                            <defs>
                                <linearGradient id={`profitGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
                                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                                </linearGradient>
                                <linearGradient id={`trxGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#6366f1" stopOpacity="0.9" />
                                    <stop offset="100%" stopColor="#6366f1" stopOpacity="0.45" />
                                </linearGradient>
                            </defs>

                            {/* Horizontal Grid Lines & Y-Axis Labels */}
                            {svgLayout.yTicks.map((tick, idx) => (
                                <g key={idx}>
                                    <line
                                        x1={svgLayout.padLeft}
                                        x2={svgLayout.width - svgLayout.padRight}
                                        y1={tick.y}
                                        y2={tick.y}
                                        strokeDasharray={idx === 0 ? undefined : "3 3"}
                                        className="stroke-slate-200/80 dark:stroke-slate-800"
                                        strokeWidth="1"
                                    />
                                    <text
                                        x={svgLayout.padLeft - 8}
                                        y={tick.y + 3.5}
                                        textAnchor="end"
                                        className="fill-slate-400 dark:fill-slate-500 text-[9.5px] font-mono"
                                    >
                                        {mode === "trx" ? Math.round(tick.val) : formatNumberToK(Math.round(tick.val))}
                                    </text>
                                </g>
                            ))}

                            {/* Active Column Highlight Band */}
                            {activeIdx !== null && svgLayout.points[activeIdx] && (
                                <rect
                                    x={svgLayout.points[activeIdx].colX + 1}
                                    y={svgLayout.padTop}
                                    width={Math.max(4, svgLayout.points[activeIdx].colW - 2)}
                                    height={svgLayout.plotH}
                                    rx="6"
                                    className="fill-slate-100/80 dark:fill-slate-800/50"
                                />
                            )}

                            {/* ── MODE 1: PROFIT (AREA + LINE) & EXPENSE BARS ── */}
                            {mode === "profit" && (
                                <>
                                    {/* Garis Rata-Rata Laba Harian */}
                                    {insights.avgFee > 0 && (
                                        <line
                                            x1={svgLayout.padLeft}
                                            x2={svgLayout.width - svgLayout.padRight}
                                            y1={svgLayout.avgFeeY}
                                            y2={svgLayout.avgFeeY}
                                            stroke="#10b981"
                                            strokeOpacity="0.45"
                                            strokeWidth="1.2"
                                            strokeDasharray="5 4"
                                        />
                                    )}

                                    {/* Expense Bars */}
                                    {svgLayout.points.map((pt) => {
                                        const barW = Math.min(12, Math.max(4, pt.colW * 0.36));
                                        const barH = Math.max(0, svgLayout.zeroY - pt.expenseY);
                                        if (pt.expense <= 0 || barH <= 0) return null;
                                        return (
                                            <rect
                                                key={`exp-${pt.date}`}
                                                x={pt.x - barW / 2}
                                                y={pt.expenseY}
                                                width={barW}
                                                height={barH}
                                                rx="3"
                                                fill="#f43f5e"
                                                fillOpacity={activeIdx === pt.idx ? 0.85 : 0.45}
                                            />
                                        );
                                    })}

                                    {/* Profit Area & Line */}
                                    <motion.path
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        transition={{ duration: 0.4 }}
                                        d={svgLayout.profitAreaPath}
                                        fill={`url(#profitGrad-${uid})`}
                                    />
                                    <motion.path
                                        initial={{ pathLength: 0 }}
                                        animate={{ pathLength: 1 }}
                                        transition={{ duration: 0.8, ease: "easeOut" }}
                                        d={svgLayout.profitLinePath}
                                        fill="none"
                                        stroke="#10b981"
                                        strokeWidth="2.5"
                                        strokeLinecap="round"
                                    />

                                    {/* Data Points */}
                                    {svgLayout.points.map((pt) => {
                                        const isSelected = activeIdx === pt.idx;
                                        return (
                                            <circle
                                                key={`pt-${pt.date}`}
                                                cx={pt.x}
                                                cy={pt.feeY}
                                                r={isSelected ? 5 : 3.2}
                                                className="fill-emerald-500 stroke-white dark:stroke-slate-900 transition-all"
                                                strokeWidth={isSelected ? 2.5 : 1.8}
                                            />
                                        );
                                    })}
                                </>
                            )}

                            {/* ── MODE 2: TRANSFER VS TARIK TUNAI (GROUPED BARS) ── */}
                            {mode === "volume" &&
                                svgLayout.points.map((pt) => {
                                    const groupW = Math.min(26, Math.max(6, pt.colW * 0.68));
                                    const singleW = Math.max(2.5, (groupW - 2) / 2);
                                    const transferH = Math.max(0, svgLayout.zeroY - pt.transferY);
                                    const tarikH = Math.max(0, svgLayout.zeroY - pt.tarikY);

                                    return (
                                        <g key={`vol-${pt.date}`}>
                                            {transferH > 0 && (
                                                <rect
                                                    x={pt.x - groupW / 2}
                                                    y={pt.transferY}
                                                    width={singleW}
                                                    height={transferH}
                                                    rx="2.5"
                                                    fill="#0ea5e9"
                                                    fillOpacity={activeIdx === null || activeIdx === pt.idx ? 0.92 : 0.45}
                                                />
                                            )}
                                            {tarikH > 0 && (
                                                <rect
                                                    x={pt.x - groupW / 2 + singleW + 2}
                                                    y={pt.tarikY}
                                                    width={singleW}
                                                    height={tarikH}
                                                    rx="2.5"
                                                    fill="#f59e0b"
                                                    fillOpacity={activeIdx === null || activeIdx === pt.idx ? 0.92 : 0.45}
                                                />
                                            )}
                                        </g>
                                    );
                                })}

                            {/* ── MODE 3: JUMLAH TRANSAKSI HARIAN ── */}
                            {mode === "trx" &&
                                svgLayout.points.map((pt) => {
                                    const barW = Math.min(20, Math.max(5, pt.colW * 0.55));
                                    const barH = Math.max(0, svgLayout.zeroY - pt.trxY);
                                    return (
                                        <rect
                                            key={`trx-${pt.date}`}
                                            x={pt.x - barW / 2}
                                            y={pt.trxY}
                                            width={barW}
                                            height={barH}
                                            rx="4"
                                            fill={`url(#trxGrad-${uid})`}
                                            fillOpacity={activeIdx === null || activeIdx === pt.idx ? 1 : 0.45}
                                        />
                                    );
                                })}

                            {/* X-Axis Day Labels */}
                            {svgLayout.points.map((pt, idx) => {
                                const showLabel =
                                    svgLayout.points.length <= 16 ||
                                    idx === 0 ||
                                    idx === svgLayout.points.length - 1 ||
                                    idx % 2 === 0 ||
                                    activeIdx === idx;
                                if (!showLabel) return null;
                                return (
                                    <text
                                        key={`lbl-${pt.date}`}
                                        x={pt.x}
                                        y={svgLayout.height - 8}
                                        textAnchor="middle"
                                        className={`text-[9.5px] font-mono ${
                                            activeIdx === idx
                                                ? "fill-indigo-600 dark:fill-indigo-400 font-bold"
                                                : "fill-slate-400 dark:fill-slate-500"
                                        }`}
                                    >
                                        {pt.dayLabel}
                                    </text>
                                );
                            })}

                            {/* Invisible Full-Height Hit Targets untuk Hover & Touch */}
                            {svgLayout.points.map((pt) => (
                                <rect
                                    key={`hit-${pt.date}`}
                                    x={pt.colX}
                                    y={svgLayout.padTop}
                                    width={pt.colW}
                                    height={svgLayout.plotH + 22}
                                    fill="transparent"
                                    className="cursor-pointer"
                                    onMouseEnter={() => setActiveIdx(pt.idx)}
                                    onClick={() => setActiveIdx(pt.idx)}
                                />
                            ))}
                        </svg>
                    </div>
                </div>

                {/* Footer Insight Badges */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                    <div className="flex flex-wrap items-center gap-3 text-slate-500 dark:text-slate-400">
                        {mode === "profit" && (
                            <>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Laba Bersih
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/70" /> Biaya (Expense)
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-3.5 border-t border-dashed border-emerald-500" /> Rata-rata ({formatNumberToK(insights.avgFee)}/hr)
                                </span>
                            </>
                        )}
                        {mode === "volume" && (
                            <>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> Transfer Uang
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Tarik Tunai
                                </span>
                            </>
                        )}
                        {mode === "trx" && (
                            <span className="inline-flex items-center gap-1.5">
                                <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" /> Frekuensi Transaksi Harian ({dailyData.length} hari aktif)
                            </span>
                        )}
                    </div>

                    {insights.bestDay && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                            <Award className="h-3.5 w-3.5 shrink-0" />
                            <span>
                                Laba Tertinggi: {formatShortIndoDate(insights.bestDay.date)} ({formatNumberToK(insights.bestDay.fee)})
                            </span>
                        </div>
                    )}
                </div>
            </div>

            {/* ── 2. KOMPOSISI OMZET & EFISIENSI LABA (4 KOLOM DESKTOP) ── */}
            <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 bg-white dark:bg-slate-900 dark:border-slate-800 p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <PieChart className="h-4 w-4 text-indigo-500" />
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Komposisi Perputaran</h3>
                    </div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Omzet Layanan</span>
                </div>

                {/* SVG Donut Chart */}
                <div className="flex items-center justify-center py-1">
                    <div className="relative w-38 h-38 flex items-center justify-center">
                        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                            <circle
                                cx="70"
                                cy="70"
                                r={composition.radius}
                                fill="none"
                                strokeWidth="16"
                                className="stroke-slate-100 dark:stroke-slate-800"
                            />
                            {composition.segments.map((seg) => {
                                if (seg.pct <= 0) return null;
                                const isHovered = hoveredSegment === seg.key;
                                return (
                                    <circle
                                        key={seg.key}
                                        cx="70"
                                        cy="70"
                                        r={composition.radius}
                                        fill="none"
                                        stroke={seg.color}
                                        strokeWidth={isHovered ? "19" : "16"}
                                        strokeDasharray={`${seg.dashLength} ${composition.circumference}`}
                                        strokeDashoffset={seg.dashOffset}
                                        className="transition-all duration-200 cursor-pointer"
                                        strokeOpacity={hoveredSegment && !isHovered ? 0.35 : 1}
                                        onMouseEnter={() => setHoveredSegment(seg.key)}
                                        onMouseLeave={() => setHoveredSegment(null)}
                                    />
                                );
                            })}
                        </svg>

                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
                            <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 truncate max-w-24">
                                {activeDonutItem ? activeDonutItem.label : "Total Omzet"}
                            </span>
                            <span className="text-sm font-black font-mono text-slate-800 dark:text-slate-100">
                                {formatNumberToK(activeDonutItem ? activeDonutItem.value : composition.totalVolume)}
                            </span>
                            {activeDonutItem && (
                                <span className={`text-[10px] font-bold font-mono ${activeDonutItem.textClass}`}>
                                    {activeDonutItem.pct.toFixed(1)}%
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                {/* Legend Breakdown */}
                <div className="space-y-1.5">
                    {composition.segments.map((seg) => (
                        <div
                            key={seg.key}
                            onMouseEnter={() => setHoveredSegment(seg.key)}
                            onMouseLeave={() => setHoveredSegment(null)}
                            className={`flex items-center justify-between text-xs px-2.5 py-1.5 rounded-xl transition-colors cursor-pointer ${
                                hoveredSegment === seg.key
                                    ? "bg-slate-100 dark:bg-slate-800"
                                    : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                            }`}
                        >
                            <div className="flex items-center gap-2 min-w-0">
                                <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${seg.dotClass}`} />
                                <span className="font-medium text-slate-600 dark:text-slate-300 truncate">{seg.label}</span>
                            </div>
                            <div className="flex items-center gap-2 font-mono shrink-0">
                                <span className="font-semibold text-slate-800 dark:text-slate-100">{formatNumberToK(seg.value)}</span>
                                <span className="text-[10px] text-slate-400 w-11 text-right">{seg.pct.toFixed(1)}%</span>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Rasio Efisiensi Laba Kotor vs Biaya */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
                            <Activity className="h-3 w-3 text-emerald-500" /> Efisiensi Laba vs Biaya
                        </span>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{netMarginRatio}% Bersih</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-rose-100 dark:bg-rose-950/50 overflow-hidden flex">
                        <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${netMarginRatio}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                        <span>Laba: {formatNumberToK(totalFeeNum)}</span>
                        <span>Biaya: {formatNumberToK(totalExpenseNum)}</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
