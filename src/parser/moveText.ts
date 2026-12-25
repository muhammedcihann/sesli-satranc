const letters: Record<string, string> = {
  a: 'a', ankara: 'a', be: 'b', bursa: 'b', ce: 'c', ceyhan: 'c', de: 'd', denizli: 'd',
  e: 'e', edirne: 'e', fe: 'f', fatsa: 'f', ge: 'g', giresun: 'g', he: 'h', hatay: 'h',
};
const numbers: Record<string, string> = { bir: '1', iki: '2', üç: '3', uc: '3', dört: '4', dort: '4', beş: '5', bes: '5', altı: '6', alti: '6', yedi: '7', sekiz: '8' };
const pieces: Record<string, string> = { şah: 'Şah', sah: 'Şah', vezir: 'Vezir', veziri: 'Vezir', kale: 'Kale', fil: 'Fil', at: 'At', atı: 'At', piyon: 'Piyon', piyonu: 'Piyon' };

/** Converts common Turkish spoken square notation to a readable move candidate. */
export function translateMoveText(input: string): string {
  const normalized = input.toLocaleLowerCase('tr-TR').replace(/[’']/g, ' ').replace(/[.,!?]/g, ' ').trim();
  if (!normalized) return '';
  const words = normalized.split(/\s+/).flatMap((word) => word.match(/^[a-h][1-8]$/) ? [word[0], word[1]] : [word]);
  const converted = words.map((word) => letters[word] ?? numbers[word] ?? word);
  const castle = converted.join(' ').replace(/roket/g, 'rok');
  if (/^(kısa|kisa) rok$/.test(castle)) return 'Kısa rok (O-O)';
  if (/^(uzun) rok$/.test(castle)) return 'Uzun rok (O-O-O)';
  const squareRe = /^[a-h][1-8]$/;
  const squares: string[] = [];
  for (let i = 0; i < converted.length; i++) {
    if (/^[a-h]$/.test(converted[i]) && /^[1-8]$/.test(converted[i + 1] ?? '')) squares.push(converted[i] + converted[++i]);
    else if (squareRe.test(converted[i])) squares.push(converted[i]);
  }
  if (squares.length >= 2) return `${squares[0]} → ${squares[1]}${/\balır\b|\bal$/i.test(normalized) ? ' (alır)' : ''}`;
  const piece = converted.find((word) => pieces[word] !== undefined);
  if (piece && squares.length === 1) return `${pieces[piece]} ${squares[0]}`;
  if (squares.length === 1) return squares[0];
  return converted.join(' ');
}
