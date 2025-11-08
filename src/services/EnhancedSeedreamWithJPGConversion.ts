import { getSupabaseImageUploader } from './SupabaseImageUploader';
import { ImageFormatConverter } from './ImageFormatConverter';

/**
 * ENHANCED SEEDREAM WITH PROPER JPG CONVERSION
 * 
 * This service:
 * 1. Properly converts images to JPG format (not just renames)
 * 2. Uploads to Supabase for public JPG URLs
 * 3. Sends proper JPG URLs to SeeDream API
 * 
 * Fixes the "UnsupportedImageFormat" error.
 */
export class EnhancedSeedreamWithJPGConversion {
  private seedreamApiUrl: string;
  private imageUploader;

  constructor() {
    // Use the EXACT BytePlus endpoint from documentation
    this.seedreamApiUrl = 'https://ark.ap-southeast.bytepluses.com/api/v3/images/generations';
    this.imageUploader = getSupabaseImageUploader();
  }

  /**
   * Generate lifestyle photography with proper JPG conversion
   */
  async generateLifestylePhotography(
    productImageBase64: string, 
    analysisPrompt: string, 
    style: string
  ): Promise<string> {
    try {
      console.log('🚀 ENHANCED SEEDREAM WITH PROPER JPG CONVERSION!');
      
      if (!this.imageUploader.isReady()) {
        throw new Error('Supabase image uploader not ready');
      }

      // STEP 1: Convert image to proper JPG format
      console.log('🔄 STEP 1: Converting image to proper JPG format...');
      
      const inputImageData = productImageBase64.startsWith('data:') 
        ? productImageBase64 
        : `data:image/png;base64,${productImageBase64}`;
      
      const jpgDataUrl = await ImageFormatConverter.convertToJPG(inputImageData, 0.95);
      
      if (!ImageFormatConverter.isValidJPG(jpgDataUrl)) {
        throw new Error('JPG conversion failed - invalid format');
      }
      
      console.log('✅ STEP 1 SUCCESS: Image converted to proper JPG format');

      // STEP 2: Upload JPG to Supabase for public URL
      console.log('📤 STEP 2: Uploading JPG to Supabase...');
      
      const timestamp = Date.now();
      const inputFileName = `seedream_jpg_${timestamp}`;
      
      const publicImageUrl = await this.imageUploader.uploadImage(
        jpgDataUrl,
        inputFileName,
        'images',
        'jpg'
      );

      if (!publicImageUrl) {
        throw new Error('Failed to upload JPG to Supabase');
      }

      console.log('✅ STEP 2 SUCCESS: JPG uploaded, public URL:', publicImageUrl);

      // STEP 3: Send JPG URL to SeeDream API
      console.log('🎨 STEP 3: Sending proper JPG URL to SeeDream...');
      
      const response = await fetch(this.seedreamApiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer aafa9c08-d684-4e26-ac89-3df469244de5`
        },
        body: JSON.stringify({
          model: 'seedream-4-0-250828',
          prompt: `Generate a professional ${style} lifestyle product photography scene. ${analysisPrompt}`,
          image: publicImageUrl, // PROPER JPG URL FROM SUPABASE!
          sequential_image_generation: 'disabled',
          response_format: 'url',
          size: '2K',
          stream: false,
          watermark: false
        })
      });

      console.log('📊 SeeDream API response status:', response.status);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ SeeDream API Error:', errorText);
        throw new Error(`SeeDream API error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      console.log('✅ SeeDream API responded successfully');
      
      if (data.data && data.data.length > 0 && data.data[0].url) {
        console.log('🎉 SUCCESS! SeeDream generated image with proper JPG conversion!');
        return data.data[0].url;
      }
      
      if (data.error) {
        throw new Error(`SeeDream generation failed: ${JSON.stringify(data.error)}`);
      }
      
      throw new Error('SeeDream API returned no image URL');

    } catch (error) {
      console.error('❌ Enhanced SeeDream with JPG conversion error:', error);
      throw error;
    }
  }

  /**
   * Generate using direct URL conversion (for testing with Supabase URLs)
   */
  async generateWithUrl(
    imageUrl: string,
    analysisPrompt: string, 
    style: string
  ): Promise<string> {
    try {
      console.log('🚀 ENHANCED SEEDREAM: Converting URL to proper JPG...');
      
      // Convert URL to JPG
      const jpgDataUrl = await ImageFormatConverter.convertUrlToJPG(imageUrl, 0.95);
      const jpgBase64 = ImageFormatConverter.getBase64Data(jpgDataUrl);
      
      // Use the main method
      return await this.generateLifestylePhotography(jpgBase64, analysisPrompt, style);
      
    } catch (error) {
      console.error('❌ URL generation error:', error);
      throw error;
    }
  }

  /**
   * Test if the service is ready
   */
  isReady(): boolean {
    return this.imageUploader.isReady();
  }

  /**
   * Get service status
   */
  getStatus(): string {
    if (!this.imageUploader.isReady()) {
      return 'Supabase not ready';
    }
    return 'Ready for SeeDream generation with proper JPG conversion';
  }
}

export default EnhancedSeedreamWithJPGConversion;
