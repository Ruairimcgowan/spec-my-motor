"use server";
/**
 * Admin server actions. Every one checks the caller is an admin (ADMIN_EMAILS) first, then
 * redirects back with a short message in the URL (?ok=… or ?error=…).
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import { getDb } from "@/db/client";
import * as t from "@/db/schema";
import {
  addListingByRegistration,
  createDealer,
  retryJob,
  setDealerConsent,
  setDealerFeed,
} from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";
import { decodeAndApply } from "@/lib/decode";
import { importFeed, sniffFeedType } from "@/lib/ingest";
import { setListingStatus } from "@/lib/listings";
import { runWorkerTick } from "@/lib/worker";

const str = (f: FormData, k: string) => String(f.get(k) ?? "");

function message(err: unknown) {
  if (err instanceof ZodError) return err.issues.map((i) => i.message).join(". ");
  return err instanceof Error ? err.message : String(err);
}

function back(path: string, params: Record<string, string>): never {
  redirect(`${path}?${new URLSearchParams(params)}`);
}

export async function createDealerAction(formData: FormData) {
  await requireAdmin();
  let id: number;
  try {
    const d = await createDealer(getDb(), {
      name: str(formData, "name"),
      town: str(formData, "town"),
      address: str(formData, "address"),
      postcode: str(formData, "postcode"),
      phone: str(formData, "phone"),
      email: str(formData, "email"),
      website: str(formData, "website"),
      feedType: str(formData, "feedType") as "manual",
      feedUrl: str(formData, "feedUrl"),
      consent: formData.get("consent") === "on",
      consentNotes: str(formData, "consentNotes"),
    });
    id = d.id;
  } catch (err) {
    back("/admin/dealers", { error: message(err) });
  }
  revalidatePath("/admin/dealers");
  back(`/admin/dealers/${id}`, { ok: "Dealer added." });
}

export async function dealerConsentAction(formData: FormData) {
  await requireAdmin();
  const id = Number(formData.get("id"));
  const given = formData.get("given") === "1";
  try {
    await setDealerConsent(
      getDb(),
      id,
      given
        ? { given: true, notes: str(formData, "notes") }
        : { given: false, notes: str(formData, "notes") },
    );
  } catch (err) {
    back(`/admin/dealers/${id}`, { error: message(err) });
  }
  revalidatePath(`/admin/dealers/${id}`);
  back(`/admin/dealers/${id}`, {
    ok: given ? "Consent recorded." : "Consent withdrawn. Their cars are no longer shown.",
  });
}

export async function dealerFeedAction(formData: FormData) {
  await requireAdmin();
  const id = Number(formData.get("id"));
  try {
    await setDealerFeed(getDb(), id, {
      feedType: str(formData, "feedType") as "csv",
      feedUrl: str(formData, "feedUrl").trim() || null,
      mappingJson: str(formData, "mapping"),
    });
  } catch (err) {
    back(`/admin/dealers/${id}`, { error: message(err) });
  }
  back(`/admin/dealers/${id}`, { ok: "Feed settings saved." });
}

export async function uploadFeedAction(formData: FormData) {
  await requireAdmin();
  const dealerId = Number(formData.get("dealerId"));
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) back("/admin/feeds", { error: "Choose a file." });
  if (file.size > 20_000_000) back("/admin/feeds", { error: "File is larger than 20 MB." });
  const content = await file.text();
  const chosen = str(formData, "type");
  const type =
    chosen === "csv" || chosen === "xml" || chosen === "json"
      ? chosen
      : sniffFeedType(content, file.name);
  let runId: number;
  try {
    ({ runId } = await importFeed(getDb(), dealerId, content, { type }));
  } catch (err) {
    back("/admin/feeds", { error: message(err) });
  }
  revalidatePath("/admin/feeds");
  back("/admin/feeds", { ok: `Feed imported (run #${runId}). Decodes and alerts are queued.` });
}

export async function addListingAction(formData: FormData) {
  await requireAdmin();
  let listingId: number;
  let note = "";
  try {
    const r = await addListingByRegistration(getDb(), {
      dealerId: str(formData, "dealerId"),
      vrm: str(formData, "vrm"),
      vin: str(formData, "vin"),
      make: str(formData, "make"),
      model: str(formData, "model"),
      price: str(formData, "price"),
      mileage: str(formData, "mileage") || null,
      title: str(formData, "title"),
      description: str(formData, "description"),
      url: str(formData, "url"),
      decodeNow: formData.get("decodeNow") === "on",
    } as never);
    listingId = r.listingId;
    note = r.decode.status;
  } catch (err) {
    back("/admin/cars", { error: message(err) });
  }
  back("/admin/cars", {
    ok:
      note === "mismatch"
        ? "Car added, but the build sheet for that registration belongs to a different car, so it wasn't used. Add the VIN to look it up."
        : `Car added (decode: ${note.replace("_", " ")}).`,
    id: String(listingId),
  });
}

export async function decodeListingAction(formData: FormData) {
  await requireAdmin();
  const listingId = Number(formData.get("listingId"));
  const db = getDb();
  const [l] = await db.select().from(t.listings).where(eq(t.listings.id, listingId));
  if (!l?.vehicleId) back("/admin/cars", { error: "That listing has no VIN or registration." });
  const outcome = await decodeAndApply(db, l.vehicleId);
  const text =
    outcome.status === "cap_reached"
      ? `Spend cap reached (${outcome.cap}). Not decoded.`
      : outcome.status === "error"
        ? `Decode failed: ${outcome.error}`
        : outcome.status === "mismatch"
          ? `Not applied: the build sheet for that registration is a ${outcome.found}, a different car. Private plates move, so try the VIN.`
          : `Decode: ${outcome.status.replace("_", " ")}${outcome.status === "decoded" && outcome.cached ? " (from cache, no charge)" : ""}.`;
  revalidatePath("/admin/cars");
  back("/admin/cars", outcome.status === "error" ? { error: text } : { ok: text });
}

export async function setListingStatusAction(formData: FormData) {
  await requireAdmin();
  const status = str(formData, "status");
  if (status !== "live" && status !== "sold" && status !== "removed") back("/admin/cars", {});
  await setListingStatus(getDb(), Number(formData.get("listingId")), status);
  revalidatePath("/admin/cars");
  back("/admin/cars", { ok: `Marked ${status}.` });
}

export async function retryJobAction(formData: FormData) {
  await requireAdmin();
  await retryJob(getDb(), Number(formData.get("id")));
  back("/admin/jobs", { ok: "Job queued again." });
}

export async function runTickAction() {
  await requireAdmin();
  const r = await runWorkerTick(getDb(), new Date(), { forceDigest: false });
  back("/admin/jobs", {
    ok: `Ran ${r.jobs.done} job(s), ${r.jobs.failed} failed; sent ${r.instantEmails} instant alert(s), ${r.digestEmails} digest(s); fetched ${r.feeds} feed(s).`,
  });
}
