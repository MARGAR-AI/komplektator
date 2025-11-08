import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * SEPARATE IMAGE UPLOADER SERVICE
 * 
 * This service ONLY handles image uploads to Supabase storage.
 * It does NOT interfere with AI generation or logging.
 * It's completely OPTIONAL - if it fails, everything else still works.
 */
export class SupabaseImageUploader {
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
        console.log('⚠️ Supabase credentials not found - image upload will be disabled');
        return;
      }

      this.supabase = createClient(supabaseUrl, supabaseAnonKey);
      this.isInitialized = true;
      console.log('✅ Supabase image uploader initialized');
    } catch (error) {
      console.error('❌ Failed to initialize Supabase image uploader:', error);
      this.isInitialized = false;
    }
  }

  /**
   * Upload image with custom file extension (e.g., .jpg for SeeDream)
   */
  async uploadImage(
    imageData: string, 
    fileName: string, 
    bucket: string = 'generated-images',
    forceExtension?: string
  ): Promise<string | null> {
    if (!this.isInitialized || !this.supabase) {
      console.log('⚠️ Supabase not initialized - skipping image upload (non-critical)');
      return null;
    }

    try {
      // Apply custom extension if specified (e.g., for SeeDream JPG requirement)
      let finalFileName = fileName;
      if (forceExtension) {
        const nameWithoutExt = fileName.replace(/\.[^/.]+$/, '');
        finalFileName = `${nameWithoutExt}.${forceExtension}`;
      }

      // Convert base64 to blob
      const base64Data = imageData.startsWith('data:') ? imageData.split(',')[1] : imageData;
      const byteCharacters = atob(base64Data);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      
      // Determine MIME type based on extension
      const mimeType = forceExtension === 'jpg' || forceExtension === 'jpeg' 
        ? 'image/jpeg' 
        : 'image/png';
      
      const blob = new Blob([byteArray], { type: mimeType });

      console.log(`📤 Uploading ${finalFileName} to ${bucket} bucket...`);
      
      const { data, error } = await this.supabase.storage
        .from(bucket)
        .upload(finalFileName, blob, {
          cacheControl: '3600',
          upsert: true
        });

      if (error) {
        console.error('❌ Failed to upload image to Supabase (non-critical):', error);
        return null;
      }

      // Get public URL
      const { data: urlData } = this.supabase.storage
        .from(bucket)
        .getPublicUrl(finalFileName);

      console.log(`✅ Image uploaded successfully: ${urlData.publicUrl}`);
      return urlData.publicUrl;
    } catch (error) {
      console.error('❌ Error uploading image (non-critical):', error);
      return null;
    }
  }

  /**
   * Upload images for a generation (input + output + thumbnail)
   * Returns updated URLs or original URLs if upload fails
   */
  async uploadGenerationImages(data: {
    generationId: string;
    provider: string;
    inputImageUrl?: string;
    outputImageUrl: string;
  }): Promise<{
    inputImageUrl?: string;
    outputImageUrl: string;
    thumbnailUrl?: string;
  }> {
    const timestamp = Date.now();
    const baseId = `${data.generationId}_${timestamp}`;
    
    // Determine if we need JPG extension (for SeeDream compatibility)
    const useJpgExtension = data.provider === 'seedream';
    const extension = useJpgExtension ? 'jpg' : 'png';

    let uploadedInputUrl = data.inputImageUrl;
    let uploadedOutputUrl = data.outputImageUrl;
    let thumbnailUrl: string | undefined;

    try {
      // Upload input image (if base64)
      if (data.inputImageUrl && data.inputImageUrl.startsWith('data:')) {
        const inputFileName = `input_${baseId}`;
        uploadedInputUrl = await this.uploadImage(
          data.inputImageUrl, 
          inputFileName, 
          'images',
          'png' // Input images stay as PNG
        ) || data.inputImageUrl;
      }

      // Upload output image (if base64)
      if (data.outputImageUrl && data.outputImageUrl.startsWith('data:')) {
        const outputFileName = `generated_${baseId}`;
        uploadedOutputUrl = await this.uploadImage(
          data.outputImageUrl, 
          outputFileName, 
          'generated-images',
          extension // Use JPG for SeeDream, PNG for others
        ) || data.outputImageUrl;

        // Create thumbnail
        const thumbFileName = `thumb_${baseId}`;
        thumbnailUrl = await this.uploadImage(
          data.outputImageUrl, 
          thumbFileName, 
          'thumbnails',
          extension // Match the main image extension
        ) || undefined;
      }

      return {
        inputImageUrl: uploadedInputUrl,
        outputImageUrl: uploadedOutputUrl,
        thumbnailUrl
      };

    } catch (error) {
      console.error('❌ Error in uploadGenerationImages (non-critical):', error);
      // Return original URLs if upload fails
      return {
        inputImageUrl: data.inputImageUrl,
        outputImageUrl: data.outputImageUrl,
        thumbnailUrl: undefined
      };
    }
  }

  /**
   * Check if uploader is ready
   */
  isReady(): boolean {
    return this.isInitialized && this.supabase !== null;
  }
}

// Singleton instance
let supabaseImageUploader: SupabaseImageUploader | null = null;

export function getSupabaseImageUploader(): SupabaseImageUploader {
  if (!supabaseImageUploader) {
    supabaseImageUploader = new SupabaseImageUploader();
  }
  return supabaseImageUploader;
}

export default SupabaseImageUploader;
