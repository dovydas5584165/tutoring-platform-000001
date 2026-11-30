/**
 * Career test: redeems a company access code and sets the `test_session_token` cookie.
 */

import { NextResponse } from 'next/server';
import { supabaseAdmin } from '../../../lib/supabaseAdmin';
import { signTestSession, testCookieOptions, TEST_SESSION_SECONDS as SESSION_SECONDS } from '../../../lib/testSession';
import { clientIp, rateLimit, tooMany, underLimit } from '../../../lib/security';

/**
 * Body: { code }. Sets the test session cookie if the code exists, is active, hasn't expired
 * and (when it has an attempt limit) still has attempts left. Each redemption uses one attempt.
 */
export async function POST(req: Request) {
  // Codes are guessable words, so limit WRONG guesses per IP. Correct codes are never limited:
  // a whole company may redeem from one office IP.
  const failKey = `redeem-fail:${clientIp(req)}`;
  const countFailure = () => rateLimit(failKey, 10, 15 * 60_000);
  if (!underLimit(failKey, 10, 15 * 60_000)) return tooMany();
  let code = '';
  try {
    const body = await req.json();
    code = String(body?.code ?? '').trim().toLowerCase();
  } catch {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
  if (!code) { countFailure(); return NextResponse.json({ error: 'Neteisingas kodas.' }, { status: 401 }); }

  const { data: row, error } = await supabaseAdmin
    .from('access_codes')
    .select('code, expires_at, active, uses, max_uses')
    .eq('code', code)
    .maybeSingle();

  if (error) {
    console.error('access_codes lookup failed:', error);
    return NextResponse.json({ error: 'Nepavyko patikrinti kodo.' }, { status: 500 });
  }
  if (!row || !row.active) {
    countFailure();
    return NextResponse.json({ error: 'Neteisingas kodas.' }, { status: 401 });
  }

  const secondsLeft = Math.floor((new Date(row.expires_at).getTime() - Date.now()) / 1000);
  if (secondsLeft <= 0) {
    return NextResponse.json(
      { error: 'Šio kodo galiojimas baigėsi. Susisiekite su mumis dėl prenumeratos pratęsimo.' },
      { status: 403 }
    );
  }

  const usedUp = () => NextResponse.json(
    { error: 'Šio kodo bandymų limitas išnaudotas. Susisiekite su mumis dėl naujo kodo.' },
    { status: 403 }
  );

  if (row.max_uses == null) {
    // Unlimited code: usage counter is best effort, not critical
    await supabaseAdmin.from('access_codes').update({ uses: (row.uses ?? 0) + 1 }).eq('code', code);
  } else {
    // Limited code: claim one attempt atomically. The update only matches if `uses` is still the value
    // we read, so two simultaneous redemptions can't both take the last attempt; retry on a lost race.
    let uses = row.uses ?? 0;
    let claimed = false;
    for (let tries = 0; tries < 5 && !claimed; tries++) {
      if (uses >= row.max_uses) return usedUp();
      const { data: updated, error: updError } = await supabaseAdmin
        .from('access_codes')
        .update({ uses: uses + 1 })
        .eq('code', code)
        .eq('uses', uses)
        .select('uses');
      if (updError) {
        console.error('access_codes claim failed:', updError);
        return NextResponse.json({ error: 'Nepavyko patikrinti kodo.' }, { status: 500 });
      }
      if (updated && updated.length > 0) { claimed = true; break; }
      const { data: fresh } = await supabaseAdmin.from('access_codes').select('uses').eq('code', code).maybeSingle();
      if (!fresh) return NextResponse.json({ error: 'Neteisingas kodas.' }, { status: 401 });
      uses = fresh.uses ?? 0;
    }
    if (!claimed) return NextResponse.json({ error: 'Bandykite dar kartą.' }, { status: 503 });
  }

  const response = NextResponse.json({ url: '/test' });
  // Never let the session outlive the code itself
  const maxAge = Math.min(SESSION_SECONDS, secondsLeft);
  response.cookies.set({ ...testCookieOptions(maxAge), value: await signTestSession(`code:${code}`, maxAge) });
  return response;
}
