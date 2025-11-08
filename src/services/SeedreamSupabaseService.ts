import { getSupabaseImageUploader } from './SupabaseImageUploader';

/**
 * SEEDREAM SERVICE WITH SUPABASE - ONLY FOR SEEDREAM
 * 
 * This service ONLY works when SeeDream is selected.
 * Does NOT interfere with Gemini or any other services.
 */
export class SeedreamSupabaseService {
  private seedreamApiUrl: string;
  private imageUploader;

  constructor() {
    // Use proxy server to avoid CORS issues
    this.seedreamApiUrl = 'http://localhost:3007/generate-image';
    this.imageUploader = getSupabaseImageUploader();
  }

  /**
   * Generate lifestyle photography using SeeDream with Supabase public URLs
   */
  async generateLifestylePhotography(
    productImageBase64: string, 
    analysisPrompt: string, 
    style: string
  ): Promise<string> {
    try {
      console.log('🚀 SEEDREAM WITH SUPABASE: Starting generation...');
      
      if (!this.imageUploader.isReady()) {
        throw new Error('Supabase image uploader not ready - cannot get public URLs for SeeDream');
      }

      // Upload the actual user's image to Supabase to get public JPG URL
      const timestamp = Date.now();
      const inputFileName = `seedream_input_${timestamp}`;
      const inputImageData = productImageBase64.startsWith('data:') 
        ? productImageBase64 
        : `data:image/jpeg;base64,${productImageBase64}`;

      console.log('📤 Uploading user image to Supabase for public JPG URL...');
      
      // Upload to Supabase and get public JPG URL
      const publicImageUrl = await this.imageUploader.uploadImage(
        inputImageData,
        inputFileName,
        'images', // Use images bucket for input
        'jpg' // Force JPG extension for SeeDream
      );

      if (!publicImageUrl) {
        throw new Error('Failed to upload image to Supabase - cannot get public URL for SeeDream');
      }

      console.log('✅ Got public JPG URL:', publicImageUrl);

      // Use proxy server to avoid CORS issues
      const response = await fetch(this.seedreamApiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          imageUrl: publicImageUrl, // SUPABASE PUBLIC JPG URL!
          prompt: analysisPrompt,
          style: style
        })
      });

      console.log('📊 SeeDream API response status:', response.status);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ SeeDream API Error:', errorText);
        throw new Error(`SeeDream API error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      console.log('✅ SeeDream Proxy responded successfully');
      
      if (data.success && data.imageUrl) {
        console.log('🎉 SUCCESS! SeeDream generated image using Supabase public JPG URL!');
        return data.imageUrl;
      }
      
      if (data.error) {
        throw new Error(`SeeDream generation failed: ${data.error}`);
      }
      
      throw new Error('SeeDream Proxy returned no image URL');

    } catch (error) {
      console.error('❌ SeedreamSupabaseService error:', error);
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
      return 'Supabase not ready - cannot provide public URLs for SeeDream';
    }
    return 'Ready to generate with SeeDream using Supabase public JPG URLs';
  }
}

export default SeedreamSupabaseService;
