"use client";

import { beforeAuthStateChanged, signInWithEmailAndPassword, type Auth } from "firebase/auth";
import { stagingPasswordUid } from "./staging-password-config";

export const stagingPasswordUatUid = stagingPasswordUid({
  enabled: process.env.NEXT_PUBLIC_STAGING_UAT_PASSWORD,
  mode: process.env.NEXT_PUBLIC_APP_ENV,
  project: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  origin: process.env.NEXT_PUBLIC_APP_URL,
  uid: process.env.NEXT_PUBLIC_STAGING_UAT_PASSWORD_UID,
});

export async function signInStagingPassword(auth: Auth, email: string, password: string) {
  const allowed = stagingPasswordUid({
    enabled: process.env.NEXT_PUBLIC_STAGING_UAT_PASSWORD,
    mode: process.env.NEXT_PUBLIC_APP_ENV,
    project: auth.app.options.projectId,
    origin: typeof window === "undefined" ? undefined : window.location.origin,
    uid: stagingPasswordUatUid ?? undefined,
  });
  if (!allowed || auth.currentUser) throw new Error("El inicio de prueba requiere una sesión cerrada en staging.");

  // Reject an unexpected identity before it reaches the shared AuthContext or other tabs.
  const unsubscribe = beforeAuthStateChanged(auth, user => {
    if (user && user.uid !== allowed) throw new Error("Identidad ajena a la prueba.");
  });
  try {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  } finally {
    unsubscribe();
  }
}
