# Sesli Satranç

Sesli Satranç, Türkçe konuşarak ya da taşları sürükleyerek oynayabileceğin bir satranç oyunu. Tek başına bilgisayara karşı veya aynı ekranda iki kişi oynanır. Oyun bitince istersen hamlelerini birlikte gözden geçirirsin.

## Başlat

Bilgisayarında Node.js 20+ ve pnpm kurulu olsun. Proje klasöründe:

```sh
pnpm install
pnpm dev
```

Oyunu `http://127.0.0.1:5174` adresinde aç. Mikrofonla oynamak için tarayıcı izin istediğinde onay ver. Mikrofonsuz da fareyle oynayabilirsin.

## Nasıl oynanır?

- Taşı sürükle ya da mikrofonu açıp “e iki e dört”, “at f3” veya “kısa rok” de.
- Bir taş seçince yapabileceği yasal hamleler tahtada görünür.
- Rakip menüsünden bilgisayarı veya iki kişilik oyunu seç; istersen zorluğu değiştir.
- Oyun bittikten sonra **Maçı analiz et** düğmesine bas. Hamlelerin ve daha iyi seçenekler aynı tahta üzerinde sırayla gösterilir.

Ses tanıma Vosk ile tarayıcıda çalışır. Maç analizi için bilgisayarındaki Stockfish pozisyonları inceler, Gemini de hamleleri Türkçe açıklar. Analiz isteyene kadar oyun Gemini’ye gönderilmez; anahtar yalnızca sunucuda tutulur.

## Maç analizi anahtarı

Analizi kullanmak için Google AI Studio’dan bir Gemini API anahtarı al. `.env.example` dosyasını `.env` olarak kopyalayıp anahtarı ekle:

```dotenv
GEMINI_API_KEY=buraya_anahtarini_yaz
GEMINI_MODEL=gemini-3.5-flash-lite
```

Sonra `pnpm dev` komutunu yeniden çalıştır. `.env` GitHub’a gönderilmez. Ücretsiz kullanım kotası Google hesabına göre değişebilir.

## Komutlar

| Komut | Ne yapar? |
| --- | --- |
| `pnpm dev` | Oyunu ve yerel API’yi başlatır |
| `pnpm build` | Uygulamayı derler |
| `pnpm start` | Derlenmiş uygulamayı ve API’yi çalıştırır |
| `pnpm test` | Testleri çalıştırır |
| `pnpm preview` | Derlenmiş arayüzü önizler |

Canlı sunucuda `pnpm build` ardından `pnpm start` çalıştır. `GEMINI_API_KEY` ve uygulamanın adresini içeren `APP_ORIGINS` değerlerini sunucunun ortam değişkenlerine ekle. `PORT` değerini barındırma hizmeti sağlar.

## Lisans notu

Bilgisayar rakibi ve maç değerlendirmesi Stockfish kullanır. Stockfish GPL-3.0 lisanslıdır; dağıtım paketinde lisans dosyası da bulunur.
