export interface UrlScanner {
  /** Resolves true if the URL is considered safe to shorten. */
  isSafe(url: string): Promise<boolean>;
}

export class NoopScanner implements UrlScanner {
  async isSafe(): Promise<boolean> {
    return true;
  }
}

/** Google Web Risk Lookup API: https://cloud.google.com/web-risk/docs/lookup-api */
export class WebRiskScanner implements UrlScanner {
  constructor(private readonly apiKey: string) {}

  async isSafe(url: string): Promise<boolean> {
    const params = new URLSearchParams({ uri: url, key: this.apiKey });
    for (const type of ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE']) {
      params.append('threatTypes', type);
    }
    const res = await fetch(`https://webrisk.googleapis.com/v1/uris:search?${params}`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`Web Risk lookup failed with status ${res.status}`);
    const body = (await res.json()) as { threat?: unknown };
    return body.threat === undefined;
  }
}
