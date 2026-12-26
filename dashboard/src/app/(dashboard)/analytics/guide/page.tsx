"use client"

import Link from "next/link"
import { BookOpen, ArrowUpLeft } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"

const GUIDE_SECTIONS = [
  {
    num: 1,
    href: "/analytics/overview",
    title: "نظرة عامة",
    enTitle: "Overview",
    question: "شنو هي القيمة اللي جاب الوكيل؟",
    metrics:
      "المحادثات، الزوار المتفاعلين، المنتجات اللي زادها الوكيل، الطلبات بمساعدة الوكيل، المبيعات المنسوبة للوكيل، نسبة حل الدعم، نسبة التحويل لموظف، متوسط وقت الرد + رسم بياني يومي.",
  },
  {
    num: 2,
    href: "/analytics/sales",
    title: "أداء المبيعات",
    enTitle: "Sales Performance",
    question: "شحال باع الوكيل ولا أثر ف بيعو؟",
    metrics:
      "المنتجات المقترحة، النقرات، محاولات الإضافة للسلة ونجاحها، الوحدات وقيمة السلة، الشيكاوْتات المبدوءة، الطلبات المؤداة، نسبة التحول.",
  },
  {
    num: 3,
    href: "/analytics/cart-checkout",
    title: "السلة والشيكاوت",
    enTitle: "Cart & Checkout",
    question: "فين كيضيعو الزبناء؟",
    metrics:
      "الإضافات للسلة، المنتجات المحيدة ولا المعدلة، تحديثات السلة الفاشلة، جلسات الشيكاوت، المكتمل مقابل المتروك، متوسط قيمة الطلب (AOV).",
  },
  {
    num: 4,
    href: "/analytics/support",
    title: "دعم الزبناء",
    enTitle: "Customer Support",
    question: "واش الوكيل كيعاون فعلاً؟",
    metrics:
      "محادثات الدعم، المحلول منها، المحول لموظف، اللي ما تحلش، وقت أول جواب، متوسط وقت الحل، رضا الزبون (CSAT) + جدول التذاكر والتحويلات.",
  },
  {
    num: 5,
    href: "/analytics/activity",
    title: "نشاط الوكيل",
    enTitle: "Agent Activity",
    question: "شنو دار الوكيل بالضبط مع كل زبون؟",
    metrics:
      "مستكشف الجلسات: جدول زمني خطوة بخطوة، استدعاءات الأدوات بنجاحها وفشلها، نص المحادثة مع سجلات التنفيذ، وحالة الطلب الموثق.",
  },
  {
    num: 6,
    href: "/analytics/products",
    title: "أداء المنتجات",
    enTitle: "Product Performance",
    question: "شنو هي المنتجات اللي كينجح الوكيل ف بيعها؟",
    metrics:
      "المقترح والمضاف والمؤدى لكل منتج، الإيرادات، المنتجات المحيدة من السلة، والفئات التي فيها أسئلة بزاف.",
  },
  {
    num: 7,
    href: "/analytics/cost-roi",
    title: "الكلفة والعائد",
    enTitle: "Cost & ROI",
    question: "شحال كيكلف النظام مقابل شنو كيجيب؟",
    metrics:
      "كلفة النموذج اللغوي والاستضافة والـ API، كلفة المحادثة، كلفة الحالة المحلولة، كلفة الطلب بمساعدة الوكيل، التوفير ف وقت الموظفين، المبيعات المنسوبة والعائد (ROI).",
  },
  {
    num: 8,
    href: "/analytics/quality",
    title: "الجودة والموثوقية",
    enTitle: "Quality & Reliability",
    question: "واش نقدرو نثقو ف الوكيل؟",
    metrics:
      "نسبة نجاح وفشل الأدوات، وقت الرد، عمليات البحث الفاشلة، التوصيات الغلط، الأجوبة غير الموثقة، أسباب التحويل لموظف، الملاحظات السلبية، وكلفة النموذج اللغوي لكل مهمة.",
  },
]

export default function AnalyticsGuidePage() {
  return (
    <div className="space-y-6" dir="rtl">
      <div className="border-b border-gray-200 pb-5">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              دليل لوحة المتابعة — Analytics Systeme
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              كل عميل كيشوف غير المعطيات ديالو. ثمانية ديال الأقسام لتتبع أداء سير عمل Voiceflow داخل ودجت الموقع.
            </p>
          </div>
        </div>
      </div>

      <Card className="border-gray-200/80 shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            خطة الأقسام الثمانية (8 Sections Guide)
          </CardTitle>
          <CardDescription>
            اضغط على أي قسم للانتقال مباشرة إلى لوحة التحليلات الخاصة به
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50/70 text-xs text-gray-500">
                  <th className="py-3 px-3 font-semibold w-12">#</th>
                  <th className="py-3 px-4 font-semibold w-44">القسم</th>
                  <th className="py-3 px-4 font-semibold w-64">السؤال اللي كيجاوب عليه</th>
                  <th className="py-3 px-4 font-semibold">أهم المؤشرات المنفذة</th>
                  <th className="py-3 px-3 font-semibold w-28 text-center">الانتقال</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {GUIDE_SECTIONS.map((sec) => (
                  <tr key={sec.num} className="hover:bg-gray-50/80 transition align-top">
                    <td className="py-3.5 px-3 font-bold text-gray-400">{sec.num}</td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-gray-900">{sec.title}</div>
                      <div className="text-xs text-gray-400 font-sans" dir="ltr">
                        {sec.enTitle}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-blue-700">
                      {sec.question}
                    </td>
                    <td className="py-3.5 px-4 text-gray-600 leading-relaxed">
                      {sec.metrics}
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <Link
                        href={sec.href}
                        className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition"
                      >
                        فتح
                        <ArrowUpLeft className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
