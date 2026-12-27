"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Search,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  Palette,
  CreditCard,
  Video,
  UserCheck,
  Mail,
  MessageCircle,
  Bell,
} from "lucide-react";
import NewsletterSignup from "@/components/modules/subscribe/subscribe";

type Category = "All" | "Buyers" | "Artists" | "Payments" | "Workshops" | "Account";

interface FAQItem {
  category: Exclude<Category, "All">;
  question: string;
  answer: string;
}

const faqs: FAQItem[] = [
  // For Buyers
  {
    category: "Buyers",
    question: 'Why are artworks listed as "1 of 1" / unique?',
    answer:
      "Every artwork on ArtVault is an original, one-of-a-kind piece. Once purchased, its status changes to Sold and it cannot be re-ordered. Even if an artist creates a similar work later, it is listed as a separate original artwork.",
  },
  {
    category: "Buyers",
    question: "How do I buy an artwork?",
    answer:
      "Browse the gallery at artworks, open the piece you love, click Buy Now, enter your shipping details, and complete your payment securely via PayHere.",
  },
  {
    category: "Buyers",
    question: "How do I track my order or contact the artist?",
    answer:
      "You can view all your purchased artworks inside Customer Dashboard → My Orders. To discuss delivery details or ask questions about a piece, message the artist directly via live chat.",
  },
  {
    category: "Buyers",
    question: "Can I request a return or refund?",
    answer:
      "Sales and deliveries on ArtVault are handled directly by the artist. If an item arrives damaged or you need to discuss a return, please contact the artist directly via chat/message so you can arrange a resolution together.",
  },

  // For Artists
  {
    category: "Artists",
    question: "How do I upload an artwork?",
    answer:
      "Go to Artist Dashboard → Upload New Art, select a medium, enter the artwork dimensions and price in LKR, upload a clear image, and submit your listing for approval.",
  },
  {
    category: "Artists",
    question: "Why isn't my uploaded artwork showing on the gallery yet?",
    answer:
      "All newly uploaded artworks start with a Pending status so our admins can review them. Once approved, your artwork will appear publicly on the Home and Explore Gallery pages.",
  },
  {
    category: "Artists",
    question: "How is my Total Income calculated?",
    answer:
      "Total Income in your Artist Dashboard is calculated exclusively from Sold artworks. Your Total Asset card shows the combined value of all artworks in your portfolio.",
  },
  {
    category: "Artists",
    question: "How do I handle shipping and delivery?",
    answer:
      "Artists coordinate packaging and delivery directly with the buyer using the shipping details attached to the order.",
  },

  // Payments & Security
  {
    category: "Payments",
    question: "What payment methods are supported?",
    answer:
      "ArtVault processes payments securely through PayHere, supporting credit/debit cards, mobile wallets, and online banking.",
  },
  {
    category: "Payments",
    question: "Is my payment information safe?",
    answer:
      "Yes. ArtVault never stores your card or banking details. All transactions are encrypted and processed directly by PayHere.",
  },

  // Workshops
  {
    category: "Workshops",
    question: "How do I book a workshop seat?",
    answer:
      "Visit the Workshops page, choose an upcoming session, and click Book Seat to complete your enrollment.",
  },
  {
    category: "Workshops",
    question: "Where can I see my enrolled workshops?",
    answer:
      "All sessions you've registered for are listed inside Customer Dashboard → My Workshops.",
  },

  // Account & Troubleshooting
  {
    category: "Account",
    question: "I forgot my password — how do I reset it?",
    answer:
      "Click 'Forgot password?' on the Sign In page, enter your registered email address, and follow the secure reset link sent to your inbox. Then enter the new password",
  },
  {
    category: "Account",
    question: 'Why can\'t I see the "Edit / Upload Artwork" options?',
    answer:
      "Upload and portfolio management tools are only available to Artist accounts. Customer accounts are designed for browsing, purchasing art, saving wishlists, and booking workshops.",
  },
];

const categories: { label: Category; icon: React.ElementType }[] = [
  { label: "All", icon: Search },
  { label: "Buyers", icon: ShoppingBag },
  { label: "Artists", icon: Palette },
  { label: "Payments", icon: CreditCard },
  { label: "Workshops", icon: Video },
  { label: "Account", icon: UserCheck },
];

export default function HelpCenterPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<Category>("All");
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const filteredFaqs = faqs.filter((faq) => {
    const matchesCategory =
      activeCategory === "All" || faq.category === activeCategory;
    const matchesSearch =
      faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      faq.answer.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <main className="min-h-screen bg-white text-gray-900">
      {/* 1. HERO SECTION */}
      <section className="relative bg-gradient-to-br from-slate-950 via-slate-900 to-purple-950 text-white py-24 px-6 text-center overflow-hidden">
        <div className="max-w-4xl mx-auto space-y-5 relative z-10">
          <span className="block text-xs font-bold tracking-widest text-purple-400 uppercase">
            ARTVAULT SUPPORT
          </span>
          <h1 className="text-4xl sm:text-6xl font-extrabold font-serif">
            How Can We{" "}
            <span className="bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
              Help You?
            </span>
          </h1>
          <p className="text-gray-300 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
            Find quick answers about buying 1-of-1 original art, uploading your portfolio, PayHere checkout, and workshops.
          </p>

          {/* Search Bar */}
         {/*  <div className="max-w-xl mx-auto pt-4 relative">
            <Search
              size={18}
              className="absolute left-4 top-[calc(50%+8px)] -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setOpenIndex(null);
              }}
              placeholder="Search questions (e.g. refund, PayHere, upload, password)..."
              className="w-full pl-11 pr-4 py-3.5 rounded-full bg-white text-gray-900 text-sm placeholder:text-gray-400 shadow-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div> */}
        </div>
      </section>

      {/* 2. CATEGORY FILTER TABS */}
      <section className="bg-slate-50 border-b border-gray-100 py-6 px-6">
        <div className="max-w-5xl mx-auto flex flex-wrap justify-center gap-3">
          {categories.map(({ label, icon: Icon }) => {
            const isActive = activeCategory === label;
            return (
              <button
                key={label}
                onClick={() => {
                  setActiveCategory(label);
                  setOpenIndex(null);
                }}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                  isActive
                    ? "bg-purple-600 text-white shadow-md shadow-purple-200"
                    : "bg-white text-gray-600 border border-gray-200 hover:border-purple-300 hover:text-purple-600"
                }`}
              >
                <Icon size={14} />
                {label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. CORE FAQ ACCORDION SECTION */}
      <section className="max-w-4xl mx-auto px-6 py-20 space-y-10">
        <div className="text-center max-w-2xl mx-auto">
          <span className="block mb-2 text-xs font-bold text-purple-600 uppercase tracking-wider">
            FREQUENTLY ASKED QUESTIONS
          </span>
          <h2 className="text-3xl font-bold font-serif mb-3">
            {activeCategory === "All"
              ? "Everything You Need to Know"
              : `${activeCategory} Help`}
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
            Click any question below to expand the answer.
          </p>
        </div>

        {filteredFaqs.length === 0 ? (
          <div className="text-center py-12 bg-gray-50 border border-dashed border-gray-200 rounded-2xl">
            <p className="text-sm text-gray-500">
              No matching questions found for{" "}
              <span className="font-bold text-gray-800">"{searchQuery}"</span>.
            </p>
            <button
              onClick={() => {
                setSearchQuery("");
                setActiveCategory("All");
              }}
              className="mt-3 text-xs font-bold text-purple-600 hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredFaqs.map((faq, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div
                  key={idx}
                  className={`border rounded-2xl transition overflow-hidden ${
                    isOpen
                      ? "border-purple-300 bg-purple-50/30 shadow-sm"
                      : "border-gray-200 bg-white hover:border-purple-200"
                  }`}
                >
                  <button
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600">
                        {faq.category}
                      </span>
                      <h3 className="font-serif font-bold text-base sm:text-lg text-slate-900">
                        {faq.question}
                      </h3>
                    </div>
                    <span className="text-purple-600 shrink-0">
                      {isOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="px-6 pb-5 pt-0 text-sm text-gray-600 leading-relaxed border-t border-purple-100/60 mt-1 pt-4">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. "STILL NEED HELP?" SUPPORT BOX */}
      <section className="bg-gray-50/70 border-t border-gray-100 py-20 px-6">
        <div className="max-w-4xl mx-auto text-center space-y-8">
          <div className="max-w-2xl mx-auto">
            <span className="block mb-2 text-xs font-bold text-purple-600 uppercase tracking-wider">
              DIRECT SUPPORT
            </span>
            <h2 className="text-3xl font-bold font-serif mb-3">
              Still Need Help?
            </h2>
            <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
              Can't find what you're looking for? Reach out to our support team or chat directly with an artist.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="p-8 bg-white border border-gray-100 rounded-2xl shadow-sm space-y-4">
              <div className="w-12 h-12 mx-auto rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Mail size={22} />
              </div>
              <h3 className="font-serif font-bold text-lg text-slate-900">
                Email Support
              </h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                Have an account, payment, or order dispute issue? Send us a message directly.
              </p>
              <a
                href="mailto:artvault4official@gmail.com"
                className="inline-block px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-full uppercase tracking-wider transition shadow-md shadow-purple-200"
              >
                artvault4official@gmail.com
              </a>
            </div>

            <div className="p-8 bg-white border border-gray-100 rounded-2xl shadow-sm space-y-4">
              <div className="w-12 h-12 mx-auto rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <MessageCircle size={22} />
              </div>
              <h3 className="font-serif font-bold text-lg text-slate-900">
                Chat with an Artist
              </h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                Need to arrange shipping, ask about a piece, or discuss a return directly?
              </p>
              <Link
                href="/messages"
                className="inline-block px-6 py-2.5 bg-white border border-purple-300 text-purple-700 hover:bg-purple-50 text-xs font-bold rounded-full uppercase tracking-wider transition"
              >
                Open Messages
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 5. CALL TO ACTION BANNER */}
      <section className="bg-gradient-to-r from-indigo-900 via-purple-700 to-pink-500 text-white py-16 px-6 text-center">
        <div className="max-w-2xl mx-auto flex flex-col items-center">
          <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center mb-4 backdrop-blur-md">
            <Bell size={20} className="text-white" />
          </div>
          <h2 className="text-3xl font-serif font-bold mb-3">
            Stay Informed & Inspired
          </h2>
          <p className="text-xs text-purple-100 leading-relaxed mb-8 max-w-lg">
            Our intelligent notification system ensures that you're always connected to the artists and events you love.
          </p>

          <NewsletterSignup />
        </div>
      </section>
    </main>
  );
}