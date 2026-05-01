const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_WEEK = 7 * MS_PER_DAY;
const LIFE_YEARS = 80;
const WEEKS_PER_YEAR = 52;
const TOTAL_WEEKS = LIFE_YEARS * WEEKS_PER_YEAR;
const STORAGE_KEY = "life-in-weeks.birthdate";
const MILESTONES = [
  {
    age: 5,
    title: "School starts",
    detail: "Kindergarten age in many U.S. school systems",
    color: "#207f83",
  },
  {
    age: 16,
    title: "Driving starts",
    detail: "Learner or driver eligibility in many states",
    color: "#dd657b",
  },
  {
    age: 18,
    title: "Vote",
    detail: "U.S. voting age",
    color: "#f15d45",
  },
  {
    age: 29.4,
    title: "First marriage median",
    detail: "2024 U.S. median cluster: 28.6 women, 30.2 men",
    color: "#6860b8",
  },
  {
    age: 35,
    title: "President eligible",
    detail: "Minimum age for U.S. President",
    color: "#e5ae40",
  },
  {
    age: 40,
    title: "Halfway",
    detail: "Middle of the 80-year frame",
    color: "#e5ae40",
  },
  {
    age: 62,
    title: "Retirement benefits",
    detail: "Earliest Social Security retirement benefits for many workers",
    color: "#207f83",
  },
  {
    age: 65,
    title: "Medicare",
    detail: "Generally begins at 65",
    color: "#dd657b",
  },
  {
    age: 79,
    title: "U.S. life expectancy",
    detail: "2024 at-birth average: 79.0 years",
    color: "#f15d45",
  },
  {
    age: 80,
    title: "80-year horizon",
    detail: "The final square in this frame",
    color: "#6860b8",
  },
];

const dateForm = document.querySelector("#dateForm");
const birthInput = document.querySelector("#birthdate");
const clearButton = document.querySelector("#clearDate");
const formNote = document.querySelector("#formNote");
const grid = document.querySelector("#weeksGrid");
const tooltip = document.querySelector("#tooltip");
const selectedWeek = document.querySelector("#selectedWeek");
const progressBar = document.querySelector("#progressBar");
const ageToday = document.querySelector("#ageToday");
const weeksLived = document.querySelector("#weeksLived");
const weeksLeft = document.querySelector("#weeksLeft");
const lifeUsed = document.querySelector("#lifeUsed");
const headlineWeeks = document.querySelector("#headlineWeeks");
const memento = document.querySelector("#memento");
const nextMilestone = document.querySelector("#nextMilestone");
const milestoneTrack = document.querySelector("#milestoneTrack");

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

let currentModel = null;
let selectedCell = null;
let storageAvailable = true;

init();

function init() {
  birthInput.max = toInputDate(today());
  const storedDate = getStoredBirthdate();

  if (storedDate) {
    birthInput.value = storedDate;
  }

  birthInput.addEventListener("input", handleDateInput);
  dateForm.addEventListener("submit", (event) => event.preventDefault());
  clearButton.addEventListener("click", clearDate);
  grid.addEventListener("mouseover", handleCellHover);
  grid.addEventListener("mousemove", positionTooltip);
  grid.addEventListener("mouseout", handleCellOut);
  grid.addEventListener("click", handleCellClick);
  grid.addEventListener("keydown", handleGridKeydown);
  milestoneTrack.addEventListener("click", handleMilestoneClick);

  render();
}

function handleDateInput() {
  if (!birthInput.value) {
    removeStoredBirthdate();
  } else {
    setStoredBirthdate(birthInput.value);
  }

  render();
}

function clearDate() {
  birthInput.value = "";
  removeStoredBirthdate();
  hideTooltip();
  render();
  birthInput.focus();
}

function render() {
  const birthDate = parseInputDate(birthInput.value);
  const model = buildModel(birthDate);
  currentModel = model;
  selectedCell = null;

  headlineWeeks.textContent = formatNumber(model.totalWeeks);
  grid.innerHTML = "";

  const fragment = document.createDocumentFragment();

  for (let index = 0; index < model.totalWeeks; index += 1) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = getCellClass(index, model);
    cell.tabIndex = getTabIndex(index, model);
    cell.dataset.index = String(index);
    const milestones = getMilestonesAtIndex(index, model);
    if (milestones.length) {
      cell.style.setProperty("--milestone-color", milestones[0].color);
    }
    cell.setAttribute("aria-label", getAriaLabel(index, model));
    fragment.appendChild(cell);
  }

  grid.appendChild(fragment);
  renderMilestones(model);
  updateStats(model);
  updateSelectedWeek(null);
}

function getTabIndex(index, model) {
  if (!model.hasBirthdate) {
    return index === 0 ? 0 : -1;
  }

  if (model.currentWeek >= 0) {
    return index === model.currentWeek ? 0 : -1;
  }

  return index === model.totalWeeks - 1 ? 0 : -1;
}

function buildModel(birthDate) {
  const fallbackStart = startOfLocalDay(new Date(2000, 0, 1));
  const startDate = birthDate || fallbackStart;
  const endDate = addYears(startDate, LIFE_YEARS);
  const totalWeeks = TOTAL_WEEKS;
  const now = today();
  const hasBirthdate = Boolean(birthDate);
  const rawWeeksLived = hasBirthdate ? getFrameWeekAtDate(startDate, now) : 0;
  const lived = clamp(rawWeeksLived, 0, totalWeeks);
  const current = hasBirthdate && now >= startDate && lived < totalWeeks ? lived : -1;
  const baseModel = {
    hasBirthdate,
    startDate,
    endDate,
    totalWeeks,
    weeksLived: lived,
    currentWeek: current,
    weeksRemaining: totalWeeks - lived,
    percentUsed: totalWeeks ? (lived / totalWeeks) * 100 : 0,
  };

  return {
    ...baseModel,
    milestones: getMilestonesForModel(baseModel),
  };
}

function getMilestonesForModel(model) {
  return MILESTONES.map((milestone) => {
    const index = getMilestoneIndex(milestone.age, model);
    const date = model.hasBirthdate ? getDateAtAge(model.startDate, milestone.age) : null;

    return {
      ...milestone,
      index,
      date,
      ageLabel: formatMilestoneAge(milestone.age),
    };
  });
}

function getMilestoneIndex(age, model) {
  if (age >= LIFE_YEARS) {
    return model.totalWeeks - 1;
  }

  return clamp(Math.floor(age * WEEKS_PER_YEAR), 0, model.totalWeeks - 1);
}

function getMilestonesAtIndex(index, model) {
  if (!model || !model.milestones) return [];
  return model.milestones.filter((milestone) => milestone.index === index);
}

function getCellClass(index, model) {
  const classes = ["week"];

  if (index < model.weeksLived) {
    classes.push("lived");
  } else if (index === model.currentWeek) {
    classes.push("now");
  }

  if (index % 520 === 0) {
    classes.push("decade");
  }

  if (getMilestonesAtIndex(index, model).length) {
    classes.push("milestone");
  }

  return classes.join(" ");
}

function getAriaLabel(index, model) {
  if (!model.hasBirthdate) {
    const milestones = getMilestonesAtIndex(index, model);
    const milestoneText = milestones.length ? `, milestone: ${milestones.map((milestone) => milestone.title).join(", ")}` : "";
    return `Week ${index + 1} of an 80-year life${milestoneText}`;
  }

  const info = getWeekInfo(index, model);
  const milestoneText = info.milestones.length ? `, milestone: ${info.milestones.map((milestone) => milestone.title).join(", ")}` : "";
  return `Week ${info.weekNumber}, age ${info.ageLabel}, ${info.status}${milestoneText}`;
}

function updateStats(model) {
  if (!model.hasBirthdate) {
    formNote.textContent = getPrivacyNote();
    ageToday.textContent = "—";
    weeksLived.textContent = "0";
    weeksLeft.textContent = formatNumber(model.totalWeeks);
    lifeUsed.textContent = "0%";
    progressBar.style.width = "0%";
    updateNextMilestone(model);
    memento.textContent = "Pick a date and the 80 x 52 frame becomes uncomfortably specific.";
    return;
  }

  if (model.startDate > today()) {
    formNote.textContent = "Choose a date in the past.";
  } else {
    formNote.textContent = getPrivacyNote();
  }

  ageToday.textContent = formatCurrentAge(model.startDate, today());
  weeksLived.textContent = formatNumber(model.weeksLived);
  weeksLeft.textContent = formatNumber(model.weeksRemaining);
  lifeUsed.textContent = `${formatPercent(model.percentUsed)}%`;
  progressBar.style.width = `${clamp(model.percentUsed, 0, 100)}%`;
  updateNextMilestone(model);
  memento.textContent = getMemento(model);
}

function updateNextMilestone(model) {
  if (!model.hasBirthdate) {
    nextMilestone.textContent = "Enter a birthdate to place the markers in time.";
    return;
  }

  const upcoming = model.milestones.find((milestone) => milestone.index >= model.weeksLived);

  if (!upcoming) {
    nextMilestone.textContent = "Past the 80-year horizon. Every later week is outside this frame.";
    return;
  }

  const weeksUntil = Math.max(0, upcoming.index - model.weeksLived);
  const when = upcoming.date ? dateFormatter.format(upcoming.date) : `age ${upcoming.ageLabel}`;
  const timing = weeksUntil === 0 ? "this week" : `in ${formatNumber(weeksUntil)} ${pluralize("week", weeksUntil)}`;
  nextMilestone.textContent = `${upcoming.title} at ${upcoming.ageLabel}, ${timing}. ${when}.`;
}

function getMemento(model) {
  if (model.weeksLived >= model.totalWeeks) {
    return "The grid is full. Everything after this is bonus light.";
  }

  if (model.weeksLived === 0) {
    return "The first square is still waiting.";
  }

  const remainingYears = Math.floor(model.weeksRemaining / 52);
  return `${formatNumber(model.weeksRemaining)} frame weeks remain. About ${remainingYears} years, if life is generous.`;
}

function renderMilestones(model) {
  milestoneTrack.innerHTML = "";

  const fragment = document.createDocumentFragment();

  model.milestones.forEach((milestone) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "milestone-chip";
    button.dataset.index = String(milestone.index);
    button.style.setProperty("--accent", milestone.color);
    button.setAttribute("aria-label", `${milestone.title}, age ${milestone.ageLabel}`);
    button.innerHTML = `
      <span class="milestone-age">${milestone.ageLabel}</span>
      <span class="milestone-copy">
        <strong>${milestone.title}</strong>
        <span>${milestone.detail}</span>
      </span>
    `;
    fragment.appendChild(button);
  });

  milestoneTrack.appendChild(fragment);
}

function handleMilestoneClick(event) {
  const button = event.target.closest(".milestone-chip");
  if (!button || !milestoneTrack.contains(button)) return;

  const cell = grid.querySelector(`[data-index="${button.dataset.index}"]`);
  if (!cell) return;

  cell.focus();
  cell.scrollIntoView({ block: "nearest", inline: "nearest" });
  setSelectedCell(cell);
  hideTooltip();
}

function handleCellHover(event) {
  const cell = event.target.closest(".week");
  if (!cell || !grid.contains(cell)) return;

  setSelectedCell(cell);
  showTooltip(cell, event);
}

function handleCellOut(event) {
  if (!event.relatedTarget || !grid.contains(event.relatedTarget)) {
    hideTooltip();
  }
}

function handleCellClick(event) {
  const cell = event.target.closest(".week");
  if (!cell || !grid.contains(cell)) return;

  setSelectedCell(cell);
  showTooltip(cell, event);
}

function handleGridKeydown(event) {
  const cell = event.target.closest(".week");
  if (!cell) return;

  const index = Number(cell.dataset.index);
  let nextIndex = index;

  if (event.key === "ArrowRight") nextIndex += 1;
  if (event.key === "ArrowLeft") nextIndex -= 1;
  if (event.key === "ArrowDown") nextIndex += 52;
  if (event.key === "ArrowUp") nextIndex -= 52;

  if (nextIndex !== index) {
    event.preventDefault();
    const nextCell = grid.querySelector(`[data-index="${clamp(nextIndex, 0, currentModel.totalWeeks - 1)}"]`);
    if (nextCell) {
      nextCell.focus();
      setSelectedCell(nextCell);
    }
  }
}

function setSelectedCell(cell) {
  if (selectedCell) {
    selectedCell.classList.remove("is-selected");
    selectedCell.tabIndex = -1;
  }

  selectedCell = cell;
  selectedCell.classList.add("is-selected");
  selectedCell.tabIndex = 0;
  const index = Number(cell.dataset.index);
  updateActiveMilestone(index);
  updateSelectedWeek(index);
}

function updateActiveMilestone(index) {
  milestoneTrack.querySelectorAll(".milestone-chip").forEach((button) => {
    button.classList.toggle("is-active", Number(button.dataset.index) === index);
  });
}

function updateSelectedWeek(index) {
  if (index === null || !currentModel) {
    selectedWeek.innerHTML = "<strong>Week details</strong><span>No week selected.</span>";
    updateActiveMilestone(-1);
    return;
  }

  const info = getWeekInfo(index, currentModel);
  selectedWeek.innerHTML = renderWeekDetails(info);
}

function showTooltip(cell, event) {
  const info = getWeekInfo(Number(cell.dataset.index), currentModel);
  tooltip.innerHTML = renderWeekDetails(info);
  tooltip.setAttribute("aria-hidden", "false");
  tooltip.classList.add("is-visible");
  positionTooltip(event);
}

function renderWeekDetails(info) {
  const milestoneText = info.milestones.length
    ? `<span class="milestone-note">Milestone: ${info.milestones.map((milestone) => `${milestone.title}: ${milestone.detail}`).join(" + ")}</span>`
    : "";

  return `<strong>${info.title}</strong><span>${info.ageLabel}</span><span>${info.range}</span><span>${info.status}</span>${milestoneText}`;
}

function hideTooltip() {
  tooltip.classList.remove("is-visible");
  tooltip.setAttribute("aria-hidden", "true");
}

function positionTooltip(event) {
  if (!tooltip.classList.contains("is-visible")) return;

  const padding = 14;
  const rect = tooltip.getBoundingClientRect();
  const x = Math.min(event.clientX + 16, window.innerWidth - rect.width - padding);
  const y = Math.min(event.clientY + 16, window.innerHeight - rect.height - padding);

  tooltip.style.left = `${Math.max(padding, x)}px`;
  tooltip.style.top = `${Math.max(padding, y)}px`;
}

function getWeekInfo(index, model) {
  const milestones = getMilestonesAtIndex(index, model);

  if (!model.hasBirthdate) {
    return {
      weekNumber: index + 1,
      title: `Week ${formatNumber(index + 1)} of ${formatNumber(model.totalWeeks)}`,
      ageLabel: `Age about ${Math.floor(index / 52)}`,
      range: "No calendar date yet",
      status: "Waiting for a birthdate",
      milestones,
    };
  }

  const { weekStart, weekEnd } = getDateRangeForFrameWeek(model.startDate, index);
  const status = getStatus(index, model);

  return {
    weekNumber: index + 1,
    title: `Week ${formatNumber(index + 1)} of ${formatNumber(model.totalWeeks)}`,
    ageLabel: `Age ${formatAgeAtWeek(model.startDate, weekStart)}`,
    range: `${dateFormatter.format(weekStart)} - ${dateFormatter.format(weekEnd)}`,
    status,
    milestones,
  };
}

function getStatus(index, model) {
  if (!model.hasBirthdate) return "Waiting for a birthdate";
  if (index < model.weeksLived) return "Already lived";
  if (index === model.currentWeek) return "This week";
  return "Still ahead";
}

function formatAgeAtWeek(birthDate, targetDate) {
  const years = completedYearsBetween(birthDate, targetDate);
  const lastBirthday = addYears(birthDate, years);
  const extraWeeks = Math.max(0, Math.floor((targetDate - lastBirthday) / MS_PER_WEEK));

  if (years === 0) {
    return `${extraWeeks} ${pluralize("week", extraWeeks)}`;
  }

  return `${years} ${pluralize("year", years)}, ${extraWeeks} ${pluralize("week", extraWeeks)}`;
}

function formatCurrentAge(birthDate, targetDate) {
  if (birthDate > targetDate) return "Not yet";

  const years = completedYearsBetween(birthDate, targetDate);
  const birthdayThisYear = addYears(birthDate, years);
  const daysSinceBirthday = Math.floor((targetDate - birthdayThisYear) / MS_PER_DAY);
  const weeks = Math.floor(daysSinceBirthday / 7);

  return `${years}y ${weeks}w`;
}

function formatMilestoneAge(age) {
  if (Number.isInteger(age)) {
    return String(age);
  }

  return age.toFixed(1);
}

function completedYearsBetween(startDate, targetDate) {
  let years = targetDate.getFullYear() - startDate.getFullYear();
  const anniversary = addYears(startDate, years);

  if (anniversary > targetDate) {
    years -= 1;
  }

  return Math.max(0, years);
}

function parseInputDate(value) {
  if (!value) return null;

  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;

  return startOfLocalDay(new Date(year, month - 1, day));
}

function toInputDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getFrameWeekAtDate(startDate, targetDate) {
  if (targetDate <= startDate) return 0;

  const endDate = addYears(startDate, LIFE_YEARS);
  if (targetDate >= endDate) return TOTAL_WEEKS;

  const years = completedYearsBetween(startDate, targetDate);
  const yearStart = addYears(startDate, years);
  const nextYearStart = addYears(startDate, years + 1);
  const yearProgress = (targetDate - yearStart) / (nextYearStart - yearStart);

  return clamp(Math.floor((years + yearProgress) * WEEKS_PER_YEAR), 0, TOTAL_WEEKS);
}

function getDateRangeForFrameWeek(startDate, index) {
  const safeIndex = clamp(index, 0, TOTAL_WEEKS - 1);
  const year = Math.floor(safeIndex / WEEKS_PER_YEAR);
  const weekInYear = safeIndex % WEEKS_PER_YEAR;
  const yearStart = addYears(startDate, year);
  const nextYearStart = addYears(startDate, year + 1);
  const daysInYear = Math.round((nextYearStart - yearStart) / MS_PER_DAY);
  const startOffset = Math.floor((weekInYear / WEEKS_PER_YEAR) * daysInYear);
  const endOffset = Math.max(startOffset, Math.floor(((weekInYear + 1) / WEEKS_PER_YEAR) * daysInYear) - 1);

  return {
    weekStart: addDays(yearStart, startOffset),
    weekEnd: addDays(yearStart, endOffset),
  };
}

function getDateAtAge(startDate, age) {
  if (age >= LIFE_YEARS) {
    return addYears(startDate, LIFE_YEARS);
  }

  const wholeYears = Math.floor(age);
  const fractionalYear = age - wholeYears;
  const base = addYears(startDate, wholeYears);

  if (!fractionalYear) {
    return base;
  }

  const nextBirthday = addYears(base, 1);
  const daysInYear = Math.round((nextBirthday - base) / MS_PER_DAY);
  return addDays(base, Math.round(fractionalYear * daysInYear));
}

function addYears(date, years) {
  const next = new Date(date);
  next.setFullYear(next.getFullYear() + years);
  return startOfLocalDay(next);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return startOfLocalDay(next);
}

function startOfLocalDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
}

function today() {
  return startOfLocalDay(new Date());
}

function formatNumber(number) {
  return new Intl.NumberFormat().format(number);
}

function formatPercent(number) {
  if (number < 10 && number > 0) {
    return number.toFixed(1);
  }

  return Math.round(number).toString();
}

function pluralize(word, count) {
  return count === 1 ? word : `${word}s`;
}

function clamp(number, min, max) {
  return Math.min(Math.max(number, min), max);
}

function getPrivacyNote() {
  return storageAvailable
    ? "Your date stays in this browser."
    : "Storage is unavailable, but the grid still works.";
}

function getStoredBirthdate() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    storageAvailable = false;
    return null;
  }
}

function setStoredBirthdate(value) {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch (error) {
    storageAvailable = false;
  }
}

function removeStoredBirthdate() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    storageAvailable = false;
  }
}
