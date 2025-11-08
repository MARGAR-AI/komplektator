import { GoogleGenerativeAI } from '@google/generative-ai';

export interface GeminiFlashImageRequest {
  prompt: string;
  imageData?: string | string[]; // Base64 encoded image data (single or multiple)
  mimeType?: string;
}

export interface GeminiFlashImageResponse {
  success: boolean;
  content?: string;
  imageUrl?: string;
  error?: string;
}

export class GeminiFlashImageService {
  private ai: GoogleGenerativeAI;
  private apiKey: string;
  private modelName = 'gemini-2.5-flash-image-preview';

  constructor(apiKey?: string) {
    const key = apiKey || process.env.GOOGLE_CLOUD_API_KEY || process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY;
    
    if (!key) {
      throw new Error('GOOGLE_CLOUD_API_KEY is required for Gemini Flash Image Preview');
    }

    this.apiKey = key;
    this.ai = new GoogleGenerativeAI(key);
  }

  private getGenerationConfig() {
    return {
      maxOutputTokens: 32768,
      temperature: 1,
      topP: 0.95,
    };
  }

  private getSafetySettings() {
    return [
      {
        category: 'HARM_CATEGORY_HATE_SPEECH',
        threshold: 'BLOCK_MEDIUM_AND_ABOVE',
      },
      {
        category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
        threshold: 'BLOCK_MEDIUM_AND_ABOVE',
      },
      {
        category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
        threshold: 'BLOCK_MEDIUM_AND_ABOVE',
      },
      {
        category: 'HARM_CATEGORY_HARASSMENT',
        threshold: 'BLOCK_MEDIUM_AND_ABOVE',
      }
    ];
  }

  async generateContent(request: GeminiFlashImageRequest): Promise<GeminiFlashImageResponse> {
    try {
      // Get the Generative AI model (same as Google Cloud Studio)
      const model = this.ai.getGenerativeModel({
        model: this.modelName,
        generationConfig: this.getGenerationConfig(),
        safetySettings: this.getSafetySettings() as any,
        systemInstruction: "You are an advanced AI image generation model. Generate high-quality, professional images based on the provided prompts and input images."
      });

      const parts: any[] = [];

      // Add text prompt
      if (request.prompt) {
        parts.push({ text: request.prompt });
      }

      // Add image(s) if provided - support multiple images
      if (request.imageData && request.mimeType) {
        if (Array.isArray(request.imageData)) {
          // Multiple images
          request.imageData.forEach((imgData: string) => {
            parts.push({
              inlineData: {
                mimeType: request.mimeType,
                data: imgData
              }
            });
          });
        } else {
          // Single image (backward compatibility)
          parts.push({
            inlineData: {
              mimeType: request.mimeType,
              data: request.imageData
            }
          });
        }
      }

      console.log('🚀 Calling Generative AI Gemini 2.5 Flash Image Preview (same as Google Cloud Studio)...');
      const result = await model.generateContent(parts);
      const response = await result.response;
      
      // Extract text content
      const textContent = response.candidates?.[0]?.content?.parts?.find(part => part.text)?.text || '';

      // Check for generated image in the response
      let imageUrl: string | undefined;
      if (response.candidates && response.candidates[0]?.content?.parts) {
        for (const part of response.candidates[0].content.parts) {
          if (part.inlineData && part.inlineData.mimeType?.startsWith('image/')) {
            // Convert base64 to data URL for display
            imageUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
            break;
          }
        }
      }

      console.log('✅ Generative AI Gemini Flash response received');
      
      return {
        success: true,
        content: textContent || undefined,
        imageUrl: imageUrl,
      };

    } catch (error) {
      console.error('❌ Generative AI Gemini Flash Image Preview error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
      };
    }
  }

  async generateContentStream(
    request: GeminiFlashImageRequest,
    onChunk: (chunk: { text?: string; imageUrl?: string }) => void
  ): Promise<GeminiFlashImageResponse> {
    try {
      // Get the Vertex AI model
      const model = this.ai.getGenerativeModel({
        model: this.modelName,
        generationConfig: this.getGenerationConfig(),
        safetySettings: this.getSafetySettings() as any,
        systemInstruction: "You are an advanced AI image generation model. Generate high-quality, professional images based on the provided prompts and input images."
      });

      const parts: any[] = [];

      // Add text prompt
      if (request.prompt) {
        parts.push({ text: request.prompt });
      }

      // Add image(s) if provided - support multiple images
      if (request.imageData && request.mimeType) {
        if (Array.isArray(request.imageData)) {
          // Multiple images
          request.imageData.forEach((imgData: string) => {
            let cleanBase64 = imgData;
            if (typeof cleanBase64 === 'string' && cleanBase64.startsWith('data:')) {
              cleanBase64 = cleanBase64.split(',')[1];
            }
            parts.push({
              inlineData: {
                mimeType: request.mimeType!,
                data: cleanBase64
              }
            });
          });
        } else {
          // Single image (backward compatibility)
          let cleanBase64 = request.imageData;
          if (cleanBase64.startsWith('data:')) {
            cleanBase64 = cleanBase64.split(',')[1];
          }
          
          parts.push({
            inlineData: {
              mimeType: request.mimeType,
              data: cleanBase64
            }
          });
        }
      }

      console.log('🚀 Calling Vertex AI Gemini Flash streaming...');
      const result = await model.generateContentStream(parts);
      
      let fullTextContent = '';
      let finalImageUrl: string | undefined;

      for await (const chunk of result.stream) {
        const chunkText = chunk.text();
        if (chunkText) {
          fullTextContent += chunkText;
          onChunk({ text: chunkText });
        }
        
        // Check for image data in streaming chunks
        const candidates = chunk.candidates;
        if (candidates && candidates[0]?.content?.parts) {
          for (const part of candidates[0].content.parts) {
            if (part.inlineData && part.inlineData.mimeType?.startsWith('image/')) {
              finalImageUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
              onChunk({ imageUrl: finalImageUrl });
            }
          }
        }
      }

      console.log('✅ Vertex AI Gemini Flash streaming completed');
      return {
        success: true,
        content: fullTextContent || undefined,
        imageUrl: finalImageUrl,
      };

    } catch (error) {
      console.error('❌ Vertex AI Gemini Flash streaming error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
      };
    }
  }

  // Utility method to convert file to base64
  static async fileToBase64(file: File): Promise<{ data: string; mimeType: string }> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = (reader.result as string).split(',')[1];
        resolve({ data: base64, mimeType: file.type });
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // Test connection method
  async testConnection(): Promise<boolean> {
    try {
      console.log('🧪 Testing Vertex AI Gemini 2.5 Flash Image Preview connection...');
      const testResponse = await this.generateContent({
        prompt: 'Hello, this is a connection test. Please respond with "Connection successful".'
      });
      
      const success = testResponse.success && (testResponse.content?.toLowerCase().includes('connection successful') || false);
      console.log(success ? '✅ Vertex AI connection test passed' : '❌ Vertex AI connection test failed');
      return success;
    } catch (error) {
      console.error('❌ Vertex AI Gemini Flash connection test failed:', error);
      return false;
    }
  }
}

export default GeminiFlashImageService;
