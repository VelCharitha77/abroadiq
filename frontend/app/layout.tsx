"use client";

import "./globals.css";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe,
  Compass,
  Sparkles,
  GitCompare,
  Search,
  Calculator,
  Headphones,
  BarChart3,
  Menu,
  X,
  Sun,
  Moon,
  User,
} from "lucide-react";

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "AbroadIQ";

const NAV_ITEMS = [
  { href: "/explore", label: "Explore", icon: Globe },
  { href: "/recommend", label: "For You", icon: Sparkles },
  { href: "/compare", label: "Compare", icon: GitCompare },
  { href: "/search", label: "Search", icon: Search },
  { href: "/budget", label: "Budget", icon: Calculator },
  { href: "/guides", label: "Guides", icon: Headphones },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
];

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const toggleDark = () => {
    setDarkMode(!darkMode);
    document.documentElement.classList.toggle("dark");
  };

  return (
    <html lang="en" className={darkMode ? "dark" : ""}>
      <head>
        <title>{APP_NAME}</title>
        <meta
          name="description"
          content="AI-powered study abroad intelligence platform"
        />
      </head>
      <body className="min-h-screen">
        {/* Top bar */}
        <header className="fixed top-0 left-0 right-0 z-50 h-14 bg-white/80 dark:bg-charcoal-300/80 backdrop-blur-md border-b border-sand-200 dark:border-charcoal-50">
          <div className="flex items-center justify-between h-full px-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="lg:hidden btn-ghost p-2"
                aria-label="Toggle menu"
              >
                {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
              <Link href="/" className="flex items-center gap-2">
                <Compass
                  className="text-terracotta-400"
                  size={24}
                  strokeWidth={2.5}
                />
                <span className="font-display text-xl font-bold text-forest-500 dark:text-cream">
                  {APP_NAME}
                </span>
              </Link>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={toggleDark}
                className="btn-ghost p-2"
                aria-label="Toggle dark mode"
              >
                {darkMode ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <Link href="/" className="btn-ghost p-2" aria-label="Profile">
                <User size={18} />
              </Link>
            </div>
          </div>
        </header>

        <div className="flex pt-14">
          {/* Sidebar */}
          <aside
            className={`fixed lg:sticky top-14 left-0 z-40 h-[calc(100vh-3.5rem)] w-56 bg-white/90 dark:bg-charcoal-200/90 backdrop-blur-md border-r border-sand-200 dark:border-charcoal-50 transition-transform duration-300 lg:translate-x-0 ${
              sidebarOpen ? "translate-x-0" : "-translate-x-full"
            }`}
          >
            <nav className="flex flex-col gap-1 p-3 pt-4">
              {NAV_ITEMS.map((item) => {
                const isActive = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-body transition-all duration-200 ${
                      isActive
                        ? "bg-terracotta-50 dark:bg-terracotta-500/10 text-terracotta-400 font-semibold"
                        : "text-forest-400 dark:text-sand-300 hover:bg-sand-200/50 dark:hover:bg-charcoal-100/50 hover:text-forest-500 dark:hover:text-cream"
                    }`}
                  >
                    <Icon size={18} strokeWidth={isActive ? 2.5 : 2} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </aside>

          {/* Mobile overlay */}
          {sidebarOpen && (
            <div
              className="fixed inset-0 z-30 bg-black/20 lg:hidden"
              onClick={() => setSidebarOpen(false)}
            />
          )}

          {/* Main content */}
          <main className="flex-1 min-h-[calc(100vh-3.5rem)] lg:ml-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={pathname}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="p-4 md:p-6 lg:p-8 max-w-7xl mx-auto"
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </body>
    </html>
  );
}
