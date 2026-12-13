(function (global) {
  'use strict';

  /**
   * MİZAN Ortak Hareket Durum ve Çıktı Şeması
   * Tüm spor ve egzersiz modüllerinin ürettiği standart veri sözleşmesini yönetir.
   */

  const RELIABILITY = {
    NONE: { code: 'none', label: 'Algılanmadı', score: 0 },
    LOW: { code: 'low', label: 'Düşük Güvenilirlik', score: 35 },
    MEDIUM: { code: 'medium', label: 'Orta Güvenilirlik', score: 70 },
    HIGH: { code: 'high', label: 'Yüksek Güvenilirlik', score: 95 }
  };

  /**
   * İki aşamalı gürültü filtresi: Ardışık N kare onaylanmadan durum geçişi yapmaz.
   */
  class PhaseDebouncer {
    constructor(requiredFrames) {
      this.requiredFrames = Math.max(1, requiredFrames || 2);
      this._candidate = null;
      this._streak = 0;
    }

    reset() {
      this._candidate = null;
      this._streak = 0;
    }

    confirm(candidateValue) {
      if (candidateValue === this._candidate) {
        this._streak++;
      } else {
        this._candidate = candidateValue;
        this._streak = 1;
      }
      return this._streak >= this.requiredFrames;
    }
  }

  function formatDurationClock(ms) {
    const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
    const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  function formatSecondsDecimal(ms) {
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) {
      return '--';
    }
    return `${(ms / 1000).toFixed(1)} sn`;
  }

  /**
   * Tüm analiz modülleri için tek biçimli sonuç nesnesi oluşturur.
   */
  function createStandardResult(fields) {
    const f = fields || {};
    return {
      moduleId: f.moduleId || '',
      moduleName: f.moduleName || '',
      category: f.category || 'exercise', // 'sport' | 'exercise'
      isStaticHold: Boolean(f.isStaticHold),
      active: Boolean(f.active),
      reliable: Boolean(f.reliable),
      reliabilityLevel: f.reliabilityLevel || (f.reliable ? 'high' : 'none'),
      reliabilityScore: typeof f.reliabilityScore === 'number' ? f.reliabilityScore : (f.reliable ? 85 : 0),
      reliabilityLabel: f.reliabilityLabel || (f.reliable ? 'Güvenilir' : 'Algılama yetersiz'),
      side: f.side || null,
      phase: f.phase || 'idle',
      phaseLabel: f.phaseLabel || 'Bekleniyor',
      counterLabel: f.counterLabel || 'Tamamlanan Tekrar',
      totalCount: typeof f.totalCount === 'number' ? f.totalCount : 0,
      completedReps: typeof f.completedReps === 'number' ? f.completedReps : 0,
      faultyReps: typeof f.faultyReps === 'number' ? f.faultyReps : 0,
      partialReps: typeof f.partialReps === 'number' ? f.partialReps : 0,
      elapsedMs: typeof f.elapsedMs === 'number' ? f.elapsedMs : 0,
      goodFormMs: typeof f.goodFormMs === 'number' ? f.goodFormMs : 0,
      badFormMs: typeof f.badFormMs === 'number' ? f.badFormMs : 0,
      avgRepDurationMs: typeof f.avgRepDurationMs === 'number' ? f.avgRepDurationMs : 0,
      lastIntervalMs: typeof f.lastIntervalMs === 'number' ? f.lastIntervalMs : 0,
      formCode: f.formCode || 'idle',
      formLabel: f.formLabel || 'Analiz bekleniyor',
      formTone: f.formTone || 'neutral', // 'good' | 'warn' | 'bad' | 'neutral'
      warning: f.warning || '',
      cameraGuidance: f.cameraGuidance || '',
      metrics: Array.isArray(f.metrics) ? f.metrics : [],
      event: f.event || null
    };
  }

  global.MizanMovementState = {
    RELIABILITY: RELIABILITY,
    PhaseDebouncer: PhaseDebouncer,
    formatDurationClock: formatDurationClock,
    formatSecondsDecimal: formatSecondsDecimal,
    createStandardResult: createStandardResult
  };
})(window);
