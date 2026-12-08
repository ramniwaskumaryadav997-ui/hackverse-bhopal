const STORAGE = { complaints: "campussathi.complaints", activity: "campussathi.activity", activityCount: "campussathi.activityCount", chat: "campussathi.chat", theme: "campussathi.theme" };
const pages = { dashboard: "Overview", study: "Study assistant", complaints: "Campus complaints", notes: "Smart notes", career: "Career guide" };
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const read = (key, fallback) => {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
};
let toastTimer;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function showToast(message, isError = false) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3600);
}

async function api(path, body) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

function logActivity(type, title) {
  const items = read(STORAGE.activity, []);
  items.unshift({ id: crypto.randomUUID(), type, title, createdAt: new Date().toISOString() });
  localStorage.setItem(STORAGE.activity, JSON.stringify(items.slice(0, 30)));
  const previousCount = Number(localStorage.getItem(STORAGE.activityCount));
  localStorage.setItem(STORAGE.activityCount, String((Number.isSafeInteger(previousCount) && previousCount >= 0 ? previousCount : items.length - 1) + 1));
  renderDashboard();
}

function timeAgo(value) {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  return new Date(value).toLocaleDateString();
}

function renderDashboard() {
  const complaints = read(STORAGE.complaints, []);
  const activity = read(STORAGE.activity, []);
  $("#stat-total").textContent = complaints.length;
  $("#stat-pending").textContent = complaints.filter((item) => item.status !== "Resolved").length;
  $("#stat-resolved").textContent = complaints.filter((item) => item.status === "Resolved").length;
  const activityCount = Number(localStorage.getItem(STORAGE.activityCount));
  $("#stat-activity").textContent = Number.isSafeInteger(activityCount) && activityCount >= 0 ? activityCount : activity.length;
  const icons = { chat: "✳", complaint: "⌁", notes: "▤", career: "⌖" };
  $("#activity-list").innerHTML = activity.length
    ? activity.slice(0, 3).map((item) => `<div class="activity-row"><span class="activity-bullet">${icons[item.type] || "✳"}</span><div><strong>${escapeHtml(item.title)}</strong><small>${timeAgo(item.createdAt)}</small></div></div>`).join("")
    : '<div class="activity-empty">Your CampusSathi moments will show up here.</div>';
}

function renderComplaints() {
  const complaints = read(STORAGE.complaints, []);
  $("#complaint-count").textContent = `${complaints.length} ${complaints.length === 1 ? "report" : "reports"}`;
  $("#complaint-list").innerHTML = complaints.length
    ? complaints.map((item) => {
      const requestedPriority = String(item.priority || "Medium").toLowerCase();
      const priority = ["low", "medium", "high"].includes(requestedPriority) ? requestedPriority : "medium";
      return `<article class="complaint-row"><span class="complaint-symbol">⌁</span><div class="complaint-details"><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.summary || item.description)}</p><div class="complaint-meta"><span class="badge">${escapeHtml(item.category)}</span><span class="badge priority-${priority}">${escapeHtml(item.priority)} priority</span><span class="badge">${escapeHtml(item.status)}</span></div>${item.suggestedSolution ? `<div class="complaint-solution">Suggested next step: ${escapeHtml(item.suggestedSolution)}</div>` : ""}</div>${item.status !== "Resolved" ? `<button class="resolve-button" data-resolve="${escapeHtml(item.id)}">Mark fixed</button>` : ""}</article>`;
    }).join("")
    : '<div class="complaint-empty">No reports yet. Your first one can help make campus better.</div>';
}

function showPage(name) {
  if (!pages[name]) return;
  $$(".page").forEach((page) => page.classList.toggle("active", page.id === `page-${name}`));
  $$(".nav-item[data-page]").forEach((item) => item.classList.toggle("active", item.dataset.page === name));
  $("#page-title").textContent = pages[name];
  $("#sidebar").classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setLoading(button, loading, label) {
  button.disabled = loading;
  if (loading) {
    button.dataset.original = button.innerHTML;
    const accessibleLabel = button.getAttribute("aria-label");
    if (accessibleLabel) button.dataset.originalAriaLabel = accessibleLabel;
    button.setAttribute("aria-busy", "true");
    if (button.classList.contains("send-button")) {
      button.setAttribute("aria-label", label);
      button.innerHTML = '<span class="loading-dots" aria-hidden="true"><i></i><i></i><i></i></span>';
    } else {
      button.innerHTML = `${label} <span class="loading-dots" aria-hidden="true"><i></i><i></i><i></i></span>`;
    }
  } else if (button.dataset.original) {
    button.innerHTML = button.dataset.original;
    button.removeAttribute("aria-busy");
    if (button.dataset.originalAriaLabel) {
      button.setAttribute("aria-label", button.dataset.originalAriaLabel);
      delete button.dataset.originalAriaLabel;
    }
    delete button.dataset.original;
  }
}

function renderChat(messages = read(STORAGE.chat, []), pending = false) {
  const container = $("#chat-messages");
  container.innerHTML = messages.map((message) =>
    `<div class="chat-bubble ${message.role === "user" ? "user" : "assistant"}${message.error ? " error" : ""}">${escapeHtml(message.text)}</div>`
  ).join("") + (pending ? '<div class="chat-bubble assistant chat-pending" role="status">Thinking<span class="loading-dots" aria-hidden="true"><i></i><i></i><i></i></span></div>' : "");
  container.scrollTop = container.scrollHeight;
  $("#chat-suggestions").hidden = messages.length > 0;
}

$$("[data-page]").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.page)));
$$("[data-go]").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.go)));
$("#menu-toggle").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
document.addEventListener("click", (event) => {
  if (window.innerWidth <= 850 && !event.target.closest("#sidebar") && !event.target.closest("#menu-toggle")) {
    $("#sidebar").classList.remove("open");
  }
});

const preferredTheme = localStorage.getItem(STORAGE.theme) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
document.documentElement.dataset.theme = preferredTheme;
$("#theme-toggle").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(STORAGE.theme, theme);
});
$("#today-label").textContent = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(new Date());

$("#chat-suggestions").addEventListener("click", (event) => {
  const suggestion = event.target.closest("button");
  if (!suggestion) return;
  $("#chat-input").value = suggestion.textContent;
  $("#chat-form").requestSubmit();
});

$("#chat-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $("#chat-input");
  const message = input.value.trim();
  if (!message) return;
  const button = $(".send-button");
  input.disabled = true;
  const history = read(STORAGE.chat, []);
  history.push({ role: "user", text: message });
  localStorage.setItem(STORAGE.chat, JSON.stringify(history.slice(-20)));
  input.value = "";
  renderChat(read(STORAGE.chat, []), true);
  setLoading(button, true, "Thinking");
  try {
    const { reply } = await api("/api/chat", {
      message,
      language: $("#chat-language").value,
      history: history.slice(-9, -1).map((item) => ({ role: item.role === "assistant" ? "model" : "user", text: item.text }))
    });
    const updated = read(STORAGE.chat, []);
    updated.push({ role: "assistant", text: reply });
    localStorage.setItem(STORAGE.chat, JSON.stringify(updated.slice(-20)));
    logActivity("chat", `Asked your study buddy: ${message.slice(0, 48)}`);
    renderChat();
  } catch (error) {
    const updated = read(STORAGE.chat, []);
    const lastMessage = updated[updated.length - 1];
    if (lastMessage?.role === "user" && lastMessage.text === message) updated.pop();
    localStorage.setItem(STORAGE.chat, JSON.stringify(updated));
    input.value = message;
    renderChat([...updated, { role: "assistant", text: error.message, error: true }]);
  } finally {
    setLoading(button, false);
    input.disabled = false;
    input.focus();
  }
});

$("#complaint-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("#complaint-submit");
  const title = $("#complaint-title").value.trim();
  const description = $("#complaint-description").value.trim();
  if (!title || !description) return;
  setLoading(button, true, "AI is reviewing");
  try {
    const analysis = await api("/api/complaints/analyze", {
      title,
      description,
      category: $("#complaint-category").value
    });
    const complaints = read(STORAGE.complaints, []);
    complaints.unshift({
      id: crypto.randomUUID(),
      title,
      description,
      ...analysis,
      status: "Pending",
      createdAt: new Date().toISOString()
    });
    localStorage.setItem(STORAGE.complaints, JSON.stringify(complaints));
    event.target.reset();
    renderComplaints();
    renderDashboard();
    logActivity("complaint", `Reported: ${title.slice(0, 48)}`);
    showToast("Your report is ready. Thanks for helping your campus!");
  } catch (error) {
    showToast(error.message, true);
  } finally {
    setLoading(button, false);
  }
});

$("#complaint-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-resolve]");
  if (!button) return;
  const complaints = read(STORAGE.complaints, []);
  const complaint = complaints.find((item) => item.id === button.dataset.resolve);
  if (!complaint) return;
  complaint.status = "Resolved";
  localStorage.setItem(STORAGE.complaints, JSON.stringify(complaints));
  renderComplaints();
  renderDashboard();
  showToast("Marked as fixed. Nice work!");
});

$("#notes-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("#notes-submit");
  const subject = $("#notes-subject").value.trim();
  const topic = $("#notes-topic").value.trim();
  if (!subject || !topic) return;
  setLoading(button, true, "Making your notes");
  try {
    const result = await api("/api/notes", { subject, topic, level: $("#notes-level").value });
    $("#notes-result").className = "panel result-panel generated-notes";
    $("#notes-result").innerHTML = `<span class="result-label">YOUR STUDY NOTES</span><h2 class="result-title">${escapeHtml(result.title)}</h2><div class="notes-body">${escapeHtml(result.notes)}</div><h3>Questions to check your understanding</h3><ol>${result.questions.map((question) => `<li>${escapeHtml(question)}</li>`).join("")}</ol>`;
    logActivity("notes", `Created study notes: ${subject} — ${topic}`.slice(0, 48));
    showToast("Your notes are ready. Happy studying!");
  } catch (error) {
    showToast(error.message, true);
  } finally {
    setLoading(button, false);
  }
});

$("#career-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("#career-submit");
  const interests = $("#career-interests").value.trim();
  const skills = $("#career-skills").value.trim();
  if (!interests || !skills) return;
  setLoading(button, true, "Finding your next steps");
  try {
    const result = await api("/api/career", { interests, skills, goals: $("#career-goals").value.trim() });
    $("#career-result").className = "panel result-panel career-result";
    $("#career-result").innerHTML = `<span class="result-label">YOUR PERSONALIZED MAP</span><p class="result-intro">${escapeHtml(result.introduction)}</p><h3>Paths worth exploring</h3>${result.paths.map((path) => `<article class="path-card"><strong>${escapeHtml(path.title)}</strong><p>${escapeHtml(path.fit)}</p><p><b>First step:</b> ${escapeHtml(path.firstStep)}</p></article>`).join("")}<h3>A learning roadmap</h3>${result.roadmap.map((stage) => `<div class="roadmap-stage"><strong>${escapeHtml(stage.stage)}</strong><ul>${stage.actions.map((action) => `<li>${escapeHtml(action)}</li>`).join("")}</ul></div>`).join("")}`;
    logActivity("career", "Explored personalized career paths");
    showToast("Your next steps are ready. You’ve got this!");
  } catch (error) {
    showToast(error.message, true);
  } finally {
    setLoading(button, false);
  }
});

function renderInitialChat() {
  const messages = read(STORAGE.chat, []);
  if (!messages.length) {
    $("#chat-messages").innerHTML = '<div class="chat-bubble assistant">Hey there! I’m your CampusSathi study buddy. What are you curious about today?</div>';
  } else {
    renderChat();
  }
}

renderDashboard();
renderComplaints();
renderInitialChat();
