// ============================================================
//  TASKBRIDGE — SUPABASE CLIENT
//  Replace the two placeholders below with your project values:
//  Supabase Dashboard → Settings → API
// ============================================================

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://sjtdhjxwhjgnfwtgcphc.supabase.co';   // ← replace
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNqdGRoanh3aGpnbmZ3dGdjcGhjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxOTY2NTUsImV4cCI6MjA4ODc3MjY1NX0.P7IE8huVByHWSH9bkSWMRm-qOH-gtQ78I6lRpZxt3-4';                  // ← replace

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON);

// ── AUTH HELPERS ─────────────────────────────────────────────

/** Returns the current session (or null). */
export async function getSession() {
  const { data } = await sb.auth.getSession();
  return data.session;
}

/** Returns the current user's full profile row, or null. */
export async function getProfile() {
  const session = await getSession();
  if (!session) return null;
  const { data } = await sb
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .single();
  return data;
}

/**
 * Guard for student pages.
 * Redirects to login.html if no session exists.
 */
export async function requireAuth() {
  const session = await getSession();
  if (!session) { window.location.replace('login.html'); return null; }
  return session;
}

/**
 * Guard for admin pages.
 * Redirects if not logged in OR not an admin/superadmin.
 */
export async function requireAdmin() {
  const session = await getSession();
  if (!session) { window.location.replace('login.html'); return null; }
  const profile = await getProfile();
  if (!profile || !['admin', 'superadmin'].includes(profile.role)) {
    window.location.replace('login.html'); return null;
  }
  return profile;
}

/** Sign out and redirect. */
export async function signOut(redirectTo = 'login.html') {
  await sb.auth.signOut();
  window.location.replace(redirectTo);
}

// ── TASK HELPERS ─────────────────────────────────────────────

/** Fetch all tasks for the current user, newest first.
 *  Pass userId if you already have a session to skip the extra getSession call. */
export async function fetchMyTasks(userId = null) {
  if (!userId) {
    const session = await getSession();
    if (!session) return [];
    userId = session.user.id;
  }
  const { data, error } = await sb
    .from('tasks')
    .select('*, subjects(code, title, color_var)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) { console.error(error); return []; }
  return data;
}


/** Create a new task for the current user. */
export async function createTask({ title, subject_id, due_date, priority, notes }) {
  const session = await getSession();
  if (!session) return null;
  const { data, error } = await sb.from('tasks').insert({
    user_id: session.user.id, title, subject_id, due_date, priority, notes
  }).select().single();
  if (error) { console.error(error); return null; }
  return data;
}

/** Toggle a task's status between 'todo' and 'completed'. */
export async function toggleTaskComplete(taskId, currentStatus) {
  const newStatus = currentStatus === 'completed' ? 'todo' : 'completed';
  const { data, error } = await sb
    .from('tasks').update({ status: newStatus }).eq('id', taskId).select().single();
  if (error) { console.error(error); return null; }
  return data;
}

/** Delete a task by ID. */
export async function deleteTask(taskId) {
  const { error } = await sb.from('tasks').delete().eq('id', taskId);
  return !error;
}

// ── SUBJECT HELPERS ──────────────────────────────────────────

export async function fetchSubjects() {
  const session = await getSession();
  if (!session) return [];
  const { data } = await sb.from('subjects').select('*').eq('is_active', true).eq('user_id', session.user.id).order('code');
  return data || [];
}

// ── ADMIN HELPERS ────────────────────────────────────────────

export async function fetchAllProfiles() {
  const { data } = await sb.from('profiles').select('*').order('created_at', { ascending: false });
  return data || [];
}

export async function fetchTaskStats() {
  const { data } = await sb.from('v_subject_task_stats').select('*');
  return data || [];
}

export async function fetchActivityLogs(limit = 50) {
  const { data } = await sb
    .from('activity_logs')
    .select('*, profiles(full_name)')
    .order('created_at', { ascending: false })
    .limit(limit);
  return data || [];
}

export async function updateProfile(id, updates) {
  const { data, error } = await sb.from('profiles').update(updates).eq('id', id).select().single();
  if (error) { console.error(error); return null; }
  return data;
}

export async function deleteProfile(id) {
  // Note: deleting from profiles cascades from auth.users in production via admin API
  const { error } = await sb.from('profiles').update({ is_active: false }).eq('id', id);
  return !error;
}
