"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import Navbar from "@/components/Navbar";
import {
  Trash2,
  Plus,
  Minus,
  Upload,
  FileText,
  MapPin,
  CheckCircle2,
  AlertCircle,
  ShoppingBag,
  ArrowRight,
} from "lucide-react";

interface LocalCartItem {
  medicineId: number;
  name: string;
  price: number;
  requiresPrescription: boolean;
  quantity: number;
  maxStock: number;
}

export default function CartPage() {
  const [items, setItems] = useState<LocalCartItem[]>([]);
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [prescriptionFile, setPrescriptionFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem("pharmacy_cart") || "[]");
    setItems(saved);

    const savedCustomerId = localStorage.getItem("pharmacy_customer_id");
    if (savedCustomerId) setCustomerId(Number(savedCustomerId));

    const savedAddress = localStorage.getItem("pharmacy_address");
    if (savedAddress) setDeliveryAddress(savedAddress);
  }, []);

  function syncCart(updated: LocalCartItem[]) {
    setItems(updated);
    localStorage.setItem("pharmacy_cart", JSON.stringify(updated));
  }

  function updateQuantity(medicineId: number, delta: number) {
    const updated = items
      .map((item) => {
        if (item.medicineId !== medicineId) return item;
        const nextQty = item.quantity + delta;
        if (nextQty <= 0) return null;
        if (nextQty > item.maxStock) {
          setFeedback({ text: `الحد الأقصى المتاح لـ "${item.name}" هو ${item.maxStock}.`, type: "error" });
          return item;
        }
        return { ...item, quantity: nextQty };
      })
      .filter(Boolean) as LocalCartItem[];

    syncCart(updated);
  }

  function removeItem(medicineId: number) {
    syncCart(items.filter((item) => item.medicineId !== medicineId));
  }

  const requiresPrescription = items.some((item) => item.requiresPrescription);
  const totalAmount = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  async function resolveCustomerId(): Promise<number | null> {
    if (customerId) return customerId;

    // Fallback: جلب أول عميل مسجل في الجدول لأغراض الاختبار قبل تفعيل صفحة الدخول
    const { data, error } = await supabase.from("customers").select("customerId, address").limit(1).single();
    if (error || !data) return null;

    if (!deliveryAddress && data.address) {
      setDeliveryAddress(data.address);
    }
    return data.customerId;
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (items.length === 0) {
      setFeedback({ text: "السلة فارغة. أضف دواءً واحداً على الأقل لإتمام الطلب.", type: "error" });
      return;
    }

    if (!deliveryAddress.trim()) {
      setFeedback({ text: "من فضلك أدخل عنوان التوصيل.", type: "error" });
      return;
    }

    if (requiresPrescription && !prescriptionFile) {
      setFeedback({ text: "هذا الطلب يحتوي على دواء يتطلب روشتة. يرجى رفع ملف الروشتة أولاً.", type: "error" });
      return;
    }

    setSubmitting(true);

    try {
      const activeCustomerId = await resolveCustomerId();
      if (!activeCustomerId) {
        setFeedback({
          text: "لا يوجد حساب عميل مرتبط. سجل الدخول أو أضف صفاً في جدول customers بـ Supabase.",
          type: "error",
        });
        setSubmitting(false);
        return;
      }

      // 1. التحقق اللحظي من التوافر وتاريخ الصلاحية لكل دواء حسب الـ Activity Diagram
      const medicineIds = items.map((i) => i.medicineId);
      const { data: dbMeds, error: medError } = await supabase
        .from("medicines")
        .select("medicineId, name, quantity, expiryDate, price")
        .in("medicineId", medicineIds);

      if (medError || !dbMeds) throw new Error("تعذر التحقق من بيانات الأدوية.");

      const today = new Date().toISOString().split("T")[0];
      for (const item of items) {
        const dbMed = dbMeds.find((m) => m.medicineId === item.medicineId);
        if (!dbMed || dbMed.quantity < item.quantity) {
          throw new Error(`الكمية المطلوبة للدواء "${item.name}" غير متاحة بالمخزون.`);
        }
        if (dbMed.expiryDate < today) {
          throw new Error(`الدواء "${item.name}" منتهي الصلاحية.`);
        }
      }

      // 2. إنشاء الطلب (UNDER_REVIEW لو فيه روشتة، أو PENDING لو مفيش)
      const initialStatus = requiresPrescription ? "UNDER_REVIEW" : "PENDING";

      const { data: orderData, error: orderError } = await supabase
        .from("orders")
        .insert({
          customerId: activeCustomerId,
          deliveryAddress: deliveryAddress.trim(),
          totalAmount,
          status: initialStatus,
        })
        .select("orderId")
        .single();

      if (orderError || !orderData) throw new Error("فشل إنشاء الطلب في قاعدة البيانات.");

      // 3. إدخال عناصر الطلب (order_items)
      const orderItemsPayload = items.map((item) => ({
        orderId: orderData.orderId,
        medicineId: item.medicineId,
        quantity: item.quantity,
        unitPrice: item.price,
      }));

      const { error: itemsError } = await supabase.from("order_items").insert(orderItemsPayload);
      if (itemsError) throw new Error("فشل حفظ تفاصيل عناصر الطلب.");

      // 4. رفع الروشتة وحفظها في prescriptions لو مطلوبة
      if (requiresPrescription && prescriptionFile) {
        const ext = prescriptionFile.name.split(".").pop() || "jpg";
        const filePath = `order-${orderData.orderId}-${Date.now()}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from("prescriptions")
          .upload(filePath, prescriptionFile, { upsert: false });

        if (uploadError) throw new Error("فشل رفع ملف الروشتة إلى Supabase Storage.");

        const { error: presError } = await supabase.from("prescriptions").insert({
          orderId: orderData.orderId,
          filePath,
          status: "PENDING",
        });

        if (presError) throw new Error("فشل تسجيل بيانات الروشتة.");
      }

      // 5. تفريغ السلة
      localStorage.removeItem("pharmacy_cart");
      setItems([]);
      setPrescriptionFile(null);

      setFeedback({
        text: requiresPrescription
          ? `تم إرسال الطلب #${orderData.orderId} والروشتة للمراجعة (UNDER_REVIEW).`
          : `تم إنشاء الطلب #${orderData.orderId} بنجاح (PENDING).`,
        type: "success",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء إتمام الطلب.";
      setFeedback({ text: message, type: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-[#12304A]">سلة المشتريات وإتمام الطلب</h1>
            <p className="text-sm text-[#253746]/70 mt-1">راجع الأدوية، حدد عنوان التوصيل، وارفع الروشتة إذا لزم الأمر.</p>
          </div>
          <Link href="/" className="text-sm font-semibold text-[#2878A8] hover:text-[#39B8AE] flex items-center gap-1">
            <ArrowRight className="w-4 h-4" />
            <span>متابعة التسوق</span>
          </Link>
        </div>

        {feedback && (
          <div
            className={`p-4 rounded-2xl flex items-center gap-3 text-sm font-medium border ${
              feedback.type === "success"
                ? "bg-[#39B8AE]/15 text-[#12304A] border-[#39B8AE]"
                : "bg-red-50 text-red-700 border-red-200"
            }`}
          >
            {feedback.type === "success" ? <CheckCircle2 className="w-5 h-5 text-[#39B8AE]" /> : <AlertCircle className="w-5 h-5" />}
            <div className="flex-1">{feedback.text}</div>
            {feedback.type === "success" && (
              <Link href="/orders" className="btn-primary px-3.5 py-1.5 text-xs">
                تتبع الطلب
              </Link>
            )}
          </div>
        )}

        {items.length === 0 ? (
          <div className="pharmacy-card p-12 text-center space-y-4">
            <ShoppingBag className="w-12 h-12 mx-auto text-[#2878A8]/50" />
            <h2 className="text-xl font-bold text-[#12304A]">السلة فارغة حالياً</h2>
            <p className="text-sm text-[#253746]/70">أضف الأدوية التي تحتاجها من الصفحة الرئيسية للبدء.</p>
            <Link href="/" className="btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm">
              تصفح الأدوية
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Cart Items */}
            <div className="lg:col-span-2 space-y-4">
              {items.map((item) => (
                <div key={item.medicineId} className="pharmacy-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-lg text-[#12304A]">{item.name}</h3>
                      {item.requiresPrescription && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800">
                          <FileText className="w-3 h-3" />
                          يتطلب روشتة
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#253746]/70" style={{ fontFamily: "var(--font-manrope)" }}>
                      {item.price.toFixed(2)} EGP للعبوة
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="flex items-center gap-2 bg-[#E7F3F8] rounded-xl p-1">
                      <button
                        onClick={() => updateQuantity(item.medicineId, -1)}
                        className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-[#12304A] hover:bg-[#39B8AE] hover:text-white transition-colors"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-8 text-center font-bold text-sm">{item.quantity}</span>
                      <button
                        onClick={() => updateQuantity(item.medicineId, 1)}
                        className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-[#12304A] hover:bg-[#39B8AE] hover:text-white transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="text-left min-w-[85px] font-bold text-[#12304A]" style={{ fontFamily: "var(--font-manrope)" }}>
                      {(item.price * item.quantity).toFixed(2)}
                    </div>

                    <button
                      onClick={() => removeItem(item.medicineId)}
                      className="p-2 rounded-xl text-red-500 hover:bg-red-50 transition-colors"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Checkout & Prescription Form */}
            <form onSubmit={handlePlaceOrder} className="pharmacy-card p-6 space-y-5 h-fit">
              <h2 className="text-lg font-bold text-[#12304A] border-b border-[#12304A]/10 pb-3">ملخص الطلب</h2>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#253746]/70">عدد الأصناف</span>
                  <span className="font-semibold">{items.length}</span>
                </div>
                <div className="flex justify-between text-base font-bold text-[#12304A] pt-2 border-t border-[#12304A]/10">
                  <span>الإجمالي</span>
                  <span style={{ fontFamily: "var(--font-manrope)" }}>{totalAmount.toFixed(2)} EGP</span>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-semibold text-[#12304A] flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#2878A8]" />
                  <span>عنوان التوصيل</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="المدينة، الحي، الشارع، رقم العقار..."
                  className="input-field w-full p-3 text-sm"
                />
              </div>

              {requiresPrescription && (
                <div className="space-y-2 p-4 rounded-2xl bg-amber-50 border border-amber-200">
                  <label className="text-sm font-bold text-amber-900 flex items-center gap-1.5">
                    <Upload className="w-4 h-4" />
                    <span>رفع الروشتة الطبية (مطلوب)</span>
                  </label>
                  <p className="text-xs text-amber-800/80">
                    سيتم تحويل الطلب تلقائياً إلى حالة <strong>UNDER_REVIEW</strong> لحين اعتماد الصيدلي.
                  </p>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    required
                    onChange={(e) => setPrescriptionFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-[#253746] file:mr-0 file:ml-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-[#12304A] file:text-white file:font-semibold hover:file:bg-[#2878A8]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="btn-accent w-full py-3.5 text-sm disabled:opacity-60"
              >
                {submitting ? "جاري إرسال الطلب..." : "تأكيد وإرسال الطلب"}
              </button>
            </form>
          </div>
        )}
      </main>
    </>
  );
}