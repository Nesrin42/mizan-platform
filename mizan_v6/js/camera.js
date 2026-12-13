(function (global) {
  'use strict';

  /**
   * MİZAN Kamera Modülü (Aşama 1)
   * Gerçek cihaz kamerasına WebRTC getUserMedia API ile erişir,
   * ön/arka veya çoklu kameralar arasında geçiş yapar ve tüm akış izlerini güvenle yönetir.
   */
  class MizanCamera {
    constructor(options = {}) {
      this.videoEl = options.videoElement || null;
      this.onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : function () {};
      this.onStreamInfo = typeof options.onStreamInfo === 'function' ? options.onStreamInfo : function () {};
      this.onError = typeof options.onError === 'function' ? options.onError : function () {};

      this.stream = null;
      this.state = 'idle'; // 'idle' | 'starting' | 'active' | 'error'
      this.facingMode = 'user'; // 'user' (ön) | 'environment' (arka)
      this.activeDeviceId = null;
      this.activeLabel = '';
      this._isBusy = false;

      this._handleMetadata = this._handleMetadata.bind(this);
      this._handleVideoResize = this._handleVideoResize.bind(this);
    }

    /**
     * Tarayıcı ve güvenli bağlam (HTTPS / localhost) desteğini kontrol eder.
     */
    checkSupport() {
      if (!global.isSecureContext) {
        return {
          supported: false,
          code: 'INSECURE_CONTEXT',
          message: 'Kamera izni yalnızca HTTPS veya localhost bağlantısında çalışır. Lütfen uygulamayı güvenli bir adresten açın.'
        };
      }

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        return {
          supported: false,
          code: 'UNSUPPORTED_BROWSER',
          message: 'Bu tarayıcı kamera erişimini (getUserMedia) desteklemiyor. Güncel Chrome, Edge, Firefox veya Safari kullanın.'
        };
      }

      return { supported: true, code: null, message: '' };
    }

    /**
     * Kamerayı başlatır ve video elementine gerçek MediaStream bağlar.
     */
    async start(overrideOptions = {}) {
      if (this._isBusy) {
        return false;
      }

      if (!this.videoEl) {
        this._emitError('Video elementi bulunamadı.', 'MISSING_VIDEO_ELEMENT');
        return false;
      }

      const support = this.checkSupport();
      if (!support.supported) {
        this._emitError(support.message, support.code);
        return false;
      }

      this._isBusy = true;
      const targetFacing = overrideOptions.facingMode || this.facingMode;
      const targetDeviceId = overrideOptions.deviceId || null;

      this._setState('starting', {
        facingMode: targetFacing,
        message: 'Kamera bağlantısı başlatılıyor...'
      });

      try {
        this._stopTracksOnly();

        const stream = await this._acquireStream({
          facingMode: targetFacing,
          deviceId: targetDeviceId
        });

        await this._attachStream(stream, targetFacing);
        this._isBusy = false;
        return true;
      } catch (err) {
        this._cleanupVideoElement();
        this._isBusy = false;
        const parsed = this._translateError(err);
        this._emitError(parsed.message, parsed.code, err);
        return false;
      }
    }

    /**
     * Aktif kamerayı tamamen durdurur ve bütün MediaStream izlerini kapatır.
     */
    stop(reasonMessage) {
      this._stopTracksOnly();
      this._cleanupVideoElement();
      this.activeDeviceId = null;
      this.activeLabel = '';

      this._setState('idle', {
        facingMode: this.facingMode,
        message: reasonMessage || 'Kamera kapatıldı.'
      });

      this.onStreamInfo({
        width: 0,
        height: 0,
        aspectRatio: null,
        facingMode: this.facingMode,
        deviceLabel: '',
        deviceCount: 0
      });
    }

    /**
     * Ön ve arka kamera (veya çoklu kameralar) arasında geçiş yapar.
     */
    async switchCamera() {
      if (this._isBusy) {
        return false;
      }

      const support = this.checkSupport();
      if (!support.supported) {
        this._emitError(support.message, support.code);
        return false;
      }

      if (!this.isActive()) {
        this.facingMode = this.facingMode === 'user' ? 'environment' : 'user';
        this._setState('idle', {
          facingMode: this.facingMode,
          message: `Varsayılan kamera seçimi: ${this.getFacingLabel(this.facingMode)}. Başlatmak için Kamerayı Başlat butonuna basın.`
        });
        return true;
      }

      this._isBusy = true;
      const prevFacing = this.facingMode;
      const prevDeviceId = this.activeDeviceId;
      const nextFacing = prevFacing === 'user' ? 'environment' : 'user';

      try {
        const videoInputs = await this._getVideoInputs();

        if (videoInputs.length <= 1) {
          this._isBusy = false;
          this.onError({
            code: 'SINGLE_CAMERA',
            recoverable: true,
            message: 'Bu cihazda yalnızca 1 kamera algılandı; geçiş yapılabilecek ikinci bir kamera bulunamadı.'
          });
          return false;
        }

        this._setState('starting', {
          facingMode: nextFacing,
          message: 'Kamera değiştiriliyor...'
        });

        // Mobil cihazlarda donanım kilidini serbest bırakmak için önce mevcut izler durdurulur.
        this._stopTracksOnly();

        let newStream = null;
        let resolvedFacing = nextFacing;

        try {
          newStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { exact: nextFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 }
            },
            audio: false
          });

          const newTrack = newStream.getVideoTracks()[0];
          const newDeviceId = newTrack && newTrack.getSettings ? newTrack.getSettings().deviceId : null;

          // Bazı masaüstü tarayıcılarda exact facingMode aynı kamerayı döndürebilir; farklı cihaza geç.
          if (prevDeviceId && newDeviceId === prevDeviceId) {
            newStream.getTracks().forEach(function (t) { t.stop(); });
            newStream = null;
          }
        } catch (_exactErr) {
          newStream = null;
        }

        if (!newStream) {
          const nextDevice = this._pickNextDevice(videoInputs, prevDeviceId);
          if (!nextDevice) {
            throw Object.assign(new Error('Alternatif kamera seçilemedi.'), { name: 'NotFoundError' });
          }

          newStream = await navigator.mediaDevices.getUserMedia({
            video: {
              deviceId: { exact: nextDevice.deviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 }
            },
            audio: false
          });

          const settings = newStream.getVideoTracks()[0]?.getSettings?.() || {};
          resolvedFacing = settings.facingMode || nextFacing;
        }

        await this._attachStream(newStream, resolvedFacing);
        this._isBusy = false;
        return true;
      } catch (err) {
        // Geçiş başarısız olursa önceki kamerayı geri yüklemeyi dene.
        try {
          const restoreStream = await this._acquireStream({
            facingMode: prevFacing,
            deviceId: prevDeviceId
          });
          await this._attachStream(restoreStream, prevFacing);
          this._isBusy = false;
          this.onError({
            code: 'SWITCH_FAILED',
            recoverable: true,
            message: 'Diğer kameraya geçilemedi; mevcut kamera ile devam ediliyor.'
          });
          return false;
        } catch (_restoreErr) {
          this._cleanupVideoElement();
          this._isBusy = false;
          const parsed = this._translateError(err);
          this._emitError(parsed.message, parsed.code, err);
          return false;
        }
      }
    }

    isActive() {
      if (!this.stream) return false;
      const tracks = this.stream.getVideoTracks();
      return tracks.length > 0 && tracks.some(function (track) {
        return track.readyState === 'live';
      });
    }

    getFacingLabel(mode) {
      if (mode === 'environment') return 'Arka Kamera';
      if (mode === 'user') return 'Ön Kamera';
      return 'Kamera';
    }

    async _acquireStream({ facingMode, deviceId }) {
      const videoConstraint = deviceId
        ? {
            deviceId: { exact: deviceId },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          }
        : {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          };

      try {
        return await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false
        });
      } catch (err) {
        if (err && (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError')) {
          return await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false
          });
        }
        throw err;
      }
    }

    async _attachStream(stream, fallbackFacing) {
      const tracks = stream.getVideoTracks();
      if (!tracks.length) {
        stream.getTracks().forEach(function (t) { t.stop(); });
        throw Object.assign(new Error('Video akışı bulunamadı.'), { name: 'NotFoundError' });
      }

      this.stream = stream;
      const primaryTrack = tracks[0];
      const settings = primaryTrack.getSettings ? primaryTrack.getSettings() : {};

      this.facingMode = settings.facingMode || fallbackFacing || 'user';
      this.activeDeviceId = settings.deviceId || null;
      this.activeLabel = primaryTrack.label || this.getFacingLabel(this.facingMode);

      const self = this;
      tracks.forEach(function (track) {
        track.addEventListener('ended', function () {
          if (self.stream === stream) {
            self.stop('Kamera bağlantısı beklenmedik şekilde kesildi.');
          }
        });
      });

      this.videoEl.playsInline = true;
      this.videoEl.muted = true;
      this.videoEl.autoplay = true;
      this.videoEl.removeEventListener('loadedmetadata', this._handleMetadata);
      this.videoEl.removeEventListener('resize', this._handleVideoResize);
      this.videoEl.addEventListener('loadedmetadata', this._handleMetadata);
      this.videoEl.addEventListener('resize', this._handleVideoResize);
      this.videoEl.srcObject = stream;

      await this._waitForVideoReady();

      if (!this.isActive()) {
        throw Object.assign(new Error('Kamera akışı canlı değil.'), { name: 'NotReadableError' });
      }

      const videoInputs = await this._getVideoInputs();
      this._emitStreamMetadata(videoInputs.length);

      this._setState('active', {
        facingMode: this.facingMode,
        message: `${this.getFacingLabel(this.facingMode)} açık ve görüntü alınıyor.`
      });
    }

    _waitForVideoReady() {
      const video = this.videoEl;
      return new Promise(function (resolve, reject) {
        let settled = false;

        function cleanup() {
          video.removeEventListener('loadedmetadata', onMeta);
          video.removeEventListener('error', onErr);
          clearTimeout(timer);
        }

        function onMeta() {
          if (settled) return;
          settled = true;
          cleanup();
          const playPromise = video.play();
          if (playPromise && typeof playPromise.then === 'function') {
            playPromise.then(resolve).catch(resolve);
          } else {
            resolve();
          }
        }

        function onErr() {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error('Video görüntüsü başlatılamadı.'));
        }

        const timer = setTimeout(function () {
          if (!settled) {
            settled = true;
            cleanup();
            if (video.readyState >= 1) {
              resolve();
            } else {
              reject(Object.assign(new Error('Kamera yanıt süresi doldu.'), { name: 'AbortError' }));
            }
          }
        }, 10000);

        if (video.readyState >= 1) {
          onMeta();
        } else {
          video.addEventListener('loadedmetadata', onMeta);
          video.addEventListener('error', onErr);
        }
      });
    }

    _handleMetadata() {
      this._emitStreamMetadata();
    }

    _handleVideoResize() {
      if (this.isActive()) {
        this._emitStreamMetadata();
      }
    }

    async _emitStreamMetadata(knownCount) {
      if (!this.videoEl) return;
      const width = this.videoEl.videoWidth || 0;
      const height = this.videoEl.videoHeight || 0;
      const aspectRatio = width > 0 && height > 0 ? width / height : null;
      const deviceCount = typeof knownCount === 'number'
        ? knownCount
        : (await this._getVideoInputs()).length;

      this.onStreamInfo({
        width: width,
        height: height,
        aspectRatio: aspectRatio,
        facingMode: this.facingMode,
        deviceLabel: this.activeLabel,
        deviceCount: deviceCount
      });
    }

    async _getVideoInputs() {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') {
        return [];
      }
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        return devices.filter(function (device) {
          return device.kind === 'videoinput';
        });
      } catch (_err) {
        return [];
      }
    }

    _pickNextDevice(videoInputs, currentDeviceId) {
      if (!videoInputs.length) return null;
      const idx = videoInputs.findIndex(function (d) {
        return d.deviceId === currentDeviceId;
      });
      if (idx === -1) return videoInputs[0];
      return videoInputs[(idx + 1) % videoInputs.length];
    }

    _stopTracksOnly() {
      if (this.stream) {
        const tracks = this.stream.getTracks();
        tracks.forEach(function (track) {
          try {
            track.stop();
          } catch (_e) {
            // İz zaten durdurulmuş olabilir.
          }
        });
        this.stream = null;
      }
    }

    _cleanupVideoElement() {
      if (!this.videoEl) return;
      this.videoEl.removeEventListener('loadedmetadata', this._handleMetadata);
      this.videoEl.removeEventListener('resize', this._handleVideoResize);
      this.videoEl.pause();
      this.videoEl.srcObject = null;
      this.videoEl.removeAttribute('src');
      this.videoEl.load();
    }

    _setState(nextState, details = {}) {
      this.state = nextState;
      this.onStateChange({
        state: nextState,
        facingMode: details.facingMode || this.facingMode,
        message: details.message || ''
      });
    }

    _emitError(message, code, rawError) {
      this._setState('error', {
        facingMode: this.facingMode,
        message: message
      });
      this.onError({
        code: code || 'CAMERA_ERROR',
        recoverable: false,
        message: message,
        rawError: rawError || null
      });
    }

    _translateError(err) {
      const name = err && err.name ? err.name : '';

      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        return {
          code: 'PERMISSION_DENIED',
          message: 'Kamera izni reddedildi. Tarayıcı adres çubuğundan kamera iznine izin verip tekrar deneyin.'
        };
      }

      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return {
          code: 'CAMERA_NOT_FOUND',
          message: 'Kullanılabilir bir kamera bulunamadı. Cihazınızda kamera bağlı ve etkin olduğundan emin olun.'
        };
      }

      if (name === 'NotReadableError' || name === 'TrackStartError') {
        return {
          code: 'CAMERA_IN_USE',
          message: 'Kamera başlatılamadı. Kamera başka bir uygulama veya tarayıcı sekmesi tarafından kullanılıyor olabilir.'
        };
      }

      if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
        return {
          code: 'CONSTRAINTS_UNSUPPORTED',
          message: 'Seçilen kamera çözünürlüğü veya modu bu cihazda desteklenmiyor.'
        };
      }

      if (name === 'SecurityError') {
        return {
          code: 'SECURITY_ERROR',
          message: 'Güvenlik politikası nedeniyle kamera engellendi. Sayfayı HTTPS veya localhost üzerinden açın.'
        };
      }

      if (name === 'AbortError') {
        return {
          code: 'CAMERA_ABORTED',
          message: 'Kamera bağlantısı zaman aşımına uğradı veya yarıda kesildi. Tekrar deneyin.'
        };
      }

      return {
        code: name || 'UNKNOWN_ERROR',
        message: err && err.message
          ? `Kamera açılırken hata oluştu: ${err.message}`
          : 'Kamera açılırken beklenmeyen bir hata oluştu.'
      };
    }
  }

  global.MizanCamera = MizanCamera;
})(window);
