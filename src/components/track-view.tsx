"use client";

import { useEffect, useRef } from "react";
import { trackViewAction, type ViewEvent } from "@/app/actions/track";

/** Records one page view when the page is shown (once per distinct event). */
export function TrackView({ event }: { event: ViewEvent }) {
  const key = JSON.stringify(event);
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (sent.current === key) return;
    sent.current = key;
    trackViewAction(JSON.parse(key) as ViewEvent).catch(() => {});
  }, [key]);
  return null;
}
