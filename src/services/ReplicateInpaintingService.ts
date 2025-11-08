/**
 * Replicate Inpainting Service
 * Uses Stable Diffusion inpainting for precise area-based image editing
 */

export interface InpaintingRequest {
  imageBase64: string;
  maskBase64: string; // Black = keep, White = edit
  prompt: string;
  referenceImages?: string[]; // Optional reference images
}

export interface InpaintingResponse {
  success: boolean;
  imageUrl?: string;
  error?: string;
}

export class ReplicateInpaintingService {
  private serverUrl = 'http://localhost:3004';

  constructor() {
    // No API key needed - server handles it
  }

  isReady(): boolean {
    return true; // Server handles API key
  }

  /**
   * Inpaint an image using Stable Diffusion
   */
  async inpaintImage(request: InpaintingRequest): Promise<InpaintingResponse> {
    try {
      console.log('🎨 Sending inpainting request to local server...');
      
      const response = await fetch(`${this.serverUrl}/inpaint`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          imageBase64: request.imageBase64,
          maskBase64: request.maskBase64,
          prompt: request.prompt,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `Server error: ${response.status}`);
      }

      const result = await response.json();
      
      if (result.success && result.imageUrl) {
        console.log('✅ Inpainting completed via server!');
        return {
          success: true,
          imageUrl: result.imageUrl,
        };
      } else {
        return {
          success: false,
          error: result.error || 'Inpainting failed',
        };
      }
    } catch (error) {
      console.error('❌ Inpainting error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Create a mask from selection area
   * Black pixels = keep original, White pixels = inpaint
   */
  createMaskFromSelection(
    imageWidth: number,
    imageHeight: number,
    selectionPath: { x: number; y: number }[]
  ): string {
    // Create canvas for mask
    const canvas = document.createElement('canvas');
    canvas.width = imageWidth;
    canvas.height = imageHeight;
    const ctx = canvas.getContext('2d')!;

    // Fill black (keep everything)
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, imageWidth, imageHeight);

    // Draw white path (inpaint this area)
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.moveTo(selectionPath[0].x, selectionPath[0].y);
    for (let i = 1; i < selectionPath.length; i++) {
      ctx.lineTo(selectionPath[i].x, selectionPath[i].y);
    }
    ctx.closePath();
    ctx.fill();

    // Convert to base64
    const maskBase64 = canvas.toDataURL('image/png').split(',')[1];
    return maskBase64;
  }
}

export const replicateInpaintingService = new ReplicateInpaintingService();

