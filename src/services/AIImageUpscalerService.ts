import { supabase } from '../../supabase-config';

/**
 * AI Image Upscaler Service
 * Uses Replicate's Real-ESRGAN model for professional 4K/8K upscaling
 * 
 * Cost: ~$0.002-0.005 per image
 * Speed: 2-5 seconds depending on size
 * Quality: Excellent for product photography
 */

export type UpscaleLevel = '2x' | '4x' | '8x';

export interface UpscaleOptions {
  scale: UpscaleLevel;
  face_enhance?: boolean; // For product photos with people
  tile?: number; // For very large images (helps with memory)
}

export interface UpscaleResult {
  success: boolean;
  originalUrl: string;
  upscaledUrl: string;
  scale: UpscaleLevel;
  originalDimensions: { width: number; height: number };
  upscaledDimensions: { width: number; height: number };
  processingTime: number;
  cost?: number;
  error?: string;
}

export class AIImageUpscalerService {
  private proxyServerUrl: string;

  constructor() {
    // Use local proxy server to avoid CORS issues
    this.proxyServerUrl = 'http://localhost:3004';
    console.log('✅ AI Image Upscaler Service initialized with proxy server');
  }

  /**
   * Check if service is ready to use
   */
  isReady(): boolean {
    return true; // Server availability will be checked on first request
  }

  /**
   * Upscale an image using Real-ESRGAN
   * Supports 2x, 4x, and 8x upscaling
   */
  async upscaleImage(
    imageUrl: string,
    options: UpscaleOptions
  ): Promise<UpscaleResult> {
    const startTime = Date.now();

    try {
      console.log('🔍 Starting image upscaling...');
      console.log('📸 Original image:', imageUrl);
      console.log('📊 Scale:', options.scale);

      // Get original image dimensions
      const originalDimensions = await this.getImageDimensions(imageUrl);
      console.log('📏 Original dimensions:', originalDimensions);

      // Calculate expected output dimensions
      const scaleMultiplier = parseInt(options.scale.replace('x', ''));
      const upscaledDimensions = {
        width: originalDimensions.width * scaleMultiplier,
        height: originalDimensions.height * scaleMultiplier,
      };

      console.log('📏 Expected upscaled dimensions:', upscaledDimensions);

      // Call proxy server to avoid CORS
      console.log('🚀 Calling Replicate via proxy server...');
      
      const response = await fetch(`${this.proxyServerUrl}/upscale`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          imageUrl,
          scale: scaleMultiplier,
        }),
      });

      if (!response.ok) {
        throw new Error(`Proxy server error: ${response.statusText}`);
      }

      const data = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Upscaling failed');
      }

      const output = data.upscaledUrl;

      console.log('✅ Upscaling complete!');
      console.log('🔗 Upscaled image URL:', output);

      const processingTime = Date.now() - startTime;
      console.log(`⏱️ Processing time: ${processingTime}ms`);

      // Estimate cost (Real-ESRGAN is ~$0.002-0.005 per run)
      const estimatedCost = 0.003;

      return {
        success: true,
        originalUrl: imageUrl,
        upscaledUrl: output,
        scale: options.scale,
        originalDimensions,
        upscaledDimensions,
        processingTime,
        cost: estimatedCost,
      };

    } catch (error: any) {
      console.error('❌ Image upscaling failed:', error);
      
      const processingTime = Date.now() - startTime;
      
      return {
        success: false,
        originalUrl: imageUrl,
        upscaledUrl: '',
        scale: options.scale,
        originalDimensions: { width: 0, height: 0 },
        upscaledDimensions: { width: 0, height: 0 },
        processingTime,
        error: error.message || 'Unknown error occurred',
      };
    }
  }

  /**
   * Upscale image and auto-save to Supabase storage
   */
  async upscaleAndSave(
    imageUrl: string,
    productId: string,
    options: UpscaleOptions,
    mediaType: 'input_photo' | 'product_image' | 'lifestyle_image' = 'lifestyle_image'
  ): Promise<UpscaleResult & { savedUrl?: string; mediaId?: string }> {
    console.log('📤 Upscaling and saving to Supabase...');

    // Step 1: Upscale the image
    const result = await this.upscaleImage(imageUrl, options);

    if (!result.success) {
      return result;
    }

    try {
      // Step 2: Download the upscaled image from Replicate
      console.log('⬇️ Downloading upscaled image...');
      const response = await fetch(result.upscaledUrl);
      const blob = await response.blob();

      // Step 3: Upload to Supabase storage
      console.log('📤 Uploading to Supabase...');
      const fileName = `upscaled_${options.scale}_${Date.now()}.png`;
      const filePath = `products/${productId}/${mediaType}/${fileName}`;

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('images')
        .upload(filePath, blob, {
          contentType: 'image/png',
          upsert: false,
        });

      if (uploadError) {
        console.error('❌ Upload error:', uploadError);
        throw uploadError;
      }

      console.log('✅ Uploaded to:', uploadData.path);

      // Step 4: Get public URL
      const { data: urlData } = supabase.storage
        .from('images')
        .getPublicUrl(filePath);

      const savedUrl = urlData.publicUrl;
      console.log('🔗 Public URL:', savedUrl);

      // Step 5: Create media record in database
      console.log('💾 Creating media record...');
      const { data: mediaData, error: mediaError } = await supabase
        .from('product_media')
        .insert([{
          product_id: productId,
          media_type: mediaType,
          file_url: savedUrl,
          file_name: fileName,
          file_size: blob.size,
          mime_type: 'image/png',
          is_main: false,
          alt_text: `${mediaType} - upscaled ${options.scale}`,
          tags: [mediaType, 'upscaled', options.scale, 'ai_enhanced'],
          sort_order: 0,
          metadata: {
            upscale_info: {
              scale: options.scale,
              original_url: imageUrl,
              original_dimensions: result.originalDimensions,
              upscaled_dimensions: result.upscaledDimensions,
              processing_time_ms: result.processingTime,
              cost: result.cost,
              model: 'Real-ESRGAN',
              provider: 'Replicate',
              created_at: new Date().toISOString(),
            }
          }
        }])
        .select()
        .single();

      if (mediaError) {
        console.error('❌ Database error:', mediaError);
        throw mediaError;
      }

      console.log('✅ Media record created:', mediaData.id);

      return {
        ...result,
        savedUrl,
        mediaId: mediaData.id,
      };

    } catch (error: any) {
      console.error('❌ Error saving upscaled image:', error);
      // Return the upscale result even if saving fails
      return {
        ...result,
        error: `Upscaling succeeded but saving failed: ${error.message}`,
      };
    }
  }

  /**
   * Get image dimensions from URL
   */
  private async getImageDimensions(imageUrl: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      
      img.onload = () => {
        resolve({
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
      };

      img.onerror = () => {
        reject(new Error('Failed to load image for dimension detection'));
      };

      img.src = imageUrl;
    });
  }

  /**
   * Batch upscale multiple images
   */
  async upscaleBatch(
    images: Array<{ url: string; productId: string }>,
    options: UpscaleOptions,
    progressCallback?: (current: number, total: number, result: UpscaleResult) => void
  ): Promise<UpscaleResult[]> {
    console.log(`📦 Starting batch upscale of ${images.length} images...`);
    
    const results: UpscaleResult[] = [];

    for (let i = 0; i < images.length; i++) {
      const { url, productId } = images[i];
      console.log(`🔄 Processing image ${i + 1}/${images.length}...`);

      try {
        const result = await this.upscaleAndSave(url, productId, options);
        results.push(result);

        if (progressCallback) {
          progressCallback(i + 1, images.length, result);
        }

        // Small delay to avoid rate limiting
        if (i < images.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      } catch (error: any) {
        console.error(`❌ Error processing image ${i + 1}:`, error);
        results.push({
          success: false,
          originalUrl: url,
          upscaledUrl: '',
          scale: options.scale,
          originalDimensions: { width: 0, height: 0 },
          upscaledDimensions: { width: 0, height: 0 },
          processingTime: 0,
          error: error.message,
        });
      }
    }

    console.log(`✅ Batch upscale complete: ${results.filter(r => r.success).length}/${images.length} successful`);
    return results;
  }

  /**
   * Get estimated cost for upscaling
   */
  getEstimatedCost(imageCount: number, scale: UpscaleLevel): number {
    // Real-ESRGAN on Replicate: ~$0.003 per image
    const baseCost = 0.003;
    
    // Slightly higher cost for 8x due to longer processing
    const scaleCostMultiplier = scale === '8x' ? 1.5 : 1.0;
    
    return imageCount * baseCost * scaleCostMultiplier;
  }

  /**
   * Get recommended scale based on original dimensions
   */
  getRecommendedScale(width: number, height: number): UpscaleLevel {
    const maxDimension = Math.max(width, height);

    if (maxDimension < 512) {
      return '8x'; // Very small image, can go 8x
    } else if (maxDimension < 1024) {
      return '4x'; // Small image, 4x is good
    } else if (maxDimension < 2048) {
      return '2x'; // Medium image, 2x is enough
    } else {
      return '2x'; // Already large, just enhance
    }
  }
}

// Export singleton instance
export const aiImageUpscalerService = new AIImageUpscalerService();

// Export factory function
export const createAIImageUpscalerService = (): AIImageUpscalerService => {
  return new AIImageUpscalerService();
};

