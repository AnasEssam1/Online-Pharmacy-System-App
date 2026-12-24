"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Category, Medicine } from "@/types/database";
import Navbar from "@/components/Navbar";
import { Search, ShoppingCart, FileText, AlertCircle, CheckCircle2, Sparkles } from "lucide-react";

export default function HomePage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<number | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [cartMessage, setCartMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    const [catRes, medRes] = await Promise.all([
      supabase.from("categories").select("*").order("categoryId"),
      supabase.from("medicines").select("*, categories(*)").order("medicineId"),
    ]);

    if (catRes.data) setCategories(catRes.data);
    if (medRes.data) setMedicines(medRes.data);
    setLoading(false);
  }

  function isExpired(expiryDate: string) {
    return new Date(expiryDate) < new Date();
  }

  // إضافة للسلة (مبدئياً في localStorage لتشتغل فوراً حتى قبل تسجيل الدخول، وهنربطها بالـ DB في خطوة السلة)
  function handleAddToCart(med: Medicine) {
    if (med.quantity <= 0 || isExpired(med.expiryDate)) {
      setCartMessage({ text: "عذراً، هذا الدواء غير متاح حالياً أو منتهي الصلاحية.", type: "error" });
      setTimeout(() => setCartMessage(null), 3500);
      return;
    }

    const existing = JSON.parse(localStorage.getItem("pharmacy_cart") || "[]");
    const index = existing.findIndex((item: { medicineId: number }) => item.medicineId === med.medicineId);

    if (index > -1) {
      if (existing[index].quantity + 1 > med.quantity) {
        setCartMessage({ text: "الكمية المطلوبة أكبر من المتاح في المخزون.", type: "error" });
        setTimeout(() => setCartMessage(null), 3500);
        return;
      }
      existing[index].quantity += 1;
    } else {
      existing.push({
        medicineId: med.medicineId,
        name: med.name,
        price: Number(med.price),
        requiresPrescription: med.requiresPrescription,
        quantity: 1,
        maxStock: med.quantity,
      });
    }

    localStorage.setItem("pharmacy_cart", JSON.stringify(existing));
    setCartMessage({ text: `تم إضافة "${med.name}" إلى السلة بنجاح`, type: "success" });
    setTimeout(() => setCartMessage(null), 3000);
  }

  const filteredMedicines = medicines.filter((med) => {
    const matchesCategory = selectedCategory === "ALL" || med.categoryId === selectedCategory;
    const matchesSearch =
      med.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (med.description && med.description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  return (
    <>
      <Navbar />

      {/* Toast Message */}
      {cartMessage && (
        <div
          className={`fixed bottom-6 left-6 z-50 flex items-center gap-2 px-5 py-3 rounded-xl shadow-lg text-white text-sm font-medium transition-all ${
            cartMessage.type === "success" ? "bg-[#39B8AE]" : "bg-red-600"
          }`}
        >
          {cartMessage.type === "success" ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          <span>{cartMessage.text}</span>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
        {/* Hero Section */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-[#12304A] via-[#1b466b] to-[#2878A8] text-white p-8 md:p-12 shadow-xl">
          <div className="relative z-10 max-w-2xl space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-sm text-[#39B8AE] text-xs font-semibold">
              <Sparkles className="w-4 h-4" />
              <span>صيدليتك الموثوقة لحد باب البيت</span>
            </div>

            <h1 className="text-3xl md:text-5xl font-bold leading-tight">
              أدويتك ومستلزماتك الطبية <span className="text-[#39B8AE]">في مكان واحد</span>
            </h1>

            <p className="text-white/80 text-sm md:text-base leading-relaxed">
              ابحث عن الدواء، اطلبه أونلاين بسهولة، ولو الدواء يحتاج روشتة تقدر ترفعها وهيراجعها الصيدلي فوراً.
            </p>

            {/* Search Bar */}
            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-[#253746]/50 absolute right-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="ابحث باسم الدواء أو الاستخدام..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pr-12 pl-4 py-3.5 rounded-xl bg-white text-[#253746] placeholder:text-[#253746]/50 outline-none focus:ring-4 focus:ring-[#39B8AE]/40 text-sm"
                />
              </div>
              <Link href="/cart" className="btn-accent px-6 py-3.5 text-sm flex items-center justify-center gap-2 shrink-0">
                <FileText className="w-4 h-4" />
                <span>اطلب بروشتة / السلة</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Categories Filter */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[#12304A]">الأقسام</h2>
            <span className="text-xs text-[#253746]/60">{filteredMedicines.length} منتج متاح</span>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => setSelectedCategory("ALL")}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                selectedCategory === "ALL"
                  ? "bg-[#12304A] text-white shadow-sm"
                  : "bg-white text-[#253746] hover:bg-[#39B8AE]/15 border border-[#12304A]/10"
              }`}
            >
              الكل
            </button>

            {categories.map((cat) => (
              <button
                key={cat.categoryId}
                onClick={() => setSelectedCategory(cat.categoryId)}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                  selectedCategory === cat.categoryId
                    ? "bg-[#12304A] text-white shadow-sm"
                    : "bg-white text-[#253746] hover:bg-[#39B8AE]/15 border border-[#12304A]/10"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </section>

        {/* Medicines Grid */}
        <section>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="pharmacy-card p-6 h-52 animate-pulse bg-white/70" />
              ))}
            </div>
          ) : filteredMedicines.length === 0 ? (
            <div className="pharmacy-card p-12 text-center space-y-2">
              <p className="text-lg font-semibold text-[#12304A]">لا توجد أدوية مطابقة لبحثك</p>
              <p className="text-sm text-[#253746]/60">تأكد من إضافة بيانات في جدولي categories و medicines في Supabase.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredMedicines.map((med) => {
                const expired = isExpired(med.expiryDate);
                const outOfStock = med.quantity <= 0;

                return (
                  <div key={med.medicineId} className="pharmacy-card p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-[#E7F3F8] text-[#2878A8]">
                          {med.categories?.name || "عام"}
                        </span>

                        {med.requiresPrescription && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800">
                            <FileText className="w-3 h-3" />
                            يتطلب روشتة
                          </span>
                        )}
                      </div>

                      <h3 className="text-lg font-bold text-[#12304A]">{med.name}</h3>
                      <p className="text-sm text-[#253746]/75 line-clamp-2">
                        {med.description || "لا يوجد وصف متاح حالياً."}
                      </p>

                      <div className="flex items-center gap-3 text-xs pt-1">
                        <span className={outOfStock || expired ? "text-red-600 font-semibold" : "text-[#39B8AE] font-semibold"}>
                          {expired ? "منتهي الصلاحية" : outOfStock ? "غير متاح بالمخزون" : `متاح: ${med.quantity} عبوة`}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#12304A]/10 flex items-center justify-between">
                      <div className="text-[#12304A]">
                        <span className="text-xl font-bold" style={{ fontFamily: "var(--font-manrope)" }}>
                          {Number(med.price).toFixed(2)}
                        </span>
                        <span className="text-xs text-[#253746]/70 mr-1">ج.م</span>
                      </div>

                      <button
                        onClick={() => handleAddToCart(med)}
                        disabled={outOfStock || expired}
                        className={`px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 transition-all ${
                          outOfStock || expired
                            ? "bg-gray-200 text-gray-500 cursor-not-allowed"
                            : "bg-[#12304A] text-white hover:bg-[#39B8AE]"
                        }`}
                      >
                        <ShoppingCart className="w-4 h-4" />
                        <span>أضف للسلة</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </>
  );
}