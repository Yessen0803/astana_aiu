import { useState } from "react";
import type { FormEvent } from "react";
import Image from "next/image";
import AppIcon from "@/components/AppIcon";
import { PageIntro } from "@/components/sections/PageIntro";
import type { Friend } from "@/lib/healthflow-types";
import { initials } from "@/lib/healthflow-app";
import { t, type Locale } from "@/lib/healthflow";

type Props = {
  locale: Locale; friends: Friend[]; selected: Friend | null; query: string;
  setQuery: (value: string) => void;
  onSelect: (friend: Friend | null) => void; onRemove: (id: string) => void;
  onSaveLinks: (id: string, values: { instagram: string; tiktok: string }) => boolean;
  databaseConnected?: boolean; searchResults?: Friend[];
  onRequest?: (id: string) => void; onAccept?: (id: string) => void;
};

export function FriendsView({ locale, friends, selected, query, setQuery, onSelect, onRemove, onSaveLinks, databaseConnected = false, searchResults = [], onRequest, onAccept }: Props) {
  if (selected) return <FriendProfilePage key={selected.id} locale={locale} friend={selected} databaseConnected={databaseConnected} onBack={() => onSelect(null)} onRemove={() => onRemove(selected.id)} onSaveLinks={onSaveLinks}/>;
  const text = (kk: string, ru: string, en: string) => locale === "kk" ? kk : locale === "ru" ? ru : en;
  return <>
    <PageIntro eyebrow={t(locale, "Friends")} title={t(locale, "Friends")} subtitle={databaseConnected ? text("Тіркелген қолданушыларды тауып, дос сұрауларын басқар.", "Находи зарегистрированных пользователей и управляй запросами.", "Find registered users and manage friend requests.") : text("Тіркелген адамдарды көру үшін Supabase аккаунтына кір.", "Войди в аккаунт Supabase, чтобы видеть зарегистрированных пользователей.", "Sign in to Supabase to see registered users.")}/>
    <section className="panel friend-add-panel">
      <div><span className="eyebrow">{t(locale, "Grow your circle")}</span><h2>{t(locale, "Add a friend")}</h2><p>{databaseConnected ? text("Supabase-тағы жария профилі бар тіркелген қолданушылар.", "Зарегистрированные пользователи с открытым профилем в Supabase.", "Registered Supabase users with a public profile.") : text("Supabase қосылғаннан кейін тіркелген профильдер осы жерде көрінеді.", "Профили появятся здесь после подключения Supabase.", "Registered profiles will appear here when Supabase is connected.")}</p></div>
      <form className="add-inline-form" onSubmit={(event) => event.preventDefault()}>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={databaseConnected ? text("Аты бойынша іздеу", "Поиск по имени", "Search by name") : text("Supabase қосылмаған", "Supabase не подключён", "Supabase is not connected")} maxLength={60} disabled={!databaseConnected}/>
      </form>
      {databaseConnected && <div className="friend-directory-heading"><b>{query.trim().length >= 2 ? text("Іздеу нәтижесі", "Результаты поиска", "Search results") : text("Тіркелген қолданушылар", "Зарегистрированные пользователи", "Registered users")}</b><small>{text("Тек профилін жариялаған аккаунттар көрсетіледі.", "Показаны только пользователи с открытым профилем.", "Only users who made their profiles public are shown.")}</small></div>}
      {databaseConnected && <div className="friend-search-results" aria-live="polite">{searchResults.length ? searchResults.map((person) => <article className="friend-search-result" key={person.id}>
        <Avatar friend={person}/><div><b>{person.name}</b><small>{person.city}</small></div>
        {person.connectionStatus === "self" ? <span className="status-chip">{text("Бұл сіздің аккаунтыңыз", "Это ваш аккаунт", "Your account")}</span> : person.connectionStatus === "accepted" ? <span className="status-chip">{text("Дос", "Друг", "Friend")}</span> : person.connectionStatus === "pending" && person.incoming ? <button className="button primary small" type="button" onClick={() => onAccept?.(person.id)}>{text("Қабылдау", "Принять", "Accept")}</button> : person.connectionStatus === "pending" ? <span className="status-chip">{text("Жіберілді", "Отправлено", "Sent")}</span> : person.connectionStatus === "blocked" ? <span className="status-chip">{text("Қолжетімсіз", "Недоступно", "Unavailable")}</span> : <button className="button secondary small" type="button" onClick={() => onRequest?.(person.id)}>{text("Сұрау жіберу", "Добавить", "Add friend")}</button>}
      </article>) : <p>{query.trim().length >= 2 ? text("Сәйкес жария профиль табылмады.", "Публичные профили не найдены.", "No matching public profiles found.") : text("Әзірге жария профилі бар тіркелген қолданушы жоқ.", "Пока нет зарегистрированных пользователей с открытым профилем.", "There are no registered users with public profiles yet.")}</p>}</div>}
    </section>
    {friends.length ? <div className="friend-grid">{friends.map((friend, index) => <article className="friend-card" key={friend.id}>
      <div className="friend-cover" style={{ background: `linear-gradient(125deg, ${friend.color || "#b8c4e8"}, #e8ecdf)` }}><span><AppIcon name={["care", "sun", "water"][index % 3]}/></span><button className="icon-button" type="button" onClick={() => onSelect(friend)} aria-label={t(locale, "View profile")}><AppIcon name="↗"/></button></div>
      <div className="friend-body"><Avatar friend={friend}/><h3>{friend.name}</h3><small>⌖ {t(locale, friend.city)}</small><p>{friend.bio}</p>
        {friend.connectionStatus === "pending" && <span className="status-chip">{friend.incoming ? text("Кіріс сұрау", "Входящий запрос", "Incoming request") : text("Жауап күтіп тұр", "Ожидает ответа", "Request pending")}</span>}
        {friend.connectionStatus === "pending" && friend.incoming && <button className="button primary small" type="button" onClick={() => onAccept?.(friend.id)}>{text("Қабылдау", "Принять", "Accept")}</button>}
        {!databaseConnected && <div className="friend-stats"><span><b>{friend.sessions}</b>{t(locale, "activities")}</span><span><b>{friend.points}</b>{t(locale, "points")}</span></div>}
        <button className="button secondary full-width" type="button" onClick={() => onSelect(friend)}>{t(locale, "View profile")}</button>
      </div>
    </article>)}</div> : <section className="panel empty-state"><b>{databaseConnected ? text("Достар әзірге жоқ", "Пока нет друзей", "No friends yet") : t(locale, "No friends yet")}</b><p>{databaseConnected ? text("Жоғарыдан адам іздеп, дос сұрауын жібер.", "Найди пользователя выше и отправь запрос.", "Search above and send a friend request.") : ""}</p></section>}
  </>;
}

function Avatar({ friend }: { friend: Friend }) {
  return <span className="avatar friend-avatar" style={{ background: friend.color || "#b8c4e8" }}>{friend.avatar ? <Image src={friend.avatar} alt="" width={58} height={58} unoptimized/> : initials(friend.name)}</span>;
}

function FriendProfilePage({ locale, friend, databaseConnected, onBack, onRemove, onSaveLinks }: { locale: Locale; friend: Friend; databaseConnected: boolean; onBack: () => void; onRemove: () => void; onSaveLinks: (id: string, values: { instagram: string; tiktok: string }) => boolean }) {
  const milestones = [10, 20, 30, 50];
  const [instagram, setInstagram] = useState(friend.instagram || "");
  const [tiktok, setTiktok] = useState(friend.tiktok || "");
  const [status, setStatus] = useState("");
  const text = (kk: string, ru: string, en: string) => locale === "kk" ? kk : locale === "ru" ? ru : en;
  function saveLinks(event: FormEvent) { event.preventDefault(); const saved = onSaveLinks(friend.id, { instagram, tiktok }); setStatus(t(locale, saved ? "Social links saved" : "Enter valid Instagram and TikTok URLs")); }
  return <div className="friend-profile-page">
    <button className="text-button detail-page-back" type="button" onClick={onBack}>← {t(locale, "Back to friends")}</button>
    <PageIntro eyebrow={t(locale, "Friend profile")} title={friend.name} subtitle={databaseConnected ? text("Қолданушы профилі", "Профиль пользователя", "User profile") : t(locale, "View your friend’s activity and achievements.")}/>
    <section className="profile-cover"><div className="profile-cover-art"><span><AppIcon name="trophy"/></span><i><AppIcon name="trees"/></i><b>HEALTHFLOW</b></div><div className="profile-heading"><div className="profile-photo-wrap" style={{ background: friend.color || "#b8c4e8" }}><Avatar friend={friend}/></div><div><h2>{friend.name}</h2><p>⌖ {t(locale, friend.city)} · {friend.bio}</p></div><span className="status-chip">{friend.connectionStatus === "pending" ? text("Сұрау күтілуде", "Запрос ожидает", "Request pending") : t(locale, "Friend profile")}</span></div></section>
    {!databaseConnected && <div className="profile-stats"><div className="profile-stat"><span><AppIcon name="↗"/> {t(locale, "Completed activities")}</span><b>{friend.sessions}</b></div><div className="profile-stat"><span><AppIcon name="trophy"/> {t(locale, "Points")}</span><b>{friend.points.toLocaleString()}</b></div><div className="profile-stat"><span><AppIcon name="streak"/> {t(locale, "Current streak")}</span><b>{friend.sessions > 0 ? Math.min(7, Math.ceil(friend.sessions / 5)) : 0} {t(locale, "days")}</b></div><div className="profile-stat"><span><AppIcon name="trophy"/> {t(locale, "Achievements")}</span><b>{milestones.filter((value) => friend.sessions >= value).length}</b></div></div>}
    <section className="panel friend-social-panel"><div className="panel-heading"><div><span className="eyebrow">{t(locale, "Friend profile")}</span><h2>{t(locale, "Social links")}</h2></div><span className="panel-icon"><AppIcon name="↗"/></span></div><div className="friend-social-links">{friend.instagram && <a href={friend.instagram} target="_blank" rel="noreferrer">Instagram <AppIcon name="↗"/></a>}{friend.tiktok && <a href={friend.tiktok} target="_blank" rel="noreferrer">TikTok <AppIcon name="↗"/></a>}{!friend.instagram && !friend.tiktok && <p>{t(locale, "No social links yet")}</p>}</div>
      {!databaseConnected && <form className="friend-social-form" onSubmit={saveLinks}><label>Instagram<input type="url" value={instagram} onChange={(event) => setInstagram(event.target.value)} placeholder="https://instagram.com/username"/></label><label>TikTok<input type="url" value={tiktok} onChange={(event) => setTiktok(event.target.value)} placeholder="https://tiktok.com/@username"/></label><div><small>{t(locale, "Links stay on this device.")}</small><button className="button primary" type="submit">{t(locale, "Save social links")}</button></div><p role="status">{status}</p></form>}
    </section>
    {!databaseConnected && <section className="panel friend-achievements-panel"><div className="panel-heading"><div><span className="eyebrow">{t(locale, "Recent achievements")}</span><h2>{t(locale, "Achievements")}</h2></div><span className="panel-icon"><AppIcon name="trophy"/></span></div><div className="friend-badges">{milestones.map((value, index) => <article className={friend.sessions >= value ? "friend-badge earned" : "friend-badge locked"} key={value}><span><AppIcon name={["care", "trophy", "sun", "trophy"][index]}/></span><b>{value}</b><small>{t(locale, "activities")}</small></article>)}</div><p><AppIcon name={friend.sessions > 20 ? "trophy" : "care"}/> {friend.sessions > 20 ? t(locale, "Active week") : t(locale, "First steps")}</p></section>}
    <div className="friend-profile-actions"><small>{databaseConnected ? text("Деректер профилімен бірге Supabase-та сақталады.", "Данные профиля хранятся в Supabase.", "Profile data is stored in Supabase.") : t(locale, "Friend data is local to this device.")}</small><button className="text-button danger" type="button" onClick={onRemove}>{friend.connectionStatus === "pending" ? text("Сұрауды алып тастау", "Отменить запрос", "Remove request") : t(locale, "Remove friend")}</button></div>
  </div>;
}
