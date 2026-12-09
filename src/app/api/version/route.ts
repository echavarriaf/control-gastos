import { esStaging } from "@/lib/app-environment";
import { AUDIT_CONTRACT_VERSION } from "@/lib/history/contract-version";

export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({
    auditContract: AUDIT_CONTRACT_VERSION,
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
    ...(esStaging ? { environment: "staging" } : {}),
  },
    { headers: { "Cache-Control": "no-store, max-age=0" } });
}
