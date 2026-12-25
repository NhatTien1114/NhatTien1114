const dayMs = 86_400_000;
const emptyRun = () => ({ count: 0, start: null, end: null });

export function streaks(days) {
  const calendar = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let total = 0;
  let current = emptyRun();
  let longest = emptyRun();
  for (const { date, count } of calendar) {
    total += count;
    if (!count) continue;
    const consecutive = current.end && Date.parse(date) - Date.parse(current.end) === dayMs;
    current = {
      count: consecutive ? current.count + 1 : 1,
      start: consecutive ? current.start : date,
      end: date,
    };
    if (current.count > longest.count) longest = current;
  }
  if (calendar.length && current.end && Date.parse(calendar.at(-1).date) - Date.parse(current.end) > dayMs) {
    current = emptyRun();
  }
  return { total, current, longest };
}

export function languageShares(languages, limit = 6) {
  const sizes = Object.entries(languages)
    .filter(([, bytes]) => Number.isFinite(bytes) && bytes > 0)
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'en'));
  if (!sizes.length) return [];
  if (sizes.length > limit) {
    const tail = sizes.splice(limit - 1);
    sizes.push(['Other', tail.reduce((sum, [, bytes]) => sum + bytes, 0)]);
  }
  const total = sizes.reduce((sum, [, bytes]) => sum + bytes, 0);
  const shares = sizes.map(([name, bytes]) => {
    const exact = (100 * bytes) / total;
    const percent = Math.floor(exact);
    return { name, percent, remainder: exact - percent };
  });
  const spare = 100 - shares.reduce((sum, share) => sum + share.percent, 0);
  const ranked = [...shares].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < spare; i++) ranked[i].percent++;
  return shares.filter(s => s.percent > 0).map(({ name, percent }) => ({ name, percent }));
}
