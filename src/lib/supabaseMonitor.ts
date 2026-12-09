// Development-only Supabase egress & request frequency monitor
// Never logs sensitive patient PII or credentials.

export interface TableMetric {
  table: string;
  calls: number;
  totalBytes: number;
  lastCallAt: number;
}

const metricsMap = new Map<string, TableMetric>();

export const trackSupabaseEgress = (table: string, rowsOrPayload: unknown): void => {
  if (!import.meta.env.DEV) return;
  try {
    const serialized = rowsOrPayload ? JSON.stringify(rowsOrPayload) : '';
    const bytes = new Blob([serialized]).size;
    const prev = metricsMap.get(table) || { table, calls: 0, totalBytes: 0, lastCallAt: 0 };
    metricsMap.set(table, {
      table,
      calls: prev.calls + 1,
      totalBytes: prev.totalBytes + bytes,
      lastCallAt: Date.now()
    });
  } catch {
    // Ignore serialization errors in monitor
  }
};

export const getSupabaseEgressReport = (): TableMetric[] => {
  return Array.from(metricsMap.values()).sort((a, b) => b.totalBytes - a.totalBytes);
};

export const resetSupabaseEgressMetrics = (): void => {
  metricsMap.clear();
};

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as any).__getSupabaseMetrics = () => {
    const report = getSupabaseEgressReport();
    const totalKB = (report.reduce((s, r) => s + r.totalBytes, 0) / 1024).toFixed(2);
    console.table(
      report.map((r) => ({
        Table: r.table,
        Calls: r.calls,
        'Total KB': (r.totalBytes / 1024).toFixed(2),
        'Avg KB/Call': r.calls ? (r.totalBytes / r.calls / 1024).toFixed(2) : '0.00'
      }))
    );
    console.info(`[Supabase Monitor] Total measured egress: ${totalKB} KB across ${report.reduce((s, r) => s + r.calls, 0)} calls`);
    return report;
  };
  (window as any).__resetSupabaseMetrics = resetSupabaseEgressMetrics;
}
