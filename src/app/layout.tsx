import type { Metadata } from "next";
import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import { NavigationProgress } from "@/components/navigation-progress";
import { DEFAULT_THEME, THEME_STORAGE_KEY } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const themeBootstrapScript = `(() => {
  const storageKey = ${JSON.stringify(THEME_STORAGE_KEY)};
  const fallbackTheme = ${JSON.stringify(DEFAULT_THEME)};
  const root = document.documentElement;

  try {
    const savedTheme = window.localStorage.getItem(storageKey);
    root.dataset.theme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : fallbackTheme;
  } catch {
    root.dataset.theme = fallbackTheme;
  }
})();`;

export const metadata: Metadata = {
  title: "\u0041\u0049 \u8bbf\u8c08\u8c03\u7814\u5e73\u53f0",
  description: "\u9762\u5411\u793e\u4f1a\u8c03\u67e5\u4e0e\u5165\u6237\u8bbf\u8c08\u7684 AI \u8bbf\u8c08\u9879\u76ee\u5de5\u4f5c\u53f0\u3002",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html data-theme={DEFAULT_THEME} lang="zh-CN" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <Script id="theme-bootstrap" strategy="beforeInteractive">
          {themeBootstrapScript}
        </Script>
        <NavigationProgress />
        {children}
      </body>
    </html>
  );
}
