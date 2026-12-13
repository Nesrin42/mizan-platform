# MİZAN — Yapay Zekâ Tabanlı Spor Biyomekaniği ve Kinematik Analiz Platformu

**MİZAN**, bir sporcunun canlı kamera görüntüsünü veya yüklediği videoyu tarayıcıda analiz ederek eklem açılarını çıkaran, bilimsel filtrelerle titremeyi temizleyen, referans hareketlerle kıyaslayıp **Uyum Skoru (0–100)** ile **Çözülme Riski (%)** hesaplayan ve puan düşüşünün nedenlerini sade Türkçe koçluk cümleleriyle açıklayan tam yığın (full-stack) spor teknolojisi platformudur.

---

## 1. Proje Mimarisi

Uygulama üç ana katmandan oluşur:

1. **Ön Yüz (`frontend/`)** — *React 19 + TypeScript + Vite + Tailwind CSS*
   - **MediaPipe Pose Landmarker (`@mediapipe/tasks-vision`)**: Videodan veya kameradan görüntüyü sunucuya göndermeden tarayıcı içinde 33 eklem noktasını çıkarır.
   - **Canlı Form Koçu & Türkçe Sesli Yönlendirme (`Web Speech API`)**: Şınav, mekik ve plank egzersizlerinde gerçek zamanlı tekrar sayar ve form bozulduğunda Türkçe sesli uyarı verir.
   - **Three.js 3B İskelet Oynatıcı**: Sporcunun 33 noktalı iskeletini döndürülebilir, durdurulabilir ve `0.25x`–`1.5x` hızlarında yavaşlatılabilir 3 boyutlu model olarak görselleştirir.
   - **Recharts Referans Koridoru**: Ölçülen hareket eğrisini yeşil ideal referans koridoru üzerinde gösterir.

2. **Arka Yüz (`backend/`)** — *Python + FastAPI + Uvicorn*
   - **Güvenlik (`bcrypt` + `PyJWT`)**: Şifreleri tuzlanmış `bcrypt` özetiyle saklar; `JWT` ile kullanıcıya özel oturum ve sahiplik kontrolü sağlar (her antrenör yalnızca kendi sporcu ve raporlarına erişebilir).
   - **Biyomekanik Analiz Motoru (`NumPy` + `SciPy` + `scikit-learn`)**:
     - **Tek Euro Filtresi** (Butterworth ve Hareketli Ortalama karşılaştırmalı) ile titreme temizleme,
     - Otomatik atış/hareket anı tespiti,
     - **DTW (Dynamic Time Warping)** ile kişisel veya standart branş referansıyla ritim hizalı kıyaslama,
     - **Uyum Skoru (0–100)**, **Çözülme Riski (%)** ve kişiselleştirilmiş **Ridge + SHAP** mantığıyla hatanın yüzdelik sebeplerinin hesaplanması.
   - **Raporlama (`FPDF2` + CSV)**: Türkçe karakter destekli grafikli PDF raporu ve Excel uyumlu UTF-8 BOM'lu CSV dışa aktarımı.
   - **Hatalı Veri Koruması (`Pydantic`)**: Boş, çok kısa, kişisiz veya hareketsiz kayıtlarda sahte rapor üretimini engeller.

3. **Veri Deposu (`backend/mizan.db`)** — *SQLite + SQLAlchemy*
   - Kullanıcılar (`users`), ilgi alanları (`interests`), sporcu profilleri (`athletes`), kişisel referans imzaları ve analiz raporları (`analysis_reports`) saklanır.

---

## 2. Desteklenen Branş ve Egzersiz Modülleri

- **Kuvvet ve Merkez Bölge**: Şınav (`75°–95°`), Mekik (`35°–55°`), Plank (`170°–180°`)
- **Teknik ve Hedef Branşları**: Basketbol Serbest Atış (`85°–105°`), Tenis Servisi (`155°–175°`), Dart Atışı (`80°–100°`)

---

## 3. Klasör Yapısı

```text
mizan-platform/
├── backend/                     # FastAPI arka yüz ve analiz motoru
│   ├── app/
│   │   ├── main.py              # API uç noktaları ve CORS
│   │   ├── analysis_engine.py   # Tek Euro Filtresi, DTW, scikit-learn & SHAP
│   │   ├── reports_export.py    # FPDF2 Türkçe PDF ve CSV üretimi
│   │   ├── models.py            # SQLAlchemy veritabanı tabloları
│   │   ├── schemas.py           # Pydantic doğrulamaları
│   │   ├── auth.py              # bcrypt & JWT kimlik doğrulama
│   │   └── sports_config.py     # Branş referansları ve açı eşikleri
│   ├── tests/                   # Pytest doğrulama ve uçtan uca testler
│   └── requirements.txt
├── frontend/                    # React + TypeScript + Vite ön yüz
│   ├── src/
│   │   ├── pages/               # Landing, Giriş/Kayıt, İlgi Alanı, Canlı Analiz, Raporlar, Ayarlar
│   │   ├── components/          # Three.js 3B İskelet, Recharts Koridor, Sonuç Kartı
│   │   └── lib/                 # FastAPI istemcisi, MediaPipe açı/tekrar motoru, Sesli Koç
│   └── package.json
├── .gitignore
├── MIZAN_Teknolojiler_Sade_Anlatim.pdf
└── README.md
```

---

## 4. Kurulum ve Çalıştırma (İki Terminalde Adım Adım)

Projeyi çalıştırmak için bilgisayarınızda **Python 3.11+** (önerilen: 3.12) ve **Node.js 20+** kurulu olmalıdır.

### 1. Terminal — Arka Yüz (Backend / FastAPI)

```powershell
cd backend

# Sanal ortam oluştur (Windows PowerShell)
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Gerekli paketleri kur
pip install -r requirements.txt

# (İsteğe bağlı) Otomatik testleri çalıştır
pytest tests -v

# Uvicorn sunucusunu başlat
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Arka yüz çalıştıktan sonra etkileşimli API dokümantasyonunu tarayıcıdan inceleyebilirsiniz:
- Swagger UI: `http://127.0.0.1:8000/docs`
- Sağlık Kontrolü: `http://127.0.0.1:8000/api/health`

### 2. Terminal — Ön Yüz (Frontend / Vite + React)

Yeni bir terminal açın:

```powershell
cd frontend

# Bağımlılıkları kur
npm install

# Geliştirme sunucusunu başlat
npm run dev
```

Tarayıcıda **`http://127.0.0.1:5173`** adresini açarak MİZAN platformunu kullanmaya başlayabilirsiniz.
*(Üretim derlemesi almak için `npm run build` komutunu çalıştırabilirsiniz.)*
