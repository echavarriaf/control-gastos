import { resolverEntornoFirebase } from "@/lib/firebase-environment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  const { staging, projectId, manualPush } = resolverEntornoFirebase(process.env);
  const config = (!staging || manualPush) && process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "true" ? {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  } : null;

  return new Response(`self.presupuestoFirebaseConfig = ${JSON.stringify(config)};\n`, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
