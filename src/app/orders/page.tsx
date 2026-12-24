"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Order, OrderStatus, Prescription } from "@/types/database";
import Navbar from "@/components/Navbar";
import {
  Package,
  Clock,
  CheckCircle2,
  XCircle,
  Ban,
  FileText,
  MapPin,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

interface OrderItemDetail {
  orderItemId: number;
  orderId: number;
  medicineId: number;
  quantity: number;
  unitPrice: number;
  medicines?: { name: string } | null;
}

interface OrderWithDetails extends Order {
  order_items?: OrderItemDetail[];
  prescriptions?: Prescription[];
}

const STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string; icon: "clock" | "check" | "x" | "ban" }
> = {
  PENDING: {
    label: "قيد الانتظار (PENDING)",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
    icon: "clock",
  },
  UNDER_REVIEW: {
    label: "مراجعة الروشتة (UNDER_REVIEW)",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    icon: "clock",
  },
  CONFIRMED: {
    label: "مؤكد (CONFIRMED)",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    icon: "check",
  },
  REJECTED: {
    label: "مرفوض (REJECTED)",
    badgeClass: "bg-red-100 text-red-800 border-red-200",
    icon: "x",
  },
  CANCELLED: {
    label: "ملغي (CANCELLED)",
    badgeClass: "bg-slate-200 text-slate-700 border-slate-300",
    icon: "ban",
  },
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    fetchOrders();
  }, []);

  async function fetchOrders() {
    setLoading(true);
    setMessage(null);

    try {
      const savedCustomerId = localStorage.getItem("pharmacy_customer_id");
      let activeCustomerId: number | null = savedCustomerId ? Number(savedCustomerId) : null;

      if (!activeCustomerId) {
        const { data: customer } = await supabase
          .from("customers")
          .select("customerId")
          .limit(1)
          .single();
        activeCustomerId = customer?.customerId ?? null;
      }

      if (!activeCustomerId) {
        setOrders([]);
        setLoading(false);
        return;
      }

      const { data: ordersData, error } = await supabase
        .from("orders")
        .select(
          `
          *,
          order_items (
            orderItemId,
            orderId,
            medicineId,
            quantity,
            unitPrice,
            medicines ( name )
          ),
          prescriptions (
            prescriptionId,
            orderId,
            filePath,
            uploadDate,
            status,
            adminNote
          )
        `
        )
        .eq("customerId", activeCustomerId)
        .order("orderDate", { ascending: false });

      if (error) throw error;
      setOrders((ordersData as OrderWithDetails[]) || []);
    } catch {
      setMessage({ text: "تعذر تحميل سجل الطلبات من قاعدة البيانات.", type: "error" });
    } finally {
      setLoading(false);
    }
  }

  async function handleCancelOrder(order: OrderWithDetails) {
    // حسب الـ Activity Diagram: يمكن الإلغاء فقط قبل التأكيد، وبعد التأكيد يظهر خطأ لا يمكن الإلغاء
    if (order.status === "CONFIRMED") {
      setMessage({
        text: `لا يمكن إلغاء الطلب #${order.orderId} لأنه تم تأكيده بالفعل.`,
        type: "error",
      });
      return;
    }

    if (order.status !== "PENDING" && order.status !== "UNDER_REVIEW") {
      setMessage({
        text: `الطلب #${order.orderId} في حالة لا تسمح بالإلغاء.`,
        type: "error",
      });
      return;
    }

    setCancellingId(order.orderId);
    setMessage(null);

    const { error } = await supabase
      .from("orders")
      .update({ status: "CANCELLED" })
      .eq("orderId", order.orderId);

    setCancellingId(null);

    if (error) {
      setMessage({ text: "حدث خطأ أثناء محاولة إلغاء الطلب.", type: "error" });
      return;
    }

    setOrders((prev) =>
      prev.map((o) => (o.orderId === order.orderId ? { ...o, status: "CANCELLED" } : o))
    );
    setMessage({ text: `تم إلغاء الطلب #${order.orderId} بنجاح.`, type: "success" });
  }

  function renderStatusIcon(icon: "clock" | "check" | "x" | "ban") {
    switch (icon) {
      case "check":
        return <CheckCircle2 className="w-4 h-4" />;
      case "x":
        return <XCircle className="w-4 h-4" />;
      case "ban":
        return <Ban className="w-4 h-4" />;
      default:
        return <Clock className="w-4 h-4" />;
    }
  }

  return (
    <>
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-[#12304A]">طلباتي وسجل المتابعة</h1>
            <p className="text-sm text-[#253746]/70 mt-1">
              تابع حالة طلباتك، حالة مراجعة الروشتة، وألغِ الطلبات غير المؤكدة.
            </p>
          </div>

          <button
            onClick={fetchOrders}
            className="btn-primary px-4 py-2.5 text-sm inline-flex items-center gap-2 self-start sm:self-auto"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            <span>تحديث الحالة</span>
          </button>
        </div>

        {message && (
          <div
            className={`p-4 rounded-2xl flex items-center gap-3 text-sm font-medium border ${
              message.type === "success"
                ? "bg-[#39B8AE]/15 text-[#12304A] border-[#39B8AE]"
                : "bg-red-50 text-red-700 border-red-200"
            }`}
          >
            {message.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-[#39B8AE]" />
            ) : (
              <AlertCircle className="w-5 h-5" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div key={n} className="pharmacy-card p-6 h-40 animate-pulse bg-white/70" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="pharmacy-card p-12 text-center space-y-4">
            <Package className="w-12 h-12 mx-auto text-[#2878A8]/50" />
            <h2 className="text-xl font-bold text-[#12304A]">لا توجد طلبات مسجلة بعد</h2>
            <p className="text-sm text-[#253746]/70">ابدأ بإضافة الأدوية إلى السلة وأرسل أول طلب لك.</p>
            <Link href="/" className="btn-accent inline-flex items-center gap-2 px-6 py-3 text-sm">
              تصفح الأدوية
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {orders.map((order) => {
              const meta = STATUS_META[order.status] || STATUS_META.PENDING;
              const canCancel = order.status === "PENDING" || order.status === "UNDER_REVIEW";
              const prescription = order.prescriptions?.[0];

              return (
                <div key={order.orderId} className="pharmacy-card p-6 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#12304A]/10 pb-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-lg font-bold text-[#12304A]">طلب #{order.orderId}</h2>
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${meta.badgeClass}`}
                        >
                          {renderStatusIcon(meta.icon)}
                          <span>{meta.label}</span>
                        </span>
                      </div>
                      <p className="text-xs text-[#253746]/65">
                        تاريخ الطلب: {new Date(order.orderDate).toLocaleString("ar-EG")}
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-left">
                        <span className="text-xs text-[#253746]/65 block">الإجمالي</span>
                        <span
                          className="text-xl font-bold text-[#12304A]"
                          style={{ fontFamily: "var(--font-manrope)" }}
                        >
                          {Number(order.totalAmount).toFixed(2)} EGP
                        </span>
                      </div>

                      {canCancel ? (
                        <button
                          onClick={() => handleCancelOrder(order)}
                          disabled={cancellingId === order.orderId}
                          className="px-4 py-2 rounded-xl text-xs font-semibold border border-red-300 text-red-700 hover:bg-red-50 transition-colors disabled:opacity-60"
                        >
                          {cancellingId === order.orderId ? "جاري الإلغاء..." : "إلغاء الطلب"}
                        </button>
                      ) : order.status === "CONFIRMED" ? (
                        <button
                          onClick={() => handleCancelOrder(order)}
                          className="px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-100 text-slate-500 cursor-not-allowed"
                          title="لا يمكن إلغاء الطلب بعد التأكيد"
                        >
                          غير قابل للإلغاء
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Delivery Address */}
                  <div className="flex items-center gap-2 text-sm text-[#253746]/80">
                    <MapPin className="w-4 h-4 text-[#2878A8] shrink-0" />
                    <span>عنوان التوصيل: {order.deliveryAddress}</span>
                  </div>

                  {/* Order Items */}
                  {order.order_items && order.order_items.length > 0 && (
                    <div className="bg-[#E7F3F8]/60 rounded-2xl p-4 space-y-2">
                      <p className="text-xs font-bold text-[#12304A]">الأدوية المطلوبة:</p>
                      <ul className="divide-y divide-[#12304A]/10 text-sm">
                        {order.order_items.map((item) => (
                          <li key={item.orderItemId} className="py-2 flex items-center justify-between">
                            <span>
                              {item.medicines?.name || `دواء #${item.medicineId}`} × {item.quantity}
                            </span>
                            <span className="font-semibold text-[#12304A]" style={{ fontFamily: "var(--font-manrope)" }}>
                              {(Number(item.unitPrice) * item.quantity).toFixed(2)} EGP
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Prescription Status & Admin Note */}
                  {prescription && (
                    <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-1.5 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-950 flex items-center gap-1.5">
                          <FileText className="w-4 h-4" />
                          <span>حالة الروشتة: {prescription.status}</span>
                        </span>
                        <span className="text-xs text-amber-800/75" style={{ fontFamily: "var(--font-manrope)" }}>
                          {prescription.filePath}
                        </span>
                      </div>
                      {prescription.adminNote && (
                        <p className="text-xs text-amber-900">
                          <strong>ملاحظة الصيدلي/الأدمن:</strong> {prescription.adminNote}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}