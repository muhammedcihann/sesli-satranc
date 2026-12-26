# Sesli Satranç

Türkçe sesli komutlarla oynanan web satrancı. Bilgisayara karşı veya yerel iki kişilik oynanabilir; hamleler fareyle ya da Türkçe sesle yapılabilir.

## Kurulum ve çalıştırma

Node.js 20 veya üstü ve pnpm gerekir.

```sh
pnpm install
cp .env.example .env
pnpm dev
```

Yerel uygulama `http://127.0.0.1:5174` adresinde açılır. Geliştirme komutu hem Vite’ı hem de Node API sunucusunu başlatır. Vite, `/api` isteklerini Node sunucusuna yönlendirir. Mikrofon için tarayıcı izni gerekir.

## Maç sonu analizi ve Gemini API

Oyun bittikten sonra kullanıcı **Maçı analiz et** düğmesine basarsa Stockfish her konumu tarayıcıda inceler. Hamleler, motorun önerdiği hamleler ve değerlendirme değişimleri, açıklama üretmesi için backend üzerinden Gemini’ye gönderilir. Sonuç aynı tahtada, kullanıcı **Önceki/Sonraki** düğmelerine bastıkça gösterilir. Oyunlar sunucuda saklanmaz ve analiz verisi kullanıcı düğmeye basmadan gönderilmez.

Ücretsiz Gemini API anahtarı Google AI Studio’dan oluşturulup yalnızca yerel `.env` dosyasına kaydedilmelidir:

```dotenv
GEMINI_API_KEY=anahtarini_buraya_yaz
GEMINI_MODEL=gemini-3.5-flash-lite
```

API anahtarını sohbete, GitHub’a veya `VITE_` ile başlayan bir değişkene koymayın. `.env` Git tarafından yok sayılır. Ücretsiz katmanda kota ve model erişimi hesaba/projeye göre değişebilir; Google, ücretsiz katman isteklerini ürünlerini geliştirmek için kullanabileceğini belirtiyor. Ücretsiz kota kapalıysa ücretli billing açmadan analiz kullanılamaz.

API, `server/index.mjs` içinde doğrulama, istek boyutu sınırı, kaynak kontrolü ve IP başına kısa süreli hız sınırı uygular. Gemini anahtarı sadece sunucudan kullanılır.

## Canlı dağıtım

Frontend ve API aynı Node sunucusundan sunulabilir. Dağıtım platformunda Node.js 20+, `pnpm install --frozen-lockfile`, `pnpm build` ve başlangıç komutu olarak `pnpm start` kullanın. Sunucu `PORT` değerini platformdan alır ve `HOST=0.0.0.0` üzerinde dinler. Platform ortam değişkenlerine şunları ekleyin:

```dotenv
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3.5-flash-lite
APP_ORIGINS=https://uygulamanin-alani.example
```

`APP_ORIGINS` içine yalnızca uygulamanın gerçek HTTPS alan adını yazın. Reverse proxy kullanılıyorsa `/api/*` istekleri Node sunucusuna, diğer istekler de aynı sunucuya ulaşmalıdır. API anahtarını GitHub deposuna eklemeyin. Bu sürüm oyunları veya kullanıcı hesaplarını saklamaz; hız sınırı tek Node sürecinin belleğinde tutulur.

## Şu anki özellikler

- `chess.js` ile yasal hamle, şah, mat, pat ve beraberlik kuralları
- `react-chessboard` ile sürükle bırak tahta ve taş animasyonu
- Stockfish 19 lite WASM bilgisayar rakibi, beş zorluk seviyesi ve Web Worker
- Fareyle oynama, yeni oyun başlatma ve hamle geri alma
- Taş seçilince veya taş adı sesle söylenince yasal hedefleri noktalarla gösterme
- Vosk WASM ile yerel Türkçe ses tanıma; oyun sırasında yasal hamlelere eşleme
- Duyulan metin, hamle adayı ve hamle listesi
- İsteğe bağlı Gemini destekli, tahtada adım adım maç analizi
- Model ve worker dosyaları uygulamayla yerelden sunulur
- `http://127.0.0.1:5174/mic-test` adresinde bağımsız mikrofon seviyesi ve ham tanıma testi

Örnek sesli hamleler: `e2 e4`, `Edirne 2 Edirne 4`, `at f3`, `vezir g4`, `vezir piyonu alır`. Komut yalnızca mevcut yasal hamlelerle eşleşirse oynanır; birden fazla adayda kullanıcıdan seçim istenir.

## Türkçe ses modeli

`@lichess-org/vosk-browser` Apache-2.0 lisanslı WASM tanıyıcıdır. `vosk-model-small-tr-0.3` modeli (Apache-2.0) `public/vosk/model.tar.gz` olarak paketlenir. Ses tanıma modeli indirmek için ilk açılışta internet gerekmez.

`/mic-test` oyun durumundan bağımsızdır. Önce burada mikrofon izni ve ham transkripsiyon kontrol edilir. Satranç grammar’ı modelin kelime haznesinde bulunan Türkçe taş adları, kare kod kelimeleri ve sayılarla sınırlıdır; model sözlüğünde `rok` ve yalın `vezir` yoktur. Grammar tanıyıcısına `[unk]` de verilir. Bu yüzden bu kelimelerin ham çıktısı değişebilir.

## Stockfish lisansı

Bilgisayar rakibinde ve maç analizinde Stockfish 19 lite single-threaded WASM kullanılır. Stockfish GPL-3.0 lisanslıdır. `pnpm dev` ve `pnpm build`, gerekli WASM ve Worker dosyalarını paketten `public/stockfish` klasörüne kopyalar; lisans metni de aynı klasöre kopyalanır. Engine, tarayıcıda ayrı bir Web Worker içinde çalışır.

## Yapı

- `src/speech`: Vosk adaptörü ve satranç grammar’ı
- `src/parser`: Türkçe hamle metnini normalize eden saf fonksiyonlar
- `src/game`: yasal hamleleri çözümleme; oyun kuralları `chess.js` tarafından sağlanır
- `src/engine`: Stockfish rakip ve konum değerlendirmesi
- `src/analysis`: backend API istemcisi ve analiz türleri
- `src/ui`: React arayüzü, tahta ve analiz görünümü
- `server`: Gemini bağlantısı ve Node HTTP API

## Komutlar

- `pnpm dev` frontend ve API geliştirme sunucuları
- `pnpm build` TypeScript kontrolü ve üretim derlemesi
- `pnpm start` üretimde statik frontend ve API sunucusu
- `pnpm test` Vitest testleri
- `pnpm preview` Vite üretim derlemesini önizleme
