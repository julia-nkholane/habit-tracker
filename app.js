/* Daybook keeps habits and check-ins in the browser. */
const STORAGE_KEY = "daybook-habits-v1";
const DAY_MS = 24 * 60 * 60 * 1000;

const $ = (selector, root = document) => root.querySelector(selector);

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateFromKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function shiftDate(date, days) {
  const shifted = new Date(date);
  shifted.setDate(shifted.getDate() + days);
  return shifted;
}

function escapeHTML(value) {
  return String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );
}

function makeSeedData() {
  const today = new Date();
  const keyAtOffset = (offset) => localDateKey(shiftDate(today, offset));

  return {
    version: 2,
    habits: [
      {
        id: "stretch",
        name: "Stretch for five minutes",
        note: "A little space to reset",
        doneDates: [-4, -3, -2, -1, 0].map(keyAtOffset),
      },
      {
        id: "walk",
        name: "Get outside for a walk",
        note: "Fresh air, no rush",
        doneDates: [-4, -3, -1, 0].map(keyAtOffset),
      },
      {
        id: "drink-water",
        name: "Drink water",
        note: "A refreshing pause",
        doneDates: [],
      },
      {
        id: "read-book",
        name: "Read a book",
        note: "A quiet moment for a good story",
        doneDates: [],
      },
      {
        id: "healthy-snack",
        name: "Have a healthy snack",
        note: "A little something nourishing",
        doneDates: [],
      },
    ],
  };
}

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const data = JSON.parse(saved);

      if (data && data.version === 2 && Array.isArray(data.habits)) {
        return data;
      }

      if (data && data.version === 1 && Array.isArray(data.habits)) {
        data.habits = data.habits.filter(
          (habit) => habit.name.trim().toLowerCase() !== "read a few pages",
        );

        const newHabits = [
          {
            id: "drink-water",
            name: "Drink water",
            note: "A refreshing pause",
            doneDates: [],
          },
          {
            id: "read-book",
            name: "Read a book",
            note: "A quiet moment for a good story",
            doneDates: [],
          },
          {
            id: "healthy-snack",
            name: "Have a healthy snack",
            note: "A little something nourishing",
            doneDates: [],
          },
        ];

        newHabits.forEach((newHabit) => {
          if (!data.habits.some((habit) => habit.id === newHabit.id)) {
            data.habits.push(newHabit);
          }
        });

        data.version = 2;
        return data;
      }
    }
  } catch (error) {
    // The project still works for this session if storage is unavailable.
  }

  return makeSeedData();
}

let data = loadData();
let selectedDate = new Date();
selectedDate.setHours(12, 0, 0, 0);
let toastTimer;
let undoAction = null;

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    $("#saved-status").textContent = "Saved on this device";
  } catch (error) {
    $("#saved-status").textContent = "Saved for this session";
  }
}

function selectedKey() {
  return localDateKey(selectedDate);
}

function isDone(habit, key) {
  return habit.doneDates.includes(key);
}

function currentStreak(habit) {
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  let cursor = localDateKey(today);
  if (!isDone(habit, cursor)) {
    cursor = localDateKey(shiftDate(today, -1));
    if (!isDone(habit, cursor)) return 0;
  }

  let streak = 0;
  while (isDone(habit, cursor)) {
    streak += 1;
    cursor = localDateKey(shiftDate(dateFromKey(cursor), -1));
  }
  return streak;
}

function formatLongDate(date) {
  return date.toLocaleDateString("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function formatShortDate(date) {
  return date.toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  });
}

function formatWeekday(date) {
  return date.toLocaleDateString("en", { weekday: "short" });
}

function escapeForAttribute(value) {
  return escapeHTML(value);
}

function renderDate() {
  const todayKey = localDateKey(new Date());
  const chosenKey = selectedKey();
  const isToday = chosenKey === todayKey;

  $("#selected-date").textContent = isToday
    ? "Today"
    : selectedDate.toLocaleDateString("en", { weekday: "long" });
  $("#selected-date-full").textContent = formatLongDate(selectedDate);
  $("#previous-day").disabled = false;
  $("#next-day").disabled = isToday;
}

function renderWeekOverview() {
  const weekStart = new Date(selectedDate);
  const mondayOffset = (weekStart.getDay() + 6) % 7;
  weekStart.setDate(weekStart.getDate() - mondayOffset);

  const days = Array.from({ length: 7 }, (_, index) =>
    shiftDate(weekStart, index),
  );
  const overview = $("#week-overview");

  overview.innerHTML = days
    .map((day) => {
      const key = localDateKey(day);
      const completed = data.habits.filter((habit) =>
        isDone(habit, key),
      ).length;
      const isSelected = key === selectedKey();
      const total = data.habits.length;
      const status =
        total === 0 ? "No habits" : `${completed} of ${total} done`;

      return `
      <div class="week-overview__day${isSelected ? " is-selected" : ""}"
           ${isSelected ? 'aria-current="date"' : ""}
           aria-label="${escapeForAttribute(formatLongDate(day))}, ${status}">
        <small>${escapeHTML(formatWeekday(day))}</small>
        <strong>${completed}/${total}</strong>
        <span>${escapeHTML(formatShortDate(day))}</span>
      </div>
    `;
    })
    .join("");

  const start = days[0].toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  });
  const end = days[6].toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  });
  $("#week-caption").textContent = `${start} to ${end}, one day at a time.`;
}

function renderHabitWeek(habit) {
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  return Array.from({ length: 7 }, (_, index) => {
    const day = shiftDate(selectedDate, index - 6);
    const key = localDateKey(day);
    const done = isDone(habit, key);
    const selected = key === selectedKey();
    const future = day > today;

    return `
      <span class="habit-week__day${selected ? " is-selected" : ""}"
            aria-label="${escapeForAttribute(formatLongDate(day))}${done ? ", completed" : ", not completed"}">
        <span class="habit-week__dot${done ? " is-done" : ""}"></span>
        <span aria-hidden="true">${escapeHTML(formatWeekday(day).slice(0, 1))}</span>
      </span>
    `;
  }).join("");
}

function renderHabits() {
  const list = $("#habit-list");
  const key = selectedKey();
  const total = data.habits.length;
  const completed = data.habits.filter((habit) => isDone(habit, key)).length;
  const percent = total ? Math.round((completed / total) * 100) : 0;
  const isToday = key === localDateKey(new Date());

  $("#progress-count").innerHTML =
    `${completed}/${total}<small>${total === 1 ? "habit" : "habits"} done</small>`;
  $("#progress-bar").setAttribute("aria-valuemax", total);
  $("#progress-bar").setAttribute("aria-valuenow", completed);
  $("#progress-fill").style.width = `${percent}%`;

  if (total === 0) {
    $("#progress-message").textContent = "Make room for a small routine";
    $("#progress-detail").textContent =
      "Add your first habit whenever you’re ready.";
    list.innerHTML = `
      <div class="empty-habits">
        <div class="empty-habits__mark" aria-hidden="true">+</div>
        <h2>A fresh page</h2>
        <p>Start with one little thing you’d like to make part of your day.</p>
        <button class="cg-btn cg-btn--accent" type="button" data-empty-add>Add your first habit</button>
      </div>
    `;
    $("#habit-actions").hidden = true;
    return;
  }

  $("#habit-actions").hidden = false;
  if (completed === total) {
    $("#progress-message").textContent = "Lovely work, you showed up";
    $("#progress-detail").textContent =
      "You’ve checked off every habit for this day.";
  } else if (completed === 0) {
    $("#progress-message").textContent = isToday
      ? "A fresh day to begin"
      : "A chance to check in";
    $("#progress-detail").textContent = "Each small check adds up.";
  } else {
    $("#progress-message").textContent = "You’re building a rhythm";
    $("#progress-detail").textContent =
      `${total - completed} ${total - completed === 1 ? "habit" : "habits"} left for this day.`;
  }

  list.innerHTML = data.habits
    .map((habit) => {
      const done = isDone(habit, key);
      const streak = currentStreak(habit);
      const note = habit.note
        ? escapeHTML(habit.note)
        : "A steady little practice";

      return `
      <article class="habit-item${done ? " is-done" : ""}">
        <div class="habit-item__main">
          <button class="habit-check" type="button"
                  data-toggle-habit="${escapeForAttribute(habit.id)}"
                  aria-label="${done ? "Mark as not done" : "Mark as done"}: ${escapeForAttribute(habit.name)}"
                  aria-pressed="${done}">
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10.5 4 4 8-9"></path></svg>
          </button>
          <div class="habit-item__text">
            <h3>${escapeHTML(habit.name)}</h3>
            <p>${note}</p>
          </div>
        </div>
        <div class="habit-item__side">
          <div class="streak">
            <strong>${streak} ${streak === 1 ? "day" : "days"}</strong>
            <small>current streak</small>
          </div>
          <button class="delete-habit" type="button"
                  data-delete-habit="${escapeForAttribute(habit.id)}"
                  aria-label="Remove ${escapeForAttribute(habit.name)}">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M4 6h12M8 6V4h4v2m2 0-.7 10H6.7L6 6m2.5 2.5v5m3-5v5"></path>
            </svg>
          </button>
        </div>
        <div class="habit-week" aria-label="Recent check-ins">
          ${renderHabitWeek(habit)}
        </div>
      </article>
    `;
    })
    .join("");
}

function renderSidebarStreak() {
  const longest = data.habits.reduce((best, habit) => {
    return Math.max(best, currentStreak(habit));
  }, 0);

  $("#best-streak").textContent =
    `${longest} ${longest === 1 ? "day" : "days"}`;
  $("#streak-caption").textContent = data.habits.length
    ? "Your longest active habit streak."
    : "Add a habit to begin a new rhythm.";
}

function render() {
  renderDate();
  renderHabits();
  renderWeekOverview();
  renderSidebarStreak();
}

function showToast(message, action) {
  const toast = $("#toast");
  undoAction = action || null;
  toast.innerHTML = `<span>${escapeHTML(message)}</span>${action ? '<button type="button" id="undo-action">Undo</button>' : ""}`;
  toast.classList.add("is-on");

  const undoButton = $("#undo-action", toast);
  if (undoButton) {
    undoButton.addEventListener(
      "click",
      () => {
        if (undoAction) undoAction();
        undoAction = null;
        toast.classList.remove("is-on");
      },
      { once: true },
    );
  }

  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.classList.remove("is-on");
    undoAction = null;
  }, 5000);
}

function toggleHabit(id) {
  const habit = data.habits.find((item) => item.id === id);
  if (!habit) return;

  const key = selectedKey();
  const previousDates = [...habit.doneDates];

  if (isDone(habit, key)) {
    habit.doneDates = habit.doneDates.filter((date) => date !== key);
    showToast("Check-in removed.", () => {
      habit.doneDates = previousDates;
      saveData();
      render();
    });
  } else {
    habit.doneDates.push(key);
    showToast("Nice work, check-in saved.", () => {
      habit.doneDates = previousDates;
      saveData();
      render();
    });
  }

  saveData();
  render();
}

function removeHabit(id) {
  const index = data.habits.findIndex((habit) => habit.id === id);
  if (index === -1) return;

  const [removedHabit] = data.habits.splice(index, 1);
  saveData();
  render();

  showToast(`Removed “${removedHabit.name}”.`, () => {
    data.habits.splice(index, 0, removedHabit);
    saveData();
    render();
  });
}

function openHabitDialog() {
  const dialog = $("#habit-dialog");
  const form = $("#habit-form");
  form.reset();
  dialog.showModal();
  $('input[name="name"]', form).focus();
}

function closeHabitDialog() {
  const dialog = $("#habit-dialog");
  if (dialog.open) dialog.close();
}

$("#previous-day").addEventListener("click", () => {
  selectedDate = shiftDate(selectedDate, -1);
  render();
});

$("#next-day").addEventListener("click", () => {
  const tomorrow = shiftDate(selectedDate, 1);
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  if (tomorrow <= today) {
    selectedDate = tomorrow;
    render();
  }
});

$("#add-open").addEventListener("click", openHabitDialog);

$("#habit-list").addEventListener("click", (event) => {
  const toggleButton = event.target.closest("[data-toggle-habit]");
  const deleteButton = event.target.closest("[data-delete-habit]");
  const emptyAddButton = event.target.closest("[data-empty-add]");

  if (toggleButton) toggleHabit(toggleButton.dataset.toggleHabit);
  if (deleteButton) removeHabit(deleteButton.dataset.deleteHabit);
  if (emptyAddButton) openHabitDialog();
});

$("#habit-form").addEventListener("submit", (event) => {
  event.preventDefault();

  const form = event.currentTarget;
  const formData = new FormData(form);
  const name = String(formData.get("name") || "").trim();
  const note = String(formData.get("note") || "").trim();

  if (!name) {
    $('input[name="name"]', form).focus();
    return;
  }

  data.habits.push({
    id: `habit-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
    name,
    note,
    doneDates: [],
  });

  saveData();
  closeHabitDialog();
  render();
  showToast("Your new habit is ready.");
});

document.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", closeHabitDialog);
});

$("#habit-dialog").addEventListener("click", (event) => {
  if (event.target === event.currentTarget) closeHabitDialog();
});

const menuButton = $("#menu");
const sidebar = $("#side");

if (menuButton && sidebar) {
  menuButton.addEventListener("click", () => {
    const isOpen = sidebar.classList.toggle("is-open");
    menuButton.setAttribute("aria-expanded", String(isOpen));
    menuButton.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
  });

  sidebar.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      sidebar.classList.remove("is-open");
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open menu");
    }
  });
}

const themeToggle = $("#theme-toggle");
const THEME_KEY = "daybook-theme-v1";

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeToggle.textContent = isDark ? "☼ Light mode" : "◐ Dark mode";
  themeToggle.setAttribute(
    "aria-label",
    isDark ? "Switch to light mode" : "Switch to dark mode",
  );

  const themeColor = $('meta[name="theme-color"]');
  if (themeColor) themeColor.content = isDark ? "#19171B" : "#F5DDE7";
}

let savedTheme = "light";
try {
  savedTheme = localStorage.getItem(THEME_KEY) || "light";
} catch (error) {
  // Theme switching still works for this session if storage is unavailable.
}

applyTheme(savedTheme);

themeToggle.addEventListener("click", () => {
  const nextTheme =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);

  try {
    localStorage.setItem(THEME_KEY, nextTheme);
  } catch (error) {
    // Keep the chosen theme for this session.
  }
});

render();
