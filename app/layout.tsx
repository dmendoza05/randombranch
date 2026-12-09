import type { Metadata } from "next";
import {
  Dancing_Script,
  Geist,
  Geist_Mono,
  Permanent_Marker,
} from "next/font/google";
import Preloader from "@/components/Preloader";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Cursive, for the hand-drawn "today's" on the daily-branches slide (components/slides/daily-branches/Flair.tsx).
const script = Dancing_Script({
  variable: "--font-script",
  subsets: ["latin"],
});

// Marker, for the spray-painted "(es)" on the daily-branches slide (components/slides/daily-branches/Flair.tsx).
const graffiti = Permanent_Marker({
  variable: "--font-graffiti",
  weight: "400",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    template: "%s · Randombranch",
    default: "Randombranch",
  },
  description:
    "Randombranch: a personal site with a daily gallery of branch photography and a showcase of selected work.",
  applicationName: "Randombranch",
  authors: [{ name: "Daniel Mendoza", url: "https://github.com/dmendoza05" }],
  creator: "Daniel Mendoza",
  openGraph: {
    type: "website",
    siteName: "Randombranch",
    title: "Randombranch",
    description:
      "A personal site with a daily gallery of branch photography and a showcase of selected work.",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${script.variable} ${graffiti.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white font-sans text-zinc-900 dark:bg-black dark:text-zinc-100">
        <Preloader />
        {children}
      </body>
    </html>
  );
}
