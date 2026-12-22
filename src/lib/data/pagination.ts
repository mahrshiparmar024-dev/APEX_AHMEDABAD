/** PostgREST defaults to 1,000 rows. Never silently truncate a roster or bracket. */
export async function readAllRows<T>(query: {
  range(from: number, to: number): PromiseLike<{ data: T[] | null; error: unknown }>;
}): Promise<{ data: T[]; error: null }> {
  const data: T[] = [];
  const size = 500;
  for (let start = 0; ; start += size) {
    const page = await query.range(start, start + size - 1);
    if (page.error || !page.data) throw new Error("Database page unavailable");
    data.push(...page.data);
    if (page.data.length < size) return { data, error: null };
  }
}
