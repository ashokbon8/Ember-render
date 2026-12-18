export const tags = [
  "Falling Behind",
  "Missed Labs",
  "Disconnected",
  "Poor Sleep",
  "Exam Stress",
  "Withdrawing",
  "Friends",
  "Family",
  "Feeling Supported",
  "Small Win",
] as const;
export type Tag = (typeof tags)[number];
export type Rating = "mood" | "energy" | "workload" | "stress_level";
export type Metric = Exclude<Rating, "stress_level"> | "sleep_hours";
export interface Entry extends Record<Rating, number | null> {
  local_date: string;
  timezone: string;
  sleep_hours: number | null;
  bedtime_local: string | null;
  confirmed_tags: Tag[];
  journal_text: string | null;
  id?: string;
}
export type Preferences = {
  history_storage_enabled: boolean;
  journal_storage_enabled: boolean;
  ai_processing_enabled: boolean;
};
export type Session = {
  mode: "demo" | "guest" | "account" | "site";
  name: string;
  entries: Entry[];
  prefs: Preferences;
  cloudDates: string[];
};
export const noConsent: Preferences = {
  history_storage_enabled: false,
  journal_storage_enabled: false,
  ai_processing_enabled: false,
};
export const localDate = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export function days(end = localDate(), n = 14) {
  const date = new Date(end + "T12:00:00Z");
  return Array.from({ length: n }, (_, i) =>
    new Date(+date - (n - i - 1) * 86400000).toISOString().slice(0, 10),
  );
}
export function pretty(day: string, year = false) {
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", {
    month: "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });
}
export const blank = (date = localDate()): Entry => ({
  local_date: date,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  mood: null,
  stress_level: null,
  energy: null,
  workload: null,
  sleep_hours: null,
  bedtime_local: null,
  journal_text: null,
  confirmed_tags: [],
});
export function problem(e: Entry) {
  const ratings = [e.stress_level, e.mood, e.workload, e.energy];
  if (
    ratings.some((v) => v !== null && (!Number.isInteger(v) || v < 1 || v > 5))
  )
    return "Choose a whole rating from 1 to 5.";
  if (
    e.sleep_hours !== null &&
    (!Number.isFinite(e.sleep_hours) || e.sleep_hours < 0 || e.sleep_hours > 24)
  )
    return "Enter 0 to 24 hours of sleep.";
  if (
    e.bedtime_local !== null &&
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(e.bedtime_local)
  )
    return "Enter a valid local bedtime.";
  if (
    e.confirmed_tags.some((t) => !tags.includes(t)) ||
    new Set(e.confirmed_tags).size !== e.confirmed_tags.length
  )
    return "Check the selected tags.";
  if ((e.journal_text?.length || 0) > 1500)
    return "Keep your reflection within 1,500 characters.";
  if (
    ![...ratings, e.sleep_hours, e.bedtime_local].some((v) => v !== null) &&
    !e.confirmed_tags.length &&
    !e.journal_text?.trim()
  )
    return "Choose at least one value or write a reflection to save.";
  return "";
}
export const fictional =
  "Skipped lab again, slept 3 hours, everyone in my hostel seems fine except me and I don't even know how to explain this to a counselor.";
export const example = (date = localDate()): Entry => ({
  ...blank(date),
  mood: 2,
  energy: 1,
  workload: 5,
  sleep_hours: 3,
  bedtime_local: "02:55",
  confirmed_tags: [
    "Falling Behind",
    "Missed Labs",
    "Disconnected",
    "Poor Sleep",
  ],
  journal_text: fictional,
});
export function fresh(demo: boolean, date = localDate()): Session {
  const entries = demo
    ? days(date).map((d, i): Entry =>
        i === 13
          ? { ...blank(d), mood: 3 }
          : {
              ...blank(d),
              mood: [4, 4, 3, 4, 5, 4, 4, 4, 3, 3, 3, 2, 2][i],
              energy: [4, 4, 3, 4, 5, 4, 4, 4, 3, 3, 3, 2, 2][i],
              sleep_hours: [8, 7.5, 7, 8, 8, 7.5, 8, 7, 6, 6.5, 5.5, 4.5, 4][i],
              bedtime_local: [
                "22:55",
                "23:10",
                "23:30",
                "23:00",
                "22:50",
                "23:05",
                "23:00",
                "23:45",
                "00:20",
                "00:45",
                "01:20",
                "02:10",
                "02:40",
              ][i],
              workload: [2, 3, 2, 2, 2, 3, 2, 3, 4, 4, 4, 5, 5][i],
              confirmed_tags:
                i === 11
                  ? ["Disconnected", "Missed Labs"]
                  : i === 12
                    ? ["Falling Behind", "Poor Sleep"]
                    : i >= 8
                      ? ["Falling Behind"]
                      : i % 3 === 0
                        ? ["Friends"]
                        : ["Small Win"],
            },
      )
    : [];
  return {
    mode: demo ? "demo" : "guest",
    entries,
    name: demo ? "Aarav" : "",
    prefs: noConsent,
    cloudDates: [],
  };
}
export function upsert(entries: Entry[], e: Entry) {
  return [...entries.filter((r) => r.local_date !== e.local_date), e].sort(
    (a, b) => a.local_date.localeCompare(b.local_date),
  );
}
export function radar(
  entries: Entry[],
  end = localDate(),
  metric: Metric = "sleep_hours",
) {
  const times = days(end),
    map = new Map(entries.map((e) => [e.local_date, e]));
  const records = times.map((d) => map.get(d)),
    points = records.map((e) => e?.[metric] ?? null);
  const stats = (vs: (number | null)[]) => {
    const v = vs.filter((x) => x !== null);
    return {
      count: v.length,
      avg: v.length
        ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)
        : "—",
    };
  };
  const last = records.slice(-3),
    low = last.filter(
      (e) =>
        e &&
        e.sleep_hours != null &&
        e.sleep_hours < 5 &&
        e.energy != null &&
        e.energy <= 2,
    ).length;
  const withdrawal = last.filter((e) =>
    e?.confirmed_tags.some((t) => t === "Disconnected" || t === "Withdrawing"),
  ).length;
  const decline = points
    .slice(-4)
    .every((v, i, a) => v !== null && (!i || v < a[i - 1]!));
  return {
    times,
    records,
    points,
    previous: stats(points.slice(0, 7)),
    recent: stats(points.slice(7)),
    low,
    withdrawal,
    match: low === 3 && withdrawal >= 2,
    decline,
  };
}
export const danger = (s: string) =>
  /\b(suicid\w*|kill (?:myself|someone|him|her|them)|end (?:my (?:own )?life|it all)|hurt (?:myself|someone|others)|harm (?:myself|someone|others)|self[ -]?harm\w*|want to die|don'?t want to (?:live|be alive)|(?:not|un)safe|in (?:immediate )?danger|overdos\w*|can'?t (?:keep myself|stay) safe|take my (?:own )?life|cut myself)\b/i.test(
    s.toLowerCase().replaceAll("’", "'").replace(/\s+/g, " "),
  );
export const themeRules = [
  /behind|overwhelm|deadline/i,
  /(skipp|miss).*lab/i,
  /hostel|isola|alone|lonely|disconnect/i,
  /sleep|slept|insomnia/i,
  /exam|test|midterm/i,
  /withdraw|avoid/i,
  /friends?/i,
  /parent|family/i,
  /support|helped/i,
  /proud|small win|managed/i,
];
export const themes = (s: string) =>
  tags.filter((_, i) => themeRules[i].test(s));
export const advice = {
  exam: "Exam pressure can make it hard to start. Pick one topic and try one practice question with your notes open. After ten minutes, take a break and choose whether to continue.",
  sleep:
    "It’s hard when sleep feels out of reach. Try writing down one thing that can wait until tomorrow, dimming the lights and putting your phone out of reach for a few minutes. If poor sleep continues, consider talking with a professional.",
  connection:
    "Feeling disconnected can be lonely. Is there one person you feel comfortable with? You could send a short message like “I’ve been a bit quiet lately. Want to grab tea this week?”",
  work: "A pile of tasks can feel heavy. Write down the next two deadlines, choose the smaller first step and set a ten-minute timer. A tutor may be able to help you prioritise.",
  ground:
    "It can be hard to find a steady moment. Try resting your feet on the floor and naming three things you see and two sounds you hear. Stop whenever you want.",
  general:
    "Thanks for putting that into words. Try naming the part that feels hardest right now. You could take a short pause or ask someone you trust for a few minutes to talk. A counselor can help you explore it further.",
};
export function topic(s: string): keyof typeof advice {
  if (/exam|revision|study|test/i.test(s)) return "exam";
  if (/sleep|bedtime|tired|insomnia/i.test(s)) return "sleep";
  if (/disconnect|lonely|alone|friend|isolat|family/i.test(s))
    return "connection";
  if (/work|deadline|task|lab|behind/i.test(s)) return "work";
  if (/panic|overwhelm|stress|anxi|ground/i.test(s)) return "ground";
  return "general";
}
export const professional = "9648134813";
export const dial = (n: string, approved = false) =>
  approved && /^\+[1-9]\d{7,14}$/.test(n) ? "tel:" + n : undefined;
export type Resource = {
  phone?: string;
  professionalApproved?: boolean;
  description?: string;
  announcement?: string;
  media?: "dew" | "dusk" | "both";
};
export const stopMedia = () =>
  document.querySelectorAll<HTMLMediaElement>("video,audio").forEach((m) => {
    m.pause();
    m.currentTime = 0;
  });
