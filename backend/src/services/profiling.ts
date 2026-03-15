import * as tls from "node:tls";
import * as url from "node:url";
import whois from "whois-json";
import {
  PROFILING_RETRY_COUNT,
  PROFILING_TIMEOUT_MS,
} from "../lib/constants.js";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type SslData = {
  issuer?: string;
  expiration?: string;
  certificate_age_days?: number;
  chain_valid: boolean;
};

export type WhoisData = {
  domain_age_days?: number;
  registrar?: string;
  registration_date?: string;
};

export type ProfilingReport = {
  url: string;
  ssl_data: SslData;
  whois_data: WhoisData;
  risk_score: number;
};

function getDomainFromUrl(inputUrl: string): string {
  try {
    const u = new URL(inputUrl);
    return u.hostname;
  } catch {
    return "";
  }
}

async function fetchSslWithRetry(host: string): Promise<SslData> {
  let lastError: Error | null = null;
  for (let i = 0; i < PROFILING_RETRY_COUNT; i++) {
    try {
      return await new Promise<SslData>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error("SSL fetch timeout"));
        }, PROFILING_TIMEOUT_MS);
        const socket = tls.connect(
          { host, port: 443, servername: host, rejectUnauthorized: false },
          () => {
            clearTimeout(timeout);
            const cert = socket.getPeerCertificate();
            socket.end();
            const valid = socket.authorized === true;
            const expiration = cert?.valid_to ? new Date(cert.valid_to) : null;
            const now = new Date();
            const certificate_age_days = cert?.valid_from
              ? Math.floor((now.getTime() - new Date(cert.valid_from).getTime()) / (24 * 60 * 60 * 1000))
              : undefined;
            resolve({
              issuer: cert?.issuer ? String(cert.issuer.O ?? cert.issuer.CN ?? "") : undefined,
              expiration: cert?.valid_to ?? undefined,
              certificate_age_days: certificate_age_days ?? undefined,
              chain_valid: valid,
            });
          }
        );
        socket.on("error", (err) => {
          clearTimeout(timeout);
          reject(err);
        });
      });
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      if (i < PROFILING_RETRY_COUNT - 1) await delay(500 * Math.pow(2, i));
    }
  }
  return {
    chain_valid: false,
    certificate_age_days: undefined,
    ...(lastError && { _error: lastError.message }),
  };
}

async function fetchWhoisWithRetry(domain: string): Promise<WhoisData> {
  let lastError: Error | null = null;
  for (let i = 0; i < PROFILING_RETRY_COUNT; i++) {
    try {
      const result = await Promise.race([
        whois(domain, { follow: 1, timeout: 5000 }),
        new Promise<never>((_, rej) =>
          setTimeout(() => rej(new Error("WHOIS timeout")), PROFILING_TIMEOUT_MS)
        ),
      ]);
      if (!result || typeof result !== "object") {
        return {};
      }
      const r = result as Record<string, unknown>;
      const creation = [r.creationDate, r.created, r.registered].find(Boolean);
      const creationStr = Array.isArray(creation) ? creation[0] : creation;
      const registration_date = typeof creationStr === "string" ? creationStr : undefined;
      const regDate = registration_date ? new Date(registration_date) : null;
      const domain_age_days = regDate
        ? Math.floor((Date.now() - regDate.getTime()) / (24 * 60 * 60 * 1000))
        : undefined;
      const registrar = [r.registrar, r.Registrar].find(Boolean);
      return {
        domain_age_days,
        registrar: typeof registrar === "string" ? registrar : undefined,
        registration_date,
      };
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      if (i < PROFILING_RETRY_COUNT - 1) await delay(500 * Math.pow(2, i));
    }
  }
  return { _error: lastError?.message };
}

/** 0–100 のリスクスコア。証明書無効 +30、ドメイン新しめ +20 等 */
export function calculateRiskScore(ssl: SslData, whoisData: WhoisData): number {
  let score = 0;
  if (!ssl.chain_valid) score += 30;
  const age = whoisData.domain_age_days ?? 9999;
  if (age < 365) score += 20;
  if (age < 90) score += 15;
  if (ssl.certificate_age_days != null && ssl.certificate_age_days < 30) score += 10;
  return Math.min(100, Math.max(0, score));
}

export async function runProfiling(inputUrl: string): Promise<ProfilingReport> {
  const domain = getDomainFromUrl(inputUrl);
  const [ssl_data, whois_data] = await Promise.all([
    fetchSslWithRetry(domain),
    domain ? fetchWhoisWithRetry(domain) : Promise.resolve({}),
  ]);
  const risk_score = calculateRiskScore(ssl_data, whois_data);
  return {
    url: inputUrl,
    ssl_data: { ...ssl_data, chain_valid: ssl_data.chain_valid ?? false },
    whois_data,
    risk_score,
  };
}
