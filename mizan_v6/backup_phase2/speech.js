(function (global) {
  'use strict';

  /**
   * MİZAN Türkçe Sesli Geri Bildirim Modülü
   * Tarayıcının Web Speech API (SpeechSynthesis) özelliğiyle Türkçe sesli bildirim üretir.
   * Bekleme süresi (cooldown) ve tekrar önleme kontrolleri içerir.
   */
  class MizanSpeech {
    constructor(options = {}) {
      this.enabled = options.enabled !== undefined ? Boolean(options.enabled) : true;
      this.volume = typeof options.volume === 'number' ? Math.min(1, Math.max(0, options.volume)) : 0.85;
      this.rate = typeof options.rate === 'number' ? options.rate : 1.0;
      this.globalCooldownMs = typeof options.globalCooldownMs === 'number' ? options.globalCooldownMs : 4000;
      this.keyCooldownMs = typeof options.keyCooldownMs === 'number' ? options.keyCooldownMs : 9500;

      this.onStatusChange = typeof options.onStatusChange === 'function' ? options.onStatusChange : function () {};

      this._lastGlobalSpokenAt = 0;
      this._lastSpokenByKey = new Map();
      this._lastMessage = '';
      this._selectedVoice = null;
      this._wasPersonDetected = false;

      this._bindVoices();
    }

    isSupported() {
      return typeof global !== 'undefined' &&
        'speechSynthesis' in global &&
        typeof global.SpeechSynthesisUtterance === 'function';
    }

    _bindVoices() {
      if (!this.isSupported()) return;
      this._refreshVoice();
      if (typeof global.speechSynthesis.addEventListener === 'function') {
        global.speechSynthesis.addEventListener('voiceschanged', () => {
          this._refreshVoice();
        });
      }
    }

    _refreshVoice() {
      if (!this.isSupported()) return null;
      try {
        const voices = global.speechSynthesis.getVoices() || [];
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

    getVoiceInfo() {
      if (!this.isSupported()) {
        return 'Tarayıcı ses sentezini desteklemiyor';
      }
      const v = this._selectedVoice || this._refreshVoice();
      if (v) {
        return `${v.name} (${v.lang})`;
      }
      return 'Varsayılan Türkçe (tr-TR)';
    }

    setEnabled(nextEnabled) {
      this.enabled = Boolean(nextEnabled);
      if (!this.enabled) {
        this.cancel();
        this.onStatusChange({
          enabled: false,
          volume: this.volume,
          lastText: 'Sesli geri bildirim kapatıldı.'
        });
      } else {
        this.onStatusChange({
          enabled: true,
          volume: this.volume,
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
        volume: this.volume
      });
    }

    speak(message, options = {}) {
      if (!this.isSupported() || !message || !String(message).trim()) {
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

      if (!force) {
        if (global.speechSynthesis.speaking) {
          return false;
        }
        if (now - this._lastGlobalSpokenAt < this.globalCooldownMs) {
          return false;
        }
        const lastKeyTime = this._lastSpokenByKey.get(key) || 0;
        if (now - lastKeyTime < this.keyCooldownMs) {
          return false;
        }
        if (message === this._lastMessage && now - this._lastGlobalSpokenAt < this.keyCooldownMs) {
          return false;
        }
      }

      try {
        if (force) {
          global.speechSynthesis.cancel();
        }

        const utterance = new global.SpeechSynthesisUtterance(message);
        utterance.lang = 'tr-TR';
        utterance.rate = this.rate;
        utterance.pitch = 1.0;
        utterance.volume = this.volume;

        const voice = this._selectedVoice || this._refreshVoice();
        if (voice) {
          utterance.voice = voice;
        }

        global.speechSynthesis.speak(utterance);

        this._lastGlobalSpokenAt = now;
        this._lastSpokenByKey.set(key, now);
        this._lastMessage = message;

        this.onStatusChange({
          enabled: this.enabled,
          volume: this.volume,
          lastText: message
        });

        return true;
      } catch (_err) {
        return false;
      }
    }

    /**
     * Ölçülen anlık eklem açılarına göre test amaçlı Türkçe sesli geri bildirim üretir.
     * Henüz hareket doğruluğu kararı vermez; yalnızca açı ve yönlendirme bildirir.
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

        // Dirsek açısı bildirimleri (ör. ~90 derece bandı)
        if (typeof a.rightElbow === 'number' && a.rightElbow >= 80 && a.rightElbow <= 100) {
          if (this.speak(`Sağ dirsek açısı ${a.rightElbow} derece.`, { key: 'right_elbow_90' })) return;
        }

        if (typeof a.leftElbow === 'number' && a.leftElbow >= 80 && a.leftElbow <= 100) {
          if (this.speak(`Sol dirsek açısı ${a.leftElbow} derece.`, { key: 'left_elbow_90' })) return;
        }

        // Omuz kaldırma / açı bildirimleri
        if (typeof a.rightShoulder === 'number') {
          if (a.rightShoulder >= 80 && a.rightShoulder <= 105) {
            if (this.speak(`Sağ omuz açısı ${a.rightShoulder} derece.`, { key: 'right_shoulder_90' })) return;
          } else if (a.rightShoulder >= 40 && a.rightShoulder < 72) {
            if (this.speak('Sağ kolunuzu biraz daha kaldırın.', { key: 'right_shoulder_raise' })) return;
          }
        }

        if (typeof a.leftShoulder === 'number') {
          if (a.leftShoulder >= 80 && a.leftShoulder <= 105) {
            if (this.speak(`Sol omuz açısı ${a.leftShoulder} derece.`, { key: 'left_shoulder_90' })) return;
          } else if (a.leftShoulder >= 40 && a.leftShoulder < 72) {
            if (this.speak('Sol kolunuzu biraz daha kaldırın.', { key: 'left_shoulder_raise' })) return;
          }
        }
      }

      // El / parmak bükülme bildirimi (vücut pozundan bağımsız)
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
