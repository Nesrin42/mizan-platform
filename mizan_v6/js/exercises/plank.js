(function (global) {
  'use strict';

  /**
   * MİZAN Plank Statik Duruş Analizi Modülü
   * Toplam plank süresi, doğru formda kalma süresi, kalça hizası (düşme/yükselme)
   * ve form bozulma süresini gerçek zamanlı ölçer.
   */

  const DEFAULT_PLANK_CONFIG = {
    minVisibility: 0.5,
    minHorizontalSpan: 0.16,
    minAlignmentAngleDeg: 160,
    hipDeviationRatioThreshold: 0.045,
    faultConfirmFrames: 4,
    milestoneIntervalMs: 15000
  };

  const PHASE_LABELS = {
    idle: 'Bekleniyor',
    holding: 'Statik tutuş',
    broken: 'Form bozuldu'
  };

  class PlankAnalyzer {
    constructor(customConfig) {
      this.config = Object.assign({}, DEFAULT_PLANK_CONFIG, customConfig || {});
      this.counter = new global.MizanRepetitionCounter({ minInterEventMs: 1000 });
      this.reset();
    }

    reset() {
      this.counter.reset();
      this.phase = 'idle';
      this.side = null;
      this.reliable = false;
      this.reliabilityScore = 0;

      this.alignmentAngle = null;
      this.elbowAngle = null;
      this.totalHoldMs = 0;
      this._lastHoldTickMs = null;
      this._sagFrames = 0;
      this._pikeFrames = 0;
      this._startedNotified = false;
      this._nextMilestoneMs = this.config.milestoneIntervalMs;

      this.formCode = 'idle';
      this.formLabel = 'Analiz bekleniyor';
      this.formTone = 'neutral';
      this.warning = '';
      this._lastEvent = null;
    }

    update(params) {
      const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
      const isActive = Boolean(params.active);
      const elapsedMs = typeof params.elapsedMs === 'number' ? params.elapsedMs : 0;
      const pose = params.pose || null;
      const aspectRatio = typeof params.aspectRatio === 'number' && params.aspectRatio > 0 ? params.aspectRatio : 16 / 9;

      this._lastEvent = null;

      if (!isActive) {
        this.reliable = false;
        this.reliabilityScore = 0;
        this.alignmentAngle = null;
        this.elbowAngle = null;
        this._lastHoldTickMs = null;
        return this.getSnapshot(nowMs, false, elapsedMs);
      }

      if (!pose || !pose.personDetected || !pose.landmarks) {
        return this._handleLoss(nowMs, elapsedMs, 'Kişi kamera kadrajında algılanamadı.');
      }

      const body = global.MizanFormAnalyzer.evaluateFullBodySide(pose.landmarks, aspectRatio, {
        minVisibility: this.config.minVisibility,
        minHorizontalSpan: this.config.minHorizontalSpan
      });

      if (!body.reliable) {
        return this._handleLoss(nowMs, elapsedMs, body.reason);
      }

      this.side = body.side;
      this.alignmentAngle = body.alignmentAngle;
      this.elbowAngle = body.elbowAngle;
      this.reliable = true;
      this.reliabilityScore = body.score;
      this.warning = '';

      if (!body.isHorizontalSupportPosture) {
        this.phase = 'idle';
        this._lastHoldTickMs = null;
        this.formCode = 'waiting_posture';
        this.formLabel = 'Plank pozisyonu bekleniyor';
        this.formTone = 'warn';
        this.warning = 'Plank süresinin başlaması için yatay plank pozisyonuna geçin.';
        this.counter.accumulateFormTime(nowMs, false, false);
        return this.getSnapshot(nowMs, true, elapsedMs);
      }

      if (!this._startedNotified) {
        this._startedNotified = true;
        this._lastEvent = { catalogKey: 'plank_started', code: 'plank_started' };
      }

      // Plank toplam geçerli tutuş süresini güncelle
      if (this._lastHoldTickMs !== null) {
        const dt = Math.max(0, Math.min(500, nowMs - this._lastHoldTickMs));
        this.totalHoldMs += dt;
      }
      this._lastHoldTickMs = nowMs;

      // Kalça hizası değerlendirmesi
      const misaligned = body.alignmentAngle < this.config.minAlignmentAngleDeg;
      const isSag = misaligned && body.hipDeviationRatio > this.config.hipDeviationRatioThreshold;
      const isPike = misaligned && body.hipDeviationRatio < -this.config.hipDeviationRatioThreshold;

      if (isSag) {
        this._sagFrames++;
        this._pikeFrames = 0;
      } else if (isPike) {
        this._pikeFrames++;
        this._sagFrames = 0;
      } else {
        this._sagFrames = 0;
        this._pikeFrames = 0;
      }

      if (this._sagFrames >= this.config.faultConfirmFrames) {
        this.phase = 'broken';
        this.formCode = 'hip_sag';
        this.formLabel = 'Kalça düşmesi';
        this.formTone = 'bad';
        if (!this._lastEvent) this._lastEvent = { catalogKey: 'hip_sag', code: 'hip_sag' };
      } else if (this._pikeFrames >= this.config.faultConfirmFrames) {
        this.phase = 'broken';
        this.formCode = 'hip_pike';
        this.formLabel = 'Kalçanın aşırı yükselmesi';
        this.formTone = 'bad';
        if (!this._lastEvent) this._lastEvent = { catalogKey: 'hip_pike', code: 'hip_pike' };
      } else {
        this.phase = 'holding';
        this.formCode = 'good_form';
        this.formLabel = 'Doğru plank hizası';
        this.formTone = 'good';
      }

      this.counter.accumulateFormTime(nowMs, true, this.formCode === 'good_form');

      // Doğru formda kalma süresi dönüm noktası (15 sn, 30 sn...)
      if (this.formCode === 'good_form' && this.counter.goodFormMs >= this._nextMilestoneMs) {
        this._nextMilestoneMs += this.config.milestoneIntervalMs;
        if (!this._lastEvent) {
          this._lastEvent = { catalogKey: 'milestone', code: 'milestone' };
        }
      }

      return this.getSnapshot(nowMs, true, elapsedMs);
    }

    _handleLoss(nowMs, elapsedMs, reason) {
      this.reliable = false;
      this.reliabilityScore = 0;
      this.alignmentAngle = null;
      this.elbowAngle = null;
      this._lastHoldTickMs = null;
      this._sagFrames = 0;
      this._pikeFrames = 0;
      this.phase = 'idle';
      this.formCode = 'tracking_lost';
      this.formLabel = 'Kamera açısından algılama kaybı';
      this.formTone = 'warn';
      this.warning = reason;
      this.counter.accumulateFormTime(nowMs, false, false);
      return this.getSnapshot(nowMs, true, elapsedMs);
    }

    getSnapshot(nowMs, isActive, elapsedMs) {
      const c = this.counter.getSnapshot();
      const fmtClock = global.MizanMovementState.formatDurationClock;

      return global.MizanMovementState.createStandardResult({
        moduleId: 'plank',
        moduleName: 'Plank',
        category: 'exercise',
        isStaticHold: true,
        active: Boolean(isActive),
        reliable: this.reliable,
        reliabilityScore: this.reliabilityScore,
        reliabilityLabel: this.reliable ? `Güvenilir (%${this.reliabilityScore})` : 'Algılama yetersiz',
        side: this.side,
        phase: this.phase,
        phaseLabel: PHASE_LABELS[this.phase] || PHASE_LABELS.idle,
        counterLabel: 'Doğru Form Süresi',
        totalCount: Math.round(this.totalHoldMs / 1000),
        completedReps: Math.round(c.goodFormMs / 1000),
        faultyReps: Math.round(c.badFormMs / 1000),
        partialReps: 0,
        elapsedMs: elapsedMs || 0,
        goodFormMs: c.goodFormMs,
        badFormMs: c.badFormMs,
        avgRepDurationMs: 0,
        lastIntervalMs: 0,
        formCode: this.formCode,
        formLabel: this.formLabel,
        formTone: this.formTone,
        warning: this.warning,
        cameraGuidance: 'Omuz, kalça ve ayak bilekleri yan profilden tam görünecek şekilde konumlanın.',
        metrics: [
          { label: 'Toplam plank süresi', value: fmtClock(this.totalHoldMs) },
          { label: 'Doğru form süresi', value: fmtClock(c.goodFormMs) },
          { label: 'Form bozulma süresi', value: fmtClock(c.badFormMs) },
          { label: 'Kalça hizası açısı', value: this.alignmentAngle !== null ? `${this.alignmentAngle}°` : '--' }
        ],
        event: this._lastEvent
      });
    }
  }

  global.MizanExercises = global.MizanExercises || {};
  global.MizanExercises.PlankAnalyzer = PlankAnalyzer;
  global.MizanExercises.DEFAULT_PLANK_CONFIG = DEFAULT_PLANK_CONFIG;
})(window);
