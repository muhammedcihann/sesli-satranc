function providerError(message, status) {
  return Object.assign(new Error(message), { status });
}

export async function generateMoveCommentary(steps, finalFen, { apiKey, model }) {
  if (!apiKey) throw providerError('Gemini API anahtarı sunucuya eklenmemiş.', 503);
  const teachingSteps = steps.map(({ ply, fullMove, color, playedSan, bestMoveSan, lossCp, classification, principalVariationSan }) => ({
    ply,
    move: `${fullMove}${color === 'w' ? '.' : '...'} ${playedSan}`,
    bestMove: bestMoveSan,
    evalLossPawns: Number((lossCp / 100).toFixed(1)),
    classification,
    engineLine: principalVariationSan,
  }));
  const prompt = [
    'Sen Türkçe konuşan, sakin ve teşvik edici bir satranç öğretmenisin.',
    'Yalnızca verilen Stockfish bulgularını açıkla. Hamleleri veya taktikleri uydurma; değerlendirme verisi ile çelişme.',
    'Her ply için kısa bir başlık ve 1-3 cümlelik açıklama yaz. Oyuncuyu suçlama veya küçümseme.',
    'best sınıfında kısa olumlu açıklama; good sınıfında gerekirse daha iyi seçeneği nedenini uydurmadan belirt; inaccuracy, mistake ve blunder sınıflarında verilen engineLine üzerinden somut tehdidi anlat.',
    'Mate veya şah mat sonu varsa, yalnızca hamlelerden kesin olarak çıkarılabilen kaçışsızlığı açıkla.',
    'Türkçe taş adları kullan. Oyuncunun hamlesini SAN ile yazıldığı gibi koru.',
    `Son konum FEN: ${finalFen}`,
    'Hamle bulguları:', JSON.stringify(teachingSteps),
  ].join('\n');

  let response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'ARRAY',
            items: { type: 'OBJECT', properties: {
              ply: { type: 'INTEGER' }, title: { type: 'STRING' }, explanation: { type: 'STRING' },
            }, required: ['ply', 'title', 'explanation'] },
          },
          temperature: 0.2,
        },
      }),
      signal: AbortSignal.timeout(35_000),
    });
  } catch {
    throw providerError('Gemini servisine şu an ulaşılamıyor. Birazdan tekrar deneyin.', 502);
  }
  if (!response.ok) {
    if (response.status === 429) throw providerError('Gemini ücretsiz kullanım kotası dolmuş. Kota yenilenince yeniden deneyin.', 429);
    if (response.status === 401 || response.status === 403) throw providerError('Gemini API anahtarı geçersiz veya bu model için yetkili değil.', 503);
    throw providerError('Gemini analizi tamamlayamadı. Birazdan tekrar deneyin.', 502);
  }

  let result;
  try { result = await response.json(); }
  catch { throw providerError('Gemini yanıtı okunamadı.', 502); }
  const text = result?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('');
  let comments;
  try { comments = JSON.parse(text); }
  catch { throw providerError('Gemini açıklaması beklenen biçimde gelmedi.', 502); }
  if (!Array.isArray(comments)) throw providerError('Gemini açıklaması beklenen biçimde gelmedi.', 502);
  const byPly = new Map(comments.map((comment) => [comment.ply, comment]));
  return steps.map((step) => {
    const comment = byPly.get(step.ply);
    return {
      ...step,
      title: typeof comment?.title === 'string' ? comment.title.slice(0, 90) : 'Hamle değerlendirmesi',
      explanation: typeof comment?.explanation === 'string' ? comment.explanation.slice(0, 700) : 'Bu hamleyi motorun önerisiyle karşılaştır.',
    };
  });
}
