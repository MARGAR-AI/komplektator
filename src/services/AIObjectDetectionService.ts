import { GeminiFlashImageService } from './GeminiFlashImageService';

export interface DetectedObject {
  id: string;
  name: string;
  confidence: number;
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  description: string;
}

export interface ObjectSelectionResult {
  success: boolean;
  objects: DetectedObject[];
  error?: string;
}

/**
 * AI-POWERED OBJECT DETECTION AND SELECTION
 * 
 * Uses Gemini 2.5 Flash Image Preview to detect and identify objects
 * in images for selection and deletion.
 */
export class AIObjectDetectionService {
  private geminiService: GeminiFlashImageService;

  constructor(apiKey?: string) {
    this.geminiService = new GeminiFlashImageService(apiKey);
  }

  /**
   * Detect and identify objects in an image for selection
   */
  async detectObjects(imageData: string, mimeType: string = 'image/jpeg'): Promise<ObjectSelectionResult> {
    try {
      console.log('🔍 AI Object Detection: Analyzing image for selectable objects...');

      const prompt = `Analyze this image and identify all distinct objects, elements, and items that could be selected or removed. For each object, provide:

1. Object name (e.g., "chair", "lamp", "person", "plant", "table")
2. Confidence level (0-100%)
3. Approximate bounding box coordinates as percentages (x, y, width, height from 0-100)
4. Brief description

Format your response as JSON:
{
  "objects": [
    {
      "name": "object_name",
      "confidence": 85,
      "boundingBox": {"x": 10, "y": 20, "width": 30, "height": 40},
      "description": "Brief description"
    }
  ]
}

Focus on identifying objects that users would typically want to select, move, or delete in image editing.`;

      const response = await this.geminiService.generateContent({
        prompt: prompt,
        imageData: imageData,
        mimeType: mimeType
      });

      if (!response.success) {
        return {
          success: false,
          objects: [],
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
        
        if (!parsed.objects || !Array.isArray(parsed.objects)) {
          throw new Error('Invalid objects array in response');
        }

        const detectedObjects: DetectedObject[] = parsed.objects.map((obj: any, index: number) => ({
          id: `object-${index}-${Date.now()}`,
          name: obj.name || 'Unknown Object',
          confidence: Math.min(100, Math.max(0, obj.confidence || 0)),
          boundingBox: {
            x: Math.min(100, Math.max(0, obj.boundingBox?.x || 0)),
            y: Math.min(100, Math.max(0, obj.boundingBox?.y || 0)),
            width: Math.min(100, Math.max(1, obj.boundingBox?.width || 10)),
            height: Math.min(100, Math.max(1, obj.boundingBox?.height || 10))
          },
          description: obj.description || 'Detected object'
        }));

        console.log('✅ AI Object Detection: Found', detectedObjects.length, 'objects');
        
        return {
          success: true,
          objects: detectedObjects
        };

      } catch (parseError) {
        console.error('❌ Failed to parse object detection response:', parseError);
        return {
          success: false,
          objects: [],
          error: 'Failed to parse AI response'
        };
      }

    } catch (error) {
      console.error('❌ AI Object Detection error:', error);
      return {
        success: false,
        objects: [],
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Get suggestions for removing/replacing a specific object
   */
  async getRemovalSuggestions(
    imageData: string, 
    objectName: string,
    mimeType: string = 'image/jpeg'
  ): Promise<{ success: boolean; suggestions: string[]; error?: string }> {
    try {
      console.log('💡 AI Removal Suggestions: Getting ideas for removing', objectName);

      const prompt = `I want to remove or replace the "${objectName}" from this image. Please suggest 3-5 creative alternatives or removal strategies:

1. What could replace this object naturally?
2. How to remove it while maintaining image harmony?
3. What background/environment changes would work?
4. Any color/lighting adjustments needed?

Provide practical, creative suggestions that would look natural and professional.`;

      const response = await this.geminiService.generateContent({
        prompt: prompt,
        imageData: imageData,
        mimeType: mimeType
      });

      if (!response.success) {
        return {
          success: false,
          suggestions: [],
          error: response.error
        };
      }

      // Extract suggestions from response
      const suggestions = (response.content || '')
        .split(/\d+\./)
        .filter(s => s.trim().length > 10)
        .map(s => s.trim())
        .slice(0, 5);

      return {
        success: true,
        suggestions: suggestions
      };

    } catch (error) {
      console.error('❌ AI Removal Suggestions error:', error);
      return {
        success: false,
        suggestions: [],
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
}

export default AIObjectDetectionService;
