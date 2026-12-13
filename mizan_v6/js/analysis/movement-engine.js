(function (global) {
  'use strict';

  /**
   * MİZAN Ortak Hareket Analiz ve Sayaç Motoru
   * Tüm spor (Basketbol, Tenis, Dart) ve egzersiz (Şınav, Mekik, Plank) modüllerini
   * gerçek zamanlı kamera koordinatlarıyla besler, sonuçları standartlaştırır ve raporlar.
   */

  const STORAGE_KEY = 'mizan_v6_session_reports';

  const MODULE_ALIASES = {
    'Basketbol': 'basketball',
    'basketball': 'basketball',
    'Tenis': 'tennis',
    'tennis': 'tennis',
    'Dart': 'darts',
    'darts': 'darts',
    'Şınav': 'pushup',
    'pushup': 'pushup',
    'Mekik': 'situp',
    'situp': 'situp',
    'Plank': 'plank',
    'plank': 'plank'
  };

  class MovementEngine {
    constructor(options) {
      const opts = options || {};
      this.feedbackManager = opts.feedbackManager || null;
      this.analyzers = new Map();
      this.activeModuleId = 'pushup';
      this.isRunning = false;
      this.sessionStartMs = null;
      this.lastResult = null;
      this.savedReports = this._loadStoredReports();

      this._registerDefaultAnalyzers();
    }

    _registerDefaultAnalyzers() {
      const sports = global.MizanSports || {};
      const exercises = global.MizanExercises || {};

      if (typeof sports.BasketballAnalyzer === 'function') {
        this.registerAnalyzer('basketball', new sports.BasketballAnalyzer());
      }
      if (typeof sports.TennisAnalyzer === 'function') {
        this.registerAnalyzer('tennis', new sports.TennisAnalyzer());
      }
      if (typeof sports.DartsAnalyzer === 'function') {
        this.registerAnalyzer('darts', new sports.DartsAnalyzer());
      }
      if (typeof exercises.PushupAnalyzer === 'function') {
        this.registerAnalyzer('pushup', new exercises.PushupAnalyzer());
      }
      if (typeof exercises.SitupAnalyzer === 'function') {
        this.registerAnalyzer('situp', new exercises.SitupAnalyzer());
      }
      if (typeof exercises.PlankAnalyzer === 'function') {
        this.registerAnalyzer('plank', new exercises.PlankAnalyzer());
      }
    }

    registerAnalyzer(id, analyzerInstance) {
      if (id && analyzerInstance) {
        this.analyzers.set(id, analyzerInstance);
      }
    }

    resolveModuleId(nameOrId) {
      return MODULE_ALIASES[nameOrId] || 'pushup';
    }

    getActiveAnalyzer() {
      return this.analyzers.get(this.activeModuleId) || null;
    }

    setModule(nameOrId) {
      const nextId = this.resolveModuleId(nameOrId);
      if (nextId !== this.activeModuleId) {
        this.activeModuleId = nextId;
        this.resetSession();
      }
      return this.activeModuleId;
    }

    startSession(nowMs) {
      const ts = typeof nowMs === 'number' ? nowMs : Date.now();
      this.isRunning = true;
      this.sessionStartMs = ts;
      const analyzer = this.getActiveAnalyzer();
      if (analyzer && typeof analyzer.reset === 'function') {
        analyzer.reset();
      }
      if (this.feedbackManager) {
        this.feedbackManager.resetSession();
      }
      this.lastResult = this.getIdleSnapshot(ts, true);
      return this.lastResult;
    }

    stopSession(nowMs) {
      const ts = typeof nowMs === 'number' ? nowMs : Date.now();
      let finalReport = null;
      if (this.isRunning) {
        finalReport = this.generateReport(ts);
      }
      this.isRunning = false;
      this.sessionStartMs = null;

      const analyzer = this.getActiveAnalyzer();
      if (analyzer && typeof analyzer.update === 'function') {
        this.lastResult = analyzer.update({
          active: false,
          pose: null,
          hands: null,
          aspectRatio: 16 / 9,
          nowMs: ts,
          elapsedMs: 0
        });
      }
      if (this.feedbackManager) {
        this.feedbackManager.resetSession();
      }
      return finalReport;
    }

    resetSession() {
      const nowMs = Date.now();
      this.sessionStartMs = this.isRunning ? nowMs : null;
      const analyzer = this.getActiveAnalyzer();
      if (analyzer && typeof analyzer.reset === 'function') {
        analyzer.reset();
      }
      if (this.feedbackManager) {
        this.feedbackManager.resetSession();
      }
      this.lastResult = this.getIdleSnapshot(nowMs, this.isRunning);
      return this.lastResult;
    }

    /**
     * Kamera karesinden gelen gerçek MediaPipe verilerini aktif modüle iletir.
     */
    processFrame(frame) {
      const f = frame || {};
      const nowMs = typeof f.nowMs === 'number' ? f.nowMs : Date.now();
      const active = Boolean(f.active);

      if (active && !this.isRunning) {
        this.isRunning = true;
        this.sessionStartMs = nowMs;
      }

      const elapsedMs = (this.isRunning && this.sessionStartMs)
        ? Math.max(0, nowMs - this.sessionStartMs)
        : 0;

      const analyzer = this.getActiveAnalyzer();
      if (!analyzer || typeof analyzer.update !== 'function') {
        return this.getIdleSnapshot(nowMs, active);
      }

      const result = analyzer.update({
        active: active,
        pose: f.pose || null,
        hands: f.hands || null,
        aspectRatio: typeof f.aspectRatio === 'number' && f.aspectRatio > 0 ? f.aspectRatio : 16 / 9,
        nowMs: nowMs,
        elapsedMs: elapsedMs
      });

      this.lastResult = result;

      if (active && this.feedbackManager) {
        this.feedbackManager.handleAnalysisResult(result, f);
      }

      return result;
    }

    getIdleSnapshot(nowMs, isActive) {
      const analyzer = this.getActiveAnalyzer();
      const elapsedMs = (isActive && this.sessionStartMs) ? Math.max(0, nowMs - this.sessionStartMs) : 0;
      if (analyzer && typeof analyzer.getSnapshot === 'function') {
        return analyzer.getSnapshot(nowMs, Boolean(isActive), elapsedMs);
      }
      return global.MizanMovementState.createStandardResult({
        moduleId: this.activeModuleId,
        active: Boolean(isActive),
        elapsedMs: elapsedMs
      });
    }

    getCurrentDurationMs(nowMs) {
      if (!this.isRunning || !this.sessionStartMs) return 0;
      return Math.max(0, (nowMs || Date.now()) - this.sessionStartMs);
    }

    getMovementHistory() {
      const analyzer = this.getActiveAnalyzer();
      if (analyzer && analyzer.counter && typeof analyzer.counter.getSnapshot === 'function') {
        return analyzer.counter.getSnapshot().history;
      }
      return [];
    }

    /**
     * Antrenman sonunda gerçek verilerden oluşan tam rapor üretir.
     */
    generateReport(nowMs) {
      const ts = typeof nowMs === 'number' ? nowMs : Date.now();
      const snap = this.getIdleSnapshot(ts, this.isRunning);
      const analyzer = this.getActiveAnalyzer();
      const counterSnap = analyzer && analyzer.counter && typeof analyzer.counter.getSnapshot === 'function'
        ? analyzer.counter.getSnapshot()
        : {
            totalCount: snap.totalCount,
            completedReps: snap.completedReps,
            faultyReps: snap.faultyReps,
            partialReps: snap.partialReps,
            goodFormMs: snap.goodFormMs,
            badFormMs: snap.badFormMs,
            avgRepDurationMs: snap.avgRepDurationMs,
            lastIntervalMs: snap.lastIntervalMs,
            history: []
          };

      const totalSessionMs = this.sessionStartMs ? Math.max(0, ts - this.sessionStartMs) : snap.elapsedMs;

      return {
        id: `rep_${ts}_${snap.moduleId}`,
        createdAtIso: new Date(ts).toISOString(),
        createdAtLocal: new Date(ts).toLocaleString('tr-TR'),
        moduleId: snap.moduleId,
        moduleName: snap.moduleName,
        category: snap.category,
        counterLabel: snap.counterLabel,
        totalMovements: counterSnap.totalCount,
        completedReps: counterSnap.completedReps,
        faultyReps: counterSnap.faultyReps,
        partialReps: counterSnap.partialReps,
        durationMs: Math.round(totalSessionMs),
        avgRepDurationMs: counterSnap.avgRepDurationMs,
        lastIntervalMs: counterSnap.lastIntervalMs,
        goodFormMs: counterSnap.goodFormMs,
        badFormMs: counterSnap.badFormMs,
        history: counterSnap.history
      };
    }

    saveReport(report) {
      const r = report || this.generateReport();
      // Hiç hareket ve anlamlı süre yoksa boş raporu kaydetme
      if (!r || (r.durationMs < 2000 && r.totalMovements === 0 && r.goodFormMs === 0)) {
        return null;
      }
      this.savedReports.unshift(r);
      if (this.savedReports.length > 25) {
        this.savedReports = this.savedReports.slice(0, 25);
      }
      this._persistReports();
      return r;
    }

    getSavedReports() {
      return this.savedReports.slice();
    }

    clearSavedReports() {
      this.savedReports = [];
      this._persistReports();
    }

    exportReportCsv(report) {
      const r = report || this.generateReport();
      const fmt = global.MizanMovementState.formatDurationClock;
      const lines = [
        ['Rapor Alanı', 'Değer'],
        ['Tarih', r.createdAtLocal],
        ['Modül', r.moduleName],
        ['Toplam Hareket', String(r.totalMovements)],
        ['Tamamlanan Tekrar', String(r.completedReps)],
        ['Hatalı / Yarım Tekrar', String(r.faultyReps)],
        ['Antrenman Süresi', fmt(r.durationMs)],
        ['Ortalama Tekrar Süresi', r.avgRepDurationMs > 0 ? `${(r.avgRepDurationMs / 1000).toFixed(2)} sn` : '--'],
        ['Formda Kalma Süresi', fmt(r.goodFormMs)],
        [],
        ['#', 'Zaman', 'Sonuç', 'Süre (sn)', 'Aralık (sn)', 'Form', 'Detay']
      ];

      (r.history || []).forEach(function (item) {
        lines.push([
          String(item.index),
          fmt(item.elapsedMs),
          item.outcomeLabel,
          item.durationMs > 0 ? (item.durationMs / 1000).toFixed(2) : '--',
          item.intervalMs > 0 ? (item.intervalMs / 1000).toFixed(2) : '--',
          item.formLabel,
          item.detail
        ]);
      });

      return lines.map(function (row) {
        return row.map(function (cell) {
          const safe = String(cell || '').replace(/"/g, '""');
          return `"${safe}"`;
        }).join(',');
      }).join('\n');
    }

    buildPrintableReportHtml(report) {
      const r = report || this.generateReport();
      const fmt = global.MizanMovementState.formatDurationClock;
      const historyRows = (r.history || []).map(function (item) {
        return `<tr>
          <td>${item.index}</td>
          <td>${fmt(item.elapsedMs)}</td>
          <td>${item.outcomeLabel}</td>
          <td>${item.durationMs > 0 ? (item.durationMs / 1000).toFixed(2) + ' sn' : '--'}</td>
          <td>${item.intervalMs > 0 ? (item.intervalMs / 1000).toFixed(2) + ' sn' : '--'}</td>
          <td>${item.formLabel}</td>
          <td>${item.detail}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="7">Bu oturumda tamamlanan hareket kaydı bulunmuyor.</td></tr>';

      return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>MİZAN Antrenman Raporu - ${r.moduleName}</title>
        <style>body{font-family:Inter,Arial,sans-serif;padding:28px;color:#142235}h1{margin:0 0 6px}p{color:#5a6b80;margin:0 0 20px}
        .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:20px}.box{border:1px solid #d5e0ec;border-radius:10px;padding:12px}
        .box span{display:block;font-size:11px;color:#5a6b80}.box strong{font-size:18px}table{width:100%;border-collapse:collapse;font-size:12px}
        th,td{border:1px solid #d5e0ec;padding:8px;text-align:left}th{background:#f0f5fa}.note{margin-top:18px;font-size:11px;color:#5a6b80}</style></head>
        <body><h1>MİZAN Antrenman Raporu — ${r.moduleName}</h1><p>Tarih: ${r.createdAtLocal}</p>
        <div class="grid">
          <div class="box"><span>Toplam Hareket</span><strong>${r.totalMovements}</strong></div>
          <div class="box"><span>Tamamlanan Tekrar</span><strong>${r.completedReps}</strong></div>
          <div class="box"><span>Hatalı / Yarım Tekrar</span><strong>${r.faultyReps}</strong></div>
          <div class="box"><span>Antrenman Süresi</span><strong>${fmt(r.durationMs)}</strong></div>
          <div class="box"><span>Ortalama Tekrar Süresi</span><strong>${r.avgRepDurationMs > 0 ? (r.avgRepDurationMs / 1000).toFixed(2) + ' sn' : '--'}</strong></div>
          <div class="box"><span>Formda Kalma Süresi</span><strong>${fmt(r.goodFormMs)}</strong></div>
        </div>
        <h3>Hareket Geçmişi</h3>
        <table><thead><tr><th>#</th><th>Zaman</th><th>Sonuç</th><th>Süre</th><th>Aralık</th><th>Form</th><th>Detay</th></tr></thead>
        <tbody>${historyRows}</tbody></table>
        <p class="note">Not: Bu rapor MİZAN deneysel teknik değerlendirme çıktısıdır; tıbbi değerlendirme içermez.</p>
        </body></html>`;
    }

    _loadStoredReports() {
      try {
        if (typeof global.localStorage === 'undefined') return [];
        const raw = global.localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (_err) {
        return [];
      }
    }

    _persistReports() {
      try {
        if (typeof global.localStorage === 'undefined') return;
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.savedReports));
      } catch (_err) {
        // depolama limiti aşılırsa yoksay
      }
    }
  }

  global.MizanMovementEngine = {
    MovementEngine: MovementEngine
  };
})(window);
