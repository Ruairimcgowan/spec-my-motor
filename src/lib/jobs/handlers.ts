/** What each job type does. Kept separate from the queue to avoid circular imports. */
import { inferFromPhotos, extractListingText } from "@/lib/ai/extract";
import { matchListing } from "@/lib/alerts";
import { decodeJob } from "@/lib/decode";
import type { JobHandler, JobType } from "./queue";

export const handlers: Partial<Record<JobType, JobHandler>> = {
  match_listing: async (db, p) => {
    await matchListing(db, Number(p.listingId));
  },
  decode_vehicle: decodeJob,
  extract_listing_text: async (db, p) => {
    await extractListingText(db, Number(p.listingId));
  },
  infer_from_photos: async (db, p) => {
    await inferFromPhotos(db, Number(p.listingId));
  },
};

/** Register more handlers (e.g. AI extraction) from their own modules. */
export function registerHandler(type: JobType, handler: JobHandler) {
  handlers[type] = handler;
}
