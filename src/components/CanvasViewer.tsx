import React, { useRef, useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { Annotation, CanvasState, Comment } from '../types/navigation';
import { CommentDialog } from './CommentDialog';
import { EmojiPicker } from './EmojiPicker';
import { TextInputDialog } from './TextInputDialog';
import { theme } from '../constants/theme';

interface CanvasViewerProps {
  imageUrl?: string;
  annotations: Annotation[];
  comments: Comment[];
  canvasState: CanvasState;
  onCanvasStateChange: (state: Partial<CanvasState>) => void;
  onAnnotationAdd: (annotation: Annotation) => void;
  onAnnotationUpdate: (id: string, updates: Partial<Annotation>) => void;
  onAnnotationDelete: (id: string) => void;
  onCommentAdd: (comment: Omit<Comment, 'id' | 'createdAt'>) => void;
  onSelectionComplete?: (selectionData: { boundingBox: { x: number; y: number; width: number; height: number }, pencilPath: { x: number; y: number }[] }, toolType: 'selection-delete' | 'selection-add' | 'selection-modify') => void;
  authorName?: string;
  // Crop tool props
  cropSelection?: { x: number; y: number; width: number; height: number } | null;
  onCropChange?: (selection: { x: number; y: number; width: number; height: number } | null) => void;
}

const CanvasViewer: React.FC<CanvasViewerProps> = ({
  imageUrl,
  annotations,
  comments,
  canvasState,
  onCanvasStateChange,
  onAnnotationAdd,
  onAnnotationUpdate,
  onAnnotationDelete,
  onCommentAdd,
  onSelectionComplete,
  authorName = 'User',
  cropSelection,
  onCropChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [lastPoint, setLastPoint] = useState<{ x: number; y: number } | null>(null);
  const [currentPath, setCurrentPath] = useState<{ x: number; y: number }[]>([]);
  const [selectionArea, setSelectionArea] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const [commentDialog, setCommentDialog] = useState<{
    visible: boolean;
    position: { x: number; y: number };
    annotationId?: string;
  }>({ visible: false, position: { x: 0, y: 0 } });

  const [tempAnnotation, setTempAnnotation] = useState<Annotation | null>(null);
  
  const [emojiPicker, setEmojiPicker] = useState<{
    visible: boolean;
    position: { x: number; y: number };
  }>({ visible: false, position: { x: 0, y: 0 } });

  const [textDialog, setTextDialog] = useState<{
    visible: boolean;
    position: { x: number; y: number };
    annotationId?: string;
    initialText: string;
  }>({ visible: false, position: { x: 0, y: 0 }, initialText: '' });
  
  // Dragging state for annotations
  const [dragState, setDragState] = useState<{
    isDragging: boolean;
    isResizing: boolean;
    annotationId: string | null;
    startPos: { x: number; y: number };
    originalPos: { x: number; y: number };
    originalBounds?: { x: number; y: number; width: number; height: number };
    resizeHandle?: 'nw' | 'ne' | 'sw' | 'se'; // resize handle direction
  }>({ 
    isDragging: false, 
    isResizing: false,
    annotationId: null, 
    startPos: { x: 0, y: 0 }, 
    originalPos: { x: 0, y: 0 } 
  });

  const [selectedAnnotation, setSelectedAnnotation] = useState<Annotation | null>(null);
  
  // Crop dragging state
  const [cropDragState, setCropDragState] = useState<{
    isDragging: boolean;
    isResizing: boolean;
    startPos: { x: number; y: number };
    originalCrop: { x: number; y: number; width: number; height: number } | null;
    resizeHandle?: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';
  }>({
    isDragging: false,
    isResizing: false,
    startPos: { x: 0, y: 0 },
    originalCrop: null,
  });

  // Helper function to get pixel color at coordinates
  const getPixelColor = useCallback((coords: { x: number; y: number }) => {
    if (!canvasRef.current) return '#000000';
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '#000000';
    
    try {
      const imageData = ctx.getImageData(coords.x, coords.y, 1, 1);
      const [r, g, b] = imageData.data;
      return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    } catch (error) {
      return '#000000';
    }
  }, []);
  
  // Image transform state
  const [imageTransform, setImageTransform] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
    scale: number;
  }>({ x: 0, y: 0, width: 0, height: 0, scale: 1 });
  
  // Canvas update optimization
  const lastUpdateRef = useRef<number>(0);
  
  // Image cache to prevent reloading and blinking
  const imageCache = useRef<Map<string, HTMLImageElement>>(new Map());
  
  // Get cached image or create new one
  const getCachedImage = useCallback((imageUrl: string): HTMLImageElement | null => {
    if (imageCache.current.has(imageUrl)) {
      const cachedImg = imageCache.current.get(imageUrl)!;
      return cachedImg.complete ? cachedImg : null;
    }
    
    // Create and cache new image
    const img = new Image();
    img.crossOrigin = 'anonymous';
    imageCache.current.set(imageUrl, img);
    
    img.onload = () => {
      // Trigger a single redraw when image loads
      requestAnimationFrame(() => {
        if (canvasRef.current) {
          // Force a redraw by updating a state that triggers useEffect
          setLastPoint({ x: 0, y: 0 });
          setLastPoint(null);
        }
      });
    };
    
    img.src = imageUrl;
    return null; // Not ready yet
  }, []);

  // Convert screen coordinates to image-relative coordinates (0-1 range)
  const screenToImageCoords = useCallback((screenPoint: { x: number; y: number }) => {
    if (!imageTransform.width || !imageTransform.height) return { x: 0, y: 0 };
    
    const relativeX = (screenPoint.x - imageTransform.x) / imageTransform.width;
    const relativeY = (screenPoint.y - imageTransform.y) / imageTransform.height;
    
    return {
      x: Math.max(0, Math.min(1, relativeX)),
      y: Math.max(0, Math.min(1, relativeY))
    };
  }, [imageTransform]);

  // Convert image-relative coordinates (0-1 range) to screen coordinates
  const imageToScreenCoords = useCallback((imagePoint: { x: number; y: number }) => {
    return {
      x: imageTransform.x + (imagePoint.x * imageTransform.width),
      y: imageTransform.y + (imagePoint.y * imageTransform.height)
    };
  }, [imageTransform]);

  // Initialize and resize canvas
  const initializeCanvas = useCallback(() => {
    if (Platform.OS === 'web' && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Set canvas size to match container with device pixel ratio
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        canvas.style.width = rect.width + 'px';
        canvas.style.height = rect.height + 'px';
        
        // Scale context to match device pixel ratio
        ctx.scale(dpr, dpr);
        
        // Enable smooth drawing
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.imageSmoothingEnabled = true;
        
        // Trigger redraw after resize (delayed to ensure drawCanvas is available)
        setTimeout(() => {
          if (canvasRef.current) {
            // Force a redraw by updating state
            setLastPoint({ x: 0, y: 0 });
            setLastPoint(null);
          }
        }, 10);
      }
    }
  }, []);

  // Initialize canvas
  useEffect(() => {
    initializeCanvas();
  }, [initializeCanvas]);

  // Handle window resize (fixes console open/close issue)
  useEffect(() => {
    if (Platform.OS === 'web') {
      const handleResize = () => {
        // Debounce resize events
        setTimeout(initializeCanvas, 100);
      };
      
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }
  }, [initializeCanvas]);

  // Load and draw image
  const drawCanvas = useCallback(() => {
    if (Platform.OS !== 'web' || !canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Get canvas display size (not scaled size)
    const displayWidth = canvas.offsetWidth;
    const displayHeight = canvas.offsetHeight;

    // Clear canvas
    ctx.clearRect(0, 0, displayWidth, displayHeight);

    // Draw image if loaded
    if (imageRef.current && imageRef.current.complete) {
      const img = imageRef.current;
      
      // Calculate image position and size based on display dimensions
      const baseScale = Math.min(
        (displayWidth * 0.8) / img.width,
        (displayHeight * 0.8) / img.height
      );
      const finalScale = baseScale * canvasState.scale;
      
      const width = img.width * finalScale;
      const height = img.height * finalScale;
      const x = (displayWidth - width) / 2 + canvasState.translateX;
      const y = (displayHeight - height) / 2 + canvasState.translateY;
      
      // Update image transform state for coordinate conversion (only if changed to prevent infinite loop)
      const newTransform = { x, y, width, height, scale: finalScale };
      setImageTransform(prev => {
        if (!prev || prev.x !== x || prev.y !== y || prev.width !== width || prev.height !== height || prev.scale !== finalScale) {
          return newTransform;
        }
        return prev;
      });
      
      // Draw image
      ctx.drawImage(img, x, y, width, height);
    }

    // Draw annotations
    drawAnnotations(ctx);
    
    // Draw selection brush path ON TOP of everything (SUPER VISIBLE pencil-style selection)
    if ((canvasState.currentTool === 'selection-delete' || canvasState.currentTool === 'selection-add' || canvasState.currentTool === 'selection-modify') && currentPath.length > 0) {
      ctx.save();
      
      // MAKE IT VISIBLE - Semi-transparent as requested, BIG size
      ctx.globalAlpha = 0.6; // Semi-transparent
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      
      // Set semi-transparent colors
      const isDelete = canvasState.currentTool === 'selection-delete';
      const isModify = canvasState.currentTool === 'selection-modify';
      const mainColor = isDelete ? 'rgba(255, 0, 0, 0.7)' : isModify ? 'rgba(66, 102, 241, 0.7)' : 'rgba(0, 255, 0, 0.7)'; // Red/Blue/Green
      const borderColor = 'rgba(255, 255, 255, 0.9)'; // Semi-transparent white border
      
      // Draw circles along the path for visibility (smaller size)
      for (let i = 0; i < currentPath.length; i++) {
        const point = imageToScreenCoords(currentPath[i]);
        
        // Draw WHITE border circle (smaller)
        ctx.fillStyle = borderColor;
        ctx.beginPath();
        ctx.arc(point.x, point.y, 18, 0, 2 * Math.PI); // 36px diameter border
        ctx.fill();
        
        // Draw COLORED inner circle
        ctx.fillStyle = mainColor;
        ctx.beginPath();
        ctx.arc(point.x, point.y, 15, 0, 2 * Math.PI); // 30px diameter main
        ctx.fill();
      }
      
      // Draw connecting line between circles
      if (currentPath.length > 1) {
        // White border line
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 35; // Smaller thick border
        ctx.beginPath();
        const firstPoint = imageToScreenCoords(currentPath[0]);
        ctx.moveTo(firstPoint.x, firstPoint.y);
        for (let i = 1; i < currentPath.length; i++) {
          const point = imageToScreenCoords(currentPath[i]);
          ctx.lineTo(point.x, point.y);
        }
        ctx.stroke();
        
        // Colored inner line
        ctx.strokeStyle = mainColor;
        ctx.lineWidth = 30; // Smaller main line
        ctx.beginPath();
        ctx.moveTo(firstPoint.x, firstPoint.y);
        for (let i = 1; i < currentPath.length; i++) {
          const point = imageToScreenCoords(currentPath[i]);
          ctx.lineTo(point.x, point.y);
        }
        ctx.stroke();
      }
      
      ctx.restore();
    }
    
    // Draw crop selection rectangle
    if (canvasState.currentTool === 'crop' && cropSelection && imageTransform) {
      ctx.save();
      
      // Convert crop coordinates (image-relative) to screen coordinates
      const cropScreenX = imageTransform.x + (cropSelection.x * imageTransform.scale);
      const cropScreenY = imageTransform.y + (cropSelection.y * imageTransform.scale);
      const cropScreenWidth = cropSelection.width * imageTransform.scale;
      const cropScreenHeight = cropSelection.height * imageTransform.scale;
      
      // Darken area outside crop
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      // Top
      ctx.fillRect(0, 0, displayWidth, cropScreenY);
      // Bottom
      ctx.fillRect(0, cropScreenY + cropScreenHeight, displayWidth, displayHeight - cropScreenY - cropScreenHeight);
      // Left
      ctx.fillRect(0, cropScreenY, cropScreenX, cropScreenHeight);
      // Right
      ctx.fillRect(cropScreenX + cropScreenWidth, cropScreenY, displayWidth - cropScreenX - cropScreenWidth, cropScreenHeight);
      
      // Draw crop rectangle border
      ctx.strokeStyle = '#4266F1';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(cropScreenX, cropScreenY, cropScreenWidth, cropScreenHeight);
      ctx.setLineDash([]);
      
      // Draw resize handles (corners and edges)
      const handleSize = 10;
      ctx.fillStyle = '#4266F1';
      
      const handles = [
        { x: cropScreenX, y: cropScreenY, cursor: 'nw-resize' }, // NW
        { x: cropScreenX + cropScreenWidth, y: cropScreenY, cursor: 'ne-resize' }, // NE
        { x: cropScreenX, y: cropScreenY + cropScreenHeight, cursor: 'sw-resize' }, // SW
        { x: cropScreenX + cropScreenWidth, y: cropScreenY + cropScreenHeight, cursor: 'se-resize' }, // SE
        { x: cropScreenX + cropScreenWidth / 2, y: cropScreenY, cursor: 'n-resize' }, // N
        { x: cropScreenX + cropScreenWidth / 2, y: cropScreenY + cropScreenHeight, cursor: 's-resize' }, // S
        { x: cropScreenX, y: cropScreenY + cropScreenHeight / 2, cursor: 'w-resize' }, // W
        { x: cropScreenX + cropScreenWidth, y: cropScreenY + cropScreenHeight / 2, cursor: 'e-resize' }, // E
      ];
      
      handles.forEach(handle => {
        ctx.fillRect(handle.x - handleSize / 2, handle.y - handleSize / 2, handleSize, handleSize);
        // White border for visibility
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1;
        ctx.strokeRect(handle.x - handleSize / 2, handle.y - handleSize / 2, handleSize, handleSize);
      });
      
      ctx.restore();
    }
  }, [canvasState.scale, canvasState.translateX, canvasState.translateY, annotations, currentPath, canvasState.currentTool, imageToScreenCoords, cropSelection, imageTransform]);

  // Get annotation color based on comment status
  const getAnnotationColor = useCallback((annotation: Annotation) => {
    // Find the comment associated with this annotation
    const comment = comments.find(c => c.annotationId === annotation.id);
    
    if (comment?.status === 'viewed') {
      return '#2196F3'; // Blue for viewed
    } else if (comment?.status === 'done') {
      return '#4CAF50'; // Green for done
    }
    
    // Default color
    return annotation.color;
  }, [comments]);

  // Helper function to check if two paths intersect (for eraser collision detection)
  const pathsIntersect = useCallback((path1: { x: number; y: number }[], path2: { x: number; y: number }[], eraserSize: number): boolean => {
    const threshold = eraserSize / 2;
    
    for (const point1 of path1) {
      for (const point2 of path2) {
        const distance = Math.sqrt(
          Math.pow(point1.x - point2.x, 2) + Math.pow(point1.y - point2.y, 2)
        );
        if (distance <= threshold) {
          return true;
        }
      }
    }
    return false;
  }, []);

  // Helper function to calculate distance from point to line
  const distancePointToLine = (point: { x: number; y: number }, lineStart: { x: number; y: number }, lineEnd: { x: number; y: number }): number => {
    const A = point.x - lineStart.x;
    const B = point.y - lineStart.y;
    const C = lineEnd.x - lineStart.x;
    const D = lineEnd.y - lineStart.y;

    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    
    if (lenSq === 0) return Math.sqrt(A * A + B * B); // Line is a point
    
    let param = dot / lenSq;
    
    let xx, yy;
    
    if (param < 0) {
      xx = lineStart.x;
      yy = lineStart.y;
    } else if (param > 1) {
      xx = lineEnd.x;
      yy = lineEnd.y;
    } else {
      xx = lineStart.x + param * C;
      yy = lineStart.y + param * D;
    }
    
    const dx = point.x - xx;
    const dy = point.y - yy;
    return Math.sqrt(dx * dx + dy * dy);
  };

  // Draw annotations
  const drawAnnotations = useCallback((ctx: CanvasRenderingContext2D) => {
    // Get all eraser annotations to check for intersections
    const eraserAnnotations = annotations.filter(ann => ann.type === 'eraser');
    
    // Filter out annotations that intersect with eraser paths
    const visibleAnnotations = annotations.filter(annotation => {
      if (annotation.type === 'eraser') return false; // Don't draw eraser paths themselves
      
      // Check if this annotation intersects with any eraser
      for (const eraserAnn of eraserAnnotations) {
        if (eraserAnn.path && annotation.path) {
          if (pathsIntersect(annotation.path, eraserAnn.path, eraserAnn.size * 2)) {
            return false; // This annotation is erased
          }
        }
      }
      return true; // This annotation is visible
    });
    
    // Draw permanent annotations
    visibleAnnotations.forEach(annotation => {
      ctx.save();
      const annotationColor = getAnnotationColor(annotation);
      ctx.strokeStyle = annotationColor;
      ctx.fillStyle = annotationColor;
      ctx.lineWidth = annotation.size;
      ctx.globalAlpha = annotation.opacity;

      switch (annotation.type) {
        case 'pen':
          if (annotation.path && annotation.path.length > 1) {
            ctx.beginPath();
            // Convert relative coordinates to screen coordinates
            const firstPoint = imageToScreenCoords(annotation.path[0]);
            ctx.moveTo(firstPoint.x, firstPoint.y);
            for (let i = 1; i < annotation.path.length; i++) {
              const point = imageToScreenCoords(annotation.path[i]);
              ctx.lineTo(point.x, point.y);
            }
            ctx.stroke();
          }
          break;
        case 'eraser':
          // Eraser annotations are handled differently - they remove other annotations
          // The eraser path itself is not drawn, but stored for collision detection
          break;
        case 'pattern':
          if (annotation.path && annotation.path.length > 1) {
            // Pattern brush draws shapes along the path
            const patterns = ['circle', 'square', 'cross', 'star', 'diamond'];
            const patternType = annotation.data?.pattern || 'circle';
            const spacing = annotation.size * 2;
            
            ctx.save();
            ctx.fillStyle = annotation.color;
            ctx.strokeStyle = annotation.color;
            
            for (let i = 0; i < annotation.path.length; i += Math.max(1, Math.floor(spacing / 4))) {
              const point = imageToScreenCoords(annotation.path[i]);
              
              switch (patternType) {
                case 'circle':
                  ctx.beginPath();
                  ctx.arc(point.x, point.y, annotation.size / 2, 0, 2 * Math.PI);
                  ctx.fill();
                  break;
                case 'square':
                  ctx.fillRect(point.x - annotation.size / 2, point.y - annotation.size / 2, annotation.size, annotation.size);
                  break;
                case 'cross':
                  ctx.lineWidth = 2;
                  ctx.beginPath();
                  ctx.moveTo(point.x - annotation.size / 2, point.y);
                  ctx.lineTo(point.x + annotation.size / 2, point.y);
                  ctx.moveTo(point.x, point.y - annotation.size / 2);
                  ctx.lineTo(point.x, point.y + annotation.size / 2);
                  ctx.stroke();
                  break;
                case 'diamond':
                  ctx.beginPath();
                  ctx.moveTo(point.x, point.y - annotation.size / 2);
                  ctx.lineTo(point.x + annotation.size / 2, point.y);
                  ctx.lineTo(point.x, point.y + annotation.size / 2);
                  ctx.lineTo(point.x - annotation.size / 2, point.y);
                  ctx.closePath();
                  ctx.fill();
                  break;
              }
            }
            ctx.restore();
          }
          break;
        case 'rectangle':
          if (annotation.bounds) {
            // Convert bounds from relative to screen coordinates
            const screenBounds = {
              x: (annotation.bounds.x / 100) * imageTransform.width + imageTransform.x,
              y: (annotation.bounds.y / 100) * imageTransform.height + imageTransform.y,
              width: (annotation.bounds.width / 100) * imageTransform.width,
              height: (annotation.bounds.height / 100) * imageTransform.height,
            };
            ctx.strokeRect(
              screenBounds.x,
              screenBounds.y,
              screenBounds.width,
              screenBounds.height
            );
          }
          break;
        case 'circle':
          if (annotation.bounds) {
            // Convert bounds from relative to screen coordinates
            const screenBounds = {
              x: (annotation.bounds.x / 100) * imageTransform.width + imageTransform.x,
              y: (annotation.bounds.y / 100) * imageTransform.height + imageTransform.y,
              width: (annotation.bounds.width / 100) * imageTransform.width,
              height: (annotation.bounds.height / 100) * imageTransform.height,
            };
            const centerX = screenBounds.x + screenBounds.width / 2;
            const centerY = screenBounds.y + screenBounds.height / 2;
            const radius = Math.min(screenBounds.width, screenBounds.height) / 2;
            ctx.beginPath();
            ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
            ctx.stroke();
          }
          break;
        case 'line':
          if (annotation.path && annotation.path.length >= 2) {
            const startScreen = imageToScreenCoords(annotation.path[0]);
            const endScreen = imageToScreenCoords(annotation.path[1]);
            ctx.beginPath();
            ctx.moveTo(startScreen.x, startScreen.y);
            ctx.lineTo(endScreen.x, endScreen.y);
            ctx.stroke();
          }
          break;
        case 'arrow':
          if (annotation.path && annotation.path.length >= 2) {
            const startScreen = imageToScreenCoords(annotation.path[0]);
            const endScreen = imageToScreenCoords(annotation.path[1]);
            
            // Draw line
            ctx.beginPath();
            ctx.moveTo(startScreen.x, startScreen.y);
            ctx.lineTo(endScreen.x, endScreen.y);
            ctx.stroke();
            
            // Draw arrowhead
            const angle = Math.atan2(endScreen.y - startScreen.y, endScreen.x - startScreen.x);
            const arrowLength = 15;
            const arrowAngle = Math.PI / 6;
            
            ctx.beginPath();
            ctx.moveTo(endScreen.x, endScreen.y);
            ctx.lineTo(
              endScreen.x - arrowLength * Math.cos(angle - arrowAngle),
              endScreen.y - arrowLength * Math.sin(angle - arrowAngle)
            );
            ctx.moveTo(endScreen.x, endScreen.y);
            ctx.lineTo(
              endScreen.x - arrowLength * Math.cos(angle + arrowAngle),
              endScreen.y - arrowLength * Math.sin(angle + arrowAngle)
            );
            ctx.stroke();
          }
          break;
        case 'text':
          if (annotation.text && annotation.position) {
            const screenPos = imageToScreenCoords(annotation.position);
            const fontSize = annotation.size || 16;
            ctx.font = `${fontSize}px Arial`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            
            // Draw text background for better visibility
            const textMetrics = ctx.measureText(annotation.text);
            const textWidth = textMetrics.width;
            const textHeight = fontSize * 1.2;
            
            // Background
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.fillRect(screenPos.x - 4, screenPos.y - 4, textWidth + 8, textHeight + 8);
            
            // Border
            ctx.strokeStyle = annotation.color;
            ctx.lineWidth = 1;
            ctx.strokeRect(screenPos.x - 4, screenPos.y - 4, textWidth + 8, textHeight + 8);
            
            // Text
            ctx.fillStyle = annotation.color;
            ctx.fillText(annotation.text, screenPos.x, screenPos.y);
            
            // Show resize handles if selected and using select tool
            if (canvasState.currentTool === 'select' && annotation.bounds) {
              const bounds = annotation.bounds;
              const handleSize = 8;
              ctx.fillStyle = '#2196F3';
              ctx.globalAlpha = 0.8;
              
              // Corner handles for resizing (which changes font size)
              const handles = [
                { x: screenPos.x + textWidth, y: screenPos.y, type: 'ne' },
                { x: screenPos.x + textWidth, y: screenPos.y + textHeight, type: 'se' },
              ];
              
              handles.forEach(handle => {
                ctx.fillRect(
                  handle.x - handleSize / 2,
                  handle.y - handleSize / 2,
                  handleSize,
                  handleSize
                );
              });
            }
          }
          break;
        case 'marker':
          if (annotation.position) {
            const screenPos = imageToScreenCoords(annotation.position);
            // Draw marker pin with status-based color
            ctx.beginPath();
            ctx.arc(screenPos.x, screenPos.y, 12, 0, 2 * Math.PI);
            ctx.fill();
            
            // Draw white border
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
            
            // Draw marker number with white text
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 12px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(
              annotation.markerNumber?.toString() || '1', 
              screenPos.x, 
              screenPos.y
            );
          }
          break;
        case 'emoji':
          if (annotation.text && annotation.position) {
            const screenPos = imageToScreenCoords(annotation.position);
            const emojiSize = annotation.size * 2; // Base size multiplier
            
            ctx.font = `${emojiSize}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(annotation.text, screenPos.x, screenPos.y);
            
            // Draw resize handles if this emoji is selected/hovered
            const isSelected = selectedAnnotation?.id === annotation.id;
            if (isSelected) {
              const handleSize = 8;
              const emojiRadius = emojiSize / 2;
              
              // Draw selection circle
              ctx.strokeStyle = '#4f46e5';
              ctx.lineWidth = 2;
              ctx.setLineDash([5, 5]);
              ctx.beginPath();
              ctx.arc(screenPos.x, screenPos.y, emojiRadius + 10, 0, 2 * Math.PI);
              ctx.stroke();
              ctx.setLineDash([]);
              
              // Draw resize handles at corners of bounding box
              const handlePositions = [
                { x: screenPos.x - emojiRadius - 10, y: screenPos.y - emojiRadius - 10 }, // Top-left
                { x: screenPos.x + emojiRadius + 10, y: screenPos.y - emojiRadius - 10 }, // Top-right
                { x: screenPos.x - emojiRadius - 10, y: screenPos.y + emojiRadius + 10 }, // Bottom-left
                { x: screenPos.x + emojiRadius + 10, y: screenPos.y + emojiRadius + 10 }, // Bottom-right
              ];
              
              ctx.fillStyle = '#4f46e5';
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 2;
              
              handlePositions.forEach(pos => {
                ctx.fillRect(pos.x - handleSize/2, pos.y - handleSize/2, handleSize, handleSize);
                ctx.strokeRect(pos.x - handleSize/2, pos.y - handleSize/2, handleSize, handleSize);
              });
            }
          }
          break;
        case 'overlay-image':
          if (annotation.data && annotation.position && annotation.bounds) {
            const screenPos = imageToScreenCoords(annotation.position);
            const isCollapsed = annotation.data.collapsed;
            const displayWidth = isCollapsed ? 20 : annotation.bounds.width;
            const displayHeight = isCollapsed ? 20 : annotation.bounds.height;
            
            if (isCollapsed) {
              // Draw collapsed state as small icon
              ctx.fillStyle = '#666666';
              ctx.globalAlpha = 0.8;
              ctx.beginPath();
              ctx.roundRect(screenPos.x, screenPos.y, displayWidth, displayHeight, 4);
              ctx.fill();
              
              // Draw expand icon
              ctx.fillStyle = '#FFFFFF';
              ctx.font = '12px Arial';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('📎', screenPos.x + displayWidth/2, screenPos.y + displayHeight/2);
            } else {
              // Draw expanded state with cached image
              const cachedImg = getCachedImage(annotation.data.imageUrl);
              
              if (cachedImg) {
                // Draw the actual image (cached, no blinking)
                ctx.globalAlpha = annotation.opacity;
                ctx.save();
                ctx.beginPath();
                ctx.roundRect(screenPos.x, screenPos.y, displayWidth, displayHeight, 8);
                ctx.clip();
                ctx.drawImage(cachedImg, screenPos.x, screenPos.y, displayWidth, displayHeight);
                ctx.restore();
              } else {
                // Draw placeholder while image loads
                ctx.fillStyle = '#e0e0e0';
                ctx.globalAlpha = annotation.opacity;
                ctx.beginPath();
                ctx.roundRect(screenPos.x, screenPos.y, displayWidth, displayHeight, 8);
                ctx.fill();
                
                // Draw loading indicator
                ctx.fillStyle = '#666666';
                ctx.font = '12px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('📷', screenPos.x + displayWidth/2, screenPos.y + displayHeight/2);
              }
              
              // Draw border
              ctx.strokeStyle = '#888888';
              ctx.lineWidth = 1;
              ctx.globalAlpha = 0.5;
              ctx.beginPath();
              ctx.roundRect(screenPos.x, screenPos.y, displayWidth, displayHeight, 8);
              ctx.stroke();
              
              // Draw control buttons and resize handles when selected
              if (canvasState.currentTool === 'select') {
                // Collapse button (top-left)
                ctx.fillStyle = '#FF6B6B';
                ctx.globalAlpha = 0.8;
                ctx.beginPath();
                ctx.arc(screenPos.x + 8, screenPos.y + 8, 6, 0, 2 * Math.PI);
                ctx.fill();
                ctx.fillStyle = '#FFFFFF';
                ctx.font = '8px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('−', screenPos.x + 8, screenPos.y + 8);
                
                // Resize handles (corners)
                const handleSize = 8;
                ctx.fillStyle = '#2196F3';
                ctx.globalAlpha = 0.8;
                
                const handles = [
                  { x: screenPos.x, y: screenPos.y, type: 'nw' },
                  { x: screenPos.x + displayWidth, y: screenPos.y, type: 'ne' },
                  { x: screenPos.x, y: screenPos.y + displayHeight, type: 'sw' },
                  { x: screenPos.x + displayWidth, y: screenPos.y + displayHeight, type: 'se' },
                ];
                
                handles.forEach(handle => {
                  ctx.fillRect(
                    handle.x - handleSize / 2,
                    handle.y - handleSize / 2,
                    handleSize,
                    handleSize
                  );
                });
              }
              
              // Draw visual link to comment
              if (annotation.data.commentId) {
                const relatedMarker = annotations.find(ann => 
                  ann.type === 'marker' && 
                  comments.find(c => c.id === annotation.data.commentId && c.annotationId === ann.id)
                );
                
                if (relatedMarker && relatedMarker.position) {
                  const markerScreenPos = imageToScreenCoords(relatedMarker.position);
                  const connectionStartX = screenPos.x;
                  const connectionStartY = screenPos.y + displayHeight / 2;
                  
                  ctx.strokeStyle = '#CCCCCC';
                  ctx.lineWidth = 1;
                  ctx.globalAlpha = 0.3;
                  ctx.setLineDash([3, 3]);
                  ctx.beginPath();
                  ctx.moveTo(connectionStartX, connectionStartY);
                  ctx.lineTo(markerScreenPos.x, markerScreenPos.y);
                  ctx.stroke();
                  ctx.setLineDash([]);
                }
              }
              
              ctx.globalAlpha = 1;
            }
            
            // Draw expand button for collapsed state
            if (isCollapsed && canvasState.currentTool === 'select') {
              ctx.fillStyle = '#4CAF50';
              ctx.globalAlpha = 0.8;
              ctx.beginPath();
              ctx.arc(screenPos.x + displayWidth + 8, screenPos.y + displayHeight/2, 6, 0, 2 * Math.PI);
              ctx.fill();
              ctx.fillStyle = '#FFFFFF';
              ctx.font = '8px Arial';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('+', screenPos.x + displayWidth + 8, screenPos.y + displayHeight/2);
            }
          }
          break;
        case 'ruler':
        case 'distance':
          if (annotation.startPoint && annotation.endPoint) {
            console.log('Rendering measurement:', annotation.type, annotation);
            const startScreen = imageToScreenCoords(annotation.startPoint);
            const endScreen = imageToScreenCoords(annotation.endPoint);
            
            // Draw measurement line
            ctx.beginPath();
            ctx.moveTo(startScreen.x, startScreen.y);
            ctx.lineTo(endScreen.x, endScreen.y);
            ctx.stroke();
            
            // Draw measurement points
            ctx.beginPath();
            ctx.arc(startScreen.x, startScreen.y, 4, 0, 2 * Math.PI);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(endScreen.x, endScreen.y, 4, 0, 2 * Math.PI);
            ctx.fill();
            
            // Draw distance label
            if (annotation.distance) {
              const midX = (startScreen.x + endScreen.x) / 2;
              const midY = (startScreen.y + endScreen.y) / 2;
              
              ctx.fillStyle = '#fff';
              ctx.strokeStyle = '#000';
              ctx.lineWidth = 3;
              ctx.font = 'bold 14px Arial';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              
              // Format distance with appropriate units
              let text: string;
              const distance = annotation.distance;
              if (distance < 100) {
                text = `${distance}px`;
              } else if (distance < 1000) {
                text = `${distance}px`;
              } else {
                text = `${(distance / 1000).toFixed(1)}k px`;
              }
              
              ctx.strokeText(text, midX, midY - 10);
              ctx.fillStyle = annotation.color;
              ctx.fillText(text, midX, midY - 10);
            }
          }
          break;
        case 'pixel-inspector':
          if (annotation.position && annotation.data) {
            const screenPos = imageToScreenCoords(annotation.position);
            
            // Draw crosshair
            ctx.beginPath();
            ctx.moveTo(screenPos.x - 10, screenPos.y);
            ctx.lineTo(screenPos.x + 10, screenPos.y);
            ctx.moveTo(screenPos.x, screenPos.y - 10);
            ctx.lineTo(screenPos.x, screenPos.y + 10);
            ctx.stroke();
            
            // Draw info box
            const info = `X: ${annotation.data.x}, Y: ${annotation.data.y}`;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
            ctx.fillRect(screenPos.x + 15, screenPos.y - 20, 120, 25);
            
            ctx.fillStyle = '#fff';
            ctx.font = '12px Arial';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(info, screenPos.x + 20, screenPos.y - 7);
          }
          break;
        case 'callout':
          if (annotation.startPoint && annotation.endPoint && annotation.calloutText) {
            const startScreen = imageToScreenCoords(annotation.startPoint);
            const endScreen = imageToScreenCoords(annotation.endPoint);
            
            // Draw callout line
            ctx.beginPath();
            ctx.moveTo(startScreen.x, startScreen.y);
            ctx.lineTo(endScreen.x, endScreen.y);
            ctx.stroke();
            
            // Draw callout text background
            ctx.font = 'bold 14px Arial';
            const textWidth = ctx.measureText(annotation.calloutText).width;
            const padding = 8;
            
            ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
            ctx.fillRect(
              endScreen.x - padding,
              endScreen.y - 20 - padding,
              textWidth + padding * 2,
              20 + padding * 2
            );
            
            // Draw callout text
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText(annotation.calloutText, endScreen.x, endScreen.y - 20);
          }
          break;
      }
      ctx.restore();
    });

    // Draw temporary annotation (not yet saved)
    if (tempAnnotation) {
      ctx.save();
      ctx.strokeStyle = tempAnnotation.color;
      ctx.fillStyle = tempAnnotation.color;
      ctx.lineWidth = tempAnnotation.size;
      ctx.globalAlpha = tempAnnotation.opacity;

      if (tempAnnotation.type === 'marker' && tempAnnotation.position) {
        const screenPos = imageToScreenCoords(tempAnnotation.position);
        
        // Draw marker circle with pulsing effect to indicate it's temporary
        const pulseAlpha = 0.5 + 0.3 * Math.sin(Date.now() / 300);
        ctx.globalAlpha = pulseAlpha;
        
        ctx.beginPath();
        ctx.arc(screenPos.x, screenPos.y, 15, 0, 2 * Math.PI);
        ctx.fill();
        
        // Draw white border
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        // Draw marker number with white text
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          tempAnnotation.markerNumber?.toString() || '?', 
          screenPos.x, 
          screenPos.y
        );
      }
      ctx.restore();
    }

  }, [annotations, tempAnnotation, currentPath, canvasState.currentTool, imageToScreenCoords, getAnnotationColor, pathsIntersect]);

  // Load image when URL changes
  useEffect(() => {
    if (Platform.OS === 'web' && imageUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        imageRef.current = img;
        drawCanvas();
      };
      img.src = imageUrl;
    } else {
      drawCanvas();
    }
  }, [imageUrl, drawCanvas]);

  // Animation loop for pulsing selection
  useEffect(() => {
    let animationFrame: number;
    
    const animate = () => {
      if ((selectionArea || currentPath.length > 0) && ['selection-delete', 'selection-add', 'selection-modify'].includes(canvasState.currentTool)) {
        drawCanvas(); // Redraw with pulsing animation
      }
      animationFrame = requestAnimationFrame(animate);
    };
    
    if ((selectionArea || currentPath.length > 0) && ['selection-delete', 'selection-add', 'selection-modify'].includes(canvasState.currentTool)) {
      animationFrame = requestAnimationFrame(animate);
    }
    
    return () => {
      if (animationFrame) {
        cancelAnimationFrame(animationFrame);
      }
    };
  }, [selectionArea, currentPath, canvasState.currentTool, drawCanvas]);

  // Redraw when canvas state or annotations change
  useEffect(() => {
    drawCanvas();
  }, [drawCanvas, annotations]);

  // Get canvas coordinates from mouse event
  const getCanvasCoordinates = (event: MouseEvent | React.MouseEvent) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = 'clientX' in event ? event.clientX : (event as any).nativeEvent.clientX;
    const clientY = 'clientY' in event ? event.clientY : (event as any).nativeEvent.clientY;
    
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  // Check if click is on a control button or resize handle
  const getClickedControl = (coords: { x: number; y: number }) => {
    for (let i = annotations.length - 1; i >= 0; i--) {
      const annotation = annotations[i];
      
      // Check emoji resize handles
      if (annotation.type === 'emoji' && annotation.position && canvasState.currentTool === 'select') {
        const screenPos = imageToScreenCoords(annotation.position);
        const emojiSize = annotation.size * 2;
        const emojiRadius = emojiSize / 2;
        const handleSize = 8;
        
        const handlePositions = [
          { id: 'nw', x: screenPos.x - emojiRadius - 10, y: screenPos.y - emojiRadius - 10 },
          { id: 'ne', x: screenPos.x + emojiRadius + 10, y: screenPos.y - emojiRadius - 10 },
          { id: 'sw', x: screenPos.x - emojiRadius - 10, y: screenPos.y + emojiRadius + 10 },
          { id: 'se', x: screenPos.x + emojiRadius + 10, y: screenPos.y + emojiRadius + 10 },
        ];
        
        for (const handle of handlePositions) {
          const distance = Math.sqrt(
            Math.pow(coords.x - handle.x, 2) + Math.pow(coords.y - handle.y, 2)
          );
          if (distance <= handleSize) {
            return { type: 'emoji-resize', annotationId: annotation.id, handle: handle.id };
          }
        }
      }
      
      if (annotation.type === 'overlay-image' && annotation.position && annotation.bounds && canvasState.currentTool === 'select') {
        const screenPos = imageToScreenCoords(annotation.position);
        const isCollapsed = annotation.data?.collapsed;
        const displayWidth = isCollapsed ? 20 : annotation.bounds.width;
        const displayHeight = isCollapsed ? 20 : annotation.bounds.height;
        
        if (!isCollapsed) {
          // Check collapse button (top-left)
          const collapseButtonX = screenPos.x + 8;
          const collapseButtonY = screenPos.y + 8;
          const distanceToCollapse = Math.sqrt(
            Math.pow(coords.x - collapseButtonX, 2) + 
            Math.pow(coords.y - collapseButtonY, 2)
          );
          if (distanceToCollapse <= 6) {
            return { type: 'collapse', annotationId: annotation.id };
          }
          
          // Check resize handles
          const handleSize = 8;
          const handles = [
            { x: screenPos.x, y: screenPos.y, type: 'nw' },
            { x: screenPos.x + displayWidth, y: screenPos.y, type: 'ne' },
            { x: screenPos.x, y: screenPos.y + displayHeight, type: 'sw' },
            { x: screenPos.x + displayWidth, y: screenPos.y + displayHeight, type: 'se' },
          ];
          
          for (const handle of handles) {
            if (
              coords.x >= handle.x - handleSize / 2 &&
              coords.x <= handle.x + handleSize / 2 &&
              coords.y >= handle.y - handleSize / 2 &&
              coords.y <= handle.y + handleSize / 2
            ) {
              return { type: 'resize', annotationId: annotation.id, handle: handle.type };
            }
          }
        } else {
          // Check expand button for collapsed state
          const expandButtonX = screenPos.x + displayWidth + 8;
          const expandButtonY = screenPos.y + displayHeight / 2;
          const distanceToExpand = Math.sqrt(
            Math.pow(coords.x - expandButtonX, 2) + 
            Math.pow(coords.y - expandButtonY, 2)
          );
          if (distanceToExpand <= 6) {
            return { type: 'expand', annotationId: annotation.id };
          }
        }
      }
    }
    return null;
  };

  // Check if click is on an annotation
  const getClickedAnnotation = (coords: { x: number; y: number }) => {
    for (let i = annotations.length - 1; i >= 0; i--) {
      const annotation = annotations[i];
      
      // Check measurement tools (ruler/distance) - they use startPoint/endPoint
      if (['ruler', 'distance'].includes(annotation.type) && annotation.startPoint && annotation.endPoint) {
        const startScreen = imageToScreenCoords(annotation.startPoint);
        const endScreen = imageToScreenCoords(annotation.endPoint);
        
        // Check if click is near the measurement line
        const lineDistance = distancePointToLine(coords, startScreen, endScreen);
        if (lineDistance <= 15) { // 15px tolerance for lines
          return annotation;
        }
        
        // Also check if click is near the start or end points
        const startDistance = Math.sqrt(
          Math.pow(coords.x - startScreen.x, 2) + Math.pow(coords.y - startScreen.y, 2)
        );
        const endDistance = Math.sqrt(
          Math.pow(coords.x - endScreen.x, 2) + Math.pow(coords.y - endScreen.y, 2)
        );
        
        if (startDistance <= 20 || endDistance <= 20) {
          return annotation;
        }
      }
      
      if (annotation.position) {
        // Convert annotation's relative position to screen coordinates
        const screenPos = imageToScreenCoords(annotation.position);
        
        // Check overlay images first (rectangular bounds)
        if (annotation.type === 'overlay-image' && annotation.bounds) {
          const isCollapsed = annotation.data?.collapsed;
          const displayWidth = isCollapsed ? 20 : annotation.bounds.width;
          const displayHeight = isCollapsed ? 20 : annotation.bounds.height;
          
          if (
            coords.x >= screenPos.x &&
            coords.x <= screenPos.x + displayWidth &&
            coords.y >= screenPos.y &&
            coords.y <= screenPos.y + displayHeight
          ) {
            return annotation;
          }
        } else {
          // Check other annotations with distance-based detection
          const distance = Math.sqrt(
            Math.pow(coords.x - screenPos.x, 2) + 
            Math.pow(coords.y - screenPos.y, 2)
          );
          
          if (annotation.type === 'marker' && distance <= 15) {
            return annotation;
          } else if (annotation.type === 'text' && distance <= 30) {
            return annotation;
          } else if (annotation.type === 'emoji' && distance <= 30) {
            return annotation;
          }
        }
      }
    }
    return null;
  };

  // Mouse event handlers
  const handleMouseDown = useCallback((event: React.MouseEvent) => {
    if (Platform.OS !== 'web' || !canvasRef.current) return;
    
    const coords = getCanvasCoordinates(event);
    setLastPoint(coords);
    
    // CROP TOOL: Check if clicking on crop area or handles
    if (canvasState.currentTool === 'crop' && cropSelection && imageTransform) {
      const cropScreenX = imageTransform.x + (cropSelection.x * imageTransform.scale);
      const cropScreenY = imageTransform.y + (cropSelection.y * imageTransform.scale);
      const cropScreenWidth = cropSelection.width * imageTransform.scale;
      const cropScreenHeight = cropSelection.height * imageTransform.scale;
      
      const handleSize = 10;
      const handleTolerance = 15; // Larger click area for handles
      
      // Check handles (in order: corners, then edges)
      const handles = [
        { x: cropScreenX, y: cropScreenY, handle: 'nw' as const },
        { x: cropScreenX + cropScreenWidth, y: cropScreenY, handle: 'ne' as const },
        { x: cropScreenX, y: cropScreenY + cropScreenHeight, handle: 'sw' as const },
        { x: cropScreenX + cropScreenWidth, y: cropScreenY + cropScreenHeight, handle: 'se' as const },
        { x: cropScreenX + cropScreenWidth / 2, y: cropScreenY, handle: 'n' as const },
        { x: cropScreenX + cropScreenWidth / 2, y: cropScreenY + cropScreenHeight, handle: 's' as const },
        { x: cropScreenX, y: cropScreenY + cropScreenHeight / 2, handle: 'w' as const },
        { x: cropScreenX + cropScreenWidth, y: cropScreenY + cropScreenHeight / 2, handle: 'e' as const },
      ];
      
      for (const h of handles) {
        const distance = Math.sqrt(Math.pow(coords.x - h.x, 2) + Math.pow(coords.y - h.y, 2));
        if (distance <= handleTolerance) {
          // Start resizing crop
          setCropDragState({
            isDragging: false,
            isResizing: true,
            startPos: coords,
            originalCrop: { ...cropSelection },
            resizeHandle: h.handle,
          });
          return;
        }
      }
      
      // Check if clicking inside crop area (for dragging)
      if (coords.x >= cropScreenX && coords.x <= cropScreenX + cropScreenWidth &&
          coords.y >= cropScreenY && coords.y <= cropScreenY + cropScreenHeight) {
        setCropDragState({
          isDragging: true,
          isResizing: false,
          startPos: coords,
          originalCrop: { ...cropSelection },
        });
        return;
      }
    }
    
    // First check for control clicks (buttons, resize handles)
    const clickedControl = getClickedControl(coords);
    if (clickedControl) {
      if (clickedControl.type === 'collapse') {
        // Collapse the overlay
        onAnnotationUpdate(clickedControl.annotationId, {
          data: { ...annotations.find(a => a.id === clickedControl.annotationId)?.data, collapsed: true }
        });
        return;
      } else if (clickedControl.type === 'expand') {
        // Expand the overlay
        onAnnotationUpdate(clickedControl.annotationId, {
          data: { ...annotations.find(a => a.id === clickedControl.annotationId)?.data, collapsed: false }
        });
        return;
      } else if (clickedControl.type === 'emoji-resize') {
        // Start emoji resize operation
        const annotation = annotations.find(a => a.id === clickedControl.annotationId);
        if (annotation) {
          setSelectedAnnotation(annotation);
          setDragState({
            isDragging: false,
            isResizing: true,
            annotationId: clickedControl.annotationId,
            startPos: coords,
            originalPos: annotation.position || { x: 0, y: 0 },
            resizeHandle: clickedControl.handle as 'nw' | 'ne' | 'sw' | 'se',
          });
        }
        return;
      } else if (clickedControl.type === 'resize') {
        // Start resize operation
        const annotation = annotations.find(a => a.id === clickedControl.annotationId);
        if (annotation && annotation.bounds) {
          setDragState({
            isDragging: false,
            isResizing: true,
            annotationId: clickedControl.annotationId,
            startPos: coords,
            originalPos: annotation.position || { x: 0, y: 0 },
            originalBounds: annotation.bounds,
            resizeHandle: clickedControl.handle as 'nw' | 'ne' | 'sw' | 'se',
          });
        }
        return;
      }
    }
    
    // Check if clicking on an existing annotation
    const clickedAnnotation = getClickedAnnotation(coords);
    if (clickedAnnotation) {
      // Select emoji for resize handles
      if (clickedAnnotation.type === 'emoji') {
        setSelectedAnnotation(clickedAnnotation);
        return;
      }
      
      // Measurement tools (ruler/distance) always open comment dialog when clicked
      if (['ruler', 'distance'].includes(clickedAnnotation.type)) {
        setCommentDialog({
          visible: true,
          position: coords,
          annotationId: clickedAnnotation.id,
        });
        return;
      }
      
      if (canvasState.currentTool === 'select') {
        // Start dragging the annotation (only for draggable types)
        if (clickedAnnotation.position) {
          setDragState({
            isDragging: true,
            isResizing: false,
            annotationId: clickedAnnotation.id,
            startPos: coords,
            originalPos: clickedAnnotation.position,
          });
        }
        return;
      } else {
        // Open comment dialog for this annotation
        setCommentDialog({
          visible: true,
          position: coords,
          annotationId: clickedAnnotation.id,
        });
        return;
      }
    }
    
    if (canvasState.currentTool === 'select') {
      // Pan mode - no drawing
      return;
    }

    // Start drawing
    setSelectedAnnotation(null);
    setIsDrawing(true);
    onCanvasStateChange({ isDrawing: true });

    // Handle different tools
    switch (canvasState.currentTool) {
      case 'selection-delete':
      case 'selection-add':
      case 'selection-modify':
        // COPY PEN TOOL BEHAVIOR - Convert to relative coordinates for path start
        const relativeSelectionCoords = screenToImageCoords(coords);
        setCurrentPath([relativeSelectionCoords]);
        setIsSelecting(true);
        break;
      
      case 'pen':
      case 'eraser':
      case 'pattern':
        // Convert to relative coordinates for path start
        const relativeCoords = screenToImageCoords(coords);
        setCurrentPath([relativeCoords]);
        break;
      
      case 'marker':
        const relativeMarkerPos = screenToImageCoords(coords);
        const markerAnnotation: Annotation = {
          id: Date.now().toString(),
          type: 'marker',
          color: canvasState.currentColor,
          size: canvasState.currentSize,
          opacity: canvasState.currentOpacity,
          position: relativeMarkerPos, // Store as relative coordinates
          markerNumber: annotations.filter(a => a.type === 'marker').length + 1,
          createdAt: new Date().toISOString(),
        };
        
        // Store as temporary annotation until comment is saved
        setTempAnnotation(markerAnnotation);
        
        // Automatically open comment dialog for new marker
        setCommentDialog({
          visible: true,
          position: coords, // Screen coordinates for dialog positioning
          annotationId: markerAnnotation.id,
        });
        
        setIsDrawing(false);
        break;
      
      case 'ruler':
      case 'distance':
        // Start measurement - store start point
        console.log('Starting measurement tool:', canvasState.currentTool);
        const relativeStartPos = screenToImageCoords(coords);
        setCurrentPath([relativeStartPos]);
        break;
      
      case 'pixel-inspector':
        // Show pixel info at clicked position
        const relativePixelPos = screenToImageCoords(coords);
        const pixelInfo = {
          x: Math.round(relativePixelPos.x),
          y: Math.round(relativePixelPos.y),
          color: getPixelColor(coords), // We'll implement this
        };
        
        // Create pixel inspector annotation
        const pixelAnnotation: Annotation = {
          id: Date.now().toString(),
          type: 'pixel-inspector',
          color: canvasState.currentColor,
          size: canvasState.currentSize,
          opacity: canvasState.currentOpacity,
          position: relativePixelPos,
          data: pixelInfo,
          createdAt: new Date().toISOString(),
        };
        
        onAnnotationAdd(pixelAnnotation);
        setIsDrawing(false);
        break;
      
      case 'callout':
        // Create callout line - start with line, then add text
        const relativeCalloutPos = screenToImageCoords(coords);
        setCurrentPath([relativeCalloutPos]);
        break;
      
      case 'text':
        // Create a temporary text annotation and open text editor
        const relativeTextPos = screenToImageCoords(coords);
        const tempTextAnnotation: Annotation = {
          id: Date.now().toString(),
          type: 'text',
          color: canvasState.currentColor,
          size: canvasState.currentSize || 16,
          opacity: canvasState.currentOpacity,
          position: relativeTextPos, // Store as relative coordinates
          text: 'Click to edit text',
          createdAt: new Date().toISOString(),
          bounds: { x: relativeTextPos.x * 100, y: relativeTextPos.y * 100, width: 120, height: 24 }
        };
        
        // Store as temporary annotation until text is entered
        setTempAnnotation(tempTextAnnotation);
        
        // Open text input dialog
        setTextDialog({
          visible: true,
          position: coords,
          annotationId: tempTextAnnotation.id,
          initialText: '',
        });
        
        setIsDrawing(false);
        break;

      case 'rectangle':
      case 'circle':
        // Start shape drawing - store start position
        const relativeShapePos = screenToImageCoords(coords);
        setCurrentPath([relativeShapePos]);
        break;

      case 'line':
      case 'arrow':
        // Start line drawing - store start position
        const relativeLinePos = screenToImageCoords(coords);
        setCurrentPath([relativeLinePos]);
        break;
      
      case 'emoji':
        // Open emoji picker
        setEmojiPicker({
          visible: true,
          position: coords,
        });
        setIsDrawing(false);
        break;
    }
  }, [canvasState, onCanvasStateChange, onAnnotationAdd, annotations, screenToImageCoords, cropSelection, imageTransform, onCropChange]);

  const handleMouseMove = useCallback((event: React.MouseEvent) => {
    if (Platform.OS !== 'web' || !canvasRef.current || !lastPoint) return;
    
    const coords = getCanvasCoordinates(event);
    
    // Handle crop dragging/resizing
    if ((cropDragState.isDragging || cropDragState.isResizing) && cropDragState.originalCrop && imageTransform && onCropChange) {
      const deltaX = coords.x - cropDragState.startPos.x;
      const deltaY = coords.y - cropDragState.startPos.y;
      
      // Convert screen delta to image delta
      const imageDeltaX = deltaX / imageTransform.scale;
      const imageDeltaY = deltaY / imageTransform.scale;
      
      let newCrop = { ...cropDragState.originalCrop };
      
      if (cropDragState.isDragging) {
        // Move the entire crop area
        newCrop.x = cropDragState.originalCrop.x + imageDeltaX;
        newCrop.y = cropDragState.originalCrop.y + imageDeltaY;
        
        // Constrain to image bounds
        if (imageRef.current) {
          newCrop.x = Math.max(0, Math.min(imageRef.current.width - newCrop.width, newCrop.x));
          newCrop.y = Math.max(0, Math.min(imageRef.current.height - newCrop.height, newCrop.y));
        }
      } else if (cropDragState.isResizing && cropDragState.resizeHandle) {
        // Resize based on handle
        const handle = cropDragState.resizeHandle;
        
        if (handle === 'nw' || handle === 'n' || handle === 'ne') {
          // Top edge
          newCrop.y = cropDragState.originalCrop.y + imageDeltaY;
          newCrop.height = cropDragState.originalCrop.height - imageDeltaY;
        }
        if (handle === 'sw' || handle === 's' || handle === 'se') {
          // Bottom edge
          newCrop.height = cropDragState.originalCrop.height + imageDeltaY;
        }
        if (handle === 'nw' || handle === 'w' || handle === 'sw') {
          // Left edge
          newCrop.x = cropDragState.originalCrop.x + imageDeltaX;
          newCrop.width = cropDragState.originalCrop.width - imageDeltaX;
        }
        if (handle === 'ne' || handle === 'e' || handle === 'se') {
          // Right edge
          newCrop.width = cropDragState.originalCrop.width + imageDeltaX;
        }
        
        // Ensure minimum size
        if (newCrop.width < 50) newCrop.width = 50;
        if (newCrop.height < 50) newCrop.height = 50;
        
        // Constrain to image bounds
        if (imageRef.current) {
          newCrop.x = Math.max(0, newCrop.x);
          newCrop.y = Math.max(0, newCrop.y);
          if (newCrop.x + newCrop.width > imageRef.current.width) {
            newCrop.width = imageRef.current.width - newCrop.x;
          }
          if (newCrop.y + newCrop.height > imageRef.current.height) {
            newCrop.height = imageRef.current.height - newCrop.y;
          }
        }
      }
      
      onCropChange(newCrop);
      return;
    }
    
    // Handle annotation dragging
    if (dragState.isDragging && dragState.annotationId) {
      const deltaX = coords.x - dragState.startPos.x;
      const deltaY = coords.y - dragState.startPos.y;
      
      // Convert delta to relative coordinates
      const deltaRelativeX = deltaX / imageTransform.width;
      const deltaRelativeY = deltaY / imageTransform.height;
      
      const newPosition = {
        x: dragState.originalPos.x + deltaRelativeX,
        y: dragState.originalPos.y + deltaRelativeY,
      };
      
      // Update annotation position and bounds for overlay images
      const updates: Partial<Annotation> = { position: newPosition };
      
      // For overlay images, also update bounds coordinates
      const annotation = annotations.find(ann => ann.id === dragState.annotationId);
      if (annotation?.type === 'overlay-image' && annotation.bounds) {
        updates.bounds = {
          ...annotation.bounds,
          x: newPosition.x * 100,
          y: newPosition.y * 100,
        };
        updates.coordinates = [newPosition.x * 100, newPosition.y * 100];
      }
      
      // Throttle updates during dragging to reduce blinking
      const now = Date.now();
      if (now - lastUpdateRef.current > 16) { // ~60fps limit
        onAnnotationUpdate(dragState.annotationId, updates);
        lastUpdateRef.current = now;
      }
      return;
    }
    
    // Handle resizing
    if (dragState.isResizing && dragState.annotationId && dragState.resizeHandle) {
      const deltaX = coords.x - dragState.startPos.x;
      const deltaY = coords.y - dragState.startPos.y;
      
      const annotation = annotations.find(ann => ann.id === dragState.annotationId);
      
      // Handle emoji resizing
      if (annotation?.type === 'emoji') {
        // Calculate size change based on diagonal distance
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
        const sizeMultiplier = dragState.resizeHandle === 'se' || dragState.resizeHandle === 'nw' ? 
          (deltaX + deltaY) / 100 : // Positive for se, negative for nw
          (deltaX - deltaY) / 100;  // For ne and sw handles
        
        const newSize = Math.max(8, Math.min(100, annotation.size + sizeMultiplier));
        
        onAnnotationUpdate(dragState.annotationId, { size: newSize });
        return;
      }
      
      // Handle overlay image resizing
      if (annotation?.type === 'overlay-image' && dragState.originalBounds) {
        let newWidth = dragState.originalBounds.width;
        let newHeight = dragState.originalBounds.height;
        let newX = dragState.originalPos.x;
        let newY = dragState.originalPos.y;
        
        // Calculate new dimensions based on resize handle
        switch (dragState.resizeHandle) {
          case 'se': // Bottom-right
            newWidth = Math.max(20, dragState.originalBounds.width + deltaX);
            newHeight = Math.max(20, dragState.originalBounds.height + deltaY);
            break;
          case 'sw': // Bottom-left
            newWidth = Math.max(20, dragState.originalBounds.width - deltaX);
            newHeight = Math.max(20, dragState.originalBounds.height + deltaY);
            newX = dragState.originalPos.x + (deltaX / imageTransform.width);
            break;
          case 'ne': // Top-right
            newWidth = Math.max(20, dragState.originalBounds.width + deltaX);
            newHeight = Math.max(20, dragState.originalBounds.height - deltaY);
            newY = dragState.originalPos.y + (deltaY / imageTransform.height);
            break;
          case 'nw': // Top-left
            newWidth = Math.max(20, dragState.originalBounds.width - deltaX);
            newHeight = Math.max(20, dragState.originalBounds.height - deltaY);
            newX = dragState.originalPos.x + (deltaX / imageTransform.width);
            newY = dragState.originalPos.y + (deltaY / imageTransform.height);
            break;
        }
        
        const updates: Partial<Annotation> = {
          position: { x: newX, y: newY },
          bounds: { x: newX * 100, y: newY * 100, width: newWidth, height: newHeight },
          data: { ...annotation.data, width: newWidth, height: newHeight }
        };
        
        // Throttle resize updates to reduce blinking
        const now = Date.now();
        if (now - lastUpdateRef.current > 16) { // ~60fps limit
          onAnnotationUpdate(dragState.annotationId, updates);
          lastUpdateRef.current = now;
        }
      }
      return;
    }
    
    if (canvasState.currentTool === 'select' && event.buttons === 1 && !dragState.isDragging) {
      // Pan the canvas
      const deltaX = coords.x - lastPoint.x;
      const deltaY = coords.y - lastPoint.y;
      onCanvasStateChange({
        translateX: canvasState.translateX + deltaX,
        translateY: canvasState.translateY + deltaY,
      });
      setLastPoint(coords);
      return;
    }

    if (!isDrawing) return;

    // Continue drawing for pen/eraser/pattern tools AND selection tools
    if (['pen', 'eraser', 'pattern', 'selection-delete', 'selection-add', 'selection-modify'].includes(canvasState.currentTool)) {
      const relativeCoords = screenToImageCoords(coords);
      const newPath = [...currentPath, relativeCoords];
      setCurrentPath(newPath);
      
      // Draw current stroke in real-time
      const ctx = canvasRef.current.getContext('2d');
      if (ctx && currentPath.length > 0) {
        drawCanvas(); // Redraw everything
        
        // Draw current path using screen coordinates (selection tools already drawn in drawCanvas)
        if (!['selection-delete', 'selection-add', 'selection-modify'].includes(canvasState.currentTool)) {
          ctx.strokeStyle = canvasState.currentColor;
          ctx.lineWidth = canvasState.currentSize;
          ctx.globalAlpha = canvasState.currentOpacity;
          ctx.beginPath();
          const firstScreenPoint = imageToScreenCoords(currentPath[0]);
          ctx.moveTo(firstScreenPoint.x, firstScreenPoint.y);
          for (let i = 1; i < newPath.length; i++) {
            const screenPoint = imageToScreenCoords(newPath[i]);
            ctx.lineTo(screenPoint.x, screenPoint.y);
          }
          ctx.stroke();
        }
      }
    }

    // Preview shapes while drawing
    if (['rectangle', 'circle', 'line', 'arrow'].includes(canvasState.currentTool) && currentPath.length > 0) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        drawCanvas(); // Redraw everything
        
        // Draw shape preview
        ctx.strokeStyle = canvasState.currentColor;
        ctx.lineWidth = canvasState.currentSize;
        ctx.globalAlpha = canvasState.currentOpacity;
        
        const startScreen = imageToScreenCoords(currentPath[0]);
        const endScreen = coords;
        
        ctx.beginPath();
        
        switch (canvasState.currentTool) {
          case 'rectangle':
            const width = endScreen.x - startScreen.x;
            const height = endScreen.y - startScreen.y;
            ctx.strokeRect(startScreen.x, startScreen.y, width, height);
            break;
          case 'circle':
            const centerX = (startScreen.x + endScreen.x) / 2;
            const centerY = (startScreen.y + endScreen.y) / 2;
            const radius = Math.sqrt(Math.pow(endScreen.x - startScreen.x, 2) + Math.pow(endScreen.y - startScreen.y, 2)) / 2;
            ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
            ctx.stroke();
            break;
          case 'line':
            ctx.moveTo(startScreen.x, startScreen.y);
            ctx.lineTo(endScreen.x, endScreen.y);
            ctx.stroke();
            break;
          case 'arrow':
            // Draw line
            ctx.moveTo(startScreen.x, startScreen.y);
            ctx.lineTo(endScreen.x, endScreen.y);
            ctx.stroke();
            
            // Draw arrowhead
            const angle = Math.atan2(endScreen.y - startScreen.y, endScreen.x - startScreen.x);
            const arrowLength = 15;
            const arrowAngle = Math.PI / 6;
            
            ctx.moveTo(endScreen.x, endScreen.y);
            ctx.lineTo(
              endScreen.x - arrowLength * Math.cos(angle - arrowAngle),
              endScreen.y - arrowLength * Math.sin(angle - arrowAngle)
            );
            ctx.moveTo(endScreen.x, endScreen.y);
            ctx.lineTo(
              endScreen.x - arrowLength * Math.cos(angle + arrowAngle),
              endScreen.y - arrowLength * Math.sin(angle + arrowAngle)
            );
            ctx.stroke();
            break;
        }
      }
    }

    // Preview measurement tools while drawing
    if (['ruler', 'distance', 'callout'].includes(canvasState.currentTool) && currentPath.length > 0) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        drawCanvas(); // Redraw everything
        
        // Draw measurement preview
        ctx.strokeStyle = canvasState.currentColor;
        ctx.lineWidth = canvasState.currentSize;
        ctx.globalAlpha = canvasState.currentOpacity;
        
        const startScreen = imageToScreenCoords(currentPath[0]);
        const endScreen = coords;
        
        // Draw line
        ctx.beginPath();
        ctx.moveTo(startScreen.x, startScreen.y);
        ctx.lineTo(endScreen.x, endScreen.y);
        ctx.stroke();
        
        // Draw measurement points
        ctx.beginPath();
        ctx.arc(startScreen.x, startScreen.y, 4, 0, 2 * Math.PI);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(endScreen.x, endScreen.y, 4, 0, 2 * Math.PI);
        ctx.fill();
        
        // Show distance for ruler/distance tools
        if (['ruler', 'distance'].includes(canvasState.currentTool)) {
          const startRelative = currentPath[0];
          const endRelative = screenToImageCoords(endScreen);
          
          // Calculate distance in screen pixels for more meaningful measurements
          const screenDistance = Math.sqrt(
            Math.pow(endScreen.x - startScreen.x, 2) + 
            Math.pow(endScreen.y - startScreen.y, 2)
          );
          
          const midX = (startScreen.x + endScreen.x) / 2;
          const midY = (startScreen.y + endScreen.y) / 2;
          
          ctx.fillStyle = '#fff';
          ctx.strokeStyle = '#000';
          ctx.lineWidth = 3;
          ctx.font = 'bold 14px Arial';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          
          // Format distance with appropriate units
          let text: string;
          if (screenDistance < 100) {
            text = `${Math.round(screenDistance)}px`;
          } else if (screenDistance < 1000) {
            text = `${Math.round(screenDistance)}px`;
          } else {
            text = `${(screenDistance / 1000).toFixed(1)}k px`;
          }
          
          ctx.strokeText(text, midX, midY - 10);
          ctx.fillStyle = canvasState.currentColor;
          ctx.fillText(text, midX, midY - 10);
        }
      }
    }
    
    setLastPoint(coords);
  }, [isDrawing, lastPoint, canvasState, onCanvasStateChange, currentPath, drawCanvas, screenToImageCoords, imageToScreenCoords, dragState, imageTransform, onAnnotationUpdate, cropDragState, cropSelection, onCropChange]);

  const handleMouseUp = useCallback(() => {
    // Stop crop dragging or resizing
    if (cropDragState.isDragging || cropDragState.isResizing) {
      setCropDragState({
        isDragging: false,
        isResizing: false,
        startPos: { x: 0, y: 0 },
        originalCrop: null,
      });
      return;
    }
    
    // Stop annotation dragging or resizing
    if (dragState.isDragging || dragState.isResizing) {
      setDragState({ 
        isDragging: false, 
        isResizing: false,
        annotationId: null, 
        startPos: { x: 0, y: 0 }, 
        originalPos: { x: 0, y: 0 } 
      });
      return;
    }
    
    if (!isDrawing) return;
    
    setIsDrawing(false);
    setLastPoint(null);
    onCanvasStateChange({ isDrawing: false });

    // Handle selection completion (COPY PEN LOGIC)
    if (['selection-delete', 'selection-add', 'selection-modify'].includes(canvasState.currentTool) && currentPath.length > 1) {
      console.log(`✅ ${canvasState.currentTool} pencil selection completed with ${currentPath.length} points`);
      
      // Calculate bounding box from currentPath (relative coordinates)
      const minX = Math.min(...currentPath.map(p => p.x));
      const maxX = Math.max(...currentPath.map(p => p.x));
      const minY = Math.min(...currentPath.map(p => p.y));
      const maxY = Math.max(...currentPath.map(p => p.y));
      
      // Convert relative coordinates to image coordinates  
      const boundingBox = {
        x: minX * imageTransform.width,
        y: minY * imageTransform.height,
        width: (maxX - minX) * imageTransform.width,
        height: (maxY - minY) * imageTransform.height
      };
      
      // Convert pencil path to image coordinates
      const pencilPathInImageCoords = currentPath.map(point => ({
        x: point.x * imageTransform.width,
        y: point.y * imageTransform.height
      }));
      
      // Call the selection completion callback with both bounding box and exact pencil path
      if (onSelectionComplete) {
        onSelectionComplete(
          { boundingBox, pencilPath: pencilPathInImageCoords }, 
          canvasState.currentTool as 'selection-delete' | 'selection-add' | 'selection-modify'
        );
      }
      
      // Clear selection and redraw
      setCurrentPath([]);
      setIsSelecting(false);
      drawCanvas();
      return;
    }

    // Save path-based annotations
    if (['pen', 'eraser', 'pattern'].includes(canvasState.currentTool) && currentPath.length > 1) {
      const pathAnnotation: Annotation = {
        id: Date.now().toString(),
        type: canvasState.currentTool as 'pen' | 'eraser' | 'pattern',
        color: canvasState.currentColor,
        size: canvasState.currentSize,
        opacity: canvasState.currentOpacity,
        path: currentPath,
        data: canvasState.currentTool === 'pattern' ? { pattern: 'circle' } : undefined,
        createdAt: new Date().toISOString(),
      };
      onAnnotationAdd(pathAnnotation);
    }

    // Save shape annotations
    if (['rectangle', 'circle'].includes(canvasState.currentTool) && currentPath.length > 0 && lastPoint) {
      const startPos = currentPath[0];
      const endPos = screenToImageCoords(lastPoint);
      
      // Calculate bounds in relative coordinates
      const bounds = {
        x: Math.min(startPos.x, endPos.x) * 100,
        y: Math.min(startPos.y, endPos.y) * 100,
        width: Math.abs(endPos.x - startPos.x) * 100,
        height: Math.abs(endPos.y - startPos.y) * 100,
      };

      const shapeAnnotation: Annotation = {
        id: Date.now().toString(),
        type: canvasState.currentTool as 'rectangle' | 'circle',
        color: canvasState.currentColor,
        size: canvasState.currentSize,
        opacity: canvasState.currentOpacity,
        bounds: bounds,
        createdAt: new Date().toISOString(),
      };
      onAnnotationAdd(shapeAnnotation);
    }

    // Save line/arrow annotations
    if (['line', 'arrow'].includes(canvasState.currentTool) && currentPath.length > 0 && lastPoint) {
      const startPos = currentPath[0];
      const endPos = screenToImageCoords(lastPoint);

      const lineAnnotation: Annotation = {
        id: Date.now().toString(),
        type: canvasState.currentTool as 'line' | 'arrow',
        color: canvasState.currentColor,
        size: canvasState.currentSize,
        opacity: canvasState.currentOpacity,
        path: [startPos, endPos],
        createdAt: new Date().toISOString(),
      };
      onAnnotationAdd(lineAnnotation);
    }

    // Save measurement annotations
    if (['ruler', 'distance'].includes(canvasState.currentTool) && currentPath.length > 0 && lastPoint) {
      const startPos = currentPath[0];
      const endPos = screenToImageCoords(lastPoint);
      
      // Calculate distance in screen pixels for meaningful measurements
      const startScreen = imageToScreenCoords(startPos);
      const screenDistance = Math.sqrt(
        Math.pow(lastPoint.x - startScreen.x, 2) + 
        Math.pow(lastPoint.y - startScreen.y, 2)
      );

      const measurementAnnotation: Annotation = {
        id: Date.now().toString(),
        type: canvasState.currentTool as 'ruler' | 'distance',
        color: canvasState.currentColor,
        size: canvasState.currentSize,
        opacity: canvasState.currentOpacity,
        startPoint: startPos,
        endPoint: endPos,
        distance: Math.round(screenDistance),
        path: [startPos, endPos],
        createdAt: new Date().toISOString(),
      };
      console.log('Creating measurement annotation:', measurementAnnotation);
      onAnnotationAdd(measurementAnnotation);
    }

    // Save callout annotations
    if (canvasState.currentTool === 'callout' && currentPath.length > 0 && lastPoint) {
      const startPos = currentPath[0];
      const endPos = screenToImageCoords(lastPoint);

      const calloutAnnotation: Annotation = {
        id: Date.now().toString(),
        type: 'callout',
        color: canvasState.currentColor,
        size: canvasState.currentSize,
        opacity: canvasState.currentOpacity,
        startPoint: startPos,
        endPoint: endPos,
        path: [startPos, endPos],
        calloutText: 'Click to edit text',
        calloutPosition: endPos,
        createdAt: new Date().toISOString(),
      };
      onAnnotationAdd(calloutAnnotation);
    }

    setCurrentPath([]);
  }, [isDrawing, canvasState, currentPath, onCanvasStateChange, onAnnotationAdd, dragState, lastPoint, screenToImageCoords]);

  const handleWheel = useCallback((event: React.WheelEvent) => {
    if (Platform.OS !== 'web') return;
    
    event.preventDefault();
    const scaleFactor = event.deltaY > 0 ? 0.9 : 1.1;
    const newScale = Math.max(0.1, Math.min(5, canvasState.scale * scaleFactor));
    
    onCanvasStateChange({ scale: newScale });
  }, [canvasState.scale, onCanvasStateChange]);

  const handleCommentSave = useCallback((comment: Omit<Comment, 'id' | 'createdAt'>) => {
    // If there's a temporary annotation, make it permanent
    if (tempAnnotation) {
      onAnnotationAdd(tempAnnotation);
      setTempAnnotation(null);
    }
    onCommentAdd(comment);
    setCommentDialog({ visible: false, position: { x: 0, y: 0 } });
  }, [tempAnnotation, onAnnotationAdd, onCommentAdd]);

  const handleCommentClose = useCallback(() => {
    // Clear temporary annotation if dialog is cancelled
    setTempAnnotation(null);
    setCommentDialog({ visible: false, position: { x: 0, y: 0 } });
  }, []);

  const handleEmojiSelect = useCallback((emoji: string) => {
    const relativeEmojiPos = screenToImageCoords(emojiPicker.position);
    const emojiAnnotation: Annotation = {
      id: Date.now().toString(),
      type: 'emoji',
      color: canvasState.currentColor,
      size: canvasState.currentSize,
      opacity: canvasState.currentOpacity,
      position: relativeEmojiPos,
      text: emoji,
      createdAt: new Date().toISOString(),
    };
    onAnnotationAdd(emojiAnnotation);
  }, [emojiPicker.position, screenToImageCoords, canvasState, onAnnotationAdd]);

  const handleTextSave = useCallback((text: string) => {
    if (tempAnnotation && text.trim()) {
      const updatedAnnotation = { ...tempAnnotation, text: text.trim() };
      onAnnotationAdd(updatedAnnotation);
      setTempAnnotation(null);
    } else {
      // Cancel - clear temp annotation
      setTempAnnotation(null);
    }
    setTextDialog({ visible: false, position: { x: 0, y: 0 }, initialText: '' });
  }, [tempAnnotation, onAnnotationAdd]);

  const handleTextCancel = useCallback(() => {
    setTempAnnotation(null);
    setTextDialog({ visible: false, position: { x: 0, y: 0 }, initialText: '' });
  }, []);

  const handleEmojiPickerClose = useCallback(() => {
    setEmojiPicker({ visible: false, position: { x: 0, y: 0 } });
  }, []);

  if (Platform.OS === 'web') {
    return (
      <View style={styles.container}>
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            height: '100%',
            borderRadius: '12px',
            cursor: dragState.isDragging ? 'grabbing' : 
                    (canvasState.currentTool === 'select' ? 'grab' : 
                     (canvasState.currentTool === 'selection-delete' ? 'url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2224%22 height=%2224%22%3E%3Ctext y=%2218%22 font-size=%2220%22%3E🗑️%3C/text%3E%3C/svg%3E") 12 12, crosshair' :
                      canvasState.currentTool === 'selection-add' ? 'url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2224%22 height=%2224%22%3E%3Ctext y=%2218%22 font-size=%2220%22%3E➕%3C/text%3E%3C/svg%3E") 12 12, crosshair' :
                      canvasState.currentTool === 'selection-modify' ? 'url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2224%22 height=%2224%22%3E%3Ctext y=%2218%22 font-size=%2220%22%3E✏️%3C/text%3E%3C/svg%3E") 12 12, crosshair' : 'crosshair')),
            backgroundColor: '#0f0f23', // Dark theme background
            border: '2px solid rgba(255, 255, 255, 0.1)', // Dark theme border
          }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onWheel={handleWheel}
        />
        {!imageUrl && (
          <View style={styles.placeholderOverlay}>
            <Text style={styles.placeholderText}>📷 No Image</Text>
            <Text style={styles.placeholderSubtext}>Upload an image to start reviewing</Text>
          </View>
        )}
        <View style={styles.canvasInfo}>
          <Text style={styles.infoText}>
            🎨 {canvasState.currentTool} | 🔍 {Math.round(canvasState.scale * 100)}% | ✏️ {annotations.length}
          </Text>
        </View>
        
        <CommentDialog
          visible={commentDialog.visible}
          position={commentDialog.position}
          annotationId={commentDialog.annotationId}
          onClose={handleCommentClose}
          onSave={handleCommentSave}
          authorName={authorName}
        />
        
        <EmojiPicker
          visible={emojiPicker.visible}
          position={emojiPicker.position}
          onClose={handleEmojiPickerClose}
          onEmojiSelect={handleEmojiSelect}
        />

        <TextInputDialog
          visible={textDialog.visible}
          position={textDialog.position}
          initialText={textDialog.initialText}
          onSave={handleTextSave}
          onCancel={handleTextCancel}
        />
      </View>
    );
  }

  // Mobile placeholder
  return (
    <View style={styles.container}>
      <View style={styles.placeholderContainer}>
        <Text style={styles.placeholderText}>📱 Mobile Canvas</Text>
        <Text style={styles.placeholderSubtext}>Canvas functionality coming soon</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    position: 'relative',
  },
  placeholderOverlay: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -100 }, { translateY: -50 }],
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.xl,
    borderRadius: theme.borderRadius.lg,
    minWidth: 200,
  },
  placeholderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    margin: theme.spacing.lg,
  },
  placeholderText: {
    fontSize: 24,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.sm,
  },
  placeholderSubtext: {
    fontSize: 14,
    color: theme.colors.textMuted,
    textAlign: 'center',
  },
  canvasInfo: {
    position: 'absolute',
    bottom: theme.spacing.lg,
    left: '50%',
    transform: [{ translateX: -150 }],
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    alignItems: 'center',
    minWidth: 300,
  },
  infoText: {
    fontSize: 14,
    color: theme.colors.text,
    fontWeight: '500',
    textAlign: 'center',
  },
});

export default CanvasViewer;
