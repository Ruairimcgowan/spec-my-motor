import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminNav, AdminOnly } from "@/components/admin";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="mx-auto max-w-[96rem] space-y-6 px-4 py-6">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <AdminOnly>
          <AdminNav />
          {children}
        </AdminOnly>
      </Suspense>
    </div>
  );
}
