"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type AuthFormProps = {
  mode: "login" | "register";
};

const text = {
  name: "\u59d3\u540d",
  email: "\u90ae\u7bb1",
  password: "\u5bc6\u7801",
  submitFallback: "\u63d0\u4ea4\u5931\u8d25\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5",
  networkFallback: "\u7f51\u7edc\u5f02\u5e38\uff0c\u6682\u65f6\u65e0\u6cd5\u63d0\u4ea4\uff0c\u8bf7\u68c0\u67e5\u8fde\u63a5\u540e\u91cd\u8bd5\u3002",
  registerPlaceholder: "\u4f8b\u5982\uff1a\u8c03\u7814\u5458 gantim2",
  passwordPlaceholder: "\u81f3\u5c11 6 \u4f4d",
  submitting: "\u63d0\u4ea4\u4e2d...",
  login: "\u767b\u5f55",
  registerSubmit: "\u6ce8\u518c\u5e76\u8fdb\u5165\u5de5\u4f5c\u53f0",
  noAccount: "\u8fd8\u6ca1\u6709\u8d26\u53f7\uff1f",
  hasAccount: "\u5df2\u7ecf\u6709\u8d26\u53f7\uff1f",
  goRegister: "\u53bb\u6ce8\u518c",
  goLogin: "\u53bb\u767b\u5f55",
};

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setError(data.error ?? text.submitFallback);
        return;
      }

      router.replace("/projects");
      router.refresh();
    } catch {
      setError(text.networkFallback);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form-stack" onSubmit={handleSubmit}>
      {mode === "register" ? (
        <label className="form-field">
          <span className="form-label">{text.name}</span>
          <input
            className="text-input"
            name="name"
            onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            placeholder={text.registerPlaceholder}
            required
            maxLength={64}
            value={form.name}
          />
        </label>
      ) : null}

      <label className="form-field">
        <span className="form-label">{text.email}</span>
        <input
          className="text-input"
          name="email"
          onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
          placeholder="you@example.com"
          required
          type="email"
          maxLength={160}
          value={form.email}
        />
      </label>

      <label className="form-field">
        <span className="form-label">{text.password}</span>
        <input
          className="text-input"
          name="password"
          onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
          placeholder={text.passwordPlaceholder}
          required
          type="password"
          maxLength={128}
          value={form.password}
        />
      </label>

      {error ? <p className="helper-text danger-text wrap-anywhere" role="alert">{error}</p> : null}

      <button className="primary-button wide-button" disabled={pending} type="submit">
        {pending ? text.submitting : mode === "login" ? text.login : text.registerSubmit}
      </button>

      <p className="helper-text auth-switch">
        {mode === "login" ? text.noAccount : text.hasAccount}
        <Link href={mode === "login" ? "/register" : "/login"}>
          {mode === "login" ? text.goRegister : text.goLogin}
        </Link>
      </p>
    </form>
  );
}
