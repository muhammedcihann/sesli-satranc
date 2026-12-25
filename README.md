# Sesli Satranç

Türkçe sesli komutlarla oynanan web satrancı. Bilgisayara karşı veya yerel iki kişilik oynanabilir; hamleler fareyle ya da Türkçe sesle yapılabilir.

## Kurulum ve çalıştırma

```sh
pnpm install
pnpm dev
```

Vite adresini açın (varsayılan: `http://localhost:5173`). Projeyi `index.html` dosyasına çift tıklayarak açmayın; Vite geliştirme sunucusu gerekir. Mikrofon için tarayıcı izni gerekir.

## Şu anki özellikler

- `chess.js` ile yasal hamle, şah, mat, pat ve beraberlik kuralları
- `react-chessboard` ile sürükle bırak tahta ve taş animasyonu
- Stockfish 19 lite WASM bilgisayar rakibi, beş zorluk seviyesi ve Web Worker
- Fareyle oynama, yeni oyun başlatma ve hamle geri alma
- Vosk WASM ile yerel Türkçe ses tanıma; oyun sırasında yasal hamlelere eşleme
- Duyulan metin, hamle adayı ve hamle listesi
- Model ve worker dosyaları uygulamayla yerelden sunulur
- `http://localhost:5173/mic-test` adresinde bağımsız mikrofon seviyesi ve ham tanıma testi

Örnek sesli hamleler: `e2 e4`, `Edirne 2 Edirne 4`, `at f3`, `vezir g4`, `vezir piyonu alır`. Komut yalnızca mevcut yasal hamlelerle eşleşirse oynanır; birden fazla adayda kullanıcıdan seçim istenir.

## Türkçe ses modeli

`@lichess-org/vosk-browser` Apache-2.0 lisanslı WASM tanıyıcıdır. `vosk-model-small-tr-0.3` modeli (Apache-2.0) `public/vosk/model.tar.gz` olarak paketlenir. Ses tanıma modeli indirmek için ilk açılışta internet gerekmez.

`/mic-test` oyun durumundan bağımsızdır. Önce burada mikrofon izni ve ham transkripsiyon kontrol edilir. Satranç grammar’ı modelin kelime haznesinde bulunan Türkçe taş adları, kare kod kelimeleri ve sayılarla sınırlıdır; model sözlüğünde `rok` ve yalın `vezir` yoktur. Grammar tanıyıcısına `[unk]` de verilir. Bu yüzden bu kelimelerin ham çıktısı değişebilir.

## Stockfish lisansı

Bilgisayar rakibinde Stockfish 19 lite single-threaded WASM kullanılır. Stockfish GPL-3.0 lisanslıdır. `pnpm dev` ve `pnpm build`, gerekli WASM ve Worker dosyalarını paketten `public/stockfish` klasörüne kopyalar; lisans metni de aynı klasöre kopyalanır. Engine, tarayıcıda ayrı bir Web Worker içinde çalışır.

## Yapı

- `src/speech`: Vosk adaptörü ve satranç grammar’ı
- `src/parser`: Türkçe hamle metnini normalize eden saf fonksiyonlar
- `src/game`: yasal hamleleri çözümleme; oyun kuralları `chess.js` tarafından sağlanır
- `src/ui`: React arayüzü ve tahta

## Komutlar

- `pnpm dev` geliştirme sunucusu
- `pnpm build` üretim derlemesi
- `pnpm test` Vitest testleri
- `pnpm preview` üretim derlemesini önizleme
