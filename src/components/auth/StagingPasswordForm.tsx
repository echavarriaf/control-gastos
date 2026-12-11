"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { auth } from "@/lib/firebase";
import { signInStagingPassword } from "@/lib/auth/staging-password";
import { stagingUatOrigin } from "@/lib/auth/staging-password-config";

const subscribe = () => () => {};
const onStagingOrigin = () => window.location.origin === stagingUatOrigin;
const unavailableOnServer = () => false;

export function StagingPasswordForm({ disabled }: { disabled: boolean }) {
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const visible = useSyncExternalStore(subscribe, onStagingOrigin, unavailableOnServer);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || submitting.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = data.get("email");
    const password = data.get("password");
    if (typeof email !== "string" || typeof password !== "string" || !email || !password) return;
    form.reset();
    submitting.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await signInStagingPassword(auth, email, password);
    } catch {
      setFailed(true);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (!visible) return null;
  const input = "mt-1 h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-indigo-600";
  return (
    <form method="post" onSubmit={submit} className="rounded-2xl border border-indigo-200 p-4">
      <fieldset disabled={disabled || busy} className="space-y-3">
        <legend className="mb-2 text-sm font-semibold text-indigo-950">Acceso de aceptación en staging</legend>
        <label className="block text-sm font-medium">
          Correo de la cuenta de prueba
          <input className={input} type="email" name="email" autoComplete="username" required />
        </label>
        <label className="block text-sm font-medium">
          Contraseña
          <input className={input} type="password" name="password" autoComplete="current-password" required />
        </label>
        <button className="min-h-12 w-full rounded-xl bg-indigo-700 px-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 disabled:opacity-60" type="submit">
          {busy ? "Iniciando sesión…" : "Iniciar sesión con la cuenta de prueba"}
        </button>
      </fieldset>
      {failed && <p role="alert" className="mt-2 text-sm text-red-800">No se pudo iniciar sesión con la cuenta de prueba.</p>}
    </form>
  );
}
