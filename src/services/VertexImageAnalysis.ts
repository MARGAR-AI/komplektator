// Vertex AI Image Analysis Service for product description
import { GoogleAuth } from 'google-auth-library';

interface VertexImageAnalysisConfig {
  projectId: string;
  location: string;
}

export class VertexImageAnalysisService {
  private config: VertexImageAnalysisConfig;
  private auth: GoogleAuth;

  constructor(config: VertexImageAnalysisConfig) {
    this.config = config;
    this.auth = new GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/cloud-platform']
    });
  }

  // Analyze product image using Vertex AI Gemini
  async analyzeProductForLifestyle(imageBase64: string, style: string): Promise<string> {
    try {
      console.log('🔍 Analyzing product image with Vertex AI Gemini...');
      
      // Get access token
      const client = await this.auth.getClient();
      const token = await client.getAccessToken();
      
      if (!token.token) {
        throw new Error('Failed to get access token');
      }

      // Vertex AI Gemini endpoint
      const endpoint = `https://${this.config.location}-aiplatform.googleapis.com/v1/projects/${this.config.projectId}/locations/${this.config.location}/publishers/google/models/gemini-1.5-flash-001:generateContent`;
      
      const requestBody = {
        contents: [{
          parts: [
            {
              text: `Analyze this product image and create a detailed description for generating a ${style} lifestyle photograph. 
              
              Please describe:
              1. The product type, colors, materials, and key features
              2. Ideal lifestyle setting that would complement this product
              3. Lighting conditions that would enhance its appeal
              4. Background elements that would create the right mood
              5. Props or accessories that would complete the scene
              6. Target demographic and use case scenarios
              
              Format your response as a detailed prompt for AI image generation, focusing on commercial photography standards.`
            },
            {
              inline_data: {
                mime_type: 'image/jpeg',
                data: imageBase64
              }
            }
          ]
        }],
        generation_config: {
          temperature: 0.7,
          top_k: 32,
          top_p: 1,
          max_output_tokens: 4096,
        }
      };

      console.log('🚀 Calling Vertex AI Gemini for image analysis...');
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      console.log('📊 Vertex AI response status:', response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Vertex AI error:', errorText);
        throw new Error(`Vertex AI error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      console.log('✅ Vertex AI analysis response received');

      // Extract the analysis text
      if (data.candidates && data.candidates.length > 0) {
        const candidate = data.candidates[0];
        if (candidate.content && candidate.content.parts && candidate.content.parts.length > 0) {
          const analysisText = candidate.content.parts[0].text;
          console.log('🎯 Product analysis completed:', analysisText.substring(0, 100) + '...');
          return analysisText;
        }
      }

      throw new Error('No analysis result in Vertex AI response');

    } catch (error) {
      console.error('❌ Vertex AI image analysis failed:', error);
      throw error;
    }
  }
}

// Factory function
export const createVertexImageAnalysisService = (config: VertexImageAnalysisConfig): VertexImageAnalysisService => {
  return new VertexImageAnalysisService(config);
};
