import { request } from "node:https";
import type { FidMessage } from "firebase-admin/messaging";

export function sendStagingOnce(projectId: string, accessToken: string, message: FidMessage): Promise<number> {
  const url = new URL(`/v1/projects/${encodeURIComponent(projectId)}/messages:send`, "https://fcm.googleapis.com");
  const payload = JSON.stringify({ message });

  // Use a fresh connection and one POST. An ambiguous transport failure stops the trial.
  return new Promise(resolve => {
    const outbound = request(url, {
      agent: false,
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(payload),
      },
    }, response => {
      response.resume();
      resolve(response.statusCode ?? 0);
    });
    outbound.once("error", () => resolve(0));
    outbound.end(payload);
  });
}
