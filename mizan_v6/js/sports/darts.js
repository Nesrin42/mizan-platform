(function (global) {
  'use strict';

  /**
   * MİZAN Dart Atış Sayacı ve Analiz Modülü
   * Kol, dirsek, omuz ve bilek hareketlerini takip eder.
   * Aşamalar: Hazırlık -> Geri çekilme -> İleri atış -> Takip.
   * Not: Hedef isabeti ölçülmez; yalnızca algılanan atış hareketi sayılır.
   */

  const DEFAULT_DARTS_CONFIG = {
    // Eklem noktası minimum güvenilirlik eşiği
    minVisibility: 0.42,
    // Hazırlık pozisyonu omuz açısı bandı (bel üstü veya tam boy)
    readyMinShoulderDeg: 28,
    readyMaxShoulderDeg: 135,
    // Hazırlık pozisyonu dirsek aralığı
    prepMinElbowDeg: 70,
    prepMaxElbowDeg: 152,
    // Geri çekilme dirsek açısı üst sınırı
    drawbackMaxElbowDeg: 106,
    // Geri çekilmeden ileri atışa geçiş için gereken dirsek açılımı (derece)
    forwardDeltaDeg: 14,
    // İleri atış sonrası atış sayımı için minimum uzama ve toplam salınım açısı
    releaseMinElbowDeg: 124,
    minThrowExtensionSpanDeg: 24,
    // Yeni atış öncesi kolun hazırlık / bükülü konuma dönüş sınırı
    resetToPrepMaxElbowDeg: 112,
    // Atış boyunca omuz salınımı bu eşiği aşarsa uyarı verilir
    maxShoulderSwingDeg: 24,
    // Gürültüyü ve çift sayımı önleme süreleri (ms)
    minThrowDurationMs: 100,
    minInterThrowMs: 750,
    maxCycleMs: 6500,
    phaseConfirmFrames: 1
  };

  const PHASE_LABELS = {
    idle: 'Bekleniyor',
    prep: 'Hazırlık',
    drawback: 'Geri çekilme',
    forward_throw: 'İleri atış',
    follow_through: 'Takip'
  };

  class DartsAnalyzer {
    constructor(customConfig) {
      this.config = Object.assign({}, DEFAULT_DARTS_CONFIG, customConfig || {});
      this.counter = new global.MizanRepetitionCounter({ minInterEventMs: this.config.minInterThrowMs });
      this.reset();
    }

    reset() {
      this.counter.reset();
      this.phase = 'idle';
      this.reliable = false;
      this.reliabilityScore = 0;
      this.side = null;

      this.elbowAngle = null;
      this.shoulderAngle = null;
      this.wristAngle = null;
      this.shoulderStabilityLabel = '--';
      this.formCode = 'idle';
      this.formLabel = 'Analiz bekleniyor';
      this.formTone = 'neutral';
      this.warning = '';

      this._cycleStartMs = null;
      this._prepFrames = 0;
      this._drawbackFrames = 0;
      this._releaseFrames = 0;
      this._minElbowInThrow = 180;
      this._shoulderAtDrawback = null;
      this._shoulderSwingExceeded = false;
      this._lastFaultUntil = 0;
      this._lastEvent = null;
    }

    update(params) {
      const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
      const isActive = Boolean(params.active);
      const elapsedMs = typeof params.elapsedMs === 'number' ? params.elapsedMs : 0;
      const pose = params.pose || null;
      const hands = params.hands || null;
      const aspectRatio = typeof params.aspectRatio === 'number' && params.aspectRatio > 0 ? params.aspectRatio : 16 / 9;

      this._lastEvent = null;

      if (!isActive) {
        this.reliable = false;
        this.reliabilityScore = 0;
        this.elbowAngle = null;
        this.shoulderAngle = null;
        this.wristAngle = null;
        return this.getSnapshot(nowMs, false, elapsedMs);
      }

      if (!pose || !pose.personDetected || !pose.landmarks) {
        return this._handleLoss(nowMs, elapsedMs, 'Atış yapan kişi kamera kadrajında algılanamadı.');
      }

      // Masa başı / bel üstü kadrajlarda kalça zorunlu tutulmaz
      const arm = global.MizanFormAnalyzer.selectDominantArm(
        pose.landmarks,
        aspectRatio,
        this.config.minVisibility,
        { requireHip: false }
      );

      if (!arm.reliable) {
        return this._handleLoss(nowMs, elapsedMs, arm.reason || 'Atış kolu (omuz-dirsek-bilek) net görünmüyor.');
      }

      this.reliable = true;
      this.reliabilityScore = arm.score;
      this.side = arm.side;
      this.elbowAngle = arm.elbowAngle;
      this.shoulderAngle = arm.shoulderAngle;
      this.warning = '';

      // Bilek açısı: Hand Landmarker varsa bağımsız el bilek açısı, yoksa Pose bilek açısı
      const matchingHand = hands && hands[arm.side] ? hands[arm.side] : null;
      this.wristAngle = matchingHand && typeof matchingHand.wristAngle === 'number'
        ? matchingHand.wristAngle
        : arm.wristPoseAngle;

      // Omuz sabitliği kontrolü
      let shoulderStable = true;
      if (this._shoulderAtDrawback !== null && (this.phase === 'forward_throw' || this.phase === 'follow_through')) {
        const swing = Math.abs(arm.shoulderAngle - this._shoulderAtDrawback);
        if (swing > this.config.maxShoulderSwingDeg) {
          shoulderStable = false;
          this._shoulderSwingExceeded = true;
        }
      }

      this.shoulderStabilityLabel = this._shoulderAtDrawback === null
        ? 'Hazır'
        : (shoulderStable ? 'Sabit' : 'Salınım yüksek');

      this._stepPhase(nowMs, elapsedMs, arm);

      this.counter.accumulateFormTime(nowMs, true, shoulderStable);

      if (!shoulderStable || (this._shoulderSwingExceeded && nowMs < this._lastFaultUntil)) {
        this.formCode = 'shoulder_unstable';
        this.formLabel = 'Omuz salınımı fazla';
        this.formTone = 'warn';
      } else {
        this.formCode = 'good_form';
        this.formLabel = 'Sabit omuz · kontrollü atış';
        this.formTone = 'good';
      }

      return this.getSnapshot(nowMs, true, elapsedMs);
    }

    _stepPhase(nowMs, elapsedMs, arm) {
      const cfg = this.config;
      const inReadyBand = arm.shoulderAngle >= cfg.readyMinShoulderDeg &&
        arm.shoulderAngle <= cfg.readyMaxShoulderDeg;
      const isPrepPose = inReadyBand &&
        arm.elbowAngle >= cfg.prepMinElbowDeg &&
        arm.elbowAngle <= cfg.prepMaxElbowDeg;
      const isDrawback = inReadyBand && arm.elbowAngle <= cfg.drawbackMaxElbowDeg;

      if ((this.phase === 'drawback' || this.phase === 'forward_throw') &&
          this._cycleStartMs !== null &&
          (nowMs - this._cycleStartMs) > cfg.maxCycleMs) {
        this.phase = isPrepPose ? 'prep' : 'idle';
        this._resetCycleFlags();
      }

      if (this.phase === 'idle') {
        if (isDrawback) {
          this._enterDrawback(nowMs, arm);
        } else if (isPrepPose) {
          this._prepFrames++;
          if (this._prepFrames >= cfg.phaseConfirmFrames) {
            this.phase = 'prep';
            this._prepFrames = 0;
          }
        } else {
          this._prepFrames = 0;
        }
        return;
      }

      if (this.phase === 'prep') {
        if (!inReadyBand && arm.shoulderAngle < cfg.readyMinShoulderDeg - 6) {
          this.phase = 'idle';
          this._resetCycleFlags();
          return;
        }
        if (isDrawback) {
          this._drawbackFrames++;
          if (this._drawbackFrames >= cfg.phaseConfirmFrames) {
            this._enterDrawback(nowMs, arm);
          }
        } else {
          this._drawbackFrames = 0;
        }
        return;
      }

      if (this.phase === 'drawback') {
        if (arm.elbowAngle < this._minElbowInThrow) {
          this._minElbowInThrow = arm.elbowAngle;
          this._shoulderAtDrawback = arm.shoulderAngle;
        }

        const extensionSpan = arm.elbowAngle - this._minElbowInThrow;
        if (extensionSpan >= cfg.forwardDeltaDeg) {
          this.phase = 'forward_throw';
          this._releaseFrames = 0;
          // Çok hızlı tek kare ileri uzanmada bırakışı yakala
          if (arm.elbowAngle >= cfg.releaseMinElbowDeg && extensionSpan >= cfg.minThrowExtensionSpanDeg) {
            this._attemptCompleteThrow(nowMs, elapsedMs, arm);
          }
        } else if (!inReadyBand && arm.shoulderAngle < cfg.readyMinShoulderDeg - 8) {
          this.phase = 'idle';
          this._resetCycleFlags();
        }
        return;
      }

      if (this.phase === 'forward_throw') {
        const extensionSpan = arm.elbowAngle - this._minElbowInThrow;
        if (arm.elbowAngle < this._minElbowInThrow || (extensionSpan <= 5 && arm.elbowAngle <= cfg.drawbackMaxElbowDeg)) {
          this._minElbowInThrow = Math.min(this._minElbowInThrow, arm.elbowAngle);
          this.phase = 'drawback';
          this._releaseFrames = 0;
          return;
        }

        if (arm.elbowAngle >= cfg.releaseMinElbowDeg && extensionSpan >= cfg.minThrowExtensionSpanDeg) {
          this._releaseFrames++;
          if (this._releaseFrames >= cfg.phaseConfirmFrames) {
            this._attemptCompleteThrow(nowMs, elapsedMs, arm);
          }
        } else {
          this._releaseFrames = 0;
        }
        return;
      }

      if (this.phase === 'follow_through') {
        // Yeni atış sayılmadan önce kolun yeniden hazırlık veya bekleme konumuna dönmesini şart koş
        if (arm.shoulderAngle < cfg.readyMinShoulderDeg - 6) {
          this.phase = 'idle';
          this._resetCycleFlags();
        } else if (arm.elbowAngle <= cfg.resetToPrepMaxElbowDeg && inReadyBand) {
          this.phase = 'prep';
          this._resetCycleFlags();
        }
      }
    }

    _enterDrawback(nowMs, arm) {
      this.phase = 'drawback';
      this._drawbackFrames = 0;
      this._releaseFrames = 0;
      this._cycleStartMs = nowMs;
      this._minElbowInThrow = arm.elbowAngle;
      this._shoulderAtDrawback = arm.shoulderAngle;
      this._shoulderSwingExceeded = false;
    }

    _attemptCompleteThrow(nowMs, elapsedMs, arm) {
      const durationMs = this._cycleStartMs ? Math.max(0, nowMs - this._cycleStartMs) : 0;
      if (durationMs < this.config.minThrowDurationMs) {
        return;
      }

      this.phase = 'follow_through';
      this._releaseFrames = 0;

      const faulty = this._shoulderSwingExceeded;
      const recorded = this.counter.recordMovement({
        nowMs: nowMs,
        elapsedMs: elapsedMs,
        moduleId: 'darts',
        moduleName: 'Dart',
        outcome: faulty ? 'faulty' : 'detected',
        outcomeLabel: faulty ? 'Algılanan Atış (Omuz Salınımlı)' : 'Algılanan Atış',
        durationMs: durationMs,
        formLabel: faulty ? 'Omuz salınımı' : 'Sabit omuz',
        detail: `Dirsek ${this._minElbowInThrow}°→${arm.elbowAngle}° · Omuz ${arm.shoulderAngle}°`
      });

      if (recorded) {
        if (faulty) {
          this._lastFaultUntil = nowMs + 2400;
          this._lastEvent = { catalogKey: 'shoulder_unstable', code: 'shoulder_unstable' };
        } else {
          this._lastEvent = { catalogKey: 'rep_completed', code: 'rep_completed' };
        }
      }
    }

    _resetCycleFlags() {
      this._cycleStartMs = null;
      this._prepFrames = 0;
      this._drawbackFrames = 0;
      this._releaseFrames = 0;
      this._minElbowInThrow = 180;
      this._shoulderAtDrawback = null;
      this._shoulderSwingExceeded = false;
    }

    _handleLoss(nowMs, elapsedMs, reason) {
      this.reliable = false;
      this.reliabilityScore = 0;
      this.elbowAngle = null;
      this.shoulderAngle = null;
      this.wristAngle = null;
      this.shoulderStabilityLabel = '--';
      this.phase = 'idle';
      this._resetCycleFlags();
      this.formCode = 'tracking_lost';
      this.formLabel = 'Algılama yetersiz';
      this.formTone = 'warn';
      this.warning = reason;
      this.counter.accumulateFormTime(nowMs, false, false);
      return this.getSnapshot(nowMs, true, elapsedMs);
    }

    getSnapshot(nowMs, isActive, elapsedMs) {
      const c = this.counter.getSnapshot();
      const fmtSec = global.MizanMovementState.formatSecondsDecimal;

      return global.MizanMovementState.createStandardResult({
        moduleId: 'darts',
        moduleName: 'Dart',
        category: 'sport',
        active: Boolean(isActive),
        reliable: this.reliable,
        reliabilityScore: this.reliabilityScore,
        reliabilityLabel: this.reliable ? `Güvenilir (%${this.reliabilityScore})` : 'Algılama yetersiz',
        side: this.side,
        phase: this.phase,
        phaseLabel: PHASE_LABELS[this.phase] || PHASE_LABELS.idle,
        counterLabel: 'Algılanan Atış',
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
        cameraGuidance: 'Atış kolunuz (omuz, dirsek, bilek) yan veya çapraz profilden net görünecek şekilde konumlanın.',
        metrics: [
          { label: 'Dirsek açısı', value: this.elbowAngle !== null ? `${this.elbowAngle}°` : '--' },
          { label: 'Omuz açısı', value: this.shoulderAngle !== null ? `${this.shoulderAngle}°` : '--' },
          { label: 'Bilek açısı', value: this.wristAngle !== null ? `${this.wristAngle}°` : '--' },
          { label: 'Omuz sabitliği', value: this.shoulderStabilityLabel },
          { label: 'Atışlar arası süre', value: fmtSec(c.lastIntervalMs) }
        ],
        event: this._lastEvent
      });
    }
  }

  global.MizanSports = global.MizanSports || {};
  global.MizanSports.DartsAnalyzer = DartsAnalyzer;
  global.MizanSports.DEFAULT_DARTS_CONFIG = DEFAULT_DARTS_CONFIG;
})(window);
