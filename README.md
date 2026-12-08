# randombranch

[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![ESLint](https://img.shields.io/badge/ESLint-10-4B32C3?logo=eslint&logoColor=white)](https://eslint.org)
[![Last commit](https://img.shields.io/github/last-commit/dmendoza05/randombranch)](https://github.com/dmendoza05/randombranch/commits/main)
[![Repo size](https://img.shields.io/github/repo-size/dmendoza05/randombranch)](https://github.com/dmendoza05/randombranch)

The personal site of **Daniel Mendoza**: a calling card and a place to showcase my work.

## About

This site does one thing: introduce me and point to what I've built. It is meant to stay **super lightweight**:

- **Fast first load.** Minimal JavaScript, no heavy UI libraries, no client-side bloat.
- **Static wherever possible.** Pages are pre-rendered at build time.
- **Content first.** A short intro, a curated list of works, and ways to get in touch.

## Tech Stack

| Layer      | Choice                                                            |
| ---------- | ----------------------------------------------------------------- |
| Framework  | [Next.js 16](https://nextjs.org) (App Router, Turbopack)          |
| UI         | [React 19](https://react.dev)                                     |
| Language   | [TypeScript 5](https://www.typescriptlang.org)                    |
| Styling    | [Tailwind CSS 4](https://tailwindcss.com)                         |
| Fonts      | [`next/font`](https://nextjs.org/docs/app/api-reference/components/font) (Geist) |
| Linting    | [ESLint 10](https://eslint.org) with `eslint-config-next`         |

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Edit `app/page.tsx` and the page updates as you save.

### Scripts

| Command         | Description                    |
| --------------- | ------------------------------ |
| `npm run dev`   | Start the dev server           |
| `npm run build` | Build for production           |
| `npm run start` | Serve the production build     |
| `npm run lint`  | Lint the codebase              |

## Project Structure

```
app/
  layout.tsx    # Root layout, fonts, metadata
  page.tsx      # Home page
  globals.css   # Tailwind entry + global styles
public/         # Static assets
```

## Docs

- [Daily Unsplash photos (cron job)](docs/unsplash-daily-photos.md): where the daily Worker cron lives, what it stores in R2, and how to run it locally.

## Contact

Built and maintained by Daniel Mendoza · [GitHub](https://github.com/dmendoza05)
