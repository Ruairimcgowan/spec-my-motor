import type { ReactNode } from "react";

/** Simple readable layout for text pages (how it works, dealers, privacy). */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl space-y-4 px-4 py-10 leading-relaxed [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_p]:text-[15px] [&_ul]:list-disc [&_ul]:space-y-1 [&_a]:text-brand [&_a]:underline">
      {children}
    </article>
  );
}
