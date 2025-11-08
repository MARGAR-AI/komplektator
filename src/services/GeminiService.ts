// Google Gemini API Service for AI-powered image generation and analysis
// Using the official @google/genai library with gemini-2.5-flash-image-preview model

import { GoogleGenAI, GenerateContentResponse, Modality } from "@google/genai";

interface GeminiConfig {
  apiKey: string;
  model?: string;
}

interface GeminiResponse {
  candidates: Array<{
    content: {
      parts: Array<{
        text: string;
      }>;
    };
    finishReason: string;
    index: number;
    safetyRatings: Array<{
      category: string;
      probability: string;
    }>;
  }>;
}

export class GeminiService {
  private config: GeminiConfig;
  private baseUrl = 'https://generativelanguage.googleapis.com/v1beta';
  private imagenUrl = 'https://us-central1-aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/us-central1/publishers/google/models';

  constructor(config: GeminiConfig) {
    this.config = config;
  }

  // Analyze product image and generate detailed description for image generation
  async analyzeProductForLifestyle(imageBase64: string, style: string): Promise<string> {
    try {
      console.log('DEBUG: API Key length:', this.config.apiKey?.length);
      console.log('DEBUG: API Key starts with:', this.config.apiKey?.substring(0, 10));
      
      const response = await fetch(
        `${this.baseUrl}/models/${this.config.model || 'gemini-2.5-flash-image-preview'}:generateContent?key=${this.config.apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [{
              parts: [
                {
                  text: `Analyze this product image and create an EXTREMELY DETAILED description for generating a ${style} lifestyle photograph that looks exactly like this product.

                  CRITICAL: Be extremely specific about visual details to ensure the AI recreates the EXACT same product:
                  
                  1. EXACT PRODUCT SPECIFICATIONS:
                     - Precise product type and model/style name if identifiable
                     - Exact colors (use specific color names, not just "brown" but "cognac brown leather" or "warm honey oak wood")
                     - Materials and textures (leather grain, wood finish, metal type, fabric weave)
                     - Dimensions and proportions (height, width, depth relationships)
                     - Unique design elements (stitching patterns, hardware, handles, legs, curves)
                     - Surface details (distressing, patina, polish, matte/glossy finish)
                     - Any logos, labels, or distinctive markings
                  
                  2. LIFESTYLE SETTING for ${style} style:
                     - Specific room type and architectural style
                     - Complementary furniture and decor
                     - Color palette that enhances the product
                  
                  3. PROFESSIONAL PHOTOGRAPHY SPECS:
                     - Lighting setup (natural/artificial, direction, softness)
                     - Camera angle and composition
                     - Background and depth of field
                     - Props and styling elements
                  
                  Format as a comprehensive AI image generation prompt that will recreate this EXACT product in a ${style} lifestyle setting.`
                },
                {
                  inline_data: {
                    mime_type: 'image/jpeg',
                    data: imageBase64
                  }
                }
              ]
            }],
            generationConfig: {
              temperature: 0.7,
              topK: 32,
              topP: 1,
              maxOutputTokens: 4096,
            },
            safetySettings: [
              {
                category: 'HARM_CATEGORY_HARASSMENT',
                threshold: 'BLOCK_MEDIUM_AND_ABOVE'
              },
              {
                category: 'HARM_CATEGORY_HATE_SPEECH',
                threshold: 'BLOCK_MEDIUM_AND_ABOVE'
              },
              {
                category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
                threshold: 'BLOCK_MEDIUM_AND_ABOVE'
              },
              {
                category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
                threshold: 'BLOCK_MEDIUM_AND_ABOVE'
              }
            ]
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`Gemini API error: ${errorData.error?.message || response.statusText}`);
      }

      const data: GeminiResponse = await response.json();
      
      if (!data.candidates || data.candidates.length === 0) {
        throw new Error('No response from Gemini API');
      }

      return data.candidates[0].content.parts[0].text;
    } catch (error) {
      console.error('Gemini analysis error:', error);
      throw error;
    }
  }

  // Generate lifestyle image using Gemini's official image generation API
  async generateLifestyleImage(productImageBase64: string, analysisPrompt: string, style: string): Promise<string> {
    try {
      // Create a comprehensive prompt for image generation
      const enhancedPrompt = this.createEnhancedPrompt(analysisPrompt, style);
      
      console.log('🎯 GENERATING IMAGE WITH GEMINI:');
      console.log('=====================================');
      console.log(enhancedPrompt);
      console.log('=====================================');
      
      // IMPORTANT: Imagen models are available but might need different approach
      // Let's try a simpler approach - use a working Gemini model to generate image descriptions
      // that can be used with other services
      
      console.log('🎯 Using Gemini to create enhanced prompt for external generation...');
      
      const response = await fetch(
        `${this.baseUrl}/models/gemini-1.5-flash:generateContent?key=${this.config.apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [{
              parts: [
                {
                  text: `Create a detailed, professional prompt for generating a ${style} lifestyle product photography image. The prompt should be suitable for AI image generation services like DALL-E, Midjourney, or Stable Diffusion.

Based on this analysis: ${enhancedPrompt}

Please create a concise, specific prompt (under 200 words) that would generate a high-quality lifestyle photograph showing the analyzed product in the ${style} style. Include specific details about lighting, composition, setting, and mood.

Format: Return ONLY the image generation prompt, nothing else.`
                }
              ]
            }],
            generationConfig: {
              temperature: 0.7,
              candidateCount: 1,
              maxOutputTokens: 500,
            }
          }),
        }
      );

      if (!response.ok) {
        console.log(`❌ :generate method failed (${response.status}), trying :generateContent...`);
        
        // Method 2: Try with :generateContent but different request format
        response = await fetch(
          `${this.baseUrl}/models/imagen-3.0-generate-002:generateContent?key=${this.config.apiKey}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              prompt: enhancedPrompt,
              // Different format for image generation models
              imageGenerationConfig: {
                temperature: 0.8,
                candidateCount: 1,
                aspectRatio: "1:1",
                negativePrompt: "low quality, blurry, distorted"
              }
            }),
          }
        );
        
        if (!response.ok) {
          console.warn('Both methods failed, trying alternative models...');
          return await this.tryAlternativeGeneration(enhancedPrompt, style, analysisPrompt);
        }
      }

      const data = await response.json();
      
      // Get the enhanced prompt from Gemini
      let finalPrompt = enhancedPrompt;
      if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
        const textResponse = data.candidates[0].content.parts[0].text;
        if (textResponse) {
          finalPrompt = textResponse.trim();
          console.log('🎨 Gemini created this optimized prompt:', finalPrompt);
        }
      }
      
      // Now try to use this optimized prompt with available image generation
      // Since direct Imagen API access seems restricted, let's show what we have
      console.log('💡 GEMINI HAS CREATED THE PERFECT PROMPT FOR IMAGE GENERATION:');
      console.log('===========================================================');
      console.log(finalPrompt);
      console.log('===========================================================');
      console.log('🔧 This prompt can be used with DALL-E 3, Midjourney, or other image generators');
      
      // Show user that we have the perfect prompt but need proper image generation
      console.log('🔧 NEXT STEPS FOR REAL GENERATION:');
      console.log('1. Copy the optimized prompt above');
      console.log('2. Use it with DALL-E 3, Midjourney, or Stable Diffusion');
      console.log('3. Or add OpenAI API key for automatic generation');
      
      // Instead of random placeholders, show a clear indication this is a concept
      return 'data:image/svg+xml;base64,' + btoa(`
        <svg width="400" height="400" xmlns="http://www.w3.org/2000/svg">
          <rect width="400" height="400" fill="#1a1a2e"/>
          <text x="200" y="150" text-anchor="middle" fill="#4f46e5" font-family="Arial" font-size="16" font-weight="bold">
            ✨ Gemini Analysis Complete
          </text>
          <text x="200" y="180" text-anchor="middle" fill="#ffffff" font-family="Arial" font-size="14">
            Professional ${style} photography
          </text>
          <text x="200" y="200" text-anchor="middle" fill="#ffffff" font-family="Arial" font-size="14">
            prompt created for your product
          </text>
          <text x="200" y="240" text-anchor="middle" fill="#10b981" font-family="Arial" font-size="12">
            Ready for DALL-E 3, Midjourney, 
          </text>
          <text x="200" y="260" text-anchor="middle" fill="#10b981" font-family="Arial" font-size="12">
            or Stable Diffusion
          </text>
          <text x="200" y="300" text-anchor="middle" fill="#6b7280" font-family="Arial" font-size="10">
            Check console for full prompt
          </text>
          <circle cx="200" cy="350" r="20" fill="#4f46e5" opacity="0.3"/>
          <text x="200" y="355" text-anchor="middle" fill="#ffffff" font-family="Arial" font-size="20">
            🎨
          </text>
        </svg>
      `);
    } catch (error) {
      console.error('Gemini image generation error:', error);
      // Fallback to placeholder with enhanced logging
      console.log('🔄 Falling back to placeholder while debugging API...');
      return this.getStyleBasedPlaceholder(style, analysisPrompt);
    }
  }

  private async tryAlternativeGeneration(prompt: string, style: string, analysis: string): Promise<string> {
    // Try different endpoints or approaches for image generation
    console.log('🔄 Trying alternative Gemini generation methods...');
    
    // Use the ACTUAL available image generation models from your API
    const alternativeModels = [
      'imagen-4.0-generate-preview-06-06',  // Latest Imagen 4.0
      'imagen-4.0-ultra-generate-preview-06-06',  // Ultra quality
      'imagen-3.0-generate-002',  // Working Imagen 3.0
    ];
    
    for (const model of alternativeModels) {
      try {
        console.log(`🧪 Trying model: ${model}`);
        
        const response = await fetch(
          `${this.baseUrl}/models/${model}:generateContent?key=${this.config.apiKey}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              contents: [{
                parts: [{
                  text: `Create an image: ${prompt}`
                }]
              }],
              generationConfig: {
                temperature: 0.8,
                candidateCount: 1,
              }
            }),
          }
        );

        if (response.ok) {
          const data = await response.json();
          console.log(`✅ Model ${model} responded:`, data);
          
          // Check for image data in response
          if (data.candidates && data.candidates[0] && data.candidates[0].content) {
            const content = data.candidates[0].content;
            if (content.parts) {
              for (const part of content.parts) {
                if (part.inline_data && part.inline_data.data) {
                  console.log(`🎨 Found image data from ${model}!`);
                  return `data:image/png;base64,${part.inline_data.data}`;
                }
              }
            }
          }
        } else {
          console.log(`❌ Model ${model} failed:`, response.status);
        }
      } catch (error) {
        console.log(`❌ Model ${model} error:`, error);
      }
    }
    
    // If no models work, let's check what models are actually available
    await this.listAvailableModels();
    
    // Return enhanced placeholder with better context
    console.log('💡 No image generation models available. Using enhanced placeholder based on Gemini analysis.');
    return this.getStyleBasedPlaceholder(style, analysis);
  }

  private async listAvailableModels(): Promise<void> {
    try {
      console.log('🔍 Checking available models...');
      const response = await fetch(
        `${this.baseUrl}/models?key=${this.config.apiKey}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          }
        }
      );

      if (response.ok) {
        const data = await response.json();
        console.log('📋 Available models:', data.models?.map((m: any) => m.name) || 'None found');
        
        // Look for any models that might support image generation
        const imageModels = data.models?.filter((m: any) => 
          m.name.includes('imagen') || 
          m.name.includes('vision') || 
          m.supportedGenerationMethods?.includes('generateContent')
        );
        
        if (imageModels?.length > 0) {
          console.log('🎨 Potential image generation models:', imageModels.map((m: any) => m.name));
        }
      }
    } catch (error) {
      console.log('❌ Could not list models:', error);
    }
  }

  private createEnhancedPrompt(analysisPrompt: string, style: string): string {
    const stylePrompts = {
      lifestyle: "Create a warm, natural lifestyle photograph showing this product in everyday use. Soft natural lighting, cozy atmosphere, authentic setting.",
      commercial: "Professional product photography with clean studio lighting, minimalist background, commercial quality for e-commerce use.",
      editorial: "Sophisticated editorial photography with artistic composition, dramatic lighting, magazine-quality styling.",
      social: "Instagram-ready product styling with trendy aesthetics, vibrant colors, social media optimized composition.",
      seasonal: "Beautiful seasonal product presentation with appropriate holiday elements and festive atmosphere.",
      luxury: "Premium luxury product photography with elegant styling, sophisticated lighting, high-end appeal."
    };

    const baseStylePrompt = stylePrompts[style as keyof typeof stylePrompts] || stylePrompts.lifestyle;
    
    return `${baseStylePrompt}\n\nBased on this analysis: ${analysisPrompt}\n\nCreate a photorealistic image that incorporates the product described in the analysis into the specified lifestyle setting. High quality, professional photography, 4K resolution.`;
  }

  private getStyleBasedPlaceholder(style: string, analysis: string): string {
    // NO MORE SHITTY PLACEHOLDERS!
    throw new Error(`Style-based placeholder removed. No image generation available for ${style} style.`);
  }

  // Alternative: Use DALL-E 3 with Gemini analysis
  async generateWithDALLE3(productImageBase64: string, analysisPrompt: string, openAIKey: string): Promise<string> {
    try {
      const response = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${openAIKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'dall-e-3',
          prompt: `Professional lifestyle product photography: ${analysisPrompt}. High quality, commercial photography, professional lighting, 4K resolution.`,
          n: 1,
          size: '1024x1024',
          quality: 'hd',
          style: 'natural',
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error?.message || `DALL-E API error: ${response.statusText}`);
      }

      const data = await response.json();
      return data.data[0].url;
    } catch (error) {
      console.error('DALL-E generation error:', error);
      throw error;
    }
  }

  // Test API connection
  async testConnection(): Promise<boolean> {
    try {
      const response = await fetch(
        `${this.baseUrl}/models/gemini-1.5-flash:generateContent?key=${this.config.apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [{
              parts: [{ text: 'Hello, this is a test message.' }]
            }],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 10,
            }
          }),
        }
      );

      return response.ok;
    } catch (error) {
      console.error('Gemini connection test failed:', error);
      return false;
    }
  }
}

// Factory function
export const createGeminiService = (config: GeminiConfig): GeminiService => {
  return new GeminiService(config);
};

// Default prompts for different styles
export const LIFESTYLE_PROMPTS = {
  lifestyle: `Create a warm, inviting lifestyle scene showing this product in natural, everyday use. Use soft, natural lighting with a cozy atmosphere. Include complementary props and background elements that enhance the product without overwhelming it. The scene should feel authentic and relatable, perfect for social media and lifestyle marketing.`,
  
  commercial: `Professional product photography with clean, minimalist aesthetic. Use studio lighting with soft shadows, neutral background that makes the product pop. Focus on premium quality presentation with crisp details and perfect positioning. Suitable for e-commerce and high-end marketing materials.`,
  
  editorial: `Sophisticated editorial photography with artistic composition and dramatic lighting. Create a story around the product with rich textures, bold contrasts, and magazine-quality styling. Use a refined color palette and professional styling that conveys luxury and aspiration.`,
  
  social: `Instagram-ready product styling with trendy, contemporary aesthetics. Bright, engaging composition with vibrant but balanced colors. Include modern props and backgrounds that are highly shareable and appeal to social media audiences. Optimized for mobile viewing and social engagement.`,
  
  seasonal: `Beautiful seasonal product presentation that reflects current trends and holidays. Include appropriate seasonal elements, festive colors, and mood lighting that enhances the product's appeal for the specific time of year. Create a warm, celebratory atmosphere.`,
  
  luxury: `Premium, high-end product presentation with elegant styling and sophisticated lighting. Use rich textures, refined color palette, and attention to every detail. The setting should convey exclusivity, quality, and luxury appeal with museum-quality presentation.`
};
