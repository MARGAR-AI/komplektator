import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Types for Supabase logging (matching your EXACT schema)
export interface AIGenerationLog {
  id?: string;
  user_id?: string;
  project_id?: string;
  provider: string;
  model_name: string;
  original_image_url?: string;
  generated_image_url: string;
  thumbnail_url?: string;
  prompt: string;
  style?: string;
  status?: 'generating' | 'completed' | 'failed';
  error_message?: string;
  generation_time_ms?: number;
  cost_usd?: number;
  metadata?: any;
  created_at?: string;
  updated_at?: string;
}

export interface AIUsageLog {
  id?: string;
  user_id?: string;
  provider: string;
  model_name: string;
  operation: 'generation' | 'analysis' | 'processing';
  input_tokens?: number;
  output_tokens?: number;
  cost_usd?: number;
  request_data?: any;
  response_data?: any;
  created_at?: string;
}

/**
 * SUPABASE LOGGING SERVICE
 * 
 * This service ONLY handles logging to Supabase.
 * It does NOT interfere with the actual AI generation process.
 * It runs AFTER the generation is complete to store results.
 */
export class SupabaseLoggingService {
  private supabase: SupabaseClient | null = null;
  private isInitialized = false;

  constructor() {
    this.initialize();
  }

  private async initialize() {
    try {
      const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
      const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

      if (!supabaseUrl || !supabaseAnonKey) {
        console.log('⚠️ Supabase credentials not found - logging will be disabled');
        return;
      }

      this.supabase = createClient(supabaseUrl, supabaseAnonKey);
      this.isInitialized = true;
      console.log('✅ Supabase logging service initialized');
    } catch (error) {
      console.error('❌ Failed to initialize Supabase logging:', error);
      this.isInitialized = false;
    }
  }

  /**
   * Log a successful AI generation (SIMPLE VERSION - NO IMAGE UPLOAD)
   */
  async logGeneration(data: {
    provider: string;
    modelName: string;
    inputPrompt: string;
    inputImageUrl?: string;
    outputImageUrl: string;
    style?: string;
    generationTimeMs?: number;
    success: boolean;
    errorMessage?: string;
    metadata?: any;
  }): Promise<void> {
    if (!this.isInitialized || !this.supabase) {
      console.log('⚠️ Supabase not initialized - skipping generation log');
      return;
    }

    try {
      const logEntry: AIGenerationLog = {
        user_id: null, // Will be set when user authentication is added
        provider: data.provider,
        model_name: data.modelName,
        original_image_url: data.inputImageUrl,
        generated_image_url: data.outputImageUrl,
        thumbnail_url: data.metadata?.thumbnail_url,
        prompt: data.inputPrompt,
        style: data.style,
        status: data.success ? 'completed' : 'failed',
        error_message: data.errorMessage,
        generation_time_ms: data.generationTimeMs,
        cost_usd: getCostEstimate(data.provider, data.modelName),
        metadata: data.metadata,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { error } = await this.supabase
        .from('ai_generations')
        .insert([logEntry]);

      if (error) {
        console.error('❌ Failed to log generation to Supabase:', error);
      } else {
        console.log('✅ Generation logged to Supabase successfully');
      }
    } catch (error) {
      console.error('❌ Error logging generation:', error);
    }
  }

  /**
   * Log AI usage for cost tracking
   */
  async logUsage(data: {
    provider: string;
    modelName: string;
    tokensUsed?: number;
    cost?: number;
    operation: 'generation' | 'analysis' | 'processing';
    requestData?: any;
    responseData?: any;
  }): Promise<void> {
    if (!this.isInitialized || !this.supabase) {
      console.log('⚠️ Supabase not initialized - skipping usage log');
      return;
    }

    try {
      const logEntry: AIUsageLog = {
        user_id: null, // Will be set when user authentication is added
        provider: data.provider,
        model_name: data.modelName,
        operation: data.operation,
        input_tokens: data.tokensUsed,
        output_tokens: undefined, // We don't track output tokens yet
        cost_usd: data.cost,
        request_data: data.requestData,
        response_data: data.responseData,
        created_at: new Date().toISOString(),
      };

      const { error } = await this.supabase
        .from('ai_usage_logs')
        .insert([logEntry]);

      if (error) {
        console.error('❌ Failed to log usage to Supabase:', error);
      } else {
        console.log('✅ Usage logged to Supabase successfully');
      }
    } catch (error) {
      console.error('❌ Error logging usage:', error);
    }
  }


  /**
   * Test the connection to Supabase
   */
  async testConnection(): Promise<boolean> {
    if (!this.isInitialized || !this.supabase) {
      return false;
    }

    try {
      const { data, error } = await this.supabase
        .from('ai_generations')
        .select('id')
        .limit(1);

      return !error;
    } catch (error) {
      console.error('❌ Supabase connection test failed:', error);
      return false;
    }
  }

  /**
   * Get connection status
   */
  isReady(): boolean {
    return this.isInitialized && this.supabase !== null;
  }
}

// Singleton instance
let supabaseLoggingService: SupabaseLoggingService | null = null;

export function getSupabaseLoggingService(): SupabaseLoggingService {
  if (!supabaseLoggingService) {
    supabaseLoggingService = new SupabaseLoggingService();
  }
  return supabaseLoggingService;
}

/**
 * Get cost estimate for different providers
 */
function getCostEstimate(provider: string, modelName?: string): number {
  // These are rough estimates - adjust based on actual pricing
  switch (provider) {
    case 'gemini':
      if (modelName === 'gemini-2.5-flash-image-preview') {
        return 0.002; // Estimate for Gemini Flash
      }
      return 0.001;
    case 'seedream':
      return 0.01; // Estimate for SeeDream
    case 'vertex':
      return 0.005; // Estimate for Vertex AI Imagen
    case 'openai':
      return 0.04; // DALL-E 3 pricing
    default:
      return 0;
  }
}

export default SupabaseLoggingService;
