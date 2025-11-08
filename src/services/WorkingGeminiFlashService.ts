// Working Gemini 2.5 Flash Image Preview Service - Based on successful test
export interface WorkingGeminiFlashRequest {
  prompt: string;
  imageData?: string; // Base64 encoded image data
  mimeType?: string;
}

export interface WorkingGeminiFlashResponse {
  success: boolean;
  content?: string;
  imageUrl?: string;
  error?: string;
}

export class WorkingGeminiFlashService {
  private apiKey: string;
  private modelName = 'gemini-2.5-flash-image-preview';

  constructor(apiKey: string) {
    if (!apiKey) {
      throw new Error('API key is required for Gemini Flash Image Preview');
    }
    this.apiKey = apiKey;
  }

  async generateContent(request: WorkingGeminiFlashRequest): Promise<WorkingGeminiFlashResponse> {
    try {
      console.log('🚀 Using Working Gemini Flash Image Preview...');
      
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.modelName}:generateContent?key=${this.apiKey}`;

      const parts: any[] = [];

      // Add text prompt
      if (request.prompt) {
        parts.push({ text: request.prompt });
      }

      // Add image if provided
      if (request.imageData && request.mimeType) {
        parts.push({
          inlineData: {
            mimeType: request.mimeType,
            data: request.imageData
          }
        });
      }

      // Use the exact format that works
      const requestBody = {
        systemInstruction: {
          parts: [{ text: "You are an image generation AI" }]
        },
        contents: [{
          parts: parts
        }]
      };

      console.log('📝 Making request to Gemini Flash...');
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      console.log('📊 Response status:', response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Request failed:', errorText);
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      console.log('✅ Response received successfully');
      
      // Extract text content
      let textContent = '';
      let imageUrl: string | undefined;

      if (data.candidates && data.candidates[0]?.content?.parts) {
        const parts = data.candidates[0].content.parts;
        console.log(`📊 Response has ${parts.length} parts`);

        for (const part of parts) {
          if (part.text) {
            textContent += part.text;
            console.log('📝 Found text content');
          }
          if (part.inlineData && part.inlineData.mimeType?.startsWith('image/')) {
            imageUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
            console.log('🖼️  Found generated image!');
            console.log('📏 Image data length:', part.inlineData.data.length);
          }
        }
      }

      if (imageUrl) {
        console.log('🎉 Image generation successful!');
      } else {
        console.log('⚠️  No image generated, text only');
      }

      return {
        success: true,
        content: textContent || undefined,
        imageUrl: imageUrl,
      };

    } catch (error) {
      console.error('❌ Working Gemini Flash error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
      };
    }
  }

  // Test connection method
  async testConnection(): Promise<boolean> {
    try {
      const testResponse = await this.generateContent({
        prompt: 'Generate a simple red circle image'
      });
      
      return testResponse.success && (testResponse.imageUrl !== undefined);
    } catch (error) {
      console.error('❌ Working Gemini Flash connection test failed:', error);
      return false;
    }
  }
}

export default WorkingGeminiFlashService;
