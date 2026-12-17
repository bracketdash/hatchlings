const squares = document.querySelectorAll(".row > button");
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

// Where each of the 43 squares sits: rows of 6, 6, 7, 7, 7, 7 and 3.
const ROW_LENGTHS = [6, 6, 7, 7, 7, 7, 3];
const places = ROW_LENGTHS.flatMap((length, row) => Array.from({ length }, (_, col) => ({ row, col })));
const indexAt = (row, col) => places.findIndex((p) => p.row === row && p.col === col);

function renderSolution() {
  const dateSolutions = solutions[selectedDate];
  const solution = dateSolutions[selectedIndex];
  showing.innerHTML = getShowingText(dateSolutions.length);
  for (let i = 0; i < 43; i++) {
    const square = squares[i];
    const { row, col } = places[i];
    square.className = "hl-plain";
    // The two squares left showing are the date.
    if (solution[i] === "O") square.setAttribute("aria-current", "date");
    else square.removeAttribute("aria-current");
    if (solution[i] !== "O") {
      square.classList.add("covered");
      square.dataset.piece = solution[i];
    } else {
      delete square.dataset.piece;
    }
    // A groove wherever the next square isn't part of the same piece,
    // the edge of the board included, so every piece is inset alike.
    const differs = (r, c) => {
      const j = indexAt(r, c);
      return j < 0 || solution[j] !== solution[i];
    };
    if (differs(row - 1, col)) square.classList.add("top");
    if (differs(row, col + 1)) square.classList.add("right");
    if (differs(row + 1, col)) square.classList.add("bottom");
    if (differs(row, col - 1)) square.classList.add("left");
    // Where the groove turns an inside corner of a piece, fill that corner too.
    for (const [dr, dc, name] of [[-1, -1, "top-left"], [-1, 1, "top-right"], [1, -1, "bottom-left"], [1, 1, "bottom-right"]]) {
      if (!differs(row + dr, col) && !differs(row, col + dc) && differs(row + dr, col + dc)) square.classList.add(name);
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
