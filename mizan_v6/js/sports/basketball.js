(function (global) {
  'use strict';

  /**
   * MİZAN Basketbol Şut Analizi Modülü
   * Not: Kamera hareketinden gerçek top bırakışı kesin doğrulanamaz;
   * bu nedenle hareketler "Algılanan Şut" ve "Bırakış tahmini" olarak adlandırılır.
   */

  const DEFAULT_BASKETBALL_CONFIG = {
    minVisibility: 0.48,
    // Hazırlık fazı: dirsek bükülü ve bilek göğüs/omuz seviyesinde
    prepMinElbowDeg: 45,
    prepMaxElbowDeg: 130,
    // Yükselme: omuz açısı >= 75° ve dirsek açılmaya başlar
    riseShoulderMinDeg: 75,
    // Bırakış tahmini: bilek omuzun üstünde ve dirsek >= 138° açılmış
    releaseMinElbowDeg: 138,
    releaseMinShoulderDeg: 115,
    releaseWristAboveShoulderOffset: 0.06,
    // Omuz eğimi uyarısı eşiği (derece)
    maxShoulderTiltDeg: 14,
    // Destek eli mesafe eşiği (normalize)
    supportHandMaxDistance: 0.24,
    // Çift sayımı önlemek için minimum şut aralığı (ms)
    minInterShotMs: 950,
    maxPhaseDurationMs: 6000,
    phaseConfirmFrames: 2
  };

  const PHASE_LABELS = {
    idle: 'Bekleniyor',
    prep: 'Hazırlık',
    rise: 'Yükselme',
    release_est: 'Bırakış tahmini',
    follow_through: 'Takip'
  };

  class BasketballAnalyzer {
    constructor(customConfig) {
      this.config = Object.assign({}, DEFAULT_BASKETBALL_CONFIG, customConfig || {});
      this.counter = new global.MizanRepetitionCounter({ minInterEventMs: this.config.minInterShotMs });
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
      this.shoulderAlignmentLabel = '--';
      this.supportHandLabel = '--';
      this.formCode = 'idle';
      this.formLabel = 'Analiz bekleniyor';
      this.formTone = 'neutral';
      this.warning = '';

      this._phaseStartMs = null;
      this._releaseHeldFrames = 0;
      this._prepFrames = 0;
      this._riseFrames = 0;
      this._hadShoulderTilt = false;
      this._hadSupportLoss = false;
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
        this.elbowAngle = null;
        this.shoulderAngle = null;
        return this.getSnapshot(nowMs, false, elapsedMs);
      }

      if (!pose || !pose.personDetected || !pose.landmarks) {
        return this._handleLoss(nowMs, elapsedMs, 'Kişi kamera kadrajında algılanamadı.');
      }

      const arm = global.MizanFormAnalyzer.selectDominantArm(pose.landmarks, aspectRatio, this.config.minVisibility);
      if (!arm.reliable) {
        return this._handleLoss(nowMs, elapsedMs, arm.reason || 'Atış kolu noktaları net görünmüyor.');
      }

      this.reliable = true;
      this.reliabilityScore = arm.score;
      this.side = arm.side;
      this.elbowAngle = arm.elbowAngle;
      this.shoulderAngle = arm.shoulderAngle;
      this.warning = '';

      // 1. Omuz hizası kontrolü
      const shoulderBalanced = arm.shoulderTiltDeg === null || arm.shoulderTiltDeg <= this.config.maxShoulderTiltDeg;
      this.shoulderAlignmentLabel = arm.shoulderTiltDeg === null
        ? 'Tek omuz görünümü'
        : (shoulderBalanced ? `Dengeli (${arm.shoulderTiltDeg}°)` : `Eğimli (${arm.shoulderTiltDeg}°)`);

      // 2. Destek eli pozisyonu
      let supportOk = true;
      if (!arm.oppositeArmValid) {
        this.supportHandLabel = 'Görünmüyor';
      } else {
        const wristDist = Math.hypot((arm.wrist.x - arm.oppositeWrist.x) * aspectRatio, arm.wrist.y - arm.oppositeWrist.y);
        if (this.phase === 'prep' || this.phase === 'rise') {
          supportOk = wristDist <= this.config.supportHandMaxDistance;
          this.supportHandLabel = supportOk ? 'Top yanında hizalı' : 'Erken ayrıldı';
        } else {
          this.supportHandLabel = wristDist <= this.config.supportHandMaxDistance * 1.4 ? 'Dengeli' : 'Serbest bırakış';
        }
      }

      if ((this.phase === 'prep' || this.phase === 'rise') && !shoulderBalanced) {
        this._hadShoulderTilt = true;
      }
      if ((this.phase === 'prep' || this.phase === 'rise') && !supportOk) {
        this._hadSupportLoss = true;
      }

      // 3. Şut aşamaları durum makinesi
      this._stepPhase(nowMs, elapsedMs, arm);

      const goodForm = shoulderBalanced && (this.phase !== 'prep' || supportOk);
      this.counter.accumulateFormTime(nowMs, true, goodForm);

      if (!shoulderBalanced) {
        this.formCode = 'shoulder_tilt';
        this.formLabel = 'Omuz eğimi var';
        this.formTone = 'warn';
      } else if (!supportOk && (this.phase === 'prep' || this.phase === 'rise')) {
        this.formCode = 'support_hand';
        this.formLabel = 'Destek eli uzak';
        this.formTone = 'warn';
      } else {
        this.formCode = 'good_form';
        this.formLabel = 'Dengeli şut mekaniği';
        this.formTone = 'good';
      }

      return this.getSnapshot(nowMs, true, elapsedMs);
    }

    _stepPhase(nowMs, elapsedMs, arm) {
      const cfg = this.config;
      const wristAboveShoulder = arm.wrist.y < arm.shoulder.y - cfg.releaseWristAboveShoulderOffset;
      const isPrepPose = arm.elbowAngle >= cfg.prepMinElbowDeg &&
        arm.elbowAngle <= cfg.prepMaxElbowDeg &&
        arm.wrist.y <= arm.hip.y &&
        arm.wrist.y >= arm.shoulder.y - 0.14;
      const isRising = arm.shoulderAngle >= cfg.riseShoulderMinDeg && arm.wrist.y < arm.shoulder.y + 0.04;
      const isReleaseEst = wristAboveShoulder &&
        arm.elbowAngle >= cfg.releaseMinElbowDeg &&
        arm.shoulderAngle >= cfg.releaseMinShoulderDeg;

      if (this.phase !== 'idle' && this._phaseStartMs !== null && (nowMs - this._phaseStartMs) > cfg.maxPhaseDurationMs) {
        this.phase = 'idle';
        this._resetCycleFlags();
      }

      if (this.phase === 'idle') {
        if (isPrepPose) {
          this._prepFrames++;
          if (this._prepFrames >= cfg.phaseConfirmFrames) {
            this.phase = 'prep';
            this._phaseStartMs = nowMs;
            this._prepFrames = 0;
            this._hadShoulderTilt = false;
            this._hadSupportLoss = false;
          }
        } else {
          this._prepFrames = 0;
        }
        return;
      }

      if (this.phase === 'prep') {
        if (isRising && arm.elbowAngle > 85) {
          this._riseFrames++;
          if (this._riseFrames >= cfg.phaseConfirmFrames) {
            this.phase = 'rise';
            this._riseFrames = 0;
          }
        } else if (arm.wrist.y > arm.hip.y) {
          this.phase = 'idle';
          this._resetCycleFlags();
        } else {
          this._riseFrames = 0;
        }
        return;
      }

      if (this.phase === 'rise') {
        if (isReleaseEst) {
          this._releaseHeldFrames++;
          if (this._releaseHeldFrames >= cfg.phaseConfirmFrames) {
            this.phase = 'release_est';
            this._releaseHeldFrames = 0;
            this._completeShot(nowMs, elapsedMs, arm);
          }
        } else if (arm.wrist.y > arm.hip.y) {
          this.phase = 'idle';
          this._resetCycleFlags();
        } else {
          this._releaseHeldFrames = 0;
        }
        return;
      }

      if (this.phase === 'release_est') {
        if (wristAboveShoulder && arm.elbowAngle >= 130) {
          this.phase = 'follow_through';
        } else {
          this.phase = 'idle';
          this._resetCycleFlags();
        }
        return;
      }

      if (this.phase === 'follow_through') {
        if (arm.wrist.y >= arm.shoulder.y + 0.04 || arm.elbowAngle < 120) {
          this.phase = 'idle';
          this._resetCycleFlags();
        }
      }
    }

    _completeShot(nowMs, elapsedMs, arm) {
      const durationMs = this._phaseStartMs ? Math.max(0, nowMs - this._phaseStartMs) : 0;
      const hadFault = this._hadShoulderTilt || this._hadSupportLoss;
      const outcome = hadFault ? 'faulty' : 'detected';

      const recorded = this.counter.recordMovement({
        nowMs: nowMs,
        elapsedMs: elapsedMs,
        moduleId: 'basketball',
        moduleName: 'Basketbol',
        outcome: outcome,
        outcomeLabel: hadFault ? 'Algılanan Şut (Form Uyarılı)' : 'Algılanan Şut',
        durationMs: durationMs,
        formLabel: hadFault ? (this._hadShoulderTilt ? 'Omuz eğimi' : 'Destek eli') : 'Dengeli',
        detail: `Dirsek ${arm.elbowAngle}° · Omuz ${arm.shoulderAngle}°`
      });

      if (recorded) {
        if (this._hadShoulderTilt) {
          this._lastEvent = { catalogKey: 'shoulder_tilt', code: 'shoulder_tilt' };
        } else if (this._hadSupportLoss) {
          this._lastEvent = { catalogKey: 'support_hand', code: 'support_hand' };
        } else {
          this._lastEvent = { catalogKey: 'rep_completed', code: 'rep_completed' };
        }
      }
    }

    _resetCycleFlags() {
      this._phaseStartMs = null;
      this._releaseHeldFrames = 0;
      this._prepFrames = 0;
      this._riseFrames = 0;
      this._hadShoulderTilt = false;
      this._hadSupportLoss = false;
    }

    _handleLoss(nowMs, elapsedMs, reason) {
      this.reliable = false;
      this.reliabilityScore = 0;
      this.elbowAngle = null;
      this.shoulderAngle = null;
      this.shoulderAlignmentLabel = '--';
      this.supportHandLabel = '--';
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
        moduleId: 'basketball',
        moduleName: 'Basketbol',
        category: 'sport',
        active: Boolean(isActive),
        reliable: this.reliable,
        reliabilityScore: this.reliabilityScore,
        reliabilityLabel: this.reliable ? `Güvenilir (%${this.reliabilityScore})` : 'Algılama yetersiz',
        side: this.side,
        phase: this.phase,
        phaseLabel: PHASE_LABELS[this.phase] || PHASE_LABELS.idle,
        counterLabel: 'Algılanan Şut',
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
        cameraGuidance: 'Üst gövde ve atış kolu net görünecek şekilde cepheden veya hafif çapraz konumlanın.',
        metrics: [
          { label: 'Dirsek açısı', value: this.elbowAngle !== null ? `${this.elbowAngle}°` : '--' },
          { label: 'Omuz açısı', value: this.shoulderAngle !== null ? `${this.shoulderAngle}°` : '--' },
          { label: 'Omuz hizası', value: this.shoulderAlignmentLabel },
          { label: 'Destek eli', value: this.supportHandLabel },
          { label: 'Atışlar arası süre', value: fmtSec(c.lastIntervalMs) }
        ],
        event: this._lastEvent
      });
    }
  }

  global.MizanSports = global.MizanSports || {};
  global.MizanSports.BasketballAnalyzer = BasketballAnalyzer;
  global.MizanSports.DEFAULT_BASKETBALL_CONFIG = DEFAULT_BASKETBALL_CONFIG;
})(window);
