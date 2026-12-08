import type { FormEvent } from "react";
import AppIcon from "@/components/AppIcon";
import { PageIntro } from "@/components/sections/PageIntro";
import type { SupportThread } from "@/lib/healthflow-types";
import { t, type Locale } from "@/lib/healthflow";

export function SupportPage({ locale, name, email, thread, draft, setDraft, onSend, connected = false, sending = false }: { locale: Locale; name: string; email: string; thread: SupportThread; draft: string; setDraft: (value: string) => void; onSend: (event: FormEvent) => void; connected?: boolean; sending?: boolean }) {
  const storageLabel = connected
    ? locale === "kk" ? "Supabase аккаунтыңда сақталады" : locale === "ru" ? "Сохраняется в Supabase аккаунте" : "Saved to your Supabase account"
    : locale === "kk" ? "Тек демо режимде осы құрылғыда сақталады" : locale === "ru" ? "В демо-режиме хранится только на этом устройстве" : "Demo mode stores this on this device only";
  return <>
    <PageIntro eyebrow={t(locale, "Support")} title={t(locale, "Talk to the administrator")} subtitle={t(locale, "Send a message about the app and check the admin reply here.")} />
    <section className="panel support-contact-card"><span className="support-contact-icon"><AppIcon name="support" /></span><div><b>{t(locale, "Your conversation with admin")}</b><small>{name}{email ? ` · ${email}` : ""}</small></div><span className="status-chip">{connected ? (locale === "kk" ? "Жеке чат" : locale === "ru" ? "Личный чат" : "Private chat") : t(locale, "Private demo")}</span></section>
    <section className="panel support-conversation"><div className="panel-heading"><div><span className="eyebrow">HealthFlow</span><h2>{t(locale, "Messages")}</h2></div><span className="panel-icon"><AppIcon name="comment" /></span></div>
      <div className="support-thread-messages" aria-live="polite">{thread.messages.length ? thread.messages.map((message) => <article className={`support-thread-message ${message.sender}`} key={message.id}><b>{message.sender === "admin" ? t(locale, "Administrator") : name}</b><p>{message.text}</p><time>{new Date(message.createdAt).toLocaleString(locale === "kk" ? "kk-KZ" : locale === "ru" ? "ru-RU" : "en-US", { dateStyle: "medium", timeStyle: "short" })}</time></article>) : <div className="support-thread-empty"><span><AppIcon name="profile" /></span><b>{t(locale, "No messages yet")}</b><p>{t(locale, "Write your first message and the admin can reply from the admin panel.")}</p></div>}</div>
      <form className="support-compose" onSubmit={onSend}><textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={t(locale, "Write a message to admin…")} maxLength={1000} required disabled={sending} /><div><small>{storageLabel}</small><button className="button primary" type="submit" disabled={sending || !draft.trim()}>{sending ? (locale === "kk" ? "Жіберілуде…" : locale === "ru" ? "Отправка…" : "Sending…") : <>➤ {t(locale, "Send to admin")}</>}</button></div></form>
    </section>
    {!connected && <p className="local-note">{t(locale, "This demo inbox is stored in this browser. To chat with an admin on another device, the project needs a shared server.")}</p>}
  </>;
}
