"use client";

import { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import Modal from "@/app/components/Modal";
import axios from "@/app/utils/axios";
import { formatNumber, todayDate } from "@/app/utils/format";
import {
    AlertCircle,
    CheckCircle2,
    Download,
    FileSpreadsheet,
    Loader2,
    RotateCcw,
    Search,
    Trash2,
    Upload,
    X,
} from "lucide-react";

const normalizeKey = (str) =>
    String(str || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

const pickField = (normRow, candidateKeys) => {
    for (const key of candidateKeys) {
        if (normRow[key] !== undefined && normRow[key] !== null && String(normRow[key]).trim() !== "") {
            return normRow[key];
        }
    }
    return undefined;
};

export default function StockOpnameImportModal({ isOpen, onClose, products = [], notification, mutate }) {
    const fileInputRef = useRef(null);
    const [fileName, setFileName] = useState("");
    const [rows, setRows] = useState([]); // [{ rowNum, productId, code, name, category, systemStock, physicalStock, valid, reason }]
    const [viewFilter, setViewFilter] = useState("all"); // "all" | "changed" | "invalid"
    const [searchTerm, setSearchTerm] = useState("");
    const [note, setNote] = useState("");
    const [parseError, setParseError] = useState("");
    const [submitting, setSubmitting] = useState(false);

    // Lookup maps berdasarkan ID, Kode Produk, dan Nama Produk
    const productLookups = useMemo(() => {
        const byId = new Map();
        const byCode = new Map();
        const byName = new Map();

        (products || []).forEach((p) => {
            if (!p?.id) return;
            byId.set(Number(p.id), p);
            if (p.code) byCode.set(String(p.code).trim().toLowerCase(), p);
            if (p.name) byName.set(String(p.name).trim().toLowerCase(), p);
        });

        return { byId, byCode, byName };
    }, [products]);

    const resetImportState = () => {
        setFileName("");
        setRows([]);
        setViewFilter("all");
        setSearchTerm("");
        setParseError("");
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const handleClose = () => {
        if (submitting) return;
        resetImportState();
        setNote("");
        onClose?.();
    };

    // 1. Download Template Excel berisi seluruh produk saat ini
    const handleDownloadTemplate = () => {
        const sorted = [...(products || [])].sort((a, b) => {
            const catCmp = String(a.category || "").localeCompare(String(b.category || ""));
            if (catCmp !== 0) return catCmp;
            return String(a.name || "").localeCompare(String(b.name || ""));
        });

        const templateRows = sorted.map((p) => {
            const currentStock = Number(p.end_stock ?? 0);
            return {
                ID: p.id,
                "Kode Produk": p.code || "",
                "Nama Produk": p.name || "",
                Kategori: p.category || "",
                "Stok Sistem": currentStock,
                "Stok Fisik": currentStock,
            };
        });

        const ws = XLSX.utils.json_to_sheet(
            templateRows.length > 0
                ? templateRows
                : [
                      {
                          ID: 1,
                          "Kode Produk": "ACC0001",
                          "Nama Produk": "Contoh Produk",
                          Kategori: "Accessories",
                          "Stok Sistem": 0,
                          "Stok Fisik": 10,
                      },
                  ],
        );

        ws["!cols"] = [
            { wch: 8 },
            { wch: 15 },
            { wch: 36 },
            { wch: 18 },
            { wch: 14 },
            { wch: 14 },
        ];

        const guideSheet = XLSX.utils.json_to_sheet([
            { Kolom: "ID / Kode Produk / Nama Produk", Keterangan: "Digunakan untuk mencocokkan produk (jangan ubah ID atau Kode Produk)." },
            { Kolom: "Stok Sistem", Keterangan: "Informasi stok tercatat saat template diunduh (hanya referensi)." },
            { Kolom: "Stok Fisik", Keterangan: "Isi dengan jumlah stok fisik aktual hasil perhitungan Stock Opname (angka bulat)." },
        ]);
        guideSheet["!cols"] = [{ wch: 30 }, { wch: 72 }];

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Stock_Opname");
        XLSX.utils.book_append_sheet(wb, guideSheet, "Panduan");
        XLSX.writeFile(wb, `Template_Stock_Opname_${todayDate()}.xlsx`);
    };

    // 2. Parse File Excel / CSV yang diunggah
    const handleFileUpload = (e) => {
        const uploadedFile = e.target.files?.[0];
        if (!uploadedFile) return;

        setParseError("");
        setFileName(uploadedFile.name);

        const reader = new FileReader();
        reader.onload = (evt) => {
            try {
                const bstr = evt.target?.result;
                const workbook = XLSX.read(bstr, { type: "binary" });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                const rawJson = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

                if (!Array.isArray(rawJson) || rawJson.length === 0) {
                    setParseError("File Excel kosong atau tidak memiliki baris data.");
                    setRows([]);
                    return;
                }

                // Gunakan Map untuk deduplikasi produk ganda (baris bawah menimpa baris atas) + simpan baris invalid
                const validByProductId = new Map();
                const invalidList = [];

                rawJson.forEach((rawRow, idx) => {
                    const excelRowNum = idx + 2; // baris 1 adalah header
                    const norm = {};
                    Object.entries(rawRow).forEach(([k, v]) => {
                        norm[normalizeKey(k)] = v;
                    });

                    const rawId = pickField(norm, ["id", "productid", "idproduk"]);
                    const rawCode = pickField(norm, ["kodeproduk", "kode", "code", "sku"]);
                    const rawName = pickField(norm, ["namaproduk", "nama", "name", "productname", "produk"]);

                    // Prioritaskan kolom Stok Fisik / Opname sebelum fallback ke kolom Stok umum
                    const rawPhysical =
                        pickField(norm, [
                            "stokfisik",
                            "stockfisik",
                            "stokopname",
                            "stockopname",
                            "stokaktual",
                            "stockaktual",
                            "stokakhir",
                            "fisik",
                            "opname",
                        ]) ?? pickField(norm, ["stok", "stock", "qty", "jumlahstok", "jumlah"]);

                    // Abaikan baris yang benar-benar kosong
                    if (rawId === undefined && rawCode === undefined && rawName === undefined && rawPhysical === undefined) {
                        return;
                    }

                    let matchedProduct = null;
                    if (rawId !== undefined && !isNaN(Number(rawId))) {
                        matchedProduct = productLookups.byId.get(Number(rawId)) || null;
                    }
                    if (!matchedProduct && rawCode !== undefined) {
                        matchedProduct = productLookups.byCode.get(String(rawCode).trim().toLowerCase()) || null;
                    }
                    if (!matchedProduct && rawName !== undefined) {
                        matchedProduct = productLookups.byName.get(String(rawName).trim().toLowerCase()) || null;
                    }

                    if (!matchedProduct) {
                        invalidList.push({
                            key: `inv-${excelRowNum}`,
                            rowNum: excelRowNum,
                            code: rawCode ? String(rawCode) : "-",
                            name: rawName ? String(rawName) : `ID: ${rawId ?? "-"}`,
                            valid: false,
                            reason: "Produk tidak ditemukan di database",
                        });
                        return;
                    }

                    const cleanedNum = String(rawPhysical ?? "")
                        .trim()
                        .replace(/,/g, "");
                    const parsedStock = cleanedNum !== "" && !isNaN(Number(cleanedNum)) ? Math.round(Number(cleanedNum)) : NaN;

                    if (isNaN(parsedStock)) {
                        invalidList.push({
                            key: `inv-${excelRowNum}`,
                            rowNum: excelRowNum,
                            code: matchedProduct.code || "-",
                            name: matchedProduct.name,
                            valid: false,
                            reason: "Kolom Stok Fisik kosong atau bukan angka",
                        });
                        return;
                    }

                    validByProductId.set(Number(matchedProduct.id), {
                        key: `prod-${matchedProduct.id}`,
                        rowNum: excelRowNum,
                        productId: Number(matchedProduct.id),
                        code: matchedProduct.code || "",
                        name: matchedProduct.name,
                        category: matchedProduct.category || "-",
                        systemStock: Number(matchedProduct.end_stock ?? 0),
                        physicalStock: parsedStock,
                        valid: true,
                    });
                });

                const mergedRows = [...Array.from(validByProductId.values()), ...invalidList];
                if (mergedRows.length === 0) {
                    setParseError("Tidak ditemukan kolom yang sesuai. Pastikan menggunakan Template Stock Opname.");
                }
                setRows(mergedRows);

                // Jika ada baris yang berubah, tampilkan "all" atau otomatis memudahkan review
                const hasDiff = Array.from(validByProductId.values()).some((r) => r.physicalStock !== r.systemStock);
                setViewFilter(hasDiff ? "changed" : "all");
            } catch (err) {
                console.error("Gagal membaca file Excel Stock Opname:", err);
                setParseError("Format file tidak dapat dibaca. Pastikan file berformat .xlsx, .xls, atau .csv.");
                setRows([]);
            }
        };

        reader.readAsBinaryString(uploadedFile);
    };

    const handleInlineStockChange = (productId, newValue) => {
        setRows((prev) =>
            prev.map((r) => {
                if (!r.valid || r.productId !== productId) return r;
                const num = newValue === "" || newValue === "-" ? 0 : parseInt(newValue, 10) || 0;
                return { ...r, physicalStock: num };
            }),
        );
    };

    const handleRemoveRow = (rowKey) => {
        setRows((prev) => prev.filter((r) => r.key !== rowKey));
    };

    // Statistik hasil bacaan
    const stats = useMemo(() => {
        let validCount = 0;
        let changedCount = 0;
        let surplusCount = 0;
        let deficitCount = 0;
        let invalidCount = 0;

        rows.forEach((r) => {
            if (!r.valid) {
                invalidCount++;
                return;
            }
            validCount++;
            const diff = r.physicalStock - r.systemStock;
            if (diff !== 0) {
                changedCount++;
                if (diff > 0) surplusCount++;
                else deficitCount++;
            }
        });

        return { validCount, changedCount, surplusCount, deficitCount, invalidCount };
    }, [rows]);

    const displayedRows = useMemo(() => {
        return rows.filter((r) => {
            if (viewFilter === "changed" && (!r.valid || r.physicalStock === r.systemStock)) return false;
            if (viewFilter === "invalid" && r.valid) return false;
            if (searchTerm.trim()) {
                const q = searchTerm.toLowerCase();
                const matchName = String(r.name || "").toLowerCase().includes(q);
                const matchCode = String(r.code || "").toLowerCase().includes(q);
                const matchCat = String(r.category || "").toLowerCase().includes(q);
                if (!matchName && !matchCode && !matchCat) return false;
            }
            return true;
        });
    }, [rows, viewFilter, searchTerm]);

    const handleSubmitOpname = async (e) => {
        e.preventDefault();
        const validItems = rows
            .filter((r) => r.valid)
            .map((r) => ({
                product_id: r.productId,
                stock: Number(r.physicalStock),
            }));

        if (validItems.length === 0) {
            setParseError("Tidak ada baris produk valid untuk disimpan.");
            return;
        }

        setSubmitting(true);
        setParseError("");
        try {
            const response = await axios.post("/api/products/import-stock-opname", {
                items: validItems,
                note: note.trim() || undefined,
            });
            notification?.(response.data?.message || "Stock Opname berhasil disimpan.");
            await mutate?.();
            resetImportState();
            setNote("");
            onClose?.();
        } catch (err) {
            const msg =
                Object.values(err.response?.data?.errors || {})?.[0]?.[0] ||
                err.response?.data?.message ||
                "Gagal menyimpan data Stock Opname.";
            setParseError(msg);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleClose}
            title="Import Excel Stock Opname"
            maxWidth="max-w-3xl"
            fullscreenOnMobile={false}
        >
            <form onSubmit={handleSubmitOpname} className="space-y-4 text-xs">
                {/* Step 1: Download Template & Upload Area */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                    <div className="space-y-0.5">
                        <p className="font-bold text-slate-800 dark:text-slate-100">
                            1. Unduh Template Produk Aktif ({products.length} produk)
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Isi kolom <strong>Stok Fisik</strong> di Excel sesuai hasil hitung fisik, lalu unggah kembali.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleDownloadTemplate}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 font-semibold shadow-2xs transition-colors cursor-pointer shrink-0"
                    >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download Template Excel</span>
                    </button>
                </div>

                {/* Upload Dropzone / File Trigger */}
                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileUpload}
                    className="hidden"
                />

                {rows.length === 0 ? (
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 rounded-2xl p-8 text-center cursor-pointer bg-white dark:bg-slate-900/50 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/15 transition-all space-y-2"
                    >
                        <div className="mx-auto h-11 w-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                            <Upload className="h-5 w-5" />
                        </div>
                        <div>
                            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                Klik untuk pilih file Excel Stock Opname
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                                Mendukung format .xlsx, .xls, atau .csv
                            </p>
                        </div>
                    </div>
                ) : (
                    /* File Active Bar */
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/50">
                        <div className="flex items-center gap-2 min-w-0">
                            <FileSpreadsheet className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">{fileName}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                            >
                                Ganti File
                            </button>
                            <button
                                type="button"
                                onClick={resetImportState}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 text-[11px] font-semibold hover:bg-rose-100 cursor-pointer"
                            >
                                <RotateCcw className="h-3 w-3" /> Reset
                            </button>
                        </div>
                    </div>
                )}

                {parseError && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 flex items-center gap-2 font-medium">
                        <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                        <span>{parseError}</span>
                    </div>
                )}

                {/* Step 2: Preview & Selisih Table */}
                {rows.length > 0 && (
                    <div className="space-y-3">
                        {/* Summary Chips */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">Produk Terbaca</span>
                                <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-100">{stats.validCount} item</span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-900/40">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block">Ada Selisih</span>
                                <span className="text-sm font-bold font-mono text-indigo-700 dark:text-indigo-300">{stats.changedCount} item</span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-900/40">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">Stok Lebih (+)</span>
                                <span className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-300">{stats.surplusCount} item</span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-900/40">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400 block">Stok Kurang (-)</span>
                                <span className="text-sm font-bold font-mono text-rose-700 dark:text-rose-300">{stats.deficitCount} item</span>
                            </div>
                        </div>

                        {/* Filter & Search Bar */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 self-start">
                                <button
                                    type="button"
                                    onClick={() => setViewFilter("changed")}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                                        viewFilter === "changed"
                                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                                            : "text-slate-500 dark:text-slate-400"
                                    }`}
                                >
                                    Selisih ({stats.changedCount})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewFilter("all")}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                                        viewFilter === "all"
                                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                                            : "text-slate-500 dark:text-slate-400"
                                    }`}
                                >
                                    Semua ({rows.length})
                                </button>
                                {stats.invalidCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setViewFilter("invalid")}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                                            viewFilter === "invalid"
                                                ? "bg-rose-600 text-white shadow-2xs"
                                                : "text-rose-600 dark:text-rose-400"
                                        }`}
                                    >
                                        Tidak Cocok ({stats.invalidCount})
                                    </button>
                                )}
                            </div>

                            <div className="relative flex-1 sm:max-w-xs">
                                <Search className="absolute inset-y-0 left-2.5 my-auto h-3.5 w-3.5 text-slate-400" />
                                <input
                                    type="text"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    placeholder="Cari di preview..."
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-1.5 pl-8 pr-7 text-xs text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/25"
                                />
                                {searchTerm && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchTerm("")}
                                        className="absolute inset-y-0 right-2 my-auto text-slate-400 hover:text-slate-600 cursor-pointer"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Preview Table */}
                        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                            <div className="max-h-68 overflow-y-auto overflow-x-auto">
                                <table className="w-full border-collapse text-left text-xs">
                                    <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                        <tr>
                                            <th className="px-3.5 py-2.5">Produk</th>
                                            <th className="px-3 py-2.5 text-right">Sistem</th>
                                            <th className="px-3 py-2.5 text-center w-28">Stok Fisik</th>
                                            <th className="px-3 py-2.5 text-right">Selisih</th>
                                            <th className="px-2.5 py-2.5 text-center w-10"></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                                        {displayedRows.length > 0 ? (
                                            displayedRows.map((row) => {
                                                if (!row.valid) {
                                                    return (
                                                        <tr key={row.key} className="bg-rose-50/50 dark:bg-rose-950/20">
                                                            <td className="px-3.5 py-2.5" colSpan={4}>
                                                                <p className="font-semibold text-rose-700 dark:text-rose-300">
                                                                    Baris #{row.rowNum}: {row.name} ({row.code})
                                                                </p>
                                                                <span className="text-[10px] text-rose-600 dark:text-rose-400">
                                                                    Dilewati — {row.reason}
                                                                </span>
                                                            </td>
                                                            <td className="px-2.5 py-2.5 text-center">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleRemoveRow(row.key)}
                                                                    className="p-1 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    );
                                                }

                                                const diff = row.physicalStock - row.systemStock;

                                                return (
                                                    <tr key={row.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                                        <td className="px-3.5 py-2">
                                                            <p className="font-semibold text-slate-800 dark:text-slate-100">{row.name}</p>
                                                            <span className="text-[10px] font-mono text-slate-400">
                                                                {row.code ? `#${row.code} • ` : ""}
                                                                {row.category}
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-2 text-right font-mono text-slate-500 dark:text-slate-400">
                                                            {formatNumber(row.systemStock)}
                                                        </td>
                                                        <td className="px-3 py-2 text-center">
                                                            <input
                                                                type="number"
                                                                value={row.physicalStock}
                                                                onChange={(e) => handleInlineStockChange(row.productId, e.target.value)}
                                                                className="w-22 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-center font-mono font-bold text-slate-800 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                                                            />
                                                        </td>
                                                        <td className="px-3 py-2 text-right font-mono font-bold whitespace-nowrap">
                                                            {diff === 0 ? (
                                                                <span className="text-slate-400 font-normal">Sesuai (0)</span>
                                                            ) : diff > 0 ? (
                                                                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                                                                    +{formatNumber(diff)}
                                                                </span>
                                                            ) : (
                                                                <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
                                                                    {formatNumber(diff)}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-2.5 py-2 text-center">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemoveRow(row.key)}
                                                                title="Hapus baris ini dari daftar import"
                                                                className="p-1 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        ) : (
                                            <tr>
                                                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                                                    {viewFilter === "changed"
                                                        ? "Seluruh stok fisik sama persis dengan stok sistem (tidak ada selisih)."
                                                        : "Tidak ada baris yang cocok dengan pencarian."}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Catatan Opsional */}
                        <div className="space-y-1">
                            <label htmlFor="opname-note" className="block font-semibold text-slate-600 dark:text-slate-300">
                                Catatan Stock Opname <span className="font-normal text-slate-400">(Opsional — tercatat di Log Aktivitas)</span>
                            </label>
                            <input
                                id="opname-note"
                                type="text"
                                maxLength={160}
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="Contoh: Stock Opname Rutin Gudang / Aksesoris"
                                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/25"
                            />
                        </div>
                    </div>
                )}

                {/* Modal Footer Actions */}
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                        type="button"
                        disabled={submitting}
                        onClick={handleClose}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                    >
                        Batal
                    </button>
                    <button
                        type="submit"
                        disabled={submitting || stats.validCount === 0}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                <span>Menyimpan Opname...</span>
                            </>
                        ) : (
                            <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Simpan Stock Opname ({stats.changedCount} berubah)</span>
                            </>
                        )}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
