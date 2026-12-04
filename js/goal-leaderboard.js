(() => {
  "use strict";

  const ENDPOINT = "https://asia-east1-sealine-website.cloudfunctions.net/public115GoalLeaderboard";
  const refreshMs = 30000;
  const groups = [
    {key:"U6", label:"U6"},
    {key:"U8", label:"U8"},
    {key:"U10", label:"U10"},
    {key:"U12", label:"U12"},
    {key:"U15", label:"U15"},
    {key:"adult", label:"成人組", optional:true}
  ];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.getElementById("leaderboard-groups");
  const status = document.getElementById("leaderboard-status");
  const updated = document.getElementById("leaderboard-updated");
  let previousGoals = new Map();
  let loading = false;

  if (!root || !status || !updated) return;

  function cleanText(value, maxLength) {
    if (typeof value !== "string" && typeof value !== "number") return "";
    return String(value).replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, maxLength);
  }

  function cleanGoals(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return null;
    return Math.max(0, Math.min(999, Math.trunc(number)));
  }

  function sanitizePayload(payload) {
    if (!payload || typeof payload !== "object" || !payload.groups || typeof payload.groups !== "object") throw new Error("invalid response");
    const byGroup = new Map(groups.map(group => [group.key, []]));
    groups.forEach(group => {
      const sourceRows = Array.isArray(payload.groups[group.key]) ? payload.groups[group.key] : [];
      sourceRows.forEach((raw, sourceIndex) => {
        if (!raw || typeof raw !== "object") return;
        const playerName = cleanText(raw.playerName, 80);
        const teamName = cleanText(raw.teamName, 100);
        const jerseyNumber = cleanText(raw.jerseyNumber, 12);
        const goals = cleanGoals(raw.goals);
        if (!playerName || !teamName || goals === null) return;
        byGroup.get(group.key).push({playerName, teamName, jerseyNumber, goals, sourceIndex});
      });
    });
    byGroup.forEach(rows => rows.sort((a,b) => b.goals - a.goals || a.sourceIndex - b.sourceIndex).splice(5));
    const updatedAt = typeof payload.updatedAt === "string" && Number.isFinite(Date.parse(payload.updatedAt))
      ? new Date(payload.updatedAt)
      : null;
    return {byGroup, updatedAt};
  }

  function rowKey(row) {
    return `${row.playerName}\u0001${row.teamName}\u0001${row.jerseyNumber}`;
  }

  function makeText(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value;
    return node;
  }

  function animateGoals(node, from, to) {
    if (reducedMotion || from === undefined || from === to) {
      node.textContent = String(to);
      return;
    }
    const started = performance.now();
    const duration = 520;
    const direction = to >= from ? 1 : -1;
    function frame(now) {
      const progress = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = from + (to - from) * eased;
      node.textContent = String(direction > 0 ? Math.floor(value + .001) : Math.ceil(value - .001));
      if (progress < 1) requestAnimationFrame(frame);
      else node.textContent = String(to);
    }
    requestAnimationFrame(frame);
  }

  function render(byGroup, emptyText = "目前尚無進球紀錄") {
    const oldPositions = new Map();
    root.querySelectorAll(".leaderboard-row").forEach(row => {
      if (row.__leaderboardKey) oldPositions.set(row.__leaderboardKey, row.getBoundingClientRect());
    });

    const fragment = document.createDocumentFragment();
    const nextGoals = new Map();

    groups.forEach(group => {
      const rows = byGroup.get(group.key) || [];
      if (group.optional && rows.length === 0) return;

      const card = document.createElement("article");
      card.className = "leaderboard-card";
      card.setAttribute("aria-labelledby", `leaderboard-${group.key}`);

      const header = document.createElement("header");
      header.className = "leaderboard-card__header";
      const heading = makeText("h2", "", group.label);
      heading.id = `leaderboard-${group.key}`;
      header.append(heading, makeText("span", "", "TOP 5 · GOAL LEADERS"));
      card.append(header);

      if (!rows.length) {
        card.append(makeText("div", "leaderboard-empty", emptyText));
        fragment.append(card);
        return;
      }

      const list = document.createElement("ol");
      list.className = "leaderboard-list";
      rows.forEach((row, index) => {
        const key = rowKey(row);
        const item = document.createElement("li");
        item.className = "leaderboard-row";
        item.__leaderboardKey = key;
        const rank = makeText("span", "leaderboard-rank", String(index + 1));
        rank.setAttribute("aria-label", `第 ${index + 1} 名`);

        const player = document.createElement("div");
        player.className = "leaderboard-player";
        const nameLine = document.createElement("div");
        nameLine.className = "leaderboard-player__name";
        nameLine.append(makeText("strong", "", row.playerName));
        if (row.jerseyNumber) nameLine.append(makeText("span", "leaderboard-jersey", `#${row.jerseyNumber}`));
        player.append(nameLine, makeText("span", "leaderboard-team", row.teamName));

        const goals = document.createElement("div");
        goals.className = "leaderboard-goals";
        const goalNumber = makeText("strong", "", String(row.goals));
        goals.append(goalNumber, makeText("span", "", "GOALS"));
        item.append(rank, player, goals);
        list.append(item);

        animateGoals(goalNumber, previousGoals.has(key) ? previousGoals.get(key) : 0, row.goals);
        nextGoals.set(key, row.goals);
      });
      card.append(list);
      fragment.append(card);
    });

    root.replaceChildren(fragment);
    previousGoals = nextGoals;

    requestAnimationFrame(() => {
      root.querySelectorAll(".leaderboard-row").forEach((row, index) => {
        const old = oldPositions.get(row.__leaderboardKey);
        if (!old || reducedMotion) {
          if (!old) {
            row.classList.add("is-entering");
            row.style.animationDelay = `${Math.min(index,4) * 45}ms`;
          }
          return;
        }
        const current = row.getBoundingClientRect();
        const deltaY = old.top - current.top;
        if (Math.abs(deltaY) < 1) return;
        row.animate([
          {transform:`translateY(${deltaY}px)`},
          {transform:"translateY(0)"}
        ], {duration:520, easing:"cubic-bezier(.22,.8,.26,1)"});
      });
    });
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    status.textContent = previousGoals.size ? "更新中…" : "正在取得最新資料…";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(ENDPOINT, {
        method:"GET",
        mode:"cors",
        cache:"no-store",
        credentials:"omit",
        headers:{Accept:"application/json"},
        signal:controller.signal
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = sanitizePayload(await response.json());
      render(data.byGroup);
      status.textContent = "已同步最新進球紀錄";
      updated.textContent = data.updatedAt
        ? `資料更新 ${new Intl.DateTimeFormat("zh-TW", {month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", second:"2-digit", hour12:false, timeZone:"Asia/Taipei"}).format(data.updatedAt)}`
        : "資料已同步";
    } catch (_) {
      status.textContent = "即時資料暫時無法取得，將自動重試";
      if (!previousGoals.size) {
        const emptyGroups = new Map(groups.map(group => [group.key, []]));
        render(emptyGroups, "等待即時資料");
      }
    } finally {
      clearTimeout(timeout);
      loading = false;
    }
  }

  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, refreshMs);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
})();
