type LiveTracePhase = {
  name: string;
  durationMs: number;
};

function roundDuration(value: number) {
  return Math.max(0, Math.round(value));
}

export class LiveRequestTrace {
  private readonly startedAt = performance.now();
  private readonly phases: LiveTracePhase[] = [];

  constructor(
    private readonly label: string,
    private readonly traceId = crypto.randomUUID().slice(0, 8),
  ) {}

  get id() {
    return this.traceId;
  }

  record(name: string, durationMs: number) {
    this.phases.push({
      name,
      durationMs: roundDuration(durationMs),
    });
  }

  async measure<T>(name: string, work: () => Promise<T> | T) {
    const phaseStartedAt = performance.now();

    try {
      return await work();
    } finally {
      this.record(name, performance.now() - phaseStartedAt);
    }
  }

  trackPromise<T>(name: string, promise: Promise<T>) {
    const phaseStartedAt = performance.now();

    return promise.finally(() => {
      this.record(name, performance.now() - phaseStartedAt);
    });
  }

  flush(metadata?: Record<string, string | number | boolean | null | undefined>) {
    const totalMs = roundDuration(performance.now() - this.startedAt);
    const phases = this.phases.map((phase) => `${phase.name}=${phase.durationMs}ms`).join(" ");
    const extras = metadata
      ? Object.entries(metadata)
          .filter(([, value]) => value !== undefined)
          .map(([key, value]) => `${key}=${value}`)
          .join(" ")
      : "";

    if (process.env.NODE_ENV === "production" && totalMs < 1800) {
      return;
    }

    console.info(
      `[live:${this.label}] trace=${this.traceId} total=${totalMs}ms${phases ? ` ${phases}` : ""}${extras ? ` ${extras}` : ""}`,
    );
  }
}

export function createLiveRequestTrace(label: string) {
  return new LiveRequestTrace(label);
}
