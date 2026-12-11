"use client";

import { useState } from "react";

export function PasswordField({ name, label, autoComplete }: { name: string; label: string; autoComplete?: string }) {
  const [visible, setVisible] = useState(false);
  const isNewPassword = autoComplete === "new-password";
  return <label className="field password-field">
    <span>{label}</span><span className="password-input-wrap">
      <input name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} required minLength={isNewPassword ? 12 : undefined} maxLength={isNewPassword ? 72 : undefined} />
      <button type="button" className="password-toggle" onClick={() => setVisible((value) => !value)} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible}>{visible ? "Hide" : "Show"}</button>
    </span>
  </label>;
}
