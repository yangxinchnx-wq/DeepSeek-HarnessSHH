// Preloaded into the profiled dsh process: exit gracefully after N ms so --cpu-prof flushes.
const ms = Number(process.env.PROBE_EXIT_MS || 25000);
setTimeout(() => process.exit(0), ms);
