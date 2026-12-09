import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { resolverEntornoFirebase } from "./src/lib/firebase-environment";

const { staging, projectId } = resolverEntornoFirebase(process.env);

const nextConfig: NextConfig = {
  async rewrites() {
    return [{
      source: "/__/auth/:path*",
      destination: `https://${projectId}.firebaseapp.com/__/auth/:path*`,
    }];
  },
};

export default function configure(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD && staging && process.env.VERCEL && process.env.STAGING_ISOLATED_BUILD !== "1") {
    throw new Error("En Vercel, staging requiere el build aislado de vercel.staging.json.");
  }
  return nextConfig;
}
