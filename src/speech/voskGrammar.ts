const pieces = ['şah', 'veziri', 'kale', 'fil', 'at', 'atı', 'piyon', 'piyonu'];
const letters = ['be', 'de', 'e', 'fe', 'he'];
const codeWords = ['ankara', 'bursa', 'ceyhan', 'denizli', 'edirne', 'fatsa', 'giresun', 'hatay'];
const numbers = ['bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', '1', '2', '3', '4', '5', '6', '7', '8'];
const commands = ['kısa', 'uzun', 'roket', 'geri al', 'yeni oyun', 'tekrar et', 'tahta oku', 'alır', 'al', 'şah mat', 'pat', 'sıra kimde', 'yardım'];

export const chessGrammar = [...pieces, ...letters, ...codeWords, ...numbers, ...commands, '[unk]'];
export const chessGrammarJson = JSON.stringify(chessGrammar);

