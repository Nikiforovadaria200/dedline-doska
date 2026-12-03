/* ===== Настройки проекта ===== */
const STORAGE_KEY = "dedline-doska-v1";
const TODOS_URL = "https://jsonplaceholder.typicode.com/todos?_limit=5";
const ADVICE_URL = "https://api.adviceslip.com/advice";
const STATUSES = ["todo", "doing", "done"];

/* ОТВЕТ НА ВОПРОС ЗАЛУ: вот здесь решается, в какую колонку попадёт карточка.
   Ключ — статус записи, значение — id списка в разметке. */
const COLUMN_IDS = { todo: "list-todo", doing: "list-doing", done: "list-done" };
const EMPTY_TEXT = "Пока пусто. Добавьте задачу в форме ниже — перетаскивать не нужно, есть кнопки статуса.";

/* ===== Elements: находим один раз при загрузке ===== */
const boardGrid = document.querySelector("#board-grid");
const storageNote = document.querySelector("#storage-note");
const form = document.querySelector("#task-form");
const titleInput = document.querySelector("#task-title");
const dueInput = document.querySelector("#task-date");
const titleError = document.querySelector("#title-error");
const themeButton = document.querySelector("#theme-toggle");
const weekFilter = document.querySelector("#week-filter");
const draftsButton = document.querySelector("#load-drafts");
const draftStatus = document.querySelector("#draft-status");
const hintText = document.querySelector("#hint-text");

/* Текст пояснения про хранилище: заполняется при защитном чтении */
let noteMessage = "";

/* ===== Значения по умолчанию ===== */
function defaultSettings() {
  return { theme: "light", filter: "all" };
}

/* ===== Защитное чтение: три уровня проверки (пункт 7) ===== */
function readState() {
  let raw = null;
  /* Уровень 1: само хранилище может быть недоступно (приватный режим, запрет cookies) */
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    noteMessage = "Хранилище браузера недоступно. Доска работает, но после перезагрузки записи не сохранятся.";
    return { tasks: [], settings: defaultSettings() };
  }
  if (raw === null) {
    return { tasks: [], settings: defaultSettings() };
  }

  /* Уровень 2: строка может быть испорчена, JSON.parse тогда бросает ошибку */
  let data = null;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    noteMessage = "Сохранённые данные повреждены и не прочитались. Доска открыта пустой — добавьте задачи заново.";
    return { tasks: [], settings: defaultSettings() };
  }
  if (data === null || typeof data !== "object") {
    noteMessage = "В хранилище лежит не объект с задачами. Доска открыта пустой.";
    return { tasks: [], settings: defaultSettings() };
  }

  /* Уровень 3: поле tasks может отсутствовать или быть не массивом (пункт 8) */
  let list = [];
  if (Array.isArray(data.tasks) === true) {
    list = data.tasks;
  } else {
    noteMessage = "В хранилище нет списка задач. Доска открыта пустой — добавьте первую задачу.";
  }

  return { tasks: list, settings: prepareSettings(data.settings) };
}

/* Настройки проверяем по полям, отсутствующее заменяем значением по умолчанию */
function prepareSettings(raw) {
  const result = defaultSettings();
  if (raw === null || typeof raw !== "object") return result;
  if (raw.theme === "dark") result.theme = "dark";
  if (raw.filter === "week") result.filter = "week";
  return result;
}

/* Приводим записи к нашей структуре; отсутствующее поле получает значение по умолчанию (пункт 11) */
function prepareTasks(list) {
  const result = [];
  for (const item of list) {
    if (item === null || typeof item !== "object") continue; /* мусор пропускаем */
    let title = "";
    if (typeof item.title === "string") title = item.title.trim();
    if (title === "") continue; /* без названия запись не показываем */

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

/* ===== Запись в хранилище: вызывается после КАЖДОГО изменения (пункт 2) ===== */
function saveState() {
  const state = { tasks: tasks, settings: settings };
  try {
    /* null, 2 — отступы, чтобы JSON читался глазами (пункты 3 и 5) */
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state, null, 2));
  } catch (error) {
    noteMessage = "Не удалось сохранить в хранилище браузера. Изменения видны только до перезагрузки.";
    showNote();
  }
}

function showNote() {
  storageNote.textContent = noteMessage;
}

/* ===== Тема ===== */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  if (theme === "dark") {
    themeButton.textContent = "Светлая тема";
    themeButton.setAttribute("aria-pressed", "true");
  } else {
    themeButton.textContent = "Тёмная тема";
    themeButton.setAttribute("aria-pressed", "false");
  }
}

/* ===== Даты: строки YYYY-MM-DD в местном времени, без UTC (подводный камень ТЗ) ===== */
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

/* Какие записи показываем с учётом фильтра */
function visibleTasks() {
  if (settings.filter !== "week") return tasks;
  const range = weekRange();
  return tasks.filter((task) => {
    if (task.due === "") return false;
    /* строки одинакового формата сравниваются по алфавиту — это и есть сравнение дат */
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

/* ===== Отрисовка: единственный источник истины — массив tasks ===== */
function renderBoard() {
  const shown = visibleTasks();

  for (const status of STATUSES) {
    const columnTasks = shown.filter((task) => task.status === status);
    const list = document.querySelector("#" + COLUMN_IDS[status]);
    const counter = document.querySelector("#count-" + status);
    counter.textContent = String(columnTasks.length);

    if (columnTasks.length === 0) {
      list.innerHTML = '<li class="empty">' + EMPTY_TEXT + "</li>";
      continue;
    }

    /* Одно присваивание innerHTML на колонку: собираем пустые узлы */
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

    /* Текст человека вставляем только через textContent */
    const cards = list.querySelectorAll(".card");
    for (let i = 0; i < cards.length; i++) {
      const task = columnTasks[i];
      cards[i].setAttribute("data-id", task.id);
      cards[i].querySelector(".card-title").textContent = task.title;
      cards[i].querySelector(".card-due").textContent = dueText(task.due);

      /* aria у кнопок статуса (обязательный пункт ТЗ) */
      const buttons = cards[i].querySelectorAll("button");
      for (const button of buttons) {
        const action = button.dataset.action;
        button.setAttribute("aria-label", actionName(action) + ": " + task.title);
        if (action === task.status) button.disabled = true;
      }
    }
  }
}

/* ===== Действия над записью: меняем массив, сохраняем, перерисовываем ===== */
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
  /* Подтверждение строго до изменения массива */
  if (confirm("Удалить задачу «" + task.title + "»?") === false) return;
  const index = tasks.indexOf(task);
  tasks.splice(index, 1);
  saveState();
  renderBoard();
}

/* ===== Обработчики ===== */

/* Один обработчик на всю доску: делегирование через closest */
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

/* Форма: первый слой защиты — required в разметке, второй — эта проверка */
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  if (title === "") {
    titleError.textContent = "Введите название задачи — без него запись не сохранится.";
    titleInput.focus();
    return;
  }
  titleError.textContent = "";
  tasks.push({ id: "t" + Date.now(), title: title, due: dueInput.value, status: "todo" });
  saveState();
  renderBoard();
  form.reset();
  titleInput.focus();
});

themeButton.addEventListener("click", () => {
  if (settings.theme === "dark") settings.theme = "light";
  else settings.theme = "dark";
  applyTheme(settings.theme);
  saveState();
});

weekFilter.addEventListener("change", () => {
  if (weekFilter.checked === true) settings.filter = "week";
  else settings.filter = "all";
  saveState();
  renderBoard();
});

/* ===== API: все чужие поля живут только внутри normalizeDrafts ===== */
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
  draftStatus.textContent = "Загружаем черновики…";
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
  /* Сеть не ответила — берём本地льный файл заготовок */
  if (drafts.length === 0) drafts = await readFallback();
  if (drafts.length === 0) {
    draftStatus.textContent = "Черновики недоступны. Добавьте задачу вручную.";
    return;
  }
  for (const draft of drafts) {
    tasks.push(draft);
  }
  saveState();
  renderBoard();
  draftStatus.textContent = "Добавлено черновиков: " + drafts.length + ". Все они в «Очереди».";
}

draftsButton.addEventListener("click", () => {
  loadDrafts();
});

async function loadHint() {
  try {
    const response = await fetch(ADVICE_URL);
    if (response.ok === false) return;
    const data = await response.json();
    if (data === null || typeof data.slip !== "object" || data.slip === null) return;
    if (typeof data.slip.advice === "string") hintText.textContent = data.slip.advice;
  } catch (error) {
    /* Остаётся русский текст-заглушка из разметки */
  }
}

/* ===== ЗАПУСК: тема → чтение → массив → отрисовка (пункт 20) =====
   Шаг 1 (тема) уже выполнен в head файла index.html — до первой отрисовки. */

/* Шаг 2. Чтение из хранилища — ровно один раз */
const saved = readState();

/* Шаг 3. Массив и настройки */
let tasks = prepareTasks(saved.tasks);
let settings = saved.settings;

/* Шаг 4. Отрисовка */
applyTheme(settings.theme);
weekFilter.checked = settings.filter === "week";
showNote();
renderBoard();
loadHint();
