// Load .env for tests, then point the app at the separate test database.
import { config } from "dotenv";
config({ quiet: true });
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.EMAIL_PROVIDER = "outbox";
process.env.DECODE_PROVIDER = "mock";
process.env.AI_ENABLED = "false";
process.env.DECODE_MOCK_INVENT = "true";
