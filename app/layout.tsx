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

// Cursive, for the hand-drawn "today's" on slide 2 (DistantBeacon).
const script = Dancing_Script({
  variable: "--font-script",
  subsets: ["latin"],
});

// Marker, for the spray-painted "(es)" on slide 2 (DistantBeacon).
const graffiti = Permanent_Marker({
  variable: "--font-graffiti",
  weight: "400",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    template: "%s · Daniel Mendoza",
    default: "Daniel Mendoza",
  },
  description:
    "Daniel Mendoza: a calling card and a showcase of selected work.",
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
