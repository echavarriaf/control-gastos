import { createHash, timingSafeEqual } from "node:crypto";
import { esStaging } from "@/lib/app-environment";
import { resolverEntornoFirebase } from "@/lib/firebase-environment";
import { sendStagingOnce } from "@/lib/push/send-staging-once";
import type {
    FidMulticastMessage,
} from "firebase-admin/messaging";

import {
    NextRequest,
    NextResponse,
} from "next/server";

import {
    getAdminDb,
    getAdminMessaging,
    getFirebaseAdminApp,
} from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEVICE_COLLECTION =
    "notificationDevices";

export async function POST(
    request: NextRequest,
): Promise<NextResponse> {
    if (esStaging) {
        const { manualPush } = resolverEntornoFirebase(process.env);
        if (!manualPush) return NextResponse.json({ ok: false }, { status: 404 });
        const expected = `Bearer ${process.env.STAGING_PUSH_TEST_SECRET}`;
        const actual = request.headers.get("authorization") ?? "";
        const digest = (value: string) => createHash("sha256").update(value).digest();
        if (!timingSafeEqual(digest(actual), digest(expected))) {
            return NextResponse.json({ ok: false }, { status: 403 });
        }
    }

    if (!esSolicitudPermitida(request)) {
        return NextResponse.json(
            {
                ok: false,
                error:
                    "Solicitud no permitida.",
            },
            {
                status: 403,
            },
        );
    }

    try {
        const db = getAdminDb();
        const documents = esStaging
            ? await (async () => {
                const uid = process.env.STAGING_PUSH_TEST_UID;
                const fid = process.env.STAGING_PUSH_TEST_INSTALLATION_ID;
                const device = await db.doc(`users/${uid}/notificationDevices/${fid}`).get();
                const data = device.data();
                return data && data.uid === uid && data.activo === true && data.installationId === fid
                    ? [device]
                    : [];
            })()
            : (await db.collection(DEVICE_COLLECTION).where("activo", "==", true).get()).docs;

        const documentosPorFid =
            new Map<string, string>();

        documents.forEach(
            (documento) => {
                const installationId =
                    documento.data()?.installationId;

                if (
                    typeof installationId !==
                    "string"
                ) {
                    return;
                }

                const fid =
                    installationId.trim();

                if (!fid) {
                    return;
                }

                documentosPorFid.set(
                    fid,
                    documento.id,
                );
            },
        );

        const fids =
            Array.from(
                documentosPorFid.keys(),
            );

        const fidsObjetivo =
            fids.slice(0, 500);

        if (fids.length === 0) {
            return NextResponse.json({
                ok: false,
                dispositivos: 0,
                enviadas: 0,
                fallidas: 0,
                mensaje:
                    "No se encontraron dispositivos activos.",
            });
        }

        /*
         * Espera tres segundos para darte tiempo
         * de minimizar Safari.
         */
        await new Promise<void>(
            (resolve) => {
                setTimeout(
                    resolve,
                    3_000,
                );
            },
        );

        const notification: Omit<FidMulticastMessage, "fids"> = {
            data: {
                title:
                    "✅ Prueba FCM exitosa",

                body:
                    "Esta notificación fue enviada desde Firebase Admin.",

                url:
                    "/",

                tag:
                    `prueba-fcm-${Date.now()}`,

                renotify:
                    "true",

                requireInteraction:
                    "true",

                timestamp:
                    Date.now().toString(),
            },

            webpush: {
                headers: {
                    Urgency:
                        "high",
                },
            },
        };

        if (esStaging) {
            const { projectId, credential } = getFirebaseAdminApp().options;
            const [fid] = fidsObjetivo;
            if (!projectId || !credential || !fid || fidsObjetivo.length !== 1) {
                throw new Error("El envío de staging requiere una instalación y una cuenta de servicio aisladas.");
            }
            const { access_token } = await credential.getAccessToken();
            const fcmStatus = await sendStagingOnce(projectId, access_token, { ...notification, fid });
            const ok = fcmStatus >= 200 && fcmStatus < 300;
            return NextResponse.json({
                ok, dispositivos: 1, enviadas: ok ? 1 : 0, fallidas: ok ? 0 : 1, fcmStatus,
            }, { status: ok ? 200 : 502 });
        }

        const resultado =
            await getAdminMessaging()
                .sendEachForMulticast(
                    { ...notification, fids: fidsObjetivo },
                );

        const errores =
            resultado.responses
                .map(
                    (
                        respuesta,
                        index,
                    ) => {
                        if (
                            respuesta.success
                        ) {
                            return null;
                        }

                        return {
                            indice:
                                index,

                            documentoId:
                                documentosPorFid.get(
                                    fidsObjetivo[index],
                                ) ?? null,

                            fidFinal:
                                fidsObjetivo[index]
                                    ?.slice(-10) ??
                                null,

                            code:
                                respuesta.error
                                    ?.code ??
                                "desconocido",

                            message:
                                respuesta.error
                                    ?.message ??
                                "Error desconocido",
                        };
                    },
                )
                .filter(Boolean);

        return NextResponse.json({
            ok:
                resultado.successCount >
                0,

            dispositivos:
                fids.length,

            enviadas:
                resultado.successCount,

            fallidas:
                resultado.failureCount,

            errores,
        });
    } catch (error) {
        console.error(
            "Error enviando la prueba FCM:",
            error,
        );

        return NextResponse.json(
            {
                ok: false,

                error:
                    "No se pudo enviar la notificación de prueba.",

                detalle:
                    error instanceof Error
                        ? error.message
                        : String(error),
            },
            {
                status: 500,
            },
        );
    }
}

export async function GET(): Promise<NextResponse> {
    return NextResponse.json(
        {
            ok: false,
            error:
                "Método no permitido.",
        },
        {
            status: 405,
            headers: {
                Allow:
                    "POST",
            },
        },
    );
}

function esSolicitudPermitida(
    request: NextRequest,
): boolean {
    const origin =
        request.headers.get(
            "origin",
        );

    if (!origin) {
        return false;
    }

    const requestOrigin =
        new URL(
            request.url,
        ).origin;

    return (
        origin ===
        requestOrigin
    );
}
