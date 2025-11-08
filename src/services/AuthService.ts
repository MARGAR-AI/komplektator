/**
 * AUTHENTICATION SERVICE
 * 
 * Handles user authentication, registration, and session management
 * Integrates with Supabase Auth and syncs with HR database
 */

import { supabase } from '../supabase-config';
import { Session, User, AuthError } from '@supabase/supabase-js';

export interface UserProfile {
  id: string;
  email: string;
  first_name?: string;
  family_name?: string;
  main_role?: string;
  secondary_roles?: string[];
  team?: string;
  status?: string;
  is_admin?: boolean;
  avatar_url?: string;
  hr_provider_id?: number;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterData {
  email: string;
  password: string;
  first_name?: string;
  family_name?: string;
}

export class AuthService {
  /**
   * Sign in with email and password
   */
  async signIn(credentials: LoginCredentials): Promise<{ session: Session | null; error: AuthError | null }> {
    console.log('🔐 Signing in:', credentials.email);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.password,
    });

    if (error) {
      console.error('❌ Sign in error:', error);
      return { session: null, error };
    }

    console.log('✅ Sign in successful');
    
    // Ensure user profile exists
    if (data.user) {
      await this.ensureUserProfile(data.user);
    }

    return { session: data.session, error: null };
  }

  /**
   * Sign up new user
   */
  async signUp(registerData: RegisterData): Promise<{ user: User | null; error: AuthError | null }> {
    console.log('📝 Registering new user:', registerData.email);

    const { data, error } = await supabase.auth.signUp({
      email: registerData.email,
      password: registerData.password,
      options: {
        data: {
          first_name: registerData.first_name,
          family_name: registerData.family_name,
        },
      },
    });

    if (error) {
      console.error('❌ Sign up error:', error);
      return { user: null, error };
    }

    console.log('✅ Sign up successful');

    // Create user profile
    if (data.user) {
      await this.createUserProfile(data.user, registerData);
    }

    return { user: data.user, error: null };
  }

  /**
   * Sign in with Google OAuth
   */
  async signInWithGoogle(): Promise<{ error: AuthError | null }> {
    console.log('🔗 Signing in with Google...');

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });

    if (error) {
      console.error('❌ Google sign in error:', error);
    }

    return { error };
  }

  /**
   * Sign out current user
   */
  async signOut(): Promise<{ error: AuthError | null }> {
    console.log('👋 Signing out...');

    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error('❌ Sign out error:', error);
    } else {
      console.log('✅ Signed out successfully');
    }

    return { error };
  }

  /**
   * Get current session
   */
  async getSession(): Promise<Session | null> {
    const { data } = await supabase.auth.getSession();
    return data.session;
  }

  /**
   * Get current user
   */
  async getCurrentUser(): Promise<User | null> {
    const { data } = await supabase.auth.getUser();
    return data.user;
  }

  /**
   * Get current user profile with role info
   */
  async getCurrentUserProfile(): Promise<UserProfile | null> {
    const user = await this.getCurrentUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', user.id)
      .single();

    if (error) {
      console.error('❌ Error fetching user profile:', error);
      return null;
    }

    return data;
  }

  /**
   * Update user password
   */
  async updatePassword(newPassword: string): Promise<{ error: AuthError | null }> {
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      console.error('❌ Password update error:', error);
    } else {
      console.log('✅ Password updated successfully');
    }

    return { error };
  }

  /**
   * Send password reset email
   */
  async resetPassword(email: string): Promise<{ error: AuthError | null }> {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) {
      console.error('❌ Password reset error:', error);
    } else {
      console.log('✅ Password reset email sent');
    }

    return { error };
  }

  /**
   * Listen to auth state changes
   */
  onAuthStateChange(callback: (session: Session | null) => void) {
    return supabase.auth.onAuthStateChange((_event, session) => {
      callback(session);
    });
  }

  /**
   * Check if user has specific role
   */
  async hasRole(role: string): Promise<boolean> {
    const profile = await this.getCurrentUserProfile();
    if (!profile) return false;

    return (
      profile.main_role === role ||
      profile.secondary_roles?.includes(role) ||
      profile.is_admin === true
    );
  }

  /**
   * Check if user is admin
   */
  async isAdmin(): Promise<boolean> {
    const profile = await this.getCurrentUserProfile();
    return profile?.is_admin === true;
  }

  /**
   * Check if user has access to project
   */
  async hasProjectAccess(projectId: string): Promise<boolean> {
    const user = await this.getCurrentUser();
    if (!user) return false;

    // Check if admin
    const profile = await this.getCurrentUserProfile();
    if (profile?.is_admin) return true;

    // Check if team member
    const { data, error } = await supabase
      .from('project_team_members')
      .select('id')
      .eq('project_id', projectId)
      .eq('user_id', user.id)
      .eq('is_current', true)
      .single();

    return !error && data !== null;
  }

  /**
   * PRIVATE: Ensure user profile exists in users table
   */
  private async ensureUserProfile(user: User) {
    const { data: existing } = await supabase
      .from('users')
      .select('id')
      .eq('id', user.id)
      .single();

    if (!existing) {
      console.log('📝 Creating user profile for:', user.email);
      await this.createUserProfile(user);
    }
  }

  /**
   * PRIVATE: Create user profile in users table
   */
  private async createUserProfile(user: User, registerData?: RegisterData) {
    const { error } = await supabase.from('users').insert([
      {
        id: user.id,
        email: user.email,
        first_name: registerData?.first_name || user.user_metadata?.first_name,
        family_name: registerData?.family_name || user.user_metadata?.family_name,
        avatar_url: user.user_metadata?.avatar_url,
        status: 'Active',
        sync_status: 'not_synced',
      },
    ]);

    if (error) {
      console.error('❌ Error creating user profile:', error);
    } else {
      console.log('✅ User profile created');
    }
  }

  /**
   * Update user profile
   */
  async updateUserProfile(updates: Partial<UserProfile>): Promise<{ error: any }> {
    const user = await this.getCurrentUser();
    if (!user) return { error: new Error('Not authenticated') };

    const { error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', user.id);

    if (error) {
      console.error('❌ Error updating profile:', error);
    } else {
      console.log('✅ Profile updated successfully');
    }

    return { error };
  }
}

// Singleton instance
export const authService = new AuthService();

