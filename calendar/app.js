import { supabaseUrl, supabasePublishableKey } from "./config.js";

const el = id => document.getElementById(id);
const loginForm = el("login-form");
const eventForm = el("event-form");
const dialog = el("event-dialog");
const dates = el("dates");
const fullDate = new Intl.DateTimeFormat("zh-CN", { dateStyle: "full" });
const monthLabel = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long" });
const dayLabel = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric" });
const weekdayLabel = new Intl.DateTimeFormat("zh-CN", { weekday: "long" });
const columns = "id,event_date,title,notes,important";

const demo = !supabaseUrl && !supabasePublishableKey;
const today = new Date();
let month = makeDate(today.getFullYear(), today.getMonth(), 1);
let selected = dateKey(today);
let events = [];
let client;
let user;
let loadVersion = 0;
let editing;
let busy = false;

function makeDate(year, month, day) {
  const date = new Date(0);
  date.setHours(12, 0, 0, 0);
  date.setFullYear(year, month, day);
  return date;
}

function dateKey(date) {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function fromKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return makeDate(year, month - 1, day);
}

function visibleDates() {
  const offset = (month.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, index) =>
    makeDate(month.getFullYear(), month.getMonth(), index - offset + 1)
  );
}

function report(message) {
  el("status").textContent = message;
  el("reload-events").hidden = !user;
}

function textElement(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

function render() {
  const focusedDate = dates.contains(document.activeElement) && document.activeElement.dataset.date;
  const byDate = new Map();
  for (const event of events) {
    if (!byDate.has(event.event_date)) byDate.set(event.event_date, []);
    byDate.get(event.event_date).push(event);
  }

  el("today-label").textContent = fullDate.format(new Date());
  el("month-title").textContent = monthLabel.format(month);
  el("prev-month").disabled = dateKey(month) === "0001-01-01";
  el("next-month").disabled = dateKey(month) === "9999-12-01";
  const todayKey = dateKey(new Date());
  dates.replaceChildren(...visibleDates().map(date => {
    const key = dateKey(date);
    const items = byDate.get(key) ?? [];
    const button = document.createElement("button");
    button.type = "button";
    button.className = date.getMonth() === month.getMonth() ? "day" : "day outside";
    button.dataset.date = key;
    button.tabIndex = key === selected ? 0 : -1;
    button.disabled = date.getFullYear() < 1 || date.getFullYear() > 9999;
    button.setAttribute("aria-label", `${fullDate.format(date)}，${items.length} 个事件`);
    button.setAttribute("aria-pressed", String(key === selected));
    if (key === todayKey) button.setAttribute("aria-current", "date");
    button.append(textElement("span", date.getDate(), "day-number"));
    const event = items.find(item => item.important) ?? items[0];
    if (event) button.append(textElement("span", event.title, event.important ? "day-tag important" : "day-tag"));
    if (items.length > 1) button.append(textElement("span", `+${items.length - 1}`, "day-more"));
    return button;
  }));
  if (focusedDate) dates.querySelector(".day[aria-pressed=true]")?.focus({ preventScroll: true });

  const day = fromKey(selected);
  el("agenda-title").textContent = dayLabel.format(day);
  el("agenda-weekday").textContent = weekdayLabel.format(day);
  const agenda = el("agenda-body");
  const items = byDate.get(selected) ?? [];
  agenda.replaceChildren(...items.map(event => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "event-card";
    button.setAttribute("aria-label", `编辑 ${event.title}`);
    const dot = textElement("span", "", event.important ? "dot important" : "dot");
    dot.setAttribute("aria-hidden", "true");
    const detail = document.createElement("span");
    detail.append(textElement("strong", event.title));
    if (event.notes) detail.append(textElement("small", event.notes));
    button.append(dot, detail, textElement("span", "编辑", "edit"));
    button.addEventListener("click", () => openEditor(event));
    return button;
  }));
  if (!items.length) agenda.append(textElement("p", "这一天还没有事件", "empty"));
}

async function loadEvents(message) {
  if (!user) return;
  const version = ++loadVersion;
  const account = user.id;
  const range = visibleDates().filter(date => date.getFullYear() >= 1 && date.getFullYear() <= 9999);
  const first = dateKey(range[0]);
  const last = dateKey(range.at(-1));
  report(message ?? "正在读取云端事件…");
  try {
    const rows = [];
    const size = 500;
    for (let offset = 0; ; offset += size) {
      const { data, error } = await client.from("calendar_events").select(columns)
        .eq("user_id", account).gte("event_date", first).lte("event_date", last)
        .order("event_date").order("id").range(offset, offset + size - 1);
      if (version !== loadVersion) return;
      if (error) throw error;
      rows.push(...data);
      if (data.length < size) break;
    }
    events = rows;
    render();
    report(message ?? "已读取云端事件");
  } catch {
    if (version === loadVersion) {
      report(message ? `${message}，刷新列表失败，请重试。` : "暂时无法读取云端事件，请重试。");
    }
  }
}

function selectDate(date, message) {
  const nextMonth = makeDate(date.getFullYear(), date.getMonth(), 1);
  const changedMonth = nextMonth.getTime() !== month.getTime();
  month = nextMonth;
  selected = dateKey(date);
  render();
  if (changedMonth || message) void loadEvents(message);
}

function moveMonth(offset) {
  selectDate(makeDate(month.getFullYear(), month.getMonth() + offset, 1));
}

function openEditor(event) {
  editing = event ?? { id: crypto.randomUUID(), event_date: selected, title: "", notes: "", important: false };
  eventForm.elements.title.value = editing.title;
  eventForm.elements.event_date.value = editing.event_date;
  eventForm.elements.notes.value = editing.notes;
  eventForm.elements.important.checked = editing.important;
  el("event-error").textContent = "";
  el("event-dialog-title").textContent = event ? "编辑事件" : "新建事件";
  el("delete-event").hidden = !event;
  dialog.showModal();
}

async function writeEvent(remove = false) {
  if (busy || (!demo && !user)) return;
  const { id } = editing;
  const payload = {
    title: eventForm.elements.title.value.trim(),
    event_date: eventForm.elements.event_date.value,
    notes: eventForm.elements.notes.value.trim(),
    important: eventForm.elements.important.checked
  };
  if (!remove && !payload.title) {
    el("event-error").textContent = "请输入事件名称。";
    eventForm.elements.title.focus();
    return;
  }

  busy = true;
  const account = user?.id;
  const buttons = eventForm.querySelectorAll("button");
  buttons.forEach(button => { button.disabled = true; });
  el("event-error").textContent = "";
  try {
    let saved = { id, ...payload };
    if (!demo) {
      const table = client.from("calendar_events");
      let request;
      if (remove) {
        request = table.delete().eq("id", id).eq("user_id", account).select("id").maybeSingle();
      } else if (el("delete-event").hidden) {
        // Reuse the draft ID on retry in case the first write reached the server.
        request = table.upsert(saved).select(columns).single();
      } else {
        request = table.update(payload).eq("id", id).eq("user_id", account).select(columns).single();
      }
      const { data, error } = await request;
      if (error) throw error;
      if (user?.id !== account) return;
      ++loadVersion;
      if (!remove) saved = data;
    }
    events = events.filter(event => event.id !== id);
    if (!remove) events.push(saved);
    dialog.close();
    const message = remove ? "已从云端删除" : "已保存到云端";
    if (remove) {
      render();
      void loadEvents(message);
    } else {
      selectDate(fromKey(saved.event_date), message);
    }
    if (demo) report(remove ? "演示事件已删除" : "演示事件已更新");
    dates.querySelector(".day[aria-pressed=true]")?.focus({ preventScroll: true });
  } catch {
    if (user?.id === account) {
      el("event-error").textContent = remove ? "暂时无法删除，请重试。" : "暂时无法保存，内容已保留，请重试。";
    }
  } finally {
    busy = false;
    buttons.forEach(button => { button.disabled = false; });
  }
}

function applySession(session) {
  const next = session?.user;
  const changed = next?.id !== user?.id;
  user = next;
  el("workspace").hidden = !user;
  el("login").hidden = !!user;
  el("sign-out").hidden = !user;
  el("account-name").hidden = !user;
  el("account-name").textContent = user?.email ?? "";
  if (changed) {
    ++loadVersion;
    events = [];
    if (dialog.open) dialog.close();
    const date = new Date();
    month = makeDate(date.getFullYear(), date.getMonth(), 1);
    selected = dateKey(date);
    render();
  }
  if (!user) report("");
  if (user && changed) void loadEvents();
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  el("login-error").textContent = "";
  try {
    const { error } = await client.auth.signInWithPassword({
      email: loginForm.elements.email.value.trim(),
      password: loginForm.elements.password.value
    });
    if (error) throw error;
    loginForm.reset();
  } catch {
    el("login-error").textContent = "登录失败，请检查邮箱、密码和网络连接。";
  } finally {
    button.disabled = false;
  }
});

el("sign-out").addEventListener("click", async () => {
  const button = el("sign-out");
  button.disabled = true;
  try {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) throw error;
  } catch {
    report("暂时无法退出，请重试。");
  } finally {
    button.disabled = false;
  }
});

dates.addEventListener("click", event => {
  const day = event.target.closest("button[data-date]");
  if (day) selectDate(fromKey(day.dataset.date));
});
dates.addEventListener("keydown", event => {
  const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  if (!Object.hasOwn(offsets, event.key)) return;
  event.preventDefault();
  const date = fromKey(selected);
  date.setDate(date.getDate() + offsets[event.key]);
  if (date.getFullYear() >= 1 && date.getFullYear() <= 9999) selectDate(date);
});
el("prev-month").addEventListener("click", () => moveMonth(-1));
el("next-month").addEventListener("click", () => moveMonth(1));
el("go-today").addEventListener("click", () => selectDate(new Date()));
el("reload-events").addEventListener("click", () => void loadEvents());
el("add-event").addEventListener("click", () => openEditor());
el("close-dialog").addEventListener("click", () => dialog.close());
el("delete-event").addEventListener("click", () => {
  if (window.confirm("确认删除这个事件？")) void writeEvent(true);
});
dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
eventForm.addEventListener("submit", event => {
  event.preventDefault();
  void writeEvent();
});
window.addEventListener("focus", () => { if (!dialog.open) void loadEvents(); });

async function initialize() {
  if (demo) {
    const nextDay = makeDate(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    events = [
      { id: "demo-1", event_date: selected, title: "整理本周计划", notes: "花十分钟列出本周最重要的三件事。", important: true },
      { id: "demo-2", event_date: selected, title: "散步半小时", notes: "", important: false },
      { id: "demo-3", event_date: dateKey(nextDay), title: "给家里打电话", notes: "", important: false }
    ];
    el("workspace").hidden = false;
    el("preview-note").hidden = false;
    render();
    report("");
    return;
  }

  try {
    if (new URL(supabaseUrl).protocol !== "https:" || !supabasePublishableKey.startsWith("sb_publishable_")) {
      throw new Error("Invalid public configuration");
    }
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js";
    script.integrity = "sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p";
    script.crossOrigin = "anonymous";
    await new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    client = window.supabase.createClient(supabaseUrl, supabasePublishableKey);
    client.auth.onAuthStateChange((_event, session) => {
      // Run outside the auth callback because Data API requests may await the auth lock.
      setTimeout(() => applySession(session), 0);
    });
  } catch {
    report("无法连接日历服务，请检查项目配置和网络连接。");
  }
}

void initialize();
