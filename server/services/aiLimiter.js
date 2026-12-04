function parsePositiveInt(val, fallback) {
  const parsed = Number.parseInt(String(val || ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

class AsyncSemaphore {
  constructor(options = {}) {
    this.maxConcurrency = parsePositiveInt(
      options.maxConcurrency ?? process.env.AI_MAX_CONCURRENCY,
      8
    );
    this.maxQueueSize = parsePositiveInt(
      options.maxQueueSize ?? process.env.AI_MAX_QUEUE_SIZE,
      40
    );
    this.queueTimeoutMs = parsePositiveInt(
      options.queueTimeoutMs ?? process.env.AI_QUEUE_TIMEOUT_MS,
      15000
    );
    this.activeCount = 0;
    this.peakActive = 0;
    this.totalAcquired = 0;
    this.totalRejected = 0;
    this.queue = [];
  }

  configure(options = {}) {
    if (options.maxConcurrency !== undefined) {
      this.maxConcurrency = parsePositiveInt(options.maxConcurrency, 8);
    }
    if (options.maxQueueSize !== undefined) {
      this.maxQueueSize = parsePositiveInt(options.maxQueueSize, 40);
    }
    if (options.queueTimeoutMs !== undefined) {
      this.queueTimeoutMs = parsePositiveInt(options.queueTimeoutMs, 15000);
    }
  }

  resetStats() {
    this.peakActive = this.activeCount;
    this.totalAcquired = 0;
    this.totalRejected = 0;
  }

  getStats() {
    return {
      activeCount: this.activeCount,
      queueLength: this.queue.length,
      peakActive: this.peakActive,
      maxConcurrency: this.maxConcurrency,
      maxQueueSize: this.maxQueueSize,
      queueTimeoutMs: this.queueTimeoutMs,
      totalAcquired: this.totalAcquired,
      totalRejected: this.totalRejected,
    };
  }

  _createRelease() {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.activeCount = Math.max(0, this.activeCount - 1);
      this._drainNext();
    };
  }

  _drainNext() {
    while (this.activeCount < this.maxConcurrency && this.queue.length > 0) {
      const waiter = this.queue.shift();
      if (!waiter || waiter.settled) continue;

      waiter.settled = true;
      if (waiter.timer) clearTimeout(waiter.timer);
      if (waiter.signal && waiter.onAbort) {
        waiter.signal.removeEventListener("abort", waiter.onAbort);
      }

      this.activeCount += 1;
      if (this.activeCount > this.peakActive) {
        this.peakActive = this.activeCount;
      }
      this.totalAcquired += 1;
      waiter.resolve(this._createRelease());
    }
  }

  acquire(signal = null) {
    if (signal?.aborted) {
      const abortErr = new Error("AI request was aborted before starting.");
      abortErr.code = "AI_ABORTED";
      abortErr.name = "AbortError";
      return Promise.reject(abortErr);
    }

    if (this.activeCount < this.maxConcurrency) {
      this.activeCount += 1;
      if (this.activeCount > this.peakActive) {
        this.peakActive = this.activeCount;
      }
      this.totalAcquired += 1;
      return Promise.resolve(this._createRelease());
    }

    if (this.queue.length >= this.maxQueueSize) {
      this.totalRejected += 1;
      const overloadErr = new Error(
        "AI evaluation service is currently at capacity. Please retry shortly."
      );
      overloadErr.code = "AI_OVERLOADED";
      overloadErr.statusCode = 503;
      return Promise.reject(overloadErr);
    }

    return new Promise((resolve, reject) => {
      const waiter = {
        settled: false,
        resolve,
        reject,
        timer: null,
        signal,
        onAbort: null,
      };

      waiter.timer = setTimeout(() => {
        if (waiter.settled) return;
        waiter.settled = true;
        const idx = this.queue.indexOf(waiter);
        if (idx >= 0) this.queue.splice(idx, 1);
        if (signal && waiter.onAbort) {
          signal.removeEventListener("abort", waiter.onAbort);
        }
        this.totalRejected += 1;
        const queueErr = new Error(
          "AI evaluation queue wait timed out under load. Please retry shortly."
        );
        queueErr.code = "AI_OVERLOADED";
        queueErr.statusCode = 503;
        reject(queueErr);
      }, this.queueTimeoutMs);

      if (signal) {
        waiter.onAbort = () => {
          if (waiter.settled) return;
          waiter.settled = true;
          clearTimeout(waiter.timer);
          const idx = this.queue.indexOf(waiter);
          if (idx >= 0) this.queue.splice(idx, 1);
          const abortErr = new Error("AI request was aborted while queued.");
          abortErr.code = "AI_ABORTED";
          abortErr.name = "AbortError";
          reject(abortErr);
        };
        signal.addEventListener("abort", waiter.onAbort, { once: true });
      }

      this.queue.push(waiter);
    });
  }

  async run(fn, signal = null) {
    const release = await this.acquire(signal);
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

const aiSemaphore = new AsyncSemaphore();
const inFlightRequests = new Map();

function runSingleFlight(dedupeKey, fn) {
  if (!dedupeKey) {
    return fn();
  }

  const existing = inFlightRequests.get(dedupeKey);
  if (existing) {
    return existing;
  }

  const promise = Promise.resolve()
    .then(() => fn())
    .finally(() => {
      if (inFlightRequests.get(dedupeKey) === promise) {
        inFlightRequests.delete(dedupeKey);
      }
    });

  inFlightRequests.set(dedupeKey, promise);
  return promise;
}

module.exports = {
  AsyncSemaphore,
  aiSemaphore,
  runSingleFlight,
};
