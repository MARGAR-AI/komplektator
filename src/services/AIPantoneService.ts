import { GeminiFlashImageService } from './GeminiFlashImageService';

export interface PantoneColorSuggestion {
  id: string;
  pantoneCode: string;
  name: string;
  hex: string;
  rgb: { r: number; g: number; b: number };
  reason: string;
  confidence: number;
}

export interface ColorAnalysisResult {
  success: boolean;
  dominantColors: PantoneColorSuggestion[];
  suggestedReplacements: PantoneColorSuggestion[];
  harmonicColors: PantoneColorSuggestion[];
  error?: string;
}

/**
 * AI-POWERED PANTONE COLOR ANALYSIS AND SUGGESTIONS
 * 
 * Uses Gemini 2.5 Flash Image Preview to analyze colors and suggest
 * professional Pantone color replacements and harmonies.
 */
export class AIPantoneService {
  private geminiService: GeminiFlashImageService;

  constructor(apiKey?: string) {
    this.geminiService = new GeminiFlashImageService(apiKey);
  }

  /**
   * Analyze image colors and suggest Pantone alternatives
   */
  async analyzeColorsAndSuggestPantone(
    imageData: string, 
    targetArea?: { x: number; y: number; width: number; height: number },
    mimeType: string = 'image/jpeg'
  ): Promise<ColorAnalysisResult> {
    try {
      console.log('🎨 AI Pantone Analysis: Analyzing colors for professional suggestions...');

      const areaPrompt = targetArea 
        ? `Focus on the area at ${targetArea.x}%, ${targetArea.y}% with size ${targetArea.width}% x ${targetArea.height}%.`
        : 'Analyze the entire image.';

      const prompt = `Analyze the colors in this image and provide professional Pantone color suggestions. ${areaPrompt}

Please identify:
1. DOMINANT COLORS: The 3-5 most prominent colors currently in the image
2. SUGGESTED REPLACEMENTS: Professional Pantone alternatives that would improve the image
3. HARMONIC COLORS: Pantone colors that would complement the existing palette

For each color, provide:
- Pantone code (e.g., "PANTONE 18-1664 TPX")
- Color name (e.g., "Aurora Red")
- Hex code (e.g., "#C74375")
- RGB values
- Reason for suggestion
- Confidence level (0-100%)

Format as JSON:
{
  "dominantColors": [
    {
      "pantoneCode": "PANTONE 18-1664 TPX",
      "name": "Aurora Red",
      "hex": "#C74375",
      "rgb": {"r": 199, "g": 67, "b": 117},
      "reason": "Primary accent color in the composition",
      "confidence": 85
    }
  ],
  "suggestedReplacements": [...],
  "harmonicColors": [...]
}

Focus on professional, commercially viable Pantone colors that would enhance the visual appeal.`;

      const response = await this.geminiService.generateContent({
        prompt: prompt,
        imageData: imageData,
        mimeType: mimeType
      });

      if (!response.success) {
        return {
          success: false,
          dominantColors: [],
          suggestedReplacements: [],
          harmonicColors: [],
          error: response.error
        };
      }

      // Parse the JSON response
      try {
        const content = response.content || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        
        if (!jsonMatch) {
          throw new Error('No JSON found in response');
        }

        const parsed = JSON.parse(jsonMatch[0]);
        
        const parseColorArray = (colors: any[]): PantoneColorSuggestion[] => {
          return (colors || []).map((color: any, index: number) => ({
            id: `pantone-${index}-${Date.now()}`,
            pantoneCode: color.pantoneCode || 'PANTONE Unknown',
            name: color.name || 'Unknown Color',
            hex: color.hex || '#000000',
            rgb: {
              r: color.rgb?.r || 0,
              g: color.rgb?.g || 0,
              b: color.rgb?.b || 0
            },
            reason: color.reason || 'AI suggested color',
            confidence: Math.min(100, Math.max(0, color.confidence || 0))
          }));
        };

        const result: ColorAnalysisResult = {
          success: true,
          dominantColors: parseColorArray(parsed.dominantColors),
          suggestedReplacements: parseColorArray(parsed.suggestedReplacements),
          harmonicColors: parseColorArray(parsed.harmonicColors)
        };

        console.log('✅ AI Pantone Analysis: Found', 
          result.dominantColors.length, 'dominant,',
          result.suggestedReplacements.length, 'replacements,',
          result.harmonicColors.length, 'harmonic colors'
        );
        
        return result;

      } catch (parseError) {
        console.error('❌ Failed to parse Pantone analysis response:', parseError);
        return {
          success: false,
          dominantColors: [],
          suggestedReplacements: [],
          harmonicColors: [],
          error: 'Failed to parse AI color analysis'
        };
      }

    } catch (error) {
      console.error('❌ AI Pantone Analysis error:', error);
      return {
        success: false,
        dominantColors: [],
        suggestedReplacements: [],
        harmonicColors: [],
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Get color harmony suggestions for a specific Pantone color
   */
  async getColorHarmony(pantoneCode: string): Promise<PantoneColorSuggestion[]> {
    try {
      console.log('🌈 AI Color Harmony: Finding colors that work with', pantoneCode);

      const prompt = `For the Pantone color "${pantoneCode}", suggest 4-6 harmonious Pantone colors that would work well together in professional design. Include:

1. Complementary colors
2. Analogous colors  
3. Triadic colors
4. Split-complementary colors

Format as JSON array:
[
  {
    "pantoneCode": "PANTONE code",
    "name": "Color name",
    "hex": "#hexcode",
    "rgb": {"r": 0, "g": 0, "b": 0},
    "reason": "Why this color harmonizes well",
    "confidence": 90
  }
]`;

      const response = await this.geminiService.generateContent({
        prompt: prompt,
        imageData: '', // No image needed for color harmony
        mimeType: 'image/jpeg'
      });

      if (!response.success) {
        return [];
      }

      try {
        const content = response.content || '';
        const jsonMatch = content.match(/\[[\s\S]*\]/);
        
        if (!jsonMatch) {
          return [];
        }

        const parsed = JSON.parse(jsonMatch[0]);
        
        return parsed.map((color: any, index: number) => ({
          id: `harmony-${index}-${Date.now()}`,
          pantoneCode: color.pantoneCode || 'PANTONE Unknown',
          name: color.name || 'Unknown Color',
          hex: color.hex || '#000000',
          rgb: {
            r: color.rgb?.r || 0,
            g: color.rgb?.g || 0,
            b: color.rgb?.b || 0
          },
          reason: color.reason || 'Harmonic color suggestion',
          confidence: Math.min(100, Math.max(0, color.confidence || 0))
        }));

      } catch (parseError) {
        console.error('❌ Failed to parse color harmony response:', parseError);
        return [];
      }

    } catch (error) {
      console.error('❌ AI Color Harmony error:', error);
      return [];
    }
  }
}

export default AIPantoneService;
