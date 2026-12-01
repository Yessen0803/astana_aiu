"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import AppIcon from "@/components/AppIcon";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Locale } from "@/lib/healthflow";

type PageState = "checking" | "ready" | "invalid" | "success";

export default function ResetPasswordPage() {
  const [state, setState] = useState<PageState>("checking");
  const [locale, setLocale] = useState<Locale>("kk");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const savedLocale = window.localStorage.getItem("hf:locale");
    if (savedLocale === "kk" || savedLocale === "ru" || savedLocale === "en") {
      queueMicrotask(() => setLocale(savedLocale));
    }
    let active = true;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      queueMicrotask(() => { if (active) setState("invalid"); });
      return () => { active = false; };
    }
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setState(data.session ? "ready" : "invalid");
    }).catch(() => { if (active) setState("invalid"); });
    return () => { active = false; };
  }, []);

  const text = (kk: string, ru: string, en: string) => locale === "kk" ? kk : locale === "ru" ? ru : en;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (password.length < 8) {
      setMessage(text("Құпиясөз кемінде 8 таңбадан тұрсын.", "Пароль должен содержать не менее 8 символов.", "Use at least 8 characters for the password."));
      return;
    }
    if (password !== confirmPassword) {
      setMessage(text("Екі құпиясөз бірдей емес.", "Пароли не совпадают.", "The passwords do not match."));
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setMessage(text("Supabase қосылымы қолжетімсіз.", "Подключение Supabase недоступно.", "Supabase is unavailable.")); return; }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword("");
      setConfirmPassword("");
      setState("success");
    } catch {
      setMessage(text("Құпиясөзді өзгерту мүмкін болмады. Сілтеме мерзімі өтіп кетпегенін тексер.", "Не удалось изменить пароль. Проверь, не истёк ли срок действия ссылки.", "Could not update the password. Check whether the reset link has expired."));
    } finally {
      setBusy(false);
    }
  }

  return <main className="registration-screen theme-light password-reset-screen">
    <header className="registration-topbar"><Link className="app-brand" href="/"><span className="brand-symbol">H</span><span><b>healthflow</b><small>{text("Күн сайын аздап қозғалыс", "Немного движения каждый день", "A little movement each day")}</small></span></Link></header>
    <section className="registration-card password-reset-card" aria-live="polite">
      <div className="registration-card-heading"><span className="registration-icon"><AppIcon name="lock"/></span><div><span className="eyebrow">HEALTHFLOW</span><h2>{text("Құпиясөзді қалпына келтіру", "Восстановление пароля", "Reset your password")}</h2></div></div>
      {state === "checking" && <p className="registration-note">{text("Қалпына келтіру сілтемесі тексеріліп жатыр…", "Проверяем ссылку для восстановления…", "Checking the recovery link…")}</p>}
      {state === "invalid" && <><p className="registration-note">{text("Сілтеме жарамсыз немесе мерзімі өткен. Кіру бетіне қайтып, жаңа сілтеме сұрат.", "Ссылка недействительна или срок её действия истёк. Вернись на страницу входа и запроси новую.", "This link is invalid or expired. Return to sign in and request a new one.")}</p><Link className="button primary full-width password-reset-link" href="/">{text("Кіру бетіне қайту", "Вернуться ко входу", "Back to sign in")}</Link></>}
      {state === "ready" && <form className="registration-form" onSubmit={submit}>
        <label>{text("Жаңа құпиясөз", "Новый пароль", "New password")}<input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required/></label>
        <label>{text("Құпиясөзді қайтала", "Повтори пароль", "Confirm password")}<input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required/></label>
        <button className="button primary full-width" type="submit" disabled={busy}>{busy ? text("Сақталуда…", "Сохранение…", "Saving…") : text("Құпиясөзді сақтау", "Сохранить пароль", "Save password")}</button>
        {message && <p className="inline-message" role="alert">{message}</p>}
      </form>}
      {state === "success" && <><p className="inline-message" role="status">{text("Жаңа құпиясөз сақталды. Енді аккаунтыңа кіре аласың.", "Новый пароль сохранён. Теперь можно войти в аккаунт.", "Your new password is saved. You can now open your account.")}</p><Link className="button primary full-width password-reset-link" href="/today">{text("HealthFlow-ға өту", "Перейти в HealthFlow", "Continue to HealthFlow")}</Link></>}
    </section>
    <footer className="registration-footer">© 2026 HealthFlow</footer>
  </main>;
}
