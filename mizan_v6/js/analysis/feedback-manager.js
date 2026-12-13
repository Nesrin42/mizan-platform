(function (global) {
  'use strict';

  /**
   * MİZAN Ortak Türkçe Sesli Geri Bildirim Yöneticisi
   * Bütün spor ve egzersiz modülleri sesli uyarıları bu merkezi yönetici üzerinden iletir.
   * Bekleme süresi (cooldown) ve tekrar engelleme kurallarını uygular.
   */

  const MODULE_FEEDBACK_CATALOG = {
    basketball: {
      rep_completed: { text: 'Algılanan şut kaydedildi.', minIntervalMs: 1400, keyCooldownMs: 2200 },
      shoulder_tilt: { text: 'Omuz hizanı dengede tut.', minIntervalMs: 3200, keyCooldownMs: 8500 },
      support_hand: { text: 'Destek elini top yanında tut.', minIntervalMs: 3200, keyCooldownMs: 8500 },
      follow_through: { text: 'Bırakış sonrası kolunu takip ettir.', minIntervalMs: 3200, keyCooldownMs: 8500 }
    },
    tennis: {
      rep_completed: { text: 'Algılanan servis hareketi kaydedildi.', minIntervalMs: 1400, keyCooldownMs: 2200 },
      trophy_elbow: { text: 'Raketi kaldırırken dirseğini yukarıda tut.', minIntervalMs: 3200, keyCooldownMs: 8500 },
      strike_extension: { text: 'Vuruşta kolunu tam uzat.', minIntervalMs: 3200, keyCooldownMs: 8500 },
      follow_through: { text: 'Vuruş sonrası takibi tamamla.', minIntervalMs: 3200, keyCooldownMs: 8500 }
    },
    darts: {
      rep_completed: { text: 'Algılanan atış kaydedildi.', minIntervalMs: 1200, keyCooldownMs: 1800 },
      shoulder_unstable: { text: 'Atış sırasında omzunu sabit tut.', minIntervalMs: 3000, keyCooldownMs: 8000 },
      incomplete_drawback: { text: 'Geri çekişi tamamla.', minIntervalMs: 3000, keyCooldownMs: 8000 },
      follow_through: { text: 'Atış sonrası kol takibini koru.', minIntervalMs: 3000, keyCooldownMs: 8000 }
    },
    pushup: {
      rep_completed: { text: 'Tekrar tamamlandı.', minIntervalMs: 1200, keyCooldownMs: 1500 },
      insufficient_depth: { text: 'Biraz daha aşağı in.', minIntervalMs: 2400, keyCooldownMs: 6500 },
      hip_alignment: { text: 'Kalçanı hizalı tut.', minIntervalMs: 2600, keyCooldownMs: 7000 },
      uncontrolled_speed: { text: 'Hareketini kontrollü yap.', minIntervalMs: 2600, keyCooldownMs: 7000 }
    },
    situp: {
      rep_completed: { text: 'Tam tekrar tamamlandı.', minIntervalMs: 1200, keyCooldownMs: 1500 },
      partial_rep: { text: 'Yarım tekrar. Gövdeni daha yukarı kaldır.', minIntervalMs: 2400, keyCooldownMs: 6500 },
      neck_strain: { text: 'Boynunu zorlama, çeneni açık tut.', minIntervalMs: 3000, keyCooldownMs: 8500 }
    },
    plank: {
      plank_started: { text: 'Plank pozisyonu algılandı, süre başladı.', minIntervalMs: 2000, keyCooldownMs: 12000 },
      hip_sag: { text: 'Kalçan düştü, karnını sıkarak hizala.', minIntervalMs: 3200, keyCooldownMs: 8500 },
      hip_pike: { text: 'Kalçanı biraz indir, düz hat oluştur.', minIntervalMs: 3200, keyCooldownMs: 8500 },
      milestone: { text: 'Doğru formda devam et.', minIntervalMs: 3500, keyCooldownMs: 14000 }
    }
  };

  class FeedbackManager {
    constructor(speechInstance) {
      this.speech = speechInstance || (typeof global.MizanSpeech === 'function' ? new global.MizanSpeech() : null);
      this._lastModuleId = null;
    }

    isSupported() {
      return Boolean(this.speech && this.speech.isSupported());
    }

    getVoiceInfo() {
      return this.speech ? this.speech.getVoiceInfo() : 'Desteklenmiyor';
    }

    setEnabled(enabled) {
      if (this.speech) {
        this.speech.setEnabled(enabled);
      }
    }

    isEnabled() {
      return Boolean(this.speech && this.speech.enabled);
    }

    setVolume(volume) {
      if (this.speech) {
        this.speech.setVolume(volume);
      }
    }

    setRate(rate) {
      if (this.speech) {
        this.speech.setRate(rate);
      }
    }

    markUserInteracted() {
      if (this.speech) {
        this.speech.markUserInteracted();
      }
    }

    speakManualTest() {
      if (!this.speech) return false;
      return this.speech.speak('MİZAN ses sistemi çalışıyor.', {
        force: true,
        ignoreDisabled: true,
        key: 'manual_test'
      });
    }

    resetSession() {
      if (this.speech) {
        this.speech.resetSession();
      }
    }

    /**
     * Ortak analiz sonucundaki olayları Türkçe sesli bildirime dönüştürür.
     */
    handleAnalysisResult(result, rawAnalysis) {
      if (!this.speech || !this.speech.enabled || !result || !result.active) {
        return false;
      }

      if (this._lastModuleId !== result.moduleId) {
        this._lastModuleId = result.moduleId;
      }

      const ev = result.event;
      if (!ev) {
        // Hareket olayı yokken yalnızca pozisyon bekleniyorsa temel algılama bilgisini seslendir
        if (rawAnalysis && (result.formCode === 'waiting_posture' || result.phase === 'idle')) {
          this.speech.processAnalysis(rawAnalysis);
        }
        return false;
      }

      const catalog = MODULE_FEEDBACK_CATALOG[result.moduleId] || {};
      const entry = ev.catalogKey && catalog[ev.catalogKey] ? catalog[ev.catalogKey] : null;
      const text = ev.speechText || (entry ? entry.text : '');
      if (!text) return false;

      const key = `${result.moduleId}:${ev.speechKey || ev.catalogKey || ev.code || text}`;
      const minIntervalMs = typeof ev.minIntervalMs === 'number'
        ? ev.minIntervalMs
        : (entry ? entry.minIntervalMs : this.speech.globalCooldownMs);
      const keyCooldownMs = typeof ev.keyCooldownMs === 'number'
        ? ev.keyCooldownMs
        : (entry ? entry.keyCooldownMs : this.speech.keyCooldownMs);

      return this.speech.speak(text, {
        key: key,
        minIntervalMs: minIntervalMs,
        keyCooldownMs: keyCooldownMs
      });
    }
  }

  global.MizanFeedbackManager = {
    MODULE_FEEDBACK_CATALOG: MODULE_FEEDBACK_CATALOG,
    FeedbackManager: FeedbackManager
  };
})(window);
