import { supabase } from '../../supabase-config';

/**
 * Category Analysis Service
 * Automatically detects product category from image and description using AI
 * Then uses category to create contextually appropriate lifestyle scenes
 */

export interface CategoryResult {
  big_category: string;
  sub_category: string;
  confidence: number;
  reasoning: string;
  environment_type: 'indoor' | 'outdoor' | 'studio' | 'mixed';
  typical_settings: string[];
  incompatible_settings: string[];
}

export interface SceneValidation {
  is_valid: boolean;
  warning?: string;
  suggested_alternative?: string;
}

export class CategoryAnalysisService {
  /**
   * Analyze product image and description to determine category
   * Uses Gemini Flash for fast, accurate categorization
   */
  async analyzeProductCategory(
    imageBase64: string,
    productName: string,
    description?: string
  ): Promise<CategoryResult> {
    try {
      console.log('🔍 Analyzing product category with AI...');
      
      // Use Gemini Flash analysis endpoint (fast and cheap)
      const geminiApiKey = process.env.EXPO_PUBLIC_GOOGLE_AI_API_KEY;
      if (!geminiApiKey) {
        throw new Error('Google AI API key not configured');
      }

      const analysisPrompt = `Analyze this product and determine its category for lifestyle photography purposes.

Product Name: ${productName}
${description ? `Description: ${description}` : ''}

Provide your analysis in the following JSON format:
{
  "big_category": "Main category (e.g., Home & Kitchen, Outdoor & Garden, Fashion & Accessories, Electronics, etc.)",
  "sub_category": "Specific subcategory (e.g., Kitchen Appliances, Garden Furniture, Watches, etc.)",
  "confidence": 85,
  "reasoning": "Brief explanation of why this categorization makes sense",
  "environment_type": "indoor or outdoor or studio or mixed",
  "typical_settings": ["list", "of", "appropriate", "lifestyle", "settings"],
  "incompatible_settings": ["list", "of", "settings", "that", "would", "look", "wrong"]
}

For example:
- A garden umbrella should be "outdoor", typical_settings: ["patio", "garden", "poolside", "outdoor dining"], incompatible: ["bedroom", "kitchen", "living room"]
- A coffee mug should be "indoor", typical_settings: ["kitchen counter", "office desk", "cozy reading nook"], incompatible: ["outdoor garden", "poolside"]
- A watch could be "studio" or "mixed", works in many contexts

Think carefully about where this product would naturally be used or displayed.`;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiApiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [
                { text: analysisPrompt },
                {
                  inline_data: {
                    mime_type: 'image/jpeg',
                    data: imageBase64.replace(/^data:image\/[a-z]+;base64,/, '')
                  }
                }
              ]
            }],
            generationConfig: {
              temperature: 0.3, // Low temperature for consistent categorization
              maxOutputTokens: 1024,
            }
          })
        }
      );

      if (!response.ok) {
        throw new Error(`Gemini API error: ${response.status}`);
      }

      const data = await response.json();
      const aiResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;
      
      if (!aiResponse) {
        throw new Error('No response from AI');
      }

      console.log('🤖 AI Category Analysis:', aiResponse);

      // Extract JSON from response (handles markdown code blocks)
      let categoryData: CategoryResult;
      try {
        const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          categoryData = JSON.parse(jsonMatch[0]);
        } else {
          // Fallback: try parsing entire response
          categoryData = JSON.parse(aiResponse);
        }
      } catch (parseError) {
        console.warn('⚠️ Could not parse AI response, using defaults');
        categoryData = this.getFallbackCategory(productName);
      }

      console.log('✅ Category detected:', categoryData.big_category, '→', categoryData.sub_category);
      console.log('📍 Environment:', categoryData.environment_type);
      console.log('✓ Typical settings:', categoryData.typical_settings.join(', '));
      console.log('✗ Incompatible:', categoryData.incompatible_settings.join(', '));

      return categoryData;

    } catch (error) {
      console.error('❌ Error analyzing category:', error);
      // Return sensible defaults
      return this.getFallbackCategory(productName);
    }
  }

  /**
   * Validate if a proposed scene/setting is appropriate for the product category
   */
  validateSceneForCategory(
    categoryResult: CategoryResult,
    proposedScene: string
  ): SceneValidation {
    const sceneLower = proposedScene.toLowerCase();
    
    // Check if scene is explicitly incompatible
    for (const incompatible of categoryResult.incompatible_settings) {
      if (sceneLower.includes(incompatible.toLowerCase())) {
        // Find a good alternative
        const alternative = categoryResult.typical_settings[0] || 'studio setting';
        return {
          is_valid: false,
          warning: `⚠️ ${incompatible} is not suitable for ${categoryResult.big_category}`,
          suggested_alternative: alternative
        };
      }
    }

    // Check if scene is in typical settings (good match)
    for (const typical of categoryResult.typical_settings) {
      if (sceneLower.includes(typical.toLowerCase())) {
        return { is_valid: true };
      }
    }

    // Scene is neither typical nor incompatible - it's okay but warn
    return {
      is_valid: true,
      warning: `Scene might work, but consider these better alternatives: ${categoryResult.typical_settings.slice(0, 3).join(', ')}`
    };
  }

  /**
   * Create category-aware lifestyle prompt
   * This ensures the AI generates contextually appropriate scenes
   */
  createCategoryAwarePrompt(
    categoryResult: CategoryResult,
    analysisPrompt: string,
    style: string
  ): string {
    const styleDescriptions: Record<string, string> = {
      lifestyle: 'warm, natural, everyday use',
      commercial: 'clean, professional, e-commerce ready',
      editorial: 'artistic, magazine-quality, sophisticated',
      social: 'Instagram-ready, trendy, engaging',
      seasonal: 'festive, seasonal elements, holiday mood',
      luxury: 'premium, elegant, high-end appeal'
    };

    const styleDesc = styleDescriptions[style] || styleDescriptions.lifestyle;
    
    // Build environment-specific instructions
    let environmentInstructions = '';
    switch (categoryResult.environment_type) {
      case 'indoor':
        environmentInstructions = 'Indoor setting with natural window lighting or warm ambient interior lights. Modern, well-decorated interior space.';
        break;
      case 'outdoor':
        environmentInstructions = 'Outdoor setting with natural daylight. Beautiful outdoor environment like patio, garden, or terrace.';
        break;
      case 'studio':
        environmentInstructions = 'Professional studio setup with controlled lighting and clean background. Product is the main focus.';
        break;
      case 'mixed':
        environmentInstructions = 'Versatile setting that could work in multiple contexts. Choose what best showcases the product.';
        break;
    }

    // Get the first 2-3 typical settings as examples
    const suggestedSettings = categoryResult.typical_settings.slice(0, 3).join(' or ');

    // Build the complete prompt
    const prompt = `Professional ${style} product photography (${styleDesc}).

PRODUCT CATEGORY: ${categoryResult.big_category} → ${categoryResult.sub_category}

ENVIRONMENT: ${environmentInstructions}

APPROPRIATE SETTINGS: Use ${suggestedSettings}.

AVOID THESE CONTEXTS: ${categoryResult.incompatible_settings.slice(0, 3).join(', ')}.

PRODUCT DETAILS: ${analysisPrompt}

Create a photorealistic, high-quality lifestyle photograph that shows this ${categoryResult.big_category} product in a contextually appropriate and natural setting. The scene should feel authentic and make commercial sense for this type of product.

Professional photography, 4K quality, excellent composition, natural lighting, modern aesthetic.`;

    return prompt;
  }

  /**
   * Fallback category detection based on product name keywords
   */
  private getFallbackCategory(productName: string): CategoryResult {
    const nameLower = productName.toLowerCase();
    
    // Outdoor/Garden keywords
    if (/umbrella|parasol|garden|patio|outdoor|bbq|grill|lawn|plant/.test(nameLower)) {
      return {
        big_category: 'Outdoor & Garden',
        sub_category: 'Garden Furniture & Accessories',
        confidence: 60,
        reasoning: 'Detected from product name keywords',
        environment_type: 'outdoor',
        typical_settings: ['patio', 'garden', 'outdoor terrace', 'poolside'],
        incompatible_settings: ['bedroom', 'kitchen', 'bathroom', 'living room interior']
      };
    }

    // Kitchen & Dining
    if (/mug|cup|plate|bowl|fork|spoon|kitchen|cook|pan|pot|utensil/.test(nameLower)) {
      return {
        big_category: 'Home & Kitchen',
        sub_category: 'Kitchen & Dining',
        confidence: 60,
        reasoning: 'Detected from product name keywords',
        environment_type: 'indoor',
        typical_settings: ['kitchen counter', 'dining table', 'breakfast nook', 'coffee station'],
        incompatible_settings: ['outdoor garden', 'bathroom', 'garage']
      };
    }

    // Fashion & Accessories
    if (/watch|jewelry|bag|wallet|belt|scarf|hat|shoe|clothing/.test(nameLower)) {
      return {
        big_category: 'Fashion & Accessories',
        sub_category: 'Accessories',
        confidence: 60,
        reasoning: 'Detected from product name keywords',
        environment_type: 'mixed',
        typical_settings: ['clean background', 'lifestyle setting', 'fashion flat lay', 'styled scene'],
        incompatible_settings: ['cluttered background', 'messy environment']
      };
    }

    // Electronics
    if (/phone|laptop|tablet|headphone|speaker|camera|electronic|tech/.test(nameLower)) {
      return {
        big_category: 'Electronics',
        sub_category: 'Consumer Electronics',
        confidence: 60,
        reasoning: 'Detected from product name keywords',
        environment_type: 'indoor',
        typical_settings: ['modern desk', 'tech workspace', 'minimalist setup', 'lifestyle tech scene'],
        incompatible_settings: ['outdoor garden', 'wet environments']
      };
    }

    // Default: Home & Kitchen with studio preference
    return {
      big_category: 'Home & Kitchen',
      sub_category: 'General Home Goods',
      confidence: 40,
      reasoning: 'Default category (no specific keywords detected)',
      environment_type: 'indoor',
      typical_settings: ['clean interior', 'modern home', 'styled shelf', 'lifestyle scene'],
      incompatible_settings: []
    };
  }

  /**
   * Update product in database with detected category
   */
  async updateProductCategory(
    productId: string,
    categoryResult: CategoryResult
  ): Promise<void> {
    try {
      const { error } = await supabase
        .from('products')
        .update({
          big_category: categoryResult.big_category,
          sub_category: categoryResult.sub_category,
          updated_at: new Date().toISOString()
        })
        .eq('id', productId);

      if (error) throw error;
      
      console.log(`✅ Updated category for product ${productId}`);
    } catch (error) {
      console.error('❌ Error updating product category:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const categoryAnalysisService = new CategoryAnalysisService();

