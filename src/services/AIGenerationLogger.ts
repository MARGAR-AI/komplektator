import { getSupabaseLoggingService } from './SupabaseLoggingService';

/**
 * AI GENERATION LOGGER
 * 
 * This service wraps around existing AI generation functions
 * to add Supabase logging WITHOUT modifying the original functions.
 * 
 * CRITICAL: This does NOT change how generation works - it only adds logging.
 */

export interface GenerationResult {
  imageUrl: string;
  description: string;
  geminiPrompt: string;
}

export interface GenerationInput {
  provider: string;
  modelName?: string;
  prompt: string;
  imageData?: string;
  style?: string;
}

/**
 * Wraps any AI generation function with Supabase logging
 * 
 * @param generationFn - The original generation function (e.g., generateWithGeminiFlash)
 * @param input - Generation input parameters
 * @returns The same result as the original function, but with logging
 */
export async function loggedGeneration<T extends GenerationResult>(
  generationFn: () => Promise<T>,
  input: GenerationInput
): Promise<T> {
  const loggingService = getSupabaseLoggingService();
  const startTime = Date.now();
  
  console.log('📊 Starting logged AI generation...', input.provider);

  try {
    // Call the ORIGINAL generation function - NO CHANGES to the actual generation
    const result = await generationFn();
    
    const endTime = Date.now();
    const generationTime = endTime - startTime;
    
    console.log('✅ Generation completed successfully, logging to Supabase...');

    // Log the successful generation (async, non-blocking)
    loggingService.logGeneration({
      provider: input.provider,
      modelName: input.modelName || input.provider,
      inputPrompt: input.prompt,
      inputImageUrl: input.imageData ? `data:image/jpeg;base64,${input.imageData}` : undefined,
      outputImageUrl: result.imageUrl,
      style: input.style,
      generationTimeMs: generationTime,
      success: true,
      metadata: {
        description: result.description,
        geminiPrompt: result.geminiPrompt,
        timestamp: new Date().toISOString(),
      }
    }).catch(error => {
      console.warn('⚠️ Failed to log generation to Supabase (non-critical):', error);
    });

    // Log usage for cost tracking (async, non-blocking)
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
        imageUrl: result.imageUrl,
        description: result.description
      }
    }).catch(error => {
      console.warn('⚠️ Failed to log usage to Supabase (non-critical):', error);
    });

    // Return the EXACT same result as the original function
    return result;

  } catch (error) {
    const endTime = Date.now();
    const generationTime = endTime - startTime;
    
    console.error('❌ Generation failed, logging error to Supabase...');

    // Log the failed generation (async, non-blocking)
    loggingService.logGeneration({
      provider: input.provider,
      modelName: input.modelName || input.provider,
      inputPrompt: input.prompt,
      outputImageUrl: 'failed', // Required field, use placeholder for failed generations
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

export default loggedGeneration;
