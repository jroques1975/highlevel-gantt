import {
  startOfMonth,
  addMonths,
  differenceInCalendarMonths,
  format,
  isValid,
} from 'date-fns';

/**
 * Returns { start, end } representing the first day of the
 * earliest start month and the first day of the month AFTER
 * the latest end month.
 */
export function getTimelineBounds(workstreams) {
  let minDate = null;
  let maxDate = null;

  for (const ws of workstreams) {
    for (const task of ws.tasks) {
      if (!minDate || task.startDate < minDate) minDate = task.startDate;
      if (!maxDate || task.endDate > maxDate) maxDate = task.endDate;
    }
  }

  if (!minDate || !maxDate) return null;

  return {
    start: startOfMonth(minDate),
    // The end of the timeline is the first day of the month after the last end month
    end: startOfMonth(addMonths(maxDate, 1)),
  };
}

/**
 * Returns an array of Date objects, one per month from start (inclusive)
 * to end (exclusive).
 */
export function getMonths(start, end) {
  const months = [];
  let current = startOfMonth(start);
  while (current < end) {
    months.push(current);
    current = addMonths(current, 1);
  }
  return months;
}

/**
 * Convert a date to an X coordinate within [0, chartWidth].
 * timelineStart and timelineEnd are Date objects (first of each boundary month).
 */
export function dateToX(date, timelineStart, timelineEnd, chartWidth) {
  const totalMs = timelineEnd.getTime() - timelineStart.getTime();
  if (totalMs === 0) return 0;
  const offsetMs = date.getTime() - timelineStart.getTime();
  return (offsetMs / totalMs) * chartWidth;
}

/**
 * Convert an X coordinate back to a date.
 */
export function xToDate(x, timelineStart, timelineEnd, chartWidth) {
  const totalMs = timelineEnd.getTime() - timelineStart.getTime();
  const ratio = Math.max(0, Math.min(1, x / chartWidth));
  return new Date(timelineStart.getTime() + ratio * totalMs);
}

/**
 * Format a month date for display in the header.
 * For monthly: "Mar", "Apr" etc. (short), with year on January.
 */
export function formatMonthLabel(date, index, showYear = false) {
  if (showYear || date.getMonth() === 0) {
    return format(date, "MMM ''yy");
  }
  return format(date, 'MMM');
}

/**
 * Pack tasks into the minimum number of non-overlapping rows.
 * Returns an array of row indices parallel to the tasks array.
 */
export function packTasksIntoRows(tasks) {
  if (!tasks || tasks.length === 0) return { numRows: 0, taskRows: [] };

  // Sort indices by start date
  const indices = tasks
    .map((_, i) => i)
    .sort((a, b) => tasks[a].startDate - tasks[b].startDate);

  const rowEndTimes = []; // tracks the end time of the last task in each row
  const taskRows = new Array(tasks.length).fill(0);

  for (const idx of indices) {
    const task = tasks[idx];
    const startMs = task.startDate.getTime();
    const endMs = task.endDate.getTime();

    let placed = false;
    for (let r = 0; r < rowEndTimes.length; r++) {
      if (rowEndTimes[r] <= startMs) {
        taskRows[idx] = r;
        rowEndTimes[r] = endMs;
        placed = true;
        break;
      }
    }

    if (!placed) {
      taskRows[idx] = rowEndTimes.length;
      rowEndTimes.push(endMs);
    }
  }

  return { numRows: rowEndTimes.length, taskRows };
}

/**
 * Format a date as "Mar 3, 2026" for the "We Are Here" label.
 */
export function formatWAHDate(date) {
  if (!isValid(date)) return '';
  return format(date, 'MMM d, yyyy');
}

/**
 * Format a Date for an <input type="date"> value (YYYY-MM-DD).
 */
export function toInputDate(date) {
  if (!isValid(date)) return '';
  return format(date, 'yyyy-MM-dd');
}

/**
 * Parse a "YYYY-MM-DD" string from <input type="date"> into a Date.
 */
export function fromInputDate(str) {
  if (!str) return null;
  const d = new Date(str + 'T00:00:00');
  return isValid(d) ? d : null;
}
