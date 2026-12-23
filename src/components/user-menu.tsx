import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";

/** Reads the session cookie, so it must be rendered inside <Suspense>. */
export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link href="/login" className="btn-primary py-1.5">
        Sign in
      </Link>
    );
  }
  return (
    <span className="flex items-center gap-4">
      <Link href="/shortlist" className="hover:text-brand">
        Shortlist
      </Link>
      <Link href="/account" className="hover:text-brand">
        My searches
      </Link>
      {user.isAdmin && (
        <Link href="/admin" className="hover:text-brand">
          Admin
        </Link>
      )}
    </span>
  );
}
