"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { requireUser, SESSION_COOKIE } from "@/lib/auth/session";
import { deleteAccount } from "@/lib/privacy";

/** Delete the signed-in user's account and personal data. Needs the box ticked. */
export async function deleteAccountAction(formData: FormData) {
  const user = await requireUser("/account");
  if (formData.get("confirm") !== "yes") redirect("/account?error=confirm");
  await deleteAccount(getDb(), user.id);
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/?deleted=1");
}
