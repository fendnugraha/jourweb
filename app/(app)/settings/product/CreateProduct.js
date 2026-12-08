"use client";
import Dropdown from "@/app/components/Dropdown";
import axios from "@/app/utils/axios";
import { Loader2 } from "lucide-react";
import { useState } from "react";

const CreateProduct = ({ isModalOpen, notification, mutate, categoryProducts }) => {
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);
    const [newProduct, setNewProduct] = useState({
        name: "",
        category: "",
        price: "",
        cost: "",
        stock: "0",
    });

    const handleCreateProduct = async (e) => {
        e.preventDefault();
        setErrors({});
        setLoading(true);
        try {
            const payload = {
                name: newProduct.name,
                category: newProduct.category,
                price: Number(newProduct.price || 0),
                cost: Number(newProduct.cost || 0),
                stock: parseInt(newProduct.stock || "0", 10) || 0,
            };
            const response = await axios.post("/api/products", payload);
            notification(response.data?.message || "Produk baru berhasil ditambahkan.");
            setNewProduct({
                name: "",
                category: "",
                price: "",
                cost: "",
                stock: "0",
            });
            await mutate?.();
            isModalOpen(false);
        } catch (error) {
            const apiErrors = error.response?.data?.errors || {};
            setErrors(apiErrors);
            const firstErr = Object.values(apiErrors)?.[0]?.[0];
            notification(firstErr || error.response?.data?.message || "Gagal menyimpan produk.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleCreateProduct} className="space-y-4">
            {/* 1. Product Name Input */}
            <div className="space-y-1">
                <label htmlFor="prod-name" className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Nama Produk
                </label>
                <input
                    id="prod-name"
                    type="text"
                    required
                    autoComplete="off"
                    placeholder="Contoh: Kabel Data Type-C Fast Charging..."
                    value={newProduct.name}
                    onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                    className={`w-full rounded-xl border ${
                        errors.name ? "border-red-500" : "border-slate-300 dark:border-slate-700"
                    } bg-white dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors`}
                />
                {errors.name && <p className="text-xs text-red-500 mt-1">{Array.isArray(errors.name) ? errors.name[0] : errors.name}</p>}
            </div>

            {/* 2. Category & Initial Stock */}
            <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1 sm:col-span-2">
                    <label htmlFor="prod-category" className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Kategori
                    </label>
                    <Dropdown
                        id="prod-category"
                        label="Pilih kategori"
                        options={[
                            { value: "", label: "Pilih kategori" },
                            ...(categoryProducts?.map((cat) => ({
                                value: cat.name,
                                label: cat.name,
                            })) || []),
                        ]}
                        selectedValue={newProduct.category}
                        onChange={(val) => setNewProduct({ ...newProduct, category: val })}
                    />
                    {errors.category && (
                        <p className="text-xs text-red-500 mt-1">{Array.isArray(errors.category) ? errors.category[0] : errors.category}</p>
                    )}
                </div>

                <div className="space-y-1">
                    <label htmlFor="prod-stock" className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Stok Awal (pcs)
                    </label>
                    <input
                        id="prod-stock"
                        type="number"
                        min="0"
                        placeholder="0"
                        value={newProduct.stock}
                        onChange={(e) => setNewProduct({ ...newProduct, stock: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors font-mono font-bold"
                    />
                </div>
            </div>

            {/* 3. Grid Row: Price & Cost */}
            <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                    <label htmlFor="prod-price" className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Price (Harga Jual)
                    </label>
                    <input
                        id="prod-price"
                        type="number"
                        min="0"
                        required
                        placeholder="0"
                        value={newProduct.price}
                        onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })}
                        className={`w-full rounded-xl border ${
                            errors.price ? "border-red-500" : "border-slate-300 dark:border-slate-700"
                        } bg-white dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors font-mono`}
                    />
                    {errors.price && <p className="text-xs text-red-500 mt-1">{Array.isArray(errors.price) ? errors.price[0] : errors.price}</p>}
                </div>

                <div className="space-y-1">
                    <label htmlFor="prod-cost" className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Cost (Harga Modal)
                    </label>
                    <input
                        id="prod-cost"
                        type="number"
                        min="0"
                        required
                        placeholder="0"
                        value={newProduct.cost}
                        onChange={(e) => setNewProduct({ ...newProduct, cost: e.target.value })}
                        className={`w-full rounded-xl border ${
                            errors.cost ? "border-red-500" : "border-slate-300 dark:border-slate-700"
                        } bg-white dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors font-mono`}
                    />
                    {errors.cost && <p className="text-xs text-red-500 mt-1">{Array.isArray(errors.cost) ? errors.cost[0] : errors.cost}</p>}
                </div>
            </div>

            {/* 4. Form Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                    type="button"
                    onClick={() => isModalOpen?.(false)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                    Batal
                </button>
                <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {loading ? "Menyimpan..." : "Simpan Produk"}
                </button>
            </div>
        </form>
    );
};

export default CreateProduct;
