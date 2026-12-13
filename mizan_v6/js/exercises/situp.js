(function (global) {
  'use strict';

  /**
   * MİZAN Mekik Analizi Modülü
   * Tam ve yarım tekrar sayısı, gövde hareketi (omuz-kalça-diz açısı),
   * boyun pozisyonu (kulak-omuz-kalça açısı) ve tekrar süresini takip eder.
   */

  const DEFAULT_SITUP_CONFIG = {
    minVisibility: 0.48,
    // Sırtüstü başlangıç gövde-kalça açısı >= 110°
    startTorsoAngleDeg: 110,
    // Yukarı kalkış tetikleyicisi < 102°
    ascentTriggerDeg: 102,
    // Tam tekrar sayılması için tepe kapanışı <= 68° olmalı
    targetTopTorsoDeg: 68,
    // 69°..98° arasında geri yatılırsa "Yarım tekrar"
    partialRepMaxTorsoDeg: 98,
    // Boyun zorlanma eşiği (kulak-omuz-kalça açısı < 122° aşırı öne çekme)
    minNeckAngleDeg: 122,
    minRepDurationMs: 650,
    maxRepDurationMs: 12000,
    phaseConfirmFrames: 2,
    neckConfirmFrames: 4,
    trackingLossResetMs: 1200
  };

  const PHASE_LABELS = {
    idle: 'Bekleniyor',
    start: 'Sırtüstü başlangıç',
    ascent: 'Yukarı kalkış',
    descent: 'Geri yatış'
  };

  class SitupAnalyzer {
    constructor(customConfig) {
      this.config = Object.assign({}, DEFAULT_SITUP_CONFIG, customConfig || {});
      this.counter = new global.MizanRepetitionCounter({ minInterEventMs: 600 });
      this.reset();
    }

    reset() {
      this.counter.reset();
      this.phase = 'idle';
      this.side = null;
      this.reliable = false;
      this.reliabilityScore = 0;

      this.torsoAngle = null;
      this.kneeAngle = null;
      this.neckAngle = null;
      this.neckStatusLabel = '--';
      this.formCode = 'idle';
      this.formLabel = 'Analiz bekleniyor';
      this.formTone = 'neutral';
      this.warning = '';

      this._repStartMs = null;
      this._minTorsoInRep = 180;
      this._startFrames = 0;
      this._ascentFrames = 0;
      this._completeFrames = 0;
      this._neckStrainFrames = 0;
      this._repNeckStrain = false;
      this._lastReliableMs = null;
      this._lastFaultBanner = null;
      this._lastFaultUntil = 0;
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
        this.torsoAngle = null;
        this.kneeAngle = null;
        this.neckAngle = null;
        this.neckStatusLabel = '--';
        return this.getSnapshot(nowMs, false, elapsedMs);
      }

      if (!pose || !pose.personDetected || !pose.landmarks) {
        return this._handleLoss(nowMs, elapsedMs, 'Kişi kamera kadrajında algılanamadı.');
      }

      const sideData = this._selectSitupSide(pose.landmarks, aspectRatio);
      if (!sideData.reliable) {
        return this._handleLoss(nowMs, elapsedMs, sideData.reason);
      }

      this._lastReliableMs = nowMs;
      this.reliable = true;
      this.reliabilityScore = sideData.score;
      this.side = sideData.side;
      this.torsoAngle = sideData.torsoAngle;
      this.kneeAngle = sideData.kneeAngle;
      this.neckAngle = sideData.neckAngle;
      this.warning = '';

      if (!sideData.isSupinePosture) {
        this._resetActiveRep();
        this.phase = 'idle';
        this.formCode = 'waiting_posture';
        this.formLabel = 'Mekik pozisyonu bekleniyor';
        this.formTone = 'warn';
        this.warning = 'Mekik analizi için dizler bükülü sırtüstü yatış pozisyonuna geçin.';
        this.counter.accumulateFormTime(nowMs, false, false);
        return this.getSnapshot(nowMs, true, elapsedMs);
      }

      // Boyun pozisyonu kontrolü
      const neckStrained = this.neckAngle !== null && this.neckAngle < this.config.minNeckAngleDeg;
      if (neckStrained) {
        this._neckStrainFrames++;
        if (this.phase === 'ascent' || this.phase === 'descent') {
          this._repNeckStrain = true;
        }
      } else {
        this._neckStrainFrames = 0;
      }
      this.neckStatusLabel = this.neckAngle === null
        ? 'Baş net değil'
        : (neckStrained ? `Öne çekme (${this.neckAngle}°)` : `Doğal (${this.neckAngle}°)`);

      this._stepStateMachine(nowMs, elapsedMs, this.torsoAngle);

      if (this._neckStrainFrames >= this.config.neckConfirmFrames) {
        this.formCode = 'neck_strain';
        this.formLabel = 'Boyun öne çekiliyor';
        this.formTone = 'bad';
        if (!this._lastEvent) this._lastEvent = { catalogKey: 'neck_strain', code: 'neck_strain' };
      } else if (this._lastFaultBanner && nowMs < this._lastFaultUntil) {
        this.formCode = this._lastFaultBanner.code;
        this.formLabel = this._lastFaultBanner.label;
        this.formTone = 'bad';
      } else {
        this.formCode = 'good_form';
        this.formLabel = 'Doğru gövde kontrolü';
        this.formTone = 'good';
      }

      this.counter.accumulateFormTime(nowMs, true, this.formCode === 'good_form');
      return this.getSnapshot(nowMs, true, elapsedMs);
    }

    _selectSitupSide(landmarks, aspectRatio) {
      const api = global.MizanAngles;
      const idx = api.POSE_INDEX;
      const minVis = this.config.minVisibility;

      const sides = [
        {
          side: 'right',
          s: landmarks[idx.RIGHT_SHOULDER],
          h: landmarks[idx.RIGHT_HIP],
          k: landmarks[idx.RIGHT_KNEE],
          a: landmarks[idx.RIGHT_ANKLE],
          ear: landmarks[idx.RIGHT_EAR]
        },
        {
          side: 'left',
          s: landmarks[idx.LEFT_SHOULDER],
          h: landmarks[idx.LEFT_HIP],
          k: landmarks[idx.LEFT_KNEE],
          a: landmarks[idx.LEFT_ANKLE],
          ear: landmarks[idx.LEFT_EAR]
        }
      ];

      let best = null;
      let bestScore = 0;

      for (let i = 0; i < sides.length; i++) {
        const c = sides[i];
        const check = global.MizanFormAnalyzer.evaluatePointsReliability(
          landmarks,
          c.side === 'right'
            ? [idx.RIGHT_SHOULDER, idx.RIGHT_HIP, idx.RIGHT_KNEE, idx.RIGHT_ANKLE]
            : [idx.LEFT_SHOULDER, idx.LEFT_HIP, idx.LEFT_KNEE, idx.LEFT_ANKLE],
          minVis
        );
        if (check.reliable && check.score >= bestScore) {
          best = c;
          bestScore = check.score;
        }
      }

      if (!best) {
        return {
          reliable: false,
          reason: 'Omuz, kalça, diz ve ayak bileği noktaları yan profilden net görünmüyor.'
        };
      }

      const torsoAngle = api.calculateAngle(best.s, best.h, best.k, { aspectRatio: aspectRatio, useZ: false });
      const kneeAngle = api.calculateAngle(best.h, best.k, best.a, { aspectRatio: aspectRatio, useZ: false });
      const neckAngle = api.isLandmarkValid(best.ear, 0.4)
        ? api.calculateAngle(best.ear, best.s, best.h, { aspectRatio: aspectRatio, useZ: false })
        : null;

      if (torsoAngle === null || kneeAngle === null) {
        return { reliable: false, reason: 'Gövde açısı hesaplanamadı.' };
      }

      // Ayakta duruşu ele: sırtüstü mekik pozisyonunda kalça ve ayak bileği alt yatay düzleme yakındır
      const hipAnkleDx = Math.abs(best.a.x - best.h.x);
      const hipAnkleDy = Math.abs(best.a.y - best.h.y);
      const isSupinePosture = hipAnkleDx > hipAnkleDy * 0.85 && best.h.y >= 0.35;

      return {
        reliable: true,
        score: bestScore,
        side: best.side,
        torsoAngle: torsoAngle,
        kneeAngle: kneeAngle,
        neckAngle: neckAngle,
        isSupinePosture: isSupinePosture
      };
    }

    _stepStateMachine(nowMs, elapsedMs, torsoAngle) {
      const cfg = this.config;

      if ((this.phase === 'ascent' || this.phase === 'descent') &&
          this._repStartMs !== null &&
          (nowMs - this._repStartMs) > cfg.maxRepDurationMs) {
        this._resetActiveRep();
        this.phase = torsoAngle >= cfg.startTorsoAngleDeg ? 'start' : 'idle';
        return;
      }

      if (this.phase === 'idle') {
        if (torsoAngle >= cfg.startTorsoAngleDeg) {
          this._startFrames++;
          if (this._startFrames >= cfg.phaseConfirmFrames) {
            this.phase = 'start';
            this._startFrames = 0;
          }
        } else {
          this._startFrames = 0;
        }
        return;
      }

      if (this.phase === 'start') {
        if (torsoAngle < cfg.ascentTriggerDeg) {
          this._ascentFrames++;
          if (this._ascentFrames >= cfg.phaseConfirmFrames) {
            this.phase = 'ascent';
            this._ascentFrames = 0;
            this._repStartMs = nowMs;
            this._minTorsoInRep = torsoAngle;
            this._repNeckStrain = false;
          }
        } else {
          this._ascentFrames = 0;
        }
        return;
      }

      if (this.phase === 'ascent') {
        if (torsoAngle < this._minTorsoInRep) {
          this._minTorsoInRep = torsoAngle;
        }
        if (torsoAngle >= this._minTorsoInRep + 10 && torsoAngle > 75) {
          this.phase = 'descent';
          this._completeFrames = torsoAngle >= cfg.startTorsoAngleDeg ? 1 : 0;
        }
        return;
      }

      if (this.phase === 'descent') {
        if (torsoAngle < this._minTorsoInRep) {
          this._minTorsoInRep = torsoAngle;
          this.phase = 'ascent';
          this._completeFrames = 0;
          return;
        }
        if (torsoAngle >= cfg.startTorsoAngleDeg) {
          this._completeFrames++;
          if (this._completeFrames >= cfg.phaseConfirmFrames) {
            this._finalizeRep(nowMs, elapsedMs);
          }
        } else {
          this._completeFrames = 0;
        }
      }
    }

    _finalizeRep(nowMs, elapsedMs) {
      const cfg = this.config;
      const durationMs = this._repStartMs ? Math.max(0, nowMs - this._repStartMs) : 0;
      const minTorso = this._minTorsoInRep;
      const isNoise = minTorso > cfg.partialRepMaxTorsoDeg || durationMs < cfg.minRepDurationMs;

      if (isNoise) {
        this._resetActiveRep();
        this.phase = 'start';
        return;
      }

      const isPartial = minTorso > cfg.targetTopTorsoDeg;

      if (isPartial) {
        this.counter.recordMovement({
          nowMs: nowMs,
          elapsedMs: elapsedMs,
          moduleId: 'situp',
          moduleName: 'Mekik',
          outcome: 'partial',
          outcomeLabel: 'Yarım Tekrar',
          durationMs: durationMs,
          formLabel: 'Yarım kalkış',
          detail: `Gövde tepe açısı ${minTorso}°`
        });
        this._lastFaultBanner = { code: 'partial_rep', label: 'Yarım tekrar' };
        this._lastFaultUntil = nowMs + 2400;
        this._lastEvent = { catalogKey: 'partial_rep', code: 'partial_rep' };
      } else if (this._repNeckStrain) {
        this.counter.recordMovement({
          nowMs: nowMs,
          elapsedMs: elapsedMs,
          moduleId: 'situp',
          moduleName: 'Mekik',
          outcome: 'faulty',
          outcomeLabel: 'Hatalı Tekrar (Boyun)',
          durationMs: durationMs,
          formLabel: 'Boyun öne çekildi',
          detail: `Gövde ${minTorso}° · Boyun ${this.neckAngle || '--'}°`
        });
        this._lastFaultBanner = { code: 'neck_strain', label: 'Boyun pozisyonu hatalı' };
        this._lastFaultUntil = nowMs + 2400;
        this._lastEvent = { catalogKey: 'neck_strain', code: 'neck_strain' };
      } else {
        this.counter.recordMovement({
          nowMs: nowMs,
          elapsedMs: elapsedMs,
          moduleId: 'situp',
          moduleName: 'Mekik',
          outcome: 'completed',
          outcomeLabel: 'Tam Tekrar',
          durationMs: durationMs,
          formLabel: 'Doğru mekik formu',
          detail: `Gövde ${minTorso}° · Süre ${(durationMs / 1000).toFixed(1)} sn`
        });
        this._lastFaultBanner = null;
        this._lastEvent = { catalogKey: 'rep_completed', code: 'good_form' };
      }

      this._resetActiveRep();
      this.phase = 'start';
    }

    _handleLoss(nowMs, elapsedMs, reason) {
      this.reliable = false;
      this.reliabilityScore = 0;
      this.torsoAngle = null;
      this.kneeAngle = null;
      this.neckAngle = null;
      this.neckStatusLabel = '--';
      this.formCode = 'tracking_lost';
      this.formLabel = 'Kamera açısından algılama kaybı';
      this.formTone = 'warn';
      this.warning = reason;
      this.counter.accumulateFormTime(nowMs, false, false);

      if (this._lastReliableMs !== null && nowMs - this._lastReliableMs > this.config.trackingLossResetMs) {
        this._resetActiveRep();
        this.phase = 'idle';
      }

      return this.getSnapshot(nowMs, true, elapsedMs);
    }

    _resetActiveRep() {
      this._repStartMs = null;
      this._minTorsoInRep = 180;
      this._startFrames = 0;
      this._ascentFrames = 0;
      this._completeFrames = 0;
      this._repNeckStrain = false;
    }

    getSnapshot(nowMs, isActive, elapsedMs) {
      const c = this.counter.getSnapshot();
      const fmtSec = global.MizanMovementState.formatSecondsDecimal;

      return global.MizanMovementState.createStandardResult({
        moduleId: 'situp',
        moduleName: 'Mekik',
        category: 'exercise',
        active: Boolean(isActive),
        reliable: this.reliable,
        reliabilityScore: this.reliabilityScore,
        reliabilityLabel: this.reliable ? `Güvenilir (%${this.reliabilityScore})` : 'Algılama yetersiz',
        side: this.side,
        phase: this.phase,
        phaseLabel: PHASE_LABELS[this.phase] || PHASE_LABELS.idle,
        counterLabel: 'Tam Mekik Tekrarı',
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
        cameraGuidance: 'Dizler bükülü sırtüstü pozisyonda tam yan profilden görünün.',
        metrics: [
          { label: 'Gövde açısı', value: this.torsoAngle !== null ? `${this.torsoAngle}°` : '--' },
          { label: 'Boyun pozisyonu', value: this.neckStatusLabel },
          { label: 'Yarım tekrar', value: String(c.partialReps) },
          { label: 'Ortalama tekrar süresi', value: fmtSec(c.avgRepDurationMs) }
        ],
        event: this._lastEvent
      });
    }
  }

  global.MizanExercises = global.MizanExercises || {};
  global.MizanExercises.SitupAnalyzer = SitupAnalyzer;
  global.MizanExercises.DEFAULT_SITUP_CONFIG = DEFAULT_SITUP_CONFIG;
})(window);
