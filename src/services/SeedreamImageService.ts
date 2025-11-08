// SeeDream 4.0 Image-to-Image Service (BytePlus ModelArk)
export class SeedreamImageService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = 'http://localhost:3007'; // SeeDream server port
  }

  // Generate lifestyle photography using SeeDream 4.0 image-to-image transformation
  async generateLifestylePhotography(
    analysisPrompt: string,
    style: string,
    productImageBase64?: string,
    imageUrl?: string
  ): Promise<string> {
    try {
      console.log('🎨 Starting SeeDream 4.0 image-to-image transformation...');
      console.log('📝 Analysis prompt length:', analysisPrompt.length);
      console.log('🎭 Style:', style);
      console.log('🖼️ Product image (base64) provided:', !!productImageBase64);
      console.log('🔗 Image URL provided:', !!imageUrl);

      const requestBody = {
        prompt: analysisPrompt,
        style: style,
        referenceImage: productImageBase64, // Include original product image for transformation (fallback)
        imageUrl: imageUrl, // Preferred: external URL that BytePlus can access
        aspectRatio: '16:9' // Good for lifestyle photography
      };

      console.log('🚀 Calling SeeDream 4.0 API...');
      const response = await fetch(`${this.baseUrl}/generate-image`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      console.log('📊 Response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('❌ SeeDream 4.0 API Error:', errorData);
        throw new Error(`SeeDream 4.0 API error: ${response.status} - ${JSON.stringify(errorData)}`);
      }

      const data = await response.json();
      
      if (data.success && data.imageUrl) {
        console.log('🎉 SUCCESS! SeeDream 4.0 generated real image-to-image transformation!');
        return data.imageUrl;
      } else {
        throw new Error('No image URL in SeeDream response');
      }

    } catch (error) {
      console.error('❌ SeeDream 4.0 generation failed:', error);
      throw error;
    }
  }

  // Check if SeeDream service is available
  async checkHealth(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/health`);
      return response.ok;
    } catch (error) {
      console.error('❌ SeeDream health check failed:', error);
      return false;
    }
  }
}
