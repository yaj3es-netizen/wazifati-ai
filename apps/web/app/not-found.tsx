import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="text-sm font-medium text-accent">404</p>
        <h1 className="mt-2 text-2xl font-semibold" lang="ar">الصفحة غير موجودة</h1>
        <p className="mt-1 text-muted" lang="en">Page not found</p>
        <Link href="/" className="mt-6 inline-flex h-10 items-center rounded-[10px] bg-accent px-4 text-sm font-medium text-accent-fg">وظيفتي · Home</Link>
      </div>
    </main>
  );
}
