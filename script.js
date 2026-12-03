/* ===== Настройки проекта ===== */
const STORAGE_KEY = "dedline-doska-v1";
const TODOS_URL = "https://jsonplaceholder.typicode.com/todos?_limit=5";
const STATUSES = ["todo", "doing", "done"];

/* ОТВЕТ НА ВОПРОС ЗАЛУ: здесь решается, в какую колонку попадёт карточка.
   Ключ — статус записи, значение — id списка в разметке. */
const COLUMN_IDS = { todo: "list-todo", doing: "list-doing", done: "list-done" };
const EMPTY_TEXT = "Пока пусто. Добавьте задачу в форме ниже — перетаскивать не нужно, есть кнопки статуса.";

/* Массив и настройки заполняются при запуске в конце файла */
let tasks = [];
let settings = { theme: "light", filter: "all" };
let noteMessage = "";

/* ===== Обязательные элементы ===== */
const form = document.querySelector("#task-form");
const titleInput = document.querySelector("#task-title");
const dueInput = document.querySelector("#task-date");
const boardGrid = document.querySelector("#board-grid");

/* ===== Необязательные элементы: могут отсутствовать, это не должно ронять страницу ===== */
const titleError = document.querySelector("#title-error");
const storageNote = document.querySelector("#storage-note");
const themeButton = document.querySelector("#theme-toggle");
const weekFilter = document.querySelector("#week-filter");
const draftsButton = document.querySelector("#load-drafts");
const draftStatus = document.querySelector("#draft-status");

/* ===== Вывод сообщений с проверкой элемента ===== */
function showError(text) {
  if (titleError !== null) titleError.textContent = text;
}

function showNote() {
  if (storageNote !== null) storageNote.textContent = noteMessage;
}

function showDraftStatus(text) {
  if (draftStatus !== null) draftStatus.textContent = text;
}

/* ===== Защитное чтение: три уровня проверки ===== */
function defaultSettings() {
  return { theme: "light", filter: "all" };
}

function prepareSettings(raw) {
  const result = defaultSettings();
  if (raw === null || typeof raw !== "object") return result;
  if (raw.theme === "dark") result.theme = "dark";
  if (raw.filter === "week") result.filter = "week";
  return result;
}

function readState() {
  let raw = null;
  /* Уровень 1: хранилище может быть недоступно */
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    noteMessage = "Хранилище браузера недоступно. После перезагрузки записи не сохранятся.";
    return { tasks: [], settings: defaultSettings() };
  }
  if (raw === null) return { tasks: [], settings: defaultSettings() };

  /* Уровень 2: строка может быть испорчена */
  let data = null;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    noteMessage = "Сохранённые данные повреждены. Доска открыта пустой — добавьте задачи заново.";
    return { tasks: [], settings: defaultSettings() };
  }
  if (data === null || typeof data !== "object") {
    noteMessage = "В хранилище не объект с задачами. Доска открыта пустой.";
    return { tasks: [], settings: defaultSettings() };
  }

  /* Уровень 3: tasks может быть не массивом */
  let list = [];
  if (Array.isArray(data.tasks) === true) {
    list = data.tasks;
  } else {
    noteMessage = "В хранилище нет списка задач. Добавьте первую задачу.";
  }
  return { tasks: list, settings: prepareSettings(data.settings) };
}

/* Отсутствующее поле получает значение по умолчанию */
function prepareTasks(list) {
  const result = [];
  for (const item of list) {
    if (item === null || typeof item !== "object") continue;
    let title = "";
    if (typeof item.title === "string") title = item.title.trim();
    if (title === "") continue;

    let id = "";
    if (typeof item.id === "string" && item.id !== "") id = item.id;
    else id = "t" + Date.now() + result.length;

    let due = "";
    if (typeof item.due === "string") due = item.due;

    let status = "todo";
    if (STATUSES.indexOf(item.status) !== -1) status = item.status;

    result.push({ id: id, title: title, due: due, status: status });
  }
  return result;
}

/* ===== Сохранение: вызывается после каждого изменения ===== */
function saveState() {
  const state = { tasks: tasks, settings: settings };
  try {
    /* null, 2 — отступы, чтобы JSON читался глазами */
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state, null, 2));
  } catch (error) {
    noteMessage = "Не удалось сохранить. Изменения видны только до перезагрузки.";
    showNote();
  }
}

/* ===== Тема ===== */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  if (themeButton === null) return;
  if (theme === "dark") {
    themeButton.textContent = "Светлая тема";
    themeButton.setAttribute("aria-pressed", "true");
  } else {
    themeButton.textContent = "Тёмная тема";
    themeButton.setAttribute("aria-pressed", "false");
  }
}

/* ===== Даты строками YYYY-MM-DD в местном времени ===== */
function toDateString(date) {
  const year = date.getFullYear();
  let month = String(date.getMonth() + 1);
  let day = String(date.getDate());
  if (month.length === 1) month = "0" + month;
  if (day.length === 1) day = "0" + day;
  return year + "-" + month + "-" + day;
}

function weekRange() {
  const today = new Date();
  const weekday = today.getDay(); /* 0 — воскресенье */
  let shift = weekday - 1;
  if (weekday === 0) shift = 6;
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - shift);
  const sunday = new Date(today.getFullYear(), today.getMonth(), monday.getDate() + 6);
  return { from: toDateString(monday), to: toDateString(sunday) };
}

function visibleTasks() {
  if (settings.filter !== "week") return tasks;
  const range = weekRange();
  return tasks.filter((task) => {
    if (task.due === "") return false;
    /* строки одного формата сравниваются как даты */
    return task.due >= range.from && task.due <= range.to;
  });
}

function dueText(due) {
  if (due === "") return "Срок не указан";
  return "Срок: " + due;
}

function actionName(action) {
  if (action === "doing") return "Перевести в работу";
  if (action === "done") return "Отметить готовой";
  return "Удалить задачу";
}

/* ===== Отрисовка: источник истины — массив tasks ===== */
function renderBoard() {
  const shown = visibleTasks();

  for (const status of STATUSES) {
    const columnTasks = shown.filter((task) => task.status === status);
    const list = document.querySelector("#" + COLUMN_IDS[status]);
    if (list === null) continue; /* колонки нет в разметке — пропускаем, не падаем */

    const counter = document.querySelector("#count-" + status);
    if (counter !== null) counter.textContent = String(columnTasks.length);

    if (columnTasks.length === 0) {
      list.innerHTML = '<li class="empty">' + EMPTY_TEXT + "</li>";
      continue;
    }

    /* Одно присваивание innerHTML на колонку: пустые узлы */
    list.innerHTML = columnTasks.map(() => {
      return '<li class="card">' +
        '<h4 class="card-title"></h4>' +
        '<p class="card-due"></p>' +
        '<div class="card-actions">' +
        '<button type="button" class="btn" data-action="doing">В работу</button>' +
        '<button type="button" class="btn" data-action="done">Готово</button>' +
        '<button type="button" class="btn btn-danger" data-action="delete">Удалить</button>' +
        "</div></li>";
    }).join("");

    /* Текст человека — только через textContent */
    const cards = list.querySelectorAll(".card");
    for (let i = 0; i < cards.length; i++) {
      const task = columnTasks[i];
      cards[i].setAttribute("data-id", task.id);
      cards[i].querySelector(".card-title").textContent = task.title;
      cards[i].querySelector(".card-due").textContent = dueText(task.due);

      const buttons = cards[i].querySelectorAll("button");
      for (const button of buttons) {
        const action = button.dataset.action;
        button.setAttribute("aria-label", actionName(action) + ": " + task.title);
        if (action === task.status) button.disabled = true;
      }
    }
  }
}

/* ===== Действия: меняем массив, сохраняем, перерисовываем ===== */
function moveTask(id, status) {
  const task = tasks.find((item) => item.id === id);
  if (task === undefined) return;
  if (STATUSES.indexOf(status) === -1) return;
  task.status = status;
  saveState();
  renderBoard();
}

function deleteTask(id) {
  const task = tasks.find((item) => item.id === id);
  if (task === undefined) return;
  if (confirm("Удалить задачу «" + task.title + "»?") === false) return;
  const index = tasks.indexOf(task);
  tasks.splice(index, 1);
  saveState();
  renderBoard();
}

/* ===== Обработчики: каждый вешается только если элемент найден ===== */

/* Один обработчик на всю доску: делегирование через closest */
if (boardGrid !== null) {
  boardGrid.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (button === null) return;
    const card = button.closest(".card");
    if (card === null) return;
    const id = card.dataset.id;
    const action = button.dataset.action;
    if (action === "delete") {
      deleteTask(id);
      return;
    }
    moveTask(id, action);
  });
}

if (form !== null) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const title = titleInput.value.trim();
    if (title === "") {
      showError("Введите название задачи — без него запись не сохранится.");
      titleInput.focus();
      return;
    }
    showError("");
    tasks.push({ id: "t" + Date.now(), title: title, due: dueInput.value, status: "todo" });
    saveState();
    renderBoard();
    form.reset();
    titleInput.focus();
  });
}

if (themeButton !== null) {
  themeButton.addEventListener("click", () => {
    if (settings.theme === "dark") settings.theme = "light";
    else settings.theme = "dark";
    applyTheme(settings.theme);
    saveState();
  });
}

if (weekFilter !== null) {
  weekFilter.addEventListener("change", () => {
    if (weekFilter.checked === true) settings.filter = "week";
    else settings.filter = "all";
    saveState();
    renderBoard();
  });
}

/* ===== API: чужие поля только внутри normalizeDrafts ===== */
function normalizeDrafts(data) {
  const result = [];
  if (Array.isArray(data) === false) return result;
  for (const item of data) {
    if (item === null || typeof item !== "object") continue;
    let title = "";
    if (typeof item.title === "string") title = item.title.trim();
    if (title === "") continue;
    result.push({ id: "t" + Date.now() + result.length, title: title, due: "", status: "todo" });
  }
  return result;
}

async function readFallback() {
  try {
    const response = await fetch("data/fallback.json");
    if (response.ok === false) return [];
    const data = await response.json();
    return normalizeDrafts(data);
  } catch (error) {
    return [];
  }
}

async function loadDrafts() {
  showDraftStatus("Загружаем черновики…");
  let drafts = [];
  try {
    const response = await fetch(TODOS_URL);
    if (response.ok === true) {
      const data = await response.json();
      drafts = normalizeDrafts(data);
    }
  } catch (error) {
    drafts = [];
  }
  /* Сеть не ответила — берём локальный файл заготовок */
  if (drafts.length === 0) drafts = await readFallback();
  if (drafts.length === 0) {
    showDraftStatus("Черновики недоступны. Добавьте задачу вручную.");
    return;
  }
  for (const draft of drafts) {
    tasks.push(draft);
  }
  saveState();
  renderBoard();
  showDraftStatus("Добавлено черновиков: " + drafts.length + ". Все они в «Очереди».");
}

if (draftsButton !== null) {
  draftsButton.addEventListener("click", () => {
    loadDrafts();
  });
}

/* ===== ЗАПУСК: тема → чтение → массив → отрисовка =====
   Шаг 1 (тема) выполнен в head файла index.html — до первой отрисовки. */

/* Шаг 2. Чтение из хранилища — один раз */
const saved = readState();

/* Шаг 3. Массив и настройки */
tasks = prepareTasks(saved.tasks);
settings = saved.settings;

/* Шаг 4. Отрисовка */
applyTheme(settings.theme);
if (weekFilter !== null) weekFilter.checked = settings.filter === "week";
showNote();
renderBoard();
