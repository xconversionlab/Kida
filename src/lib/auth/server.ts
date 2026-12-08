import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { resendConfigured, sendKidaEmail } from "./transactional-email";
import { getCookie } from "@tanstack/react-start/server";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { ensureDbReady, getPglite } from "../db";
import { pgliteDialect } from "./pglite-dialect";
import { emailAndPasswordEnabled } from "./email-password";

void ensureDbReady();

const env = (key: string): string | undefined => {
  const value = process.env[key]?.trim();
  return value || undefined;
};

const localOrigins = [
  "http://localhost:8080",
  "http://127.0.0.1:8080",
  "http://[::1]:8080",
];

const deploymentHosts = [
  env("VERCEL_URL"),
  env("VERCEL_BRANCH_URL"),
  env("VERCEL_PROJECT_PRODUCTION_URL"),
]
  .filter((value): value is string => Boolean(value))
  .map((value) => value.replace(/^https?:\/\//, "").replace(/\/+$/, ""));

const explicitBaseURL = env("BETTER_AUTH_URL");
const allowedHosts = [
  ...new Set([
    ...deploymentHosts,
    "*.vercel.app",
    "localhost",
    "127.0.0.1",
    "[::1]",
  ]),
];

const baseURL = explicitBaseURL ?? {
  allowedHosts,
  protocol: "auto" as const,
  fallback: "http://localhost:8080",
};

const trustedOrigins = [
  ...(explicitBaseURL ? [explicitBaseURL] : []),
  ...deploymentHosts.map((host) => `https://${host}`),
  "https://*.vercel.app",
  ...localOrigins,
];

const databaseUrl = env("DATABASE_URL");
const database = databaseUrl
  ? new Pool({ connectionString: databaseUrl })
  : { dialect: pgliteDialect(() => getPglite()), type: "postgres" as const };

const globalAuthRef = globalThis as typeof globalThis & {
  __kidaAuthSecret__?: string;
};
const authSecret =
  globalAuthRef.__kidaAuthSecret__ ??
  (globalAuthRef.__kidaAuthSecret__ =
    env("BETTER_AUTH_SECRET") ?? randomBytes(32).toString("hex"));

export const authConfigured = true;
export const SESSION_TOKEN_COOKIE = "__Host-kida-auth.session_token";

export const auth = betterAuth({
  baseURL,
  secret: authSecret,
  database,
  trustedOrigins,
  emailAndPassword: {
    enabled: emailAndPasswordEnabled,
    // Keep existing accounts accessible while Resend credentials are being provisioned.
    requireEmailVerification: false,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendKidaEmail({ to:user.email, name:user.name, kind:"reset", link:url });
    },
    onPasswordReset: async ({ user }) => {
      try { await sendKidaEmail({ to:user.email, name:user.name, kind:"password-changed" }); }
      catch { console.error("Kida password reset completed; security email could not be sent."); }
    },
  },
  emailVerification: {
    // Resend's test sender rejects unverified recipient domains (HTTP 403).
    // Signup must not silently create an account and then surface a delivery failure.
    // Explicit verification can be requested after a verified sending domain is configured.
    sendOnSignUp: false,
    sendVerificationEmail: async ({ user, url }) => {
      if (!resendConfigured()) return;
      await sendKidaEmail({ to:user.email, name:user.name, kind:"verify", link:url });
    },
    afterEmailVerification: async (user) => {
      if (!resendConfigured()) return;
      try { await sendKidaEmail({ to:user.email, name:user.name, kind:"welcome" }); }
      catch { console.error("Kida welcome email delivery failed."); }
    },
  },
  user: {
    changeEmail: {
      enabled: true,
      sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
        await sendKidaEmail({ to:user.email, name:user.name, kind:"email-change-request", newEmail, link:url });
      },
    },
  },
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      if (!resendConfigured()) return;
      if (ctx.path === "/change-password" && ctx.context.session?.user?.email) {
        const user = ctx.context.session.user;
        try { await sendKidaEmail({ to:user.email, name:user.name, kind:"password-changed" }); }
        catch { console.error("Kida password change completed; security email could not be sent."); }
      }
    }),
  },
  session: {
    cookieCache: { enabled: true, maxAge: 300 },
  },
  advanced: {
    useSecureCookies: false,
    defaultCookieAttributes: {
      secure: true,
      sameSite: "lax",
      path: "/",
    },
    cookies: {
      session_token: { name: SESSION_TOKEN_COOKIE },
      session_data: { name: "__Host-kida-auth.session_data" },
      account_data: { name: "__Host-kida-auth.account_data" },
      dont_remember: { name: "__Host-kida-auth.dont_remember" },
    },
  },
  plugins: [tanstackStartCookies()],
});

export function readSessionToken(): string | null {
  return getCookie(SESSION_TOKEN_COOKIE) ?? null;
}
