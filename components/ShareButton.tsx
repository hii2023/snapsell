"use client";

import { useEffect, useRef, useState } from "react";
import { STORE_URL } from "@/lib/seo";

// Shares the product LINK only (no photo file, no caption). WhatsApp, Instagram
// and others build the photo + title + price card themselves from the page's
// Open Graph tags, so the whole card stays clickable. Attaching the photo as a
// file would send a plain image with no link behind it.
//
// `compact` is the round icon that sits on a product card's photo. Render it
// beside the card's <Link>, never inside it, so a tap doesn't open the product.
export default function ShareButton({
  code,
  title,
  compact = false,
}: {
  code: string;
  title: string;
  compact?: boolean;
}) {
  // Always the public store address, even when tapped on the admin host.
  const url = `${STORE_URL}/p/${encodeURIComponent(code)}`;
  const [note, setNote] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function share() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        // Closing the share sheet is not an error; anything else falls back to copy.
        if ((e as Error)?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNote("Link copied");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setNote(""), 2000);
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      aria-label={compact ? `Share ${title}` : undefined}
      className={
        compact
          ? "absolute bottom-1.5 left-1.5 flex h-9 min-w-9 items-center justify-center gap-1 rounded-full bg-white/90 px-2 text-[11px] font-medium text-neutral-700 shadow-sm backdrop-blur-sm hover:bg-white active:scale-95"
          : "flex shrink-0 items-center gap-1.5 rounded-full border border-neutral-300 px-3.5 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 active:scale-95"
      }
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
      </svg>
      <span aria-live="polite" className={compact && !note ? "sr-only" : undefined}>{note || (compact ? "" : "Share")}</span>
    </button>
  );
}
