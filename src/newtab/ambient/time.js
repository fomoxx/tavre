export function remainingTime(session, now) {
  if (!session) return 0;
  return Math.min(session.duration, Math.max(0, session.until ? session.until - now : session.paused));
}

export function parseSession(value) {
  try {
    const data = JSON.parse(value);
    if (!Number.isSafeInteger(data?.duration) || data.duration < 60000 || data.duration > 99 * 60000) return null;
    if (Number.isSafeInteger(data.until) && data.until > 0) return { duration: data.duration, until: data.until };
    if (Number.isSafeInteger(data.paused) && data.paused > 0 && data.paused <= data.duration)
      return { duration: data.duration, paused: data.paused };
  } catch {
    // A damaged or incomplete entry is treated as an idle timer.
  }
  return null;
}

const pad = (value) => String(value).padStart(2, '0');
export function clockText(date, session) {
  if (!session) return pad(date.getHours()) + ':' + pad(date.getMinutes());
  const seconds = Math.ceil(remainingTime(session, date.getTime()) / 1000);
  return pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60);
}
