(function (global) {
  'use strict';

  /**
   * MİZAN Gerçek Zamanlı MediaPipe Takip Modülü
   * Pose Landmarker (vücut) ve Hand Landmarker (21 noktalı iki el) modellerini
   * yerel paketlerden yükler, senkronize canvas üzerine iskelet çizer ve açıları üretir.
   */
  class MizanTracker {
    constructor(options = {}) {
      this.onModelState = typeof options.onModelState === 'function' ? options.onModelState : function () {};
      this.onAnalysis = typeof options.onAnalysis === 'function' ? options.onAnalysis : function () {};

      this.modelState = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'
      this.modelError = '';

      this._visionModule = null;
      this._poseLandmarker = null;
      this._handLandmarker = null;
      this._initPromise = null;

      this._videoEl = null;
      this._canvasEl = null;
      this._ctx = null;
      this._facingMode = 'user';

      this._running = false;
      this._rafId = null;
      this._lastVideoTime = -1;
      this._lastTimestampMs = 0;

      this._prevPoseAngles = {};
      this._prevHandMetrics = {};
      this._lastHandResult = null;
      this._frameCounter = 0;
      this._adaptiveHandSkip = false;
      this._fpsFrames = 0;
      this._fpsLastTick = 0;
      this._currentFps = 0;

      this._loop = this._loop.bind(this);
    }

    async ensureModelsLoaded() {
      if (this._poseLandmarker && this._handLandmarker) {
        this._setModelState('ready', 'Pose ve El modelleri hazır.');
        return true;
      }

      if (this._initPromise) {
        return this._initPromise;
      }

      this._setModelState('loading', 'MediaPipe Pose ve El modelleri yükleniyor...');

      this._initPromise = (async () => {
        try {
          const vision = await this._loadVisionModule();
          this._visionModule = vision;

          const wasmPath = './vendor/mediapipe/wasm';
          const fileset = await vision.FilesetResolver.forVisionTasks(wasmPath);

          const [poseLandmarker, handLandmarker] = await Promise.all([
            this._createLandmarkerWithFallback(vision.PoseLandmarker, fileset, {
              modelAssetPath: './models/pose_landmarker_lite.task',
              runningMode: 'VIDEO',
              numPoses: 1,
              minPoseDetectionConfidence: 0.5,
              minPosePresenceConfidence: 0.5,
              minTrackingConfidence: 0.5
            }),
            this._createLandmarkerWithFallback(vision.HandLandmarker, fileset, {
              modelAssetPath: './models/hand_landmarker.task',
              runningMode: 'VIDEO',
              numHands: 2,
              minHandDetectionConfidence: 0.5,
              minHandPresenceConfidence: 0.5,
              minTrackingConfidence: 0.5
            })
          ]);

          this._poseLandmarker = poseLandmarker;
          this._handLandmarker = handLandmarker;
          this._setModelState('ready', 'Pose ve El takip modelleri hazır.');
          return true;
        } catch (err) {
          this._initPromise = null;
          const msg = err && err.message
            ? `MediaPipe modelleri yüklenemedi: ${err.message}`
            : 'MediaPipe modelleri yüklenirken hata oluştu.';
          this._setModelState('error', msg);
          return false;
        }
      })();

      return this._initPromise;
    }

    async _loadVisionModule() {
      try {
        return await import('../vendor/mediapipe/vision_bundle.mjs');
      } catch (_localErr) {
        return await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/vision_bundle.mjs');
      }
    }

    async _createLandmarkerWithFallback(LandmarkerClass, fileset, opts) {
      const modelPath = opts.modelAssetPath;
      const common = Object.assign({}, opts);
      delete common.modelAssetPath;

      try {
        return await LandmarkerClass.createFromOptions(fileset, Object.assign({
          baseOptions: {
            modelAssetPath: modelPath,
            delegate: 'GPU'
          }
        }, common));
      } catch (_gpuErr) {
        return await LandmarkerClass.createFromOptions(fileset, Object.assign({
          baseOptions: {
            modelAssetPath: modelPath,
            delegate: 'CPU'
          }
        }, common));
      }
    }

    async start(videoEl, canvasEl, facingMode) {
      this._videoEl = videoEl;
      this._canvasEl = canvasEl;
      this._ctx = canvasEl ? canvasEl.getContext('2d') : null;
      this._facingMode = facingMode || 'user';

      this.setFacingMode(this._facingMode);

      const loaded = await this.ensureModelsLoaded();
      if (!loaded) {
        return false;
      }

      if (!this._videoEl || !this._canvasEl || !this._ctx) {
        this._setModelState('error', 'Çizim katmanı (canvas) veya video elementi bulunamadı.');
        return false;
      }

      this._running = true;
      this._lastVideoTime = -1;
      this._fpsFrames = 0;
      this._fpsLastTick = performance.now();
      this._prevPoseAngles = {};
      this._prevHandMetrics = {};

      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
      }
      this._rafId = requestAnimationFrame(this._loop);
      return true;
    }

    stop() {
      this._running = false;
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      this._lastVideoTime = -1;
      this._prevPoseAngles = {};
      this._prevHandMetrics = {};
      this._lastHandResult = null;
      this._frameCounter = 0;
      this._adaptiveHandSkip = false;
      this._currentFps = 0;

      this._clearCanvas();

      this.onAnalysis({
        active: false,
        fps: 0,
        pose: {
          personDetected: false,
          validPointCount: 0,
          landmarks: null,
          angles: {
            rightElbow: null,
            leftElbow: null,
            rightShoulder: null,
            leftShoulder: null,
            rightWristPose: null,
            leftWristPose: null
          }
        },
        hands: {
          handsDetected: 0,
          right: null,
          left: null,
          rawHands: []
        }
      });
    }

    setFacingMode(facingMode) {
      this._facingMode = facingMode || 'user';
      if (this._canvasEl) {
        this._canvasEl.classList.toggle('is-mirrored', this._facingMode === 'user');
      }
    }

    _loop() {
      if (!this._running) return;
      this._rafId = requestAnimationFrame(this._loop);

      const video = this._videoEl;
      const canvas = this._canvasEl;
      if (!video || !canvas || !this._ctx) return;

      if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0 || video.paused) {
        return;
      }

      // Aynı video karesini tekrar işlemeyi önle
      if (video.currentTime === this._lastVideoTime) {
        return;
      }
      this._lastVideoTime = video.currentTime;

      const now = performance.now();
      const safeTimestamp = Math.max(Math.floor(now), this._lastTimestampMs + 1);
      this._lastTimestampMs = safeTimestamp;

      this._syncCanvasSize(canvas);
      const drawRect = this._computeVideoRect(canvas.width, canvas.height, video.videoWidth, video.videoHeight);
      const aspectRatio = video.videoWidth / video.videoHeight;

      let poseResult = null;
      let handResult = this._lastHandResult;
      const detectStart = performance.now();
      this._frameCounter++;

      try {
        if (this._poseLandmarker) {
          poseResult = this._poseLandmarker.detectForVideo(video, safeTimestamp);
        }
        const runHandThisFrame = !this._adaptiveHandSkip || (this._frameCounter % 2 === 0);
        if (this._handLandmarker && runHandThisFrame) {
          handResult = this._handLandmarker.detectForVideo(video, safeTimestamp);
          this._lastHandResult = handResult;
        }
      } catch (_detectErr) {
        return;
      }

      const detectCost = performance.now() - detectStart;
      // Yavaş CPU cihazlarda kare hızını korumak için el tespitini her 2 karede bir çalıştır
      if (detectCost > 65) {
        this._adaptiveHandSkip = true;
      } else if (detectCost < 35) {
        this._adaptiveHandSkip = false;
      }

      const poseAnalysis = global.MizanAngles.analyzePose(poseResult, aspectRatio, this._prevPoseAngles);
      const handAnalysis = global.MizanAngles.analyzeHands(handResult, aspectRatio, this._prevHandMetrics);

      this._prevPoseAngles = poseAnalysis.angles;
      this._prevHandMetrics = {
        right: handAnalysis.right,
        left: handAnalysis.left
      };

      this._updateFps(now);
      this._drawOverlay(poseAnalysis, handAnalysis, drawRect);

      this.onAnalysis({
        active: true,
        fps: this._currentFps,
        aspectRatio: aspectRatio,
        pose: poseAnalysis,
        hands: handAnalysis
      });
    }

    _syncCanvasSize(canvas) {
      const targetW = canvas.clientWidth || 0;
      const targetH = canvas.clientHeight || 0;
      if (targetW > 0 && targetH > 0) {
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
      }
    }

    /**
     * object-fit: contain ile video karesinin canvas içindeki gerçek konumunu hesaplar.
     */
    _computeVideoRect(stageW, stageH, videoW, videoH) {
      if (!stageW || !stageH || !videoW || !videoH) {
        return { x: 0, y: 0, width: stageW, height: stageH };
      }
      const vidRatio = videoW / videoH;
      const stageRatio = stageW / stageH;

      let width, height, x, y;
      if (stageRatio > vidRatio) {
        height = stageH;
        width = stageH * vidRatio;
        x = (stageW - width) / 2;
        y = 0;
      } else {
        width = stageW;
        height = stageW / vidRatio;
        x = 0;
        y = (stageH - height) / 2;
      }

      return { x: x, y: y, width: width, height: height };
    }

    _clearCanvas() {
      if (this._ctx && this._canvasEl) {
        this._ctx.clearRect(0, 0, this._canvasEl.width, this._canvasEl.height);
      }
    }

    _drawOverlay(poseAnalysis, handAnalysis, rect) {
      const ctx = this._ctx;
      if (!ctx || !this._canvasEl) return;

      ctx.clearRect(0, 0, this._canvasEl.width, this._canvasEl.height);

      // 1. Vücut İskeleti (Omuz, Dirsek, Bilek, Kalça, Diz)
      if (poseAnalysis.personDetected && poseAnalysis.landmarks) {
        this._drawPoseSkeleton(ctx, poseAnalysis.landmarks, rect);
      }

      // 2. El İskeleti (21 Nokta)
      if (handAnalysis.rawHands && handAnalysis.rawHands.length > 0) {
        for (let i = 0; i < handAnalysis.rawHands.length; i++) {
          this._drawHandSkeleton(ctx, handAnalysis.rawHands[i], rect);
        }
      }
    }

    _drawPoseSkeleton(ctx, landmarks, rect) {
      const anglesApi = global.MizanAngles;
      const connections = anglesApi.POSE_DRAW_CONNECTIONS;
      const requiredKeys = anglesApi.POSE_REQUIRED_KEYS;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 0; i < connections.length; i++) {
        const idxA = connections[i][0];
        const idxB = connections[i][1];
        const ptA = landmarks[idxA];
        const ptB = landmarks[idxB];

        if (!anglesApi.isLandmarkValid(ptA, 0.45) || !anglesApi.isLandmarkValid(ptB, 0.45)) {
          continue;
        }

        const x1 = rect.x + ptA.x * rect.width;
        const y1 = rect.y + ptA.y * rect.height;
        const x2 = rect.x + ptB.x * rect.width;
        const y2 = rect.y + ptB.y * rect.height;

        const isLeft = idxA % 2 === 1 && idxB % 2 === 1;
        const isRight = idxA % 2 === 0 && idxB % 2 === 0;

        ctx.strokeStyle = isLeft
          ? 'rgba(101, 214, 173, 0.92)'
          : (isRight ? 'rgba(82, 199, 239, 0.92)' : 'rgba(220, 235, 250, 0.72)');
        ctx.lineWidth = 3.5;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      for (let i = 0; i < requiredKeys.length; i++) {
        const idx = requiredKeys[i];
        const pt = landmarks[idx];
        if (!anglesApi.isLandmarkValid(pt, 0.45)) continue;

        const cx = rect.x + pt.x * rect.width;
        const cy = rect.y + pt.y * rect.height;
        const isRight = idx % 2 === 0;

        ctx.fillStyle = isRight ? '#52c7ef' : '#65d6ad';
        ctx.strokeStyle = '#061321';
        ctx.lineWidth = 2;

        ctx.beginPath();
        ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawHandSkeleton(ctx, handEntry, rect) {
      const anglesApi = global.MizanAngles;
      const lm = handEntry.landmarks;
      const connections = anglesApi.HAND_CONNECTIONS;
      const isRight = handEntry.side === 'right';

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = isRight ? 'rgba(255, 184, 107, 0.9)' : 'rgba(162, 155, 254, 0.92)';
      ctx.lineWidth = 2.2;

      for (let i = 0; i < connections.length; i++) {
        const a = lm[connections[i][0]];
        const b = lm[connections[i][1]];
        if (!a || !b) continue;

        ctx.beginPath();
        ctx.moveTo(rect.x + a.x * rect.width, rect.y + a.y * rect.height);
        ctx.lineTo(rect.x + b.x * rect.width, rect.y + b.y * rect.height);
        ctx.stroke();
      }

      for (let i = 0; i < lm.length; i++) {
        const pt = lm[i];
        const cx = rect.x + pt.x * rect.width;
        const cy = rect.y + pt.y * rect.height;
        const isKeyTip = i === 0 || i === 4 || i === 8;

        ctx.fillStyle = isKeyTip ? '#ffffff' : (isRight ? '#ffb86b' : '#a29bfe');
        ctx.strokeStyle = '#061321';
        ctx.lineWidth = 1.5;

        ctx.beginPath();
        ctx.arc(cx, cy, isKeyTip ? 4.2 : 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }

    _updateFps(now) {
      this._fpsFrames++;
      const elapsed = now - this._fpsLastTick;
      if (elapsed >= 1000) {
        this._currentFps = Math.round((this._fpsFrames * 1000) / elapsed);
        this._fpsFrames = 0;
        this._fpsLastTick = now;
      }
    }

    _setModelState(state, message) {
      this.modelState = state;
      this.modelError = state === 'error' ? message : '';
      this.onModelState({
        state: state,
        message: message
      });
    }
  }

  global.MizanTracker = MizanTracker;
})(window);
