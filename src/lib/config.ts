/**
 * All configuration comes from environment variables (see .env.example). Read through here so
 * defaults are in one place and the app fails clearly when something important is missing.
 */
const bool = (v: string | undefined, d: boolean) =>
  v === undefined || v === "" ? d : v === "true" || v === "1";
const int = (v: string | undefined, d: number) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) ? n : d;
};
const list = (v: string | undefined) =>
  (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export const config = {
  get appUrl() {
    return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  get sessionSecret() {
    const s = process.env.SESSION_SECRET;
    if (!s || s.length < 16)
      throw new Error("SESSION_SECRET must be set (at least 16 characters).");
    return s;
  },
  /** Where buyers and dealers can reach us (shown on the dealers and privacy pages). */
  get contactEmail() {
    return process.env.CONTACT_EMAIL ?? "hello@specmymotor.co.uk";
  },
  get adminEmails() {
    return list(process.env.ADMIN_EMAILS).map((e) => e.toLowerCase());
  },
  email: {
    get provider() {
      return (process.env.EMAIL_PROVIDER ?? "outbox") as "outbox" | "resend";
    },
    get resendApiKey() {
      return process.env.RESEND_API_KEY ?? "";
    },
    get from() {
      return process.env.EMAIL_FROM ?? "SpecMyMotor <alerts@specmymotor.co.uk>";
    },
  },
  decode: {
    get provider() {
      return (process.env.DECODE_PROVIDER ?? "mock") as "mock" | "oneauto";
    },
    /** Tests only: let the mock make up builds for cars it doesn't know. */
    get mockInvent() {
      return bool(process.env.DECODE_MOCK_INVENT, false);
    },
    get oneAutoApiKey() {
      return process.env.ONEAUTO_API_KEY ?? "";
    },
    get brands() {
      return list(process.env.DECODE_BRANDS ?? "BMW,Audi").map((b) => b.toLowerCase());
    },
    get dailyCapPence() {
      return int(process.env.DECODE_DAILY_CAP_PENCE, 500);
    },
    get monthlyCapPence() {
      return int(process.env.DECODE_MONTHLY_CAP_PENCE, 5000);
    },
    get costPence() {
      return int(process.env.DECODE_COST_PENCE, 120);
    },
  },
  ai: {
    get enabled() {
      return bool(process.env.AI_ENABLED, false) && !!process.env.ANTHROPIC_API_KEY;
    },
    get apiKey() {
      return process.env.ANTHROPIC_API_KEY ?? "";
    },
    get modelFast() {
      return process.env.AI_MODEL_FAST ?? "claude-haiku-5-5";
    },
    /** The chat assistant. A cheap model by default, as the plan asks; change if quality needs it. */
    get modelChat() {
      return process.env.AI_MODEL_CHAT ?? process.env.AI_MODEL_FAST ?? "claude-haiku-5-5";
    },
    get modelVision() {
      return process.env.AI_MODEL_VISION ?? "claude-sonnet-5-5";
    },
    get dailyCapPence() {
      return int(process.env.AI_DAILY_CAP_PENCE, 200);
    },
  },
  get cronSecret() {
    return process.env.CRON_SECRET ?? "";
  },
};
