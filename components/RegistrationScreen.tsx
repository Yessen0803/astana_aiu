"use client";

import { FormEvent, useState } from "react";
import AppIcon from "@/components/AppIcon";
import { t, type Locale, type Theme } from "@/lib/healthflow";
import { createSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";

type Registration = { name: string; email: string; city: string; bio?: string; role?: string; backendUserId?: string };

export default function RegistrationScreen({ locale, theme, initialName, initialCity, onLocale, onTheme, onRegister, onContinueAsGuest }: {
  locale: Locale;
  theme: Theme;
  initialName: string;
  initialCity: string;
  onLocale: (locale: Locale) => void;
  onTheme: (theme: Theme) => void;
  onRegister: (registration: Registration) => void;
  onContinueAsGuest: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState("");
  const [city, setCity] = useState(initialCity);
  const [password, setPassword] = useState("");
  const [signInMode, setSignInMode] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const backendEnabled = isSupabaseConfigured();

  async function requestPasswordReset() {
    setAuthMessage("");
    const cleanEmail = email.trim().toLocaleLowerCase();
    if (!cleanEmail) {
      setAuthMessage(locale === "kk" ? "Алдымен аккаунттың email мекенжайын енгіз." : locale === "ru" ? "Сначала введи email своего аккаунта." : "Enter your account email first.");
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setAuthMessage(locale === "kk" ? "Supabase қосылымы қолжетімсіз." : locale === "ru" ? "Подключение Supabase недоступно." : "Supabase is unavailable.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/auth/confirm?flow=recovery`,
      });
      if (error) throw error;
      setAuthMessage(locale === "kk"
        ? "Егер бұл email тіркелген болса, құпиясөзді ауыстыру сілтемесі жіберілді. Поштаңның кіріс және спам бумаларын тексер."
        : locale === "ru"
          ? "Если этот email зарегистрирован, ссылка для смены пароля отправлена. Проверь входящие и спам."
          : "If this email is registered, a password reset link was sent. Check your inbox and spam folder.");
    } catch (error) {
      const detail = error instanceof Error ? error.message.toLowerCase() : "";
      const isRateLimited = detail.includes("rate limit") || detail.includes("too many requests");
      const message = isRateLimited
        ? locale === "kk" ? "Сұрау шегіне жеттің. Біраз күтіп, қайта көр." : locale === "ru" ? "Достигнут лимит запросов. Подожди и попробуй снова." : "The request limit was reached. Wait a bit and try again."
        : locale === "kk" ? "Сілтеме жіберілмеді. Supabase-тағы SMTP паролін (Gmail App Password) және сақталған баптауларды тексер." : locale === "ru" ? "Ссылка не отправлена. Проверь SMTP-пароль (пароль приложения Google) и сохранённые настройки Supabase." : "The link was not sent. Check the SMTP password (Google App Password) and saved Supabase settings.";
      setAuthMessage(message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthMessage("");
    const cleanEmail = email.trim().toLocaleLowerCase();
    if (!backendEnabled) { onRegister({ name: name.trim(), email: cleanEmail, city }); return; }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    try {
      if (signInMode) {
        const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error || !data.user) { setAuthMessage(t(locale, "Authentication failed. Check your email and password.")); return; }
        const response = await fetch("/api/profile", { cache: "no-store" });
        const result = response.ok ? await response.json() as { profile?: { display_name?: string; city?: string; bio?: string; role?: string } | null } : null;
        onRegister({ name: result?.profile?.display_name || String(data.user.user_metadata.display_name || initialName), email: cleanEmail, city: result?.profile?.city || String(data.user.user_metadata.city || initialCity), bio: result?.profile?.bio || "", role: result?.profile?.role || "user", backendUserId: data.user.id });
      } else {
        const { data, error } = await supabase.auth.signUp({ email: cleanEmail, password, options: { data: { display_name: name.trim(), city } } });
        if (error) {
          const detail = error.message.toLowerCase();
          const message = detail.includes("already registered")
            ? locale === "kk" ? "Бұл email-мен аккаунт бар сияқты. «Аккаунтыңыз бар ма?» арқылы кіріп көр." : locale === "ru" ? "Похоже, аккаунт с этой почтой уже есть. Попробуй войти через «Уже есть аккаунт?»." : "An account may already exist for this email. Try signing in."
            : detail.includes("rate limit") || detail.includes("too many requests")
              ? locale === "kk" ? "Тіркелу сұрауының шегіне жеттің. Біраз күтіп, қайта көр." : locale === "ru" ? "Достигнут лимит запросов на регистрацию. Подожди и попробуй снова." : "The sign-up request limit was reached. Wait a bit and try again."
              : detail.includes("sending confirmation email") || detail.includes("smtp") || detail.includes("email provider")
                ? locale === "kk" ? "Supabase растау хатын жібере алмады. SMTP баптауын тексеру керек." : locale === "ru" ? "Supabase не смог отправить письмо для подтверждения. Нужно проверить настройки SMTP." : "Supabase could not send the confirmation email. Check SMTP settings."
                : detail.includes("password")
                  ? locale === "kk" ? "Құпиясөз талабын тексеріп, кемінде 8 таңба енгіз." : locale === "ru" ? "Проверь пароль: нужно не менее 8 символов." : "Check the password; it must be at least 8 characters."
                  : t(locale, "Could not create the account. Check the details and try again.");
          setAuthMessage(message);
          return;
        }
        if (!data.user) { setAuthMessage(t(locale, "Could not create the account. Check the details and try again.")); return; }
        if (!data.session) {
          setSignInMode(true);
          setAuthMessage(t(locale, "Account created. Confirm your email, then sign in."));
          return;
        }
        onRegister({ name: name.trim(), email: cleanEmail, city, backendUserId: data.user.id });
      }
    } catch {
      setAuthMessage(t(locale, "Could not reach the backend. Check the Supabase setup."));
    } finally { setBusy(false); }
  }

  return <main className={`registration-screen ${theme === "dark" ? "theme-dark" : "theme-light"}`}>
    <header className="registration-topbar">
      <a className="app-brand" href="#registration"><span className="brand-symbol">H</span><span><b>healthflow</b><small>{t(locale,"Move a little each day")}</small></span></a>
      <div className="registration-controls">
        <label className="sr-only" htmlFor="registration-language">{t(locale,"Language")}</label>
        <select id="registration-language" value={locale} onChange={(event) => onLocale(event.target.value as Locale)}><option value="kk">Қазақша</option><option value="ru">Русский</option><option value="en">English</option></select>
        <button className="icon-button" type="button" aria-label={t(locale,"Theme")} onClick={() => onTheme(theme === "light" ? "dark" : "light")}><AppIcon name={theme === "light" ? "moon" : "sun"}/></button>
      </div>
    </header>
    <div className="registration-layout">
      <section className="registration-story"><span className="eyebrow">HEALTHFLOW · {t(locale,"Registration")}</span><h1>{t(locale,"Create your HealthFlow profile")}</h1><p>{t(locale,"Save your name, email, and city to start your personal health space.")}</p><div className="registration-benefits"><span><AppIcon name="check"/> {t(locale,"Daily habits")}</span><span><AppIcon name="check"/> {t(locale,"Movement library")}</span><span><AppIcon name="check"/> {t(locale,"Your weekly rhythm")}</span></div><div className="registration-art" aria-hidden="true"><span><AppIcon name="trees"/></span><i>✦</i><b>H</b></div></section>
      <section className="registration-card"><div className="registration-card-heading"><span className="registration-icon">✦</span><div><span className="eyebrow">{t(locale,"Registration")}</span><h2>{t(locale, signInMode ? "Sign in" : "Create profile")}</h2></div></div>
        <form onSubmit={submit} className="registration-form">
          {!signInMode && <label>{t(locale,"Name")}<input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} required/></label>}
          <label>{t(locale,"Email")}<input type="email" autoComplete="email" placeholder="name@example.com" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={120} required/></label>
          {backendEnabled && <label>{t(locale,"Password")}<input type="password" autoComplete={signInMode ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={128} required/></label>}
          {!signInMode && <label>{t(locale,"Choose a city")}<select value={city} onChange={(event) => setCity(event.target.value)}>{["Астана","Алматы","Шымкент","Қарағанды"].map((item) => <option key={item} value={item}>{t(locale,item)}</option>)}</select></label>}
          <button className="button primary full-width" type="submit" disabled={busy}>{busy ? t(locale,"Please wait…") : t(locale, signInMode ? "Sign in" : "Create profile")} <span><AppIcon name="arrowRight"/></span></button>
        </form>
        {authMessage && <p className="inline-message" role="status">{authMessage}</p>}
        {signInMode && backendEnabled && <button type="button" className="text-button guest-button" disabled={busy} onClick={() => void requestPasswordReset()}>{locale === "kk" ? "Құпиясөзді ұмыттыңыз ба?" : locale === "ru" ? "Забыли пароль?" : "Forgot password?"}</button>}
        {backendEnabled && <button type="button" className="text-button guest-button" onClick={() => { setSignInMode((value) => !value); setAuthMessage(""); }}>{t(locale, signInMode ? "Need an account?" : "Already have an account?")}</button>}
        {signInMode && backendEnabled && <p className="auth-admin-note">{locale === "kk" ? "Әкімші аккаунтына да осы жерден email мен құпиясөз арқылы кіресің. Әкімші құқығы Supabase-тағы аккаунт рөлімен тексеріледі." : locale === "ru" ? "В аккаунт администратора тоже входят здесь по email и паролю. Права администратора проверяются по роли аккаунта в Supabase." : "Admins also sign in here with email and password. Admin access is verified from the account role in Supabase."}</p>}
        <div className="registration-note"><span><AppIcon name="lock"/></span><p>{t(locale, backendEnabled ? "Supabase authentication and database are connected." : "Supabase is not configured. Local demo mode is active.")}</p></div>
        <button type="button" className="text-button guest-button" onClick={onContinueAsGuest}>{t(locale,"Continue as a guest")}</button>
      </section>
    </div>
    <footer className="registration-footer">© 2026 HealthFlow · {t(locale,"A little movement")}</footer>
  </main>;
}
