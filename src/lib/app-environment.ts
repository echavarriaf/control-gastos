export const entornoPublico = process.env.NEXT_PUBLIC_APP_ENV ?? "production";
export const esStaging = entornoPublico === "staging";
export const pushManualStaging = esStaging && process.env.NEXT_PUBLIC_STAGING_MANUAL_PUSH === "true";
export const pushClienteHabilitado = !esStaging || pushManualStaging;
