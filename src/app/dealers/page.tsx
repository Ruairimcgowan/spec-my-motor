import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Prose } from "@/components/prose";
import { config } from "@/lib/config";

export const metadata: Metadata = {
  title: "For dealers",
  description:
    "List your stock on SpecMyMotor and reach buyers searching by exact factory spec. Free during the Northern Ireland pilot.",
};

export default function Dealers() {
  return (
    <Prose>
      <h1>For dealers</h1>
      <p>
        SpecMyMotor helps buyers find used cars by exact factory spec, and tells them the moment a
        car that matches is listed. Those buyers know what they want. If you have it, we send them
        to you.
      </p>

      <h2>What you get</h2>
      <ul>
        <li>Your cars shown with their decoded factory options, so the spec sells the car.</li>
        <li>
          Saved-search alerts: buyers waiting for exactly your car hear about it the moment it goes
          live.
        </li>
        <li>
          Buyers contact you directly. Every car links to your own advert, and your phone number and
          address are on the page. We don&apos;t take leads or commission.
        </li>
        <li>A simple monthly report: how many people viewed your cars and clicked through.</li>
        <li>
          <strong>Free during the pilot.</strong>
        </li>
      </ul>

      <h2>What we need</h2>
      <ol>
        <li>
          Your written agreement for us to list your stock. We only show cars from dealers who have
          agreed, and you can stop at any time — your cars come off the site straight away.
        </li>
        <li>
          Your stock list, in whichever way suits you:
          <ul>
            <li>
              a link to a CSV, XML or JSON stock file we can fetch (we check it every 6 hours);
            </li>
            <li>a stock file emailed or uploaded when it changes; or</li>
            <li>just the registrations — we can add cars one by one.</li>
          </ul>
        </li>
      </ol>

      <h2>What goes in the stock file</h2>
      <p>
        Most dealer systems can export this already. We match common column names automatically
        (&ldquo;Reg&rdquo;, &ldquo;Price&rdquo;, &ldquo;Derivative&rdquo;, &ldquo;Features&rdquo;…)
        and can map anything unusual.
      </p>
      <ul>
        <li>
          <strong>Needed:</strong> your stock reference, make, model, price.
        </li>
        <li>
          <strong>Strongly recommended:</strong> registration or VIN (this is how we decode the
          factory options), mileage, year, photos, a link to the car on your website.
        </li>
        <li>
          <strong>Useful:</strong> derivative, colour, gearbox, fuel, description, a status column
          (so sold cars come off straight away).
        </li>
      </ul>
      <p>
        Cars that disappear from your file are marked as removed after two checks in a row, so one
        bad export doesn&apos;t empty your listing. A file with no valid cars changes nothing.
      </p>

      <h2>What we show and store</h2>
      <p>
        Your business name, address, phone, website and email, and your cars&apos; details, photos
        and adverts. We don&apos;t list private sellers and we don&apos;t copy your adverts from
        other websites.
      </p>

      <h2>Get started</h2>
      <Suspense fallback={<p>Email us and we&apos;ll set you up — usually the same day.</p>}>
        <Contact />
      </Suspense>
    </Prose>
  );
}

async function Contact() {
  await connection(); // read the contact address at request time, not build time
  const email = config.contactEmail;
  return (
    <p>
      Email <a href={`mailto:${email}?subject=Dealer%20pilot`}>{email}</a> with your business name
      and how you&apos;d like to send stock. We&apos;ll set you up, usually the same day.
    </p>
  );
}
