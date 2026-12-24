"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Category, Medicine, Order, Prescription } from "@/types/database";
import Navbar from "@/components/Navbar";
import {
  Pill,
  FolderPlus,
  FileCheck2,
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ExternalLink,
  Plus,
  RefreshCw,
} from "lucide-react";

interface AdminOrderItem {
  orderItemId: number;
  orderId: number;
  medicineId: number;
  quantity: number;
  unitPrice: number;
}

interface AdminOrder extends Order {
  order_items?: AdminOrderItem[];
  prescriptions?: Prescription[];
}

type AdminTab = "prescriptions" | "orders" | "medicines";

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>("prescriptions");
  const [adminId, setAdminId] = useState<number | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [notesByOrder, setNotesByOrder] = useState<Record<number, string>>({});

  // Add Category Form
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");

  // Add Medicine Form
  const [medName, setMedName] = useState("");
  const [medDesc, setMedDesc] = useState("");
  const [medCategoryId, setMedCategoryId] = useState<number | "">("");
  const [medPrice, setMedPrice] = useState("");
  const [medQty, setMedQty] = useState("");
  const [medExpiry, setMedExpiry] = useState("");
  const [medRequiresRx, setMedRequiresRx] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    const savedAdminId = localStorage.getItem("pharmacy_admin_id");
    if (savedAdminId) setAdminId(Number(savedAdminId));
    loadDashboardData();
  }, []);

  async function resolveAdminId(): Promise<number | null> {
    if (adminId) return adminId;
    const { data } = await supabase.from("admins").select("adminId").limit(1).maybeSingle();
    return data?.adminId ?? null;
  }

  async function loadDashboardData() {
    setLoading(true);
    try {
      const [catRes, medRes, ordRes] = await Promise.all([
        supabase.from("categories").select("*").order("categoryId"),
        supabase.from("medicines").select("*, categories(*)").order("medicineId", { ascending: false }),
        supabase
          .from("orders")
          .select(
            `
            *,
            order_items ( orderItemId, orderId, medicineId, quantity, unitPrice ),
            prescriptions ( prescriptionId, orderId, reviewedBy, filePath, uploadDate, status, adminNote )
          `
          )
          .order("orderDate", { ascending: false }),
      ]);

      if (catRes.data) {
        setCategories(catRes.data);
        if (catRes.data.length > 0 && medCategoryId === "") {
          setMedCategoryId(catRes.data[0].categoryId);
        }
      }
      if (medRes.data) setMedicines(medRes.data);
      if (ordRes.data) {
        const list = ordRes.data as AdminOrder[];
        setOrders(list);
        const initialNotes: Record<number, string> = {};
        list.forEach((o) => {
          const note = o.prescriptions?.[0]?.adminNote;
          if (note) initialNotes[o.orderId] = note;
        });
        setNotesByOrder((prev) => ({ ...initialNotes, ...prev }));
      }
    } catch {
      setFeedback({ text: "تعذر تحميل بيانات لوحة التحكم.", type: "error" });
    } finally {
      setLoading(false);
    }
  }

  async function deductStockForOrder(order: AdminOrder) {
    const items = order.order_items || [];
    for (const item of items) {
      const { data: med } = await supabase
        .from("medicines")
        .select("quantity")
        .eq("medicineId", item.medicineId)
        .single();

      if (med) {
        const nextQty = Math.max(0, Number(med.quantity) - Number(item.quantity));
        await supabase
          .from("medicines")
          .update({ quantity: nextQty })
          .eq("medicineId", item.medicineId);
      }
    }
  }

  async function handleReviewPrescription(order: AdminOrder, decision: "APPROVED" | "REJECTED") {
    const prescription = order.prescriptions?.[0];
    if (!prescription) return;

    setBusyId(order.orderId);
    setFeedback(null);

    try {
      const activeAdminId = await resolveAdminId();
      const note = (notesByOrder[order.orderId] || "").trim() || null;

      const { error: presErr } = await supabase
        .from("prescriptions")
        .update({
          status: decision,
          reviewedBy: activeAdminId,
          adminNote: note,
        })
        .eq("prescriptionId", prescription.prescriptionId);

      if (presErr) throw new Error("فشل تحديث حالة الروشتة.");

      const nextOrderStatus = decision === "APPROVED" ? "CONFIRMED" : "REJECTED";
      const { error: ordErr } = await supabase
        .from("orders")
        .update({ status: nextOrderStatus })
        .eq("orderId", order.orderId);

      if (ordErr) throw new Error("فشل تحديث حالة الطلب.");

      if (decision === "APPROVED") {
        await deductStockForOrder(order);
      }

      setFeedback({
        text:
          decision === "APPROVED"
            ? `تم اعتماد الروشتة وتأكيد الطلب #${order.orderId} وخصم المخزون.`
            : `تم رفض الروشتة وتحديث الطلب #${order.orderId} إلى REJECTED.`,
        type: "success",
      });
      await loadDashboardData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "حدث خطأ أثناء مراجعة الروشتة.";
      setFeedback({ text: msg, type: "error" });
    } finally {
      setBusyId(null);
    }
  }

  async function handleOrderDecision(order: AdminOrder, nextStatus: "CONFIRMED" | "REJECTED") {
    setBusyId(order.orderId);
    setFeedback(null);

    try {
      const { error } = await supabase
        .from("orders")
        .update({ status: nextStatus })
        .eq("orderId", order.orderId);

      if (error) throw new Error("فشل تحديث حالة الطلب.");

      if (nextStatus === "CONFIRMED") {
        await deductStockForOrder(order);
      }

      setFeedback({
        text: `تم تحديث الطلب #${order.orderId} إلى ${nextStatus}.`,
        type: "success",
      });
      await loadDashboardData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "حدث خطأ أثناء تحديث الطلب.";
      setFeedback({ text: msg, type: "error" });
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim()) return;
    setFeedback(null);

    const { error } = await supabase.from("categories").insert({
      name: catName.trim(),
      description: catDesc.trim() || null,
    });

    if (error) {
      setFeedback({ text: "فشل إضافة القسم.", type: "error" });
      return;
    }

    setCatName("");
    setCatDesc("");
    setFeedback({ text: "تم إضافة القسم بنجاح.", type: "success" });
    await loadDashboardData();
  }

  async function handleAddMedicine(e: React.FormEvent) {
    e.preventDefault();
    if (!medName.trim() || !medCategoryId) return;
    setFeedback(null);

    const { error } = await supabase.from("medicines").insert({
      categoryId: Number(medCategoryId),
      name: medName.trim(),
      description: medDesc.trim() || null,
      price: Number(medPrice),
      quantity: Number(medQty),
      expiryDate: medExpiry,
      requiresPrescription: medRequiresRx,
    });

    if (error) {
      setFeedback({ text: "فشل إضافة الدواء. تحقق من الحقول وصلاحية الاتصال.", type: "error" });
      return;
    }

    setMedName("");
    setMedDesc("");
    setMedPrice("");
    setMedQty("");
    setMedExpiry("");
    setMedRequiresRx(false);
    setFeedback({ text: "تم إضافة الدواء إلى المخزون بنجاح.", type: "success" });
    await loadDashboardData();
  }

  async function handleQuickStockUpdate(medicineId: number, nextQty: number) {
    if (nextQty < 0) return;
    const { error } = await supabase
      .from("medicines")
      .update({ quantity: nextQty })
      .eq("medicineId", medicineId);

    if (!error) {
      setMedicines((prev) =>
        prev.map((m) => (m.medicineId === medicineId ? { ...m, quantity: nextQty } : m))
      );
    }
  }

  function getPrescriptionUrl(filePath: string) {
    const { data } = supabase.storage.from("prescriptions").getPublicUrl(filePath);
    return data.publicUrl;
  }

  const pendingPrescriptionOrders = orders.filter(
    (o) => o.prescriptions && o.prescriptions.length > 0 && o.prescriptions[0].status === "PENDING"
  );

  return (
    <>
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-[#12304A]">لوحة تحكم الصيدلي / الأدمن</h1>
            <p className="text-sm text-[#253746]/70 mt-1">
              مراجعة الروشتات، إدارة الطلبات، وإضافة الأدوية والأقسام وتحديث المخزون.
            </p>
          </div>
          <button
            onClick={loadDashboardData}
            className="btn-primary px-4 py-2.5 text-sm inline-flex items-center gap-2 self-start sm:self-auto"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            <span>تحديث البيانات</span>
          </button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="pharmacy-card p-5">
            <span className="text-xs font-semibold text-[#2878A8]">روشتات بانتظار المراجعة</span>
            <p className="text-3xl font-bold text-[#12304A] mt-1" style={{ fontFamily: "var(--font-manrope)" }}>
              {pendingPrescriptionOrders.length}
            </p>
          </div>
          <div className="pharmacy-card p-5">
            <span className="text-xs font-semibold text-[#2878A8]">إجمالي الطلبات</span>
            <p className="text-3xl font-bold text-[#12304A] mt-1" style={{ fontFamily: "var(--font-manrope)" }}>
              {orders.length}
            </p>
          </div>
          <div className="pharmacy-card p-5">
            <span className="text-xs font-semibold text-[#2878A8]">الأدوية المسجلة</span>
            <p className="text-3xl font-bold text-[#12304A] mt-1" style={{ fontFamily: "var(--font-manrope)" }}>
              {medicines.length}
            </p>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-4 rounded-2xl flex items-center gap-3 text-sm font-medium border ${
              feedback.type === "success"
                ? "bg-[#39B8AE]/15 text-[#12304A] border-[#39B8AE]"
                : "bg-red-50 text-red-700 border-red-200"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-[#39B8AE]" />
            ) : (
              <AlertCircle className="w-5 h-5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveTab("prescriptions")}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-2 ${
              activeTab === "prescriptions"
                ? "bg-[#12304A] text-white"
                : "bg-white text-[#253746] border border-[#12304A]/10"
            }`}
          >
            <FileCheck2 className="w-4 h-4" />
            <span>مراجعة الروشتات ({pendingPrescriptionOrders.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("orders")}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-2 ${
              activeTab === "orders"
                ? "bg-[#12304A] text-white"
                : "bg-white text-[#253746] border border-[#12304A]/10"
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>إدارة الطلبات</span>
          </button>
          <button
            onClick={() => setActiveTab("medicines")}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-2 ${
              activeTab === "medicines"
                ? "bg-[#12304A] text-white"
                : "bg-white text-[#253746] border border-[#12304A]/10"
            }`}
          >
            <Pill className="w-4 h-4" />
            <span>الأدوية والأقسام والمخزون</span>
          </button>
        </div>

        {/* Tab 1: Prescriptions Review */}
        {activeTab === "prescriptions" && (
          <section className="space-y-4">
            {pendingPrescriptionOrders.length === 0 ? (
              <div className="pharmacy-card p-10 text-center text-sm text-[#253746]/70">
                لا توجد روشتات معلقة للمراجعة حالياً.
              </div>
            ) : (
              pendingPrescriptionOrders.map((order) => {
                const rx = order.prescriptions![0];
                return (
                  <div key={order.orderId} className="pharmacy-card p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#12304A]/10 pb-3">
                      <div>
                        <h3 className="text-lg font-bold text-[#12304A]">
                          طلب #{order.orderId} • روشتة #{rx.prescriptionId}
                        </h3>
                        <p className="text-xs text-[#253746]/70">
                          العنوان: {order.deliveryAddress} • الإجمالي: {Number(order.totalAmount).toFixed(2)} EGP
                        </p>
                      </div>
                      <a
                        href={getPrescriptionUrl(rx.filePath)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#E7F3F8] text-[#12304A] hover:bg-[#39B8AE] hover:text-white inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>فتح ملف الروشتة</span>
                      </a>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-bold text-[#12304A]">ملاحظة الصيدلي (adminNote)</label>
                      <input
                        type="text"
                        value={notesByOrder[order.orderId] || ""}
                        onChange={(e) =>
                          setNotesByOrder((prev) => ({ ...prev, [order.orderId]: e.target.value }))
                        }
                        placeholder="مثال: الروشتة غير واضحة / تم التحقق من الجرعة..."
                        className="input-field w-full px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <button
                        disabled={busyId === order.orderId}
                        onClick={() => handleReviewPrescription(order, "APPROVED")}
                        className="px-5 py-2.5 rounded-xl text-sm font-bold bg-[#39B8AE] text-white hover:opacity-90 inline-flex items-center gap-2 disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>اعتماد الروشتة وتأكيد الطلب</span>
                      </button>
                      <button
                        disabled={busyId === order.orderId}
                        onClick={() => handleReviewPrescription(order, "REJECTED")}
                        className="px-5 py-2.5 rounded-xl text-sm font-bold bg-red-600 text-white hover:bg-red-700 inline-flex items-center gap-2 disabled:opacity-60"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>رفض الروشتة</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* Tab 2: Orders Management */}
        {activeTab === "orders" && (
          <section className="pharmacy-card overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-[#E7F3F8] text-[#12304A] font-bold">
                <tr>
                  <th className="p-4">#</th>
                  <th className="p-4">العنوان</th>
                  <th className="p-4">الإجمالي</th>
                  <th className="p-4">الحالة</th>
                  <th className="p-4">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#12304A]/10">
                {orders.map((order) => (
                  <tr key={order.orderId} className="hover:bg-[#E7F3F8]/30">
                    <td className="p-4 font-bold">#{order.orderId}</td>
                    <td className="p-4">{order.deliveryAddress}</td>
                    <td className="p-4 font-semibold" style={{ fontFamily: "var(--font-manrope)" }}>
                      {Number(order.totalAmount).toFixed(2)} EGP
                    </td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#E7F3F8] text-[#12304A]">
                        {order.status}
                      </span>
                    </td>
                    <td className="p-4 flex flex-wrap gap-2">
                      {order.status === "PENDING" && (
                        <>
                          <button
                            disabled={busyId === order.orderId}
                            onClick={() => handleOrderDecision(order, "CONFIRMED")}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#39B8AE] text-white"
                          >
                            تأكيد
                          </button>
                          <button
                            disabled={busyId === order.orderId}
                            onClick={() => handleOrderDecision(order, "REJECTED")}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 text-white"
                          >
                            رفض
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Tab 3: Medicines, Categories & Inventory */}
        {activeTab === "medicines" && (
          <section className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Add Category */}
              <form onSubmit={handleAddCategory} className="pharmacy-card p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#12304A] flex items-center gap-2">
                  <FolderPlus className="w-5 h-5 text-[#2878A8]" />
                  <span>إضافة قسم جديد</span>
                </h2>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="اسم القسم (مثال: مضادات حيوية)"
                  className="input-field w-full px-4 py-2.5 text-sm"
                />
                <input
                  type="text"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="وصف مختصر للقسم"
                  className="input-field w-full px-4 py-2.5 text-sm"
                />
                <button type="submit" className="btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  <span>حفظ القسم</span>
                </button>
              </form>

              {/* Add Medicine */}
              <form onSubmit={handleAddMedicine} className="pharmacy-card p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#12304A] flex items-center gap-2">
                  <Pill className="w-5 h-5 text-[#39B8AE]" />
                  <span>إضافة دواء للمخزون</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    placeholder="اسم الدواء"
                    className="input-field px-3.5 py-2.5 text-sm"
                  />
                  <select
                    required
                    value={medCategoryId}
                    onChange={(e) => setMedCategoryId(Number(e.target.value))}
                    className="input-field px-3.5 py-2.5 text-sm"
                  >
                    <option value="">اختر القسم</option>
                    {categories.map((c) => (
                      <option key={c.categoryId} value={c.categoryId}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={medPrice}
                    onChange={(e) => setMedPrice(e.target.value)}
                    placeholder="السعر (EGP)"
                    className="input-field px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="number"
                    min="0"
                    required
                    value={medQty}
                    onChange={(e) => setMedQty(e.target.value)}
                    placeholder="الكمية بالمخزون"
                    className="input-field px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="date"
                    required
                    value={medExpiry}
                    onChange={(e) => setMedExpiry(e.target.value)}
                    className="input-field px-3.5 py-2.5 text-sm"
                  />
                  <label className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-[#12304A]">
                    <input
                      type="checkbox"
                      checked={medRequiresRx}
                      onChange={(e) => setMedRequiresRx(e.target.checked)}
                      className="w-4 h-4 accent-[#39B8AE]"
                    />
                    <span>يتطلب روشتة</span>
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={medDesc}
                  onChange={(e) => setMedDesc(e.target.value)}
                  placeholder="وصف الدواء أو دواعي الاستعمال"
                  className="input-field w-full px-3.5 py-2.5 text-sm"
                />
                <button type="submit" className="btn-accent px-5 py-2.5 text-sm inline-flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  <span>إضافة الدواء</span>
                </button>
              </form>
            </div>

            {/* Medicines Inventory Table */}
            <div className="pharmacy-card overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-[#E7F3F8] text-[#12304A] font-bold">
                  <tr>
                    <th className="p-4">الدواء</th>
                    <th className="p-4">القسم</th>
                    <th className="p-4">السعر</th>
                    <th className="p-4">الصلاحية</th>
                    <th className="p-4">روشتة</th>
                    <th className="p-4">المخزون</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#12304A]/10">
                  {medicines.map((med) => (
                    <tr key={med.medicineId}>
                      <td className="p-4 font-bold text-[#12304A]">{med.name}</td>
                      <td className="p-4">{med.categories?.name || "-"}</td>
                      <td className="p-4" style={{ fontFamily: "var(--font-manrope)" }}>
                        {Number(med.price).toFixed(2)}
                      </td>
                      <td className="p-4" style={{ fontFamily: "var(--font-manrope)" }}>
                        {med.expiryDate}
                      </td>
                      <td className="p-4">{med.requiresPrescription ? "نعم" : "لا"}</td>
                      <td className="p-4 flex items-center gap-2">
                        <button
                          onClick={() => handleQuickStockUpdate(med.medicineId, med.quantity - 1)}
                          className="w-7 h-7 rounded-lg bg-[#E7F3F8] font-bold"
                        >
                          -
                        </button>
                        <span className="w-10 text-center font-bold">{med.quantity}</span>
                        <button
                          onClick={() => handleQuickStockUpdate(med.medicineId, med.quantity + 1)}
                          className="w-7 h-7 rounded-lg bg-[#E7F3F8] font-bold"
                        >
                          +
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </>
  );
}