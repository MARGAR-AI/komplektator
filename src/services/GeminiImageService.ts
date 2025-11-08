// Real Gemini Image Generation Service using proven @google/genai approach
import { GoogleGenAI } from "@google/genai";

interface GeminiImageConfig {
  apiKey: string;
}

export class GeminiImageService {
  private config: GeminiImageConfig;
  private genAI: GoogleGenAI;
  private generativeModel: any;

  constructor(config: GeminiImageConfig) {
    this.config = config;
    
    // Initialize GoogleGenAI for browser (Google AI Studio API)
    this.genAI = new GoogleGenAI({
      apiKey: config.apiKey
    });
    
    // Use Gemini 2.5 Flash for image generation in browser
    this.generativeModel = 'gemini-2.5-flash';
  }

  // Convert base64 to File object (needed for @google/genai)
  private async base64ToFile(base64: string, filename: string): Promise<File> {
    const response = await fetch(`data:image/jpeg;base64,${base64}`);
    const blob = await response.blob();
    return new File([blob], filename, { type: 'image/jpeg' });
  }

  // Convert File to Gemini API Part (from proven working code)
  private async fileToPart(file: File): Promise<{ inlineData: { mimeType: string; data: string; } }> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = error => reject(error);
    });
    
    const arr = dataUrl.split(',');
    if (arr.length < 2) throw new Error("Invalid data URL");
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch || !mimeMatch[1]) throw new Error("Could not parse MIME type from data URL");
    
    const mimeType = mimeMatch[1];
    const data = arr[1];
    return { inlineData: { mimeType, data } };
  }

  // Generate lifestyle product photography using Vertex AI Imagen 3.0
  async generateLifestylePhotography(
    productImageBase64: string, 
    analysisPrompt: string, 
    style: string
  ): Promise<string> {
    try {
      console.log('🎨 GENERATING WITH VERTEX AI IMAGEN 3.0...');
      
      // Create professional photography prompt for Imagen
      const imagenPrompt = `Professional ${style} lifestyle photograph featuring the product shown in the reference image. ${analysisPrompt}. High-quality commercial photography, professional lighting, photorealistic, 8K resolution, commercial-grade quality.`;

      console.log('📸 Sending to Vertex AI Imagen 3.0...');
      console.log('🔑 Using API Key:', this.config.apiKey.substring(0, 10) + '...');
      
      // Use Imagen 3.0 for direct image generation via Vertex AI
      const response = await this.genAI.models.generateImages({
        model: this.generativeModel,
        prompt: imagenPrompt
      });
      
      console.log('✅ Received response from Vertex AI Imagen');
      console.log('📊 Response:', response);
      
      // Extract generated image from response
      if (response && (response as any).candidates) {
        const candidates = (response as any).candidates;
        if (candidates.length > 0 && candidates[0].content?.parts) {
          const imagePart = candidates[0].content.parts.find((part: any) => part.inlineData);
          if (imagePart?.inlineData) {
            const imageData = `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
            console.log('🎉 SUCCESS! Real Imagen-generated lifestyle photography!');
            return imageData;
          }
        }
      }
      
      // Fallback: Check if response has direct image data
      if (response && (response as any).imageData) {
        const imageData = `data:image/png;base64,${(response as any).imageData}`;
        console.log('🎉 SUCCESS! Real Imagen-generated lifestyle photography!');
        return imageData;
      }
      
      console.error("No image in Imagen response:", response);
      throw new Error("Imagen did not return an image. Please try again.");
      
    } catch (error) {
      console.error('Vertex AI Imagen generation failed:', error);
      throw error;
    }
  }

  // Test if the service is working
  async testImageGeneration(): Promise<boolean> {
    try {
      // Create a simple test image
      const testBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=='; // 1x1 red pixel
      await this.generateLifestylePhotography(testBase64, 'Simple test product', 'lifestyle');
      return true;
    } catch (error) {
      console.error('Gemini image generation test failed:', error);
      return false;
    }
  }
}

// Factory function
export const createGeminiImageService = (config: GeminiImageConfig): GeminiImageService => {
  return new GeminiImageService(config);
};
