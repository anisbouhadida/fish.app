type Page<T> = { data: T[] | null; count: number | null; error: unknown };

// The Data API can clamp a requested range to the project's row limit.
export async function readPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<Page<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  let total: number | undefined;
  do {
    const { data, count, error } = await fetchPage(rows.length, rows.length + 999);
    if (error) throw error;
    if (
      !data ||
      count === null ||
      (total !== undefined && total !== count) ||
      (!data.length && count > 0)
    ) {
      throw new Error('Incomplete review data. Reload to try again.');
    }
    rows.push(...data);
    total = count;
  } while (rows.length < total);
  return rows;
}
