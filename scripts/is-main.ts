/** True when the given module is the script being run (works on Windows, macOS and Linux). */
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function isMain(importMetaUrl: string) {
  if (!process.argv[1]) return false;
  const norm = (p: string) => {
    const r = resolve(p).replace(/\.[cm]?[jt]s$/, "");
    return process.platform === "win32" ? r.toLowerCase() : r;
  };
  return norm(fileURLToPath(importMetaUrl)) === norm(process.argv[1]);
}
