(function (global) {
  'use strict';

  /**
   * MİZAN Ortak Tekrar, Süre ve Hareket Geçmişi Sayacı
   * Yanlış çift sayımları önler; ortalama tekrar süresini, atışlar arası süreyi
   * ve formda kalma süresini gerçek kamera verisinden hesaplar.
   */
  class RepetitionCounter {
    constructor(options) {
      const opts = options || {};
      this.minInterEventMs = typeof opts.minInterEventMs === 'number' ? opts.minInterEventMs : 550;
      this.reset();
    }

    reset() {
      this.totalCount = 0;
      this.completedReps = 0;
      this.faultyReps = 0;
      this.partialReps = 0;

      this.goodFormMs = 0;
      this.badFormMs = 0;
      this.lastTickMs = null;

      this.repDurationsMs = [];
      this.intervalsMs = [];
      this.lastEventAtMs = null;
      this.lastIntervalMs = 0;
      this.history = [];
    }

    /**
     * Formda kalma veya bozulma süresini yalnızca güvenilir karelerde biriktirir.
     */
    accumulateFormTime(nowMs, isReliable, isGoodForm) {
      if (this.lastTickMs === null || !isReliable) {
        this.lastTickMs = isReliable ? nowMs : null;
        return;
      }

      const dt = Math.max(0, Math.min(500, nowMs - this.lastTickMs));
      this.lastTickMs = nowMs;

      if (isGoodForm) {
        this.goodFormMs += dt;
      } else {
        this.badFormMs += dt;
      }
    }

    /**
     * Gerçekleşen bir hareketi veya tekrarı kaydeder.
     * Tek hareketin iki kez sayılmasını önlemek için minInterEventMs kontrolü uygular.
     */
    recordMovement(entry) {
      const e = entry || {};
      const nowMs = typeof e.nowMs === 'number' ? e.nowMs : Date.now();

      if (this.lastEventAtMs !== null && (nowMs - this.lastEventAtMs) < this.minInterEventMs) {
        return false;
      }

      let intervalMs = 0;
      if (this.lastEventAtMs !== null) {
        intervalMs = Math.max(0, nowMs - this.lastEventAtMs);
        this.intervalsMs.push(intervalMs);
      }
      this.lastEventAtMs = nowMs;
      this.lastIntervalMs = intervalMs;

      const outcome = e.outcome || 'completed'; // 'completed' | 'faulty' | 'partial' | 'detected'
      this.totalCount++;

      if (outcome === 'completed' || outcome === 'detected') {
        this.completedReps++;
      } else if (outcome === 'partial') {
        this.faultyReps++;
        this.partialReps++;
      } else {
        this.faultyReps++;
      }

      const durationMs = typeof e.durationMs === 'number' && e.durationMs > 0 ? Math.round(e.durationMs) : 0;
      if (durationMs > 0) {
        this.repDurationsMs.push(durationMs);
      }

      const record = {
        index: this.history.length + 1,
        timestampIso: new Date(nowMs).toISOString(),
        elapsedMs: typeof e.elapsedMs === 'number' ? Math.round(e.elapsedMs) : 0,
        moduleId: e.moduleId || '',
        moduleName: e.moduleName || '',
        outcome: outcome,
        outcomeLabel: e.outcomeLabel || (outcome === 'completed' ? 'Doğru Tekrar' : (outcome === 'detected' ? 'Algılanan Hareket' : 'Hatalı / Yarım')),
        durationMs: durationMs,
        intervalMs: Math.round(intervalMs),
        formLabel: e.formLabel || '',
        detail: e.detail || ''
      };

      this.history.push(record);
      return record;
    }

    getAverageRepDurationMs() {
      if (!this.repDurationsMs.length) return 0;
      const sum = this.repDurationsMs.reduce(function (acc, val) { return acc + val; }, 0);
      return Math.round(sum / this.repDurationsMs.length);
    }

    getAverageIntervalMs() {
      if (!this.intervalsMs.length) return 0;
      const sum = this.intervalsMs.reduce(function (acc, val) { return acc + val; }, 0);
      return Math.round(sum / this.intervalsMs.length);
    }

    getSnapshot() {
      return {
        totalCount: this.totalCount,
        completedReps: this.completedReps,
        faultyReps: this.faultyReps,
        partialReps: this.partialReps,
        goodFormMs: Math.round(this.goodFormMs),
        badFormMs: Math.round(this.badFormMs),
        avgRepDurationMs: this.getAverageRepDurationMs(),
        lastIntervalMs: Math.round(this.lastIntervalMs),
        avgIntervalMs: this.getAverageIntervalMs(),
        history: this.history.slice()
      };
    }
  }

  global.MizanRepetitionCounter = RepetitionCounter;
})(window);
