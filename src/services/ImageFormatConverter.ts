/**
 * IMAGE FORMAT CONVERTER FOR SEEDREAM COMPATIBILITY
 * 
 * SeeDream requires proper JPG format, not just renamed PNG files.
 * This service actually converts image formats using Canvas API.
 */

export class ImageFormatConverter {
  /**
   * Convert any image format to JPG with proper encoding
   */
  static async convertToJPG(imageData: string, quality: number = 0.9): Promise<string> {
    return new Promise((resolve, reject) => {
      try {
        // Create image element
        const img = new Image();
        img.crossOrigin = 'anonymous';
        
        img.onload = () => {
          try {
            // Create canvas
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            
            if (!ctx) {
              reject(new Error('Failed to get canvas context'));
              return;
            }
            
            // Set canvas size to image size
            canvas.width = img.width;
            canvas.height = img.height;
            
            // Fill with white background (important for PNG transparency)
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            
            // Draw image on canvas
            ctx.drawImage(img, 0, 0);
            
            // Convert to JPG with specified quality
            const jpgDataUrl = canvas.toDataURL('image/jpeg', quality);
            
            console.log('✅ Image converted to JPG format');
            console.log('📊 Original format: PNG, New format: JPG');
            console.log('📊 Canvas size:', canvas.width, 'x', canvas.height);
            
            resolve(jpgDataUrl);
            
          } catch (canvasError) {
            console.error('❌ Canvas conversion error:', canvasError);
            reject(canvasError);
          }
        };
        
        img.onerror = () => {
          reject(new Error('Failed to load image for conversion'));
        };
        
        // Load the image
        img.src = imageData.startsWith('data:') ? imageData : `data:image/png;base64,${imageData}`;
        
      } catch (error) {
        console.error('❌ Image conversion setup error:', error);
        reject(error);
      }
    });
  }
  
  /**
   * Convert image URL to JPG base64
   */
  static async convertUrlToJPG(imageUrl: string, quality: number = 0.9): Promise<string> {
    try {
      console.log('🔄 Converting URL to JPG:', imageUrl.substring(0, 100) + '...');
      
      // Fetch image
      const response = await fetch(imageUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch image: ${response.status}`);
      }
      
      const blob = await response.blob();
      
      // Convert blob to data URL
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      
      // Convert to JPG
      const jpgDataUrl = await this.convertToJPG(dataUrl, quality);
      
      console.log('✅ URL converted to JPG successfully');
      return jpgDataUrl;
      
    } catch (error) {
      console.error('❌ URL to JPG conversion failed:', error);
      throw error;
    }
  }
  
  /**
   * Get just the base64 part (without data: prefix)
   */
  static getBase64Data(dataUrl: string): string {
    return dataUrl.split(',')[1];
  }
  
  /**
   * Validate if image is proper JPG format
   */
  static isValidJPG(dataUrl: string): boolean {
    return dataUrl.startsWith('data:image/jpeg');
  }
}

export default ImageFormatConverter;
