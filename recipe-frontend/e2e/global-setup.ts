// Wake the Render backend before any test runs: a cold start can take ~60s.
const API = process.env['E2E_API_URL'] ?? 'https://com661-fullstack-assignment.onrender.com';

export default async function globalSetup(): Promise<void> {
  const deadline = Date.now() + 120_000;
  let lastError = '';
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${API}/guest/recipes?limit=1`, { signal: AbortSignal.timeout(70_000) });
      if (res.ok) {
        return;
      }
      lastError = `HTTP ${res.status}`;
    } catch (error) {
      lastError = String(error);
    }
    await new Promise(resolve => setTimeout(resolve, 3_000));
  }
  throw new Error(`Backend ${API} did not wake up within 120s (${lastError})`);
}
