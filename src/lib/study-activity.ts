// Shared by the browser timer and the API. Only elapsed seconds are accepted;
// the server assigns both the recording time and the Shanghai calendar date.
export const STUDY_PULSE_MS = 25_000;
export const STUDY_IDLE_MS = 90_000;
export const STUDY_MAX_SECONDS = 30;

const DAY_MS = 86_400_000;
const SHANGHAI_MS = 8 * 3_600_000;

export function isStudyPath(path: string) {
  if (path.length > 300 || /[?#]/.test(path)) return false;
  return /^\/learn\/(?!guest(?:\/|$)|stages(?:\/|$))[^/]+(?:\/(?:guide|result))?$/.test(path) ||
    /^\/mock-tests\/special\/(?:past\/[^/]+|(?!past$)[^/]+)$/.test(path) ||
    /^\/course-center\/(?:english|math)-past-exams\/[^/]+$/.test(path) ||
    /^\/study-buddy\/(?:materials\/[^/]+|(?!materials$)[^/]+)$/.test(path);
}

export function studySecondsSince(cursor: number, lastInput: number, now: number) {
  const end = Math.min(now, lastInput + STUDY_IDLE_MS);
  return Math.max(0, Math.min(STUDY_MAX_SECONDS, Math.floor((end - cursor) / 1000)));
}

// Intervals are [start, end). A pulse exactly at midnight also seeds the new
// day's zero baseline so its first subsequent activity isn't dropped.
export function splitStudyPulse(seconds: number, receivedAt: Date) {
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > STUDY_MAX_SECONDS) {
    throw new RangeError("Invalid study heartbeat");
  }
  const end = Math.floor(receivedAt.getTime() / 1000) * 1000;
  const date = Math.floor((end + SHANGHAI_MS) / DAY_MS) * DAY_MS;
  const midnight = date - SHANGHAI_MS;
  const today = Math.min(seconds, (end - midnight) / 1000);
  const ranges = [];
  if (today < seconds) {
    ranges.push({ date: new Date(date - DAY_MS), until: new Date(midnight), seconds: seconds - today });
  }
  ranges.push({ date: new Date(date), until: new Date(end), seconds: today });
  return ranges;
}
