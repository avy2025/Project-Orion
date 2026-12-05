import { isTrustedOrigin } from "./policies";

const origins = new Set(
  (process.env.CORS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

if (process.env.NODE_ENV === "development") {
  origins.add("http://localhost:5173");
  origins.add("http://127.0.0.1:5173");
}

export const allowedClientOrigins: ReadonlySet<string> = origins;

export function isAllowedRequestOrigin(
  origin: string | undefined,
  host: string | undefined,
): boolean {
  return isTrustedOrigin(origin, host, allowedClientOrigins);
}
