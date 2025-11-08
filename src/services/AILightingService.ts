import { GeminiFlashImageService } from './GeminiFlashImageService';

export interface LightingAdjustment {
  id: string;
  type: 'time-of-day' | 'artificial-lighting' | 'mood' | 'saturation';
  name: string;
  description: string;
  parameters: any;
}

export interface LightingResult {
  success: boolean;
  imageUrl?: string;
  description?: string;
  error?: string;
}

/**
 * AI-POWERED LIGHTING AND ATMOSPHERE SERVICE
 * 
 * Uses Gemini 2.5 Flash Image Preview to modify lighting conditions,
 * time of day, mood, and saturation in images.
 */
export class AILightingService {
  private geminiService: GeminiFlashImageService;

  constructor(apiKey?: string) {
    this.geminiService = new GeminiFlashImageService(apiKey);
  }

  /**
   * Change time of day (morning, noon, evening, night)
   */
  async changeTimeOfDay(
    imageData: string,
    targetTime: 'morning' | 'noon' | 'evening' | 'night' | 'golden-hour' | 'blue-hour',
    mimeType: string = 'image/jpeg'
  ): Promise<LightingResult> {
    try {
      console.log('🌅 AI Time Change: Changing to', targetTime);

      const timePrompts = {
        'morning': 'Transform this image to morning lighting with soft, warm natural light streaming through windows. Add gentle shadows and fresh, bright atmosphere typical of early morning (7-9 AM).',
        'noon': 'Transform this image to bright noon lighting with strong, direct natural light. Add sharp shadows and high contrast typical of midday sun (12-2 PM).',
        'evening': 'Transform this image to warm evening lighting with golden, cozy light. Add warm artificial lighting and the soft glow typical of late afternoon/early evening (5-7 PM).',
        'night': 'Transform this image to nighttime with artificial indoor lighting. Add warm lamp light, darker shadows, and cozy nighttime atmosphere.',
        'golden-hour': 'Transform this image to golden hour lighting with warm, golden sunlight. Add dramatic, beautiful golden glow and long shadows typical of sunset/sunrise.',
        'blue-hour': 'Transform this image to blue hour lighting with deep blue ambient light and warm artificial lighting creating beautiful contrast.'
      };

      const prompt = `${timePrompts[targetTime]}

Maintain all objects and composition exactly as they are. Only change the lighting, shadows, and color temperature to match the new time of day. Create a natural, realistic lighting transformation that looks professionally lit.

Generate a new version of this image with the specified lighting conditions.`;

      const response = await this.geminiService.generateContent({
        prompt: prompt,
        imageData: imageData,
        mimeType: mimeType
      });

      if (!response.success) {
        return {
          success: false,
          error: response.error
        };
      }

      return {
        success: true,
        imageUrl: response.imageUrl,
        description: `Image transformed to ${targetTime} lighting`
      };

    } catch (error) {
      console.error('❌ AI Time Change error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Add artificial lighting (lamps, spotlights, ambient lighting)
   */
  async addArtificialLighting(
    imageData: string,
    lightingType: 'warm-lamps' | 'cool-spotlights' | 'ambient-glow' | 'dramatic-shadows' | 'soft-diffused',
    intensity: 'subtle' | 'moderate' | 'dramatic',
    mimeType: string = 'image/jpeg'
  ): Promise<LightingResult> {
    try {
      console.log('💡 AI Lighting: Adding', lightingType, 'with', intensity, 'intensity');

      const lightingPrompts = {
        'warm-lamps': 'Add warm table lamps and floor lamps with cozy yellow/orange light. Create soft pools of warm light.',
        'cool-spotlights': 'Add modern cool-toned spotlights and track lighting with crisp white light. Create focused lighting areas.',
        'ambient-glow': 'Add soft ambient lighting that fills the space with gentle, even illumination. Create a welcoming atmosphere.',
        'dramatic-shadows': 'Add dramatic lighting that creates strong shadows and highlights. Create mood and depth.',
        'soft-diffused': 'Add soft, diffused lighting that eliminates harsh shadows. Create even, professional lighting.'
      };

      const intensityPrompts = {
        'subtle': 'Apply subtle lighting changes that enhance without overpowering the existing atmosphere.',
        'moderate': 'Apply moderate lighting changes that clearly improve the ambiance while staying natural.',
        'dramatic': 'Apply dramatic lighting changes that significantly transform the mood and atmosphere.'
      };

      const prompt = `${lightingPrompts[lightingType]} ${intensityPrompts[intensity]}

Maintain all objects, furniture, and people exactly as they are. Only add the specified artificial lighting effects. The lighting should look natural and professionally placed.

Generate a new version of this image with the added artificial lighting.`;

      const response = await this.geminiService.generateContent({
        prompt: prompt,
        imageData: imageData,
        mimeType: mimeType
      });

      if (!response.success) {
        return {
          success: false,
          error: response.error
        };
      }

      return {
        success: true,
        imageUrl: response.imageUrl,
        description: `Added ${lightingType} lighting with ${intensity} intensity`
      };

    } catch (error) {
      console.error('❌ AI Artificial Lighting error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Adjust mood and atmosphere (brighter, darker, more sombre)
   */
  async adjustMood(
    imageData: string,
    moodType: 'brighter' | 'darker' | 'sombre' | 'cheerful' | 'dramatic' | 'peaceful',
    mimeType: string = 'image/jpeg'
  ): Promise<LightingResult> {
    try {
      console.log('🎭 AI Mood: Adjusting to', moodType);

      const moodPrompts = {
        'brighter': 'Make this image brighter and more cheerful. Increase overall brightness, enhance highlights, and create a more uplifting atmosphere.',
        'darker': 'Make this image darker and more moody. Reduce overall brightness, deepen shadows, and create a more intimate atmosphere.',
        'sombre': 'Make this image more sombre and contemplative. Reduce saturation, add subtle darkness, and create a serious, thoughtful mood.',
        'cheerful': 'Make this image more cheerful and lively. Enhance colors, brighten lighting, and create an upbeat, positive atmosphere.',
        'dramatic': 'Make this image more dramatic. Increase contrast, enhance shadows and highlights, and create striking visual impact.',
        'peaceful': 'Make this image more peaceful and calming. Soften lighting, reduce harsh contrasts, and create a serene, relaxing atmosphere.'
      };

      const prompt = `${moodPrompts[moodType]}

Maintain all objects and composition exactly as they are. Only adjust the lighting, contrast, and overall mood/atmosphere to achieve the desired feeling.

Generate a new version of this image with the specified mood adjustment.`;

      const response = await this.geminiService.generateContent({
        prompt: prompt,
        imageData: imageData,
        mimeType: mimeType
      });

      if (!response.success) {
        return {
          success: false,
          error: response.error
        };
      }

      return {
        success: true,
        imageUrl: response.imageUrl,
        description: `Mood adjusted to ${moodType}`
      };

    } catch (error) {
      console.error('❌ AI Mood Adjustment error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Adjust saturation with AI precision
   */
  async adjustSaturation(
    imageData: string,
    level: 'desaturated' | 'natural' | 'enhanced' | 'vibrant' | 'hyper-saturated',
    mimeType: string = 'image/jpeg'
  ): Promise<LightingResult> {
    try {
      console.log('🌈 AI Saturation: Adjusting to', level);

      const saturationPrompts = {
        'desaturated': 'Reduce color saturation to create a more muted, sophisticated look. Keep natural skin tones while reducing overall color intensity.',
        'natural': 'Adjust colors to natural, realistic saturation levels. Ensure colors look true-to-life and professionally balanced.',
        'enhanced': 'Enhance color saturation moderately to make colors more appealing while maintaining realism.',
        'vibrant': 'Increase color saturation significantly to create vibrant, eye-catching colors that pop.',
        'hyper-saturated': 'Maximize color saturation for dramatic, artistic effect with bold, intense colors.'
      };

      const prompt = `${saturationPrompts[level]}

Maintain all objects, lighting, and composition exactly as they are. Only adjust the color saturation levels throughout the image. Ensure the result looks professional and visually appealing.

Generate a new version of this image with the specified saturation adjustment.`;

      const response = await this.geminiService.generateContent({
        prompt: prompt,
        imageData: imageData,
        mimeType: mimeType
      });

      if (!response.success) {
        return {
          success: false,
          error: response.error
        };
      }

      return {
        success: true,
        imageUrl: response.imageUrl,
        description: `Saturation adjusted to ${level}`
      };

    } catch (error) {
      console.error('❌ AI Saturation Adjustment error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
}

export default AILightingService;
