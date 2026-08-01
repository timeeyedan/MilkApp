import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { UserRole } from '../types';

export interface CurrentUser {
  user: User;
  session: Session;
  role: UserRole;
  name: string;
}

export interface UserProfile {
  role: UserRole;
  name: string;
}

export async function signIn(email: string, password: string): Promise<Session> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  if (!data.session) throw new Error('Sign in did not return a session');
  return data.session;
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function resetPassword(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) throw error;
}

export async function changePassword(newPassword: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function getUserProfile(userId: string): Promise<UserProfile> {
  const { data, error } = await supabase
    .from('users')
    .select('role, name')
    .eq('id', userId)
    .single();

  if (error) throw error;
  return { role: data.role, name: data.name };
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;

  const session = data.session;
  if (!session) return null;

  const profile = await getUserProfile(session.user.id);

  return { user: session.user, session, role: profile.role, name: profile.name };
}

export function onAuthStateChange(callback: (session: Session | null) => void) {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session);
  });
  return data.subscription;
}
