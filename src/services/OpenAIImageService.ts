import OpenAI from 'openai';

interface OpenAIImageConfig {
  apiKey: string;
}

export interface OpenAIImageRequest {
  prompt: string;
  imageUrl?: string; // For image editing/variation
  size?: '1024x1024' | '1792x1024' | '1024x1792';
  quality?: 'standard' | 'hd';
  style?: 'vivid' | 'natural';
}

export interface OpenAIImageResponse {
  success: boolean;
  imageUrl?: string;
  error?: string;
}

/**
 * OpenAI Image Service
 * Handles image generation using DALL-E 3
 */
export class OpenAIImageService {
  private openai: OpenAI;
  private config: OpenAIImageConfig;

  constructor(config: OpenAIImageConfig) {
    const key = config.apiKey || process.env.OPENAI_API_KEY || process.env.EXPO_PUBLIC_OPENAI_API_KEY;
    
    if (!key) {
      throw new Error('OPENAI_API_KEY is required for DALL-E 3');
    }
    
    this.config = { apiKey: key };
    this.openai = new OpenAI({
      apiKey: key,
      dangerouslyAllowBrowser: true, // Required for React Native/Expo
    });
    
    console.log('✅ OpenAI Image Service initialized with DALL-E 3');
  }

  /**
   * Generate an image using DALL-E 3
   */
  async generateImage(request: OpenAIImageRequest): Promise<OpenAIImageResponse> {
    try {
      console.log('🎨 Generating image with DALL-E 3...');
      console.log('📝 Prompt:', request.prompt.substring(0, 100) + '...');

      const response = await this.openai.images.generate({
        model: 'dall-e-3',
        prompt: request.prompt,
        n: 1,
        size: request.size || '1024x1024',
        quality: request.quality || 'standard',
        style: request.style || 'natural',
      });

      if (response.data && response.data.length > 0 && response.data[0].url) {
        console.log('✅ DALL-E 3 image generated successfully');
        return {
          success: true,
          imageUrl: response.data[0].url,
        };
      } else {
        console.error('❌ No image URL in DALL-E 3 response');
        return {
          success: false,
          error: 'No image generated',
        };
      }
    } catch (error: any) {
      console.error('❌ DALL-E 3 generation error:', error);
      return {
        success: false,
        error: error.message || 'Failed to generate image with DALL-E 3',
      };
    }
  }

  /**
   * Generate lifestyle product photography
   * This is the main method used by AIContentScreen
   */
  async generateLifestylePhotography(
    productImageBase64: string,
    analysisPrompt: string,
    style: string
  ): Promise<string> {
    try {
      console.log('🎨 Generating lifestyle photography with DALL-E 3...');
      console.log('🎯 Style:', style);
      console.log('📝 Analysis prompt:', analysisPrompt.substring(0, 100) + '...');

      // Build a comprehensive prompt for DALL-E 3
      // Note: DALL-E 3 doesn't support image-to-image directly, so we use the analysis prompt
      // DALL-E 3 has a 4000 character limit, so truncate if needed
      const maxPromptLength = 3800; // Leave some buffer
      let truncatedAnalysisPrompt = analysisPrompt;
      
      if (analysisPrompt.length > maxPromptLength - 300) {
        console.log(`⚠️ Prompt too long (${analysisPrompt.length} chars), truncating to fit DALL-E 3 limit...`);
        truncatedAnalysisPrompt = analysisPrompt.substring(0, maxPromptLength - 300) + '...';
      }
      
      const lifestylePrompt = `${truncatedAnalysisPrompt}

DALL-E 3 SPECIFIC: Professional ${style} product photography with excellent composition, natural lighting, and modern aesthetic. High-quality commercial photography suitable for e-commerce and marketing.`;

      console.log(`📏 Final prompt length: ${lifestylePrompt.length} chars (max: 4000)`);
      console.log('🔄 Sending request to DALL-E 3...');
      const response = await this.generateImage({
        prompt: lifestylePrompt,
        size: '1024x1024',
        quality: 'hd',
        style: 'natural',
      });

      if (response.success && response.imageUrl) {
        console.log('✅ DALL-E 3 lifestyle photography generated successfully');
        return response.imageUrl;
      } else {
        throw new Error(response.error || 'Failed to generate lifestyle photography');
      }
    } catch (error: any) {
      console.error('❌ Error generating lifestyle photography:', error);
      throw error;
    }
  }

  /**
   * Test connection to OpenAI API
   */
  async testConnection(): Promise<boolean> {
    try {
      console.log('🔍 Testing OpenAI API connection...');
      
      // Simple test generation
      const response = await this.openai.images.generate({
        model: 'dall-e-3',
        prompt: 'A simple test image',
        n: 1,
        size: '1024x1024',
        quality: 'standard',
      });

      const isConnected = !!(response.data && response.data.length > 0);
      console.log(isConnected ? '✅ OpenAI API connection successful' : '❌ OpenAI API connection failed');
      return isConnected;
    } catch (error) {
      console.error('❌ OpenAI API connection test failed:', error);
      return false;
    }
  }

  /**
   * Get service status
   */
  getStatus(): string {
    return 'OpenAI Image Service ready - DALL-E 3 image generation';
  }
}

/**
 * Factory function to create OpenAI Image Service
 */
export const createOpenAIImageService = (config: OpenAIImageConfig): OpenAIImageService => {
  return new OpenAIImageService(config);
};

export default OpenAIImageService;

