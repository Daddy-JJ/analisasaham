import { BROKER_MASTER_LIST, type BrokerDefinition } from './broker-reference';

export type GlossaryCategory = 'ALL' | 'WAVE' | 'BANDAR' | 'SCREENER' | 'BROKER';

export interface GlossaryEntry {
  id: string;
  title: string;
  code?: string;
  category: Exclude<GlossaryCategory, 'ALL'>;
  categoryLabel: string;
  indexLetter: string;
  summary: string;
  terminalUsage: string;
  tags: string[];
  relatedIds: string[];
}

export interface GlossaryGroup {
  letter: string;
  entries: GlossaryEntry[];
}

export const GLOSSARY_INDEX_KEYS: readonly string[] = [
  '#',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
];

function resolveIndexLetter(label: string): string {
  const first = label.trim().charAt(0).toUpperCase();
  return /^[A-Z]$/.test(first) ? first : '#';
}

const DOMAIN_TERMS: GlossaryEntry[] = [
  {
    id: 'wave-12345',
    title: 'Elliott Wave Impuls (1-2-3-4-5)',
    code: 'EW-IMP',
    category: 'WAVE',
    categoryLabel: 'Elliott Wave',
    indexLetter: resolveIndexLetter('Elliott Wave Impuls'),
    summary:
      'Struktur 5 gelombang searah tren utama: Wave 1 inisiasi, Wave 2 koreksi dalam, Wave 3 ekspansi terkuat, Wave 4 konsolidasi sehat, dan Wave 5 klimaks.',
    terminalUsage:
      'Gunakan tab "Proyeksi Elliott Wave" atau tombol "Fase 1: Elliott Wave" untuk memetakan titik (0)-(1)-(2) aktual serta proyeksi (3)-(4)-(5).',
    tags: ['trend', 'impulse', 'wave 3', 'frost prechter'],
    relatedIds: ['invalidation-level', 'golden-ratio-618', 'wave-3-extension'],
  },
  {
    id: 'invalidation-level',
    title: 'Invalidation Level (Stop Loss Struktural)',
    code: 'INV / SL',
    category: 'WAVE',
    categoryLabel: 'Elliott Wave',
    indexLetter: resolveIndexLetter('Invalidation Level'),
    summary:
      'Batas harga mutlak tempat hitungan gelombang saat ini dinyatakan batal (misal Wave 2 menembus ke bawah titik awal Wave 0 atau Wave 4 overlap puncak Wave 1).',
    terminalUsage:
      'Terpampang di badge merah "SL" pada toolbar chart Elliott Wave dan tabel Trading Plan Fase 4 sebagai batas risiko disiplin.',
    tags: ['stop loss', 'risiko', 'hukum mutlak', 'wave 2'],
    relatedIds: ['wave-12345', 'risk-reward-ratio', 'confluence'],
  },
  {
    id: 'golden-ratio-618',
    title: 'Golden Ratio 61.8% (Fibonacci Inflection)',
    code: 'FIB 0.618',
    category: 'WAVE',
    categoryLabel: 'Elliott Wave',
    indexLetter: resolveIndexLetter('Golden Ratio 61.8%'),
    summary:
      'Rasio retracement dan ekstensi paling krusial dalam analisa Fibonacci; sering menjadi zona pantulan Wave 2 atau konfirmasi area support-resistance kuat.',
    terminalUsage:
      'Aktifkan toggle "Garis Fibonacci" di chart Elliott Wave atau jalankan "Fase 2: Fibonacci Targets" untuk melihat garis horizontal 61.8%.',
    tags: ['fibonacci', 'retracement', 'support', 'wave 2'],
    relatedIds: ['wave-12345', 'wave-3-extension', 'confluence'],
  },
  {
    id: 'wave-3-extension',
    title: 'Wave 3 Target Extension (Fib 1.618)',
    code: 'W3 1.618',
    category: 'WAVE',
    categoryLabel: 'Elliott Wave',
    indexLetter: resolveIndexLetter('Wave 3 Target Extension'),
    summary:
      'Proyeksi target gelombang impuls terpanjang yang secara statistik kerap mencapai rasio 1.618x panjang Wave 1 disertai lonjakan volume transaksi.',
    terminalUsage:
      'Ditampilkan sebagai target utama berwarna Electric Mint di header chart dan ditandai garis target putus-putus saat Garis Fibonacci aktif.',
    tags: ['target', 'ekstensi', '1.618', 'volume'],
    relatedIds: ['wave-12345', 'golden-ratio-618', 'rvol-surge'],
  },
  {
    id: 'risk-reward-ratio',
    title: 'Risk / Reward Ratio (R/R)',
    code: 'R/R',
    category: 'WAVE',
    categoryLabel: 'Elliott Wave',
    indexLetter: resolveIndexLetter('Risk / Reward Ratio'),
    summary:
      'Perbandingan jarak potensi kerugian dari harga entry ke Invalidation Level terhadap potensi profit menuju Target 1 atau Target 2 (minimal sehat >= 1:2).',
    terminalUsage:
      'Dihitung otomatis pada header chart Wave, tabel Screener MaX, serta kolom R/R dalam Trading Plan Fase 4.',
    tags: ['manajemen risiko', 'trading plan', 'tp1', 'tp2'],
    relatedIds: ['invalidation-level', 'wave-3-extension'],
  },
  {
    id: 'g-acc',
    title: 'G ACC (Akumulasi Bandar Terstruktur)',
    code: 'G ACC',
    category: 'BANDAR',
    categoryLabel: 'Bandarmology',
    indexLetter: resolveIndexLetter('G ACC'),
    summary:
      'Sinyal akumulasi terukur ketika broker institusional atau kelompok pembeli utama menyerap suplai secara konsisten dibanding distribusi ritel.',
    terminalUsage:
      'Muncul sebagai filter utama di modal Screener MaX V7.30 serta metrik "Arah Bandar" pada widget Bandarmology & Volume.',
    tags: ['akumulasi', 'smart money', 'bandarmologi', 'institusi'],
    relatedIds: ['broker-concentration', 'net-foreign-flow', 'confluence'],
  },
  {
    id: 'net-foreign-flow',
    title: 'Net Foreign Flow & Foreign Streak',
    code: 'NFF',
    category: 'BANDAR',
    categoryLabel: 'Bandarmology',
    indexLetter: resolveIndexLetter('Net Foreign Flow'),
    summary:
      'Selisih bersih nilai beli dikurangi nilai jual investor asing (Foreign Buy - Foreign Sell) beserta catatan berapa hari bursa berturut-turut arus tersebut terjadi.',
    terminalUsage:
      'Lihat kartu kedua pada widget Bandarmology ("Arus Asing") dan badge streak harian (mis. 5D BUY) untuk mengonfirmasi dukungan dana asing.',
    tags: ['asing', 'foreign buy', 'streak', 'blue chip'],
    relatedIds: ['g-acc', 'broker-AK', 'broker-ZP'],
  },
  {
    id: 'broker-concentration',
    title: 'Broker Concentration (Top 3 / Top 5)',
    code: 'CONC%',
    category: 'BANDAR',
    categoryLabel: 'Bandarmology',
    indexLetter: resolveIndexLetter('Broker Concentration'),
    summary:
      'Persentase dominasi 3 hingga 5 broker teratas terhadap total transaksi beli/jual; konsentrasi tinggi menandakan pergerakan terarah oleh sedikit pelaku besar.',
    terminalUsage:
      'Ditampilkan di kartu "Arah Bandar" (Top 3/5 %) dan bisa didalami lewat modal Broksum (OCR screenshot atau paste teks Broker Summary).',
    tags: ['top buyer', 'top seller', 'konsentrasi', 'broksum'],
    relatedIds: ['g-acc', 'bid-offer-absorption', 'broker-YP'],
  },
  {
    id: 'bid-offer-absorption',
    title: 'Bid / Offer Absorption (Orderbook)',
    code: 'OB-ABS',
    category: 'BANDAR',
    categoryLabel: 'Bandarmology',
    indexLetter: resolveIndexLetter('Bid / Offer Absorption'),
    summary:
      'Pengamatan keseimbangan antrean Total Bid vs Total Offer; penipisan Offer saat harga bertahan atau pengisian Bid tebal mengindikasikan penyerapan barang.',
    terminalUsage:
      'Buka modal Broksum -> unggah atau tempel data [ORDERBOOK] untuk membaca rasio Bid vs Offer dan Avg transaksi intraday.',
    tags: ['orderbook', 'bid', 'offer', 'intraday'],
    relatedIds: ['broker-concentration', 'rvol-surge'],
  },
  {
    id: 'confluence',
    title: 'Confluence (Multi-Scanner Overlap)',
    code: 'CONF',
    category: 'SCREENER',
    categoryLabel: 'Screener MaX',
    indexLetter: resolveIndexLetter('Confluence'),
    summary:
      'Kondisi beririsan ketika satu emiten memicu dua atau lebih metode pemindaian secara bersamaan (misalnya G ACC + Breakout + Smart Gamma atau Fibonacci + Support).',
    terminalUsage:
      'Gunakan tab filter "Confluence" di Screener MaX untuk menyaring emiten dengan konfirmasi berlapis dan probabilitas setup lebih tinggi.',
    tags: ['multi scanner', 'overlap', 'probabilitas', 'kompas 100'],
    relatedIds: ['g-acc', 'smart-gamma', 'beta-breakout', 'golden-ratio-618'],
  },
  {
    id: 'smart-gamma',
    title: 'Smart Gamma Setup',
    code: 'GAMMA',
    category: 'SCREENER',
    categoryLabel: 'Screener MaX',
    indexLetter: resolveIndexLetter('Smart Gamma'),
    summary:
      'Deteksi akselerasi momentum jangka pendek ketika ekspansi harga mulai mengungguli volatilitas rata-rata sebelumnya disertai dorongan volume.',
    terminalUsage:
      'Pilih tab "Gamma" di modal Screener MaX, lalu klik "Analisa" untuk memetakan struktur gelombang dan titik entry grid-nya.',
    tags: ['momentum', 'akselerasi', 'screener', 'swing'],
    relatedIds: ['confluence', 'beta-breakout', 'rvol-surge'],
  },
  {
    id: 'beta-breakout',
    title: 'Beta Breakout',
    code: 'BRK',
    category: 'SCREENER',
    categoryLabel: 'Screener MaX',
    indexLetter: resolveIndexLetter('Beta Breakout'),
    summary:
      'Penembusan area resistansi penting dengan dorongan kekuatan relatif (beta/momentum) lebih cepat daripada pergerakan indeks pasar.',
    terminalUsage:
      'Tersedia di tab filter "Breakout" pada Screener MaX beserta angka Buy 1, Stop Loss, Target 1, dan Target 2.',
    tags: ['breakout', 'resistance', 'kompas 100'],
    relatedIds: ['confluence', 'smart-gamma', 'rvol-surge'],
  },
  {
    id: 'rvol-surge',
    title: 'RVOL (Relative Volume vs MA20)',
    code: 'RVOL',
    category: 'SCREENER',
    categoryLabel: 'Screener MaX',
    indexLetter: resolveIndexLetter('RVOL'),
    summary:
      'Perbandingan volume hari ini terhadap rata-rata 20 hari bursa (MA20). Nilai >= 1.5x menandakan partisipasi anomali ("Volume Surge") yang memvalidasi breakout.',
    terminalUsage:
      'Dipantau di kolom RVOL Screener MaX, kartu "Vol Ratio (vs MA20)" pada Detail Emiten, dan kartu Volume widget Bandarmology.',
    tags: ['volume', 'sma20', 'surge', 'vpa'],
    relatedIds: ['wave-3-extension', 'beta-breakout', 'bid-offer-absorption'],
  },
  {
    id: '4d-vpa-check',
    title: '4-Phase Analysis Discipline',
    code: '4-PHASE',
    category: 'WAVE',
    categoryLabel: 'Elliott Wave',
    indexLetter: resolveIndexLetter('4-Phase Analysis'),
    summary:
      'Alur kerja berurutan terminal: Fase 1 (Wave & Invalidation) -> Fase 2 (Fibonacci Confluence) -> Fase 3 (Bandarmology & VPA) -> Fase 4 (Actionable Trading Plan).',
    terminalUsage:
      'Klik tombol Fase 1–4 pada Header Terminal untuk memicu analisa fokus per tahap tanpa mencampur konteks emiten lain.',
    tags: ['workflow', 'ai copilot', 'fase 1', 'fase 4'],
    relatedIds: ['wave-12345', 'invalidation-level', 'g-acc', 'risk-reward-ratio'],
  },
];

function brokerToGlossaryEntry(broker: BrokerDefinition): GlossaryEntry {
  const relatedBrokerIds: string[] = [];
  if (broker.isRetailHeavy) {
    relatedBrokerIds.push('broker-concentration');
    if (broker.code !== 'YP') relatedBrokerIds.push('broker-YP');
  } else if (broker.classification === 'FOREIGN') {
    relatedBrokerIds.push('net-foreign-flow', 'g-acc');
  } else if (broker.classification === 'BUMN') {
    relatedBrokerIds.push('g-acc', 'broker-concentration');
  } else {
    relatedBrokerIds.push('broker-concentration', 'bid-offer-absorption');
  }

  return {
    id: `broker-${broker.code}`,
    title: `${broker.code} — ${broker.name}`,
    code: broker.code,
    category: 'BROKER',
    categoryLabel:
      broker.classification === 'FOREIGN'
        ? 'Broker Asing'
        : broker.classification === 'BUMN'
          ? 'Broker BUMN'
          : 'Broker Domestik',
    indexLetter: resolveIndexLetter(broker.code),
    summary: `Klasifikasi: ${broker.classificationLabel}. Karakter dominan aliran order: ${broker.character}.`,
    terminalUsage: broker.isRetailHeavy
      ? 'Pantau apakah broker ritel dominan di sisi Net Buy saat harga turun (potensi distribusi institusi) atau ikut FOMO saat breakout.'
      : 'Cocok dipantau pada top 3 Net Buyer pada widget Bandarmology & tabel Broksum untuk mendeteksi akumulasi terarah (Smart Money).',
    tags: [
      broker.code.toLowerCase(),
      broker.classification.toLowerCase(),
      broker.isRetailHeavy ? 'ritel' : 'institusi',
      broker.character.toLowerCase(),
    ],
    relatedIds: Array.from(new Set(relatedBrokerIds)),
  };
}

export const ALL_GLOSSARY_ENTRIES: GlossaryEntry[] = [
  ...DOMAIN_TERMS,
  ...BROKER_MASTER_LIST.map(brokerToGlossaryEntry),
];

export function filterGlossaryEntries(
  entries: readonly GlossaryEntry[],
  query: string,
  category: GlossaryCategory = 'ALL'
): GlossaryEntry[] {
  const normalizedQuery = query.trim().toLowerCase();

  return entries.filter((entry) => {
    if (category !== 'ALL' && entry.category !== category) {
      return false;
    }
    if (!normalizedQuery) return true;

    const haystack = [
      entry.title,
      entry.code ?? '',
      entry.categoryLabel,
      entry.summary,
      entry.terminalUsage,
      ...entry.tags,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}

export function groupGlossaryByIndex(entries: readonly GlossaryEntry[]): {
  groups: GlossaryGroup[];
  activeKeys: Set<string>;
} {
  const buckets = new Map<string, GlossaryEntry[]>();

  for (const entry of entries) {
    const key = GLOSSARY_INDEX_KEYS.includes(entry.indexLetter) ? entry.indexLetter : '#';
    const existing = buckets.get(key);
    if (existing) {
      existing.push(entry);
    } else {
      buckets.set(key, [entry]);
    }
  }

  const groups: GlossaryGroup[] = [];
  const activeKeys = new Set<string>();

  for (const key of GLOSSARY_INDEX_KEYS) {
    const list = buckets.get(key);
    if (list && list.length > 0) {
      activeKeys.add(key);
      groups.push({
        letter: key,
        entries: [...list].sort((a, b) => a.title.localeCompare(b.title)),
      });
    }
  }

  return { groups, activeKeys };
}
