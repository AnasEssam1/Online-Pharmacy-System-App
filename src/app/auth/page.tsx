"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { User } from "@/types/database";
import Navbar from "@/components/Navbar";
import {
  UserPlus,
  LogIn,
  LogOut,
  Mail,
  Lock,
  Phone,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

type AuthMode = "login" | "register";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Register fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [role, setRole] = useState<"CUSTOMER" | "ADMIN">("CUSTOMER");
  const [adminLevel, setAdminLevel] = useState("PHARMACIST");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    const savedUser = localStorage.getItem("pharmacy_user");
    if (savedUser) {
      try {
        setCurrentUser(JSON.parse(savedUser));
      } catch {
        localStorage.removeItem("pharmacy_user");
      }
    }
  }, []);

  async function syncRoleIds(user: User) {
    localStorage.setItem("pharmacy_user", JSON.stringify(user));
    localStorage.removeItem("pharmacy_customer_id");
    localStorage.removeItem("pharmacy_admin_id");

    if (user.role === "CUSTOMER") {
      const { data: customer } = await supabase
        .from("customers")
        .select("customerId, address")
        .eq("userId", user.userId)
        .maybeSingle();

      if (customer) {
        localStorage.setItem("pharmacy_customer_id", String(customer.customerId));
        if (customer.address) {
          localStorage.setItem("pharmacy_address", customer.address);
        }
      }
    } else {
      const { data: admin } = await supabase
        .from("admins")
        .select("adminId")
        .eq("userId", user.userId)
        .maybeSingle();

      if (admin) {
        localStorage.setItem("pharmacy_admin_id", String(admin.adminId));
      }
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const { data: userRow, error } = await supabase
        .from("users")
        .select("userId, fullName, email, phone, role, password")
        .eq("email", loginEmail.trim().toLowerCase())
        .maybeSingle();

      if (error || !userRow || userRow.password !== loginPassword) {
        setFeedback({ text: "البريد الإلكتروني أو كلمة المرور غير صحيحة.", type: "error" });
        setSubmitting(false);
        return;
      }

      const safeUser: User = {
        userId: userRow.userId,
        fullName: userRow.fullName,
        email: userRow.email,
        phone: userRow.phone ?? undefined,
        role: userRow.role,
      };

      await syncRoleIds(safeUser);
      setCurrentUser(safeUser);
      setFeedback({ text: `أهلاً بك يا ${safeUser.fullName}!`, type: "success" });

      setTimeout(() => {
        router.push(safeUser.role === "ADMIN" ? "/admin" : "/");
      }, 700);
    } catch {
      setFeedback({ text: "حدث خطأ أثناء تسجيل الدخول.", type: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();

      const { data: existing } = await supabase
        .from("users")
        .select("userId")
        .eq("email", normalizedEmail)
        .maybeSingle();

      if (existing) {
        setFeedback({ text: "هذا البريد الإلكتروني مسجل بالفعل.", type: "error" });
        setSubmitting(false);
        return;
      }

      const { data: createdUser, error: userError } = await supabase
        .from("users")
        .insert({
          fullName: fullName.trim(),
          email: normalizedEmail,
          password,
          phone: phone.trim() || null,
          role,
        })
        .select("userId, fullName, email, phone, role")
        .single();

      if (userError || !createdUser) {
        throw new Error("فشل إنشاء حساب المستخدم.");
      }

      if (role === "CUSTOMER") {
        const { data: customerRow, error: custError } = await supabase
          .from("customers")
          .insert({
            userId: createdUser.userId,
            address: address.trim() || null,
          })
          .select("customerId")
          .single();

        if (custError) throw new Error("فشل إنشاء ملف العميل.");

        await supabase.from("carts").insert({
          customerId: customerRow.customerId,
        });
      } else {
        const { error: adminError } = await supabase.from("admins").insert({
          userId: createdUser.userId,
          adminLevel,
        });

        if (adminError) throw new Error("فشل إنشاء ملف الأدمن.");
      }

      await syncRoleIds(createdUser);
      setCurrentUser(createdUser);
      setFeedback({ text: "تم إنشاء الحساب بنجاح!", type: "success" });

      setTimeout(() => {
        router.push(createdUser.role === "ADMIN" ? "/admin" : "/");
      }, 700);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "حدث خطأ أثناء إنشاء الحساب.";
      setFeedback({ text: msg, type: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem("pharmacy_user");
    localStorage.removeItem("pharmacy_customer_id");
    localStorage.removeItem("pharmacy_admin_id");
    localStorage.removeItem("pharmacy_address");
    setCurrentUser(null);
    setFeedback({ text: "تم تسجيل الخروج.", type: "success" });
  }

  return (
    <>
      <Navbar />

      <main className="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        {currentUser && (
          <div className="pharmacy-card p-5 flex items-center justify-between gap-4 border-r-4 border-r-[#39B8AE]">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-[#2878A8]">مسجل الدخول حالياً</p>
              <h2 className="text-lg font-bold text-[#12304A]">{currentUser.fullName}</h2>
              <p className="text-xs text-[#253746]/70">
                {currentUser.email} • الدور: {currentUser.role}
              </p>
            </div>
            <button
              onClick={handleLogout}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100 inline-flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>خروج</span>
            </button>
          </div>
        )}

        <div className="pharmacy-card p-6 sm:p-8 space-y-6">
          {/* Tabs */}
          <div className="grid grid-cols-2 gap-2 bg-[#E7F3F8] p-1.5 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setFeedback(null);
              }}
              className={`py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                mode === "login" ? "bg-[#12304A] text-white shadow-sm" : "text-[#253746]"
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>تسجيل الدخول</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setFeedback(null);
              }}
              className={`py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                mode === "register" ? "bg-[#12304A] text-white shadow-sm" : "text-[#253746]"
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>حساب جديد</span>
            </button>
          </div>

          {feedback && (
            <div
              className={`p-3.5 rounded-xl flex items-center gap-2.5 text-sm font-medium border ${
                feedback.type === "success"
                  ? "bg-[#39B8AE]/15 text-[#12304A] border-[#39B8AE]"
                  : "bg-red-50 text-red-700 border-red-200"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-[#39B8AE] shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {mode === "login" ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#12304A] flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-[#2878A8]" />
                  <span>البريد الإلكتروني</span>
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="input-field w-full px-4 py-3 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#12304A] flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-[#2878A8]" />
                  <span>كلمة المرور</span>
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-field w-full px-4 py-3 text-sm"
                />
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full py-3.5 text-sm">
                {submitting ? "جاري الدخول..." : "دخول"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#12304A]">الاسم الكامل</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="الاسم الثلاثي"
                  className="input-field w-full px-4 py-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-[#12304A]">البريد الإلكتروني</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="input-field w-full px-4 py-3 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-[#12304A] flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-[#2878A8]" />
                    <span>رقم الهاتف</span>
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01xxxxxxxxx"
                    className="input-field w-full px-4 py-3 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#12304A]">كلمة المرور</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="6 أحرف على الأقل"
                  className="input-field w-full px-4 py-3 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-[#12304A] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#2878A8]" />
                  <span>نوع الحساب</span>
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as "CUSTOMER" | "ADMIN")}
                  className="input-field w-full px-4 py-3 text-sm"
                >
                  <option value="CUSTOMER">عميل (CUSTOMER)</option>
                  <option value="ADMIN">صيدلي / أدمن (ADMIN)</option>
                </select>
              </div>

              {role === "CUSTOMER" ? (
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-[#12304A] flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#2878A8]" />
                    <span>عنوان التوصيل الافتراضي</span>
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="المحافظة، الحي، الشارع..."
                    className="input-field w-full px-4 py-3 text-sm"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-[#12304A]">مستوى الصلاحية (adminLevel)</label>
                  <input
                    type="text"
                    value={adminLevel}
                    onChange={(e) => setAdminLevel(e.target.value)}
                    placeholder="PHARMACIST / SUPER_ADMIN"
                    className="input-field w-full px-4 py-3 text-sm"
                  />
                </div>
              )}

              <button type="submit" disabled={submitting} className="btn-accent w-full py-3.5 text-sm">
                {submitting ? "جاري الإنشاء..." : "إنشاء الحساب"}
              </button>
            </form>
          )}
        </div>
      </main>
    </>
  );
}