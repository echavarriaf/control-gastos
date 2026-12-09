import "server-only";
import { resolverEntornoFirebase } from "./firebase-environment";
import { validarEmuladoresLocales } from "./firebase-emulators";

import {
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from "firebase-admin/app";

import {
  getAuth,
  type Auth,
} from "firebase-admin/auth";

import {
  getFirestore,
  type Firestore,
} from "firebase-admin/firestore";

import {
  getMessaging,
  type Messaging,
} from "firebase-admin/messaging";

const ADMIN_APP_NAME =
  "presupuesto-felo-admin";

let cachedApp: App | null =
  null;

let cachedAuth: Auth | null =
  null;

let cachedDb: Firestore | null =
  null;

let cachedMessaging: Messaging | null =
  null;

/**
 * Obtiene o inicializa Firebase Admin.
 *
 * Este módulo solo puede importarse desde código de servidor:
 * Route Handlers, Server Actions o Server Components.
 */
export function getFirebaseAdminApp(): App {
  resolverEntornoFirebase(process.env);
  if (cachedApp) {
    return cachedApp;
  }

  const existingApp =
    getApps().find(
      (firebaseApp) =>
        firebaseApp.name ===
        ADMIN_APP_NAME,
    );

  if (existingApp) {
    cachedApp =
      getApp(
        ADMIN_APP_NAME,
      );

    return cachedApp;
  }

  const projectId =
    getRequiredServerEnv(
      "FIREBASE_ADMIN_PROJECT_ID",
    );

  if (process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIRESTORE_EMULATOR_HOST) {
    validarEmuladoresLocales({ projectId, nodeEnv: process.env.NODE_ENV,
      authHost: process.env.FIREBASE_AUTH_EMULATOR_HOST,
      firestoreHost: process.env.FIRESTORE_EMULATOR_HOST });
    cachedApp = initializeApp({ projectId }, ADMIN_APP_NAME);
    return cachedApp;
  }

  const clientEmail =
    getRequiredServerEnv(
      "FIREBASE_ADMIN_CLIENT_EMAIL",
    );

  const privateKey =
    normalizePrivateKey(
      getRequiredServerEnv(
        "FIREBASE_ADMIN_PRIVATE_KEY",
      ),
    );

  const serviceAccount:
    ServiceAccount = {
      projectId,
      clientEmail,
      privateKey,
    };

  cachedApp =
    initializeApp(
      {
        credential:
          cert(
            serviceAccount,
          ),

        projectId,
      },
      ADMIN_APP_NAME,
    );

  return cachedApp;
}

/**
 * Firebase Authentication con permisos administrativos.
 *
 * Se utiliza en el servidor para verificar los ID tokens
 * enviados por usuarios autenticados.
 */
export function getAdminAuth(): Auth {
  if (!cachedAuth) {
    cachedAuth =
      getAuth(
        getFirebaseAdminApp(),
      );
  }

  return cachedAuth;
}

/**
 * Firestore con permisos administrativos.
 *
 * Las reglas de Firestore no limitan al Admin SDK.
 * Por eso solo debe usarse desde rutas de servidor
 * debidamente protegidas.
 */
export function getAdminDb(): Firestore {
  if (!cachedDb) {
    cachedDb =
      getFirestore(
        getFirebaseAdminApp(),
      );
  }

  return cachedDb;
}

/**
 * Firebase Cloud Messaging del lado del servidor.
 */
export function getAdminMessaging(): Messaging {
  if (!cachedMessaging) {
    cachedMessaging =
      getMessaging(
        getFirebaseAdminApp(),
      );
  }

  return cachedMessaging;
}

function getRequiredServerEnv(
  name:
    | "FIREBASE_ADMIN_PROJECT_ID"
    | "FIREBASE_ADMIN_CLIENT_EMAIL"
    | "FIREBASE_ADMIN_PRIVATE_KEY",
): string {
  const value =
    process.env[name]?.trim();

  if (!value) {
    throw new Error(
      `Falta la variable de entorno ${name}.`,
    );
  }

  return value;
}

/**
 * Vercel y los archivos .env suelen guardar los saltos
 * de línea de la clave privada como caracteres "\\n".
 */
function normalizePrivateKey(
  value: string,
): string {
  const withoutWrappingQuotes =
    removeWrappingQuotes(
      value,
    );

  return withoutWrappingQuotes.replace(
    /\\n/g,
    "\n",
  );
}

function removeWrappingQuotes(
  value: string,
): string {
  const firstCharacter =
    value.at(0);

  const lastCharacter =
    value.at(-1);

  const wrappedWithDoubleQuotes =
    firstCharacter === '"' &&
    lastCharacter === '"';

  const wrappedWithSingleQuotes =
    firstCharacter === "'" &&
    lastCharacter === "'";

  if (
    wrappedWithDoubleQuotes ||
    wrappedWithSingleQuotes
  ) {
    return value.slice(
      1,
      -1,
    );
  }

  return value;
}
