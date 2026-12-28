"use client";

/** Visually hidden live region announcing phase changes to screen readers. */
export function LiveRegion({ message }: { message: string }) {
  return (
    <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {message}
    </span>
  );
}
