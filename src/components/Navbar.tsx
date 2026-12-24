"use client";

import Link from "next/link";
import { ShoppingCart, User, Pill, ClipboardList, ShieldCheck } from "lucide-react";

export default function Navbar() {
  return (
    <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-[#12304A]/10 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="w-10 h-10 rounded-xl bg-[#12304A] flex items-center justify-center text-[#39B8AE] group-hover:bg-[#2878A8] transition-colors">
            <Pill className="w-5 h-5" />
          </div>
          <div className="flex flex-col leading-tight">
            <span className="font-bold text-lg text-[#12304A]">صيدلية شفاء</span>
            <span className="text-[11px] font-medium text-[#2878A8] tracking-wide" style={{ fontFamily: "var(--font-manrope)" }}>
              ONLINE PHARMACY
            </span>
          </div>
        </Link>

        {/* Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#253746]">
          <Link href="/" className="hover:text-[#39B8AE] transition-colors">
            الرئيسية
          </Link>
          <Link href="/orders" className="flex items-center gap-1.5 hover:text-[#39B8AE] transition-colors">
            <ClipboardList className="w-4 h-4" />
            <span>طلباتي</span>
          </Link>
          <Link href="/admin" className="flex items-center gap-1.5 hover:text-[#39B8AE] transition-colors">
            <ShieldCheck className="w-4 h-4" />
            <span>لوحة الأدمن</span>
          </Link>
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-3">
          <Link
            href="/cart"
            className="relative p-2.5 rounded-xl bg-[#E7F3F8] text-[#12304A] hover:bg-[#39B8AE] hover:text-white transition-colors"
            title="السلة"
          >
            <ShoppingCart className="w-5 h-5" />
          </Link>

          <Link
            href="/auth"
            className="btn-primary px-4 py-2 text-sm flex items-center gap-2"
          >
            <User className="w-4 h-4" />
            <span className="hidden sm:inline">دخول</span>
          </Link>
        </div>
      </div>
    </header>
  );
}