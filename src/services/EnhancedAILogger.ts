import { getSupabaseLoggingService } from './SupabaseLoggingService';
import { getSupabaseImageUploader } from './SupabaseImageUploader';

/**
 * ENHANCED AI LOGGER
 * 
 * This is an OPTIONAL enhancement that combines logging + image upload.
 * It does NOT interfere with existing AI generation functions.
 * If this fails, the basic logging still works.
 */

export interface EnhancedGenerationResult {
  imageUrl: string;
  description: string;
  geminiPrompt: string;
}

export interface EnhancedGenerationInput {
  provider: string;
  modelName?: string;
  prompt: string;
  imageData?: string;
  style?: string;
}

/**
 * Enhanced generation logger that includes optional image upload
 * This is COMPLETELY SEPARATE from the core generation functions
 */
export async function enhancedLoggedGeneration<T extends EnhancedGenerationResult>(
  generationFn: () => Promise<T>,
  input: EnhancedGenerationInput
): Promise<T> {
  const loggingService = getSupabaseLoggingService();
  const imageUploader = getSupabaseImageUploader();
  const startTime = Date.now();
  
  console.log('📊 Starting enhanced AI generation with optional image upload...', input.provider);

  try {
    // Call the ORIGINAL generation function - NO CHANGES to the actual generation
    const result = await generationFn();
    
    const endTime = Date.now();
    const generationTime = endTime - startTime;
    
    console.log('✅ Generation completed successfully, logging with optional image upload...');

    // OPTIONAL: Try to upload images (non-blocking, won't break anything if it fails)
    let finalInputImageUrl = input.imageData ? `data:image/jpeg;base64,${input.imageData}` : undefined;
    let finalOutputImageUrl = result.imageUrl;
    let thumbnailUrl: string | undefined;

    if (imageUploader.isReady()) {
      try {
        const generationId = `gen_${Date.now()}_${input.provider}`;
        const uploadResult = await imageUploader.uploadGenerationImages({
          generationId,
          provider: input.provider,
          inputImageUrl: finalInputImageUrl,
          outputImageUrl: result.imageUrl
        });

        // Use uploaded URLs if successful, otherwise keep original URLs
        finalInputImageUrl = uploadResult.inputImageUrl;
        finalOutputImageUrl = uploadResult.outputImageUrl;
        thumbnailUrl = uploadResult.thumbnailUrl;

        console.log('✅ Images uploaded to Supabase storage successfully');
      } catch (uploadError) {
        console.warn('⚠️ Image upload failed (non-critical), continuing with generation:', uploadError);
      }
    } else {
      console.log('⚠️ Image uploader not ready, skipping upload (non-critical)');
    }

    // Log the successful generation (with uploaded URLs if available)
    loggingService.logGeneration({
      provider: input.provider,
      modelName: input.modelName || input.provider,
      inputPrompt: input.prompt,
      inputImageUrl: finalInputImageUrl,
      outputImageUrl: finalOutputImageUrl,
      style: input.style,
      generationTimeMs: generationTime,
      success: true,
      metadata: {
        description: result.description,
        geminiPrompt: result.geminiPrompt,
        thumbnail_url: thumbnailUrl,
        timestamp: new Date().toISOString(),
      }
    }).catch(error => {
      console.warn('⚠️ Failed to log generation to Supabase (non-critical):', error);
    });

    // Log usage for cost tracking
    loggingService.logUsage({
      provider: input.provider,
      modelName: input.modelName || input.provider,
      operation: 'generation',
      cost: getCostEstimate(input.provider, input.modelName),
      requestData: {
        prompt: input.prompt,
        style: input.style
      },
      responseData: {
        imageUrl: finalOutputImageUrl,
        description: result.description
      }
    }).catch(error => {
      console.warn('⚠️ Failed to log usage to Supabase (non-critical):', error);
    });

    // Return the EXACT same result as the original function, but with potentially uploaded URLs
    return {
      ...result,
      imageUrl: finalOutputImageUrl
    } as T;

  } catch (error) {
    const endTime = Date.now();
    const generationTime = endTime - startTime;
    
    console.error('❌ Generation failed, logging error...');

    // Log the failed generation (basic logging only, no image upload)
    loggingService.logGeneration({
      provider: input.provider,
      modelName: input.modelName || input.provider,
      inputPrompt: input.prompt,
      outputImageUrl: 'failed',
      style: input.style,
      generationTimeMs: generationTime,
      success: false,
      errorMessage: error instanceof Error ? error.message : 'Unknown error',
      metadata: {
        timestamp: new Date().toISOString(),
      }
    }).catch(logError => {
      console.warn('⚠️ Failed to log error to Supabase (non-critical):', logError);
    });

    // Re-throw the EXACT same error - no changes to error handling
    throw error;
  }
}

/**
 * Get cost estimate for different providers
 */
function getCostEstimate(provider: string, modelName?: string): number {
  switch (provider) {
    case 'gemini':
      if (modelName === 'gemini-2.5-flash-image-preview') {
        return 0.002;
      }
      return 0.001;
    case 'seedream':
      return 0.01;
    case 'vertex':
      return 0.005;
    case 'openai':
      return 0.04;
    default:
      return 0;
  }
}

export default enhancedLoggedGeneration;
