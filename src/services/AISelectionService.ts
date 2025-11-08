import { GeminiFlashImageService } from './GeminiFlashImageService';
import { ReplicateInpaintingService } from './ReplicateInpaintingService';

export interface SelectionArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AISelectionResponse {
  success: boolean;
  imageUrl?: string;
  error?: string;
}

/**
 * AI Selection Service
 * Handles AI-powered deletion and addition of elements in selected areas
 */
export class AISelectionService {
  private geminiFlashService: GeminiFlashImageService;
  private inpaintingService: ReplicateInpaintingService;

  constructor(apiKey?: string) {
    console.log('🔧 AISelectionService constructor - API key provided:', !!apiKey);
    this.geminiFlashService = new GeminiFlashImageService(apiKey);
    this.inpaintingService = new ReplicateInpaintingService();
    console.log('✅ GeminiFlashImageService and ReplicateInpaintingService initialized');
  }

  /**
   * Delete elements in the selected area using AI
   */
  async deleteElementsInArea(
    imageBase64: string,
    selectionArea: SelectionArea,
    mimeType: string = 'image/jpeg',
    description?: string,
    pencilPath?: { x: number; y: number }[]
  ): Promise<AISelectionResponse> {
    console.log('🗑️ DELETE FUNCTION CALLED!');
    console.log('📝 Parameters received:', {
      hasImageBase64: !!imageBase64,
      imageBase64Length: imageBase64?.length,
      selectionArea,
      mimeType,
      description,
      pencilPathPoints: pencilPath?.length || 0
    });
    
    try {
      console.log('🗑️ AI Delete: Processing selected area...');
      console.log('📍 Selection area:', selectionArea);
      console.log('📝 Delete description:', description || 'No specific description provided');
      console.log('✏️ Pencil path points:', pencilPath ? pencilPath.length : 'Not provided');

      // Calculate relative coordinates (0-1 range)
      const relativeArea = {
        x: selectionArea.x / 1024, // Assuming 1024px image width
        y: selectionArea.y / 1024, // Assuming 1024px image height  
        width: selectionArea.width / 1024,
        height: selectionArea.height / 1024,
      };

      // Improved delete prompt with better instructions
      const deletePrompt = `TASK: Delete/remove ONLY the objects/elements that are INSIDE the selected area.

SELECTED AREA COORDINATES:
- X: ${selectionArea.x}px, Y: ${selectionArea.y}px
- Width: ${selectionArea.width}px, Height: ${selectionArea.height}px

INSTRUCTIONS:
1. Identify ALL objects/elements that are COMPLETELY or PARTIALLY inside this rectangular area
2. Remove ONLY those objects (${description || 'any objects in the selected area'})
3. Fill the removed areas with appropriate background matching the surroundings
4. Keep everything OUTSIDE the selection box unchanged
5. Make the deletion seamless and natural

BE PRECISE: Only delete what's inside the coordinates, nothing else!`;

      console.log('🔄 Sending delete request to Gemini Flash...');
      console.log('🗑️ Delete prompt being sent:');
      console.log(deletePrompt);
      console.log('📍 Selection details:', {
        boundingBox: {
          x: selectionArea.x,
          y: selectionArea.y, 
          width: selectionArea.width,
          height: selectionArea.height,
        },
        relativeArea: relativeArea,
        pencilPathPoints: pencilPath ? pencilPath.length : 0,
        firstFewPoints: pencilPath ? pencilPath.slice(0, 5) : 'None'
      });
      
      // Add retry logic for 500 errors (same as bulk generation)
      let retryCount = 0;
      const maxRetries = 3;
      let response: any;
      
      while (retryCount < maxRetries) {
        try {
          console.log(`🔄 Attempting Gemini Flash delete... (${retryCount + 1}/${maxRetries})`);
          console.log('🔧 About to call geminiFlashService.generateContent');
          console.log('🔧 Service exists:', !!this.geminiFlashService);
          console.log('🔧 Prompt length:', deletePrompt.length);
          console.log('🔧 Image data length:', imageBase64.length);
          console.log('🔧 MIME type:', mimeType);
          
          response = await this.geminiFlashService.generateContent({
            prompt: deletePrompt,
            imageData: imageBase64,
            mimeType: mimeType,
          });
          
          console.log('✅ Gemini Flash delete call completed successfully');
          break; // Success, exit retry loop
        } catch (error: any) {
          console.error(`❌ Delete attempt ${retryCount + 1} failed:`, error);
          
          // Check if it's a 500 error that we should retry
          const errorMessage = error.message || error.toString();
          if (errorMessage.includes('500') || errorMessage.includes('Internal error')) {
            retryCount++;
            if (retryCount < maxRetries) {
              console.log(`⏱️ Retrying delete in 2 seconds... (${retryCount}/${maxRetries})`);
              await new Promise(resolve => setTimeout(resolve, 2000));
              continue; // Try again
            } else {
              console.log('❌ Max retries reached for delete 500 error');
              return {
                success: false,
                error: `Gemini Flash delete failed after ${maxRetries} attempts (500 error)`,
              };
            }
          } else {
            // Non-500 error, don't retry
            console.log('❌ Non-retryable delete error occurred');
            return {
              success: false,
              error: error instanceof Error ? error.message : 'Failed to delete elements',
            };
          }
        }
      }

      // Process the response
      console.log('📥 Gemini Flash delete response:', {
        success: response?.success,
        hasImageUrl: !!response?.imageUrl,
        error: response?.error,
        imageUrlLength: response?.imageUrl?.length
      });

      if (response && response.success && response.imageUrl) {
        console.log('✅ AI Delete: Successfully removed elements from selected area');
        return {
          success: true,
          imageUrl: response.imageUrl,
        };
      } else {
        console.log('❌ Delete response indicates failure:', response);
        return {
          success: false,
          error: response?.error || 'Failed to delete elements - no image returned',
        };
      }

    } catch (error) {
      console.error('❌ AI Delete unexpected error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unexpected error in delete operation',
      };
    }
  }

  /**
   * Add elements to the selected area using AI
   */
  async addElementsToArea(
    imageBase64: string,
    selectionArea: SelectionArea,
    description: string,
    mimeType: string = 'image/jpeg',
    pencilPath?: { x: number; y: number }[]
  ): Promise<AISelectionResponse> {
    try {
      console.log('➕ AI Add: Processing selected area...');
      console.log('📍 Selection details:', {
        boundingBox: {
          x: selectionArea.x,
          y: selectionArea.y,
          width: selectionArea.width,
          height: selectionArea.height,
        },
        pencilPathPoints: pencilPath ? pencilPath.length : 0,
        firstFewPoints: pencilPath ? pencilPath.slice(0, 5) : 'None'
      });
      console.log('📝 Add description:', description);

      // Calculate relative coordinates (0-1 range)
      const relativeArea = {
        x: selectionArea.x / 1024, // Assuming 1024px image width
        y: selectionArea.y / 1024, // Assuming 1024px image height
        width: selectionArea.width / 1024,
        height: selectionArea.height / 1024,
      };

      // Calculate relative position descriptions
      const imageWidth = 1024;
      const imageHeight = 1024;
      const centerX = selectionArea.x + selectionArea.width / 2;
      const centerY = selectionArea.y + selectionArea.height / 2;
      
      let horizontalPos = 'center';
      if (centerX < imageWidth * 0.33) horizontalPos = 'LEFT SIDE';
      else if (centerX > imageWidth * 0.66) horizontalPos = 'RIGHT SIDE';
      else horizontalPos = 'CENTER';
      
      let verticalPos = 'middle';
      if (centerY < imageHeight * 0.33) verticalPos = 'TOP';
      else if (centerY > imageHeight * 0.66) verticalPos = 'BOTTOM';
      else verticalPos = 'MIDDLE';
      
      const addPrompt = `TASK: Add REAL PHYSICAL OBJECTS to this image - specifically: "${description}"

IMPORTANT: Add actual 3D objects/items, NOT text or labels! Generate photorealistic objects in the scene.

PLACEMENT: Place the objects in the ${horizontalPos} ${verticalPos} area of the image (approximately at coordinates x=${Math.round(centerX)}, y=${Math.round(centerY)}).

CRITICAL RULES:
- Add REAL OBJECTS (like toys, furniture, decorations, etc.) - NOT TEXT
- The objects MUST be placed in the ${horizontalPos} ${verticalPos} region
- Size should fit within approximately ${Math.round(selectionArea.width)}x${Math.round(selectionArea.height)} pixels
- Match the existing lighting, perspective, and style perfectly
- Make it look natural, photorealistic, and seamlessly integrated
- Do NOT add text, labels, or captions - only physical objects
- Do NOT add the element anywhere else in the image

Generate and add "${description}" as REAL PHYSICAL OBJECTS (not text) in the ${horizontalPos} ${verticalPos} area.`;

      // Add retry logic for 500 errors
      let retryCount = 0;
      const maxRetries = 3;
      let response: any;
      
      while (retryCount < maxRetries) {
        try {
          console.log(`🔄 Attempting Gemini Flash generation... (${retryCount + 1}/${maxRetries})`);
          response = await this.geminiFlashService.generateContent({
            prompt: addPrompt,
            imageData: imageBase64,
            mimeType: mimeType,
          });
          
          // If we get here, the call succeeded
          console.log('✅ Gemini Flash call succeeded');
          break;
          
        } catch (error: any) {
          console.error(`❌ Attempt ${retryCount + 1} failed:`, error);
          
          // Check if it's a 500 error that we should retry
          const errorMessage = error.message || error.toString();
          if (errorMessage.includes('500') || errorMessage.includes('Internal error')) {
            retryCount++;
            if (retryCount < maxRetries) {
              console.log(`⏱️ Retrying in 2 seconds... (${retryCount}/${maxRetries})`);
              await new Promise(resolve => setTimeout(resolve, 2000));
              continue; // Try again
            } else {
              console.log('❌ Max retries reached for 500 error');
              return {
                success: false,
                error: `Gemini Flash failed after ${maxRetries} attempts (500 error)`,
              };
            }
          } else {
            // Non-500 error, don't retry
            console.log('❌ Non-retryable error occurred');
            return {
              success: false,
              error: error instanceof Error ? error.message : 'Failed to add elements',
            };
          }
        }
      }

      // Process the response
      if (response && response.success && response.imageUrl) {
        console.log('✅ AI Add: Successfully added elements to selected area');
        return {
          success: true,
          imageUrl: response.imageUrl,
        };
      } else {
        console.log('❌ Response indicates failure:', response);
        return {
          success: false,
          error: response?.error || 'Failed to add elements - no image returned',
        };
      }

    } catch (error) {
      console.error('❌ AI Add unexpected error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unexpected error in add operation',
      };
    }
  }

  /**
   * Modify with reference - Use EXACT same method as bulk generation
   */
  async modifyAreaWithReferences(
    imageBase64: string,
    selectionArea: SelectionArea,
    description: string,
    referenceImagesBase64: string[],
    mimeType: string = 'image/jpeg',
    pencilPath?: { x: number; y: number }[]
  ): Promise<AISelectionResponse> {
    try {
      // Calculate position description
      const relativeX = (selectionArea.x / 1024 * 100).toFixed(0);
      const relativeY = (selectionArea.y / 1024 * 100).toFixed(0);
      
      let position = '';
      if (relativeY < 33) position += 'top';
      else if (relativeY < 66) position += 'middle';
      else position += 'bottom';
      position += ' ';
      if (relativeX < 33) position += 'left';
      else if (relativeX < 66) position += 'center';
      else position += 'right';
      
      // Combine main image + references into array (same as bulk generation)
      const allImages = [imageBase64, ...referenceImagesBase64];
      
      // Enhanced prompt with position
      const prompt = `${description}. Place the new element in the ${position} area of the scene. Use the first image as the base and seamlessly integrate elements from the other image(s). Keep the original scene composition. Match lighting and perspective. Professional quality.`;

      // Use EXACT same method as bulk generation
      const response = await this.geminiFlashService.generateContent({
        prompt: prompt,
        imageData: allImages, // Array of base64 strings (same as bulk generation!)
        mimeType: 'image/jpeg'
      });

      if (response && response.success && response.imageUrl) {
        return {
          success: true,
          imageUrl: response.imageUrl,
        };
      } else {
        return {
          success: false,
          error: response?.error || 'Failed',
        };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Error',
      };
    }
  }

  /**
   * Test if the service is ready
   */
  async testConnection(): Promise<boolean> {
    try {
      return await this.geminiFlashService.testConnection();
    } catch (error) {
      console.error('❌ AI Selection Service connection test failed:', error);
      return false;
    }
  }

  /**
   * Get service status
   */
  getStatus(): string {
    return 'AI Selection Service ready - Delete and Add elements using Gemini 2.5 Flash Image Preview';
  }
}

export default AISelectionService;
