// A minimal stand-in for the Supabase client in job tests: records every chained call and answers
// when the chain is awaited. `respond` sees the table (or "rpc:<name>") and the calls made on it.

export type Call = { table: string; ops: [string, unknown[]][] };
export type Reply = { data?: unknown; error?: unknown; count?: number };

export const first = (c: Call) => c.ops[0]?.[0];
export const arg = (c: Call, op: string) => c.ops.find(([name]) => name === op)?.[1];

export function fakeDb(respond: (c: Call) => Reply) {
  const calls: Call[] = [];
  const chain = (call: Call): unknown => new Proxy({}, {
    get(_t, prop) {
      if (prop === "then") {
        const r = respond(call);
        const out = { data: r.data ?? null, error: r.error ?? null, count: r.count ?? null };
        return (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(out).then(ok, ko);
      }
      return (...args: unknown[]) => { call.ops.push([String(prop), args]); return chain(call); };
    },
  });
  const start = (table: string, ops: [string, unknown[]][] = []) => {
    const call = { table, ops };
    calls.push(call);
    return chain(call);
  };
  const client = {
    from: (table: string) => start(table),
    rpc: (name: string, args: unknown) => start(`rpc:${name}`, [["args", [args]]]),
  };
  return { calls, client };
}
