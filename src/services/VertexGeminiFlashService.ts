import { VertexAI } from '@google-cloud/vertexai';

export interface VertexGeminiFlashRequest {
  prompt: string;
  imageData?: string; // Base64 encoded image data
  mimeType?: string;
}

export interface VertexGeminiFlashResponse {
  success: boolean;
  content?: string;
  imageUrl?: string;
  error?: string;
}

export class VertexGeminiFlashService {
  private vertex: VertexAI;
  private modelName = 'gemini-1.5-flash';

  constructor() {
    const projectId = process.env.GOOGLE_CLOUD_PROJECT_ID || 'your-project-id';
    const location = process.env.GOOGLE_CLOUD_LOCATION || 'us-central1';
    
    this.vertex = new VertexAI({
      project: projectId,
      location: location,
    });
  }

  private getGenerationConfig() {
    return {
      maxOutputTokens: 32768,
      temperature: 1,
      topP: 0.95,
      safetySettings: [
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
      ],
    };
  }

  async generateContent(request: VertexGeminiFlashRequest): Promise<VertexGeminiFlashResponse> {
    try {
      const model = this.vertex.preview.getGenerativeModel({
        model: this.modelName,
        generationConfig: this.getGenerationConfig(),
      });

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

      const result = await model.generateContent({
        contents: [{ role: 'user', parts }]
      });

      const response = result.response;
      const textContent = response.candidates?.[0]?.content?.parts?.[0]?.text || '';

      return {
        success: true,
        content: textContent || undefined,
      };

    } catch (error) {
      console.error('Vertex Gemini Flash error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
      };
    }
  }

  async generateContentStream(
    request: VertexGeminiFlashRequest,
    onChunk: (chunk: { text?: string; imageUrl?: string }) => void
  ): Promise<VertexGeminiFlashResponse> {
    try {
      const model = this.vertex.preview.getGenerativeModel({
        model: this.modelName,
        generationConfig: this.getGenerationConfig(),
      });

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

      const streamingResult = await model.generateContentStream({
        contents: [{ role: 'user', parts }]
      });

      let fullTextContent = '';

      for await (const item of streamingResult.stream) {
        const textChunk = item.candidates?.[0]?.content?.parts?.[0]?.text;
        if (textChunk) {
          fullTextContent += textChunk;
          onChunk({ text: textChunk });
        }
      }

      return {
        success: true,
        content: fullTextContent || undefined,
      };

    } catch (error) {
      console.error('Vertex Gemini Flash streaming error:', error);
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
        const result = reader.result as string;
        const base64Data = result.split(',')[1]; // Remove data URL prefix
        resolve({
          data: base64Data,
          mimeType: file.type
        });
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // Test connection method
  async testConnection(): Promise<boolean> {
    try {
      const testResponse = await this.generateContent({
        prompt: 'Hello, this is a connection test. Please respond with "Connection successful".'
      });
      
      return testResponse.success && testResponse.content?.toLowerCase().includes('connection successful');
    } catch (error) {
      console.error('Vertex Gemini Flash connection test failed:', error);
      return false;
    }
  }
}

export default VertexGeminiFlashService;
