(function (global) {
  'use strict';

  /**
   * MİZAN Tenis Servis Analizi Modülü
   * Not: Kamera görüntüsünden top teması kesin doğrulanamadığından
   * hareketler "Algılanan Servis" olarak adlandırılır.
   */

  const DEFAULT_TENNIS_CONFIG = {
    minVisibility: 0.48,
    // Raketi kaldırma (trophy): dirsek bükülü ve omuz yükselmiş
    trophyShoulderMinDeg: 75,
    trophyElbowMinDeg: 50,
    trophyElbowMaxDeg: 130,
    // Vuruş zirvesi: bilek omuz üzerinde ve kol >= 138° açılmış
    strikeMinElbowDeg: 138,
    strikeMinShoulderDeg: 120,
    strikeWristAboveShoulderOffset: 0.08,
    // Takip aşaması: kol vuruş sonrası omuz seviyesinin altına iner
    followWristBelowShoulderOffset: 0.02,
    minInterServeMs: 1200,
    maxCycleMs: 7000,
    phaseConfirmFrames: 2
  };

  const PHASE_LABELS = {
    idle: 'Bekleniyor',
    prep: 'Hazırlık',
    trophy: 'Raketi kaldırma',
    strike: 'Vuruş',
    follow_through: 'Takip'
  };

  class TennisAnalyzer {
    constructor(customConfig) {
      this.config = Object.assign({}, DEFAULT_TENNIS_CONFIG, customConfig || {});
      this.counter = new global.MizanRepetitionCounter({ minInterEventMs: this.config.minInterServeMs });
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
      this.shoulderTiltLabel = '--';
      this.formCode = 'idle';
      this.formLabel = 'Analiz bekleniyor';
      this.formTone = 'neutral';
      this.warning = '';

      this._cycleStartMs = null;
      this._prepFrames = 0;
      this._trophyFrames = 0;
      this._strikeFrames = 0;
      this._trophyPeakShoulder = 0;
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
        return this._handleLoss(nowMs, elapsedMs, arm.reason || 'Servis kolu noktaları net görünmüyor.');
      }

      this.reliable = true;
      this.reliabilityScore = arm.score;
      this.side = arm.side;
      this.elbowAngle = arm.elbowAngle;
      this.shoulderAngle = arm.shoulderAngle;
      this.warning = '';

      this.shoulderTiltLabel = arm.shoulderTiltDeg === null
        ? 'Tek omuz'
        : `${arm.shoulderTiltDeg}°`;

      this._stepPhase(nowMs, elapsedMs, arm);

      const goodForm = !(this.phase === 'trophy' && arm.shoulderAngle < this.config.trophyShoulderMinDeg);
      this.counter.accumulateFormTime(nowMs, true, goodForm);

      if (this.phase === 'trophy' && arm.elbowAngle < 45) {
        this.formCode = 'trophy_elbow';
        this.formLabel = 'Dirsek fazla dar';
        this.formTone = 'warn';
      } else {
        this.formCode = 'good_form';
        this.formLabel = 'Akıcı servis mekaniği';
        this.formTone = 'good';
      }

      return this.getSnapshot(nowMs, true, elapsedMs);
    }

    _stepPhase(nowMs, elapsedMs, arm) {
      const cfg = this.config;
      const isPrep = arm.wrist.y >= arm.shoulder.y - 0.02 && arm.shoulderAngle < 70;
      const isTrophy = arm.shoulderAngle >= cfg.trophyShoulderMinDeg &&
        arm.elbowAngle >= cfg.trophyElbowMinDeg &&
        arm.elbowAngle <= cfg.trophyElbowMaxDeg;
      const isStrike = arm.wrist.y < arm.shoulder.y - cfg.strikeWristAboveShoulderOffset &&
        arm.elbowAngle >= cfg.strikeMinElbowDeg &&
        arm.shoulderAngle >= cfg.strikeMinShoulderDeg;
      const isFollow = arm.wrist.y >= arm.shoulder.y + cfg.followWristBelowShoulderOffset;

      if (this.phase !== 'idle' && this._cycleStartMs !== null && (nowMs - this._cycleStartMs) > cfg.maxCycleMs) {
        this.phase = 'idle';
        this._resetCycleFlags();
      }

      if (this.phase === 'idle') {
        if (isPrep) {
          this._prepFrames++;
          if (this._prepFrames >= cfg.phaseConfirmFrames) {
            this.phase = 'prep';
            this._cycleStartMs = nowMs;
            this._prepFrames = 0;
            this._trophyPeakShoulder = arm.shoulderAngle;
          }
        } else {
          this._prepFrames = 0;
        }
        return;
      }

      if (this.phase === 'prep') {
        if (isTrophy) {
          this._trophyFrames++;
          if (this._trophyFrames >= cfg.phaseConfirmFrames) {
            this.phase = 'trophy';
            this._trophyFrames = 0;
            this._trophyPeakShoulder = Math.max(this._trophyPeakShoulder, arm.shoulderAngle);
          }
        } else {
          this._trophyFrames = 0;
        }
        return;
      }

      if (this.phase === 'trophy') {
        this._trophyPeakShoulder = Math.max(this._trophyPeakShoulder, arm.shoulderAngle);
        if (isStrike) {
          this._strikeFrames++;
          if (this._strikeFrames >= cfg.phaseConfirmFrames) {
            this.phase = 'strike';
            this._strikeFrames = 0;
            this._completeServe(nowMs, elapsedMs, arm);
          }
        } else if (arm.shoulderAngle < 45 && arm.wrist.y > arm.hip.y) {
          this.phase = 'idle';
          this._resetCycleFlags();
        } else {
          this._strikeFrames = 0;
        }
        return;
      }

      if (this.phase === 'strike') {
        if (isFollow) {
          this.phase = 'follow_through';
        }
        return;
      }

      if (this.phase === 'follow_through') {
        if (arm.shoulderAngle < 55) {
          this.phase = 'idle';
          this._resetCycleFlags();
        }
      }
    }

    _completeServe(nowMs, elapsedMs, arm) {
      const durationMs = this._cycleStartMs ? Math.max(0, nowMs - this._cycleStartMs) : 0;
      const recorded = this.counter.recordMovement({
        nowMs: nowMs,
        elapsedMs: elapsedMs,
        moduleId: 'tennis',
        moduleName: 'Tenis',
        outcome: 'detected',
        outcomeLabel: 'Algılanan Servis',
        durationMs: durationMs,
        formLabel: 'Servis vuruşu',
        detail: `Omuz ${arm.shoulderAngle}° · Dirsek ${arm.elbowAngle}°`
      });

      if (recorded) {
        this._lastEvent = { catalogKey: 'rep_completed', code: 'rep_completed' };
      }
    }

    _resetCycleFlags() {
      this._cycleStartMs = null;
      this._prepFrames = 0;
      this._trophyFrames = 0;
      this._strikeFrames = 0;
      this._trophyPeakShoulder = 0;
    }

    _handleLoss(nowMs, elapsedMs, reason) {
      this.reliable = false;
      this.reliabilityScore = 0;
      this.elbowAngle = null;
      this.shoulderAngle = null;
      this.shoulderTiltLabel = '--';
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
        moduleId: 'tennis',
        moduleName: 'Tenis',
        category: 'sport',
        active: Boolean(isActive),
        reliable: this.reliable,
        reliabilityScore: this.reliabilityScore,
        reliabilityLabel: this.reliable ? `Güvenilir (%${this.reliabilityScore})` : 'Algılama yetersiz',
        side: this.side,
        phase: this.phase,
        phaseLabel: PHASE_LABELS[this.phase] || PHASE_LABELS.idle,
        counterLabel: 'Algılanan Servis',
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
        cameraGuidance: 'Servis kolu tam tepe noktasıyla görünecek şekilde 2-3 metre mesafeden yan veya çapraz konumlanın.',
        metrics: [
          { label: 'Omuz açısı', value: this.shoulderAngle !== null ? `${this.shoulderAngle}°` : '--' },
          { label: 'Dirsek açısı', value: this.elbowAngle !== null ? `${this.elbowAngle}°` : '--' },
          { label: 'Omuz eğimi', value: this.shoulderTiltLabel },
          { label: 'Servisler arası süre', value: fmtSec(c.lastIntervalMs) }
        ],
        event: this._lastEvent
      });
    }
  }

  global.MizanSports = global.MizanSports || {};
  global.MizanSports.TennisAnalyzer = TennisAnalyzer;
  global.MizanSports.DEFAULT_TENNIS_CONFIG = DEFAULT_TENNIS_CONFIG;
})(window);
