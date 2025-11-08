import { SeedreamSupabaseService } from './SeedreamSupabaseService';

/**
 * ENHANCED SEEDREAM GENERATOR - FIXED VERSION
 * 
 * ONLY uses the working Supabase public JPG URL method.
 * NO MORE localhost fallbacks - they don't work.
 * 
 * This is the PROVEN WORKING version.
 */
export class EnhancedSeedreamGenerator {
  private supabaseService: SeedreamSupabaseService;

  constructor() {
    this.supabaseService = new SeedreamSupabaseService();
  }

  /**
   * Generate using ONLY the working Supabase public JPG URL method
   */
  async generateLifestylePhotography(
    productImageBase64: string, 
    analysisPrompt: string, 
    style: string
  ): Promise<string> {
    console.log('🚀 ENHANCED SEEDREAM: Using ONLY Supabase public JPG URLs (PROVEN WORKING!)');

    // Check if Supabase is ready
    if (!this.supabaseService.isReady()) {
      throw new Error('Supabase service not ready - cannot provide public JPG URLs for SeeDream');
    }

    try {
      console.log('🎨 Calling SeeDream with Supabase public JPG URLs...');
      const result = await this.supabaseService.generateLifestylePhotography(
        productImageBase64,
        analysisPrompt,
        style
      );
      console.log('🎉 SUCCESS: SeeDream worked with Supabase URLs!');
      return result;
    } catch (error) {
      console.error('❌ SeeDream with Supabase failed:', error);
      // NO fallback to localhost - it's broken
      throw error;
    }
  }

  /**
   * Get service status
   */
  getStatus(): string {
    return this.supabaseService.getStatus();
  }

  /**
   * Check if service is ready
   */
  isReady(): boolean {
    return this.supabaseService.isReady();
  }
}

export default EnhancedSeedreamGenerator;