(function (global) {
  'use strict';

  /**
   * MİZAN Uygulama Denetleyicisi
   * Kamera, MediaPipe Pose & Hand Takibi, Eklem Açıları ve Türkçe Sesli Geri Bildirim modüllerini bağlar.
   */
  function initMizanApp() {
    const appMain = document.getElementById('appMain');
    const analysisView = document.getElementById('cameraAnalysisView');
    const videoEl = document.getElementById('cameraVideo');
    const canvasEl = document.getElementById('cameraOverlayCanvas');
    const stageEl = document.getElementById('cameraStage');

    const startBtn = document.getElementById('startCameraBtn');
    const stopBtn = document.getElementById('stopCameraBtn');
    const switchBtn = document.getElementById('switchCameraBtn');

    const statusBadge = document.getElementById('cameraStatusBadge');
    const statusText = document.getElementById('cameraStatusText');
    const feedbackEl = document.getElementById('cameraFeedback');
    const modelStatusNote = document.getElementById('modelStatusNote');

    const facingInfoEl = document.getElementById('cameraFacingInfo');
    const resolutionInfoEl = document.getElementById('cameraResolutionInfo');
    const deviceInfoEl = document.getElementById('cameraDeviceInfo');
    const overlayCameraEl = document.getElementById('cameraOverlayLabel');
    const overlayResEl = document.getElementById('cameraOverlayResolution');
    const fpsLabelEl = document.getElementById('trackerFpsLabel');

    const selectedMoveBadge = document.getElementById('cameraSelectedMove');
    const placeholderTitle = document.getElementById('cameraPlaceholderTitle');
    const placeholderDesc = document.getElementById('cameraPlaceholderDesc');

    // Canlı vücut açıları DOM elemanları
    const poseDetectionPill = document.getElementById('poseDetectionPill');
    const metricEls = {
      rightElbow: { val: document.getElementById('metricRightElbow'), card: document.getElementById('cardRightElbow') },
      leftElbow: { val: document.getElementById('metricLeftElbow'), card: document.getElementById('cardLeftElbow') },
      rightShoulder: { val: document.getElementById('metricRightShoulder'), card: document.getElementById('cardRightShoulder') },
      leftShoulder: { val: document.getElementById('metricLeftShoulder'), card: document.getElementById('cardLeftShoulder') },
      rightWrist: { val: document.getElementById('metricRightWrist'), card: document.getElementById('cardRightWrist') },
      leftWrist: { val: document.getElementById('metricLeftWrist'), card: document.getElementById('cardLeftWrist') }
    };

    // El ve parmak takibi DOM elemanları
    const handDetectionPill = document.getElementById('handDetectionPill');
    const handDom = {
      right: {
        card: document.getElementById('handRightCard'),
        state: document.getElementById('handRightState'),
        wrist: document.getElementById('handRightWrist'),
        thumb: document.getElementById('handRightThumb'),
        index: document.getElementById('handRightIndex'),
        others: document.getElementById('handRightOthers')
      },
      left: {
        card: document.getElementById('handLeftCard'),
        state: document.getElementById('handLeftState'),
        wrist: document.getElementById('handLeftWrist'),
        thumb: document.getElementById('handLeftThumb'),
        index: document.getElementById('handLeftIndex'),
        others: document.getElementById('handLeftOthers')
      }
    };

    // Sesli geri bildirim DOM elemanları
    const voiceToggleBtn = document.getElementById('voiceToggleBtn');
    const voiceTestBtn = document.getElementById('voiceTestBtn');
    const voiceVolumeRange = document.getElementById('voiceVolumeRange');
    const voiceVolumeLabel = document.getElementById('voiceVolumeLabel');
    const voiceLastMessage = document.getElementById('voiceLastMessage');
    const voiceActiveVoice = document.getElementById('voiceActiveVoice');
    const voiceSupportLabel = document.getElementById('voiceSupportLabel');

    // Şınav analizi DOM elemanları
    const pushupFormPill = document.getElementById('pushupFormPill');
    const pushupResetBtn = document.getElementById('pushupResetBtn');
    const pushupCompletedEl = document.getElementById('pushupCompletedReps');
    const pushupFaultyEl = document.getElementById('pushupFaultyReps');
    const pushupPhaseEl = document.getElementById('pushupPhaseLabel');
    const pushupElbowEl = document.getElementById('pushupElbowAngle');
    const pushupFormBox = document.getElementById('pushupFormBox');
    const pushupFormStatusEl = document.getElementById('pushupFormStatus');
    const pushupDurationEl = document.getElementById('pushupDuration');
    const pushupWarningBox = document.getElementById('pushupWarningBox');
    const pushupSideSubtle = document.getElementById('pushupSideSubtle');

    if (!videoEl || !startBtn || !stopBtn || !switchBtn || typeof global.MizanCamera !== 'function') {
      return;
    }

    let currentView = 'overview';
    let selectedMove = 'Şınav';
    let durationTimerId = null;

    const pushupAnalyzer = global.MizanExerciseAnalysis && typeof global.MizanExerciseAnalysis.PushupAnalyzer === 'function'
      ? new global.MizanExerciseAnalysis.PushupAnalyzer()
      : null;

    function formatDuration(ms) {
      const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
      const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const secs = String(totalSec % 60).padStart(2, '0');
      return `${mins}:${secs}`;
    }

    function renderPushupUI(snapshot) {
      if (!snapshot) return;

      if (pushupCompletedEl) pushupCompletedEl.textContent = String(snapshot.completedReps);
      if (pushupFaultyEl) pushupFaultyEl.textContent = String(snapshot.faultyReps);
      if (pushupPhaseEl) pushupPhaseEl.textContent = snapshot.phaseLabel;
      if (pushupElbowEl) pushupElbowEl.textContent = formatAngle(snapshot.elbowAngle);
      if (pushupFormStatusEl) pushupFormStatusEl.textContent = snapshot.formLabel;
      if (pushupDurationEl) pushupDurationEl.textContent = formatDuration(snapshot.elapsedMs);

      const isGood = snapshot.formCode === 'good_form';
      const isFault = snapshot.formCode === 'insufficient_depth' ||
        snapshot.formCode === 'hip_sag' ||
        snapshot.formCode === 'hip_pike' ||
        snapshot.formCode === 'uncontrolled_speed';
      const isWarn = snapshot.formCode === 'tracking_lost' || snapshot.formCode === 'waiting_posture';

      if (pushupFormBox) {
        pushupFormBox.classList.toggle('tone-good', isGood);
        pushupFormBox.classList.toggle('tone-bad', isFault);
        pushupFormBox.classList.toggle('tone-warn', isWarn);
      }

      if (pushupFormPill) {
        pushupFormPill.dataset.detected = snapshot.reliable ? 'true' : 'false';
        if (isFault) {
          pushupFormPill.dataset.error = 'true';
        } else {
          delete pushupFormPill.dataset.error;
        }
        pushupFormPill.textContent = snapshot.formLabel;
      }

      if (pushupSideSubtle) {
        if (snapshot.side === 'right') {
          pushupSideSubtle.textContent = 'Aktif izlenen taraf: Sağ (Omuz-Dirsek-Bilek-Kalça-Ayak Bileği)';
        } else if (snapshot.side === 'left') {
          pushupSideSubtle.textContent = 'Aktif izlenen taraf: Sol (Omuz-Dirsek-Bilek-Kalça-Ayak Bileği)';
        } else {
          pushupSideSubtle.textContent = 'Omuz · Dirsek · Bilek · Kalça · Ayak Bileği (Yan Profil)';
        }
      }

      if (pushupWarningBox) {
        if (selectedMove !== 'Şınav') {
          pushupWarningBox.hidden = false;
          pushupWarningBox.textContent = `Seçili hareket "${selectedMove}". Şu anda deneysel form analizi yalnızca "Şınav" için aktiftir; şınav analizini görmek için Şınav seçeneğine geçin.`;
        } else if (snapshot.active && snapshot.warning) {
          pushupWarningBox.hidden = false;
          pushupWarningBox.textContent = snapshot.warning;
        } else {
          pushupWarningBox.hidden = true;
          pushupWarningBox.textContent = '';
        }
      }
    }

    function startDurationTicker() {
      stopDurationTicker();
      durationTimerId = setInterval(function () {
        if (!pushupAnalyzer || !camera.isActive() || selectedMove !== 'Şınav') return;
        const snap = pushupAnalyzer.getSnapshot(Date.now(), true);
        if (pushupDurationEl) {
          pushupDurationEl.textContent = formatDuration(snap.elapsedMs);
        }
      }, 1000);
    }

    function stopDurationTicker() {
      if (durationTimerId) {
        clearInterval(durationTimerId);
        durationTimerId = null;
      }
    }

    function setFeedback(message, tone) {
      if (!feedbackEl) return;
      feedbackEl.textContent = message;
      feedbackEl.dataset.tone = tone || 'info';
    }

    function formatAngle(val) {
      return typeof val === 'number' && Number.isFinite(val) ? `${val}°` : '--';
    }

    function renderAngleCard(entry, angleVal) {
      if (!entry || !entry.val || !entry.card) return;
      const valid = typeof angleVal === 'number' && Number.isFinite(angleVal);
      entry.val.textContent = valid ? `${angleVal}°` : '--';
      entry.card.classList.toggle('is-valid', valid);
    }

    function renderHandCard(dom, handData) {
      if (!dom || !dom.card) return;
      if (!handData || !handData.detected) {
        dom.card.classList.remove('is-detected');
        if (dom.state) dom.state.textContent = 'Algılanmadı';
        if (dom.wrist) dom.wrist.textContent = '--';
        if (dom.thumb) dom.thumb.textContent = '--';
        if (dom.index) dom.index.textContent = '--';
        if (dom.others) dom.others.textContent = '--';
        return;
      }

      dom.card.classList.add('is-detected');
      if (dom.state) dom.state.textContent = 'Algılandı';
      if (dom.wrist) dom.wrist.textContent = formatAngle(handData.wristAngle);
      if (dom.thumb) {
        const thumbMoveTag = handData.thumbMoving ? ' (Hareket)' : '';
        dom.thumb.textContent = `${formatAngle(handData.thumbAngle)} · ${handData.thumbState}${thumbMoveTag}`;
      }
      if (dom.index) {
        const indexMoveTag = handData.indexMoving ? ' (Hareket)' : '';
        dom.index.textContent = `${formatAngle(handData.indexAngle)} · ${handData.indexState}${indexMoveTag}`;
      }
      if (dom.others) {
        dom.others.textContent = `${formatAngle(handData.middleAngle)} / ${formatAngle(handData.ringAngle)} / ${formatAngle(handData.pinkyAngle)}`;
      }
    }

    function resetAnalysisMetrics(isCameraOpen) {
      Object.keys(metricEls).forEach(function (k) {
        renderAngleCard(metricEls[k], null);
      });
      renderHandCard(handDom.right, null);
      renderHandCard(handDom.left, null);

      if (poseDetectionPill) {
        poseDetectionPill.dataset.detected = 'false';
        delete poseDetectionPill.dataset.error;
        poseDetectionPill.textContent = isCameraOpen ? 'Kişi algılanmadı' : 'Kamera kapalı';
      }

      if (handDetectionPill) {
        handDetectionPill.dataset.detected = 'false';
        handDetectionPill.textContent = isCameraOpen ? 'El algılanmadı' : 'Kamera kapalı';
      }

      if (fpsLabelEl && !isCameraOpen) {
        fpsLabelEl.textContent = '-- FPS';
      }
    }

    // Sesli geri bildirim servisi
    const speech = typeof global.MizanSpeech === 'function'
      ? new global.MizanSpeech({
          enabled: true,
          volume: 0.85,
          onStatusChange: function (info) {
            if (voiceToggleBtn) {
              voiceToggleBtn.textContent = info.enabled ? 'Sesli Bildirim: Açık' : 'Sesli Bildirim: Kapalı';
              voiceToggleBtn.classList.toggle('is-on', info.enabled);
            }
            if (voiceVolumeLabel && typeof info.volume === 'number') {
              voiceVolumeLabel.textContent = `${Math.round(info.volume * 100)}%`;
            }
            if (voiceLastMessage && info.lastText) {
              voiceLastMessage.textContent = info.lastText;
            }
            if (voiceActiveVoice) {
              voiceActiveVoice.textContent = speech.getVoiceInfo();
            }
          }
        })
      : null;

    if (speech) {
      if (voiceActiveVoice) voiceActiveVoice.textContent = speech.getVoiceInfo();
      if (voiceSupportLabel) {
        voiceSupportLabel.textContent = speech.isSupported() ? 'Türkçe (tr-TR)' : 'Desteklenmiyor';
      }
      if (!speech.isSupported()) {
        if (voiceToggleBtn) voiceToggleBtn.disabled = true;
        if (voiceTestBtn) voiceTestBtn.disabled = true;
        if (voiceVolumeRange) voiceVolumeRange.disabled = true;
        if (voiceLastMessage) voiceLastMessage.textContent = 'Bu tarayıcı SpeechSynthesis API desteklemiyor.';
      }
    }

    // MediaPipe Pose & Hand takip modülü
    const tracker = typeof global.MizanTracker === 'function'
      ? new global.MizanTracker({
          onModelState: function (info) {
            if (modelStatusNote) {
              modelStatusNote.dataset.state = info.state;
              modelStatusNote.textContent = info.message;
            }
            if (info.state === 'error') {
              setFeedback(info.message, 'error');
              if (poseDetectionPill) {
                poseDetectionPill.dataset.detected = 'false';
                poseDetectionPill.dataset.error = 'true';
                poseDetectionPill.textContent = 'Model hatası';
              }
            }
          },
          onAnalysis: function (analysis) {
            if (!analysis.active) {
              resetAnalysisMetrics(camera.isActive());
              return;
            }

            if (fpsLabelEl) {
              fpsLabelEl.textContent = analysis.fps > 0 ? `${analysis.fps} FPS` : 'Ölçülüyor';
            }

            const pose = analysis.pose;
            const hands = analysis.hands;

            const totalPoseKeys = global.MizanAngles && global.MizanAngles.POSE_REQUIRED_KEYS
              ? global.MizanAngles.POSE_REQUIRED_KEYS.length
              : 12;

            if (poseDetectionPill) {
              delete poseDetectionPill.dataset.error;
              poseDetectionPill.dataset.detected = pose.personDetected ? 'true' : 'false';
              poseDetectionPill.textContent = pose.personDetected
                ? `Kişi algılandı (${pose.validPointCount}/${totalPoseKeys} nokta)`
                : 'Kişi algılanmadı';
            }

            // Vücut açıları — kişi kadrajdan çıktığında otomatik '--' olur
            const rightWristVal = hands.right && typeof hands.right.wristAngle === 'number'
              ? hands.right.wristAngle
              : pose.angles.rightWristPose;
            const leftWristVal = hands.left && typeof hands.left.wristAngle === 'number'
              ? hands.left.wristAngle
              : pose.angles.leftWristPose;

            renderAngleCard(metricEls.rightElbow, pose.angles.rightElbow);
            renderAngleCard(metricEls.leftElbow, pose.angles.leftElbow);
            renderAngleCard(metricEls.rightShoulder, pose.angles.rightShoulder);
            renderAngleCard(metricEls.leftShoulder, pose.angles.leftShoulder);
            renderAngleCard(metricEls.rightWrist, rightWristVal);
            renderAngleCard(metricEls.leftWrist, leftWristVal);

            // El & parmak takibi (vücut pozundan bağımsız)
            if (handDetectionPill) {
              handDetectionPill.dataset.detected = hands.handsDetected > 0 ? 'true' : 'false';
              handDetectionPill.textContent = hands.handsDetected > 0
                ? `${hands.handsDetected} el algılandı`
                : 'El algılanmadı';
            }
            renderHandCard(handDom.right, hands.right);
            renderHandCard(handDom.left, hands.left);

            // Şınav analizi (seçili hareket Şınav iken gerçek zamanlı değerlendirme)
            let pushupSnapshot = null;
            if (pushupAnalyzer) {
              if (selectedMove === 'Şınav') {
                pushupSnapshot = pushupAnalyzer.update({
                  active: true,
                  pose: pose,
                  aspectRatio: analysis.aspectRatio,
                  nowMs: Date.now()
                });
              } else {
                pushupSnapshot = pushupAnalyzer.getSnapshot(Date.now(), false);
              }
              renderPushupUI(pushupSnapshot);
            }

            // Türkçe sesli geri bildirim
            if (speech) {
              if (selectedMove === 'Şınav' && pushupSnapshot && pushupSnapshot.active) {
                if (pushupSnapshot.event) {
                  speech.processExerciseSnapshot(pushupSnapshot);
                } else if (pushupSnapshot.formCode === 'waiting_posture') {
                  // Şınav pozisyonuna geçmeden önceki serbest açı testleri
                  speech.processAnalysis(analysis);
                }
              } else {
                speech.processAnalysis(analysis);
              }
            }
          }
        })
      : null;

    function updateStatusUI(state, message, facingMode) {
      const labels = {
        idle: 'Hazır (Kapalı)',
        starting: 'Başlatılıyor...',
        active: 'Kamera Açık',
        error: 'Kamera Hatası'
      };

      if (statusBadge) {
        statusBadge.dataset.state = state;
      }
      if (statusText) {
        statusText.textContent = labels[state] || 'Hazır';
      }

      const isActive = state === 'active';
      const isStarting = state === 'starting';

      if (stageEl) {
        stageEl.classList.toggle('is-live', isActive);
      }

      if (videoEl) {
        videoEl.classList.toggle('is-mirrored', isActive && facingMode === 'user');
      }

      if (tracker) {
        tracker.setFacingMode(facingMode);
      }

      startBtn.disabled = isActive || isStarting;
      stopBtn.disabled = !isActive && !isStarting;
      switchBtn.disabled = isStarting;

      if (placeholderTitle && placeholderDesc) {
        if (state === 'starting') {
          placeholderTitle.textContent = 'Kamera açılıyor...';
          placeholderDesc.textContent = 'Tarayıcı kamera izni isterse lütfen İzin Ver seçeneğini onaylayın.';
        } else if (state === 'error') {
          placeholderTitle.textContent = 'Kamera başlatılamadı';
          placeholderDesc.textContent = message || 'Aşağıdaki durum mesajını inceleyip tekrar deneyin.';
        } else {
          placeholderTitle.textContent = 'Kamera şu anda kapalı';
          placeholderDesc.textContent = 'Gerçek cihaz kameranızı açmak için "Kamerayı Başlat" butonuna dokunun.';
        }
      }

      if (facingInfoEl) {
        facingInfoEl.textContent = isActive
          ? camera.getFacingLabel(facingMode)
          : `Seçili: ${camera.getFacingLabel(facingMode)}`;
      }
    }

    const camera = new global.MizanCamera({
      videoElement: videoEl,
      onStateChange: function (payload) {
        updateStatusUI(payload.state, payload.message, payload.facingMode);

        if (payload.state === 'active') {
          setFeedback(payload.message, 'success');
          if (pushupAnalyzer) {
            pushupAnalyzer.reset();
            renderPushupUI(pushupAnalyzer.getSnapshot(Date.now(), selectedMove === 'Şınav'));
            startDurationTicker();
          }
          if (tracker) {
            tracker.start(videoEl, canvasEl, payload.facingMode);
          }
        } else if (payload.state === 'starting') {
          setFeedback(payload.message, 'warning');
        } else if (payload.state === 'idle') {
          stopDurationTicker();
          if (tracker) tracker.stop();
          if (pushupAnalyzer) {
            renderPushupUI(pushupAnalyzer.update({ active: false, nowMs: Date.now() }));
          }
          if (speech) speech.resetSession();
          resetAnalysisMetrics(false);
          if (payload.message) {
            setFeedback(payload.message, 'info');
          }
        } else if (payload.state === 'error') {
          stopDurationTicker();
          if (tracker) tracker.stop();
          if (pushupAnalyzer) {
            renderPushupUI(pushupAnalyzer.update({ active: false, nowMs: Date.now() }));
          }
          resetAnalysisMetrics(false);
        }
      },
      onStreamInfo: function (info) {
        if (stageEl) {
          if (info.aspectRatio && Number.isFinite(info.aspectRatio)) {
            stageEl.style.setProperty('--camera-aspect', String(info.aspectRatio));
          } else {
            stageEl.style.removeProperty('--camera-aspect');
          }
        }

        const hasDims = info.width > 0 && info.height > 0;
        const resLabel = hasDims ? `${info.width}×${info.height}` : '--';

        if (resolutionInfoEl) resolutionInfoEl.textContent = resLabel;
        if (overlayResEl) overlayResEl.textContent = resLabel;
        if (overlayCameraEl) {
          overlayCameraEl.textContent = hasDims ? camera.getFacingLabel(info.facingMode) : 'Kamera';
        }
        if (deviceInfoEl) {
          deviceInfoEl.textContent = info.deviceLabel || (hasDims ? 'Aktif Kamera' : '--');
        }
      },
      onError: function (err) {
        setFeedback(err.message, err.recoverable ? 'warning' : 'error');
      }
    });

    function syncSelectedMove(moveName) {
      selectedMove = moveName || 'Şınav';
      if (selectedMoveBadge) {
        selectedMoveBadge.textContent = selectedMove;
      }

      document.querySelectorAll('.pick').forEach(function (btn) {
        btn.classList.toggle('selected', btn.dataset.move === selectedMove);
      });

      document.querySelectorAll('.camera-move-chip').forEach(function (btn) {
        btn.classList.toggle('selected', btn.dataset.move === selectedMove);
      });

      const moveNotice = document.getElementById('moveNotice');
      if (moveNotice) {
        moveNotice.innerHTML = 'Seçili hareket: <strong>' + selectedMove + '</strong>. Kamera analizi ekranından gerçek kamerayı açabilirsiniz.';
      }

      if (pushupAnalyzer) {
        renderPushupUI(pushupAnalyzer.getSnapshot(Date.now(), camera.isActive() && selectedMove === 'Şınav'));
      }
    }

    function setActiveView(viewName) {
      currentView = viewName || 'overview';
      const isCameraView = currentView === 'camera';

      if (!isCameraView && camera.isActive()) {
        camera.stop('Başka bir ekrana geçildiği için kamera kapatıldı.');
      }

      if (appMain) {
        appMain.classList.toggle('camera-active', isCameraView);
      }

      if (analysisView) {
        analysisView.classList.toggle('active', isCameraView);
      }

      document.querySelectorAll('.side-link').forEach(function (btn) {
        btn.classList.toggle('active', btn.dataset.view === currentView);
      });

      document.querySelectorAll('.mobile-view-tab').forEach(function (btn) {
        btn.classList.toggle('active', btn.dataset.view === currentView);
      });

      const titles = {
        overview: 'Genel bakış',
        camera: 'Canlı kamera analizi',
        training: 'Antrenmanlar',
        reports: 'Raporlar',
        profile: 'Profil ve ayarlar'
      };

      const subtitles = {
        overview: 'Antrenman geçmişini ve gelişim göstergelerini incele.',
        camera: 'Kameranı başlat, eklem açılarını gerçek zamanlı izle ve Türkçe sesli geri bildirim al.',
        training: 'Antrenman geçmişi ve hareket seçimi.',
        reports: 'Raporlama ekranı tasarım ön izlemesi.',
        profile: 'Hesap alanı tasarım ön izlemesi.'
      };

      const isCoach = document.getElementById('appShell')?.classList.contains('coach-mode');
      const dashTitle = document.getElementById('dashTitle');
      const dashSubtitle = document.getElementById('dashSubtitle');

      if (dashTitle) {
        dashTitle.textContent = currentView === 'overview' && isCoach
          ? 'Takım genel bakışı'
          : (titles[currentView] || 'Genel bakış');
      }

      if (dashSubtitle) {
        dashSubtitle.textContent = currentView === 'overview' && isCoach
          ? 'Sporcularının gelişimini ve grup performansını takip et.'
          : (subtitles[currentView] || subtitles.overview);
      }
    }

    // Kamera kontrol butonları
    startBtn.addEventListener('click', function () {
      camera.start();
    });

    stopBtn.addEventListener('click', function () {
      camera.stop('Kamera kullanıcı tarafından durduruldu.');
    });

    switchBtn.addEventListener('click', function () {
      camera.switchCamera();
    });

    // Sesli geri bildirim kontrolleri
    if (voiceToggleBtn && speech) {
      voiceToggleBtn.addEventListener('click', function () {
        speech.setEnabled(!speech.enabled);
      });
    }

    if (voiceVolumeRange && speech) {
      voiceVolumeRange.addEventListener('input', function () {
        speech.setVolume(Number(voiceVolumeRange.value) / 100);
      });
    }

    if (voiceTestBtn && speech) {
      voiceTestBtn.addEventListener('click', function () {
        speech.speak('Mizan Türkçe sesli geri bildirim hazır.', {
          force: true,
          ignoreDisabled: true,
          key: 'manual_test'
        });
      });
    }

    if (pushupResetBtn && pushupAnalyzer) {
      pushupResetBtn.addEventListener('click', function () {
        pushupAnalyzer.reset();
        renderPushupUI(pushupAnalyzer.getSnapshot(Date.now(), camera.isActive() && selectedMove === 'Şınav'));
      });
    }

    // Hareket seçimi senkronizasyonu
    document.querySelectorAll('.pick, .camera-move-chip').forEach(function (btn) {
      btn.addEventListener('click', function () {
        syncSelectedMove(btn.dataset.move);
      });
    });

    // Kenar çubuğu ve mobil sekme geçişleri
    document.querySelectorAll('.side-link, .mobile-view-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setActiveView(btn.dataset.view);
      });
    });

    // "Kamera analiz ekranını aç" kısayol butonları
    document.querySelectorAll('[data-open-camera]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setActiveView('camera');
      });
    });

    // Sayfadan/uygulamadan çıkıldığında kamerayı ve takibi kapat
    const originalShowMarketing = global.showMarketing;
    global.showMarketing = function () {
      if (camera.isActive()) {
        camera.stop('Ana sayfaya dönüldüğü için kamera kapatıldı.');
      }
      if (typeof originalShowMarketing === 'function') {
        originalShowMarketing();
      }
    };

    global.addEventListener('beforeunload', function () {
      stopDurationTicker();
      if (tracker) tracker.stop();
      if (speech) speech.cancel();
      camera.stop();
    });

    updateStatusUI('idle', '', 'user');
    resetAnalysisMetrics(false);
    if (pushupAnalyzer) {
      renderPushupUI(pushupAnalyzer.getSnapshot(Date.now(), false));
    }

    const support = camera.checkSupport();
    if (!support.supported) {
      setFeedback(support.message, 'warning');
    } else {
      setFeedback('Kamera hazır. Başlatmak için "Kamerayı Başlat" butonuna tıklayın.', 'info');
    }

    global.MizanApp = {
      camera: camera,
      tracker: tracker,
      speech: speech,
      pushupAnalyzer: pushupAnalyzer,
      setView: setActiveView,
      setMove: syncSelectedMove
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMizanApp);
  } else {
    initMizanApp();
  }
})(window);
