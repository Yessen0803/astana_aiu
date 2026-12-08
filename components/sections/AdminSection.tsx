/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import Image from "next/image";
import AppIcon from "@/components/AppIcon";
import { PageIntro } from "@/components/sections/PageIntro";
import type { Friend, Reservation, SupportThread } from "@/lib/healthflow-types";
import { demoFriends, read, save } from "@/lib/healthflow-app";
import { t, type Locale } from "@/lib/healthflow";
import { sortAdminAnnouncements, sortAdminAudit, sortAdminPeople, sortAdminPosts, sortAdminReports, sortAdminReservations, sortAdminThreads } from "@/lib/admin-sorting";
import { recommendedPosts } from "@/data/community";
import AdminMealsPage from "@/components/sections/AdminMealsPage";

type AdminPost = { id: string; author: string; authorId?: string; caption: string; createdAt: string; image?: string; art?: string; demo?: boolean; likes?: string[]; comments?: unknown[] };
type AdminReport = { id: string; postId: string; postAuthor: string; reporter: string; reason: string; details: string; createdAt: string };
type AdminRole = "user" | "moderator" | "admin";
type AdminAnnouncement = { id: string; title: string; message: string; createdAt: string };
type AdminOverviewStats = {
  users: number; activeToday: number; activities: number; activityMinutes: number;
  plannedMealsThisMonth: number; loggedMealsThisMonth: number; bookings: number;
  pendingBookings: number; communityPosts: number; openReports: number;
  supportConversations: number; supportNeedsReply: number; unreadNotifications: number;
  mealCatalogItems: number; activityCatalogItems: number;
};
export type AdminPageId = "overview" | "reports" | "bookings" | "posts" | "support" | "users" | "roles" | "announcements" | "settings" | "audit" | "meals";
export const adminNavigation: { id: AdminPageId; icon: string; label: string }[] = [
  { id: "overview", icon: "home", label: "Admin dashboard" },
  { id: "reports", icon: "flag", label: "Manage reports" },
  { id: "users", icon: "friends", label: "Manage users" },
  { id: "meals", icon: "bowl", label: "Manage meal catalog" },
  { id: "bookings", icon: "restaurants", label: "Bookings" },
  { id: "posts", icon: "community", label: "Community posts" },
  { id: "support", icon: "support", label: "Support inbox" },
  { id: "roles", icon: "settings", label: "Manage user roles" },
  { id: "announcements", icon: "notifications", label: "Announcements" },
  { id: "settings", icon: "settings", label: "Application settings" },
  { id: "audit", icon: "chart", label: "Audit log" },
];
const adminSortOptions: Partial<Record<AdminPageId, { value: string; label: string }[]>> = {
  overview: [{ value: "value-desc", label: "Value high-to-low" }, { value: "name-asc", label: "Name A-Z" }, { value: "name-desc", label: "Name Z-A" }],
  reports: [{ value: "newest", label: "Newest first" }, { value: "oldest", label: "Oldest first" }, { value: "reason", label: "Reason" }, { value: "reporter", label: "Reporter" }],
  users: [{ value: "name-asc", label: "Name A-Z" }, { value: "name-desc", label: "Name Z-A" }, { value: "role", label: "Role" }, { value: "city", label: "City A-Z" }],
  bookings: [{ value: "soonest", label: "Soonest date" }, { value: "latest", label: "Latest date" }, { value: "status", label: "Status" }, { value: "place", label: "Place A-Z" }, { value: "guests", label: "Most guests" }],
  posts: [{ value: "newest", label: "Newest first" }, { value: "oldest", label: "Oldest first" }, { value: "most-liked", label: "Most liked" }, { value: "author", label: "Author A-Z" }],
  support: [{ value: "recent", label: "Latest activity" }, { value: "oldest", label: "Oldest activity" }, { value: "name", label: "Name A-Z" }],
  roles: [{ value: "name-asc", label: "Name A-Z" }, { value: "role", label: "Role" }, { value: "city", label: "City A-Z" }],
  announcements: [{ value: "newest", label: "Newest first" }, { value: "oldest", label: "Oldest first" }, { value: "title", label: "Title A-Z" }],
  settings: [{ value: "name-asc", label: "Name A-Z" }, { value: "name-desc", label: "Name Z-A" }],
  audit: [{ value: "newest", label: "Newest first" }, { value: "oldest", label: "Oldest first" }, { value: "action", label: "Action" }, { value: "actor", label: "Actor A-Z" }],
};
type AdminPerson = { id: string; name: string; email?: string; city?: string; role: AdminRole };
type AdminSettings = { stepGoal: number; waterGoal: number; communityEnabled: boolean };
type AdminLog = { id: string; action: string; actor: string; createdAt: string; details?: Record<string, unknown> };
const roleKey = "hf:user-roles";
const reportKey = "hf:reports";
const statusKey = "hf:user-status";
const settingsKey = "hf:admin-settings";
const auditKey = "hf:admin-audit";
const defaultSettings: AdminSettings = { stepGoal: 8000, waterGoal: 2000, communityEnabled: true };
const adminControlLabels: Record<Locale, Record<string, string>> = {
  kk: { search: "Іздеу", reportSearch: "Шағым иесі, автор немесе себеп", allReasons: "Барлық себеп", bookingSearch: "Мейрамхана немесе күн", allStatuses: "Барлық мәртебе", postSearch: "Автор немесе жазба мәтіні", allPosts: "Барлық жазба", demoPosts: "Демо жазбалар", memberPosts: "Қолданушы жазбалары", supportSearch: "Аты, email немесе хат мәтіні", allConversations: "Барлық хат", needsReply: "Жауап күтіп тұр", replied: "Жауап берілген", roleSearch: "Аты, email немесе қала", auditSearch: "Әрекет немесе әкімші", allActions: "Барлық әрекет", announcementSearch: "Тақырып немесе мәтін", announcementHistory: "Жіберілген хабарландырулар", noAnnouncements: "Әзірге хабарландыру жоқ", noMatches: "Сүзгіге сай жазба табылмады", noActions: "Әкімші әрекеті әзірге жоқ", allIndicators: "Барлық көрсеткіш", peopleCategory: "Пайдаланушылар", communityCategory: "Қауымдастық", operationsCategory: "Қызметтер", activityCategory: "Белсенділік", goalsCategory: "Мақсаттар", securityCategory: "Деректер мен қауіпсіздік", communitySettings: "Қауымдастық параметрлері", filter: "Сүзгі" },
  ru: { search: "Поиск", reportSearch: "Заявитель, автор или причина", allReasons: "Все причины", bookingSearch: "Место или дата", allStatuses: "Все статусы", postSearch: "Автор или текст публикации", allPosts: "Все публикации", demoPosts: "Демо-публикации", memberPosts: "Публикации пользователей", supportSearch: "Имя, email или текст сообщения", allConversations: "Все обращения", needsReply: "Ждут ответа", replied: "Есть ответ", roleSearch: "Имя, email или город", auditSearch: "Действие или администратор", allActions: "Все действия", announcementSearch: "Заголовок или текст", announcementHistory: "Отправленные объявления", noAnnouncements: "Объявлений пока нет", noMatches: "По этим фильтрам ничего не найдено", noActions: "Действий администратора пока нет", allIndicators: "Все показатели", peopleCategory: "Пользователи", communityCategory: "Сообщество", operationsCategory: "Сервисы", activityCategory: "Активность", goalsCategory: "Цели", securityCategory: "Данные и безопасность", communitySettings: "Настройки сообщества", filter: "Фильтр" },
  en: { search: "Search", reportSearch: "Reporter, author, or reason", allReasons: "All reasons", bookingSearch: "Place or date", allStatuses: "All statuses", postSearch: "Author or post text", allPosts: "All posts", demoPosts: "Demo posts", memberPosts: "Member posts", supportSearch: "Name, email, or message text", allConversations: "All conversations", needsReply: "Needs reply", replied: "Replied", roleSearch: "Name, email, or city", auditSearch: "Action or administrator", allActions: "All actions", announcementSearch: "Title or message", announcementHistory: "Sent announcements", noAnnouncements: "No announcements yet", noMatches: "No items match these filters", noActions: "No admin actions yet", allIndicators: "All metrics", peopleCategory: "Users", communityCategory: "Community", operationsCategory: "Operations", activityCategory: "Activity", goalsCategory: "Goals", securityCategory: "Data and security", communitySettings: "Community settings", filter: "Filter" },
};
const adminLabel = (locale: Locale, key: string) => adminControlLabels[locale][key] || key;
const adminSortLabels: Record<Locale, Record<string, string>> = {
  kk: { "City A-Z": "Қала бойынша", "Place A-Z": "Орын атауы бойынша", "Most guests": "Қонақ саны бойынша", "Author A-Z": "Автор бойынша", "Actor A-Z": "Әкімші бойынша", "Title A-Z": "Тақырып бойынша", "Value high-to-low": "Көрсеткіш: көптен азға" },
  ru: { "City A-Z": "По городу", "Place A-Z": "По названию места", "Most guests": "По количеству гостей", "Author A-Z": "По автору", "Actor A-Z": "По администратору", "Title A-Z": "По заголовку", "Value high-to-low": "По убыванию значения" },
  en: {},
};
const adminSortLabel = (locale: Locale, key: string) => adminSortLabels[locale][key] || t(locale, key);
const hasAdminQuery = (query: string, ...values: unknown[]) => {
  const normalized = query.trim().toLocaleLowerCase();
  return !normalized || values.some((value) => String(value ?? "").toLocaleLowerCase().includes(normalized));
};
function makeAdminLog(action: string, actor: string): AdminLog { const createdAt = new Date().toISOString(); return { id: `admin-${Date.now()}`, action, actor, createdAt }; }

export function AdminView({ locale, email, name, page, threads, reservations, onReply, onReservationStatus, onBroadcast, onExport, onSettingsSave }: { locale: Locale; email: string; name: string; page: AdminPageId; threads: SupportThread[]; reservations: Reservation[]; onReply: (threadId: string, text: string) => Promise<boolean>; onReservationStatus: (id: string, status: "accepted" | "rejected") => Promise<boolean>; onBroadcast: (title: string, text: string) => Promise<number | null>; onExport: () => void; onSettingsSave: (settings: AdminSettings) => void }) {
  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [selectedThread, setSelectedThread] = useState("");
  const [reply, setReply] = useState("");
  const tab = page;
  const [roles, setRoles] = useState<Record<string, AdminRole>>({});
  const [databasePeople, setDatabasePeople] = useState<AdminPerson[] | null>(null);
  const [currentDatabaseUserId, setCurrentDatabaseUserId] = useState("");
  const [databasePeopleLoading, setDatabasePeopleLoading] = useState(false);
  const [databasePeopleError, setDatabasePeopleError] = useState<"unauthorized" | "forbidden" | "failed" | null>(null);
  const [userStatuses, setUserStatuses] = useState<Record<string, "active" | "restricted">>({});
  const [settings, setSettings] = useState<AdminSettings>(defaultSettings);
  const [audit, setAudit] = useState<AdminLog[]>([]);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [announcementSent, setAnnouncementSent] = useState(false);
  const [announcementSending, setAnnouncementSending] = useState(false);
  const [announcementError, setAnnouncementError] = useState("");
  const [announcementRecipientCount, setAnnouncementRecipientCount] = useState(0);
  const [roleSaved, setRoleSaved] = useState(false);
  const [detail, setDetail] = useState<AdminReport | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<"all" | AdminRole>("all");
  const [reportSearch, setReportSearch] = useState("");
  const [reportReasonFilter, setReportReasonFilter] = useState("all");
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingStatusFilter, setBookingStatusFilter] = useState("all");
  const [postSearch, setPostSearch] = useState("");
  const [postTypeFilter, setPostTypeFilter] = useState("all");
  const [supportSearch, setSupportSearch] = useState("");
  const [supportReplyFilter, setSupportReplyFilter] = useState("all");
  const [roleSearch, setRoleSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | AdminRole>("all");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditActionFilter, setAuditActionFilter] = useState("all");
  const [announcementSearch, setAnnouncementSearch] = useState("");
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([]);
  const [overviewSearch, setOverviewSearch] = useState("");
  const [overviewCategory, setOverviewCategory] = useState("all");
  const [settingsSearch, setSettingsSearch] = useState("");
  const [settingsCategory, setSettingsCategory] = useState("all");
  const [sortByPage, setSortByPage] = useState<Partial<Record<AdminPageId, string>>>({});
  const [databaseCommunity, setDatabaseCommunity] = useState(false);
  const [databaseReports, setDatabaseReports] = useState(false);
  const [databaseAdminData, setDatabaseAdminData] = useState(false);
  const [adminDataError, setAdminDataError] = useState(false);
  const [moderationLoading, setModerationLoading] = useState(false);
  const [adminActionNotice, setAdminActionNotice] = useState<{ type: "error" | "success"; message: string } | null>(null);
  const [rolesSaving, setRolesSaving] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [supportReplySending, setSupportReplySending] = useState(false);
  const [bookingSavingId, setBookingSavingId] = useState("");
  const [postDeletingId, setPostDeletingId] = useState("");
  const [reportSavingId, setReportSavingId] = useState("");
  const [overviewStats, setOverviewStats] = useState<AdminOverviewStats | null>(null);
  const [overviewStatsError, setOverviewStatsError] = useState(false);

  useEffect(() => {
    if (page !== "overview") return;
    let cancelled = false;
    setOverviewStatsError(false);
    void fetch("/api/admin/overview", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("Admin overview is unavailable");
      const result = await response.json() as { stats?: AdminOverviewStats };
      if (cancelled || !result.stats) return;
      setOverviewStats(result.stats);
    }).catch(() => { if (!cancelled) { setOverviewStats(null); setOverviewStatsError(true); } });
    return () => { cancelled = true; };
  }, [page]);
  useEffect(() => {
    const saved = read<AdminPost[]>("hf:posts", []);
    const savedIds = new Set(saved.map((post) => post.id));
    const hidden = read<string[]>("hf:hidden-posts", []);
    setPosts([...saved, ...recommendedPosts.filter((post) => !savedIds.has(post.id) && !hidden.includes(post.id)).map((post) => ({ ...post, demo: true }))]);
    setReports(read<AdminReport[]>(reportKey, []));
    setRoles(read<Record<string, AdminRole>>(roleKey, {}));
    setUserStatuses(read(statusKey, {}));
    setSettings({ ...defaultSettings, ...read<Partial<AdminSettings>>(settingsKey, {}) });
    setAudit(read<AdminLog[]>(auditKey, []));
    setAnnouncements(read<AdminAnnouncement[]>("hf:admin-announcements", []));
  }, []);
  useEffect(() => {
    if (!email || email.endsWith("@healthflow.local")) return;
    let cancelled = false;
    void fetch("/api/admin/data", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) { if (response.status !== 401 && response.status !== 403) setAdminDataError(true); return; }
      const result = await response.json() as { settings?: AdminSettings | null; audit?: AdminLog[] };
      if (cancelled) return;
      if (result.settings) { setSettings({ ...defaultSettings, ...result.settings }); onSettingsSave({ ...defaultSettings, ...result.settings }); save(settingsKey, result.settings); }
      if (Array.isArray(result.audit)) {
        setAudit(result.audit); save(auditKey, result.audit);
        const savedAnnouncements = result.audit.flatMap((entry) => {
          const details = entry.details;
          if (entry.action !== "Announcement sent" || !details || typeof details.title !== "string" || typeof details.message !== "string") return [];
          return [{ id: entry.id, title: details.title, message: details.message, createdAt: typeof details.createdAt === "string" ? details.createdAt : entry.createdAt }];
        });
        setAnnouncements(savedAnnouncements); save("hf:admin-announcements", savedAnnouncements);
      }
      setDatabaseAdminData(true); setAdminDataError(false);
    }).catch(() => { if (!cancelled) setAdminDataError(true); });
    return () => { cancelled = true; };
  }, [email, onSettingsSave]);
  useEffect(() => {
    if (page !== "reports" && page !== "posts") return;
    let cancelled = false;
    setModerationLoading(true);
    void Promise.all([fetch("/api/community", { cache: "no-store" }), fetch("/api/admin/reports", { cache: "no-store" })]).then(async ([communityResponse, reportsResponse]) => {
      if (cancelled) return;
      if (communityResponse.ok) {
        const result = await communityResponse.json() as { posts?: Array<{ id: string; author: string; authorId: string; caption: string; image?: string; createdAt: string; likes: string[]; comments: unknown[] }> };
        if (Array.isArray(result.posts)) { setPosts(result.posts.map((post) => ({ ...post, demo: false }))); setDatabaseCommunity(true); }
      }
      if (reportsResponse.ok) {
        const result = await reportsResponse.json() as { reports?: AdminReport[] };
        if (Array.isArray(result.reports)) { setReports(result.reports); setDatabaseReports(true); }
      }
      if (!communityResponse.ok || !reportsResponse.ok) setAdminActionNotice({ type: "error", message: locale === "kk" ? "Қауымдастық не шағым деректерін жүктеу сәтсіз. Қайта жүктеңіз." : locale === "ru" ? "Не удалось загрузить публикации или жалобы. Обновите страницу." : "Could not load posts or reports. Reload the page." });
    }).catch(() => { if (!cancelled) setAdminActionNotice({ type: "error", message: locale === "kk" ? "Модерация деректері серверден алынбады." : locale === "ru" ? "Не удалось получить данные модерации с сервера." : "Could not load moderation data from the server." }); }).finally(() => { if (!cancelled) setModerationLoading(false); });
    return () => { cancelled = true; };
  }, [page, locale]);
  const loadDatabasePeople = useCallback(async () => {
    setDatabasePeopleLoading(true);
    setDatabasePeopleError(null);
    try {
      const response = await fetch("/api/admin/users", { cache: "no-store" });
      if (!response.ok) {
        setDatabasePeopleError(response.status === 401 ? "unauthorized" : response.status === 403 ? "forbidden" : "failed");
        return;
      }
      const result = await response.json() as { currentUserId: string; users: Array<{ id: string; display_name: string; city: string; role: AdminRole }> };
      const loaded = result.users.map((user) => ({ id: user.id, name: user.display_name, city: user.city, role: user.role }));
      setDatabasePeople(loaded);
      setCurrentDatabaseUserId(result.currentUserId);
      setRoles((current) => ({ ...current, ...Object.fromEntries(loaded.map((user) => [user.id, user.role])) }));
      const restrictionResponse = await fetch("/api/admin/restrictions", { cache: "no-store" });
      if (!restrictionResponse.ok) throw new Error("Could not load account restrictions.");
      const restrictionResult = await restrictionResponse.json() as { restrictions: Array<{ user_id: string }> };
      setUserStatuses(Object.fromEntries(restrictionResult.restrictions.map((row) => [row.user_id, "restricted" as const])));
    } catch {
      setDatabasePeopleError("failed");
    } finally {
      setDatabasePeopleLoading(false);
    }
  }, []);
  useEffect(() => {
    if (page === "users" || page === "roles") void loadDatabasePeople();
  }, [page, loadDatabasePeople]);
  const people: AdminPerson[] = databasePeople ?? [{ id: email || "current-user", name: name || t(locale, "User"), email: email || t(locale, "Guest user"), role: "admin" }, ...read<Friend[]>("hf:friends", demoFriends).map((friend) => ({ id: `friend:${friend.id}`, name: friend.name, email: t(locale, "Community member"), role: "user" as const }))];
  const visiblePeople = people.filter((person) => {
    const role = roles[person.id] || person.role;
    return hasAdminQuery(userSearch, person.name, person.email, person.city, person.id) && (userRoleFilter === "all" || role === userRoleFilter);
  });
  const sortValue = (sortPage: AdminPageId) => sortByPage[sortPage] || adminSortOptions[sortPage]?.[0]?.value || "";
  const setSortValue = (sortPage: AdminPageId, value: string) => setSortByPage((current) => ({ ...current, [sortPage]: value }));
  const renderSortControl = (sortPage: AdminPageId) => {
    const options = adminSortOptions[sortPage];
    if (!options) return null;
    return <label className="admin-sort-control"><span>{t(locale, "Sort by")}</span><select value={sortValue(sortPage)} onChange={(event) => setSortValue(sortPage, event.target.value)}>{options.map((option) => <option key={option.value} value={option.value}>{adminSortLabel(locale, option.label)}</option>)}</select></label>;
  };
  const renderSearchControl = (value: string, setValue: (value: string) => void, placeholder: string) => <label className="admin-list-search"><span>{adminLabel(locale, "search")}</span><input type="search" value={value} onChange={(event) => setValue(event.target.value)} placeholder={adminLabel(locale, placeholder)}/></label>;
  const renderFilterControl = <T extends string,>(value: T, setValue: (value: T) => void, options: Array<{ value: string; label: string }>) => <label className="admin-list-filter"><span>{adminLabel(locale, "filter")}</span><select value={value} onChange={(event) => setValue(event.target.value as T)}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>;
  const statusOptions = [{ value: "all", label: adminLabel(locale, "allStatuses") }, { value: "pending", label: t(locale, "Pending") }, { value: "accepted", label: t(locale, "Accepted") }, { value: "rejected", label: t(locale, "Rejected") }];
  const roleFilterOptions = [{ value: "all", label: t(locale, "All roles") }, { value: "user", label: t(locale, "User") }, { value: "moderator", label: t(locale, "Moderator") }, { value: "admin", label: t(locale, "Administrator") }];
  const visibleReports = reports.filter((report) => hasAdminQuery(reportSearch, report.reporter, report.postAuthor, report.reason, report.details, report.postId) && (reportReasonFilter === "all" || report.reason === reportReasonFilter));
  const visibleReservations = reservations.filter((item) => hasAdminQuery(bookingSearch, item.place, item.date, item.time, item.description, item.guests) && (bookingStatusFilter === "all" || (item.status || "pending") === bookingStatusFilter));
  const visiblePosts = posts.filter((item) => hasAdminQuery(postSearch, item.author, item.caption) && (postTypeFilter === "all" || (postTypeFilter === "demo" ? item.demo : !item.demo)));
  const visibleThreads = threads.filter((thread) => {
    const lastMessage = thread.messages[thread.messages.length - 1];
    return hasAdminQuery(supportSearch, thread.name, thread.email, ...thread.messages.map((message) => message.text)) && (supportReplyFilter === "all" || (supportReplyFilter === "needs-reply" ? lastMessage?.sender === "user" : lastMessage?.sender === "admin"));
  });
  const visibleRolePeople = people.filter((person) => hasAdminQuery(roleSearch, person.name, person.email, person.city) && (roleFilter === "all" || (roles[person.id] || person.role) === roleFilter));
  const visibleAudit = audit.filter((entry) => hasAdminQuery(auditSearch, entry.action, entry.actor) && (auditActionFilter === "all" || entry.action === auditActionFilter));
  const visibleAnnouncements = announcements.filter((item) => hasAdminQuery(announcementSearch, item.title, item.message));
  const sortedReports = sortAdminReports(visibleReports, sortValue("reports"));
  const sortedPeople = sortAdminPeople(visiblePeople, sortValue("users"), roles);
  const sortedRolePeople = sortAdminPeople(visibleRolePeople, sortValue("roles"), roles);
  const sortedReservations = sortAdminReservations(visibleReservations, sortValue("bookings"));
  const sortedPosts = sortAdminPosts(visiblePosts, sortValue("posts"));
  const sortedThreads = sortAdminThreads(visibleThreads, sortValue("support"));
  const activeThread = visibleThreads.find((thread) => thread.id === selectedThread) ?? sortedThreads[0];
  const sortedAudit = sortAdminAudit(visibleAudit, sortValue("audit"));
  const sortedAnnouncements = sortAdminAnnouncements(visibleAnnouncements, sortValue("announcements"));
  function logAction(action: string, details: Record<string, unknown> = {}) {
    const next = [makeAdminLog(action, name || email), ...audit].slice(0, 100);
    setAudit(next); save(auditKey, next);
    if (databaseAdminData) void fetch("/api/admin/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, details }) }).then((response) => { if (!response.ok) { setAdminDataError(true); setAdminActionNotice({ type: "error", message: statsText("Әрекет журналына жазылмады.", "Не удалось записать действие в журнал.", "Could not write to the audit log.") }); } }).catch(() => { setAdminDataError(true); setAdminActionNotice({ type: "error", message: statsText("Әрекет журналына қосылу мүмкін болмады.", "Нет соединения с журналом действий.", "Could not reach the audit log.") }); });
  }

  async function removePost(id: string): Promise<boolean> {
    const target = posts.find((post) => post.id === id);
    try {
      if (email && !email.endsWith("@healthflow.local") && !databaseCommunity) throw new Error(statsText("Қауымдастық деректері Supabase-тан алынбады, сондықтан жазба өзгертілмеді.", "Публикации не загружены из Supabase, поэтому запись не изменена.", "Posts were not loaded from Supabase, so no change was made."));
      if (databaseCommunity && target?.authorId && /^[0-9a-f-]{36}$/i.test(id)) {
        const response = await fetch(`/api/community?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        if (!response.ok) throw new Error((await response.json() as { error?: string }).error || "Post delete failed.");
      }
    } catch (error) { setAdminActionNotice({ type: "error", message: error instanceof Error ? error.message : statsText("Жазбаны өшіру мүмкін болмады.", "Не удалось удалить запись.", "Could not delete the post.") }); return false; }
    const removed = posts.find((post) => post.id === id);
    const next = posts.filter((post) => post.id !== id); setPosts(next); save("hf:posts", next.filter((post) => !post.demo));
    if (removed?.demo) save("hf:hidden-posts", [...new Set([...read<string[]>("hf:hidden-posts", []), id])]);
    setAdminActionNotice({ type: "success", message: statsText("Жазба өшірілді.", "Публикация удалена.", "Post deleted.") });
    logAction("Post removed");
    return true;
  }
  async function dismissReport(id: string) {
    try {
      if (email && !email.endsWith("@healthflow.local") && !databaseReports) throw new Error(statsText("Шағымдар Supabase-тан жүктелмеді.", "Жалобы не загружены из Supabase.", "Reports were not loaded from Supabase."));
      if (databaseReports && /^[0-9a-f-]{36}$/i.test(id)) {
        const response = await fetch("/api/admin/reports", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status: "dismissed" }) });
        if (!response.ok) throw new Error((await response.json() as { error?: string }).error || "Report update failed.");
      }
    } catch (error) { setAdminActionNotice({ type: "error", message: error instanceof Error ? error.message : statsText("Шағымды жаңарту мүмкін болмады.", "Не удалось обновить жалобу.", "Could not update the report.") }); return; }
    const next = reports.filter((report) => report.id !== id); setReports(next); save(reportKey, next); setDetail(null); setAdminActionNotice({ type: "success", message: statsText("Шағым қаралды.", "Жалоба рассмотрена.", "Report dismissed.") }); logAction("Report dismissed");
  }
  async function deleteReportedPost(report: AdminReport) { if (postDeletingId) return; setPostDeletingId(report.postId); try { if (!await removePost(report.postId)) return; const next = reports.filter((item) => item.id !== report.id); setReports(next); save(reportKey, next); setDetail(null); } finally { setPostDeletingId(""); } }
  async function deletePostWithState(id: string) { if (postDeletingId) return; setPostDeletingId(id); try { await removePost(id); } finally { setPostDeletingId(""); } }
  async function dismissReportWithState(id: string) { if (reportSavingId) return; setReportSavingId(id); try { await dismissReport(id); } finally { setReportSavingId(""); } }
  async function submitReply(event: FormEvent) { event.preventDefault(); if (!activeThread || !reply.trim() || supportReplySending) return; setSupportReplySending(true); setAdminActionNotice(null); try { if (!await onReply(activeThread.id, reply)) { setAdminActionNotice({ type: "error", message: statsText("Жауап жіберілмеді. Қосылымды тексеріңіз.", "Ответ не отправлен. Проверьте соединение.", "Reply was not sent. Check the connection.") }); return; } setReply(""); setAdminActionNotice({ type: "success", message: statsText("Жауап жіберілді.", "Ответ отправлен.", "Reply sent.") }); logAction("Support reply sent"); } finally { setSupportReplySending(false); } }
  async function changeBookingStatus(id: string, status: "accepted" | "rejected") { if (bookingSavingId) return; setBookingSavingId(id); setAdminActionNotice(null); try { if (await onReservationStatus(id, status)) { setAdminActionNotice({ type: "success", message: statsText("Бронь мәртебесі сақталды.", "Статус брони сохранён.", "Booking status saved.") }); logAction("Booking status updated"); } else setAdminActionNotice({ type: "error", message: statsText("Бронь мәртебесін сақтау мүмкін болмады.", "Не удалось сохранить статус брони.", "Could not save the booking status.") }); } finally { setBookingSavingId(""); } }
  function updateRole(id: string, role: AdminRole) { setRoles((current) => ({ ...current, [id]: role })); setRoleSaved(false); }
  async function persistRoles() {
    if (rolesSaving) return;
    setRolesSaving(true); setAdminActionNotice(null);
    try {
    if (!databasePeople && email && !email.endsWith("@healthflow.local")) throw new Error(statsText("Рөлді сақтау үшін қолданушыларды Supabase-тан жүктеңіз.", "Для сохранения ролей сначала загрузите пользователей из Supabase.", "Load users from Supabase before saving roles."));
    if (databasePeople) {
      const changes = databasePeople.filter((person) => (roles[person.id] || person.role) !== person.role);
      for (const person of changes) {
        const response = await fetch("/api/admin/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: person.id, role: roles[person.id] }) });
        if (!response.ok) { const result = await response.json() as { error?: string }; throw new Error(result.error || "Could not save the selected role."); }
      }
      const refreshed = await fetch("/api/admin/users", { cache: "no-store" });
      if (!refreshed.ok) throw new Error("Role was saved but the user list could not be refreshed.");
      const result = await refreshed.json() as { users: Array<{ id: string; display_name: string; city: string; role: AdminRole }> };
      setDatabasePeople(result.users.map((user) => ({ id: user.id, name: user.display_name, city: user.city, role: user.role })));
    }
    const ok = save(roleKey, roles); setRoleSaved(ok); if (!ok) throw new Error("Could not save roles in this browser.");
    setAdminActionNotice({ type: "success", message: statsText("Рөлдер сақталды.", "Роли сохранены.", "Roles saved.") }); logAction("Role updated");
    } catch (error) { setRoleSaved(false); setAdminActionNotice({ type: "error", message: error instanceof Error ? error.message : "Could not save roles." }); }
    finally { setRolesSaving(false); }
  }
  async function toggleRestriction(id: string) {
    const next = { ...userStatuses, [id]: userStatuses[id] === "restricted" ? "active" as const : "restricted" as const };
    if (databasePeople && /^[0-9a-f-]{36}$/i.test(id)) {
      try {
        const response = await fetch("/api/admin/restrictions", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id, restricted: next[id] === "restricted", reason: "" }) });
        if (!response.ok) throw new Error((await response.json() as { error?: string }).error || "Could not save account restriction.");
      } catch (error) { setAdminActionNotice({ type: "error", message: error instanceof Error ? error.message : "Could not save account restriction." }); return; }
    }
    setUserStatuses(next); save(statusKey, next); setAdminActionNotice({ type: "success", message: statsText("Қолданушы мәртебесі Supabase-та сақталды.", "Статус пользователя сохранён в Supabase.", "User status saved to Supabase.") }); logAction(next[id] === "restricted" ? "Set restriction" : "Remove restriction");
  }
  async function submitAnnouncement(event: FormEvent) {
    event.preventDefault();
    if (announcementSending) return;
    const title = announcementTitle.trim(); const message = announcementMessage.trim();
    if (!title || !message || title.length > 120 || message.length > 1000) { setAnnouncementError(locale === "kk" ? "Тақырып пен мәтінді тексеріңіз." : locale === "ru" ? "Проверьте тему и текст сообщения." : "Check the title and message."); return; }
    setAnnouncementSending(true); setAnnouncementError(""); setAnnouncementSent(false);
    try {
      const sent = await onBroadcast(title, message);
      if (sent === null || sent < 1) { setAnnouncementError(statsText("Жіберу орындалмады. Әкімші құқығын, интернетті және Supabase миграциясын тексеріңіз.", "Сообщение не отправлено. Проверьте права администратора, интернет и миграцию Supabase.", "Message was not sent. Check admin access, network, and the Supabase migration.")); return; }
      const item = { id: `announcement-${Date.now()}`, title, message, createdAt: new Date().toISOString() };
      const next = [item, ...announcements].slice(0, 100); setAnnouncements(next); save("hf:admin-announcements", next); setAnnouncementTitle(""); setAnnouncementMessage(""); setAnnouncementRecipientCount(sent); setAnnouncementSent(true); logAction("Announcement sent", { title, message, createdAt: item.createdAt, recipients: sent });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Unknown error";
      setAnnouncementError(`${statsText("Қате", "Ошибка", "Error")}: ${detail}`);
    } finally { setAnnouncementSending(false); }
  }
  async function persistSettings(event: FormEvent) {
    event.preventDefault();
    if (settingsSaving) return;
    const next = { ...settings, stepGoal: Math.max(1000, Math.min(50000, Number(settings.stepGoal) || defaultSettings.stepGoal)), waterGoal: Math.max(500, Math.min(6000, Number(settings.waterGoal) || defaultSettings.waterGoal)) };
    setSettingsSaving(true); setAdminActionNotice(null);
    try {
      if (!databaseAdminData && email && !email.endsWith("@healthflow.local")) throw new Error(statsText("Әкімші баптаулары Supabase-тан жүктелмеді, өзгеріс сақталмады.", "Настройки администратора не загружены из Supabase, изменения не сохранены.", "Admin settings were not loaded from Supabase, so changes were not saved."));
      if (databaseAdminData) {
        const response = await fetch("/api/admin/data", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
        if (!response.ok) throw new Error((await response.json() as { error?: string }).error || "Could not save settings to Supabase.");
      }
      if (!save(settingsKey, next)) throw new Error("Could not save settings in this browser.");
      setSettings(next); onSettingsSave(next); setAdminDataError(false); setAdminActionNotice({ type: "success", message: statsText("Баптаулар сақталды.", "Настройки сохранены.", "Settings saved.") }); logAction("Settings saved"); setAnnouncementSent(false);
    } catch (error) { setAdminDataError(true); setAdminActionNotice({ type: "error", message: error instanceof Error ? error.message : "Could not save settings." }); }
    finally { setSettingsSaving(false); }
  }
  function postHref(postId: string) { return `/community#post-${encodeURIComponent(postId)}`; }
  const post = (id: string) => posts.find((item) => item.id === id);
  const isDemoAccount = email.endsWith("@healthflow.local") || !email;

  const statsText = (kk: string, ru: string, en: string) => locale === "kk" ? kk : locale === "ru" ? ru : en;
  const overviewMetrics = overviewStats ? [
    { id: "users", label: t(locale, "Users"), value: overviewStats.users, footnote: statsText("Supabase-та тіркелген", "Зарегистрировано в Supabase", "Registered in Supabase"), icon: "friends", category: "people" },
    { id: "active", label: statsText("Бүгін белсенді", "Активны сегодня", "Active today"), value: overviewStats.activeToday, footnote: statsText("Бүгін күндік жазба қосқан", "Добавили запись за сегодня", "Logged today"), icon: "profile", category: "people" },
    { id: "activities", label: t(locale, "Total activities"), value: overviewStats.activities, footnote: `${overviewStats.activityMinutes} ${statsText("минут тіркелді", "минут записано", "minutes logged")}`, icon: "movement", category: "activity" },
    { id: "plans", label: statsText("Осы айдағы ас жоспары", "Планы питания за месяц", "Meal plans this month"), value: overviewStats.plannedMealsThisMonth, footnote: statsText("Supabase жоспарлары", "Планы из Supabase", "Plans stored in Supabase"), icon: "bowl", category: "activity" },
    { id: "meals", label: statsText("Осы айда белгіленген ас", "Отмечено приёмов пищи за месяц", "Meals logged this month"), value: overviewStats.loggedMealsThisMonth, footnote: statsText("Тамақтану журналынан", "Из журнала питания", "From meal log"), icon: "bowl", category: "activity" },
    { id: "bookings", label: t(locale, "Bookings"), value: overviewStats.bookings, footnote: `${overviewStats.pendingBookings} ${statsText("жауап күтуде", "ожидают решения", "awaiting decision")}`, icon: "shopping", category: "operations" },
    { id: "posts", label: t(locale, "Community posts"), value: overviewStats.communityPosts, footnote: statsText("Жария жазбалар", "Опубликованные записи", "Published posts"), icon: "community", category: "community" },
    { id: "reports", label: t(locale, "Pending reports"), value: overviewStats.openReports, footnote: statsText("Қарауды күтуде", "Ожидают рассмотрения", "Awaiting review"), icon: "flag", category: "community" },
    { id: "support", label: t(locale, "Support conversations"), value: overviewStats.supportConversations, footnote: `${overviewStats.supportNeedsReply} ${statsText("жауап қажет", "требуют ответа", "need a reply")}`, icon: "support", category: "operations" },
    { id: "notifications", label: statsText("Оқылмаған хабарландыру", "Непрочитанные уведомления", "Unread notifications"), value: overviewStats.unreadNotifications, footnote: statsText("Барлық аккаунт бойынша", "По всем аккаунтам", "Across all accounts"), icon: "notifications", category: "operations" },
    { id: "catalog", label: statsText("Мәзір каталогы", "Каталог меню", "App catalogs"), value: overviewStats.mealCatalogItems + overviewStats.activityCatalogItems, footnote: `${overviewStats.mealCatalogItems} ${statsText("тағам", "блюд", "meals")} · ${overviewStats.activityCatalogItems} ${statsText("белсенділік", "активностей", "activities")}`, icon: "settings", category: "activity" },
  ] : [];
  const visibleOverviewMetrics = overviewMetrics.filter((item) => hasAdminQuery(overviewSearch, item.label) && (overviewCategory === "all" || item.category === overviewCategory));
  const sortedOverviewMetrics = [...visibleOverviewMetrics].sort((a, b) => sortValue("overview") === "value-desc" ? b.value - a.value : sortValue("overview") === "name-desc" ? b.label.localeCompare(a.label) : a.label.localeCompare(b.label));
  const settingCatalog = [
    { id: "steps", label: t(locale, "Daily step goal"), category: "goals" },
    { id: "water", label: t(locale, "Daily water goal (ml)"), category: "goals" },
    { id: "community", label: t(locale, "Community posting"), category: "community" },
    { id: "security", label: t(locale, "Data and security"), category: "security" },
  ] as const;
  const visibleSettingsFields = settingCatalog.filter((field) => hasAdminQuery(settingsSearch, field.label) && (settingsCategory === "all" || field.category === settingsCategory));
  const sortedSettingsFields = [...visibleSettingsFields].sort((a, b) => sortValue("settings") === "name-desc" ? b.label.localeCompare(a.label) : a.label.localeCompare(b.label));
  const settingControls = {
    steps: <label>{t(locale, "Daily step goal")}<input type="number" min={1000} max={50000} step={500} value={settings.stepGoal} onChange={(event) => setSettings((current) => ({ ...current, stepGoal: Number(event.target.value) }))}/></label>,
    water: <label>{t(locale, "Daily water goal (ml)")}<input type="number" min={500} max={6000} step={100} value={settings.waterGoal} onChange={(event) => setSettings((current) => ({ ...current, waterGoal: Number(event.target.value) }))}/></label>,
    community: <label className="admin-toggle-row"><span><b>{t(locale, "Community posting")}</b><small>{t(locale, settings.communityEnabled ? "Community posting is enabled." : "Community posting is disabled.")}</small></span><input type="checkbox" checked={settings.communityEnabled} onChange={(event) => setSettings((current) => ({ ...current, communityEnabled: event.target.checked }))}/></label>,
    security: <div className="admin-export-row"><div><b>{t(locale, "Data and security")}</b><small>{t(locale, "Export app data")}</small></div><button className="button secondary" type="button" onClick={() => { onExport(); logAction("Export app data"); }}>{t(locale, "Export")}</button></div>,
  };

  const pageTitle: Record<AdminPageId, string> = { overview: "Admin dashboard", reports: "Manage reports", bookings: "Bookings", posts: "Community posts", support: "Support inbox", users: "Manage users", meals: "Manage meal catalog", roles: "Manage user roles", announcements: "Announcements", settings: "Application settings", audit: "Audit log" };
  const title = page === "meals" ? locale === "kk" ? "Тағамдарды басқару" : locale === "ru" ? "Управление блюдами" : "Manage meals" : t(locale, pageTitle[page]);
  return <><PageIntro eyebrow={t(locale, "ADMIN")} title={title} subtitle={page === "overview" ? statsText("Supabase дерекқорындағы тіркелген қолданушылар мен әрекеттердің жиынтық статистикасы.", "Сводная статистика зарегистрированных пользователей и действий из Supabase.", "Aggregate statistics for registered users and activity from Supabase.") : ""}/>
    {adminDataError && <p className="inline-message" role="status">{locale === "kk" ? "Әкімші деректерін Supabase-қа синхрондау сәтсіз. SQL миграциясын тексеріп, қайта жүктеңіз." : locale === "ru" ? "Не удалось синхронизировать данные администратора с Supabase. Проверьте SQL-миграцию и обновите страницу." : "Could not sync admin data to Supabase. Check the SQL migration and reload."}</p>}
    {adminActionNotice && <p className={`inline-message ${adminActionNotice.type === "error" ? "error" : ""}`} role={adminActionNotice.type === "error" ? "alert" : "status"}>{adminActionNotice.message}</p>}
    {tab === "meals" && <AdminMealsPage locale={locale}/>}
    {page === "overview" && <><section className="admin-account-card"><span className="admin-shield"><AppIcon name="settings"/></span><div><b>{t(locale, isDemoAccount ? "Demo administrator" : "Supabase administrator")}</b><small>{email} · {t(locale, isDemoAccount ? "Local demo only — this is not protected by server authentication." : "Signed in through Supabase authentication.")}</small></div><span className="status-chip">{t(locale, "Administrator")}</span></section>
    <div className="admin-overview-heading"><b>{statsText("Дереккөз: Supabase", "Источник: Supabase", "Source: Supabase")}</b><button className="button secondary small" type="button" onClick={() => { setOverviewStatsError(false); void fetch("/api/admin/overview", { cache: "no-store" }).then(async (response) => { if (!response.ok) throw new Error(); const result = await response.json() as { stats?: AdminOverviewStats }; setOverviewStats(result.stats || null); }).catch(() => { setOverviewStats(null); setOverviewStatsError(true); }); }}>{statsText("Жаңарту", "Обновить", "Refresh")}</button></div>
    {overviewStatsError && <p className="inline-message" role="status">{statsText("Статистиканы оқу мүмкін болмады. Supabase-та жаңа статистика миграциясын іске қосып, әкімші аккаунтпен кіріңіз.", "Не удалось загрузить статистику. Примените миграцию статистики в Supabase и войдите под аккаунтом администратора.", "Could not load statistics. Apply the dashboard statistics migration in Supabase and sign in as an administrator.")}</p>}
    {overviewStats && <><div className="admin-list-controls">{renderSearchControl(overviewSearch, setOverviewSearch, "search")}{renderFilterControl(overviewCategory, setOverviewCategory, [{ value: "all", label: adminLabel(locale, "allIndicators") }, { value: "people", label: adminLabel(locale, "peopleCategory") }, { value: "community", label: adminLabel(locale, "communityCategory") }, { value: "operations", label: adminLabel(locale, "operationsCategory") }, { value: "activity", label: adminLabel(locale, "activityCategory") }])}{renderSortControl("overview")}</div><div className="stats-grid admin-stats">{sortedOverviewMetrics.length ? sortedOverviewMetrics.map((item) => <article className="stat-card" key={item.id}><span><AppIcon name={item.icon}/>{" "}{item.label}</span><b>{item.value}</b><small>{item.footnote}</small></article>) : <div className="empty-state"><b>{adminLabel(locale, "noMatches")}</b></div>}</div></>}</>}

    {tab === "users" && <section className="panel admin-roles-panel"><div className="panel-heading"><div><span className="eyebrow">{t(locale, "Access")}</span><h2>{t(locale, "Manage users")}</h2><p>{databasePeople ? t(locale, "Users are loaded from the connected database.") : t(locale, "This is the local demo list. Sign in with a Supabase administrator account to load registered users.")}</p></div><div className="admin-users-heading-actions"><span className="count-pill">{visiblePeople.length} / {people.length}</span><button className="button secondary" type="button" onClick={() => void loadDatabasePeople()} disabled={databasePeopleLoading}>{databasePeopleLoading ? (locale === "kk" ? "Жүктелуде…" : locale === "ru" ? "Загрузка…" : "Loading…") : (locale === "kk" ? "Жаңарту" : locale === "ru" ? "Обновить" : "Refresh")}</button></div></div>{databasePeopleError && <p className="inline-message" role="alert">{databasePeopleError === "unauthorized" ? (locale === "kk" ? "Supabase аккаунтымен кіріңіз. Демо әкімші нақты тіркелгендерді жүктей алмайды." : locale === "ru" ? "Войдите через аккаунт Supabase. Демо-администратор не может загрузить реальные аккаунты." : "Sign in with Supabase. The demo admin cannot load real accounts.") : databasePeopleError === "forbidden" ? (locale === "kk" ? "Бұл аккаунтта әкімші рөлі жоқ. Supabase SQL Editor арқылы profiles кестесіндегі role мәнін admin етіңіз." : locale === "ru" ? "У этого аккаунта нет роли администратора. Назначьте role = admin в таблице profiles через Supabase SQL Editor." : "This account is not an admin. Set role = admin in profiles using the Supabase SQL Editor.") : (locale === "kk" ? "Қолданушыларды жүктеу мүмкін болмады. Supabase миграциясы мен қосылымды тексеріңіз." : locale === "ru" ? "Не удалось загрузить аккаунты. Проверьте миграцию и подключение Supabase." : "Could not load accounts. Check the Supabase migration and connection.")}</p>}<div className="admin-user-filters"><label><span>{t(locale, "Search users")}</span><input type="search" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder={t(locale, "Name, email, or city")}/></label><label><span>{t(locale, "Filter by role")}</span><select value={userRoleFilter} onChange={(event) => setUserRoleFilter(event.target.value as "all" | AdminRole)}><option value="all">{t(locale, "All roles")}</option><option value="user">{t(locale, "User")}</option><option value="moderator">{t(locale, "Moderator")}</option><option value="admin">{t(locale, "Administrator")}</option></select></label>{renderSortControl("users")}</div><div className="admin-user-list">{visiblePeople.length ? sortedPeople.map((person) => { const restricted = userStatuses[person.id] === "restricted"; const current = databasePeople ? person.id === currentDatabaseUserId : person.id === (email || "current-user"); return <article className="admin-user-row" key={person.id}><div className="admin-user-avatar"><AppIcon name="profile"/></div><div className="admin-user-info"><b>{person.name}{current && <span className="count-pill">{t(locale, "Current account")}</span>}</b><small>{person.email || `ID: ${person.id.slice(0, 8)}…`}{person.city ? ` · ${person.city}` : ""}</small></div><span className={`status-chip ${restricted ? "booking-status rejected" : "booking-status accepted"}`}>{t(locale, restricted ? "Restricted" : "Active")}</span><button className={`button ${restricted ? "secondary" : "danger"}`} type="button" disabled={current || !databasePeople} onClick={() => void toggleRestriction(person.id)}>{t(locale, restricted ? "Remove restriction" : "Set restriction")}</button></article>; }) : <div className="empty-state"><b>{databasePeopleLoading ? (locale === "kk" ? "Жүктелуде…" : locale === "ru" ? "Загрузка…" : "Loading…") : t(locale, "No users match these filters")}</b></div>}</div></section>}

    {tab === "announcements" && <section className="panel admin-announcement-panel"><div className="panel-heading"><div><span className="eyebrow">{t(locale, "Notifications")}</span><h2>{t(locale, "Send announcement")}</h2><p>{isDemoAccount ? t(locale, "Announcement saved only to this browser's notification inbox.") : (locale === "kk" ? "Хабарлама барлық тіркелген қолданушыға жіберіледі." : locale === "ru" ? "Уведомление будет отправлено всем зарегистрированным пользователям." : "The notification will be sent to all registered users.")}</p></div><span className="status-chip">{isDemoAccount ? t(locale, "Send to this demo inbox") : (locale === "kk" ? "Тіркелген қолданушылар" : locale === "ru" ? "Аккаунты пользователей" : "Registered users")}</span></div><form className="admin-announcement-form" onSubmit={submitAnnouncement}><label>{t(locale, "Announcement title")}<input value={announcementTitle} onChange={(event) => setAnnouncementTitle(event.target.value)} maxLength={120} required disabled={announcementSending}/></label><label>{t(locale, "Announcement message")}<textarea value={announcementMessage} onChange={(event) => setAnnouncementMessage(event.target.value)} rows={4} maxLength={1000} required disabled={announcementSending}/></label><button className="button primary" type="submit" disabled={announcementSending}>{announcementSending ? (locale === "kk" ? "Жіберілуде…" : locale === "ru" ? "Отправка…" : "Sending…") : <><AppIcon name="send"/>{t(locale, "Send announcement")}</>}</button>{announcementError && <p className="inline-message error" role="alert">{announcementError}</p>}{announcementSent && <p className="inline-message" role="status">{locale === "kk" ? `Хабарлама ${announcementRecipientCount} қолданушыға жеткізілді.` : locale === "ru" ? `Сообщение доставлено пользователям: ${announcementRecipientCount}.` : `Message delivered to ${announcementRecipientCount} users.`}</p>}</form><div className="admin-announcement-history"><div className="panel-heading"><div><span className="eyebrow">{adminLabel(locale, "announcementHistory")}</span><h2>{adminLabel(locale, "announcementHistory")}</h2></div><span className="count-pill">{visibleAnnouncements.length} / {announcements.length}</span></div><div className="admin-list-controls">{renderSearchControl(announcementSearch, setAnnouncementSearch, "announcementSearch")}{renderSortControl("announcements")}</div>{sortedAnnouncements.length ? <div className="admin-announcement-list">{sortedAnnouncements.map((item) => <article className="admin-announcement-card" key={item.id}><div><b>{item.title}</b><p>{item.message}</p></div><time>{new Date(item.createdAt).toLocaleString(locale === "kk" ? "kk-KZ" : locale === "ru" ? "ru-RU" : "en-US", { dateStyle: "medium", timeStyle: "short" })}</time></article>)}</div> : <div className="empty-state"><b>{announcements.length ? adminLabel(locale, "noMatches") : adminLabel(locale, "noAnnouncements")}</b></div>}</div></section>}

    {tab === "settings" && <section className="panel admin-settings-panel"><div className="panel-heading"><div><span className="eyebrow">{t(locale, "Application settings")}</span><h2>{t(locale, "Application settings")}</h2><p>{databaseAdminData ? statsText("Баптаулар Supabase-та сақталады.", "Настройки сохраняются в Supabase.", "Settings are saved in Supabase.") : statsText("Демо режимде баптаулар осы браузерде ғана сақталады.", "В демо-режиме настройки хранятся только в этом браузере.", "In demo mode, settings stay in this browser only.")}</p></div><span className="count-pill">{visibleSettingsFields.length} / {settingCatalog.length}</span></div><div className="admin-list-controls">{renderSearchControl(settingsSearch, setSettingsSearch, "search")}{renderFilterControl(settingsCategory, setSettingsCategory, [{ value: "all", label: adminLabel(locale, "allIndicators") }, { value: "goals", label: adminLabel(locale, "goalsCategory") }, { value: "community", label: adminLabel(locale, "communitySettings") }, { value: "security", label: adminLabel(locale, "securityCategory") }])}{renderSortControl("settings")}</div>{sortedSettingsFields.length ? <form className="admin-settings-form" onSubmit={persistSettings}>{sortedSettingsFields.map((field) => <div key={field.id}>{settingControls[field.id]}</div>)}{sortedSettingsFields.some((field) => field.id !== "security") && <button className="button primary" type="submit" disabled={settingsSaving}>{settingsSaving ? (locale === "kk" ? "Сақталуда…" : locale === "ru" ? "Сохранение…" : "Saving…") : t(locale, "Save settings")}</button>}</form> : <div className="empty-state"><b>{adminLabel(locale, "noMatches")}</b></div>}</section>}

    {tab === "audit" && <section className="panel admin-audit-panel"><div className="panel-heading"><div><span className="eyebrow">{t(locale, "Data and security")}</span><h2>{t(locale, "Audit log")}</h2></div><span className="count-pill">{visibleAudit.length} / {audit.length}</span></div><div className="admin-list-controls">{renderSearchControl(auditSearch, setAuditSearch, "auditSearch")}{renderFilterControl(auditActionFilter, setAuditActionFilter, [{ value: "all", label: adminLabel(locale, "allActions") }, ...Array.from(new Set(audit.map((entry) => entry.action))).sort().map((action) => ({ value: action, label: t(locale, action) }))])}{renderSortControl("audit")}</div>{sortedAudit.length ? <div className="admin-audit-list">{sortedAudit.map((entry) => <article className="admin-audit-row" key={entry.id}><div><b>{t(locale, entry.action)}</b><small>{t(locale, "Actor")}: {entry.actor}</small></div><time>{new Date(entry.createdAt).toLocaleString(locale === "kk" ? "kk-KZ" : locale === "ru" ? "ru-RU" : "en-US", { dateStyle: "medium", timeStyle: "short" })}</time></article>)}</div> : <div className="empty-state"><b>{audit.length ? adminLabel(locale, "noMatches") : t(locale, "No admin actions yet")}</b></div>}</section>}

    {tab === "reports" && <section className="panel admin-reports-panel"><div className="panel-heading"><div><span className="eyebrow">{t(locale, "Moderation")}</span><h2>{t(locale, "Manage reports")}</h2></div><span className="count-pill">{visibleReports.length} / {reports.length}</span></div><div className="admin-list-controls">{renderSearchControl(reportSearch, setReportSearch, "reportSearch")}{renderFilterControl(reportReasonFilter, setReportReasonFilter, [{ value: "all", label: adminLabel(locale, "allReasons") }, ...Array.from(new Set(reports.map((report) => report.reason))).sort().map((reason) => ({ value: reason, label: t(locale, reason) }))])}{renderSortControl("reports")}</div>{moderationLoading ? <div className="empty-state"><b>{locale === "kk" ? "Жүктелуде…" : locale === "ru" ? "Загрузка…" : "Loading…"}</b></div> : sortedReports.length ? <div className="admin-report-list">{sortedReports.map((report) => <article className="admin-report-card" key={report.id}><div className="admin-report-heading"><div><b>{t(locale, "Reporter")}: {report.reporter}</b><small>{t(locale, "Reported post")}: {report.postAuthor}</small></div><time>{new Date(report.createdAt).toLocaleString(locale === "kk" ? "kk-KZ" : "ru-RU", { dateStyle: "medium", timeStyle: "short" })}</time></div><p><b>{t(locale, "Reason")}:</b> {t(locale, report.reason)}</p>{report.details && <p>{report.details}</p>}<button className="text-button report-post-link" type="button" onClick={() => setDetail(report)}>{t(locale, "View details")} · {report.postId} <AppIcon name="arrowRight"/></button><div className="admin-report-actions"><button className="button secondary" type="button" onClick={() => void dismissReportWithState(report.id)} disabled={reportSavingId === report.id}>{t(locale, "Dismiss report")}</button><button className="button danger" type="button" onClick={() => deleteReportedPost(report)}>{t(locale, "Delete post")}</button></div></article>)}</div> : <div className="empty-state"><span><AppIcon name="flag"/></span><b>{reports.length ? adminLabel(locale, "noMatches") : t(locale, "No reports yet")}</b></div>}</section>}

    {tab === "bookings" && <section className="panel admin-bookings-panel"><div className="panel-heading"><div><span className="eyebrow">{t(locale, "Bookings")}</span><h2>{t(locale, "Update booking status")}</h2></div></div><div className="admin-list-controls">{renderSearchControl(bookingSearch, setBookingSearch, "bookingSearch")}{renderFilterControl(bookingStatusFilter, setBookingStatusFilter, statusOptions)}{renderSortControl("bookings")}</div>{sortedReservations.length ? sortedReservations.map((reservation) => <article className="admin-booking-row" key={reservation.id}><div><b>{reservation.place}</b><small>{reservation.date} · {reservation.time} · {reservation.guests} {t(locale, "Guests")}</small><p>{reservation.description ? t(locale, reservation.description) : t(locale, "Reservation request received.")}</p></div><span className={`status-chip booking-status ${reservation.status || "pending"}`}>{t(locale, reservation.status === "accepted" ? "Accepted" : reservation.status === "rejected" ? "Rejected" : "Pending")}</span><div className="admin-report-actions"><button className="button secondary" type="button" onClick={() => changeBookingStatus(reservation.id, "accepted")} disabled={Boolean(bookingSavingId)}>{t(locale, "Accepted")}</button><button className="button danger" type="button" onClick={() => changeBookingStatus(reservation.id, "rejected")} disabled={Boolean(bookingSavingId)}>{t(locale, "Rejected")}</button></div></article>) : <div className="empty-state"><b>{reservations.length ? adminLabel(locale, "noMatches") : t(locale, "No bookings yet")}</b></div>}</section>}

    {tab === "posts" && <section className="panel admin-posts-panel"><div className="panel-heading"><div><span className="eyebrow">{t(locale, "Moderation")}</span><h2>{t(locale, "Community posts")}</h2></div><span className="count-pill">{visiblePosts.length} / {posts.length}</span></div><div className="admin-list-controls">{renderSearchControl(postSearch, setPostSearch, "postSearch")}{renderFilterControl(postTypeFilter, setPostTypeFilter, [{ value: "all", label: adminLabel(locale, "allPosts") }, { value: "demo", label: adminLabel(locale, "demoPosts") }, { value: "member", label: adminLabel(locale, "memberPosts") }])}{renderSortControl("posts")}</div>{moderationLoading ? <div className="empty-state"><b>{locale === "kk" ? "Жүктелуде…" : locale === "ru" ? "Загрузка…" : "Loading…"}</b></div> : sortedPosts.length ? sortedPosts.map((item) => <article className="admin-post-row" key={item.id}>{item.image && <Image src={item.image} alt="" width={80} height={80} unoptimized/>}<div><b>{item.author}</b><p>{item.caption ? (item.demo ? t(locale,item.caption) : item.caption) : t(locale, "Photo post")}</p><small>{new Date(item.createdAt).toLocaleDateString(locale === "kk" ? "kk-KZ" : "ru-RU")}</small></div><a className="text-button" href={postHref(item.id)}>{t(locale, "View details")}</a><button className="text-button danger" type="button" onClick={() => void deletePostWithState(item.id)} disabled={Boolean(postDeletingId)}>{t(locale, "Delete post")}</button></article>) : <div className="empty-state"><b>{posts.length ? adminLabel(locale, "noMatches") : t(locale, "No community posts yet")}</b></div>}</section>}

    {tab === "support" && <section className="panel admin-inbox-panel"><div className="panel-heading"><div><span className="eyebrow">{t(locale, "Support inbox")}</span><h2>{t(locale, "Messages from users")}</h2></div><span className="count-pill">{visibleThreads.length} / {threads.length}</span></div><div className="admin-list-controls">{renderSearchControl(supportSearch, setSupportSearch, "supportSearch")}{renderFilterControl(supportReplyFilter, setSupportReplyFilter, [{ value: "all", label: adminLabel(locale, "allConversations") }, { value: "needs-reply", label: adminLabel(locale, "needsReply") }, { value: "replied", label: adminLabel(locale, "replied") }])}{renderSortControl("support")}</div>{sortedThreads.length ? <div className="admin-inbox-layout"><div className="admin-thread-list">{sortedThreads.map((thread) => <button key={thread.id} className={activeThread?.id === thread.id ? "admin-thread-select selected" : "admin-thread-select"} onClick={() => setSelectedThread(thread.id)}><b>{thread.name}</b><small>{thread.email || t(locale, "Guest user")}</small><span>{thread.messages[thread.messages.length - 1]?.text || ""}</span></button>)}</div>{activeThread && <div className="admin-thread-detail"><div className="admin-thread-title"><div><b>{activeThread.name}</b><small>{activeThread.email || t(locale, "Guest user")}</small></div><span className="status-chip">{t(locale, "User")}</span></div><div className="support-thread-messages admin-thread-messages">{activeThread.messages.map((message) => <article className={`support-thread-message ${message.sender}`} key={message.id}><b>{message.sender === "admin" ? t(locale, "Administrator") : activeThread.name}</b><p>{message.text}</p><time>{new Date(message.createdAt).toLocaleString(locale === "kk" ? "kk-KZ" : "ru-RU", { dateStyle: "medium", timeStyle: "short" })}</time></article>)}</div><form className="support-compose" onSubmit={submitReply}><textarea value={reply} onChange={(event) => setReply(event.target.value)} placeholder={t(locale, "Write a reply…")} maxLength={1000} required/><div><small>{t(locale, "Reply as admin")}</small><button className="button primary" type="submit" disabled={supportReplySending}>{supportReplySending ? (locale === "kk" ? "Жіберілуде…" : locale === "ru" ? "Отправка…" : "Sending…") : <><AppIcon name="send"/> {t(locale, "Send reply")}</>}</button></div></form></div>}</div> : <div className="support-thread-empty"><span><AppIcon name="mail"/></span><b>{threads.length ? adminLabel(locale, "noMatches") : t(locale, "No support messages yet")}</b><p>{t(locale, "User messages will appear here.")}</p></div>}</section>}

    {tab === "roles" && <section className="panel admin-roles-panel"><div className="panel-heading"><div><span className="eyebrow">{t(locale, "Access")}</span><h2>{t(locale, "Manage user roles")}</h2><p>{databasePeople ? t(locale, "Roles are saved in the connected database.") : t(locale, "Roles are saved locally in this demo. Sign in with a Supabase administrator to manage shared roles.")}</p></div></div><div className="admin-list-controls">{renderSearchControl(roleSearch, setRoleSearch, "roleSearch")}{renderFilterControl(roleFilter, setRoleFilter, roleFilterOptions)}{renderSortControl("roles")}</div>{sortedRolePeople.length ? sortedRolePeople.map((person) => <div className="admin-role-row" key={person.id}><div><b>{person.name}</b><small>{person.email || `ID: ${person.id.slice(0, 8)}…`}{person.city ? ` · ${person.city}` : ""}</small></div><label><span>{t(locale, "Role")}</span><select value={roles[person.id] || person.role} disabled={Boolean(databasePeople) && person.id === currentDatabaseUserId} onChange={(event) => updateRole(person.id, event.target.value as AdminRole)}><option value="user">{t(locale, "User")}</option><option value="moderator">{t(locale, "Moderator")}</option><option value="admin">{t(locale, "Administrator")}</option></select></label></div>) : <div className="empty-state"><b>{adminLabel(locale, "noMatches")}</b></div>}<button className="button primary" type="button" onClick={persistRoles} disabled={rolesSaving}>{rolesSaving ? (locale === "kk" ? "Сақталуда…" : locale === "ru" ? "Сохранение…" : "Saving…") : t(locale, "Save role")}</button>{roleSaved && <p className="inline-message" role="status">{t(locale, "Role saved")}</p>}</section>}

    {detail && <div className="modal-backdrop" onClick={() => setDetail(null)}><section className="community-detail-modal admin-report-detail" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}><button className="icon-button modal-close" aria-label={t(locale, "Close")} onClick={() => setDetail(null)}><AppIcon name="close"/></button><span className="eyebrow">{t(locale, "Reported post")}</span><h2>{post(detail.postId)?.caption ? (post(detail.postId)?.demo ? t(locale,post(detail.postId)!.caption) : post(detail.postId)!.caption) : t(locale, "Post details")}</h2><p><b>{t(locale, "Reporter")}:</b> {detail.reporter}</p><p><b>{t(locale, "Author")}:</b> {detail.postAuthor}</p><p><b>{t(locale, "Reason")}:</b> {t(locale, detail.reason)}</p>{detail.details && <p><b>{t(locale, "Details")}:</b> {detail.details}</p>}<a href={postHref(detail.postId)}>{t(locale, "Open post")} ↗</a><div className="admin-report-actions"><button className="button secondary" onClick={() => void dismissReportWithState(detail.id)} disabled={reportSavingId === detail.id}>{t(locale, "Dismiss report")}</button><button className="button danger" onClick={() => void deleteReportedPost(detail)} disabled={Boolean(postDeletingId)}>{t(locale, "Delete post")}</button></div></section></div>}
    <p className="local-note">{statsText("Әр панель нақты Supabase дерегін көрсетеді. Дерек жоқ болса, жасанды мәліметпен толтырылмайды.", "Панель показывает реальные данные Supabase. Если записей нет, они не заменяются выдуманными.", "Panels use real Supabase data. Empty results are not filled with invented records.")}</p>
  </>;
}
