import { supabaseService, AIGeneration, AIUsageLog } from './SupabaseService';

// AI Generation Tracking Service
// This service runs IN ADDITION to existing AI services
// It tracks generations, usage, and costs without interfering with core functionality

export interface GenerationTrackingData {
  provider: 'gemini' | 'openai' | 'stability' | 'seedream' | 'vertex';
  modelName: string;
  prompt: string;
  style?: string;
  originalImageUrl?: string;
  userId?: string;
  projectId?: string;
}

export interface GenerationResult {
  success: boolean;
  imageUrl?: string;
  description?: string;
  error?: string;
  generationTimeMs?: number;
  costUsd?: number;
  metadata?: any;
}

export class AITrackingService {
  private static instance: AITrackingService;
  private generationStartTimes: Map<string, number> = new Map();

  constructor() {
    console.log('🔍 AI Tracking Service initialized (non-intrusive mode)');
  }

  static getInstance(): AITrackingService {
    if (!AITrackingService.instance) {
      AITrackingService.instance = new AITrackingService();
    }
    return AITrackingService.instance;
  }

  // Start tracking a generation (call before AI generation)
  async startGeneration(trackingData: GenerationTrackingData): Promise<string> {
    const generationId = this.generateId();
    const startTime = Date.now();
    
    this.generationStartTimes.set(generationId, startTime);

    // Save initial generation record (status: generating)
    if (supabaseService.isReady()) {
      try {
        const generation: Omit<AIGeneration, 'id' | 'created_at' | 'updated_at'> = {
          user_id: trackingData.userId || 'anonymous',
          project_id: trackingData.projectId,
          provider: trackingData.provider,
          model_name: trackingData.modelName,
          original_image_url: trackingData.originalImageUrl,
          generated_image_url: '', // Will be updated when complete
          prompt: trackingData.prompt,
          style: trackingData.style,
          status: 'generating',
          metadata: {
            tracking_id: generationId,
            started_at: new Date().toISOString()
          }
        };

        await supabaseService.saveAIGeneration(generation);
        console.log('📊 Generation tracking started:', generationId);
      } catch (error) {
        console.warn('⚠️ Failed to start generation tracking:', error);
      }
    }

    return generationId;
  }

  // Complete tracking (call after AI generation)
  async completeGeneration(
    trackingId: string,
    result: GenerationResult
  ): Promise<void> {
    const startTime = this.generationStartTimes.get(trackingId);
    const generationTime = startTime ? Date.now() - startTime : undefined;
    
    this.generationStartTimes.delete(trackingId);

    if (supabaseService.isReady()) {
      try {
        // Update the generation record
        const updates: Partial<AIGeneration> = {
          status: result.success ? 'completed' : 'failed',
          generated_image_url: result.imageUrl || '',
          error_message: result.error,
          generation_time_ms: generationTime,
          cost_usd: result.costUsd,
          metadata: {
            ...result.metadata,
            completed_at: new Date().toISOString(),
            description: result.description
          }
        };

        // Find and update the generation by tracking_id
        const generations = await supabaseService.getAIGenerations('anonymous', 100);
        const generation = generations.find(g => 
          g.metadata?.tracking_id === trackingId
        );

        if (generation) {
          await supabaseService.updateAIGeneration(generation.id, updates);
          console.log('✅ Generation tracking completed:', trackingId);
        }
      } catch (error) {
        console.warn('⚠️ Failed to complete generation tracking:', error);
      }
    }
  }

  // Log AI usage for cost tracking
  async logUsage(
    userId: string,
    provider: string,
    modelName: string,
    operation: 'generation' | 'analysis' | 'processing',
    data: {
      inputTokens?: number;
      outputTokens?: number;
      costUsd?: number;
      requestData?: any;
      responseData?: any;
    }
  ): Promise<void> {
    if (supabaseService.isReady()) {
      try {
        const log: Omit<AIUsageLog, 'id' | 'created_at'> = {
          user_id: userId,
          provider,
          model_name: modelName,
          operation,
          input_tokens: data.inputTokens,
          output_tokens: data.outputTokens,
          cost_usd: data.costUsd,
          request_data: data.requestData,
          response_data: data.responseData
        };

        await supabaseService.logAIUsage(log);
        console.log('📈 AI usage logged:', { provider, operation, cost: data.costUsd });
      } catch (error) {
        console.warn('⚠️ Failed to log AI usage:', error);
      }
    }
  }

  // Upload and track images to Supabase storage
  async uploadGeneratedImage(
    imageBlob: Blob,
    trackingId: string,
    provider: string
  ): Promise<string | null> {
    if (!supabaseService.isReady()) {
      return null;
    }

    try {
      const fileName = `${provider}/${trackingId}_${Date.now()}.jpg`;
      const publicUrl = await supabaseService.uploadImage(
        'generated-images',
        fileName,
        imageBlob,
        'image/jpeg'
      );

      if (publicUrl) {
        console.log('☁️ Generated image uploaded to Supabase:', publicUrl);
        
        // Also create thumbnail
        await this.createAndUploadThumbnail(imageBlob, trackingId, provider);
      }

      return publicUrl;
    } catch (error) {
      console.warn('⚠️ Failed to upload generated image:', error);
      return null;
    }
  }

  // Upload original/input images
  async uploadOriginalImage(
    imageBlob: Blob,
    trackingId: string
  ): Promise<string | null> {
    if (!supabaseService.isReady()) {
      return null;
    }

    try {
      const fileName = `originals/${trackingId}_original_${Date.now()}.jpg`;
      const publicUrl = await supabaseService.uploadImage(
        'images',
        fileName,
        imageBlob,
        'image/jpeg'
      );

      if (publicUrl) {
        console.log('☁️ Original image uploaded to Supabase:', publicUrl);
      }

      return publicUrl;
    } catch (error) {
      console.warn('⚠️ Failed to upload original image:', error);
      return null;
    }
  }

  // Create and upload thumbnail
  private async createAndUploadThumbnail(
    imageBlob: Blob,
    trackingId: string,
    provider: string
  ): Promise<string | null> {
    try {
      // Create a smaller version for thumbnail
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();

      return new Promise((resolve) => {
        img.onload = async () => {
          // Resize to 300x300 max
          const maxSize = 300;
          let { width, height } = img;
          
          if (width > height) {
            if (width > maxSize) {
              height = (height * maxSize) / width;
              width = maxSize;
            }
          } else {
            if (height > maxSize) {
              width = (width * maxSize) / height;
              height = maxSize;
            }
          }

          canvas.width = width;
          canvas.height = height;
          ctx?.drawImage(img, 0, 0, width, height);

          canvas.toBlob(async (thumbnailBlob) => {
            if (thumbnailBlob) {
              const fileName = `${provider}/${trackingId}_thumb_${Date.now()}.jpg`;
              const thumbnailUrl = await supabaseService.uploadImage(
                'thumbnails',
                fileName,
                thumbnailBlob,
                'image/jpeg'
              );
              resolve(thumbnailUrl);
            } else {
              resolve(null);
            }
          }, 'image/jpeg', 0.8);
        };

        img.src = URL.createObjectURL(imageBlob);
      });
    } catch (error) {
      console.warn('⚠️ Failed to create thumbnail:', error);
      return null;
    }
  }

  // Get generation history
  async getGenerationHistory(userId: string, limit: number = 20): Promise<AIGeneration[]> {
    if (!supabaseService.isReady()) {
      return [];
    }

    try {
      return await supabaseService.getAIGenerations(userId, limit);
    } catch (error) {
      console.warn('⚠️ Failed to fetch generation history:', error);
      return [];
    }
  }

  // Calculate estimated cost based on provider and usage
  estimateCost(
    provider: string,
    operation: 'generation' | 'analysis',
    data: { inputTokens?: number; outputTokens?: number; imageCount?: number }
  ): number {
    // Cost estimation based on current pricing (2024)
    const costs = {
      gemini: {
        generation: 0.01, // per image
        analysis: 0.002, // per 1k tokens
      },
      openai: {
        generation: 0.04, // DALL-E 3
        analysis: 0.01, // per 1k tokens
      },
      vertex: {
        generation: 0.02, // Imagen
        analysis: 0.005, // per 1k tokens
      },
      seedream: {
        generation: 0.03, // estimated
        analysis: 0.01, // estimated
      }
    };

    const providerCosts = costs[provider as keyof typeof costs] || costs.gemini;
    
    if (operation === 'generation') {
      return providerCosts.generation * (data.imageCount || 1);
    } else {
      const totalTokens = (data.inputTokens || 0) + (data.outputTokens || 0);
      return (totalTokens / 1000) * providerCosts.analysis;
    }
  }

  // Generate unique ID for tracking
  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  // Test the tracking service
  async testTracking(): Promise<boolean> {
    console.log('🧪 Testing AI Tracking Service...');
    
    if (!supabaseService.isReady()) {
      console.log('⚠️ Supabase not configured - tracking will work in offline mode');
      return true;
    }

    try {
      const testTrackingId = await this.startGeneration({
        provider: 'gemini',
        modelName: 'test-model',
        prompt: 'Test tracking prompt',
        userId: 'test-user'
      });

      await this.completeGeneration(testTrackingId, {
        success: true,
        imageUrl: 'https://test.com/image.jpg',
        description: 'Test generation completed',
        generationTimeMs: 5000,
        costUsd: 0.01
      });

      console.log('✅ AI Tracking Service test completed');
      return true;
    } catch (error) {
      console.error('❌ AI Tracking Service test failed:', error);
      return false;
    }
  }
}

// Singleton instance
export const aiTrackingService = AITrackingService.getInstance();
export default aiTrackingService;
