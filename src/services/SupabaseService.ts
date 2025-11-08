import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CONFIG } from '../../supabase-config';

// Database Types (based on your schema)
export interface AIGeneration {
  id: string;
  user_id: string;
  project_id?: string;
  provider: 'gemini' | 'openai' | 'stability' | 'seedream' | 'vertex';
  model_name: string;
  original_image_url?: string;
  generated_image_url: string;
  thumbnail_url?: string;
  prompt: string;
  style?: string;
  status: 'generating' | 'completed' | 'failed';
  error_message?: string;
  generation_time_ms?: number;
  cost_usd?: number;
  metadata?: any;
  created_at: string;
  updated_at: string;
}

export interface AIUsageLog {
  id: string;
  user_id: string;
  provider: string;
  model_name: string;
  operation: 'generation' | 'analysis' | 'processing';
  input_tokens?: number;
  output_tokens?: number;
  cost_usd?: number;
  request_data?: any;
  response_data?: any;
  created_at: string;
}

export interface AIPrompt {
  id: string;
  user_id: string;
  title: string;
  prompt_text: string;
  category?: string;
  tags?: string[];
  is_template: boolean;
  usage_count: number;
  created_at: string;
  updated_at: string;
}

export class SupabaseService {
  private supabase: SupabaseClient;
  private isConfigured: boolean;

  constructor() {
    this.isConfigured = !!(SUPABASE_CONFIG.url && SUPABASE_CONFIG.anonKey);
    
    if (this.isConfigured) {
      this.supabase = createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);
      console.log('✅ Supabase client initialized');
    } else {
      console.warn('⚠️ Supabase not configured - running in offline mode');
      // Create a mock client to prevent errors
      this.supabase = {} as SupabaseClient;
    }
  }

  // Check if Supabase is properly configured
  isReady(): boolean {
    return this.isConfigured;
  }

  // AI Generations CRUD
  async saveAIGeneration(generation: Omit<AIGeneration, 'id' | 'created_at' | 'updated_at'>): Promise<AIGeneration | null> {
    if (!this.isConfigured) {
      console.log('📦 Supabase offline - generation not saved to database');
      return null;
    }

    try {
      const { data, error } = await this.supabase
        .from('ai_generations')
        .insert([generation])
        .select()
        .single();

      if (error) {
        console.error('❌ Error saving AI generation:', error);
        return null;
      }

      console.log('✅ AI generation saved to database:', data.id);
      return data;
    } catch (error) {
      console.error('❌ Supabase save error:', error);
      return null;
    }
  }

  async updateAIGeneration(id: string, updates: Partial<AIGeneration>): Promise<boolean> {
    if (!this.isConfigured) return false;

    try {
      const { error } = await this.supabase
        .from('ai_generations')
        .update(updates)
        .eq('id', id);

      if (error) {
        console.error('❌ Error updating AI generation:', error);
        return false;
      }

      console.log('✅ AI generation updated:', id);
      return true;
    } catch (error) {
      console.error('❌ Supabase update error:', error);
      return false;
    }
  }

  async getAIGenerations(userId: string, limit: number = 50): Promise<AIGeneration[]> {
    if (!this.isConfigured) return [];

    try {
      const { data, error } = await this.supabase
        .from('ai_generations')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('❌ Error fetching AI generations:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('❌ Supabase fetch error:', error);
      return [];
    }
  }

  // AI Usage Logs
  async logAIUsage(log: Omit<AIUsageLog, 'id' | 'created_at'>): Promise<boolean> {
    if (!this.isConfigured) return false;

    try {
      const { error } = await this.supabase
        .from('ai_usage_logs')
        .insert([log]);

      if (error) {
        console.error('❌ Error logging AI usage:', error);
        return false;
      }

      console.log('📊 AI usage logged');
      return true;
    } catch (error) {
      console.error('❌ Supabase log error:', error);
      return false;
    }
  }

  // AI Prompts
  async savePrompt(prompt: Omit<AIPrompt, 'id' | 'created_at' | 'updated_at'>): Promise<AIPrompt | null> {
    if (!this.isConfigured) return null;

    try {
      const { data, error } = await this.supabase
        .from('ai_prompts')
        .insert([prompt])
        .select()
        .single();

      if (error) {
        console.error('❌ Error saving prompt:', error);
        return null;
      }

      return data;
    } catch (error) {
      console.error('❌ Supabase prompt save error:', error);
      return null;
    }
  }

  async getPrompts(userId: string, category?: string): Promise<AIPrompt[]> {
    if (!this.isConfigured) return [];

    try {
      let query = this.supabase
        .from('ai_prompts')
        .select('*')
        .eq('user_id', userId)
        .order('usage_count', { ascending: false });

      if (category) {
        query = query.eq('category', category);
      }

      const { data, error } = await query;

      if (error) {
        console.error('❌ Error fetching prompts:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('❌ Supabase prompts fetch error:', error);
      return [];
    }
  }

  // Storage Operations
  async uploadImage(
    bucket: 'images' | 'generated-images' | 'thumbnails' | 'attachments',
    filePath: string,
    file: File | Blob,
    contentType?: string
  ): Promise<string | null> {
    if (!this.isConfigured) {
      console.log('📦 Supabase offline - image not uploaded to storage');
      return null;
    }

    try {
      const { data, error } = await this.supabase.storage
        .from(bucket)
        .upload(filePath, file, {
          contentType: contentType || 'image/jpeg',
          upsert: true
        });

      if (error) {
        console.error('❌ Error uploading image:', error);
        return null;
      }

      // Get public URL
      const { data: urlData } = this.supabase.storage
        .from(bucket)
        .getPublicUrl(filePath);

      console.log('✅ Image uploaded to Supabase storage:', urlData.publicUrl);
      return urlData.publicUrl;
    } catch (error) {
      console.error('❌ Supabase upload error:', error);
      return null;
    }
  }

  async downloadImage(bucket: string, filePath: string): Promise<Blob | null> {
    if (!this.isConfigured) return null;

    try {
      const { data, error } = await this.supabase.storage
        .from(bucket)
        .download(filePath);

      if (error) {
        console.error('❌ Error downloading image:', error);
        return null;
      }

      return data;
    } catch (error) {
      console.error('❌ Supabase download error:', error);
      return null;
    }
  }

  // Get public URL for stored image
  getPublicUrl(bucket: string, filePath: string): string | null {
    if (!this.isConfigured) return null;

    const { data } = this.supabase.storage
      .from(bucket)
      .getPublicUrl(filePath);

    return data.publicUrl;
  }

  // Authentication helpers
  getCurrentUser() {
    if (!this.isConfigured) return null;
    return this.supabase.auth.getUser();
  }

  // Test connection
  async testConnection(): Promise<boolean> {
    if (!this.isConfigured) {
      console.log('⚠️ Supabase not configured');
      return false;
    }

    try {
      const { data, error } = await this.supabase
        .from('ai_generations')
        .select('count')
        .limit(1);

      if (error) {
        console.error('❌ Supabase connection test failed:', error);
        return false;
      }

      console.log('✅ Supabase connection test passed');
      return true;
    } catch (error) {
      console.error('❌ Supabase connection error:', error);
      return false;
    }
  }
}

// Singleton instance
export const supabaseService = new SupabaseService();
export default supabaseService;
