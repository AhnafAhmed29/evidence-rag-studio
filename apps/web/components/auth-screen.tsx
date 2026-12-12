"use client";
import { useState, type FormEvent } from "react";
import { api, errorMessage } from "../lib/api";
import type { User } from "../lib/types";
import { Icon, LogoMark } from "./icons";
import { ThemeControl } from "./theme-control";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <LogoMark />
      {!compact && (
        <span className="brand-name">
          Evidence <span>RAG Studio</span>
        </span>
      )}
    </div>
  );
}

/** A static, illustrative claim → source pairing used on onboarding surfaces. */
export function EvidenceSpecimen() {
  return (
    <figure className="specimen" aria-label="Example of a cited answer">
      <div className="specimen-answer">
        <p className="specimen-question">
          What limit applies to the West region from March 1?
        </p>
        <p className="specimen-claim">
          The West region has an allocation limit of 8 units from March 1.
          <span className="cite-marker">1</span>
        </p>
        <span className="support-pill exact">
          <Icon name="check" size={13} /> Exact source quote
        </span>
      </div>
      <div className="specimen-thread" aria-hidden="true" />
      <div className="specimen-page" aria-hidden="true">
        <div className="specimen-page-head">
          <Icon name="file" size={14} />
          sample-policy.md
          <span>Page 1</span>
        </div>
        <span className="line w70" />
        <span className="line w90" />
        <span className="line hl">
          <span className="cite-marker small">1</span>
        </span>
        <span className="line w80" />
        <span className="line w60" />
        <span className="line w85" />
      </div>
      <figcaption>
        Each answer sentence links to the exact words on the source page.
      </figcaption>
    </figure>
  );
}

export function AuthScreen({
  onSignIn,
  notice,
}: {
  onSignIn: (user: User) => void;
  notice?: string;
}) {
  const [register, setRegister] = useState(!notice);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const data = new FormData(event.currentTarget);
    try {
      const user = await api<User>(
        register ? "/auth/register" : "/auth/login",
        {
          method: "POST",
          body: JSON.stringify({
            email: data.get("email"),
            password: data.get("password"),
            name: data.get("name") || "Researcher",
          }),
        },
      );
      onSignIn(user);
    } catch (error) {
      setError(errorMessage(error, "Could not sign in."));
    } finally {
      setBusy(false);
    }
  }
  function choose(next: boolean) {
    setRegister(next);
    setError("");
  }
  return (
    <div className="auth-page">
      <header className="auth-header">
        <Brand />
        <ThemeControl />
      </header>
      <main className="auth-content">
        <section className="auth-intro">
          <h1>Answers you can check against the source.</h1>
          <p className="lede">
            Upload papers, policies, and scanned pages. Ask a question and every
            sentence in the answer opens the page and words it came from.
          </p>
          <EvidenceSpecimen />
          <ul className="auth-facts">
            <li>
              <Icon name="lock" size={16} />
              Accounts and files stay on this installation.
            </li>
            <li>
              <Icon name="check" size={16} />
              Extractive answers work offline, without an API key.
            </li>
          </ul>
        </section>
        <section
          className="auth-card"
          aria-label={register ? "Create an account" : "Sign in"}
        >
          <h2>{register ? "Start your collection." : "Welcome back."}</h2>
          <p className="muted">
            {register
              ? "Create a private account on this installation."
              : "Sign in to your saved sources and questions."}
          </p>
          <div className="segmented wide" role="group" aria-label="Access">
            <button
              type="button"
              className={register ? "active" : ""}
              aria-pressed={register}
              onClick={() => choose(true)}
            >
              Create account
            </button>
            <button
              type="button"
              className={!register ? "active" : ""}
              aria-pressed={!register}
              onClick={() => choose(false)}
            >
              Sign in
            </button>
          </div>
          {notice && !error && (
            <p className="inline-notice" role="status">
              <Icon name="clock" size={16} />
              {notice}
            </p>
          )}
          <form onSubmit={submit} className="auth-form">
            {register && (
              <label className="field">
                <span>Your name</span>
                <input
                  name="name"
                  autoComplete="name"
                  maxLength={80}
                  required
                  placeholder="Alex Morgan"
                />
              </label>
            )}
            <label className="field">
              <span>Email address</span>
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                placeholder="you@example.com"
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                name="password"
                type="password"
                autoComplete={register ? "new-password" : "current-password"}
                minLength={10}
                maxLength={128}
                required
                placeholder="At least 10 characters"
              />
            </label>
            {error && (
              <p className="alert error" role="alert">
                <Icon name="alert" size={16} />
                {error}
              </p>
            )}
            <button className="button primary large" disabled={busy}>
              {busy
                ? "Please wait…"
                : register
                  ? "Create workspace account"
                  : "Sign in"}
            </button>
          </form>
          <p className="fine-print">
            This is a local account, not a GitHub, OpenAI, or university login.
            If you choose an external answer provider, the retrieved excerpts
            are sent to that provider.
          </p>
        </section>
      </main>
    </div>
  );
}
