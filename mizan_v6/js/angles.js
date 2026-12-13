(function (global) {
  'use strict';

  /**
   * MİZAN Eklem Açısı ve Biyomekanik Hesaplama Modülü
   * Pose Landmarker (vücut) ve Hand Landmarker (21 noktalı el) verilerini
   * birbirinden bağımsız olarak işler; geçersiz veya düşük güvenli koordinatları eler.
   */

  const POSE_INDEX = {
    NOSE: 0,
    LEFT_EAR: 7,
    RIGHT_EAR: 8,
    LEFT_SHOULDER: 11,
    RIGHT_SHOULDER: 12,
    LEFT_ELBOW: 13,
    RIGHT_ELBOW: 14,
    LEFT_WRIST: 15,
    RIGHT_WRIST: 16,
    LEFT_PINKY: 17,
    RIGHT_PINKY: 18,
    LEFT_INDEX: 19,
    RIGHT_INDEX: 20,
    LEFT_HIP: 23,
    RIGHT_HIP: 24,
    LEFT_KNEE: 25,
    RIGHT_KNEE: 26,
    LEFT_ANKLE: 27,
    RIGHT_ANKLE: 28
  };

  const POSE_REQUIRED_KEYS = [
    POSE_INDEX.RIGHT_SHOULDER,
    POSE_INDEX.LEFT_SHOULDER,
    POSE_INDEX.RIGHT_ELBOW,
    POSE_INDEX.LEFT_ELBOW,
    POSE_INDEX.RIGHT_WRIST,
    POSE_INDEX.LEFT_WRIST,
    POSE_INDEX.RIGHT_HIP,
    POSE_INDEX.LEFT_HIP,
    POSE_INDEX.RIGHT_KNEE,
    POSE_INDEX.LEFT_KNEE,
    POSE_INDEX.RIGHT_ANKLE,
    POSE_INDEX.LEFT_ANKLE
  ];

  // Pose üzerinde çizilecek anatomik bağlantılar (omuz-dirsek-bilek-kalça-diz-ayak bileği)
  const POSE_DRAW_CONNECTIONS = [
    [POSE_INDEX.LEFT_SHOULDER, POSE_INDEX.RIGHT_SHOULDER],
    [POSE_INDEX.LEFT_HIP, POSE_INDEX.RIGHT_HIP],
    [POSE_INDEX.LEFT_SHOULDER, POSE_INDEX.LEFT_HIP],
    [POSE_INDEX.RIGHT_SHOULDER, POSE_INDEX.RIGHT_HIP],
    [POSE_INDEX.RIGHT_SHOULDER, POSE_INDEX.RIGHT_ELBOW],
    [POSE_INDEX.RIGHT_ELBOW, POSE_INDEX.RIGHT_WRIST],
    [POSE_INDEX.LEFT_SHOULDER, POSE_INDEX.LEFT_ELBOW],
    [POSE_INDEX.LEFT_ELBOW, POSE_INDEX.LEFT_WRIST],
    [POSE_INDEX.RIGHT_HIP, POSE_INDEX.RIGHT_KNEE],
    [POSE_INDEX.RIGHT_KNEE, POSE_INDEX.RIGHT_ANKLE],
    [POSE_INDEX.LEFT_HIP, POSE_INDEX.LEFT_KNEE],
    [POSE_INDEX.LEFT_KNEE, POSE_INDEX.LEFT_ANKLE]
  ];

  const HAND_INDEX = {
    WRIST: 0,
    THUMB_CMC: 1,
    THUMB_MCP: 2,
    THUMB_IP: 3,
    THUMB_TIP: 4,
    INDEX_MCP: 5,
    INDEX_PIP: 6,
    INDEX_DIP: 7,
    INDEX_TIP: 8,
    MIDDLE_MCP: 9,
    MIDDLE_PIP: 10,
    MIDDLE_DIP: 11,
    MIDDLE_TIP: 12,
    RING_MCP: 13,
    RING_PIP: 14,
    RING_DIP: 15,
    RING_TIP: 16,
    PINKY_MCP: 17,
    PINKY_PIP: 18,
    PINKY_DIP: 19,
    PINKY_TIP: 20
  };

  const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [0, 9], [9, 10], [10, 11], [11, 12],
    [0, 13], [13, 14], [14, 15], [15, 16],
    [0, 17], [17, 18], [18, 19], [19, 20],
    [5, 9], [9, 13], [13, 17]
  ];

  /**
   * Bir eklem noktasının koordinat geçerliliğini ve güvenilirliğini kontrol eder.
   */
  function isLandmarkValid(pt, minVisibility) {
    const threshold = typeof minVisibility === 'number' ? minVisibility : 0.45;
    if (!pt || typeof pt.x !== 'number' || typeof pt.y !== 'number') {
      return false;
    }
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
      return false;
    }
    // Kadrajın çok dışına taşan tahminleri geçersiz say
    if (pt.x < -0.08 || pt.x > 1.08 || pt.y < -0.08 || pt.y > 1.08) {
      return false;
    }
    if (typeof pt.visibility === 'number' && pt.visibility < threshold) {
      return false;
    }
    if (typeof pt.presence === 'number' && pt.presence < threshold) {
      return false;
    }
    return true;
  }

  /**
   * Üç nokta (A - B - C) arasındaki açıyı B köşesi merkez olacak şekilde derece cinsinden hesaplar.
   */
  function calculateAngle(a, b, c, options) {
    if (!a || !b || !c) return null;
    const opts = options || {};
    const aspect = typeof opts.aspectRatio === 'number' && opts.aspectRatio > 0 ? opts.aspectRatio : 1;
    const useZ = Boolean(opts.useZ) &&
      typeof a.z === 'number' &&
      typeof b.z === 'number' &&
      typeof c.z === 'number' &&
      Number.isFinite(a.z) &&
      Number.isFinite(b.z) &&
      Number.isFinite(c.z);

    const abX = (a.x - b.x) * aspect;
    const abY = a.y - b.y;
    const abZ = useZ ? (a.z - b.z) * aspect : 0;

    const cbX = (c.x - b.x) * aspect;
    const cbY = c.y - b.y;
    const cbZ = useZ ? (c.z - b.z) * aspect : 0;

    const magAB = Math.hypot(abX, abY, abZ);
    const magCB = Math.hypot(cbX, cbY, cbZ);

    if (magAB < 1e-5 || magCB < 1e-5) {
      return null;
    }

    const dot = abX * cbX + abY * cbY + abZ * cbZ;
    const cosine = Math.min(1, Math.max(-1, dot / (magAB * magCB)));
    const deg = (Math.acos(cosine) * 180) / Math.PI;
    return Number.isFinite(deg) ? Math.round(deg) : null;
  }

  /**
   * İki nokta vektörünün dikey yukarı eksene (0, -1) göre eğim açısını derece cinsinden verir (0..180).
   */
  function calculateVerticalTiltAngle(origin, target, aspectRatio) {
    if (!origin || !target) return null;
    const aspect = typeof aspectRatio === 'number' && aspectRatio > 0 ? aspectRatio : 1;
    const dx = (target.x - origin.x) * aspect;
    const dy = target.y - origin.y;
    const mag = Math.hypot(dx, dy);
    if (mag < 1e-5) return null;
    // Yukarı yön vektörü (0, -1) ile nokta çarpım: -dy
    const cosine = Math.min(1, Math.max(-1, -dy / mag));
    return Math.round((Math.acos(cosine) * 180) / Math.PI);
  }

  function smoothAngle(nextVal, prevVal, alpha) {
    if (nextVal === null || !Number.isFinite(nextVal)) {
      return null;
    }
    if (prevVal === null || !Number.isFinite(prevVal)) {
      return nextVal;
    }
    const weight = typeof alpha === 'number' ? alpha : 0.45;
    return Math.round(prevVal + weight * (nextVal - prevVal));
  }

  function computeThreePointPoseAngle(landmarks, iA, iB, iC, aspectRatio, prevVal) {
    const a = landmarks[iA];
    const b = landmarks[iB];
    const c = landmarks[iC];
    if (!isLandmarkValid(a, 0.45) || !isLandmarkValid(b, 0.45) || !isLandmarkValid(c, 0.45)) {
      return null;
    }
    const raw = calculateAngle(a, b, c, { aspectRatio: aspectRatio, useZ: false });
    return smoothAngle(raw, prevVal, 0.45);
  }

  /**
   * MediaPipe Pose Landmarker çıktısından dirsek, omuz ve bilek açılarını hesaplar.
   */
  function analyzePose(poseResult, aspectRatio, previousAngles) {
    const prev = previousAngles || {};
    const landmarks = poseResult && Array.isArray(poseResult.landmarks) && poseResult.landmarks[0]
      ? poseResult.landmarks[0]
      : null;

    if (!landmarks || landmarks.length < 27) {
      return {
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
      };
    }

    let validPointCount = 0;
    for (let i = 0; i < POSE_REQUIRED_KEYS.length; i++) {
      if (isLandmarkValid(landmarks[POSE_REQUIRED_KEYS[i]], 0.45)) {
        validPointCount++;
      }
    }

    // En az 3 temel vücut noktası güvenilir değilse kişi kadrajda sayılmaz
    if (validPointCount < 3) {
      return {
        personDetected: false,
        validPointCount: validPointCount,
        landmarks: null,
        angles: {
          rightElbow: null,
          leftElbow: null,
          rightShoulder: null,
          leftShoulder: null,
          rightWristPose: null,
          leftWristPose: null
        }
      };
    }

    const angles = {
      rightElbow: computeThreePointPoseAngle(
        landmarks,
        POSE_INDEX.RIGHT_SHOULDER,
        POSE_INDEX.RIGHT_ELBOW,
        POSE_INDEX.RIGHT_WRIST,
        aspectRatio,
        prev.rightElbow
      ),
      leftElbow: computeThreePointPoseAngle(
        landmarks,
        POSE_INDEX.LEFT_SHOULDER,
        POSE_INDEX.LEFT_ELBOW,
        POSE_INDEX.LEFT_WRIST,
        aspectRatio,
        prev.leftElbow
      ),
      rightShoulder: computeThreePointPoseAngle(
        landmarks,
        POSE_INDEX.RIGHT_HIP,
        POSE_INDEX.RIGHT_SHOULDER,
        POSE_INDEX.RIGHT_ELBOW,
        aspectRatio,
        prev.rightShoulder
      ),
      leftShoulder: computeThreePointPoseAngle(
        landmarks,
        POSE_INDEX.LEFT_HIP,
        POSE_INDEX.LEFT_SHOULDER,
        POSE_INDEX.LEFT_ELBOW,
        aspectRatio,
        prev.leftShoulder
      ),
      rightWristPose: computeThreePointPoseAngle(
        landmarks,
        POSE_INDEX.RIGHT_ELBOW,
        POSE_INDEX.RIGHT_WRIST,
        POSE_INDEX.RIGHT_INDEX,
        aspectRatio,
        prev.rightWristPose
      ),
      leftWristPose: computeThreePointPoseAngle(
        landmarks,
        POSE_INDEX.LEFT_ELBOW,
        POSE_INDEX.LEFT_WRIST,
        POSE_INDEX.LEFT_INDEX,
        aspectRatio,
        prev.leftWristPose
      )
    };

    return {
      personDetected: true,
      validPointCount: validPointCount,
      landmarks: landmarks,
      angles: angles
    };
  }

  function classifyFingerState(angle, bentThreshold, openThreshold) {
    if (angle === null) return 'Algılanmadı';
    if (angle >= openThreshold) return 'Açık';
    if (angle >= bentThreshold) return 'Yarı Bükülü';
    return 'Bükülü';
  }

  function analyzeSingleHand(landmarks, aspectRatio, prevHand) {
    if (!Array.isArray(landmarks) || landmarks.length < 21) {
      return null;
    }

    for (let i = 0; i < 21; i++) {
      if (!isLandmarkValid(landmarks[i], 0.35)) {
        return null;
      }
    }

    const prev = prevHand || {};
    const opts3D = { aspectRatio: aspectRatio, useZ: true };

    const rawWristTilt = calculateVerticalTiltAngle(
      landmarks[HAND_INDEX.WRIST],
      landmarks[HAND_INDEX.MIDDLE_MCP],
      aspectRatio
    );
    const rawPalmSpread = calculateAngle(
      landmarks[HAND_INDEX.INDEX_MCP],
      landmarks[HAND_INDEX.WRIST],
      landmarks[HAND_INDEX.PINKY_MCP],
      opts3D
    );
    const rawThumb = calculateAngle(
      landmarks[HAND_INDEX.THUMB_MCP],
      landmarks[HAND_INDEX.THUMB_IP],
      landmarks[HAND_INDEX.THUMB_TIP],
      opts3D
    );
    const rawIndex = calculateAngle(
      landmarks[HAND_INDEX.INDEX_MCP],
      landmarks[HAND_INDEX.INDEX_PIP],
      landmarks[HAND_INDEX.INDEX_DIP],
      opts3D
    );
    const rawMiddle = calculateAngle(
      landmarks[HAND_INDEX.MIDDLE_MCP],
      landmarks[HAND_INDEX.MIDDLE_PIP],
      landmarks[HAND_INDEX.MIDDLE_DIP],
      opts3D
    );
    const rawRing = calculateAngle(
      landmarks[HAND_INDEX.RING_MCP],
      landmarks[HAND_INDEX.RING_PIP],
      landmarks[HAND_INDEX.RING_DIP],
      opts3D
    );
    const rawPinky = calculateAngle(
      landmarks[HAND_INDEX.PINKY_MCP],
      landmarks[HAND_INDEX.PINKY_PIP],
      landmarks[HAND_INDEX.PINKY_DIP],
      opts3D
    );

    const wristAngle = smoothAngle(rawWristTilt, prev.wristAngle, 0.5);
    const palmSpread = smoothAngle(rawPalmSpread, prev.palmSpread, 0.5);
    const thumbAngle = smoothAngle(rawThumb, prev.thumbAngle, 0.5);
    const indexAngle = smoothAngle(rawIndex, prev.indexAngle, 0.5);
    const middleAngle = smoothAngle(rawMiddle, prev.middleAngle, 0.5);
    const ringAngle = smoothAngle(rawRing, prev.ringAngle, 0.5);
    const pinkyAngle = smoothAngle(rawPinky, prev.pinkyAngle, 0.5);

    const thumbDelta = (thumbAngle !== null && typeof prev.thumbAngle === 'number')
      ? Math.abs(thumbAngle - prev.thumbAngle)
      : 0;
    const indexDelta = (indexAngle !== null && typeof prev.indexAngle === 'number')
      ? Math.abs(indexAngle - prev.indexAngle)
      : 0;

    return {
      detected: true,
      wristAngle: wristAngle,
      palmSpread: palmSpread,
      thumbAngle: thumbAngle,
      indexAngle: indexAngle,
      middleAngle: middleAngle,
      ringAngle: ringAngle,
      pinkyAngle: pinkyAngle,
      thumbState: classifyFingerState(thumbAngle, 130, 155),
      indexState: classifyFingerState(indexAngle, 115, 155),
      thumbMoving: thumbDelta >= 5,
      indexMoving: indexDelta >= 6
    };
  }

  /**
   * MediaPipe Hand Landmarker çıktısından sağ ve sol el açılarını vücut pozundan bağımsız hesaplar.
   */
  function analyzeHands(handResult, aspectRatio, previousHands) {
    const prev = previousHands || {};
    const landmarksList = handResult && Array.isArray(handResult.landmarks) ? handResult.landmarks : [];
    const handednessList = handResult && Array.isArray(handResult.handedness)
      ? handResult.handedness
      : (handResult && Array.isArray(handResult.handednesses) ? handResult.handednesses : []);

    let rightHand = null;
    let leftHand = null;
    const rawHands = [];

    for (let i = 0; i < landmarksList.length; i++) {
      const lm = landmarksList[i];
      const category = handednessList[i] && handednessList[i][0] ? handednessList[i][0] : null;
      const rawName = category && category.categoryName ? category.categoryName.toLowerCase() : '';
      const side = rawName === 'right' ? 'right' : (rawName === 'left' ? 'left' : (i === 0 ? 'right' : 'left'));

      const parsed = analyzeSingleHand(lm, aspectRatio, prev[side]);
      if (!parsed) continue;

      if (side === 'right' && !rightHand) {
        rightHand = parsed;
      } else if (side === 'left' && !leftHand) {
        leftHand = parsed;
      } else if (!rightHand) {
        rightHand = parsed;
      } else if (!leftHand) {
        leftHand = parsed;
      }

      rawHands.push({
        side: side,
        landmarks: lm,
        metrics: parsed
      });
    }

    return {
      handsDetected: rawHands.length,
      right: rightHand,
      left: leftHand,
      rawHands: rawHands
    };
  }

  global.MizanAngles = {
    POSE_INDEX: POSE_INDEX,
    POSE_REQUIRED_KEYS: POSE_REQUIRED_KEYS,
    POSE_DRAW_CONNECTIONS: POSE_DRAW_CONNECTIONS,
    HAND_INDEX: HAND_INDEX,
    HAND_CONNECTIONS: HAND_CONNECTIONS,
    isLandmarkValid: isLandmarkValid,
    calculateAngle: calculateAngle,
    analyzePose: analyzePose,
    analyzeHands: analyzeHands
  };
})(window);
