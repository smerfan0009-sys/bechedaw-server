import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { jwt } from "better-auth/plugins";
import { connectDB } from "../config/db.js";
import { env } from "../config/env.js";
const isProd = process.env.NODE_ENV === "production";
const clientOrigin = env.CLIENT_URL.replace(/\/+$/, "");
const baseUrl = env.BETTER_AUTH_URL.replace(/\/+$/, "");

function createAuth(db: Awaited<ReturnType<typeof connectDB>>) {
  return betterAuth({
    database: mongodbAdapter(db),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: baseUrl,
    trustedOrigins: [
      clientOrigin,
      ...(isProd ? [] : ["http://localhost:3000", "http://127.0.0.1:3000"]),
    ],
    emailAndPassword: {
      enabled: true,
    },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        profile(profile: { picture: string }) {
          return {
            image: profile.picture,
          };
        },
      },
    },
    advanced: {
      defaultCookieAttributes: {
        sameSite: isProd ? "none" : "lax",
        secure: isProd,
        httpOnly: true,
        path: "/",
      },
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "user",
          input: false,
        },
        sellerStatus: {
          type: "string",
          required: false,
          input: false,
        },
        isBanned: {
          type: "boolean",
          required: false,
          defaultValue: false,
          input: false,
        },
        phone: {
          type: "string",
          required: false,
          input: true,
        },
        address: {
          type: "string",
          required: false,
          input: true,
        },
        image: {
          type: "string",
          required: false,
          input: false,
        },
      },
    },
    plugins: [jwt()],
  });
}

type AuthInstance = ReturnType<typeof createAuth>;
let authInstance: AuthInstance | null = null;

export async function getAuth(): Promise<AuthInstance> {
  if (!authInstance) {
    const db = await connectDB();
    authInstance = createAuth(db);
  }
  return authInstance;
}
