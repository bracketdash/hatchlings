const squares = document.querySelectorAll(".row > div");
const prevButton = document.querySelector(".prev");
const nextButton = document.querySelector(".next");
const showing = document.querySelector(".showing");

const months = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

function getToday() {
  const todayDate = new Date();
  return months[todayDate.getMonth()] + todayDate.getDate();
}

let selectedDate = getToday();
let selectedIndex = 0;

function getShowingText(total) {
  const monthFirstLetter = selectedDate.substring(0, 1);
  const monthRemaining = selectedDate.substring(1, 3).toLowerCase();
  const prettyMonth = monthFirstLetter + monthRemaining;
  const prettyDate = prettyMonth + " " + selectedDate.substring(3);
  return `${prettyDate}: solution ${selectedIndex + 1} of ${total}`;
}

const rowStops = [6, 12, 19, 26, 33, 40, 43];

function renderSolution() {
  const dateSolutions = solutions[selectedDate];
  const solution = dateSolutions[selectedIndex];
  showing.innerHTML = getShowingText(dateSolutions.length);
  for (let i = 0; i < 43; i++) {
    const square = squares[i];
    let row = 0;
    let col = i;
    rowStops.some((stop) => {
      if (i >= stop) {
        row++;
        col = i - stop;
      } else {
        return true;
      }
    });
    square.className = "";
    if (solution[i] !== "O") {
      square.classList.add("covered");
      square.dataset.piece = solution[i];
    } else {
      delete square.dataset.piece;
    }
    if (
      row > 0 &&
      i !== 18 &&
      ((row !== 2 &&
        solution[i] !== solution[i - (rowStops[row] - rowStops[row - 1])]) ||
        (row === 2 && solution[i] !== solution[i - 6]))
    ) {
      square.classList.add("top");
    }
    if (
      !(col === 5 || col === rowStops[row] - rowStops[row - 1] - 1) &&
      solution[i] !== solution[i + 1]
    ) {
      square.classList.add("right");
    }
    if (
      i < 37 &&
      ((row > 0 &&
        solution[i] !== solution[i + (rowStops[row] - rowStops[row - 1])]) ||
        (i < 6 && solution[i] !== solution[i + 6]))
    ) {
      square.classList.add("bottom");
    }
    if (col > 0 && solution[i] !== solution[i - 1]) {
      square.classList.add("left");
    }
  }
}

// Days in each month (February counts the 29th, which a calendar can show).
const monthLengths = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// The date a tap leads to: a month keeps the day where it can and otherwise
// moves to that month's last day; a day the month doesn't have is ignored.
function dateAfterTap(date, text) {
  const month = date.substring(0, 3);
  const day = parseInt(date.substring(3), 10);
  if (months.includes(text)) {
    return text + Math.min(day, monthLengths[months.indexOf(text)]);
  }
  const newDay = parseInt(text, 10);
  if (newDay >= 1 && newDay <= monthLengths[months.indexOf(month)]) {
    return month + newDay;
  }
  return date;
}

function handleClickSquare({ target }) {
  const newDate = dateAfterTap(selectedDate, target.textContent.trim());
  if (newDate !== selectedDate && solutions[newDate]) {
    selectedDate = newDate;
    selectedIndex = 0;
    renderSolution();
  }
}

function handleClickNav(direction) {
  const newIndex = selectedIndex + direction;
  const max = solutions[selectedDate].length - 1;
  if (newIndex > max) {
    selectedIndex = 0;
  } else if (newIndex < 0) {
    selectedIndex = max;
  } else {
    selectedIndex = newIndex;
  }
  renderSolution();
}

squares.forEach((square) => {
  square.addEventListener("click", handleClickSquare);
});

prevButton.addEventListener("click", () => handleClickNav(-1));
nextButton.addEventListener("click", () => handleClickNav(1));

renderSolution();
