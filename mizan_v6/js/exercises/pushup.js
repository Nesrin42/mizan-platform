(function (global) {
  'use strict';

  /**
   * MİZAN Şınav Sayacı ve Form Analizi Modülü
   * Dirsek açısı ve omuz-kalça-ayak bileği hizalamasını gerçek zamanlı izler.
   * Aşamalar: Başlangıç -> İniş -> Alt nokta -> Yükseliş.
   * Doğru tekrar, hatalı formdaki tekrar ve yarım şınavları ayrı sayar.
   */

  const DEFAULT_PUSHUP_CONFIG = {
    // Eklem noktası minimum güvenilirlik eşiği
    minVisibility: 0.42,
    // Başlangıç / üst pozisyon dirsek açısı eşiği
    startElbowAngleDeg: 142,
    // İniş aşamasına geçiş dirsek açısı
    descentTriggerDeg: 132,
    // Alt nokta (tam derinlik) dirsek açısı eşiği
    targetBottomElbowDeg: 100,
    // Alt noktaya inmeden dönülürse yarım şınav sayılacak üst sınır
    partialRepMaxElbowDeg: 130,
    // Alt noktadan yükseliş algılama artış eşiği
    ascentDeltaDeg: 10,
    // Yanlış / gürültü kaynaklı hızlı tekrarları engellemek için minimum süre (ms)
    minRepDurationMs: 450,
    maxRepDurationMs: 14000,
    maxAngularSpeedDegPerSec: 280,
    // Omuz-Kalça-Ayak bileği hizalanma açısı alt sınırı
    minAlignmentAngleDeg: 158,
    // Kalça düşmesi / yükselmesi sapma oranı eşiği
    hipDeviationRatioThreshold: 0.045,
    // Hata kararı için gereken ardışık kare sayısı
    faultConfirmFrames: 3,
    // Aşama geçiş onay kare sayısı (6-15 FPS gerçek kamera uyumu için 1)
    phaseConfirmFrames: 1,
    minHorizontalSpan: 0.10,
    trackingLossResetMs: 1400
  };

  const PHASE_LABELS = {
    idle: 'Bekleniyor',
    start: 'Başlangıç',
    descent: 'İniş',
    bottom: 'Alt nokta',
    ascent: 'Yükseliş'
  };

  const FORM_LABELS = {
    idle: 'Analiz bekleniyor',
    waiting_posture: 'Şınav pozisyonu bekleniyor',
    good_form: 'Doğru form',
    insufficient_depth: 'Yarım şınav (Yetersiz iniş)',
    hip_sag: 'Kalça düşmesi',
    hip_pike: 'Kalçanın aşırı yükselmesi',
    tracking_lost: 'Kamera açısından dolayı algılama kaybı',
    uncontrolled_speed: 'Kontrolsüz hız'
  };

  class PushupAnalyzer {
    constructor(customConfig) {
      this.config = Object.assign({}, DEFAULT_PUSHUP_CONFIG, customConfig || {});
      this.counter = new global.MizanRepetitionCounter({ minInterEventMs: 500 });
      this.reset();
    }

    reset() {
      this.counter.reset();
      this.phase = 'idle';
      this.side = null;
      this.elbowAngle = null;
      this.alignmentAngle = null;
      this.alignmentSource = 'none';
      this.formCode = 'idle';
      this.formLabel = FORM_LABELS.idle;
      this.formTone = 'neutral';
      this.reliable = false;
      this.reliabilityScore = 0;
      this.warning = '';

      this._repStartMs = null;
      this._minElbowInRep = 180;
      this._reachedBottom = false;
      this._repSagFrames = 0;
      this._repPikeFrames = 0;
      this._repUncontrolled = false;

      this._startHoldFrames = 0;
      this._descentHoldFrames = 0;
      this._completeHoldFrames = 0;
      this._liveSagFrames = 0;
      this._livePikeFrames = 0;
      this._lastFaultBannerCode = null;
      this._lastFaultBannerUntil = 0;

      this._prevElbow = null;
      this._prevEvalMs = null;
      this._lastReliableMs = null;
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
        this.elbowAngle = null;
        this.alignmentAngle = null;
        this.formCode = 'idle';
        this.formLabel = FORM_LABELS.idle;
        this.formTone = 'neutral';
        this.warning = '';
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

      this._lastReliableMs = nowMs;
      this.side = body.side;
      this.elbowAngle = body.elbowAngle;
      this.alignmentAngle = body.alignmentAngle;
      this.alignmentSource = body.alignmentSource;
      this.reliable = true;
      this.reliabilityScore = body.score;
      this.warning = '';

      if (!body.isHorizontalSupportPosture) {
        this._resetActiveRepOnly();
        this.phase = 'idle';
        this.formCode = 'waiting_posture';
        this.formLabel = FORM_LABELS.waiting_posture;
        this.formTone = 'warn';
        this.warning = 'Şınav analizi için yatay şınav pozisyonuna geçin ve yan/çapraz profilden görünün.';
        this.counter.accumulateFormTime(nowMs, false, false);
        return this.getSnapshot(nowMs, true, elapsedMs);
      }

      this._evaluateAlignment(body);

      let isFast = false;
      if (this._prevElbow !== null && this._prevEvalMs !== null) {
        const dtSec = Math.max(0.016, (nowMs - this._prevEvalMs) / 1000);
        const speed = Math.abs(this.elbowAngle - this._prevElbow) / dtSec;
        if (speed > this.config.maxAngularSpeedDegPerSec &&
            (this.phase === 'descent' || this.phase === 'bottom' || this.phase === 'ascent')) {
          isFast = true;
          this._repUncontrolled = true;
        }
      }
      this._prevElbow = this.elbowAngle;
      this._prevEvalMs = nowMs;

      this._stepStateMachine(nowMs, elapsedMs, this.elbowAngle);
      this._resolveFormStatus(nowMs, isFast);

      this.counter.accumulateFormTime(nowMs, true, this.formCode === 'good_form');
      return this.getSnapshot(nowMs, true, elapsedMs);
    }

    _evaluateAlignment(body) {
      const misaligned = body.alignmentAngle < this.config.minAlignmentAngleDeg;
      const isSag = misaligned && body.hipDeviationRatio > this.config.hipDeviationRatioThreshold;
      const isPike = misaligned && body.hipDeviationRatio < -this.config.hipDeviationRatioThreshold;
      const inRep = this.phase === 'descent' || this.phase === 'bottom' || this.phase === 'ascent';

      if (isSag) {
        this._liveSagFrames++;
        this._livePikeFrames = 0;
        if (inRep) this._repSagFrames++;
      } else if (isPike) {
        this._livePikeFrames++;
        this._liveSagFrames = 0;
        if (inRep) this._repPikeFrames++;
      } else {
        this._liveSagFrames = 0;
        this._livePikeFrames = 0;
      }
    }

    _stepStateMachine(nowMs, elapsedMs, elbowAngle) {
      const cfg = this.config;

      if ((this.phase === 'descent' || this.phase === 'bottom' || this.phase === 'ascent') &&
          this._repStartMs !== null &&
          nowMs - this._repStartMs > cfg.maxRepDurationMs) {
        this._resetActiveRepOnly();
        this.phase = elbowAngle >= cfg.startElbowAngleDeg ? 'start' : 'idle';
        return;
      }

      if (this.phase === 'idle') {
        if (elbowAngle >= cfg.startElbowAngleDeg) {
          this._startHoldFrames++;
          if (this._startHoldFrames >= cfg.phaseConfirmFrames) {
            this.phase = 'start';
            this._startHoldFrames = 0;
          }
        } else {
          this._startHoldFrames = 0;
        }
        return;
      }

      if (this.phase === 'start') {
        if (elbowAngle < cfg.descentTriggerDeg) {
          this._descentHoldFrames++;
          if (this._descentHoldFrames >= cfg.phaseConfirmFrames) {
            this._descentHoldFrames = 0;
            this._completeHoldFrames = 0;
            this._repStartMs = nowMs;
            this._minElbowInRep = elbowAngle;
            this._reachedBottom = elbowAngle <= cfg.targetBottomElbowDeg;
            this._repSagFrames = 0;
            this._repPikeFrames = 0;
            this._repUncontrolled = false;
            this.phase = this._reachedBottom ? 'bottom' : 'descent';
          }
        } else {
          this._descentHoldFrames = 0;
        }
        return;
      }

      if (this.phase === 'descent') {
        if (elbowAngle < this._minElbowInRep) {
          this._minElbowInRep = elbowAngle;
        }
        if (elbowAngle <= cfg.targetBottomElbowDeg) {
          this._reachedBottom = true;
          this.phase = 'bottom';
          return;
        }
        // Alt noktaya ulaşamadan yükselirse yükseliş aşamasına geç (yarım tekrar adayı)
        if (elbowAngle >= this._minElbowInRep + cfg.ascentDeltaDeg && elbowAngle > 108) {
          this.phase = 'ascent';
          this._completeHoldFrames = elbowAngle >= cfg.startElbowAngleDeg ? 1 : 0;
          if (this._completeHoldFrames >= cfg.phaseConfirmFrames && elbowAngle >= cfg.startElbowAngleDeg) {
            this._finalizeRep(nowMs, elapsedMs);
          }
        }
        return;
      }

      if (this.phase === 'bottom') {
        if (elbowAngle < this._minElbowInRep) {
          this._minElbowInRep = elbowAngle;
        }
        if (elbowAngle > cfg.targetBottomElbowDeg + cfg.ascentDeltaDeg) {
          this.phase = 'ascent';
          this._completeHoldFrames = elbowAngle >= cfg.startElbowAngleDeg ? 1 : 0;
          if (this._completeHoldFrames >= cfg.phaseConfirmFrames && elbowAngle >= cfg.startElbowAngleDeg) {
            this._finalizeRep(nowMs, elapsedMs);
          }
        }
        return;
      }

      if (this.phase === 'ascent') {
        if (elbowAngle < this._minElbowInRep) {
          this._minElbowInRep = elbowAngle;
          if (elbowAngle <= cfg.targetBottomElbowDeg) {
            this._reachedBottom = true;
            this.phase = 'bottom';
          } else {
            this.phase = 'descent';
          }
          this._completeHoldFrames = 0;
          return;
        }
        if (elbowAngle >= cfg.startElbowAngleDeg) {
          this._completeHoldFrames++;
          if (this._completeHoldFrames >= cfg.phaseConfirmFrames) {
            this._finalizeRep(nowMs, elapsedMs);
          }
        } else {
          this._completeHoldFrames = 0;
        }
      }
    }

    _finalizeRep(nowMs, elapsedMs) {
      const cfg = this.config;
      const durationMs = this._repStartMs !== null ? (nowMs - this._repStartMs) : 0;
      const minElbow = this._minElbowInRep;

      const hadSag = this._repSagFrames >= cfg.faultConfirmFrames;
      const hadPike = this._repPikeFrames >= cfg.faultConfirmFrames;
      const isPartial = !this._reachedBottom && minElbow <= cfg.partialRepMaxElbowDeg;
      const isNoise = (!this._reachedBottom && minElbow > cfg.partialRepMaxElbowDeg) || durationMs < cfg.minRepDurationMs;

      if (isNoise) {
        if (durationMs > 0 && durationMs < cfg.minRepDurationMs && minElbow <= cfg.partialRepMaxElbowDeg) {
          this._lastEvent = { catalogKey: 'uncontrolled_speed', code: 'uncontrolled_speed' };
          this._pinFaultBanner('uncontrolled_speed', nowMs);
        }
        this._resetActiveRepOnly();
        this.phase = 'start';
        return;
      }

      if (isPartial) {
        this.counter.recordMovement({
          nowMs: nowMs,
          elapsedMs: elapsedMs,
          moduleId: 'pushup',
          moduleName: 'Şınav',
          outcome: 'partial',
          outcomeLabel: 'Yarım Şınav',
          durationMs: durationMs,
          formLabel: FORM_LABELS.insufficient_depth,
          detail: `En düşük dirsek ${minElbow}°`
        });
        this._pinFaultBanner('insufficient_depth', nowMs);
        this._lastEvent = { catalogKey: 'insufficient_depth', code: 'insufficient_depth' };
      } else if (hadSag || hadPike) {
        const code = hadSag ? 'hip_sag' : 'hip_pike';
        this.counter.recordMovement({
          nowMs: nowMs,
          elapsedMs: elapsedMs,
          moduleId: 'pushup',
          moduleName: 'Şınav',
          outcome: 'faulty',
          outcomeLabel: 'Hatalı Form',
          durationMs: durationMs,
          formLabel: FORM_LABELS[code],
          detail: `Hiza ${this.alignmentAngle}° · Dirsek ${minElbow}°`
        });
        this._pinFaultBanner(code, nowMs);
        this._lastEvent = { catalogKey: 'hip_alignment', code: code };
      } else if (this._repUncontrolled) {
        this.counter.recordMovement({
          nowMs: nowMs,
          elapsedMs: elapsedMs,
          moduleId: 'pushup',
          moduleName: 'Şınav',
          outcome: 'faulty',
          outcomeLabel: 'Hatalı Form',
          durationMs: durationMs,
          formLabel: FORM_LABELS.uncontrolled_speed,
          detail: `Hızlı iniş/çıkış · Dirsek ${minElbow}°`
        });
        this._pinFaultBanner('uncontrolled_speed', nowMs);
        this._lastEvent = { catalogKey: 'uncontrolled_speed', code: 'uncontrolled_speed' };
      } else {
        this.counter.recordMovement({
          nowMs: nowMs,
          elapsedMs: elapsedMs,
          moduleId: 'pushup',
          moduleName: 'Şınav',
          outcome: 'completed',
          outcomeLabel: 'Doğru Tekrar',
          durationMs: durationMs,
          formLabel: FORM_LABELS.good_form,
          detail: `En düşük dirsek ${minElbow}° · Hiza ${this.alignmentAngle}°`
        });
        this._lastFaultBannerCode = null;
        this._lastFaultBannerUntil = 0;
        this._lastEvent = { catalogKey: 'rep_completed', code: 'good_form' };
      }

      this._resetActiveRepOnly();
      this.phase = 'start';
    }

    _pinFaultBanner(code, nowMs) {
      this._lastFaultBannerCode = code;
      this._lastFaultBannerUntil = nowMs + 2400;
    }

    _resolveFormStatus(nowMs, isFast) {
      const confirm = this.config.faultConfirmFrames;
      if (this._liveSagFrames >= confirm) {
        this.formCode = 'hip_sag';
        this.formLabel = FORM_LABELS.hip_sag;
        this.formTone = 'bad';
        if (!this._lastEvent) this._lastEvent = { catalogKey: 'hip_alignment', code: 'hip_sag' };
        return;
      }
      if (this._livePikeFrames >= confirm) {
        this.formCode = 'hip_pike';
        this.formLabel = FORM_LABELS.hip_pike;
        this.formTone = 'bad';
        if (!this._lastEvent) this._lastEvent = { catalogKey: 'hip_alignment', code: 'hip_pike' };
        return;
      }
      if (isFast) {
        this.formCode = 'uncontrolled_speed';
        this.formLabel = FORM_LABELS.uncontrolled_speed;
        this.formTone = 'bad';
        if (!this._lastEvent) this._lastEvent = { catalogKey: 'uncontrolled_speed', code: 'uncontrolled_speed' };
        return;
      }
      if (this._lastFaultBannerCode && nowMs < this._lastFaultBannerUntil) {
        this.formCode = this._lastFaultBannerCode;
        this.formLabel = FORM_LABELS[this._lastFaultBannerCode] || FORM_LABELS.good_form;
        this.formTone = 'bad';
        return;
      }
      this.formCode = 'good_form';
      this.formLabel = FORM_LABELS.good_form;
      this.formTone = 'good';
    }

    _handleLoss(nowMs, elapsedMs, reason) {
      this.reliable = false;
      this.reliabilityScore = 0;
      this.elbowAngle = null;
      this.alignmentAngle = null;
      this.alignmentSource = 'none';
      this._prevElbow = null;
      this._prevEvalMs = null;
      this._liveSagFrames = 0;
      this._livePikeFrames = 0;
      this.formCode = 'tracking_lost';
      this.formLabel = FORM_LABELS.tracking_lost;
      this.formTone = 'warn';
      this.warning = reason;
      this.counter.accumulateFormTime(nowMs, false, false);

      if (this._lastReliableMs !== null && nowMs - this._lastReliableMs > this.config.trackingLossResetMs) {
        this._resetActiveRepOnly();
        this.phase = 'idle';
      }

      return this.getSnapshot(nowMs, true, elapsedMs);
    }

    _resetActiveRepOnly() {
      this._repStartMs = null;
      this._minElbowInRep = 180;
      this._reachedBottom = false;
      this._repSagFrames = 0;
      this._repPikeFrames = 0;
      this._repUncontrolled = false;
      this._startHoldFrames = 0;
      this._descentHoldFrames = 0;
      this._completeHoldFrames = 0;
    }

    getSnapshot(nowMs, isActive, elapsedMs) {
      const c = this.counter.getSnapshot();
      const fmtSec = global.MizanMovementState.formatSecondsDecimal;

      return global.MizanMovementState.createStandardResult({
        moduleId: 'pushup',
        moduleName: 'Şınav',
        category: 'exercise',
        active: Boolean(isActive),
        reliable: this.reliable,
        reliabilityScore: this.reliabilityScore,
        reliabilityLabel: this.reliable ? `Güvenilir (%${this.reliabilityScore})` : 'Algılama yetersiz',
        side: this.side,
        phase: this.phase,
        phaseLabel: PHASE_LABELS[this.phase] || PHASE_LABELS.idle,
        counterLabel: 'Toplam Girişim',
        totalCount: c.totalCount,
        completedReps: c.completedReps,
        faultyReps: c.faultyReps,
        partialReps: c.partialReps,
        elapsedMs: elapsedMs || 0,
        goodFormMs: c.goodFormMs,
        badFormMs: c.badFormMs,
        avgRepDurationMs: c.avgRepDurationMs,
        lastIntervalMs: c.lastIntervalMs,
        formCode: this.formCode,
        formLabel: this.formLabel,
        formTone: this.formTone,
        warning: this.warning,
        cameraGuidance: 'Yatay şınav pozisyonunda yan veya çapraz profilden görünün.',
        metrics: [
          { label: 'Dirsek açısı', value: this.elbowAngle !== null ? `${this.elbowAngle}°` : '--' },
          {
            label: this.alignmentSource === 'knee' ? 'Omuz-kalça-diz hizası' : 'Omuz-kalça-bilek hizası',
            value: this.alignmentAngle !== null ? `${this.alignmentAngle}°` : '--'
          },
          { label: 'Yarım şınav', value: String(c.partialReps) },
          { label: 'Hatalı form tekrarı', value: String(Math.max(0, c.faultyReps - c.partialReps)) },
          { label: 'Ortalama tekrar süresi', value: fmtSec(c.avgRepDurationMs) }
        ],
        event: this._lastEvent
      });
    }
  }

  global.MizanExercises = global.MizanExercises || {};
  global.MizanExercises.PushupAnalyzer = PushupAnalyzer;
  global.MizanExercises.DEFAULT_PUSHUP_CONFIG = DEFAULT_PUSHUP_CONFIG;
})(window);
