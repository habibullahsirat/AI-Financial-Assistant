"use client";

import { useActionState } from "react";
import type { ActionState } from "@/app/actions/auth";
import { PasswordField } from "@/components/auth/password-field";

type Field = { name: string; label: string; type?: string; autoComplete?: string; required?: boolean; defaultValue?: string };
export function ActionForm({ action, fields, button, hidden, initialMessage }: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  fields: Field[]; button: string; hidden?: Record<string, string>; initialMessage?: string;
}) {
  const [state, formAction, pending] = useActionState(action, { message: initialMessage ?? "" });
  return <form action={formAction} className="form-stack">
    {hidden && Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
    {fields.map((field) => field.type === "password" ? <PasswordField key={field.name} name={field.name} label={field.label} autoComplete={field.autoComplete} /> : <label className="field" key={field.name}>
      <span>{field.label}</span><input name={field.name} type={field.type ?? "text"} autoComplete={field.autoComplete} required={field.required ?? true} maxLength={field.name === "fullName" ? 160 : undefined} defaultValue={field.defaultValue} />
    </label>)}
    {state.message && <p className={state.success ? "form-message success" : "form-message"} role={state.success ? "status" : "alert"}>{state.message}</p>}
    <button className="button form-button" disabled={pending}>{pending ? "Please wait…" : button}</button>
  </form>;
}
