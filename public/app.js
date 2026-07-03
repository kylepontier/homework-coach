// app.js — the UI layer (runs in the browser).
//
// V2 flow: the student fills in the problem + grade + subject and clicks Submit.
// That fires ONE request to our local /api/coach endpoint, which returns
// { greeting, hint, stuck, method }. We drop the greeting in the header and load
// all three tabs at once, so switching tabs afterward is instant.
//
// As always, the UI never sees the API key and never decides how strict the
// coaching is — that all lives on the server.

const problemEl = document.getElementById("problem");
const gradeEl = document.getElementById("grade");
const subjectEl = document.getElementById("subject");

const submitBtn = document.getElementById("submitBtn");
const resetBtn = document.getElementById("resetBtn");

const coachingEl = document.getElementById("coaching");
const greetingEl = document.getElementById("greeting");
const statusEl = document.getElementById("status");

const panels = {
  hint: document.getElementById("panel-hint"),
  stuck: document.getElementById("panel-stuck"),
  method: document.getElementById("panel-method"),
};
const tabButtons = document.querySelectorAll(".tab");

// --- Events ----------------------------------------------------------------

submitBtn.addEventListener("click", submitProblem);

// Tab switching is purely local — the content is already loaded.
tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => activateTab(btn.dataset.tab));
});

resetBtn.addEventListener("click", () => {
  coachingEl.classList.add("hidden");
  clearStatus();
  problemEl.value = "";
  problemEl.focus();
});

// --- Main action -----------------------------------------------------------

async function submitProblem() {
  const problem = problemEl.value.trim();
  if (!problem) {
    showError("Please type or paste a homework problem first.");
    problemEl.focus();
    return;
  }

  setBusy(true);
  showLoading("Coach is reviewing your problem…");

  try {
    const res = await fetch("/api/coach", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        problem,
        grade: gradeEl.value,
        subject: subjectEl.value,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      showError(data.error || "Could not get coaching right now.");
      return;
    }

    // Fill the module, then reveal it.
    greetingEl.textContent = data.greeting || "";
    panels.hint.textContent = data.hint || "";
    panels.stuck.textContent = data.stuck || "";
    panels.method.textContent = data.method || "";

    clearStatus();
    activateTab("hint"); // always start on the first hint
    coachingEl.classList.remove("hidden");
    coachingEl.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch {
    showError("Could not reach the server. Is it running?");
  } finally {
    setBusy(false);
  }
}

// --- Tabs ------------------------------------------------------------------

function activateTab(name) {
  tabButtons.forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.tab === name);
  });
  for (const [key, panel] of Object.entries(panels)) {
    panel.classList.toggle("is-active", key === name);
  }
}

// --- Status helpers --------------------------------------------------------

function setBusy(busy) {
  submitBtn.disabled = busy;
  submitBtn.textContent = busy ? "Coaching…" : "Submit";
}

function showLoading(message) {
  statusEl.className = "status loading";
  statusEl.textContent = message;
}

function showError(message) {
  statusEl.className = "status error";
  statusEl.textContent = message;
}

function clearStatus() {
  statusEl.className = "status";
  statusEl.textContent = "";
}

// --- Theme toggle (Fluent light/dark) --------------------------------------
// Purely presentational — none of the coaching logic above depends on this.
// The pre-paint script in <head> already set data-theme; here we sync the
// toggle, handle clicks, and keep following the OS until a manual choice.

const themeToggle = document.getElementById("themeToggle");
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)");

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  // Show the icon for the mode you'd switch TO.
  themeToggle.textContent = theme === "dark" ? "☀️" : "🌙";
  themeToggle.setAttribute(
    "aria-label",
    theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
  );
}

// Match the toggle to whatever the pre-paint script chose.
applyTheme(currentTheme());

themeToggle.addEventListener("click", () => {
  const next = currentTheme() === "dark" ? "light" : "dark";
  localStorage.setItem("theme", next); // a manual choice, remembered
  applyTheme(next);
});

// Follow OS theme changes live — but only until the user picks a theme manually.
prefersDark.addEventListener("change", (event) => {
  if (!localStorage.getItem("theme")) {
    applyTheme(event.matches ? "dark" : "light");
  }
});
