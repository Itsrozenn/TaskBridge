// ============================================================
//  auth-sidebar.js
//  Import this as <script type="module" src="auth-sidebar.js">
//  on every student page. It will:
//  1. Redirect to login.html if the user is not signed in
//  2. Fill sidebar user card (.user-av, .user-info h4/p) with
//     real data from the profiles table — including avatar photo
//  3. Wire the Sign Out link to Supabase signOut()
// ============================================================

import { sb, signOut } from './supabase.js';

(async () => {
  // ── 1. AUTH GUARD ────────────────────────────────────────────
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    window.location.replace('login.html');
    return;
  }

  // ── 2. FETCH PROFILE (include avatar_url) ────────────────────
  const { data: profile } = await sb
    .from('profiles')
    .select('full_name, initials, course, role, avatar_url')
    .eq('id', session.user.id)
    .single();

  if (!profile) {
    await sb.auth.signOut();
    window.location.replace('login.html');
    return;
  }

  // ── 3. POPULATE SIDEBAR USER CARD ────────────────────────────
  const initials = profile.initials || (profile.full_name || '').slice(0, 2).toUpperCase();
  const fullName = profile.full_name || 'User';
  const course   = profile.course || 'Student';

  // Apply to every .user-av on the page (sidebar card)
  document.querySelectorAll('.user-av').forEach(avEl => {
    if (profile.avatar_url) {
      avEl.textContent = '';
      avEl.style.backgroundImage    = `url(${profile.avatar_url})`;
      avEl.style.backgroundSize     = 'cover';
      avEl.style.backgroundPosition = 'center';
    } else {
      avEl.style.backgroundImage = '';
      avEl.textContent = initials;
    }
  });

  document.querySelectorAll('.user-info h4').forEach(el => el.textContent = fullName);
  document.querySelectorAll('.user-info p').forEach(el  => el.textContent = course);

  // ── 4. WIRE SIGN OUT ─────────────────────────────────────────
  const signOutLinks = document.querySelectorAll('a[href="login.html"], #signOutBtn');
  signOutLinks.forEach(link => {
    link.addEventListener('click', async e => {
      e.preventDefault();
      try { await sb.auth.signOut(); } catch (err) { console.error(err); }
      finally { window.location.replace('login.html'); }
    });
  });
})();

