/**
 * Calidad de la conexión — solo medida pasiva (Network Information API) y puntuación.
 * La usa useConnectionMonitor; no hace peticiones de prueba.
 */

// ── Passive: Network Information API ────────────────────────────────────────

interface NetworkInfo {
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g';
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  online?: boolean;
}

export const getNetworkInfo = (): NetworkInfo => {
  const conn = (navigator as any).connection;
  if (!conn) {
    return { online: navigator.onLine };
  }
  return {
    effectiveType: conn.effectiveType,
    downlink: conn.downlink,
    rtt: conn.rtt,
    saveData: conn.saveData,
    online: navigator.onLine,
  };
};

// ── Combined Quality Score ──────────────────────────────────────────────────

interface QualityInput {
  effectiveType?: string;
  downlinkMbps?: number;
  rttMs?: number;
  downloadSpeedMbps?: number;
  httpLatencyMs?: number;
}

interface QualityOutput {
  qualityScore: number;
  qualityLabel: 'excelente' | 'buena' | 'regular' | 'mala' | 'critica';
}

export const computeQualityScore = (input: QualityInput): QualityOutput => {
  let score = 0;
  let factors = 0;

  // Download speed score (0-40)
  if (input.downloadSpeedMbps !== undefined) {
    score += Math.min(40, (input.downloadSpeedMbps / 50) * 40);
    factors++;
  } else if (input.downlinkMbps !== undefined) {
    score += Math.min(40, (input.downlinkMbps / 50) * 40);
    factors++;
  }

  // Latency score (0-30) — lower is better
  const latency = input.httpLatencyMs ?? input.rttMs;
  if (latency !== undefined && latency !== null) {
    score += Math.max(0, 30 - (latency / 500) * 30);
    factors++;
  }

  // Connection type score (0-20)
  if (input.effectiveType) {
    const typeScores: Record<string, number> = {
      '4g': 20,
      '3g': 12,
      '2g': 5,
      'slow-2g': 1,
    };
    score += typeScores[input.effectiveType] ?? 10;
    factors++;
  }

  // Normalize if partial data
  if (factors > 0) {
    score = (score / (factors === 4 ? 100 : factors * 25)) * 100;
  }

  score = Math.round(Math.max(0, Math.min(100, score)));

  let qualityLabel: QualityOutput['qualityLabel'];
  if (score >= 80) qualityLabel = 'excelente';
  else if (score >= 60) qualityLabel = 'buena';
  else if (score >= 40) qualityLabel = 'regular';
  else if (score >= 20) qualityLabel = 'mala';
  else qualityLabel = 'critica';

  return { qualityScore: score, qualityLabel };
};
