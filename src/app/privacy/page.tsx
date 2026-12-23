import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Prose } from "@/components/prose";
import { config } from "@/lib/config";
import { RETENTION } from "@/lib/privacy";

export const metadata: Metadata = { title: "Privacy notice" };

/*
 * DRAFT — needs review by someone qualified in UK data protection law before launch.
 * Every factual statement below matches what the code does (see src/lib/privacy.ts,
 * src/lib/analytics.ts, src/lib/auth). Placeholders in [brackets] must be filled in.
 */
export default function Privacy() {
  return (
    <Prose>
      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
        Draft for the pilot — this notice still needs legal review. Details in [brackets] are to be
        confirmed.
      </p>
      <h1>Privacy notice</h1>
      <p>
        This explains what personal data SpecMyMotor holds, why, and your rights. SpecMyMotor is run
        by [owner name / company name and registered address] (&ldquo;we&rdquo;), the controller of
        your data. [ICO registration number, once registered.]
      </p>

      <h2>If you use the site to find a car</h2>
      <ul>
        <li>
          <strong>Your email address</strong> — to sign you in (we email you a one-time link; we
          don&apos;t use passwords) and to send the alerts you ask for.
        </li>
        <li>
          <strong>Your saved searches</strong> — the spec you saved, its name, any words you typed
          to describe it, and your alert settings.
        </li>
        <li>
          <strong>Your shortlist</strong> — adverts you paste in, the prices you record and your
          notes. Only you can see them. Phone numbers, email addresses and full postcodes are
          removed from the advert before it&apos;s saved, and we never visit the advert ourselves.
        </li>
        <li>
          <strong>Emails we sent you</strong> — a copy of each sign-in and alert email, kept for{" "}
          {RETENTION.sentEmailsDays} days so we can check delivery problems.
        </li>
        <li>
          <strong>How you use the site</strong> — for example searches made, car pages viewed and
          clicks through to dealers, linked to your account if you are signed in. We use this to see
          whether the service works and to report to dealers in totals. We don&apos;t store your IP
          address, we don&apos;t use advertising or third-party tracking cookies, and we don&apos;t
          sell data. Kept for {RETENTION.eventsMonths} months.
        </li>
      </ul>
      <p>
        <strong>Cookies:</strong> one strictly necessary cookie keeps you signed in (for up to 30
        days, or until you sign out). There are no other cookies.
      </p>
      <p>
        <strong>Lawful basis:</strong> providing the service you signed up for (contract) for your
        account, searches and alerts; our legitimate interest in running and improving the service
        for usage records.
      </p>

      <h2>If you are a dealer</h2>
      <p>
        We hold your business contact details (business name, address, phone, website, email), your
        stock details and a record of your agreement to be listed. We don&apos;t list private
        sellers. If a dealer&apos;s stock description contains personal data about anyone, it is not
        used for anything except showing that advert.
      </p>

      <h2>AI features</h2>
      <p>
        When our AI features are switched on, the words you type into the search box or the
        assistant, and dealers&apos; car descriptions and photos, are sent to our AI provider,
        Anthropic, to be interpreted. Your email address is not sent. [Confirm the provider&apos;s
        data retention and training terms for the API account used.]
      </p>

      <h2>Who else handles data for us</h2>
      <ul>
        <li>[Hosting provider, e.g. Vercel] — runs the website.</li>
        <li>[Database provider, e.g. Supabase or Neon] — stores the data.</li>
        <li>[Email provider, e.g. Resend] — delivers sign-in and alert emails.</li>
        <li>Anthropic — AI features, when switched on.</li>
        <li>
          [Vehicle data provider] — we send registrations or VINs (not personal data about you) to
          decode cars&apos; factory options.
        </li>
      </ul>
      <p>
        [State where each provider stores data and the safeguards for any transfer outside the UK.]
      </p>

      <h2>Your rights</h2>
      <ul>
        <li>
          <strong>See your data:</strong> &ldquo;Download my data&rdquo; on{" "}
          <Link href="/account">your account page</Link> gives you everything we hold about you.
        </li>
        <li>
          <strong>Delete your data:</strong> &ldquo;Delete my account&rdquo; on the same page
          removes your email address, saved searches, shortlist, alert history and sent emails at
          once. Usage records are kept only as anonymous totals.
        </li>
        <li>
          <strong>Stop emails:</strong> every alert email has a one-click link to stop alerts for
          that search.
        </li>
        <li>
          You can also ask us to correct or restrict your data, or object to how we use it, and you
          can complain to the Information Commissioner&apos;s Office (ico.org.uk).
        </li>
      </ul>

      <h2>Contact</h2>
      <Suspense fallback={<p>Contact details are on the For dealers page.</p>}>
        <Contact />
      </Suspense>
      <p className="text-sm text-muted">Last updated: [date of publication].</p>
    </Prose>
  );
}

async function Contact() {
  await connection();
  return (
    <p>
      Email <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a> with any question
      about your data.
    </p>
  );
}
