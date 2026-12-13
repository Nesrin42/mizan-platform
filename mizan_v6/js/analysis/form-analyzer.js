(function (global) {
  'use strict';

  /**
   * MİZAN Ortak Form ve Güvenilirlik Analiz Yardımcıları
   * Tüm spor ve egzersiz modülleri eklem güvenilirliği, aktif taraf seçimi,
   * gövde hizalaması ve açı hesaplamalarını buradan paylaşır.
   */

  function getAnglesApi() {
    return global.MizanAngles;
  }

  /**
   * Belirtilen eklem indeksleri listesi için ortalama görünürlük ve güvenilirlik skoru (0..100) hesaplar.
   */
  function evaluatePointsReliability(landmarks, indices, minVisibility) {
    const api = getAnglesApi();
    if (!api || !Array.isArray(landmarks) || !Array.isArray(indices) || !indices.length) {
      return { reliable: false, score: 0, validCount: 0, totalCount: 0 };
    }

    const threshold = typeof minVisibility === 'number' ? minVisibility : 0.42;
    let validCount = 0;
    let visSum = 0;

    for (let i = 0; i < indices.length; i++) {
      const pt = landmarks[indices[i]];
      if (api.isLandmarkValid(pt, threshold)) {
        validCount++;
        visSum += typeof pt.visibility === 'number' ? pt.visibility : 0.75;
      }
    }

    const allValid = validCount === indices.length;
    const score = allValid ? Math.round((visSum / indices.length) * 100) : Math.round((validCount / indices.length) * 55);

    return {
      reliable: allValid,
      score: Math.min(100, Math.max(0, score)),
      validCount: validCount,
      totalCount: indices.length
    };
  }

  /**
   * Sağ ve sol koldan görünürlüğü daha yüksek olan aktif tarafı seçer.
   * Masa başı / bel üstü kadrajlarda kalça görünmese bile (requireHip: false)
   * sanal dikey gövde ekseniyle omuz açısını hesaplayabilir.
   */
  function selectDominantArm(landmarks, aspectRatio, minVisibility, options) {
    const api = getAnglesApi();
    const opts = options || {};
    const requireHip = opts.requireHip !== undefined ? Boolean(opts.requireHip) : true;

    if (!api || !Array.isArray(landmarks) || landmarks.length < 17) {
      return { reliable: false, reason: 'Kişi noktaları eksik.' };
    }

    const idx = api.POSE_INDEX;
    const threshold = typeof minVisibility === 'number' ? minVisibility : 0.42;

    const rightIndices = requireHip
      ? [idx.RIGHT_SHOULDER, idx.RIGHT_ELBOW, idx.RIGHT_WRIST, idx.RIGHT_HIP]
      : [idx.RIGHT_SHOULDER, idx.RIGHT_ELBOW, idx.RIGHT_WRIST];
    const leftIndices = requireHip
      ? [idx.LEFT_SHOULDER, idx.LEFT_ELBOW, idx.LEFT_WRIST, idx.LEFT_HIP]
      : [idx.LEFT_SHOULDER, idx.LEFT_ELBOW, idx.LEFT_WRIST];

    const rightCheck = evaluatePointsReliability(landmarks, rightIndices, threshold);
    const leftCheck = evaluatePointsReliability(landmarks, leftIndices, threshold);

    if (!rightCheck.reliable && !leftCheck.reliable) {
      return {
        reliable: false,
        score: Math.max(rightCheck.score, leftCheck.score),
        reason: requireHip
          ? 'Omuz, dirsek, bilek ve kalça noktaları net görünmüyor.'
          : 'Omuz, dirsek ve bilek noktaları net görünmüyor.'
      };
    }

    const chooseRight = rightCheck.reliable && (!leftCheck.reliable || rightCheck.score >= leftCheck.score);
    const side = chooseRight ? 'right' : 'left';
    const otherSide = chooseRight ? 'left' : 'right';

    const s = landmarks[chooseRight ? idx.RIGHT_SHOULDER : idx.LEFT_SHOULDER];
    const e = landmarks[chooseRight ? idx.RIGHT_ELBOW : idx.LEFT_ELBOW];
    const w = landmarks[chooseRight ? idx.RIGHT_WRIST : idx.LEFT_WRIST];
    const rawHip = landmarks[chooseRight ? idx.RIGHT_HIP : idx.LEFT_HIP];
    const hipValid = api.isLandmarkValid(rawHip, threshold * 0.85);
    const h = hipValid ? rawHip : { x: s.x, y: s.y + 0.28, visibility: 0.7 };
    const indexTip = landmarks[chooseRight ? idx.RIGHT_INDEX : idx.LEFT_INDEX];

    const oppS = landmarks[chooseRight ? idx.LEFT_SHOULDER : idx.RIGHT_SHOULDER];
    const oppE = landmarks[chooseRight ? idx.LEFT_ELBOW : idx.RIGHT_ELBOW];
    const oppW = landmarks[chooseRight ? idx.LEFT_WRIST : idx.RIGHT_WRIST];

    const elbowAngle = api.calculateAngle(s, e, w, { aspectRatio: aspectRatio, useZ: false });
    const shoulderAngle = api.calculateAngle(h, s, e, { aspectRatio: aspectRatio, useZ: false });
    const wristPoseAngle = api.isLandmarkValid(indexTip, threshold * 0.8)
      ? api.calculateAngle(e, w, indexTip, { aspectRatio: aspectRatio, useZ: false })
      : null;

    const oppositeArmValid = api.isLandmarkValid(oppS, threshold) &&
      api.isLandmarkValid(oppE, threshold) &&
      api.isLandmarkValid(oppW, threshold);

    const shouldersBothValid = api.isLandmarkValid(s, threshold) && api.isLandmarkValid(oppS, threshold);
    let shoulderTiltDeg = null;
    if (shouldersBothValid) {
      const dx = Math.abs((s.x - oppS.x) * aspectRatio);
      const dy = Math.abs(s.y - oppS.y);
      if (dx > 1e-4 || dy > 1e-4) {
        shoulderTiltDeg = Math.round((Math.atan2(dy, Math.max(1e-4, dx)) * 180) / Math.PI);
      }
    }

    return {
      reliable: elbowAngle !== null && shoulderAngle !== null,
      score: chooseRight ? rightCheck.score : leftCheck.score,
      side: side,
      otherSide: otherSide,
      hipVisible: hipValid,
      shoulder: s,
      elbow: e,
      wrist: w,
      hip: h,
      oppositeShoulder: oppS,
      oppositeElbow: oppE,
      oppositeWrist: oppW,
      oppositeArmValid: oppositeArmValid,
      elbowAngle: elbowAngle,
      shoulderAngle: shoulderAngle,
      wristPoseAngle: wristPoseAngle,
      shoulderTiltDeg: shoulderTiltDeg
    };
  }

  /**
   * Şınav ve Plank modülleri için ortak Omuz-Kalça-Ayak Bileği hizalanma analizi.
   * Ayak bileği kadraj kenarında gizlenirse diz noktasını yedek hiza referansı olarak kullanır.
   */
  function evaluateFullBodySide(landmarks, aspectRatio, options) {
    const api = getAnglesApi();
    const opts = options || {};
    const minVis = typeof opts.minVisibility === 'number' ? opts.minVisibility : 0.42;
    const minHorizontalSpan = typeof opts.minHorizontalSpan === 'number' ? opts.minHorizontalSpan : 0.10;

    if (!api || !Array.isArray(landmarks) || landmarks.length < 27) {
      return { reliable: false, score: 0, reason: 'Kişi algılanamadı.' };
    }

    const idx = api.POSE_INDEX;
    const candidates = [
      {
        side: 'right',
        core: [idx.RIGHT_SHOULDER, idx.RIGHT_ELBOW, idx.RIGHT_WRIST, idx.RIGHT_HIP],
        knee: idx.RIGHT_KNEE,
        ankle: idx.RIGHT_ANKLE
      },
      {
        side: 'left',
        core: [idx.LEFT_SHOULDER, idx.LEFT_ELBOW, idx.LEFT_WRIST, idx.LEFT_HIP],
        knee: idx.LEFT_KNEE,
        ankle: idx.LEFT_ANKLE
      }
    ];

    let best = null;
    let bestCheck = { reliable: false, score: 0 };
    let bestEndpoint = null;
    let bestEndpointType = 'none';

    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      const coreCheck = evaluatePointsReliability(landmarks, cand.core, minVis);
      const anklePt = landmarks[cand.ankle];
      const kneePt = landmarks[cand.knee];
      const ankleValid = api.isLandmarkValid(anklePt, Math.max(0.35, minVis - 0.06));
      const kneeValid = api.isLandmarkValid(kneePt, Math.max(0.35, minVis - 0.06));

      if (coreCheck.reliable && (ankleValid || kneeValid)) {
        const bonus = ankleValid ? 8 : 0;
        if (coreCheck.score + bonus >= bestCheck.score) {
          best = cand;
          bestCheck = { reliable: true, score: Math.min(100, coreCheck.score + (ankleValid ? 0 : -5)) };
          bestEndpoint = ankleValid ? anklePt : kneePt;
          bestEndpointType = ankleValid ? 'ankle' : 'knee';
        }
      } else if (!best && coreCheck.score > bestCheck.score) {
        bestCheck = coreCheck;
      }
    }

    if (!best || !bestEndpoint) {
      return {
        reliable: false,
        score: bestCheck.score,
        reason: 'Omuz, dirsek, bilek, kalça ve alt vücut noktaları net görünmüyor. Tüm vücut görünecek şekilde konumlanın.'
      };
    }

    const s = landmarks[best.core[0]];
    const e = landmarks[best.core[1]];
    const w = landmarks[best.core[2]];
    const h = landmarks[best.core[3]];
    const a = bestEndpoint;

    const horizontalSpan = Math.abs(a.x - s.x);
    const verticalSpan = Math.abs(a.y - s.y);
    const bodyLen = Math.hypot((a.x - s.x) * aspectRatio, a.y - s.y);

    if (bodyLen < 0.16 || (horizontalSpan < minHorizontalSpan && verticalSpan < 0.25)) {
      return {
        reliable: false,
        score: Math.min(bestCheck.score, 40),
        reason: 'Kamera açısından dolayı vücut hizası güvenilir ölçülemiyor. Kameraya yan veya çapraz profil dönün.'
      };
    }

    const elbowAngle = api.calculateAngle(s, e, w, { aspectRatio: aspectRatio, useZ: false });
    const shoulderAngle = api.calculateAngle(h, s, e, { aspectRatio: aspectRatio, useZ: false });
    const alignmentAngle = api.calculateAngle(s, h, a, { aspectRatio: aspectRatio, useZ: false });

    if (elbowAngle === null || alignmentAngle === null) {
      return { reliable: false, score: 0, reason: 'Eklem açıları hesaplanamadı.' };
    }

    const dx = a.x - s.x;
    const t = Math.abs(dx) > 1e-4 ? Math.min(0.9, Math.max(0.1, (h.x - s.x) / dx)) : 0.5;
    const expectedHipY = s.y + t * (a.y - s.y);
    const hipDeltaY = h.y - expectedHipY; // + aşağı düşme, - yukarı yükselme
    const hipDeviationRatio = hipDeltaY / bodyLen;

    // Ayakta duruşta omuz-ayak/diz dikey farkı yatay farktan çok büyüktür ve kalça omuz ile ayak arasındadır.
    // Şınavın en alt noktasında omuz bileğe yaklaşabildiği için w.y >= s.y - 0.06 töleransı verilir.
    const isNotStandingUpright = horizontalSpan >= verticalSpan * 0.55;
    const handsSupportive = w.y >= s.y - 0.06 && w.y >= h.y - 0.25;
    const isHorizontalSupportPosture = isNotStandingUpright && handsSupportive;

    return {
      reliable: true,
      score: bestCheck.score,
      side: best.side,
      alignmentSource: bestEndpointType,
      shoulder: s,
      elbow: e,
      wrist: w,
      hip: h,
      ankle: a,
      bodyLen: bodyLen,
      elbowAngle: elbowAngle,
      shoulderAngle: shoulderAngle,
      alignmentAngle: alignmentAngle,
      hipDeviationRatio: hipDeviationRatio,
      isHorizontalSupportPosture: isHorizontalSupportPosture
    };
  }

  global.MizanFormAnalyzer = {
    evaluatePointsReliability: evaluatePointsReliability,
    selectDominantArm: selectDominantArm,
    evaluateFullBodySide: evaluateFullBodySide
  };
})(window);
