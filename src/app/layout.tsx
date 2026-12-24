import type { Metadata } from "next";
import { Alexandria, Manrope } from "next/font/google";
import "./globals.css";

const alexandria = Alexandria({
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-alexandria",
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-manrope",
});

export const metadata: Metadata = {
  title: "صيدلية أونلاين | Online Pharmacy",
  description: "منصة صيدلية أونلاين لطلب الأدوية ومراجعة الروشتات الطبية",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl" className={`${alexandria.variable} ${manrope.variable}`}>
      <body className="min-h-screen flex flex-col bg-[#E7F3F8] text-[#253746]">
        {children}
      </body>
    </html>
  );
}