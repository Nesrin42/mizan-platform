from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

import numpy as np
from scipy import ndimage, signal
from scipy.spatial.distance import cdist
from sklearn.linear_model import Ridge

from app.schemas import AnalysisRequest, PoseFrame
from app.sports_config import SPORTS, SportSpec


# ---------------------------------------------------------------------------
# 1. Matematiksel Filtreler (Tek Euro, Butterworth, Hareketli Ortalama)
# ---------------------------------------------------------------------------

def _smoothing_factor(t_e: float, cutoff: float) -> float:
    r = 2.0 * math.pi * cutoff * max(t_e, 1e-4)
    return r / (r + 1.0)


def one_euro_filter(
    values: np.ndarray,
    timestamps_s: np.ndarray,
    min_cutoff: float = 1.2,
    beta: float = 0.08,
    d_cutoff: float = 1.0,
) -> np.ndarray:
    """
    Tek Euro Filtresi (Casiez et al., 2012):
    Hareket yavaşken titremeyi kuvvetle bastırır, hareket hızlıyken gecikmeyi azaltır.
    """
    n = len(values)
    if n < 2:
        return values.copy()

    filtered = np.empty(n, dtype=float)
    filtered[0] = values[0]
    x_prev = float(values[0])
    dx_prev = 0.0
    t_prev = float(timestamps_s[0])

    for i in range(1, n):
        t_cur = float(timestamps_s[i])
        t_e = max(t_cur - t_prev, 1e-3)
        x = float(values[i])

        # Türev tahmini ve yumuşatma
        dx = (x - x_prev) / t_e
        a_d = _smoothing_factor(t_e, d_cutoff)
        dx_hat = a_d * dx + (1.0 - a_d) * dx_prev

        # Hıza bağlı uyarlanabilir kesim frekansı
        cutoff = min_cutoff + beta * abs(dx_hat)
        a = _smoothing_factor(t_e, cutoff)
        x_hat = a * x + (1.0 - a) * x_prev

        filtered[i] = x_hat
        x_prev = x_hat
        dx_prev = dx_hat
        t_prev = t_cur

    return filtered


def butterworth_filter(
    values: np.ndarray,
    fs: float,
    cutoff_hz: float = 4.5,
    order: int = 2,
) -> np.ndarray:
    """SciPy tabanlı alçak geçiren Butterworth filtresi."""
    n = len(values)
    if n < 9:
        return values.copy()

    nyq = 0.5 * max(fs, 10.0)
    wn = min(0.85, max(0.05, cutoff_hz / nyq))
    b, a = signal.butter(order, wn, btype="low", analog=False)
    padlen = min(3 * max(len(a), len(b)), n - 1)
    if padlen < 1:
        return values.copy()
    return signal.filtfilt(b, a, values, padlen=padlen)


def moving_average_filter(values: np.ndarray, window: int = 5) -> np.ndarray:
    """Basit hareketli ortalama filtresi."""
    if len(values) < 3:
        return values.copy()
    w = min(window, len(values))
    if w % 2 == 0:
        w = max(1, w - 1)
    return ndimage.uniform_filter1d(values.astype(float), size=w, mode="nearest")


def _jerk_energy(sig: np.ndarray) -> float:
    if len(sig) < 4:
        return 0.0
    d2 = np.diff(sig, n=2)
    return float(np.mean(d2 ** 2))


def _estimate_lag_frames(raw: np.ndarray, smoothed: np.ndarray) -> int:
    if len(raw) < 6:
        return 0
    r = raw - np.mean(raw)
    s = smoothed - np.mean(smoothed)
    if np.std(r) < 1e-6 or np.std(s) < 1e-6:
        return 0
    corr = signal.correlate(s, r, mode="full")
    lags = signal.correlation_lags(len(s), len(r), mode="full")
    best_lag = int(lags[int(np.argmax(corr))])
    return max(0, best_lag)


def compare_filters(raw: np.ndarray, timestamps_s: np.ndarray) -> dict[str, Any]:
    dt = np.diff(timestamps_s)
    mean_dt = float(np.median(dt)) if len(dt) > 0 else 1.0 / 30.0
    fs = 1.0 / max(mean_dt, 1e-3)

    one_euro = one_euro_filter(raw, timestamps_s)
    butter = butterworth_filter(raw, fs=fs)
    mov_avg = moving_average_filter(raw, window=5)

    raw_jerk = max(_jerk_energy(raw), 1e-6)

    def _metrics(sig: np.ndarray) -> dict[str, float | int]:
        jerk = _jerk_energy(sig)
        reduction = max(0.0, min(99.9, (1.0 - jerk / raw_jerk) * 100.0))
        rmse = float(np.sqrt(np.mean((sig - raw) ** 2)))
        return {
            "noise_reduction_pct": round(reduction, 1),
            "rmse_vs_raw": round(rmse, 2),
            "lag_frames": _estimate_lag_frames(raw, sig),
        }

    return {
        "selected_filter": "one_euro",
        "selected_reason": "Tek Euro Filtresi yavaş fazda titremeyi silerken hızlı atış anında gecikmeyi en aza indirir.",
        "one_euro_series": one_euro,
        "butterworth_series": butter,
        "moving_avg_series": mov_avg,
        "comparison": {
            "one_euro": _metrics(one_euro),
            "butterworth": _metrics(butter),
            "moving_average": _metrics(mov_avg),
        },
    }


# ---------------------------------------------------------------------------
# 2. İskelet Kinematik Çıkarımı & Otomatik Atış Anı Tespiti
# ---------------------------------------------------------------------------

def _calc_angle_2d(a: tuple[float, float], b: tuple[float, float], c: tuple[float, float]) -> float:
    v1x, v1y = a[0] - b[0], a[1] - b[1]
    v2x, v2y = c[0] - b[0], c[1] - b[1]
    mag = math.hypot(v1x, v1y) * math.hypot(v2x, v2y)
    if mag < 1e-8:
        return 0.0
    cos_val = max(-1.0, min(1.0, (v1x * v2x + v1y * v2y) / mag))
    return math.degrees(math.acos(cos_val))


def _choose_side(frames: list[PoseFrame], spec: SportSpec, requested_side: str) -> tuple[str, tuple[int, int, int]]:
    if requested_side == "left":
        return "left", spec.left_joints
    if requested_side == "right":
        return "right", spec.right_joints

    left_vis = np.mean([sum(f.landmarks[j].visibility for j in spec.left_joints) for f in frames])
    right_vis = np.mean([sum(f.landmarks[j].visibility for j in spec.right_joints) for f in frames])
    if right_vis >= left_vis:
        return "right", spec.right_joints
    return "left", spec.left_joints


def detect_action_window(
    angles: np.ndarray,
    wrist_xy: np.ndarray,
    timestamps_ms: np.ndarray,
    spec: SportSpec,
) -> dict[str, Any]:
    """
    Videodaki bekleme/yürüme bölümlerini ayıklayıp gerçek atış/tekrar penceresini otomatik bulur.
    """
    n = len(angles)
    t_s = (timestamps_ms - timestamps_ms[0]) / 1000.0
    dt = np.maximum(np.gradient(t_s), 1e-3)

    if spec.expected_direction == "hold":
        # Plank için tüm stabil pencereyi değerlendir
        return {
            "start_frame": 0,
            "peak_frame": int(n // 2),
            "end_frame": n - 1,
            "duration_ms": round(float(timestamps_ms[-1] - timestamps_ms[0]), 1),
            "trimmed_frames": 0,
        }

    ang_vel = np.abs(np.gradient(angles, t_s))
    wrist_disp = np.sqrt(np.gradient(wrist_xy[:, 0], t_s) ** 2 + np.gradient(wrist_xy[:, 1], t_s) ** 2)
    # MediaPipe y ekseni yukarıdan aşağı artar; 1 - y bilek yüksekliğini verir
    wrist_elev = 1.0 - wrist_xy[:, 1]

    def _norm(arr: np.ndarray) -> np.ndarray:
        lo, hi = float(np.min(arr)), float(np.max(arr))
        if hi - lo < 1e-6:
            return np.zeros_like(arr)
        return (arr - lo) / (hi - lo)

    activity = 0.55 * _norm(ang_vel) + 0.30 * _norm(wrist_disp) + 0.15 * _norm(wrist_elev)
    activity_smooth = ndimage.uniform_filter1d(activity, size=min(5, n), mode="nearest")

    if spec.expected_direction == "down":
        # Şınav/mekik alt tepe: minimum açı noktası merkez alınır
        peak_idx = int(np.argmin(angles))
    else:
        # Basketbol/tenis/dart: bilek yüksekliği ve hız/uzanım birleşiminin zirvesi
        combined_peak = 0.5 * _norm(angles) + 0.3 * _norm(wrist_elev) + 0.2 * activity_smooth
        peak_idx = int(np.argmax(combined_peak))

    active_mask = activity_smooth >= 0.22
    # Zirve etrafındaki aktif bölgeyi bul
    left = peak_idx
    while left > 0 and (active_mask[left - 1] or (timestamps_ms[peak_idx] - timestamps_ms[left - 1]) < 220.0):
        left -= 1
        if (timestamps_ms[peak_idx] - timestamps_ms[left]) > spec.max_action_duration_ms * 0.55:
            break

    right = peak_idx
    while right < n - 1 and (active_mask[right + 1] or (timestamps_ms[right + 1] - timestamps_ms[peak_idx]) < 220.0):
        right += 1
        if (timestamps_ms[right] - timestamps_ms[peak_idx]) > spec.max_action_duration_ms * 0.55:
            break

    # Çok dar kalırsa minimum hareket penceresini garanti et
    min_frames = min(n, 10)
    while (right - left + 1) < min_frames:
        if left > 0:
            left -= 1
        if (right - left + 1) < min_frames and right < n - 1:
            right += 1
        if left == 0 and right == n - 1:
            break

    return {
        "start_frame": int(left),
        "peak_frame": int(peak_idx),
        "end_frame": int(right),
        "duration_ms": round(float(timestamps_ms[right] - timestamps_ms[left]), 1),
        "trimmed_frames": int(n - (right - left + 1)),
    }


# ---------------------------------------------------------------------------
# 3. DTW (Dynamic Time Warping) ile Referans Kıyaslama
# ---------------------------------------------------------------------------

def compute_dtw(seq_a: np.ndarray, seq_b: np.ndarray) -> dict[str, Any]:
    """
    İki farklı hızdaki hareket serisini zaman ekseninde hizalayarak DTW mesafesini hesaplar.
    """
    a = np.asarray(seq_a, dtype=float).reshape(-1, 1)
    b = np.asarray(seq_b, dtype=float).reshape(-1, 1)
    n, m = len(a), len(b)

    cost = cdist(a, b, metric="cityblock")
    dp = np.full((n + 1, m + 1), np.inf, dtype=float)
    dp[0, 0] = 0.0

    for i in range(1, n + 1):
        for j in range(1, m + 1):
            dp[i, j] = cost[i - 1, j - 1] + min(dp[i - 1, j], dp[i, j - 1], dp[i - 1, j - 1])

    # Geri izleme (backtracking)
    i, j = n, m
    path: list[tuple[int, int]] = []
    while i > 0 and j > 0:
        path.append((i - 1, j - 1))
        steps = (dp[i - 1, j - 1], dp[i - 1, j], dp[i, j - 1])
        choice = int(np.argmin(steps))
        if choice == 0:
            i -= 1
            j -= 1
        elif choice == 1:
            i -= 1
        else:
            j -= 1
    path.reverse()

    norm_distance = float(dp[n, m] / max(len(path), 1))
    return {
        "total_cost": round(float(dp[n, m]), 2),
        "normalized_distance": round(norm_distance, 2),
        "path_length": len(path),
        "path": path,
    }


# ---------------------------------------------------------------------------
# 4. Kişiselleştirilmiş scikit-learn Modeli & SHAP Mantığıyla Açıklanabilirlik
# ---------------------------------------------------------------------------

FEATURE_LABELS_TR = {
    "angle_deviation": "Eklem açısı sapması",
    "dtw_shape_error": "Referans eğri uyumsuzluğu (DTW)",
    "timing_offset": "Zamanlama / bırakış kayması",
    "velocity_drop": "Hareket sonu hız düşüşü",
    "shoulder_sway": "Omuz kayması",
    "torso_drift": "Gövde dengesizliği",
}


def _train_personalized_shap_model(
    sport: str,
    historical_reports: list[dict[str, Any]],
) -> tuple[Ridge, np.ndarray]:
    """
    Sporcunun geçmiş kayıtları yeterliyse kişiselleştirilmiş scikit-learn Ridge modeli kurar;
    değilse branşa kalibre edilmiş biyomekanik temel modelle birleştirir.
    """
    feature_names = list(FEATURE_LABELS_TR.keys())
    rng = np.random.default_rng(42)

    # Branş bazlı kalibrasyon ağırlıkları (ideal x=0 için skor ~100)
    if sport in ("basketball", "tennis", "dart"):
        true_weights = np.array([-0.85, -0.75, -0.45, -0.40, -0.60, -0.35])
    elif sport == "plank":
        true_weights = np.array([-1.20, -0.60, -0.10, -0.15, -0.45, -1.10])
    else:
        true_weights = np.array([-0.90, -0.70, -0.35, -0.35, -0.40, -0.75])

    # Kalibre sentetik veri seti (prior)
    n_prior = 80
    x_prior = rng.uniform(0.0, 35.0, size=(n_prior, len(feature_names)))
    y_prior = np.clip(100.0 + x_prior @ true_weights + rng.normal(0.0, 1.2, size=n_prior), 5.0, 100.0)

    # Sporcunun geçmiş raporları varsa kişiselleştirilmiş veriyi yüksek ağırlıkla dahil et
    x_list = [x_prior]
    y_list = [y_prior]
    sample_weights = [np.ones(n_prior, dtype=float)]

    valid_hist = [
        r for r in historical_reports
        if isinstance(r.get("feature_metrics"), dict)
        and all(k in r["feature_metrics"] for k in feature_names)
    ]
    if len(valid_hist) >= 3:
        x_hist = np.array(
            [[float(r["feature_metrics"][k]) for k in feature_names] for r in valid_hist],
            dtype=float,
        )
        y_hist = np.array([float(r["alignment_score"]) for r in valid_hist], dtype=float)
        x_list.append(x_hist)
        y_list.append(y_hist)
        # Sporcunun kendi verisine 4x ağırlık ver (kişiselleştirme)
        sample_weights.append(np.full(len(valid_hist), 4.0, dtype=float))

    x_train = np.vstack(x_list)
    y_train = np.concatenate(y_list)
    w_train = np.concatenate(sample_weights)

    model = Ridge(alpha=5.0, positive=False)
    model.fit(x_train, y_train, sample_weight=w_train)

    # Hatalar puanı düşürücü yönde kalmalı (negatif etki garantisi)
    coefs = np.minimum(model.coef_, -0.08)
    return model, coefs


def compute_shap_contributions(
    feature_metrics: dict[str, float],
    model_coefs: np.ndarray,
) -> list[dict[str, Any]]:
    """
    Doğrusal SHAP mantığı: phi_i = w_i * (x_i - x_ref_i), burada x_ref_i = 0 (ideal form).
    Puan düşüşüne katkıları yüzdesel olarak (toplam %100) sıralar.
    """
    keys = list(FEATURE_LABELS_TR.keys())
    values = np.array([max(0.0, float(feature_metrics[k])) for k in keys], dtype=float)

    # SHAP etki puanları (negatif = puan kaybı)
    impacts = np.abs(model_coefs) * values
    total_impact = float(np.sum(impacts))

    contributions: list[dict[str, Any]] = []
    if total_impact < 1e-6:
        # Mükemmele çok yakın hareket
        for idx, k in enumerate(keys):
            contributions.append({
                "feature": k,
                "label_tr": FEATURE_LABELS_TR[k],
                "percentage": 0.0,
                "impact_points": 0.0,
                "observed_value": round(float(values[idx]), 2),
                "reference_value": 0.0,
            })
        return contributions

    raw_pcts = (impacts / total_impact) * 100.0
    rounded_pcts = np.round(raw_pcts, 1)
    # Yuvarlama farkını en büyük etkene ekleyip toplamı tam 100.0 yap
    diff = round(100.0 - float(np.sum(rounded_pcts)), 1)
    max_idx = int(np.argmax(impacts))
    rounded_pcts[max_idx] = round(float(rounded_pcts[max_idx]) + diff, 1)

    for idx, k in enumerate(keys):
        contributions.append({
            "feature": k,
            "label_tr": FEATURE_LABELS_TR[k],
            "percentage": float(rounded_pcts[idx]),
            "impact_points": round(float(impacts[idx]), 2),
            "observed_value": round(float(values[idx]), 2),
            "reference_value": 0.0,
        })

    contributions.sort(key=lambda item: item["percentage"], reverse=True)
    return contributions


# ---------------------------------------------------------------------------
# 5. Sade Türkçe Koçluk Cümleleri
# ---------------------------------------------------------------------------

def _build_coaching_feedback(
    spec: SportSpec,
    alignment_score: float,
    breakdown_risk: float,
    key_angle: float,
    shap_list: list[dict[str, Any]],
) -> tuple[str, list[str]]:
    noun = spec.action_noun_tr
    top_reason = shap_list[0] if shap_list else None
    second_reason = shap_list[1] if len(shap_list) > 1 else None

    tips: list[str] = []

    if alignment_score >= 85.0 and breakdown_risk < 20.0:
        summary = (
            f"Harika {noun}! Referans forma %{alignment_score:.0f} uyum sağladınız ve "
            f"baskı altında çözülme riskiniz düşük (%{breakdown_risk:.0f})."
        )
        tips.append(f"{spec.name_tr} için {spec.triplet_label.lower()} açınız ({key_angle:.0f}°) ideal bantta.")
        tips.append("Mevcut ritmi koruyarak bu formu kişisel referans imzanız olarak sabitleyin.")
        return summary, tips

    # Hatanın yüzdelik sebebiyle açıklaması
    if top_reason and top_reason["percentage"] > 0:
        summary = (
            f"Bu {noun} puanındaki düşüşün %{top_reason['percentage']:.0f}'i "
            f"{top_reason['label_tr'].lower()} kaynaklıdır "
            f"(Uyum Skoru: {alignment_score:.0f}/100, Çözülme Riski: %{breakdown_risk:.0f})."
        )
    else:
        summary = (
            f"{spec.name_tr} analizinde Uyum Skoru {alignment_score:.0f}/100, "
            f"Çözülme Riski %{breakdown_risk:.0f} olarak ölçüldü."
        )

    # Branş bazlı ve en büyük SHAP nedenine özel sade öneriler
    if key_angle < spec.min_angle:
        tips.append(
            f"Ölçülen açı ({key_angle:.0f}°) hedef aralığın ({spec.min_angle:.0f}°–{spec.max_angle:.0f}°) altında kaldı; "
            f"bir sonraki {noun} denemesinde eklemi biraz daha açın."
        )
    elif key_angle > spec.max_angle and spec.expected_direction != "up":
        tips.append(
            f"Ölçülen açı ({key_angle:.0f}°) hedef aralığın ({spec.min_angle:.0f}°–{spec.max_angle:.0f}°) üzerinde kaldı; "
            f"bir sonraki {noun} denemesinde hareket derinliğini biraz artırın."
        )

    action_advice_map = {
        "shoulder_sway": f"Bir sonraki {noun} sırasında omzunuzu yatay eksende sabit tutmaya odaklanın.",
        "torso_drift": f"Gövde hizanızı bozmadan merkez bölgeyi sıkı tutarak {noun} yapın.",
        "timing_offset": f"Hareketi aceleye getirmeyin; {noun} ritmini ve tepe anındaki bırakış zamanlamasını dengeleyin.",
        "velocity_drop": f"{noun} sonunda kol hızını düşürmeden akıcı biçimde bitirişi tamamlayın.",
        "dtw_shape_error": f"Hareket eğrinizi yeşil referans koridoruna yaklaştırmak için geçişleri daha akıcı yapın.",
        "angle_deviation": f"{spec.triplet_label} açısını {spec.ideal_angle:.0f}° civarında sabitlemeye çalışın.",
    }

    if top_reason and top_reason["percentage"] >= 15.0:
        adv = action_advice_map.get(top_reason["feature"])
        if adv:
            tips.append(adv)
    if second_reason and second_reason["percentage"] >= 15.0:
        adv2 = action_advice_map.get(second_reason["feature"])
        if adv2 and adv2 not in tips:
            tips.append(adv2)

    if not tips:
        tips.append(f"Bir sonraki {noun} denemesinde omuz ve bilek hattını dengeli tutun.")

    return summary, tips


# ---------------------------------------------------------------------------
# 6. Ana Analiz Boru Hattı
# ---------------------------------------------------------------------------

def run_biomechanical_analysis(
    request: AnalysisRequest,
    personal_reference_curve: list[float] | None = None,
    historical_reports: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    spec = SPORTS[request.sport]
    frames = request.frames
    side_used, active_joints = _choose_side(frames, spec, request.side)
    shoulder_idx = 12 if side_used == "right" else 11
    hip_idx = 24 if side_used == "right" else 23
    wrist_idx = active_joints[2]

    timestamps_ms = np.array([f.timestamp_ms for f in frames], dtype=float)
    timestamps_s = (timestamps_ms - timestamps_ms[0]) / 1000.0

    raw_angles = np.array(
        [
            _calc_angle_2d(
                (f.landmarks[active_joints[0]].x, f.landmarks[active_joints[0]].y),
                (f.landmarks[active_joints[1]].x, f.landmarks[active_joints[1]].y),
                (f.landmarks[active_joints[2]].x, f.landmarks[active_joints[2]].y),
            )
            for f in frames
        ],
        dtype=float,
    )

    wrist_xy = np.array([[f.landmarks[wrist_idx].x, f.landmarks[wrist_idx].y] for f in frames], dtype=float)
    shoulder_xy = np.array([[f.landmarks[shoulder_idx].x, f.landmarks[shoulder_idx].y] for f in frames], dtype=float)
    hip_xy = np.array([[f.landmarks[hip_idx].x, f.landmarks[hip_idx].y] for f in frames], dtype=float)

    # 1. Üç filtreyi uygula ve karşılaştır; ana sinyal olarak Tek Euro Filtresi
    filt_res = compare_filters(raw_angles, timestamps_s)
    smooth_angles = filt_res["one_euro_series"]

    # 2. Otomatik atış / hareket anı tespiti
    window = detect_action_window(smooth_angles, wrist_xy, timestamps_ms, spec)
    s_i, p_i, e_i = window["start_frame"], window["peak_frame"], window["end_frame"]

    action_angles = smooth_angles[s_i : e_i + 1]
    action_ts = timestamps_s[s_i : e_i + 1]

    # 3. Referans eğri seçimi (Kişisel veya Standart)
    if request.use_personal_reference and personal_reference_curve and len(personal_reference_curve) >= 10:
        ref_type = "personal"
        ref_curve = np.array(personal_reference_curve, dtype=float)
    else:
        ref_type = "standard"
        ref_curve = np.array(spec.ideal_curve, dtype=float)

    # Ölçülen aktif pencereyi 40 noktaya örnekle ve DTW uygula
    target_len = len(ref_curve)
    x_act = np.linspace(0.0, 1.0, len(action_angles))
    x_ref = np.linspace(0.0, 1.0, target_len)
    measured_resampled = np.interp(x_ref, x_act, action_angles)

    dtw_res = compute_dtw(measured_resampled, ref_curve)
    dtw_dist = float(dtw_res["normalized_distance"])

    # 4. Kinematik özellik çıkarımı
    if spec.expected_direction == "down":
        key_angle = float(np.min(action_angles))
        ref_key_angle = float(np.min(ref_curve))
    elif spec.expected_direction == "hold":
        key_angle = float(np.mean(action_angles))
        ref_key_angle = float(np.mean(ref_curve))
    else:
        # Teknik atışlarda hazırlık veya temas açısı
        if spec.key == "tennis":
            key_angle = float(np.max(action_angles))
            ref_key_angle = float(np.max(ref_curve))
        else:
            # Basketbol/dart: başlangıç-hazırlık fazı açısı ideal aralıkla kıyaslanır
            prep_slice = action_angles[: max(3, len(action_angles) // 3)]
            key_angle = float(np.median(prep_slice))
            ref_key_angle = spec.ideal_angle

    # Hedef bant içindeyse sapma 0, dışındaysa bant sınırından veya idealden fark
    if spec.min_angle <= key_angle <= spec.max_angle:
        angle_dev = abs(key_angle - spec.ideal_angle) * 0.35
    else:
        angle_dev = min(abs(key_angle - spec.min_angle), abs(key_angle - spec.max_angle)) + 4.0

    # Zamanlama kayması (%)
    if spec.expected_direction == "down":
        meas_peak_pos = float(np.argmin(measured_resampled)) / max(target_len - 1, 1)
        ref_peak_pos = float(np.argmin(ref_curve)) / max(target_len - 1, 1)
    elif spec.expected_direction == "up":
        meas_peak_pos = float(np.argmax(measured_resampled)) / max(target_len - 1, 1)
        ref_peak_pos = float(np.argmax(ref_curve)) / max(target_len - 1, 1)
    else:
        meas_peak_pos = 0.5
        ref_peak_pos = 0.5
    timing_offset = abs(meas_peak_pos - ref_peak_pos) * 60.0  # 0..30 ölçeği

    # Hız düşüşü (%)
    if len(action_angles) >= 6 and spec.expected_direction != "hold":
        ang_vel_win = np.abs(np.gradient(action_angles, np.maximum(action_ts, 0.0) + np.linspace(0, 1e-4, len(action_ts))))
        mid = len(ang_vel_win) // 2
        first_peak_v = float(np.max(ang_vel_win[: max(2, mid)]))
        late_v = float(np.mean(ang_vel_win[mid:]))
        velocity_drop = max(0.0, min(35.0, (1.0 - late_v / max(first_peak_v, 1e-3)) * 22.0))
    else:
        velocity_drop = float(np.std(action_angles)) * 0.8

    # Omuz ve gövde stabilitesi (gövde boyuna normalize edilmiş salınım)
    torso_lengths = np.sqrt(np.sum((shoulder_xy - hip_xy) ** 2, axis=1))
    mean_torso = max(float(np.mean(torso_lengths)), 0.15)
    sh_win = shoulder_xy[s_i : e_i + 1]
    hip_win = hip_xy[s_i : e_i + 1]
    shoulder_sway = min(35.0, float(np.std(sh_win[:, 0]) / mean_torso) * 180.0)
    torso_tilt = np.degrees(np.arctan2(np.abs(sh_win[:, 0] - hip_win[:, 0]), np.maximum(np.abs(sh_win[:, 1] - hip_win[:, 1]), 1e-3)))
    torso_drift = min(35.0, float(np.std(torso_tilt)) * 1.4)

    feature_metrics = {
        "angle_deviation": round(angle_dev, 2),
        "dtw_shape_error": round(min(40.0, dtw_dist), 2),
        "timing_offset": round(timing_offset, 2),
        "velocity_drop": round(velocity_drop, 2),
        "shoulder_sway": round(shoulder_sway, 2),
        "torso_drift": round(torso_drift, 2),
    }

    # 5. Uyum Skoru (0-100) ve Çözülme Riski (%)
    raw_penalty = (
        angle_dev * 1.15
        + min(30.0, dtw_dist) * 0.95
        + timing_offset * 0.45
        + shoulder_sway * 0.55
        + torso_drift * 0.45
    )
    alignment_score = round(max(5.0, min(100.0, 100.0 - raw_penalty)), 1)

    jitter_score = float(_jerk_energy(raw_angles[s_i : e_i + 1] - smooth_angles[s_i : e_i + 1]))
    risk_raw = (
        shoulder_sway * 1.35
        + torso_drift * 1.25
        + velocity_drop * 0.95
        + timing_offset * 0.65
        + min(15.0, math.sqrt(max(jitter_score, 0.0)) * 0.8)
        + max(0.0, (80.0 - alignment_score) * 0.45)
    )
    breakdown_risk = round(max(2.0, min(98.0, risk_raw)), 1)

    # Smart Score (0-1000)
    stability = max(0.0, min(100.0, 100.0 - float(np.std(action_angles)) * 0.9))
    in_band_ratio = float(np.mean((action_angles >= spec.min_angle) & (action_angles <= spec.max_angle))) * 100.0
    smart_score = int(round(max(50.0, min(1000.0, (alignment_score * 0.60 + stability * 0.25 + in_band_ratio * 0.15) * 10.0))))

    # 6. Kişiselleştirilmiş Öğrenme Modeli + SHAP Yüzdelik Sebepler
    _, model_coefs = _train_personalized_shap_model(spec.key, historical_reports or [])
    shap_contributions = compute_shap_contributions(feature_metrics, model_coefs)

    # 7. Sade Türkçe Koçluk Özeti
    coaching_summary, coaching_tips = _build_coaching_feedback(
        spec=spec,
        alignment_score=alignment_score,
        breakdown_risk=breakdown_risk,
        key_angle=key_angle,
        shap_list=shap_contributions,
    )

    corridor_tol = 10.0 if spec.expected_direction != "hold" else 5.0
    series_data = {
        "timestamps_ms": [round(float(t), 1) for t in timestamps_ms],
        "raw_angles": [round(float(v), 2) for v in raw_angles],
        "one_euro_angles": [round(float(v), 2) for v in filt_res["one_euro_series"]],
        "butterworth_angles": [round(float(v), 2) for v in filt_res["butterworth_series"]],
        "moving_avg_angles": [round(float(v), 2) for v in filt_res["moving_avg_series"]],
        "measured_aligned": [round(float(v), 2) for v in measured_resampled],
        "reference_curve": [round(float(v), 2) for v in ref_curve],
        "corridor_low": [round(float(v - corridor_tol), 2) for v in ref_curve],
        "corridor_high": [round(float(v + corridor_tol), 2) for v in ref_curve],
    }

    return {
        "side_used": side_used,
        "reference_type": ref_type,
        "alignment_score": alignment_score,
        "breakdown_risk": breakdown_risk,
        "smart_score": smart_score,
        "dtw_distance": round(dtw_dist, 2),
        "peak_angle": round(key_angle, 2),
        "min_angle": round(float(np.min(action_angles)), 2),
        "max_angle": round(float(np.max(action_angles)), 2),
        "frame_count": len(frames),
        "duration_ms": round(float(timestamps_ms[-1] - timestamps_ms[0]), 1),
        "release_window": window,
        "filter_comparison": {
            "selected_filter": filt_res["selected_filter"],
            "selected_reason": filt_res["selected_reason"],
            "metrics": filt_res["comparison"],
        },
        "feature_metrics": feature_metrics,
        "shap_contributions": shap_contributions,
        "coaching_summary": coaching_summary,
        "coaching_tips": coaching_tips,
        "series_data": series_data,
        "measured_resampled": [round(float(v), 2) for v in measured_resampled],
    }
