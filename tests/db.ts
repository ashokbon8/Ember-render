import { DatabaseSync } from "node:sqlite";
export function fixture() {
  const db = new DatabaseSync(":memory:");
  function prepare(sql: string) {
    const q = db.prepare(sql);
    function bind(...values: (string | number)[]) {
      return {
        first: () => q.get(...values),
        run: () => ({ meta: q.run(...values) }),
      };
    }
    return { bind, ...bind() };
  }
  return {
    prepare,
    batch: (qs: { run: () => unknown }[]) => qs.map((x) => x.run()),
  };
}
