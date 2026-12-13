(function (global) {
  'use strict';

  /**
   * MİZAN Türkçe Sesli Geri Bildirim Modülü
   * Tarayıcının Web Speech API (SpeechSynthesis) özelliğiyle Türkçe sesli bildirim üretir.
   * Chrome ses kuyruğu hatalarını (cancel sonrası yarış durumu, askıda kalma, asenkron ses yükleme)
   * önler; bekleme süresi, tekrar engeli, hız ve ses düzeyi kontrolleri içerir.
   */
  class MizanSpeech {
    constructor(options = {}) {
      this.enabled = options.enabled !== undefined ? Boolean(options.enabled) : true;
      this.volume = typeof options.volume === 'number' ? Math.min(1, Math.max(0, options.volume)) : 0.85;
      this.rate = typeof options.rate === 'number' ? Math.min(1.5, Math.max(0.6, options.rate)) : 1.0;
      this.globalCooldownMs = typeof options.globalCooldownMs === 'number' ? options.globalCooldownMs : 4000;
      this.keyCooldownMs = typeof options.keyCooldownMs === 'number' ? options.keyCooldownMs : 9500;

      this.onStatusChange = typeof options.onStatusChange === 'function' ? options.onStatusChange : function () {};

      this._lastGlobalSpokenAt = 0;
      this._lastSpokenByKey = new Map();
      this._lastMessage = '';
      this._selectedVoice = null;
      this._voicesLoaded = false;
      this._wasPersonDetected = false;

      this._userInteracted = false;
      this._isSpeaking = false;
      this._activeUtterance = null;
      this._cancelDelayTimer = null;
      this._speakSafetyTimer = null;
      this._pendingVoiceWaitTimer = null;
      this._playbackState = 'idle'; // 'idle' | 'waiting_voice' | 'speaking' | 'completed' | 'error'
      this._lastError = '';

      this._bindVoices();
      this._bindUserInteraction();
    }

    isSupported() {
      return typeof global !== 'undefined' &&
        'speechSynthesis' in global &&
        typeof global.SpeechSynthesisUtterance === 'function';
    }

    _bindUserInteraction() {
      if (typeof document === 'undefined') return;
      const unlock = () => {
        this.markUserInteracted();
      };
      ['pointerdown', 'keydown', 'click', 'touchstart'].forEach((evt) => {
        document.addEventListener(evt, unlock, { passive: true, capture: true });
      });
    }

    markUserInteracted() {
      this._userInteracted = true;
      if (this.isSupported()) {
        try {
          if (global.speechSynthesis.paused) {
            global.speechSynthesis.resume();
          }
          this._refreshVoice();
        } catch (_err) {
          // yoksay
        }
      }
    }

    _bindVoices() {
      if (!this.isSupported()) return;
      this._refreshVoice();
      if (typeof global.speechSynthesis.addEventListener === 'function') {
        global.speechSynthesis.addEventListener('voiceschanged', () => {
          this._refreshVoice();
          this.onStatusChange({
            enabled: this.enabled,
            volume: this.volume,
            rate: this.rate,
            playbackState: this._playbackState
          });
        });
      }
    }

    _refreshVoice() {
      if (!this.isSupported()) return null;
      try {
        const voices = global.speechSynthesis.getVoices() || [];
        if (voices.length > 0) {
          this._voicesLoaded = true;
        }
        const exactTr = voices.find(function (v) {
          return v.lang && v.lang.toLowerCase() === 'tr-tr';
        });
        const anyTr = voices.find(function (v) {
          return v.lang && v.lang.toLowerCase().startsWith('tr');
        });
        this._selectedVoice = exactTr || anyTr || null;
        return this._selectedVoice;
      } catch (_err) {
        return null;
      }
    }

    getTurkishVoices() {
      if (!this.isSupported()) return [];
      try {
        const voices = global.speechSynthesis.getVoices() || [];
        return voices.filter(function (v) {
          return v.lang && v.lang.toLowerCase().startsWith('tr');
        });
      } catch (_err) {
        return [];
      }
    }

    getVoiceInfo() {
      if (!this.isSupported()) {
        return 'Tarayıcı SpeechSynthesis desteklemiyor';
      }
      const v = this._selectedVoice || this._refreshVoice();
      if (v) {
        return `${v.name} (${v.lang})`;
      }
      if (!this._voicesLoaded) {
        return 'Ses motoru hazırlanıyor (tr-TR)';
      }
      return 'Varsayılan Türkçe (tr-TR)';
    }

    setEnabled(nextEnabled) {
      this.markUserInteracted();
      this.enabled = Boolean(nextEnabled);
      if (!this.enabled) {
        this.cancel();
        this._playbackState = 'idle';
        this.onStatusChange({
          enabled: false,
          volume: this.volume,
          rate: this.rate,
          playbackState: 'idle',
          lastText: 'Sesli geri bildirim kapatıldı.'
        });
      } else {
        this._playbackState = 'idle';
        this.onStatusChange({
          enabled: true,
          volume: this.volume,
          rate: this.rate,
          playbackState: 'idle',
          lastText: 'Sesli geri bildirim açıldı.'
        });
      }
    }

    setVolume(nextVolume) {
      const parsed = Number(nextVolume);
      if (!Number.isFinite(parsed)) return;
      this.volume = Math.min(1, Math.max(0, parsed));
      this.onStatusChange({
        enabled: this.enabled,
        volume: this.volume,
        rate: this.rate,
        playbackState: this._playbackState
      });
    }

    setRate(nextRate) {
      const parsed = Number(nextRate);
      if (!Number.isFinite(parsed)) return;
      this.rate = Math.min(1.5, Math.max(0.6, parsed));
      this.onStatusChange({
        enabled: this.enabled,
        volume: this.volume,
        rate: this.rate,
        playbackState: this._playbackState
      });
    }

    speak(message, options = {}) {
      if (!this.isSupported() || !message || !String(message).trim()) {
        return false;
      }

      if (options.force) {
        this.markUserInteracted();
      }

      // Kullanıcı etkileşimi olmadan otomatik ses başlatma
      if (!this._userInteracted) {
        return false;
      }

      if (!this.enabled && !options.ignoreDisabled) {
        return false;
      }

      if (this.volume <= 0) {
        return false;
      }

      const now = Date.now();
      const key = options.key || message;
      const force = Boolean(options.force);
      const minInterval = typeof options.minIntervalMs === 'number' ? options.minIntervalMs : this.globalCooldownMs;
      const keyCooldown = typeof options.keyCooldownMs === 'number' ? options.keyCooldownMs : this.keyCooldownMs;

      if (!force) {
        if (this._isSpeaking || global.speechSynthesis.speaking || global.speechSynthesis.pending) {
          return false;
        }
        if (now - this._lastGlobalSpokenAt < minInterval) {
          return false;
        }
        const lastKeyTime = this._lastSpokenByKey.get(key) || 0;
        if (now - lastKeyTime < keyCooldown) {
          return false;
        }
        if (message === this._lastMessage && now - this._lastGlobalSpokenAt < keyCooldown) {
          return false;
        }
      }

      this._lastGlobalSpokenAt = now;
      this._lastSpokenByKey.set(key, now);
      this._lastMessage = message;

      this._dispatchSpeakWithVoiceWait(String(message).trim(), force);
      return true;
    }

    _dispatchSpeakWithVoiceWait(text, force) {
      if (this._pendingVoiceWaitTimer) {
        clearTimeout(this._pendingVoiceWaitTimer);
        this._pendingVoiceWaitTimer = null;
      }
      if (this._cancelDelayTimer) {
        clearTimeout(this._cancelDelayTimer);
        this._cancelDelayTimer = null;
      }

      const startDispatch = () => {
        if (force) {
          try {
            if (global.speechSynthesis.speaking || global.speechSynthesis.pending) {
              global.speechSynthesis.cancel();
              // Chrome'da cancel() sonrası aynı tick'te speak() çağrısı yeni sesi iptal edebildiği için kısa gecikme
              this._cancelDelayTimer = setTimeout(() => {
                this._cancelDelayTimer = null;
                this._executeSpeak(text);
              }, 60);
              return;
            }
          } catch (_err) {
            // yoksay
          }
        }
        this._executeSpeak(text);
      };

      // Ses motoru henüz ses listesini yüklemediyse kısa süre bekle
      this._refreshVoice();
      if (!this._voicesLoaded && (global.speechSynthesis.getVoices() || []).length === 0) {
        this._playbackState = 'waiting_voice';
        this.onStatusChange({
          enabled: this.enabled,
          volume: this.volume,
          rate: this.rate,
          playbackState: 'waiting_voice',
          lastText: text
        });

        let handled = false;
        const onVoicesReady = () => {
          if (handled) return;
          handled = true;
          clearTimeout(this._pendingVoiceWaitTimer);
          this._pendingVoiceWaitTimer = null;
          if (typeof global.speechSynthesis.removeEventListener === 'function') {
            global.speechSynthesis.removeEventListener('voiceschanged', onVoicesReady);
          }
          this._refreshVoice();
          startDispatch();
        };

        if (typeof global.speechSynthesis.addEventListener === 'function') {
          global.speechSynthesis.addEventListener('voiceschanged', onVoicesReady);
        }

        this._pendingVoiceWaitTimer = setTimeout(() => {
          onVoicesReady();
        }, 450);
        return;
      }

      startDispatch();
    }

    _executeSpeak(text) {
      if (!this.isSupported()) return;

      try {
        if (global.speechSynthesis.paused) {
          global.speechSynthesis.resume();
        }

        const utterance = new global.SpeechSynthesisUtterance(text);
        utterance.lang = 'tr-TR';
        utterance.rate = this.rate;
        utterance.pitch = 1.0;
        utterance.volume = this.volume;

        const voice = this._selectedVoice || this._refreshVoice();
        if (voice) {
          utterance.voice = voice;
        }

        // Chromium garbage-collection kaynaklı erken kesilmeyi önlemek için referansı sakla
        this._activeUtterance = utterance;
        this._isSpeaking = true;
        this._lastError = '';
        this._playbackState = 'speaking';

        if (this._speakSafetyTimer) {
          clearTimeout(this._speakSafetyTimer);
        }
        this._speakSafetyTimer = setTimeout(() => {
          if (this._activeUtterance === utterance) {
            this._isSpeaking = false;
            this._activeUtterance = null;
            if (this._playbackState === 'speaking') {
              this._playbackState = 'completed';
            }
          }
        }, 12000);

        utterance.onstart = () => {
          if (this._activeUtterance !== utterance) return;
          this._isSpeaking = true;
          this._playbackState = 'speaking';
          this.onStatusChange({
            enabled: this.enabled,
            volume: this.volume,
            rate: this.rate,
            playbackState: 'speaking',
            lastText: text
          });
        };

        utterance.onend = () => {
          if (this._activeUtterance !== utterance) return;
          clearTimeout(this._speakSafetyTimer);
          this._speakSafetyTimer = null;
          this._isSpeaking = false;
          this._activeUtterance = null;
          this._playbackState = 'completed';
          this.onStatusChange({
            enabled: this.enabled,
            volume: this.volume,
            rate: this.rate,
            playbackState: 'completed',
            lastText: text
          });
        };

        utterance.onerror = (event) => {
          clearTimeout(this._speakSafetyTimer);
          this._speakSafetyTimer = null;
          this._isSpeaking = false;
          this._activeUtterance = null;
          const errCode = event && event.error ? event.error : 'synthesis-failed';
          if (errCode === 'canceled' || errCode === 'interrupted') {
            this._playbackState = 'idle';
            return;
          }
          this._playbackState = 'error';
          this._lastError = `Ses sentezi hatası: ${errCode}`;
          this.onStatusChange({
            enabled: this.enabled,
            volume: this.volume,
            rate: this.rate,
            playbackState: 'error',
            error: this._lastError
          });
        };

        this.onStatusChange({
          enabled: this.enabled,
          volume: this.volume,
          rate: this.rate,
          playbackState: 'speaking',
          lastText: text
        });

        global.speechSynthesis.speak(utterance);
      } catch (err) {
        this._isSpeaking = false;
        this._activeUtterance = null;
        this._playbackState = 'error';
        this._lastError = err && err.message ? err.message : 'Ses oynatılamadı.';
        this.onStatusChange({
          enabled: this.enabled,
          volume: this.volume,
          rate: this.rate,
          playbackState: 'error',
          error: this._lastError
        });
      }
    }

    /**
     * Ölçülen anlık eklem açılarına göre Türkçe sesli geri bildirim üretir.
     */
    processAnalysis(analysis) {
      if (!this.enabled || !analysis || !analysis.active) {
        this._wasPersonDetected = false;
        return;
      }

      const pose = analysis.pose;
      const hands = analysis.hands;

      if (pose && pose.personDetected && !this._wasPersonDetected) {
        this._wasPersonDetected = true;
        this.speak('Kişi algılandı, eklem açıları ölçülüyor.', { key: 'person_detected' });
        return;
      }

      if (!pose || !pose.personDetected) {
        this._wasPersonDetected = false;
      }

      if (pose && pose.personDetected && pose.angles) {
        const a = pose.angles;

        if (typeof a.rightElbow === 'number' && a.rightElbow >= 80 && a.rightElbow <= 100) {
          if (this.speak(`Sağ dirsek açısı ${a.rightElbow} derece.`, { key: 'right_elbow_90' })) return;
        }
        if (typeof a.leftElbow === 'number' && a.leftElbow >= 80 && a.leftElbow <= 100) {
          if (this.speak(`Sol dirsek açısı ${a.leftElbow} derece.`, { key: 'left_elbow_90' })) return;
        }
        if (typeof a.rightShoulder === 'number' && a.rightShoulder >= 80 && a.rightShoulder <= 105) {
          if (this.speak(`Sağ omuz açısı ${a.rightShoulder} derece.`, { key: 'right_shoulder_90' })) return;
        }
        if (typeof a.leftShoulder === 'number' && a.leftShoulder >= 80 && a.leftShoulder <= 105) {
          if (this.speak(`Sol omuz açısı ${a.leftShoulder} derece.`, { key: 'left_shoulder_90' })) return;
        }
      }

      if (hands) {
        if (hands.right && typeof hands.right.indexAngle === 'number' && hands.right.indexAngle < 105) {
          if (this.speak('Sağ el işaret parmağı büküldü.', { key: 'right_index_bent' })) return;
        }
        if (hands.left && typeof hands.left.indexAngle === 'number' && hands.left.indexAngle < 105) {
          if (this.speak('Sol el işaret parmağı büküldü.', { key: 'left_index_bent' })) return;
        }
      }
    }

    cancel() {
      if (this._cancelDelayTimer) {
        clearTimeout(this._cancelDelayTimer);
        this._cancelDelayTimer = null;
      }
      if (this._pendingVoiceWaitTimer) {
        clearTimeout(this._pendingVoiceWaitTimer);
        this._pendingVoiceWaitTimer = null;
      }
      if (this._speakSafetyTimer) {
        clearTimeout(this._speakSafetyTimer);
        this._speakSafetyTimer = null;
      }
      this._isSpeaking = false;
      this._activeUtterance = null;

      if (!this.isSupported()) return;
      try {
        global.speechSynthesis.cancel();
      } catch (_err) {
        // yoksay
      }
    }

    resetSession() {
      this._wasPersonDetected = false;
      this._lastSpokenByKey.clear();
      this.cancel();
    }
  }

  global.MizanSpeech = MizanSpeech;
})(window);
