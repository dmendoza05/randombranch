export default async function Footer() {
  "use cache";
  return (
    <footer className="mx-auto w-full max-w-3xl px-6 py-8 text-sm text-zinc-500">
      © {new Date().getFullYear()} Daniel Mendoza
    </footer>
  );
}
