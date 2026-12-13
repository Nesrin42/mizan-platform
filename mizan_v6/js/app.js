(function (global) {
  'use strict';

  /**
   * MİZAN Uygulama Denetleyicisi
   * Kamera, MediaPipe Pose & Hand Takibi, Ortak Hareket Analiz Motoru (6 branş/egzersiz),
   * Ortak Türkçe Sesli Geri Bildirim ve Raporlama modüllerini bağlar.
   */
  function initMizanApp() {
    const appMain = document.getElementById('appMain');
    const analysisView = document.getElementById('cameraAnalysisView');
    const reportsView = document.getElementById('reportsView');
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
    const selectedCategoryTag = document.getElementById('selectedCategoryTag');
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

    // Türkçe sesli geri bildirim DOM elemanları
    const voiceToggleBtn = document.getElementById('voiceToggleBtn');
    const voiceTestBtn = document.getElementById('voiceTestBtn');
    const voiceVolumeRange = document.getElementById('voiceVolumeRange');
    const voiceVolumeLabel = document.getElementById('voiceVolumeLabel');
    const voiceRateRange = document.getElementById('voiceRateRange');
    const voiceRateLabel = document.getElementById('voiceRateLabel');
    const voicePlaybackStatus = document.getElementById('voicePlaybackStatus');
    const voiceLastMessage = document.getElementById('voiceLastMessage');
    const voiceActiveVoice = document.getElementById('voiceActiveVoice');
    const voiceSupportLabel = document.getElementById('voiceSupportLabel');

    // Ortak Hareket Analiz Paneli DOM elemanları
    const enginePanelTitle = document.getElementById('enginePanelTitle');
    const engineSideSubtle = document.getElementById('engineSideSubtle');
    const engineReliabilityPill = document.getElementById('engineReliabilityPill');
    const engineFormPill = document.getElementById('engineFormPill');
    const engineResetBtn = document.getElementById('engineResetBtn');

    const engineCounterLabel = document.getElementById('engineCounterLabel');
    const engineTotalCount = document.getElementById('engineTotalCount');
    const engineGoodLabel = document.getElementById('engineGoodLabel');
    const engineGoodCount = document.getElementById('engineGoodCount');
    const engineBadLabel = document.getElementById('engineBadLabel');
    const engineBadCount = document.getElementById('engineBadCount');
    const enginePhaseLabel = document.getElementById('enginePhaseLabel');
    const engineFormBox = document.getElementById('engineFormBox');
    const engineFormStatus = document.getElementById('engineFormStatus');
    const engineDuration = document.getElementById('engineDuration');
    const engineModuleMetrics = document.getElementById('engineModuleMetrics');
    const engineGuidanceText = document.getElementById('engineGuidanceText');
    const engineWarningBox = document.getElementById('engineWarningBox');
    const liveHistoryBody = document.getElementById('liveHistoryBody');

    // Raporlama DOM elemanları
    const saveSessionReportBtn = document.getElementById('saveSessionReportBtn');
    const exportCsvReportBtn = document.getElementById('exportCsvReportBtn');
    const printPdfReportBtn = document.getElementById('printPdfReportBtn');
    const savedReportsList = document.getElementById('savedReportsList');
    const clearReportsBtn = document.getElementById('clearReportsBtn');

    if (!videoEl || !startBtn || !stopBtn || !switchBtn || typeof global.MizanCamera !== 'function') {
      return;
    }

    let currentView = 'overview';
    let selectedMove = 'Şınav';
    let durationTimerId = null;
    let manualSavedForSession = false;

    const fmtClock = global.MizanMovementState
      ? global.MizanMovementState.formatDurationClock
      : function (ms) {
          const s = Math.max(0, Math.floor((ms || 0) / 1000));
          return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
        };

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

    // Sesli geri bildirim ve ortak FeedbackManager
    const playbackLabels = {
      idle: 'Hazır',
      waiting_voice: 'Ses motoru bekleniyor...',
      speaking: 'Konuşuyor...',
      completed: 'Tamamlandı',
      error: 'Ses Hatası'
    };

    const speech = typeof global.MizanSpeech === 'function'
      ? new global.MizanSpeech({
          enabled: true,
          volume: 0.85,
          rate: 1.0,
          onStatusChange: function (info) {
            if (voiceToggleBtn) {
              voiceToggleBtn.textContent = info.enabled ? 'Sesli Bildirim: Açık' : 'Sesli Bildirim: Kapalı';
              voiceToggleBtn.classList.toggle('is-on', info.enabled);
            }
            if (voiceVolumeLabel && typeof info.volume === 'number') {
              voiceVolumeLabel.textContent = `${Math.round(info.volume * 100)}%`;
            }
            if (voiceRateLabel && typeof info.rate === 'number') {
              voiceRateLabel.textContent = `${info.rate.toFixed(1)}x`;
            }
            if (voicePlaybackStatus && info.playbackState) {
              voicePlaybackStatus.textContent = info.error || (playbackLabels[info.playbackState] || 'Hazır');
            }
            if (voiceLastMessage && info.error) {
              voiceLastMessage.textContent = info.error;
            } else if (voiceLastMessage && info.lastText) {
              voiceLastMessage.textContent = info.lastText;
            }
            if (voiceActiveVoice) {
              voiceActiveVoice.textContent = speech.getVoiceInfo();
            }
          }
        })
      : null;

    const feedbackManager = global.MizanFeedbackManager && typeof global.MizanFeedbackManager.FeedbackManager === 'function'
      ? new global.MizanFeedbackManager.FeedbackManager(speech)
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
        if (voiceRateRange) voiceRateRange.disabled = true;
        if (voicePlaybackStatus) voicePlaybackStatus.textContent = 'Desteklenmiyor';
        if (voiceLastMessage) voiceLastMessage.textContent = 'Hata: Bu tarayıcı SpeechSynthesis sesli bildirim API desteklemiyor.';
      }
    }

    // Ortak Hareket Analiz ve Sayaç Motoru
    const movementEngine = global.MizanMovementEngine && typeof global.MizanMovementEngine.MovementEngine === 'function'
      ? new global.MizanMovementEngine.MovementEngine({ feedbackManager: feedbackManager })
      : null;

    function renderEngineUI(snap, history) {
      if (!snap) return;

      if (enginePanelTitle) {
        enginePanelTitle.textContent = `Ortak Hareket Analizi — ${snap.moduleName}`;
      }
      if (selectedCategoryTag) {
        selectedCategoryTag.textContent = snap.category === 'sport' ? 'Spor Dalı' : 'Egzersiz';
      }
      if (engineSideSubtle) {
        const sideLabel = snap.side === 'right' ? 'Sağ taraf aktif' : (snap.side === 'left' ? 'Sol taraf aktif' : 'Kamera verisi bekleniyor');
        engineSideSubtle.textContent = `${snap.moduleName} (${snap.category === 'sport' ? 'Spor' : 'Egzersiz'}) · ${sideLabel}`;
      }

      if (engineCounterLabel) engineCounterLabel.textContent = snap.counterLabel;
      if (engineTotalCount) {
        engineTotalCount.textContent = snap.isStaticHold
          ? fmtClock(snap.totalCount * 1000)
          : String(snap.totalCount);
      }

      if (engineGoodLabel) {
        engineGoodLabel.textContent = snap.isStaticHold
          ? 'Doğru form süresi'
          : (snap.category === 'sport' ? 'Dengeli algılanan' : 'Doğru tekrar');
      }
      if (engineGoodCount) {
        engineGoodCount.textContent = snap.isStaticHold
          ? fmtClock(snap.goodFormMs)
          : String(snap.completedReps);
      }

      if (engineBadLabel) {
        engineBadLabel.textContent = snap.isStaticHold
          ? 'Form bozulma süresi'
          : (snap.moduleId === 'situp' || snap.moduleId === 'pushup' ? 'Hatalı / yarım' : 'Form uyarılı');
      }
      if (engineBadCount) {
        engineBadCount.textContent = snap.isStaticHold
          ? fmtClock(snap.badFormMs)
          : String(snap.faultyReps);
      }

      if (enginePhaseLabel) enginePhaseLabel.textContent = snap.phaseLabel;
      if (engineFormStatus) engineFormStatus.textContent = snap.formLabel;
      if (engineDuration) engineDuration.textContent = fmtClock(snap.elapsedMs);

      if (engineFormBox) {
        engineFormBox.classList.toggle('tone-good', snap.formTone === 'good');
        engineFormBox.classList.toggle('tone-bad', snap.formTone === 'bad');
        engineFormBox.classList.toggle('tone-warn', snap.formTone === 'warn');
      }

      if (engineReliabilityPill) {
        engineReliabilityPill.dataset.detected = snap.reliable ? 'true' : 'false';
        engineReliabilityPill.textContent = snap.active ? snap.reliabilityLabel : 'Algılama bekleniyor';
      }

      if (engineFormPill) {
        engineFormPill.dataset.detected = snap.formTone === 'good' ? 'true' : 'false';
        if (snap.formTone === 'bad') {
          engineFormPill.dataset.error = 'true';
        } else {
          delete engineFormPill.dataset.error;
        }
        engineFormPill.textContent = snap.formLabel;
      }

      if (engineGuidanceText && snap.cameraGuidance) {
        engineGuidanceText.textContent = `Kamera rehberi: ${snap.cameraGuidance}`;
      }

      if (engineWarningBox) {
        if (snap.active && snap.warning) {
          engineWarningBox.hidden = false;
          engineWarningBox.textContent = snap.warning;
        } else {
          engineWarningBox.hidden = true;
          engineWarningBox.textContent = '';
        }
      }

      if (engineModuleMetrics) {
        engineModuleMetrics.innerHTML = (snap.metrics || []).map(function (m) {
          return `<div class="module-submetric-item"><span>${escapeHtml(m.label)}</span><strong>${escapeHtml(m.value)}</strong></div>`;
        }).join('');
      }

      if (liveHistoryBody) {
        const list = Array.isArray(history) ? history : [];
        if (!list.length) {
          liveHistoryBody.innerHTML = '<tr><td colspan="7" style="color:var(--muted)">Henüz tamamlanan hareket kaydı yok.</td></tr>';
        } else {
          liveHistoryBody.innerHTML = list.slice(-8).reverse().map(function (item) {
            const dur = item.durationMs > 0 ? `${(item.durationMs / 1000).toFixed(1)} sn` : '--';
            const intv = item.intervalMs > 0 ? `${(item.intervalMs / 1000).toFixed(1)} sn` : '--';
            return `<tr>
              <td>${item.index}</td>
              <td>${fmtClock(item.elapsedMs)}</td>
              <td>${escapeHtml(item.outcomeLabel)}</td>
              <td>${dur}</td>
              <td>${intv}</td>
              <td>${escapeHtml(item.formLabel)}</td>
              <td>${escapeHtml(item.detail)}</td>
            </tr>`;
          }).join('');
        }
      }
    }

    function escapeHtml(str) {
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function renderSavedReports() {
      if (!savedReportsList || !movementEngine) return;
      const reports = movementEngine.getSavedReports();
      if (!reports.length) {
        savedReportsList.innerHTML = '<div class="notice">Henüz kaydedilmiş gerçek antrenman raporu bulunmuyor. Kamera analizi ekranında bir oturum tamamlayıp "Oturum Raporunu Kaydet" butonuna basabilir veya kamerayı durdurabilirsiniz.</div>';
        return;
      }

      savedReportsList.innerHTML = reports.map(function (r) {
        const avgStr = r.avgRepDurationMs > 0 ? `${(r.avgRepDurationMs / 1000).toFixed(1)} sn` : '--';
        return `<article class="saved-report-card">
          <div class="saved-report-head">
            <div>
              <h4>${escapeHtml(r.moduleName)} · ${escapeHtml(r.createdAtLocal)}</h4>
              <span>${escapeHtml(r.counterLabel || 'Toplam Hareket')}</span>
            </div>
            <div class="report-toolbar" style="margin-top:0">
              <button type="button" class="btn btn-quiet" data-report-csv="${escapeHtml(r.id)}">CSV İndir</button>
              <button type="button" class="btn btn-quiet" data-report-pdf="${escapeHtml(r.id)}">PDF / Yazdır</button>
            </div>
          </div>
          <div class="saved-report-stats">
            <div class="pushup-stat-box"><span>Toplam hareket</span><strong>${r.totalMovements}</strong></div>
            <div class="pushup-stat-box tone-good"><span>Tamamlanan</span><strong>${r.completedReps}</strong></div>
            <div class="pushup-stat-box tone-bad"><span>Hatalı / Yarım</span><strong>${r.faultyReps}</strong></div>
            <div class="pushup-stat-box"><span>Antrenman süresi</span><strong>${fmtClock(r.durationMs)}</strong></div>
            <div class="pushup-stat-box"><span>Ort. tekrar süresi</span><strong>${avgStr}</strong></div>
            <div class="pushup-stat-box tone-good"><span>Formda kalma</span><strong>${fmtClock(r.goodFormMs)}</strong></div>
          </div>
        </article>`;
      }).join('');

      savedReportsList.querySelectorAll('[data-report-csv]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const found = reports.find(function (x) { return x.id === btn.dataset.reportCsv; });
          if (found) downloadCsvReport(found);
        });
      });

      savedReportsList.querySelectorAll('[data-report-pdf]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const found = reports.find(function (x) { return x.id === btn.dataset.reportPdf; });
          if (found) openPrintablePdf(found);
        });
      });
    }

    function downloadCsvReport(report) {
      if (!movementEngine) return;
      const csv = movementEngine.exportReportCsv(report);
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mizan_${report.moduleId || 'rapor'}_${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    function openPrintablePdf(report) {
      if (!movementEngine) return;
      const html = movementEngine.buildPrintableReportHtml(report);
      const win = global.open('', '_blank', 'width=900,height=700');
      if (!win) {
        setFeedback('Yazdırma penceresi tarayıcı tarafından engellendi; açılır pencerelere izin verin.', 'warning');
        return;
      }
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(function () {
        win.print();
      }, 250);
    }

    function startDurationTicker() {
      stopDurationTicker();
      durationTimerId = setInterval(function () {
        if (!movementEngine || !camera.isActive()) return;
        if (engineDuration) {
          engineDuration.textContent = fmtClock(movementEngine.getCurrentDurationMs(Date.now()));
        }
      }, 1000);
    }

    function stopDurationTicker() {
      if (durationTimerId) {
        clearInterval(durationTimerId);
        durationTimerId = null;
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

            // Ortak Hareket Motoru — seçili spor/egzersiz analizi ve sesli geri bildirim
            if (movementEngine) {
              const result = movementEngine.processFrame({
                active: true,
                pose: pose,
                hands: hands,
                aspectRatio: analysis.aspectRatio,
                nowMs: Date.now()
              });
              renderEngineUI(result, movementEngine.getMovementHistory());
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
          manualSavedForSession = false;
          if (movementEngine) {
            const snap = movementEngine.startSession(Date.now());
            renderEngineUI(snap, movementEngine.getMovementHistory());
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
          if (movementEngine) {
            const finalRep = movementEngine.stopSession(Date.now());
            if (finalRep && !manualSavedForSession) {
              const saved = movementEngine.saveReport(finalRep);
              if (saved) renderSavedReports();
            }
            manualSavedForSession = false;
            renderEngineUI(movementEngine.getIdleSnapshot(Date.now(), false), movementEngine.getMovementHistory());
          }
          if (feedbackManager) feedbackManager.resetSession();
          resetAnalysisMetrics(false);
          if (payload.message) {
            setFeedback(payload.message, 'info');
          }
        } else if (payload.state === 'error') {
          stopDurationTicker();
          if (tracker) tracker.stop();
          if (movementEngine) {
            movementEngine.stopSession(Date.now());
            renderEngineUI(movementEngine.getIdleSnapshot(Date.now(), false), movementEngine.getMovementHistory());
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

      if (movementEngine) {
        movementEngine.setModule(selectedMove);
        if (camera.isActive()) {
          movementEngine.startSession(Date.now());
        }
        renderEngineUI(movementEngine.getIdleSnapshot(Date.now(), camera.isActive()), movementEngine.getMovementHistory());
      }
    }

    function setActiveView(viewName) {
      currentView = viewName || 'overview';
      const isCameraView = currentView === 'camera';
      const isReportsView = currentView === 'reports';

      if (!isCameraView && camera.isActive()) {
        camera.stop('Başka bir ekrana geçildiği için kamera kapatıldı.');
      }

      if (appMain) {
        appMain.classList.toggle('camera-active', isCameraView);
        appMain.classList.toggle('reports-active', isReportsView);
      }

      if (analysisView) {
        analysisView.classList.toggle('active', isCameraView);
      }

      if (reportsView) {
        reportsView.classList.toggle('active', isReportsView);
        if (isReportsView) {
          renderSavedReports();
        }
      }

      document.querySelectorAll('.side-link').forEach(function (btn) {
        btn.classList.toggle('active', btn.dataset.view === currentView);
      });

      document.querySelectorAll('.mobile-view-tab').forEach(function (btn) {
        btn.classList.toggle('active', btn.dataset.view === currentView);
      });

      const titles = {
        overview: 'Genel bakış',
        camera: 'Canlı hareket analizi',
        training: 'Antrenmanlar',
        reports: 'Antrenman raporları',
        profile: 'Profil ve ayarlar'
      };

      const subtitles = {
        overview: 'Antrenman geçmişini ve gelişim göstergelerini incele.',
        camera: 'Spor veya egzersiz seç, gerçek kameranı aç ve canlı eklem analizi ile sesli bildirim al.',
        training: 'Antrenman geçmişi ve hareket seçimi.',
        reports: 'Gerçek kamera oturumlarından üretilen tekrar, süre ve form raporları.',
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
      if (feedbackManager) feedbackManager.markUserInteracted();
      camera.start();
    });

    stopBtn.addEventListener('click', function () {
      camera.stop('Kamera kullanıcı tarafından durduruldu.');
    });

    switchBtn.addEventListener('click', function () {
      camera.switchCamera();
    });

    // Sesli geri bildirim kontrolleri
    if (voiceToggleBtn && feedbackManager) {
      voiceToggleBtn.addEventListener('click', function () {
        feedbackManager.markUserInteracted();
        feedbackManager.setEnabled(!feedbackManager.isEnabled());
      });
    }

    if (voiceVolumeRange && feedbackManager) {
      voiceVolumeRange.addEventListener('input', function () {
        feedbackManager.setVolume(Number(voiceVolumeRange.value) / 100);
      });
    }

    if (voiceRateRange && feedbackManager) {
      voiceRateRange.addEventListener('input', function () {
        feedbackManager.setRate(Number(voiceRateRange.value) / 100);
      });
    }

    if (voiceTestBtn && feedbackManager) {
      voiceTestBtn.addEventListener('click', function () {
        feedbackManager.markUserInteracted();
        feedbackManager.speakManualTest();
      });
    }

    // Sayaç sıfırlama & raporlama butonları
    if (engineResetBtn && movementEngine) {
      engineResetBtn.addEventListener('click', function () {
        const snap = movementEngine.resetSession();
        renderEngineUI(snap, movementEngine.getMovementHistory());
      });
    }

    if (saveSessionReportBtn && movementEngine) {
      saveSessionReportBtn.addEventListener('click', function () {
        const report = movementEngine.generateReport(Date.now());
        const saved = movementEngine.saveReport(report);
        if (saved) {
          manualSavedForSession = true;
          renderSavedReports();
          setFeedback(`${report.moduleName} oturum raporu kaydedildi. "Raporlar" sekmesinden inceleyebilirsiniz.`, 'success');
        } else {
          setFeedback('Kaydedilecek yeterli hareket veya süre verisi henüz oluşmadı.', 'warning');
        }
      });
    }

    if (exportCsvReportBtn && movementEngine) {
      exportCsvReportBtn.addEventListener('click', function () {
        downloadCsvReport(movementEngine.generateReport(Date.now()));
      });
    }

    if (printPdfReportBtn && movementEngine) {
      printPdfReportBtn.addEventListener('click', function () {
        openPrintablePdf(movementEngine.generateReport(Date.now()));
      });
    }

    if (clearReportsBtn && movementEngine) {
      clearReportsBtn.addEventListener('click', function () {
        movementEngine.clearSavedReports();
        renderSavedReports();
      });
    }

    // Spor / egzersiz seçimi senkronizasyonu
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
      if (feedbackManager) feedbackManager.resetSession();
      camera.stop();
    });

    updateStatusUI('idle', '', 'user');
    resetAnalysisMetrics(false);
    if (movementEngine) {
      movementEngine.setModule(selectedMove);
      renderEngineUI(movementEngine.getIdleSnapshot(Date.now(), false), []);
      renderSavedReports();
    }

    const support = camera.checkSupport();
    if (!support.supported) {
      setFeedback(support.message, 'warning');
    } else {
      setFeedback('Kamera hazır. Spor veya egzersiz seçip "Kamerayı Başlat" butonuna tıklayın.', 'info');
    }

    global.MizanApp = {
      camera: camera,
      tracker: tracker,
      speech: speech,
      feedbackManager: feedbackManager,
      movementEngine: movementEngine,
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
