import type { Metadata } from "next";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Showcase",
  description: "Selected work and side projects from Randombranch.",
};

type Work = {
  title: string;
  description: string;
  tags: string[];
  href?: string;
};

// Placeholder entries: replace with real projects.
const works: Work[] = [
  {
    title: "randombranch",
    description: "This site. A lightweight personal calling card.",
    tags: ["Next.js", "React", "Tailwind CSS"],
    href: "https://github.com/dmendoza05/randombranch",
  },
  {
    title: "Project Two",
    description: "A short description of what it is and why it matters.",
    tags: ["TypeScript"],
  },
  {
    title: "Project Three",
    description: "A short description of what it is and why it matters.",
    tags: ["Design"],
  },
];

export default function Showcase() {
  return (
    <>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-6 py-12">
        <section className="flex flex-col gap-10">
          <header className="flex flex-col gap-3">
            <h1 className="text-4xl font-semibold tracking-tight">Showcase</h1>
            <p className="text-lg text-zinc-600 dark:text-zinc-400">
              Selected work and side projects.
            </p>
          </header>
          <ul className="grid gap-4 sm:grid-cols-2">
            {works.map((work) => {
              const card = (
                <>
                  <h2 className="font-semibold">{work.title}</h2>
                  <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                    {work.description}
                  </p>
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {work.tags.map((tag) => (
                      <li
                        key={tag}
                        className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                      >
                        {tag}
                      </li>
                    ))}
                  </ul>
                </>
              );
              const cardClass =
                "block h-full rounded-xl border border-zinc-200 p-5 dark:border-zinc-800";
              return (
                <li key={work.title}>
                  {work.href ? (
                    <a
                      href={work.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${cardClass} transition-colors hover:border-zinc-400 dark:hover:border-zinc-600`}
                    >
                      {card}
                    </a>
                  ) : (
                    <div className={cardClass}>{card}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </main>
      <Footer />
    </>
  );
}
