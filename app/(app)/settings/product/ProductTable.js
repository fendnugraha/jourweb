"use client";
import Modal from "@/app/components/Modal";
import Notification from "@/app/components/Notification";
import { useCategoryProducts } from "@/app/hooks/useCategoryProduct";
import useProducts from "@/app/hooks/useProducts";
import axios from "@/app/utils/axios";
import { formatNumber } from "@/app/utils/format";
import {
    Box,
    Coins,
    DollarSign,
    Edit2,
    FileSpreadsheet,
    Layers,
    Loader2,
    Minus,
    Package,
    Plus,
    Search,
    ShieldCheck,
    Tag,
    X,
} from "lucide-react";
import { useState } from "react";
import CreateProduct from "./CreateProduct";
import EditProduct from "./EditProduct";
import StockOpnameImportModal from "./StockOpnameImportModal";
import Dropdown from "@/app/components/Dropdown";

function QuickStockModalContent({ product, isModalOpen, notification, mutate }) {
    const currentStock = Number(product?.end_stock ?? 0);
    const [mode, setMode] = useState("adjust"); // "adjust" | "set"
    const [deltaInput, setDeltaInput] = useState("");
    const [exactInput, setExactInput] = useState(String(currentStock));
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");

    const parsedDelta = deltaInput === "" || deltaInput === "-" ? 0 : parseInt(deltaInput, 10) || 0;
    const parsedExact = exactInput === "" || exactInput === "-" ? 0 : parseInt(exactInput, 10) || 0;
    const finalStock = mode === "adjust" ? currentStock + parsedDelta : parsedExact;

    const applyQuickDelta = (amt) => {
        setMode("adjust");
        setDeltaInput(String(parsedDelta + amt));
        setErrorMsg("");
    };

    const handleSaveStock = async (e) => {
        e.preventDefault();
        setErrorMsg("");

        if (isNaN(finalStock)) {
            setErrorMsg("Jumlah stok tidak valid.");
            return;
        }

        setSaving(true);
        try {
            const response = await axios.put(`/api/products/${product.id}`, {
                stock_only: true,
                stock: finalStock,
            });
            notification(response.data?.message || "Stok produk berhasil diperbarui.");
            await mutate?.();
            isModalOpen(false);
        } catch (err) {
            const msg =
                err.response?.data?.errors?.stock?.[0] ||
                err.response?.data?.message ||
                "Gagal memperbarui stok produk.";
            setErrorMsg(msg);
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={handleSaveStock} className="space-y-4 text-xs">
            {/* Info Produk */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between gap-3">
                <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        {product?.category || "Produk"} {product?.code ? `• ${product.code}` : ""}
                    </span>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{product?.name}</p>
                </div>
                <div className="text-right shrink-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Stok Saat Ini</span>
                    <span className="text-base font-black font-mono text-indigo-600 dark:text-indigo-400">
                        {formatNumber(currentStock)} pcs
                    </span>
                </div>
            </div>

            {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 font-medium">
                    {errorMsg}
                </div>
            )}

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60">
                <button
                    type="button"
                    onClick={() => setMode("adjust")}
                    className={`py-2 px-3 rounded-lg font-semibold transition-all cursor-pointer ${
                        mode === "adjust"
                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                            : "text-slate-500 dark:text-slate-400"
                    }`}
                >
                    Tambah / Kurangi (+/-)
                </button>
                <button
                    type="button"
                    onClick={() => {
                        setMode("set");
                        setExactInput(String(currentStock));
                    }}
                    className={`py-2 px-3 rounded-lg font-semibold transition-all cursor-pointer ${
                        mode === "set"
                            ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs"
                            : "text-slate-500 dark:text-slate-400"
                    }`}
                >
                    Atur Stok Akhir (Opname)
                </button>
            </div>

            {mode === "adjust" ? (
                <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                        <label htmlFor="stock-delta" className="font-semibold text-slate-600 dark:text-slate-300">
                            Jumlah Perubahan Stok
                        </label>
                        <div className="flex flex-wrap gap-1">
                            {[-5, -1, +5, +10, +25].map((preset) => (
                                <button
                                    key={preset}
                                    type="button"
                                    onClick={() => applyQuickDelta(preset)}
                                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold font-mono transition-colors cursor-pointer ${
                                        preset > 0
                                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                                            : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
                                    }`}
                                >
                                    {preset > 0 ? `+${preset}` : preset}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => applyQuickDelta(-1)}
                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                            <Minus className="h-4 w-4" />
                        </button>
                        <input
                            id="stock-delta"
                            type="number"
                            value={deltaInput}
                            onChange={(e) => setDeltaInput(e.target.value)}
                            placeholder="Contoh: 10 atau -2"
                            className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-center text-base font-bold font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button
                            type="button"
                            onClick={() => applyQuickDelta(1)}
                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                            <Plus className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            ) : (
                <div className="space-y-1.5">
                    <label htmlFor="stock-exact" className="block font-semibold text-slate-600 dark:text-slate-300">
                        Stok Fisik Aktual (pcs)
                    </label>
                    <input
                        id="stock-exact"
                        type="number"
                        required
                        value={exactInput}
                        onChange={(e) => setExactInput(e.target.value)}
                        placeholder="0"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-base font-bold font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                </div>
            )}

            {/* Preview Hasil Akhir */}
            <div className="p-3 rounded-xl border border-indigo-200/70 dark:border-indigo-900/40 bg-indigo-50/60 dark:bg-indigo-950/25 flex items-center justify-between">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Stok Akhir Setelah Disimpan</span>
                <span
                    className={`text-base font-black font-mono ${
                        finalStock <= 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-emerald-600 dark:text-emerald-400"
                    }`}
                >
                    {formatNumber(finalStock)} pcs
                </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                    type="button"
                    disabled={saving}
                    onClick={() => isModalOpen(false)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                >
                    Batal
                </button>
                <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors cursor-pointer disabled:opacity-50"
                >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{saving ? "Menyimpan..." : "Simpan Stok"}</span>
                </button>
            </div>
        </form>
    );
}

const ProductTable = () => {
    const { products = [], mutate } = useProducts();
    const { categoryProducts = [] } = useCategoryProducts();
    const [category, setCategory] = useState("all");
    const [notification, setNotification] = useState(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isOpnameModalOpen, setIsOpnameModalOpen] = useState(false);
    const [modalName, setModalName] = useState("create"); // "create" | "edit" | "stock"
    const [modalTitle, setModalTitle] = useState("");

    const categoryOptions = [
        { value: "all", label: "Semua Kategori" },
        ...categoryProducts.map((cat) => ({ value: cat.name, label: cat.name })),
    ];

    const filteredProducts = products.filter((product) => {
        const matchesSearch =
            product.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            product.code?.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCategory = category === "all" || product.category === category;
        return matchesSearch && matchesCategory;
    });

    const openQuickStockModal = (product) => {
        setSelectedProduct(product);
        setModalTitle("Update Stok Produk");
        setModalName("stock");
        setIsModalOpen(true);
    };

    const openEditModal = (product) => {
        setSelectedProduct(product);
        setModalTitle("Edit Produk");
        setModalName("edit");
        setIsModalOpen(true);
    };

    return (
        <>
            <Notification message={notification} onClose={() => setNotification(null)} />
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between p-4 rounded-xl bg-white border border-slate-100 dark:bg-slate-900 dark:border-slate-800">
                {/* Left Side Filters */}
                <div className="flex-1 grid gap-3 sm:grid-cols-3 max-w-3xl">
                    <div className="relative">
                        <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400 dark:text-slate-500">
                            <Search className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Cari nama atau kode produk..."
                            aria-label="Search stock item list"
                            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => setSearchTerm("")}
                                className="absolute inset-y-0 right-2.5 my-auto text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>
                    <div>
                        <Dropdown
                            id="product-status-filter"
                            label="Filter Kategori"
                            options={categoryOptions}
                            selectedValue={category}
                            onChange={(val) => setCategory(val)}
                            ariaLabel="Filter products by category"
                        />
                    </div>
                </div>

                {/* Action Button */}
                <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center w-full sm:w-auto">
                    <div className="flex items-center gap-2 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 px-3.5 py-2 rounded-xl border border-indigo-100 dark:border-indigo-900/50 text-xs font-bold shrink-0">
                        <Box className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        <span>{filteredProducts?.length || 0}</span>
                        <span className="text-indigo-500/80 font-medium">Produk</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setIsOpnameModalOpen(true)}
                        className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-emerald-500 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-emerald-500 transition-colors cursor-pointer"
                    >
                        <FileSpreadsheet className="h-4 w-4 shrink-0" />
                        <span>Import Opname</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setModalTitle("Tambah Produk Baru");
                            setModalName("create");
                            setIsModalOpen(true);
                        }}
                        className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-indigo-500 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors cursor-pointer"
                    >
                        <Plus className="h-4 w-4 shrink-0" />
                        <span>New Product</span>
                    </button>
                </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                        <thead>
                            <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-950/25">
                                <th scope="col" className="px-5 py-3.5">
                                    <div className="flex items-center gap-1.5">
                                        <Package className="w-3.5 h-3.5" />
                                        <span>Nama Produk</span>
                                    </div>
                                </th>
                                <th scope="col" className="px-5 py-3.5 text-right">
                                    <div className="flex items-center justify-end gap-1.5">
                                        <DollarSign className="w-3.5 h-3.5" />
                                        <span>Harga Jual</span>
                                    </div>
                                </th>
                                <th scope="col" className="px-5 py-3.5 text-right">
                                    <div className="flex items-center justify-end gap-1.5">
                                        <Coins className="w-3.5 h-3.5" />
                                        <span>Harga Modal</span>
                                    </div>
                                </th>
                                <th scope="col" className="px-5 py-3.5 text-center">
                                    <div className="flex items-center justify-center gap-1.5">
                                        <Layers className="w-3.5 h-3.5" />
                                        <span>Stok</span>
                                    </div>
                                </th>
                                <th scope="col" className="px-5 py-3.5 text-center">
                                    <div className="flex items-center justify-center gap-1.5">
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                        <span>Status</span>
                                    </div>
                                </th>
                                <th scope="col" className="px-5 py-3.5 text-center">
                                    Aksi
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800/60">
                            {filteredProducts?.length > 0 ? (
                                filteredProducts.map((product) => {
                                    const stockVal = Number(product.end_stock ?? 0);
                                    const soldVal = Number(product.sold ?? 0);
                                    const isLowStock = stockVal > 0 && stockVal <= 5;
                                    const isZeroOrNeg = stockVal <= 0;

                                    return (
                                        <tr
                                            key={product.id}
                                            className="group hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors duration-150"
                                        >
                                            {/* 1. Nama & Kategori Produk */}
                                            <td className="px-5 py-4">
                                                <div className="font-semibold text-slate-800 dark:text-slate-100">
                                                    {product.name}
                                                </div>
                                                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                                    <Tag className="w-3 h-3 text-slate-400 shrink-0" />
                                                    <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-medium text-slate-600 dark:text-slate-400">
                                                        {product.category || "Uncategorized"}
                                                    </span>
                                                    {product.code && (
                                                        <span className="font-mono text-[10px] text-slate-400">
                                                            #{product.code}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* 2. Price (Harga Jual) */}
                                            <td className="px-5 py-4 text-right font-mono font-medium text-slate-800 dark:text-slate-200">
                                                {formatNumber(product.price)}
                                            </td>

                                            {/* 3. Cost (Harga Modal) */}
                                            <td className="px-5 py-4 text-right font-mono text-slate-500 dark:text-slate-400">
                                                {formatNumber(product.cost)}
                                            </td>

                                            {/* 4. Stock Badge (Klik untuk Quick Edit Stok) */}
                                            <td className="px-5 py-4 text-center">
                                                <div className="inline-flex flex-col items-center gap-0.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => openQuickStockModal(product)}
                                                        title="Klik untuk ubah jumlah stok"
                                                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-mono text-xs font-bold transition-all cursor-pointer hover:scale-[1.03] ${
                                                            isZeroOrNeg
                                                                ? "bg-rose-50 text-rose-700 border-rose-200/80 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/50"
                                                                : isLowStock
                                                                  ? "bg-amber-50 text-amber-700 border-amber-200/80 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50"
                                                                  : "bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50"
                                                        }`}
                                                    >
                                                        <span>{formatNumber(stockVal)} pcs</span>
                                                        <Edit2 className="h-2.5 w-2.5 opacity-60" />
                                                    </button>
                                                    {soldVal > 0 && (
                                                        <span className="text-[10px] text-slate-400 font-mono">
                                                            Terjual: {formatNumber(soldVal)}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* 5. Status Badge */}
                                            <td className="px-5 py-4 text-center">
                                                <span
                                                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                                        product.is_active || product.status === "active"
                                                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200/50 dark:border-emerald-800/50"
                                                            : "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200/50 dark:border-rose-800/50"
                                                    }`}
                                                >
                                                    <span
                                                        className={`h-1.5 w-1.5 rounded-full ${
                                                            product.is_active || product.status === "active"
                                                                ? "bg-emerald-500 animate-pulse"
                                                                : "bg-rose-500"
                                                        }`}
                                                    />
                                                    {product.is_active || product.status === "active" ? "Active" : "Inactive"}
                                                </span>
                                            </td>

                                            {/* 6. Action Buttons */}
                                            <td className="px-5 py-4 text-center">
                                                <div className="inline-flex items-center justify-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => openQuickStockModal(product)}
                                                        className="inline-flex items-center gap-1 rounded-xl border border-emerald-200/70 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
                                                        title="Update Jumlah Stok"
                                                    >
                                                        <Layers className="h-3.5 w-3.5" />
                                                        <span>Stok</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditModal(product)}
                                                        className="inline-flex items-center gap-1 rounded-xl border border-indigo-200/60 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/30 px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-100 dark:text-indigo-400 dark:hover:bg-indigo-900/50 transition-colors cursor-pointer"
                                                    >
                                                        <Edit2 className="h-3.5 w-3.5" />
                                                        <span>Edit</span>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan={6} className="px-6 py-12 text-center text-slate-400 dark:text-slate-500">
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <Package className="w-8 h-8 text-slate-300 dark:text-slate-600 stroke-[1.5]" />
                                            <p className="text-xs font-medium">Tidak ada data produk ditemukan.</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={modalTitle}
                maxWidth="max-w-md"
                fullscreenOnMobile={false}
            >
                {modalName === "create" && (
                    <CreateProduct
                        isModalOpen={setIsModalOpen}
                        categoryProducts={categoryProducts}
                        notification={setNotification}
                        mutate={mutate}
                    />
                )}
                {modalName === "edit" && selectedProduct && (
                    <EditProduct
                        key={`edit-${selectedProduct.id}`}
                        product={selectedProduct}
                        categoryProducts={categoryProducts}
                        isModalOpen={setIsModalOpen}
                        notification={setNotification}
                        mutate={mutate}
                    />
                )}
                {modalName === "stock" && selectedProduct && (
                    <QuickStockModalContent
                        key={`stock-${selectedProduct.id}-${selectedProduct.end_stock}`}
                        product={selectedProduct}
                        isModalOpen={setIsModalOpen}
                        notification={setNotification}
                        mutate={mutate}
                    />
                )}
            </Modal>
            <StockOpnameImportModal
                isOpen={isOpnameModalOpen}
                onClose={() => setIsOpnameModalOpen(false)}
                products={products}
                notification={setNotification}
                mutate={mutate}
            />
        </>
    );
};

export default ProductTable;
