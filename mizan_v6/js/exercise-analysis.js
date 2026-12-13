(function (global) {
  'use strict';

  /**
   * Geriye dönük uyumluluk köprüsü:
   * Şınav analizi artık js/exercises/pushup.js ve js/analysis/movement-engine.js üzerinden yürütülür.
   */
  if (global.MizanExercises && global.MizanExercises.PushupAnalyzer) {
    global.MizanExerciseAnalysis = {
      DEFAULT_PUSHUP_CONFIG: global.MizanExercises.DEFAULT_PUSHUP_CONFIG,
      PushupAnalyzer: global.MizanExercises.PushupAnalyzer
    };
  }
})(window);
