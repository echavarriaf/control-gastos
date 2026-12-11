export const stagingUatOrigin = "https://presupuesto-staging.vercel.app";
const stagingProject = "presupuesto-staging";
const stagingAutomationUid = "uat-automation-1866ca171ca98da6f107";

export function stagingPasswordUid(env: {
  enabled?: string; mode?: string; project?: string; origin?: string; uid?: string;
}) {
  return env.enabled === "true" && env.mode === "staging" && env.project === stagingProject
    && env.origin === stagingUatOrigin && env.uid === stagingAutomationUid
    ? stagingAutomationUid : null;
}
