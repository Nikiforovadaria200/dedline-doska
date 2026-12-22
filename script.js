/* ===== Настройки проекта ===== */
const STORAGE_KEY = "dedline-doska-v1";
const STATUSES = ["todo", "doing", "done"];

/* Внешний API: русская Википедия. origin=* разрешает запрос из браузера. */
const WIKI_API = "https://ru.wikipedia.org/w/api.php";
const WIKI_PAGE = "https://ru.wikipedia.org/wiki/";
const ADVICE_URL = "https://api.adviceslip.com/advice";
const TIPS_URL = "data/tips.json";

const STUDY_TOPICS = [
  "Метод Помодоро",
  "Интервальное повторение",
  "Кривая забывания",
  "Мнемоника",
  "Конспект",
  "Скорочтение",
  "Прокрастинация"
];

const TEXT_LIMIT = 320;
const MAX_TITLE = 40;
const NEAR_LIMIT = 35;
const URGENT_DAYS = 2;          /* меньше двух дней — задача важная */
const MS_PER_DAY = 86400000;    /* столько миллисекунд в одних сутках */
const LAST_RESORT_TIP = "Начни с самой сложной задачи, пока голова свежая.";

/* ОТВЕТ НА ВОПРОС ЗАЛУ: здесь решается, в какую колонку попадёт карточка. */
const COLUMN_IDS = { todo: "list-todo", doing: "list-doing", done: "list-done" };
const EMPTY_TEXT = "Пока пусто. Добавьте задачу в форме ниже — перетаскивать не нужно, есть кнопки статуса.";
const EMPTY_WEEK_TEXT = "На этой неделе нет дел со сроком. Снимите галочку, чтобы увидеть все задачи.";

let tasks = [];
let settings = { theme: "light", filter: "all", sort: "new" };
let noteMessage = "";
let tipFull = "";
let tipOpen = false;

/* ===== Обязательные элементы ===== */
const form = document.querySelector("#task-form");
const titleInput = document.querySelector("#task-title");
const dueInput = document.querySelector("#task-date");
const boardGrid = document.querySelector("#board-grid");

/* ===== Необязательные элементы ===== */
const titleError = document.querySelector("#title-error");
const titleCount = document.querySelector("#title-count");
const storageNote = document.querySelector("#storage-note");
const themeButton = document.querySelector("#theme-toggle");
const weekFilter = document.querySelector("#week-filter");
const weekNote = document.querySelector("#week-note");
const sortSelect = document.querySelector("#sort-mode");
const hintText = document.querySelector("#hint-text");
const hintTopic = document.querySelector("#hint-topic");
const hintSource = document.querySelector("#hint-source");
const hintLink = document.querySelector("#hint-link");
const hintToggle = document.querySelector("#hint-toggle");
const nextTipButton = document.querySelector("#next-tip");
const enButton = document.querySelector("#en-advice");

/* ===== Сообщения ===== */
function showError(text) {
  if (titleError !== null) titleError.textContent = text;
}

function showNote() {
  if (storageNote === null) return;
  storageNote.textContent = noteMessage;
  if (noteMessage === "") storageNote.classList.remove("problem");
  else storageNote.classList.add("problem");
}

function missingElements() {
  const needed = ["#task-form", "#task-title", "#task-date", "#board-grid",
    "#list-todo", "#list-doing", "#list-done"];
  let missing = "";
  for (const selector of needed) {
    if (document.querySelector(selector) === null) missing = missing + selector + " ";
  }
  return missing;
}

/* ===== Счётчик символов ===== */
function updateCounter() {
  if (titleCount === null) return;
  const length = titleInput.value.length;
  titleCount.textContent = length + " / " + MAX_TITLE;
  if (length >= NEAR_LIMIT) titleCount.classList.add("near");
  else titleCount.classList.remove("near");
}

/* ===== Защитное чтение: три уровня проверки ===== */
function defaultSettings() {
  return { theme: "light", filter: "all", sort: "new" };
}

function prepareSettings(raw) {
  const result = defaultSettings();
  if (raw === null || typeof raw !== "object") return result;
  if (raw.theme === "dark") result.theme = "dark";
  if (raw.filter === "week") result.filter = "week";
  if (raw.sort === "due") result.sort = "due";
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

function prepareTasks(list) {
  const result = [];
  for (const item of list) {
    if (item === null || typeof item !== "object") continue;
    let title = "";
    if (typeof item.title === "string") title = item.title.trim();
    if (title === "") continue;
    if (title.length > MAX_TITLE) title = title.slice(0, MAX_TITLE);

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

/* ===== Сохранение после каждого изменения ===== */
function saveState() {
  const state = { tasks: tasks, settings: settings };
  try {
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
  /* Воскресенье от года и месяца ПОНЕДЕЛЬНИКА, иначе на стыке месяцев диапазон раздувается */
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  return { from: toDateString(monday), to: toDateString(sunday) };
}

function shortDate(text) {
  const parts = text.split("-");
  return parts[2] + "." + parts[1];
}

/* Из 2026-12-20 делаем 20.12.2026 */
function prettyDate(text) {
  const parts = text.split("-");
  if (parts.length !== 3) return text;
  return parts[2] + "." + parts[1] + "." + parts[0];
}

/* Сколько дней осталось до срока. Отрицательное число — срок уже прошёл. */
function daysLeft(due) {
  if (due === "") return null;
  const parts = due.split("-");
  if (parts.length !== 3) return null;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) return null;
  const today = new Date();
  /* Обе даты берём на местную полночь, чтобы не поймать сдвиг часового пояса */
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const end = new Date(year, month - 1, day);
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
}

function leftText(left) {
  if (left < 0) return "просрочено на " + (0 - left) + " дн.";
  if (left === 0) return "сдать сегодня";
  if (left === 1) return "сдать завтра";
  return "осталось " + left + " дн.";
}

function dueText(due) {
  if (due === "") return "Срок не указан";
  const left = daysLeft(due);
  if (left === null) return "Срок: " + prettyDate(due);
  return "Сдать до " + prettyDate(due) + " · " + leftText(left);
}

/* Текст метки срочности; пустая строка — метка не нужна */
function flagText(due) {
  const left = daysLeft(due);
  if (left === null) return "";
  if (left < 0) return "Важно: срок уже прошёл";
  if (left < URGENT_DAYS) return "Важно: срок скоро закончится";
  return "";
}

function showWeekNote() {
  if (weekNote === null) return;
  if (settings.filter !== "week") {
    weekNote.textContent = "";
    return;
  }
  const range = weekRange();
  weekNote.textContent = "Неделя: " + shortDate(range.from) + "–" + shortDate(range.to);
}

function visibleTasks() {
  if (settings.filter !== "week") return tasks;
  const range = weekRange();
  return tasks.filter((task) => {
    if (task.due === "") return false;
    return task.due >= range.from && task.due <= range.to;
  });
}

/* Сравнение по сроку: близкие даты выше, записи без срока уходят в конец */
function compareByDue(a, b) {
  if (a.due === "" && b.due === "") return 0;
  if (a.due === "") return 1;
  if (b.due === "") return -1;
  if (a.due < b.due) return -1;
  if (a.due > b.due) return 1;
  return 0;
}

/* Порядок карточек. slice() делает копию, чтобы не менять сам массив tasks */
function orderedTasks() {
  const shown = visibleTasks();
  if (settings.sort === "due") return shown.slice().sort(compareByDue);
  /* Новые записи добавляются в конец массива, поэтому переворачиваем копию */
  return shown.slice().reverse();
}

function actionName(action) {
  if (action === "todo") return "Вернуть в очередь";
  if (action === "doing") return "Перевести в работу";
  if (action === "done") return "Отметить готовой";
  return "Удалить задачу";
}

/* ===== Отрисовка доски ===== */
function renderBoard() {
  const shown = orderedTasks();
  let emptyMessage = EMPTY_TEXT;
  if (settings.filter === "week") emptyMessage = EMPTY_WEEK_TEXT;

  for (const status of STATUSES) {
    const columnTasks = shown.filter((task) => task.status === status);
    const list = document.querySelector("#" + COLUMN_IDS[status]);
    if (list === null) continue;

    const counter = document.querySelector("#count-" + status);
    if (counter !== null) counter.textContent = String(columnTasks.length);

    if (columnTasks.length === 0) {
      list.innerHTML = '<li class="empty">' + emptyMessage + "</li>";
      continue;
    }

    list.innerHTML = columnTasks.map(() => {
      return '<li class="card">' +
        '<h4 class="card-title"></h4>' +
        '<p class="card-due"></p>' +
        '<p class="card-flag" hidden></p>' +
        '<div class="card-actions">' +
        '<button type="button" class="btn" data-action="todo">В очередь</button>' +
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

      /* Метка срочности и подсветка карточки */
      const flag = flagText(task.due);
      const flagNode = cards[i].querySelector(".card-flag");
      if (flag !== "") {
        flagNode.textContent = flag;
        flagNode.hidden = false;
        const left = daysLeft(task.due);
        if (left !== null && left < 0) cards[i].classList.add("overdue");
        else cards[i].classList.add("urgent");
      }

      const buttons = cards[i].querySelectorAll("button");
      for (const button of buttons) {
        const action = button.dataset.action;
        button.setAttribute("aria-label", actionName(action) + ": " + task.title);
        if (action === task.status) button.disabled = true;
      }
    }
  }
  showWeekNote();
}

/* ===== Действия над записью ===== */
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

/* ===== Обработчики ===== */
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
    if (title.length > MAX_TITLE) {
      showError("Название длиннее " + MAX_TITLE + " символов. Сократите его.");
      titleInput.focus();
      return;
    }
    showError("");
    tasks.push({ id: "t" + Date.now(), title: title, due: dueInput.value, status: "todo" });
    saveState();
    renderBoard();
    form.reset();
    updateCounter();
    titleInput.focus();
  });
}

if (titleInput !== null) {
  titleInput.addEventListener("input", () => {
    updateCounter();
    if (titleError !== null && titleError.textContent !== "") showError("");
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

if (sortSelect !== null) {
  sortSelect.addEventListener("change", () => {
    if (sortSelect.value === "due") settings.sort = "due";
    else settings.sort = "new";
    saveState();
    renderBoard();
  });
}

/* ===== Помощники для текста совета ===== */
function pickRandom(list) {
  if (Array.isArray(list) === false) return null;
  if (list.length === 0) return null;
  const index = Math.floor(Math.random() * list.length);
  return list[index];
}

function shortText(text, limit) {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace === -1) return cut + "…";
  return cut.slice(0, lastSpace) + "…";
}

function paintTip() {
  if (hintText === null) return;
  if (tipOpen === true) hintText.textContent = tipFull;
  else hintText.textContent = shortText(tipFull, TEXT_LIMIT);

  if (hintToggle === null) return;
  if (tipFull.length > TEXT_LIMIT) {
    hintToggle.hidden = false;
    if (tipOpen === true) {
      hintToggle.textContent = "Свернуть";
      hintToggle.setAttribute("aria-expanded", "true");
    } else {
      hintToggle.textContent = "Читать полностью";
      hintToggle.setAttribute("aria-expanded", "false");
    }
  } else {
    hintToggle.hidden = true;
    hintToggle.setAttribute("aria-expanded", "false");
  }
}

function showTip(topic, text, source, link) {
  tipFull = text;
  tipOpen = false;
  if (hintTopic !== null) hintTopic.textContent = topic;
  if (hintSource !== null) hintSource.textContent = source;
  if (hintLink !== null) hintLink.setAttribute("href", link);
  paintTip();
}

if (hintToggle !== null) {
  hintToggle.addEventListener("click", () => {
    if (tipOpen === true) tipOpen = false;
    else tipOpen = true;
    paintTip();
  });
}

/* ===== Чужие поля Википедии живут только внутри pickExtract ===== */
function pickExtract(data) {
  if (data === null || typeof data !== "object") return "";
  if (data.query === null || typeof data.query !== "object") return "";
  if (data.query.pages === null || typeof data.query.pages !== "object") return "";
  const keys = Object.keys(data.query.pages);
  if (keys.length === 0) return "";
  const page = data.query.pages[keys[0]];
  if (page === null || typeof page !== "object") return "";
  if (typeof page.extract !== "string") return "";
  return page.extract.trim();
}

async function loadLocalTip() {
  let item = null;
  try {
    const response = await fetch(TIPS_URL + "?t=" + Date.now());
    if (response.ok === true) {
      const data = await response.json();
      item = pickRandom(data);
    }
  } catch (error) {
    item = null;
  }
  if (item !== null && typeof item === "object" && typeof item.title === "string") {
    let topic = "Учёба";
    if (typeof item.topic === "string" && item.topic.trim() !== "") topic = item.topic;
    showTip(topic, item.title.trim(),
      "Википедия не ответила. Показан запасной совет из data/tips.json.",
      "https://ru.wikipedia.org");
    return;
  }
  showTip("Учёба", LAST_RESORT_TIP,
    "Ни API, ни файл советов не загрузились. Показан совет из кода.",
    "https://ru.wikipedia.org");
}

async function loadStudyTip() {
  const topic = pickRandom(STUDY_TOPICS);
  showTip("Википедия", "Загружаем приём учёбы…", "Запрос к внешнему API.",
    WIKI_PAGE + encodeURIComponent(topic));

  let text = "";
  try {
    const url = WIKI_API + "?action=query&format=json&origin=*" +
      "&prop=extracts&exintro=1&explaintext=1&redirects=1&titles=" + encodeURIComponent(topic);
    const response = await fetch(url);
    if (response.ok === true) {
      const data = await response.json();
      text = pickExtract(data);
    }
  } catch (error) {
    text = "";
  }

  if (text === "") {
    await loadLocalTip();
    return;
  }
  showTip(topic, text,
    "Текст загружен из русской Википедии, статья «" + topic + "».",
    WIKI_PAGE + encodeURIComponent(topic));
}

/* ===== Второй сервис курса ===== */
function pickAdvice(data) {
  if (data === null || typeof data !== "object") return "";
  if (data.slip === null || typeof data.slip !== "object") return "";
  if (typeof data.slip.advice !== "string") return "";
  return data.slip.advice.trim();
}

async function loadAdvice() {
  showTip("Advice Slip", "Загружаем совет…", "Запрос к внешнему API.", "https://api.adviceslip.com");
  let text = "";
  try {
    const response = await fetch(ADVICE_URL + "?t=" + Date.now());
    if (response.ok === true) {
      const data = await response.json();
      text = pickAdvice(data);
    }
  } catch (error) {
    text = "";
  }
  if (text === "") {
    await loadStudyTip();
    return;
  }
  showTip("Advice Slip", text,
    "Случайный совет из внешнего сервиса Advice Slip, на английском.",
    "https://api.adviceslip.com");
}

if (nextTipButton !== null) {
  nextTipButton.addEventListener("click", () => {
    loadStudyTip();
  });
}

if (enButton !== null) {
  enButton.addEventListener("click", () => {
    loadAdvice();
  });
}

/* ===== ЗАПУСК: тема → чтение → массив → отрисовка =====
   Шаг 1 (тема) выполнен в head файла index.html — до первой отрисовки. */
try {
  const missing = missingElements();
  if (missing !== "") {
    noteMessage = "В разметке не найдены элементы: " + missing +
      ". Похоже, index.html и script.js разных версий — замените оба файла целиком.";
    showNote();
  } else {
    /* Шаг 2. Чтение из хранилища — один раз */
    const saved = readState();

    /* Шаг 3. Массив и настройки */
    tasks = prepareTasks(saved.tasks);
    settings = saved.settings;

    /* Шаг 4. Отрисовка */
    applyTheme(settings.theme);
    if (weekFilter !== null) weekFilter.checked = settings.filter === "week";
    if (sortSelect !== null) sortSelect.value = settings.sort;
    updateCounter();
    showNote();
    renderBoard();
    loadStudyTip();
  }
} catch (error) {
  noteMessage = "Ошибка запуска: " + error.message;
  showNote();
}
