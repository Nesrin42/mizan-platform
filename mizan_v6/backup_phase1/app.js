(function (global) {
  'use strict';

  /**
   * MİZAN Uygulama Denetleyicisi (Aşama 1)
   * Kamera modülünü kullanıcı arayüzü butonları, hareket seçimi ve görünüm geçişleriyle bağlar.
   */
  function initMizanApp() {
    const appMain = document.getElementById('appMain');
    const analysisView = document.getElementById('cameraAnalysisView');
    const videoEl = document.getElementById('cameraVideo');
    const stageEl = document.getElementById('cameraStage');

    const startBtn = document.getElementById('startCameraBtn');
    const stopBtn = document.getElementById('stopCameraBtn');
    const switchBtn = document.getElementById('switchCameraBtn');

    const statusBadge = document.getElementById('cameraStatusBadge');
    const statusText = document.getElementById('cameraStatusText');
    const feedbackEl = document.getElementById('cameraFeedback');

    const facingInfoEl = document.getElementById('cameraFacingInfo');
    const resolutionInfoEl = document.getElementById('cameraResolutionInfo');
    const deviceInfoEl = document.getElementById('cameraDeviceInfo');
    const overlayCameraEl = document.getElementById('cameraOverlayLabel');
    const overlayResEl = document.getElementById('cameraOverlayResolution');

    const selectedMoveBadge = document.getElementById('cameraSelectedMove');
    const placeholderTitle = document.getElementById('cameraPlaceholderTitle');
    const placeholderDesc = document.getElementById('cameraPlaceholderDesc');

    if (!videoEl || !startBtn || !stopBtn || !switchBtn || typeof global.MizanCamera !== 'function') {
      return;
    }

    let currentView = 'overview';
    let selectedMove = 'Şınav';

    function setFeedback(message, tone) {
      if (!feedbackEl) return;
      feedbackEl.textContent = message;
      feedbackEl.dataset.tone = tone || 'info';
    }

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
        } else if (payload.state === 'starting') {
          setFeedback(payload.message, 'warning');
        } else if (payload.state === 'idle' && payload.message) {
          setFeedback(payload.message, 'info');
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
        camera: 'Kameranı başlat, açını ayarla ve gerçek zamanlı görüntüyü kontrol et.',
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

    // Hareket seçimi senkronizasyonu (hem Genel Bakış hem Kamera Ekranı)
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

    // Sayfadan/uygulamadan çıkıldığında kamerayı kapat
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
      camera.stop();
    });

    // Başlangıç durumunu ve güvenli bağlam uyarısını kontrol et
    updateStatusUI('idle', '', 'user');
    const support = camera.checkSupport();
    if (!support.supported) {
      setFeedback(support.message, 'warning');
    } else {
      setFeedback('Kamera hazır. Başlatmak için "Kamerayı Başlat" butonuna tıklayın.', 'info');
    }

    global.MizanApp = {
      camera: camera,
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
