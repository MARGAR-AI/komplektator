// AI Service for connecting to real AI APIs
// Supports OpenAI Vision, Google Cloud Vision, Azure Computer Vision, Gemini Flash Image Preview, and custom models

import { GeminiFlashImageService, GeminiFlashImageRequest } from './GeminiFlashImageService';

interface AIConfig {
  provider: 'openai' | 'google' | 'azure' | 'gemini-flash' | 'custom';
  apiKey: string;
  endpoint?: string;
  model?: string;
}

interface UIElement {
  type: 'button' | 'input' | 'text' | 'image' | 'navigation' | 'form' | 'card' | 'modal';
  bounds: { x: number; y: number; width: number; height: number };
  confidence: number;
  text?: string;
  attributes?: Record<string, any>;
}

interface DesignIssue {
  type: 'accessibility' | 'consistency' | 'usability' | 'performance';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  suggestion: string;
  position?: { x: number; y: number; width: number; height: number };
  confidence: number;
}

interface ColorPalette {
  primary: string[];
  secondary: string[];
  neutral: string[];
  accent: string[];
  confidence: number;
}

export class AIService {
  private config: AIConfig;
  private geminiFlashService?: GeminiFlashImageService;

  constructor(config: AIConfig) {
    this.config = config;
    
    // Initialize Gemini Flash service if using that provider
    if (config.provider === 'gemini-flash') {
      try {
        this.geminiFlashService = new GeminiFlashImageService();
      } catch (error) {
        console.error('Failed to initialize Gemini Flash Image service:', error);
      }
    }
  }

  // Convert canvas to base64 image for AI analysis
  private async canvasToBase64(canvas: HTMLCanvasElement): Promise<string> {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        if (!blob) {
          resolve('');
          return;
        }
        
        const reader = new FileReader();
        reader.onload = () => {
          const base64 = (reader.result as string).split(',')[1];
          resolve(base64);
        };
        reader.readAsDataURL(blob);
      }, 'image/png');
    });
  }

  // OpenAI Vision API integration
  private async analyzeWithOpenAI(imageBase64: string, prompt: string): Promise<any> {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model || 'gpt-4-vision-preview',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              {
                type: 'image_url',
                image_url: {
                  url: `data:image/png;base64,${imageBase64}`,
                  detail: 'high'
                }
              }
            ]
          }
        ],
        max_tokens: 1000,
        temperature: 0.1,
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.statusText}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
  }

  // Google Cloud Vision API integration
  private async analyzeWithGoogle(imageBase64: string, features: string[]): Promise<any> {
    const response = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${this.config.apiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            image: {
              content: imageBase64
            },
            features: features.map(feature => ({ type: feature, maxResults: 10 }))
          }
        ]
      }),
    });

    if (!response.ok) {
      throw new Error(`Google Vision API error: ${response.statusText}`);
    }

    return await response.json();
  }

  // Azure Computer Vision API integration
  private async analyzeWithAzure(imageBase64: string, analysisType: string): Promise<any> {
    const imageBuffer = Uint8Array.from(atob(imageBase64), c => c.charCodeAt(0));
    
    const response = await fetch(`${this.config.endpoint}/vision/v3.2/analyze?visualFeatures=${analysisType}`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': this.config.apiKey,
        'Content-Type': 'application/octet-stream',
      },
      body: imageBuffer,
    });

    if (!response.ok) {
      throw new Error(`Azure Vision API error: ${response.statusText}`);
    }

    return await response.json();
  }

  // Gemini Flash Image Preview integration
  private async analyzeWithGeminiFlash(imageBase64: string, prompt: string): Promise<any> {
    if (!this.geminiFlashService) {
      throw new Error('Gemini Flash Image service not initialized');
    }

    const request: GeminiFlashImageRequest = {
      prompt: prompt,
      imageData: imageBase64,
      mimeType: 'image/png'
    };

    const response = await this.geminiFlashService.generateContent(request);
    
    if (!response.success) {
      throw new Error(`Gemini Flash API error: ${response.error}`);
    }

    return response.content;
  }

  // Custom AI model integration
  private async analyzeWithCustom(imageBase64: string, analysisType: string): Promise<any> {
    const response = await fetch(`${this.config.endpoint}/analyze`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        image: imageBase64,
        analysis_type: analysisType,
        model: this.config.model,
      }),
    });

    if (!response.ok) {
      throw new Error(`Custom AI API error: ${response.statusText}`);
    }

    return await response.json();
  }

  // Main method: Detect UI elements
  async detectUIElements(canvas: HTMLCanvasElement): Promise<UIElement[]> {
    try {
      const imageBase64 = await this.canvasToBase64(canvas);
      let result: any;

      switch (this.config.provider) {
        case 'openai':
          const uiPrompt = `Analyze this UI design image and identify all interactive elements. 
          For each element, provide:
          1. Element type (button, input, text, image, navigation, form, card, modal)
          2. Bounding box coordinates as percentages (x, y, width, height)
          3. Confidence score (0-1)
          4. Any visible text content
          5. Notable attributes
          
          Return the results as a JSON array of objects with the structure:
          {
            "type": "button",
            "bounds": {"x": 25, "y": 30, "width": 20, "height": 8},
            "confidence": 0.95,
            "text": "Click me",
            "attributes": {"color": "#blue", "style": "primary"}
          }`;
          
          result = await this.analyzeWithOpenAI(imageBase64, uiPrompt);
          return this.parseUIElementsFromText(result);

        case 'google':
          result = await this.analyzeWithGoogle(imageBase64, ['OBJECT_LOCALIZATION', 'TEXT_DETECTION']);
          return this.parseUIElementsFromGoogle(result);

        case 'azure':
          result = await this.analyzeWithAzure(imageBase64, 'Objects,Tags,Description');
          return this.parseUIElementsFromAzure(result);

        case 'gemini-flash':
          const uiPromptGemini = `Analyze this UI design image and identify all interactive elements. 
          For each element, provide:
          1. Element type (button, input, text, image, navigation, form, card, modal)
          2. Bounding box coordinates as percentages (x, y, width, height)
          3. Confidence score (0-1)
          4. Any visible text content
          5. Notable attributes
          
          Return the results as a JSON array of objects with the structure:
          {
            "type": "button",
            "bounds": {"x": 25, "y": 30, "width": 20, "height": 8},
            "confidence": 0.95,
            "text": "Click me",
            "attributes": {"color": "#blue", "style": "primary"}
          }`;
          
          result = await this.analyzeWithGeminiFlash(imageBase64, uiPromptGemini);
          return this.parseUIElementsFromText(result);

        case 'custom':
          result = await this.analyzeWithCustom(imageBase64, 'ui_detection');
          return result.elements || [];

        default:
          throw new Error(`Unsupported AI provider: ${this.config.provider}`);
      }
    } catch (error) {
      console.error('UI detection error:', error);
      throw error;
    }
  }

  // Main method: Analyze design issues
  async analyzeDesignIssues(canvas: HTMLCanvasElement): Promise<DesignIssue[]> {
    try {
      const imageBase64 = await this.canvasToBase64(canvas);
      let result: any;

      switch (this.config.provider) {
        case 'openai':
          const designPrompt = `Analyze this UI design for potential issues and improvements. 
          Focus on:
          1. Accessibility (contrast, font sizes, color blindness)
          2. Consistency (spacing, alignment, typography)
          3. Usability (button sizes, navigation clarity, information hierarchy)
          4. Performance (image optimization, layout efficiency)
          
          For each issue found, provide:
          - Issue type and severity level
          - Clear description of the problem
          - Specific suggestion for improvement
          - Location if applicable (as percentage coordinates)
          - Confidence score
          
          Return as JSON array with structure:
          {
            "type": "accessibility",
            "severity": "high",
            "description": "Text contrast ratio is below WCAG AA standards",
            "suggestion": "Increase text color darkness or use darker background",
            "position": {"x": 20, "y": 30, "width": 60, "height": 10},
            "confidence": 0.89
          }`;
          
          result = await this.analyzeWithOpenAI(imageBase64, designPrompt);
          return this.parseDesignIssuesFromText(result);

        case 'gemini-flash':
          const designPromptGemini = `Analyze this UI design for potential issues and improvements. 
          Focus on:
          1. Accessibility (contrast, font sizes, color blindness)
          2. Consistency (spacing, alignment, typography)
          3. Usability (button sizes, navigation clarity, information hierarchy)
          4. Performance (image optimization, layout efficiency)
          
          For each issue found, provide:
          - Issue type and severity level
          - Clear description of the problem
          - Specific suggestion for improvement
          - Location if applicable (as percentage coordinates)
          - Confidence score
          
          Return as JSON array with structure:
          {
            "type": "accessibility",
            "severity": "high",
            "description": "Text contrast ratio is below WCAG AA standards",
            "suggestion": "Increase text color darkness or use darker background",
            "position": {"x": 20, "y": 30, "width": 60, "height": 10},
            "confidence": 0.89
          }`;
          
          result = await this.analyzeWithGeminiFlash(imageBase64, designPromptGemini);
          return this.parseDesignIssuesFromText(result);

        case 'custom':
          result = await this.analyzeWithCustom(imageBase64, 'design_analysis');
          return result.issues || [];

        default:
          // Fallback to basic analysis for other providers
          return this.performBasicDesignAnalysis(canvas);
      }
    } catch (error) {
      console.error('Design analysis error:', error);
      throw error;
    }
  }

  // Main method: Extract color palette
  async extractColorPalette(canvas: HTMLCanvasElement): Promise<ColorPalette> {
    try {
      const imageBase64 = await this.canvasToBase64(canvas);
      let result: any;

      switch (this.config.provider) {
        case 'openai':
          const colorPrompt = `Analyze this design image and extract the color palette. 
          Identify:
          1. Primary colors (main brand colors, 2-3 colors)
          2. Secondary colors (supporting colors, 3-4 colors)
          3. Neutral colors (grays, whites, blacks, 2-3 colors)
          4. Accent colors (highlights, call-to-action colors, 1-2 colors)
          
          Return as JSON with hex color codes:
          {
            "primary": ["#4f46e5", "#06b6d4"],
            "secondary": ["#10b981", "#f59e0b", "#ef4444"],
            "neutral": ["#ffffff", "#6b7280", "#111827"],
            "accent": ["#8b5cf6"],
            "confidence": 0.92
          }`;
          
          result = await this.analyzeWithOpenAI(imageBase64, colorPrompt);
          return this.parseColorPaletteFromText(result);

        case 'google':
          result = await this.analyzeWithGoogle(imageBase64, ['IMAGE_PROPERTIES']);
          return this.parseColorPaletteFromGoogle(result);

        case 'gemini-flash':
          const colorPromptGemini = `Analyze this design image and extract the color palette. 
          Identify:
          1. Primary colors (main brand colors, 2-3 colors)
          2. Secondary colors (supporting colors, 3-4 colors)
          3. Neutral colors (grays, whites, blacks, 2-3 colors)
          4. Accent colors (highlights, call-to-action colors, 1-2 colors)
          
          Return as JSON with hex color codes:
          {
            "primary": ["#4f46e5", "#06b6d4"],
            "secondary": ["#10b981", "#f59e0b", "#ef4444"],
            "neutral": ["#ffffff", "#6b7280", "#111827"],
            "accent": ["#8b5cf6"],
            "confidence": 0.92
          }`;
          
          result = await this.analyzeWithGeminiFlash(imageBase64, colorPromptGemini);
          return this.parseColorPaletteFromText(result);

        case 'custom':
          result = await this.analyzeWithCustom(imageBase64, 'color_extraction');
          return result.palette || { primary: [], secondary: [], neutral: [], accent: [], confidence: 0 };

        default:
          // Fallback to canvas-based color extraction
          return this.extractColorsFromCanvas(canvas);
      }
    } catch (error) {
      console.error('Color extraction error:', error);
      throw error;
    }
  }

  // Main method: Smart search for elements
  async smartSearch(canvas: HTMLCanvasElement, searchQuery: string): Promise<UIElement[]> {
    try {
      const imageBase64 = await this.canvasToBase64(canvas);
      
      if (this.config.provider === 'openai') {
        const searchPrompt = `Search this UI design for elements matching: "${searchQuery}"
        
        Find all elements that match the search criteria and return their locations and details.
        Include similar or related elements that might be relevant.
        
        Return as JSON array with the same structure as UI detection:
        [
          {
            "type": "button",
            "bounds": {"x": 25, "y": 30, "width": 20, "height": 8},
            "confidence": 0.95,
            "text": "matching text",
            "attributes": {"relevance": "exact match"}
          }
        ]`;
        
        const result = await this.analyzeWithOpenAI(imageBase64, searchPrompt);
        return this.parseUIElementsFromText(result);
      }
      
      if (this.config.provider === 'gemini-flash') {
        const searchPromptGemini = `Search this UI design for elements matching: "${searchQuery}"
        
        Find all elements that match the search criteria and return their locations and details.
        Include similar or related elements that might be relevant.
        
        Return as JSON array with the same structure as UI detection:
        [
          {
            "type": "button",
            "bounds": {"x": 25, "y": 30, "width": 20, "height": 8},
            "confidence": 0.95,
            "text": "matching text",
            "attributes": {"relevance": "exact match"}
          }
        ]`;
        
        const result = await this.analyzeWithGeminiFlash(imageBase64, searchPromptGemini);
        return this.parseUIElementsFromText(result);
      }
      
      // Fallback: perform basic search on detected elements
      const allElements = await this.detectUIElements(canvas);
      return allElements.filter(element => 
        element.type.includes(searchQuery.toLowerCase()) ||
        element.text?.toLowerCase().includes(searchQuery.toLowerCase())
      );
    } catch (error) {
      console.error('Smart search error:', error);
      throw error;
    }
  }

  // Helper methods for parsing AI responses
  private parseUIElementsFromText(text: string): UIElement[] {
    try {
      // Try to extract JSON from the response
      const jsonMatch = text.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      return [];
    } catch {
      return [];
    }
  }

  private parseDesignIssuesFromText(text: string): DesignIssue[] {
    try {
      const jsonMatch = text.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      return [];
    } catch {
      return [];
    }
  }

  private parseColorPaletteFromText(text: string): ColorPalette {
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      return { primary: [], secondary: [], neutral: [], accent: [], confidence: 0 };
    } catch {
      return { primary: [], secondary: [], neutral: [], accent: [], confidence: 0 };
    }
  }

  // Fallback methods for basic analysis without AI
  private parseUIElementsFromGoogle(result: any): UIElement[] {
    const elements: UIElement[] = [];
    
    if (result.responses?.[0]?.localizedObjectAnnotations) {
      result.responses[0].localizedObjectAnnotations.forEach((obj: any) => {
        elements.push({
          type: this.mapGoogleObjectToUIType(obj.name),
          bounds: {
            x: obj.boundingPoly.normalizedVertices[0].x * 100,
            y: obj.boundingPoly.normalizedVertices[0].y * 100,
            width: (obj.boundingPoly.normalizedVertices[2].x - obj.boundingPoly.normalizedVertices[0].x) * 100,
            height: (obj.boundingPoly.normalizedVertices[2].y - obj.boundingPoly.normalizedVertices[0].y) * 100,
          },
          confidence: obj.score,
        });
      });
    }
    
    return elements;
  }

  private parseUIElementsFromAzure(result: any): UIElement[] {
    const elements: UIElement[] = [];
    
    if (result.objects) {
      result.objects.forEach((obj: any) => {
        elements.push({
          type: this.mapAzureObjectToUIType(obj.object),
          bounds: {
            x: (obj.rectangle.x / result.metadata.width) * 100,
            y: (obj.rectangle.y / result.metadata.height) * 100,
            width: (obj.rectangle.w / result.metadata.width) * 100,
            height: (obj.rectangle.h / result.metadata.height) * 100,
          },
          confidence: obj.confidence,
        });
      });
    }
    
    return elements;
  }

  private parseColorPaletteFromGoogle(result: any): ColorPalette {
    const palette: ColorPalette = { primary: [], secondary: [], neutral: [], accent: [], confidence: 0.8 };
    
    if (result.responses?.[0]?.imagePropertiesAnnotation?.dominantColors?.colors) {
      const colors = result.responses[0].imagePropertiesAnnotation.dominantColors.colors;
      
      colors.forEach((color: any, index: number) => {
        const hex = `#${Math.round(color.color.red).toString(16).padStart(2, '0')}${Math.round(color.color.green).toString(16).padStart(2, '0')}${Math.round(color.color.blue).toString(16).padStart(2, '0')}`;
        
        if (index < 2) palette.primary.push(hex);
        else if (index < 5) palette.secondary.push(hex);
        else palette.neutral.push(hex);
      });
    }
    
    return palette;
  }

  private extractColorsFromCanvas(canvas: HTMLCanvasElement): ColorPalette {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { primary: [], secondary: [], neutral: [], accent: [], confidence: 0 };

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const colors = new Map<string, number>();

    // Sample pixels and count colors
    for (let i = 0; i < imageData.data.length; i += 16) { // Sample every 4th pixel
      const r = imageData.data[i];
      const g = imageData.data[i + 1];
      const b = imageData.data[i + 2];
      const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
      
      colors.set(hex, (colors.get(hex) || 0) + 1);
    }

    // Sort by frequency and categorize
    const sortedColors = Array.from(colors.entries()).sort((a, b) => b[1] - a[1]);
    const topColors = sortedColors.slice(0, 10).map(([color]) => color);

    return {
      primary: topColors.slice(0, 2),
      secondary: topColors.slice(2, 5),
      neutral: topColors.slice(5, 8),
      accent: topColors.slice(8, 10),
      confidence: 0.7,
    };
  }

  private performBasicDesignAnalysis(canvas: HTMLCanvasElement): DesignIssue[] {
    // Basic analysis without AI - check common issues
    const issues: DesignIssue[] = [];

    // Add some basic heuristic checks
    issues.push({
      type: 'accessibility',
      severity: 'medium',
      description: 'Consider checking color contrast ratios for accessibility compliance',
      suggestion: 'Use tools like WebAIM contrast checker to ensure WCAG AA compliance',
      confidence: 0.6,
    });

    return issues;
  }

  private mapGoogleObjectToUIType(objectName: string): UIElement['type'] {
    const mapping: Record<string, UIElement['type']> = {
      'button': 'button',
      'text': 'text',
      'person': 'image',
      'website': 'navigation',
    };
    return mapping[objectName.toLowerCase()] || 'text';
  }

  private mapAzureObjectToUIType(objectName: string): UIElement['type'] {
    const mapping: Record<string, UIElement['type']> = {
      'button': 'button',
      'text': 'text',
      'person': 'image',
      'computer': 'navigation',
    };
    return mapping[objectName.toLowerCase()] || 'text';
  }
}

// Factory function to create AI service with configuration
export const createAIService = (config: AIConfig): AIService => {
  return new AIService(config);
};

// Default configurations for different providers
export const AI_PROVIDERS = {
  openai: {
    name: 'OpenAI GPT-4 Vision',
    description: 'Advanced vision model with natural language understanding',
    requiresApiKey: true,
    models: ['gpt-4-vision-preview', 'gpt-4o'],
  },
  google: {
    name: 'Google Cloud Vision',
    description: 'Powerful object detection and text recognition',
    requiresApiKey: true,
    models: ['vision-v1'],
  },
  azure: {
    name: 'Azure Computer Vision',
    description: 'Microsoft\'s computer vision service',
    requiresApiKey: true,
    requiresEndpoint: true,
    models: ['vision-v3.2'],
  },
  'gemini-flash': {
    name: 'Gemini Flash Image Preview',
    description: 'Google\'s latest multimodal AI with image generation and analysis capabilities',
    requiresApiKey: true,
    models: ['gemini-2.5-flash-image-preview'],
    supportsImageGeneration: true,
  },
  custom: {
    name: 'Custom AI Model',
    description: 'Your own trained model or API endpoint',
    requiresApiKey: true,
    requiresEndpoint: true,
    models: ['custom'],
  },
};
