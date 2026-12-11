"use client";

import { useRef, useState } from "react";
import type { ChatTurn } from "@/lib/ai/types";

const suggestions = [
  "Analyze my spending this month.",
  "Compare my income and expenses.",
  "Which category costs me the most?",
  "Show my budget situation.",
  "Analyze my savings goals.",
  "Summarize my financial performance.",
];

export function AiAssistant({ initialConsent }: { initialConsent: boolean }) {
  const [consented, setConsented] = useState(initialConsent);
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [retryQuestion, setRetryQuestion] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  async function consent(action: "accept" | "withdraw") {
    setError("");
    try {
      const response = await fetch("/api/ai/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!data.ok) throw new Error();
      const next = action === "accept";
      setConsented(next);
      if (!next) {
        setMessages([]);
        setInput("");
        setRetryQuestion("");
      }
    } catch {
      setError("We could not update your privacy choice. Please try again.");
    }
  }

  async function send(question: string, retry = false) {
    const clean = question.trim();
    if (!clean || pending) return;
    setPending(true);
    setError("");
    setRetryQuestion(clean);
    if (!retry) {
      setMessages((current) => [...current, { role: "user", content: clean }]);
      setInput("");
    }
    try {
      const prior = (retry ? messages.slice(0, -1) : messages).slice(-8);
      if (prior[0]?.role === "assistant") prior.shift();
      if (prior.at(-1)?.role === "user") prior.pop();
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean, history: prior }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || typeof data?.answer !== "string")
        throw new Error(typeof data?.error === "string" ? data.error : "FinTrack AI is temporarily unavailable. Please try again later.");
      setMessages((current) => [...current, { role: "assistant", content: data.answer }]);
      setRetryQuestion("");
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "FinTrack AI is temporarily unavailable. Please try again later.");
    } finally {
      setPending(false);
    }
  }

  return <div className="page-content wide-content ai-page">
    <div className="page-heading-row"><div><p className="eyebrow"><span className="eyebrow-dot" />FINTRACK AI</p><h1>FinTrack AI</h1><p className="page-description">Ask clear questions about your recorded finances, budgets, goals, and expected recurring activity.</p></div>
      {consented && <button type="button" className="button button-small ai-clear" disabled={pending || !messages.length} onClick={() => { setMessages([]); setError(""); setRetryQuestion(""); }}>Clear conversation</button>}
    </div>
    {!consented ? <section className="ai-consent-card" aria-labelledby="ai-consent-title">
      <span className="ai-icon" aria-hidden="true">✦</span><div><h2 id="ai-consent-title">Review the AI privacy notice</h2>
        <p>When you ask a question, FinTrack sends the question, a short amount of recent chat context, and relevant aggregated financial figures (such as period totals, category summaries, active budgets, goal progress, and upcoming recurring amounts) to Google’s Gemini API to generate an answer. FinTrack does not send your email, account ID, transaction descriptions, credentials, or full transaction history.</p>
        <p>Google’s current terms for unpaid Gemini API requests say not to submit sensitive, confidential, or personal information. Because FinTrack processes personal financial information, the feature is enabled only when the administrator confirms a Gemini API project with active Cloud Billing (Paid Services). Paid Services do not use prompts and responses to improve Google products, but Google may retain them for a limited time for safety, security, and legal requirements. You can withdraw consent at any time; chat messages stay in this browser session and are not saved to FinTrack’s database.</p>
        <div className="ai-consent-actions"><button className="button" type="button" onClick={() => consent("accept")}>I understand and agree</button><span>You can continue using the rest of FinTrack without AI.</span></div>
      </div>
    </section> : <section className="ai-chat-card" aria-label="FinTrack AI conversation">
      <div className="ai-chat-header"><div><span className="ai-status-dot" />Private session <span>·</span> BDT · Asia/Dhaka</div><button type="button" className="ai-withdraw" disabled={pending} onClick={() => consent("withdraw")}>Withdraw consent</button></div>
      <div className="ai-message-list" ref={scrollRef} aria-live="polite" aria-relevant="additions text">
        {!messages.length && <div className="ai-welcome"><span className="ai-icon" aria-hidden="true">✦</span><h2>What would you like to understand?</h2><p>Answers are based on your FinTrack records and may not cover information you haven’t recorded.</p><div className="ai-suggestions">{suggestions.map((question) => <button key={question} type="button" onClick={() => send(question)} disabled={pending}>{question}</button>)}</div></div>}
        {messages.map((message, index) => <article className={`ai-message ai-message-${message.role}`} key={`${index}-${message.role}`}><span className="ai-message-label">{message.role === "user" ? "You" : "FinTrack AI"}</span><p>{message.content}</p></article>)}
        {pending && <div className="ai-thinking" role="status"><span className="ai-spinner" />Checking your financial summary…</div>}
        {error && <div className="ai-error" role="alert"><span>{error}</span>{retryQuestion && <button type="button" className="button button-small" disabled={pending} onClick={() => send(retryQuestion, true)}>Try again</button>}</div>}
      </div>
      <form className="ai-input-form" onSubmit={(event) => { event.preventDefault(); void send(input); }}>
        <label className="visually-hidden" htmlFor="ai-question">Ask FinTrack AI a question</label><textarea id="ai-question" rows={2} maxLength={1200} placeholder="Ask about your finances…" value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(input); } }} disabled={pending} />
        <div className="ai-input-footer"><span>Up to 1,200 characters · Enter to send</span><button className="button button-small" type="submit" disabled={pending || !input.trim()}>Send <span aria-hidden="true">↑</span></button></div>
      </form>
    </section>}
    {error && !consented && <p className="ai-error" role="alert">{error}</p>}
    <p className="ai-disclaimer">FinTrack AI can make mistakes. Confirm important figures on your reports. It offers general budgeting observations, not investment, tax, or legal advice.</p>
  </div>;
}
