import type { Metadata } from "next";
import Link from "next/link";
import { Prose } from "@/components/prose";
import { SOURCE_LABELS } from "@/lib/matching/labels";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "How SpecMyMotor finds used cars by exact factory spec: build sheets, match scores, near misses and alerts.",
};

export default function HowItWorks() {
  return (
    <Prose>
      <h1>How it works</h1>
      <p>
        Most car sites let you filter by make, model, price and mileage. If you want a particular
        colour with a particular set of options, you end up reading hundreds of adverts — and
        adverts are often incomplete or wrong. SpecMyMotor searches by the car&apos;s actual factory
        specification.
      </p>

      <h2>1. Where the cars come from</h2>
      <p>
        We list cars from Northern Ireland dealers who have agreed to work with us. They send us
        their stock list, or we add cars by registration. We don&apos;t copy adverts from other
        websites. For a wider look we give you ready-made links to the same search on other sites —
        you see their results on their site.
      </p>

      <h2>2. Decoding the build sheet</h2>
      <p>
        For each car with a registration or VIN, we look up the manufacturer&apos;s record of how it
        was built: paint, wheels, upholstery, packs and individual options. That&apos;s the{" "}
        <strong>Build sheet</strong> tab on every car page. Options that come inside a pack are
        counted too: a car with a pack has every option in it, even if the advert only names the
        pack.
      </p>

      <h2>3. Every option says how we know</h2>
      <ul>
        <li>
          <strong>{SOURCE_LABELS.build_sheet}</strong> — from the manufacturer&apos;s record for
          that exact car. Treated as fact.
        </li>
        <li>
          <strong>{SOURCE_LABELS.trim_standard}</strong> — fitted to every car of that model and
          trim from the factory.
        </li>
        <li>
          <strong>{SOURCE_LABELS.listing_text}</strong> — the dealer&apos;s description says the car
          has it. Usually right, but worth checking.
        </li>
        <li>
          <strong>{SOURCE_LABELS.photo_ai}</strong> — only for cars with nothing to decode: it looks
          fitted in the photos. Always check.
        </li>
      </ul>
      <p>
        When a must-have option is only &ldquo;likely&rdquo; or &ldquo;mentioned by seller&rdquo;,
        the result says so, so you know what to ask the dealer.
      </p>

      <h2>4. Must-haves, nice-to-haves and near misses</h2>
      <p>
        Your <strong>must-haves</strong> decide whether a car matches. Your{" "}
        <strong>nice-to-haves</strong> only rank the cars: the &ldquo;Nice-to-haves&rdquo;
        percentage is the share of them the car has (options only &ldquo;likely&rdquo; count for
        less). It says nothing about must-haves, so a near miss can still score 100%. Matching is
        done by plain, tested rules — the same search always gives the same answer. AI never decides
        whether a car matches.
      </p>
      <p>
        A <strong>near miss</strong> is a car that has everything except one or two of your
        must-haves. We show them separately, with what&apos;s missing in red, because sometimes
        &ldquo;everything except heated seats&rdquo; is the car you actually buy.
      </p>

      <h2>5. Alerts</h2>
      <p>
        Save a search and we&apos;ll email you when a new match is listed — straight away or as one
        daily email, your choice. You can include near misses, pause, or stop alerts from any email
        with one click.
      </p>

      <h2>6. Plain English and the assistant</h2>
      <p>
        You can type what you want (&ldquo;Black Sapphire M3 with carbon buckets under £70k&rdquo;)
        and we turn it into filters you can see and change. When our AI helper is switched on it
        reads your words; otherwise a simpler keyword reader does. Either way you see exactly what
        we understood, and anything we didn&apos;t.
      </p>

      <p className="pt-4">
        <Link href="/search">Start a search</Link> ·{" "}
        <Link href="/dealers">Information for dealers</Link> · <Link href="/privacy">Privacy</Link>
      </p>
    </Prose>
  );
}
