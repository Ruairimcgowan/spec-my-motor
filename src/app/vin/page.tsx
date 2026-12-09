import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { decodeVinAction } from "@/app/actions/vin";
import { getDb } from "@/db/client";
import { getCurrentUser } from "@/lib/auth/session";
import { loadCatalogForUi } from "@/lib/catalog-ui";
import { cachedDecode, getDecodeProvider, type DecodeResult } from "@/lib/decode";
import { decodeVinBasic, type VinBasic } from "@/lib/vin";

export const metadata: Metadata = {
  title: "VIN check",
  description: "Check what a car's VIN says: make, model, where it was built and more.",
};

export default function VinPage(props: PageProps<"/vin">) {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <header>
        <h1 className="text-2xl font-bold">VIN check</h1>
        <p className="text-muted">
          The 17-character vehicle identification number is on the V5C logbook, at the bottom of the
          windscreen and on the driver&apos;s door pillar.
        </p>
      </header>
      <Suspense fallback={<p className="text-muted">Checking…</p>}>
        <VinBody searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function VinBody({ searchParams }: { searchParams: PageProps<"/vin">["searchParams"] }) {
  await io(); // model years are worked out from today's date: render per request
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const input = one(sp.vin).slice(0, 40);
  const full = one(sp.full);
  const user = await getCurrentUser();
  const basic = input ? decodeVinBasic(input) : null;

  return (
    <>
      <form action="/vin" className="flex gap-2">
        <label htmlFor="vin" className="sr-only">
          VIN
        </label>
        <input
          id="vin"
          name="vin"
          defaultValue={input}
          placeholder="e.g. WDD2050042R343710"
          className="input font-mono uppercase"
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
        />
        <button className="btn-primary">Check</button>
      </form>

      {basic && !basic.valid && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{basic.problem}</p>
      )}
      {basic?.valid && <BasicResult basic={basic} />}
      {basic?.valid &&
        (user?.isAdmin ? (
          <FullDecode basic={basic} status={full} />
        ) : (
          <p className="card p-4 text-sm text-muted">
            The factory options (colour, packs and extras) need a paid lookup. We do that for every
            car our dealers list, so you can search by exact spec.
          </p>
        ))}
    </>
  );
}

function BasicResult({ basic }: { basic: VinBasic }) {
  const rows: [string, string | number | undefined][] = [
    ["Make", basic.make],
    ["Manufacturer based in", basic.country],
    ["Model", basic.model],
    ["Generation", basic.generation],
    ["Body", basic.body],
    ["Variant", basic.variant],
    ["Model year", basic.modelYear],
    ["Steering", basic.steering],
    ["Model code", basic.modelCode],
  ];
  return (
    <section className="card p-4">
      <h2 className="font-semibold">
        What the VIN says <span className="font-mono text-sm font-normal">{basic.vin}</span>
      </h2>
      <p className="text-xs text-muted">Free check, worked out from the VIN itself.</p>
      <dl className="mt-3 grid grid-cols-[11rem_1fr] gap-x-4 gap-y-1.5 text-sm">
        {rows
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      {basic.notes.length > 0 && (
        <ul className="mt-3 list-disc pl-5 text-xs text-muted">
          {basic.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

const STATUS_MESSAGES: Record<string, string> = {
  skipped_brand:
    "Not looked up: we only pay to decode the brands set in DECODE_BRANDS. Add this make there to decode it.",
  cap_reached: "Not looked up: today's or this month's decoding budget is used up.",
  not_found: "The decoder had no data for this VIN.",
  error: "The decoder failed. Check the API usage page in the admin area.",
};

async function FullDecode({ basic, status }: { basic: VinBasic; status: string }) {
  const db = getDb();
  const provider = getDecodeProvider();
  const result = await cachedDecode(db, { vin: basic.vin }, provider);
  return (
    <section className="card space-y-3 p-4">
      <div>
        <h2 className="font-semibold">Factory build (admin)</h2>
        <p className="text-xs text-muted">
          A full decode costs up to {provider.costPence}p and is cached, so each VIN is only paid
          for once.
        </p>
      </div>
      {provider.name === "mock" && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Development mode: the mock decoder only knows the demo cars and makes up a plausible build
          for other BMW and Audi VINs. These options are not real.
        </p>
      )}
      {status && STATUS_MESSAGES[status] && result === undefined && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {STATUS_MESSAGES[status]}
        </p>
      )}
      {result === undefined && (
        <form action={decodeVinAction}>
          <input type="hidden" name="vin" value={basic.vin} />
          <button className="btn-secondary">Decode factory options</button>
        </form>
      )}
      {result === null && <p className="text-sm">{STATUS_MESSAGES.not_found}</p>}
      {result && <DecodedBuild result={result} />}
    </section>
  );
}

async function DecodedBuild({ result }: { result: DecodeResult }) {
  const catalog = await loadCatalogForUi(getDb());
  const name = (code: string, fallback?: string) =>
    catalog.find((o) => o.make === result.make && o.code === code)?.name ?? fallback ?? code;
  const facts: [string, string | number | null | undefined][] = [
    [
      "Model",
      [result.make, result.model, result.generation && `(${result.generation})`]
        .filter(Boolean)
        .join(" "),
    ],
    ["Variant", [result.variant, result.trim].filter(Boolean).join(" ")],
    ["Engine", result.engine],
    ["Power", result.powerPs ? `${result.powerPs} PS` : null],
    ["Model year", result.modelYear],
    ["Paint", result.paint && name(result.paint.code, result.paint.name)],
    ["Upholstery", result.upholstery && name(result.upholstery.code, result.upholstery.name)],
    ["Wheels", result.wheels && name(result.wheels.code, result.wheels.name)],
  ];
  return (
    <div className="space-y-3 text-sm">
      <dl className="grid grid-cols-[11rem_1fr] gap-x-4 gap-y-1.5">
        {facts
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <div>
        <h3 className="font-semibold">Factory options ({result.options.length})</h3>
        <ul className="mt-1 grid gap-x-4 sm:grid-cols-2">
          {result.options.map((o) => (
            <li key={o.code}>
              {name(o.code, o.name)} <span className="font-mono text-xs text-muted">{o.code}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
