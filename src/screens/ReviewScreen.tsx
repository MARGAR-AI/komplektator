import React, { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Platform,
  Alert,
  TextInput,
  Modal,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../supabase-config';
import { StackNavigationProp } from '@react-navigation/stack';
import { RouteProp } from '@react-navigation/native';
import {
  RootStackParamList,
  ImageVersion,
  Annotation,
  Attachment,
  Comment,
  CommentReaction,
  ToolType, 
  CanvasState 
} from '../types/navigation';
import { GlassCard } from '../components/GlassCard';
import CanvasViewer from '../components/CanvasViewer';
import { ChatGPTVisualGenerator } from '../components/ChatGPTVisualGenerator';
import { EmojiPicker } from '../components/EmojiPicker';
import { ImageModal } from '../components/ImageModal';
import { CommentDialog } from '../components/CommentDialog';
import { RGBColorPicker } from '../components/RGBColorPicker';
import { PantoneReference } from '../components/PantoneReference';
import { AIAnalysisPanel } from '../components/AIAnalysisPanel';
import { AIConfigModal } from '../components/AIConfigModal';
import { AIService, createAIService } from '../services/AIService';
import { AISelectionService } from '../services/AISelectionService'; // Import selection service
import { SelectionDialog } from '../components/SelectionDialog'; // Import selection dialog
import { AILightingService } from '../services/AILightingService';
import { theme } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';

// Declare HTMLImageElement for TypeScript (web only)
declare const Image: {
  new(): HTMLImageElement;
};

type ReviewScreenNavigationProp = StackNavigationProp<RootStackParamList, 'Review'>;
type ReviewScreenRouteProp = RouteProp<RootStackParamList, 'Review'>;

interface Props {
  navigation: ReviewScreenNavigationProp;
  route: ReviewScreenRouteProp;
}

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Mock data for demonstration
const mockVersions: ImageVersion[] = [
  {
    id: 'v1',
    versionNumber: 1,
    imageUrl: '/api/placeholder/800/600',
    thumbnailUrl: '/api/placeholder/100/75',
    annotations: [],
    comments: [],
    status: 'approved',
    createdAt: '2024-01-10T10:00:00Z',
    author: 'John Designer',
    changes: 'Initial design',
    fileSize: 1024000,
    dimensions: { width: 800, height: 600 },
  },
  {
    id: 'v2',
    versionNumber: 2,
    imageUrl: '/api/placeholder/800/600',
    thumbnailUrl: '/api/placeholder/100/75',
    annotations: [],
    comments: [],
    status: 'in-review',
    createdAt: '2024-01-12T14:00:00Z',
    author: 'John Designer',
    changes: 'Updated colors and layout',
    fileSize: 1156000,
    dimensions: { width: 800, height: 600 },
  },
  {
    id: 'v3',
    versionNumber: 3,
    imageUrl: '/api/placeholder/800/600',
    thumbnailUrl: '/api/placeholder/100/75',
    annotations: [],
    comments: [],
    status: 'pending',
    createdAt: '2024-01-15T09:00:00Z',
    author: 'John Designer',
    changes: 'Final revisions based on feedback',
    fileSize: 987000,
    dimensions: { width: 800, height: 600 },
  },
];

const ReviewScreen: React.FC<Props> = ({ navigation, route }) => {
  const { projectId, projectName, imageUrl, productContext } = route.params;
  const { user } = useAuth();
  const [currentUserName, setCurrentUserName] = useState<string>('User');
  
  // Load current user's name
  useEffect(() => {
    const loadUserName = async () => {
      if (!user?.id) return;
      
      const { data, error } = await supabase
        .from('users')
        .select('first_name, family_name')
        .eq('id', user.id)
        .single();
      
      if (data && !error) {
        const userName = `${data.first_name || ''} ${data.family_name || ''}`.trim() || 'User';
        setCurrentUserName(userName);
        console.log('✅ Canvas user name loaded:', userName);
      } else {
        console.log('⚠️ Failed to load user name:', error);
      }
    };
    
    loadUserName();
  }, [user?.id]);
  
  // Create real version if imageUrl is provided, otherwise use mock data
  const initialVersions = imageUrl ? [{
    id: 'ai-generated',
    versionNumber: 1,
    imageUrl: imageUrl,
    thumbnailUrl: imageUrl,
    annotations: [],
    comments: [],
    status: 'pending' as const,
    createdAt: new Date().toISOString(),
    author: 'AI Generated',
    changes: 'AI Generated Image',
    fileSize: 0,
    dimensions: { width: 1024, height: 1024 },
  }] : mockVersions;
  
  // State management
  const [versions, setVersions] = useState<ImageVersion[]>(initialVersions);
  const [currentVersionId, setCurrentVersionId] = useState<string>(initialVersions[0]?.id || '');
  const [currentMediaId, setCurrentMediaId] = useState<string>(productContext?.originalMediaId || '');
  const [leftSidebarVisible, setLeftSidebarVisible] = useState(true);
  const [rightSidebarVisible, setRightSidebarVisible] = useState(true);
  const [currentTool, setCurrentTool] = useState<ToolType>('select');
  const [toolSettings, setToolSettings] = useState<{
    color: string;
    size: number;
    opacity: number;
  }>({
    color: theme.tools.colors[0],
    size: theme.tools.sizes.default,
    opacity: theme.tools.opacity.default,
  });

  // Crop tool state
  const [cropSelection, setCropSelection] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [cropAspectRatio, setCropAspectRatio] = useState<string>('free');
  const [imageDimensions, setImageDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);

  // Color picker states
  const [showRGBPicker, setShowRGBPicker] = useState(false);
  const [showPantone, setShowPantone] = useState(false);
  const [rgbColor, setRgbColor] = useState({ r: 255, g: 0, b: 0 });
  const [selectedPantone, setSelectedPantone] = useState('');
  
  // Reply state
  const [replyState, setReplyState] = useState<{
    isReplying: boolean;
    commentId: string | null;
    replyText: string;
  }>({ isReplying: false, commentId: null, replyText: '' });

  // Reaction state
  const [reactionState, setReactionState] = useState<{
    showEmojiPicker: boolean;
    commentId: string | null;
    position: { x: number; y: number };
  }>({ showEmojiPicker: false, commentId: null, position: { x: 0, y: 0 } });

  const [imageModal, setImageModal] = useState<{
    visible: boolean;
    imageUrl: string;
    fileName: string;
  }>({ visible: false, imageUrl: '', fileName: '' });

  const [aiAnalysisPanel, setAiAnalysisPanel] = useState<{
    visible: boolean;
    analysisType: 'detect' | 'suggest' | 'colors' | 'search';
  }>({ visible: false, analysisType: 'detect' });

  const [aiConfigModal, setAiConfigModal] = useState(false);
  const [aiService, setAiService] = useState<AIService | undefined>(undefined);
  const [aiSelectionService, setAiSelectionService] = useState<AISelectionService | undefined>(undefined);
  const [showCommentDialog, setShowCommentDialog] = useState(false);

  // AI Upscaler modal state
  const [upscalerModal, setUpscalerModal] = useState<{
    visible: boolean;
    isProcessing: boolean;
    selectedScale: '2x' | '4x' | '8x';
    originalImage: string;
    upscaledImage: string | null;
    result: any | null;
    showComparison: boolean;
    comparisonSliderPosition: number;
  }>({
    visible: false,
    isProcessing: false,
    selectedScale: '4x',
    originalImage: '',
    upscaledImage: null,
    result: null,
    showComparison: false,
    comparisonSliderPosition: 50,
  });
  
  // Input Reference Viewer state
  const [inputReferenceViewer, setInputReferenceViewer] = useState<{
    visible: boolean;
    images: any[];
    currentImageIndex: number;
    zoom: number;
    position: { x: number; y: number };
    size: { width: number; height: number };
  }>({
    visible: false,
    images: [],
    currentImageIndex: 0,
    zoom: 1,
    position: { x: 100, y: 100 },
    size: { width: 400, height: 500 },
  });

  // Selection dialog state
  const [selectionDialog, setSelectionDialog] = useState<{
    visible: boolean;
    position: { x: number; y: number };
    selectionType: 'delete' | 'add' | 'modify';
    selectionData?: { boundingBox: { x: number; y: number; width: number; height: number }, pencilPath: { x: number; y: number }[] };
  }>({ visible: false, position: { x: 0, y: 0 }, selectionType: 'delete' });
  
  // Selection Modify state - reference images for modification
  const [modifyReferenceImages, setModifyReferenceImages] = useState<Array<{ url: string; type: 'upload' | 'link'; file?: File }>>([]);

  // Auto-initialize AI service with same config as AI generation page
  useEffect(() => {
    try {
      const apiKey = process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY || 'AIzaSyCub46o5PPJu6o8umawfD_wn4PuFwNQfk4';
      if (apiKey && !aiService) {
        console.log('🤖 Auto-initializing AI service with working config...');
        const service = createAIService({ 
          provider: 'google',
          apiKey: apiKey,
          model: 'gemini-pro-vision'
        });
        setAiService(service);
        
        // Also initialize selection service
        const selectionService = new AISelectionService(apiKey);
        setAiSelectionService(selectionService);
        
        console.log('✅ AI services auto-configured successfully');
      }
    } catch (error) {
      console.warn('⚠️ Could not auto-configure AI services:', error);
    }
  }, []); // Empty dependency array - only run once on mount

  const [chatGPTGeneratorVisible, setChatGPTGeneratorVisible] = useState(false);
  
  // Lightning Tool Modal State
  const [lightingModal, setLightingModal] = useState<{
    visible: boolean;
    type: 'time' | 'lighting' | 'mood' | 'saturation';
    title: string;
    onApply?: (params: any) => void;
  }>({
    visible: false,
    type: 'time',
    title: '',
    onApply: () => {}
  });

  // Add processing states
  const [processingState, setProcessingState] = useState<{
    visible: boolean;
    title: string;
    progress: number;
  }>({ visible: false, title: '', progress: 0 });

  // Add notification state
  const [notification, setNotification] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'info';
  }>({ visible: false, message: '', type: 'success' });

  // Canvas state
  const [canvasState, setCanvasState] = useState<CanvasState>({
    scale: theme.canvas.defaultZoom,
    translateX: 0,
    translateY: 0,
    currentTool: 'select',
    currentColor: theme.tools.colors[0],
    currentSize: theme.tools.sizes.default,
    currentOpacity: theme.tools.opacity.default,
    isDrawing: false,
    currentPath: [],
  });

  const currentVersion = versions.find(v => v.id === currentVersionId);

  // Detect image dimensions when image changes
  useEffect(() => {
    if (!currentVersion?.imageUrl) return;

    const img = new Image();
    img.onload = () => {
      setImageDimensions({
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    };
    img.src = currentVersion.imageUrl;
  }, [currentVersion?.imageUrl]);
  
  const handleCanvasStateChange = useCallback((newState: Partial<CanvasState>) => {
    setCanvasState(prev => ({ ...prev, ...newState }));
  }, []);

  // Auto-generate overlay annotations for comment attachments
  const generateAttachmentOverlays = useCallback((comments: Comment[]) => {
    const overlayAnnotations: Annotation[] = [];
    let borderPosition = 0; // Track position along border
    
    comments.forEach((comment, commentIndex) => {
      if (comment.attachments) {
        comment.attachments.forEach((attachment, attachmentIndex) => {
          if (attachment.fileType.startsWith('image/')) {
            // Position outside the main image (right side)
            const borderX = 1.05; // 105% - outside the image border
            const borderY = 0.1 + (borderPosition * 0.12); // Staggered vertically
            
            const overlayAnnotation: Annotation = {
              id: `attachment-${comment.id}-${attachment.id}`,
              type: 'overlay-image',
              coordinates: [borderX * 100, borderY * 100],
              color: '#FFFFFF',
              size: 80, // Small size for border placement
              opacity: 0.9,
              data: {
                imageUrl: attachment.url,
                fileName: attachment.fileName,
                width: 80,
                height: 80,
                commentId: comment.id,
                attachmentId: attachment.id,
                collapsed: false, // Start expanded
                originalWidth: 80,
                originalHeight: 80,
              },
              createdAt: new Date().toISOString(),
              author: 'System',
              position: { x: borderX, y: borderY },
              bounds: { x: borderX * 100, y: borderY * 100, width: 80, height: 80 }
            };
            
            overlayAnnotations.push(overlayAnnotation);
            borderPosition++;
          }
        });
      }
    });
    
    return overlayAnnotations;
  }, []);

  // Get combined annotations (manual + auto-generated overlays)
  const allAnnotations = useMemo(() => {
    if (!currentVersion) return [];
    const manualAnnotations = currentVersion.annotations || [];
    
    // Only generate auto-overlays for attachments that don't already have permanent annotations
    const existingAttachmentIds = new Set(
      manualAnnotations
        .filter(ann => ann.id.startsWith('attachment-'))
        .map(ann => ann.id)
    );
    
    const attachmentOverlays = generateAttachmentOverlays(currentVersion.comments || [])
      .filter(overlay => !existingAttachmentIds.has(overlay.id));
    
    return [...manualAnnotations, ...attachmentOverlays];
  }, [currentVersion?.annotations, currentVersion?.comments, generateAttachmentOverlays]);

  const handleAnnotationAdd = useCallback((annotation: Annotation) => {
    setVersions(prev => prev.map(version => 
      version.id === currentVersionId 
        ? { ...version, annotations: [...version.annotations, annotation] }
        : version
    ));
  }, [currentVersionId]);

  const handleAnnotationUpdate = useCallback((id: string, updates: Partial<Annotation>) => {
    setVersions(prev => prev.map(version => {
      if (version.id === currentVersionId) {
        // Check if this is an auto-generated attachment overlay
        if (id.startsWith('attachment-')) {
          // Convert to permanent annotation by adding it to the annotations array
          const attachmentAnnotation = allAnnotations.find(ann => ann.id === id);
          if (attachmentAnnotation) {
            const permanentAnnotation = { ...attachmentAnnotation, ...updates };
            // Check if it already exists in annotations
            const existingIndex = version.annotations.findIndex(ann => ann.id === id);
            if (existingIndex >= 0) {
              // Update existing
              return {
                ...version,
                annotations: version.annotations.map(annotation =>
                  annotation.id === id ? permanentAnnotation : annotation
                )
              };
            } else {
              // Add as new permanent annotation
              return {
                ...version,
                annotations: [...version.annotations, permanentAnnotation]
              };
            }
          }
        } else {
          // Handle regular annotations
          return {
            ...version,
            annotations: version.annotations.map(ann => 
              ann.id === id ? { ...ann, ...updates } : ann
            )
          };
        }
      }
      return version;
    }));
  }, [currentVersionId, allAnnotations]);

  const handleAnnotationDelete = useCallback((id: string) => {
    setVersions(prev => prev.map(version => 
      version.id === currentVersionId 
        ? { 
            ...version, 
            annotations: version.annotations.filter(ann => ann.id !== id)
          }
        : version
    ));
  }, [currentVersionId]);

  const handleToolChange = useCallback(async (tool: ToolType) => {
    setCurrentTool(tool);
    setCanvasState(prev => ({ ...prev, currentTool: tool }));
    // Clear crop selection when switching away from crop
    if (tool !== 'crop') {
      setCropSelection(null);
    }
    
    // Open AI Upscaler modal when upscale tool is selected
    if (tool === 'ai-upscale' && currentVersion?.imageUrl) {
      setUpscalerModal(prev => ({
        ...prev,
        visible: true,
        originalImage: currentVersion.imageUrl,
        upscaledImage: null,
        result: null,
        showComparison: false,
      }));
    }
    
    // Open Input Reference Viewer when tool is selected
    if (tool === 'input-reference' && productContext?.productId) {
      const { data: inputMedia } = await supabase
        .from('product_media')
        .select('*')
        .eq('product_id', productContext.productId)
        .eq('media_type', 'input_photo')
        .order('sort_order');
      
      setInputReferenceViewer({
        visible: true,
        images: inputMedia || [],
        currentImageIndex: 0,
        zoom: 1,
        position: { x: 100, y: 100 },
        size: { width: 400, height: 500 },
      });
    }
  }, [currentVersion, productContext]);

  const handleColorChange = useCallback((color: string) => {
    setToolSettings(prev => ({ ...prev, color }));
    setCanvasState(prev => ({ ...prev, currentColor: color }));
  }, []);

  const handleSizeChange = useCallback((size: number) => {
    setToolSettings(prev => ({ ...prev, size }));
    setCanvasState(prev => ({ ...prev, currentSize: size }));
  }, []);

  const handleOpacityChange = useCallback((opacity: number) => {
    setToolSettings(prev => ({ ...prev, opacity }));
    setCanvasState(prev => ({ ...prev, currentOpacity: opacity }));
  }, []);

  const handleRGBColorChange = useCallback((color: { r: number; g: number; b: number }) => {
    setRgbColor(color);
    const hexColor = `#${color.r.toString(16).padStart(2, '0')}${color.g.toString(16).padStart(2, '0')}${color.b.toString(16).padStart(2, '0')}`;
    setToolSettings(prev => ({ ...prev, color: hexColor }));
    setCanvasState(prev => ({ ...prev, currentColor: hexColor }));
  }, []);

  const handlePantoneSelect = useCallback((pantoneCode: string, hexColor: string) => {
    setSelectedPantone(pantoneCode);
    setToolSettings(prev => ({ ...prev, color: hexColor }));
    setCanvasState(prev => ({ ...prev, currentColor: hexColor }));
    setShowPantone(false);
  }, []);


  const handleVersionChange = useCallback((versionId: string) => {
    setCurrentVersionId(versionId);
  }, []);

  const handleCommentAdd = useCallback((comment: Omit<Comment, 'id' | 'createdAt'>) => {
    const newComment: Comment = {
      ...comment,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
    };
    
    setVersions(prev => prev.map(version => 
      version.id === currentVersionId 
        ? { ...version, comments: [...version.comments, newComment] }
        : version
    ));
  }, [currentVersionId]);

  const handleReplyStart = useCallback((commentId: string) => {
    setReplyState({ isReplying: true, commentId, replyText: '' });
  }, []);

  const handleReplyCancel = useCallback(() => {
    setReplyState({ isReplying: false, commentId: null, replyText: '' });
  }, []);

  const handleReplySubmit = useCallback((commentId: string) => {
    if (!replyState.replyText.trim()) return;

    const newReply: Comment = {
      id: Date.now().toString(),
      type: 'general',
      content: replyState.replyText.trim(),
      author: currentUserName,
      createdAt: new Date().toISOString(),
      replies: [],
      attachments: [],
    };

    setVersions(prev => prev.map(version => 
      version.id === currentVersionId 
        ? { 
            ...version, 
            comments: version.comments.map(comment =>
              comment.id === commentId
                ? { ...comment, replies: [...comment.replies, newReply] }
                : comment
            )
          }
        : version
    ));

    setReplyState({ isReplying: false, commentId: null, replyText: '' });
  }, [currentVersionId, replyState.replyText]);

  const handleCommentStatusChange = useCallback((commentId: string, newStatus: 'viewed' | 'done') => {
    setVersions(prev => prev.map(version => 
      version.id === currentVersionId 
        ? { 
            ...version, 
            comments: version.comments.map(comment =>
              comment.id === commentId
                ? { ...comment, status: newStatus }
                : comment
            )
          }
        : version
    ));
  }, [currentVersionId]);

  const handleReactionAdd = useCallback((commentId: string, emoji: string) => {
    const newReaction: CommentReaction = {
      id: Date.now().toString(),
      emoji,
      author: currentUserName,
      createdAt: new Date().toISOString(),
    };

    setVersions(prev => prev.map(version => 
      version.id === currentVersionId 
        ? { 
            ...version, 
            comments: version.comments.map(comment =>
              comment.id === commentId
                ? { 
                    ...comment, 
                    reactions: [...(comment.reactions || []), newReaction]
                  }
                : comment
            )
          }
        : version
    ));

    setReactionState({ showEmojiPicker: false, commentId: null, position: { x: 0, y: 0 } });
  }, [currentVersionId]);

  const handleReactionPickerOpen = useCallback((commentId: string, event: any) => {
    const rect = event.target.getBoundingClientRect();
    setReactionState({
      showEmojiPicker: true,
      commentId,
      position: { x: rect.left, y: rect.bottom + 10 }
    });
  }, []);

  const handleReactionPickerClose = useCallback(() => {
    setReactionState({ showEmojiPicker: false, commentId: null, position: { x: 0, y: 0 } });
  }, []);

  const handleApprove = useCallback(() => {
    if (confirm('Are you sure you want to approve this version?')) {
      setVersions(prev => prev.map(version => 
        version.id === currentVersionId 
          ? { ...version, status: 'approved' }
          : version
      ));
      alert('Success: Version approved successfully!');
    }
  }, [currentVersionId]);

  const handleRequestChanges = useCallback(() => {
    if (confirm('Are you sure you want to request changes for this version?')) {
      setVersions(prev => prev.map(version => 
        version.id === currentVersionId 
          ? { ...version, status: 'rejected' }
          : version
      ));
      alert('Changes requested for this version.');
    }
  }, [currentVersionId]);

  // Export handlers
  const handleExportPDF = useCallback(async () => {
    if (!currentVersion) {
      alert('Error: No version selected');
      return;
    }

    try {
      // Get canvas element
      const canvas = document.querySelector('canvas');
      if (!canvas) {
        alert('Error: No canvas found to export');
        return;
      }

      // Create a new canvas with annotations
      const exportCanvas = document.createElement('canvas');
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) return;

      // Set canvas size
      exportCanvas.width = canvas.width;
      exportCanvas.height = canvas.height;

      // Draw the main image
      ctx.drawImage(canvas, 0, 0);

      // Convert to blob and download
      exportCanvas.toBlob((blob) => {
        if (!blob) return;
        
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${projectName}_v${currentVersion.versionNumber}_annotations.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 'image/png');

      alert('Success: PDF exported successfully!');
    } catch (error) {
      console.error('Export PDF error:', error);
      alert('Error: Failed to export PDF');
    }
  }, [projectName, currentVersion]);

  const handleExportPNG = useCallback(async () => {
    if (!currentVersion) {
      alert('Error: No version selected');
      return;
    }

    try {
      // Get canvas element
      const canvas = document.querySelector('canvas');
      if (!canvas) {
        alert('Error: No canvas found to export');
        return;
      }

      // Convert to blob and download
      canvas.toBlob((blob) => {
        if (!blob) return;
        
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${projectName}_v${currentVersion.versionNumber}_annotations.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 'image/png');

      alert('Success: PNG exported successfully!');
    } catch (error) {
      console.error('Export PNG error:', error);
      alert('Error: Failed to export PNG');
    }
  }, [projectName, currentVersion]);

  const handleShare = useCallback(async () => {
    if (!currentVersion) {
      alert('Error: No version selected');
      return;
    }

    try {
      const shareUrl = `${window.location.origin}/share/${projectId}/${currentVersion.id}`;
      
      if (navigator.share) {
        // Use native sharing if available
        await navigator.share({
          title: `${projectName} - Version ${currentVersion.versionNumber}`,
          text: 'Check out this design review',
          url: shareUrl,
        });
      } else {
        // Fallback to clipboard
        await navigator.clipboard.writeText(shareUrl);
        alert('Success: Share link copied to clipboard!');
      }
    } catch (error) {
      console.error('Share error:', error);
      alert('Error: Failed to share');
    }
  }, [projectId, projectName, currentVersion]);

  // AI Tool Handlers
  const handleAIDetect = useCallback(() => {
    setAiAnalysisPanel({ visible: true, analysisType: 'detect' });
  }, []);

  const handleAISuggest = useCallback(() => {
    setAiAnalysisPanel({ visible: true, analysisType: 'suggest' });
  }, []);

  const handleAIColors = useCallback(() => {
    setAiAnalysisPanel({ visible: true, analysisType: 'colors' });
  }, []);

  const handleAISearch = useCallback(() => {
    setAiAnalysisPanel({ visible: true, analysisType: 'search' });
  }, []);

  const handleAIObjectSelect = useCallback(async () => {
    if (!currentVersion?.imageUrl) {
      alert('Error: No image loaded for object detection');
      return;
    }

    try {
      console.log('🔍 AI Object Selection: Starting object detection...');
      alert('AI Object Detection: Analyzing image for selectable objects... This may take a few seconds.');

      // Import and use the AI Object Detection service
      const { AIObjectDetectionService } = await import('../services/AIObjectDetectionService');
      const objectService = new AIObjectDetectionService();

      // Convert image to base64 for analysis
      const response = await fetch(currentVersion.imageUrl);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = reader.result as string;
          resolve(result.split(',')[1]);
        };
        reader.readAsDataURL(blob);
      });

      const result = await objectService.detectObjects(base64, 'image/jpeg');

      if (result.success && result.objects.length > 0) {
        // Show detected objects for selection
        const objectNames = result.objects.map(obj => `${obj.name} (${obj.confidence}%)`).join('\n');
        alert(`Objects Detected: Found ${result.objects.length} selectable objects:\n\n${objectNames}\n\nTap on the image to select objects for deletion or modification.`);
      } else {
        alert('No Objects Found: AI could not detect any selectable objects in this image.');
      }

    } catch (error) {
      console.error('❌ AI Object Detection error:', error);
      alert('Error: Failed to detect objects. Please try again.');
    }
  }, [currentVersion]);

  // Notification helper
  const showNotification = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setNotification({ visible: true, message, type });
    setTimeout(() => {
      setNotification(prev => ({ ...prev, visible: false }));
    }, 3000);
  }, []);

  // Progress helper
  const showProgress = useCallback((title: string) => {
    setProcessingState({ visible: true, title, progress: 0 });
    
    // Simulate progress
    let progress = 0;
    const interval = setInterval(() => {
      progress += Math.random() * 15 + 5; // Random increment between 5-20
      if (progress >= 95) {
        progress = 95; // Stop at 95% until completion
        clearInterval(interval);
      }
      setProcessingState(prev => ({ ...prev, progress: Math.min(progress, 95) }));
    }, 200);
    
    return () => {
      clearInterval(interval);
      setProcessingState({ visible: false, title: '', progress: 0 });
    };
  }, []);

  const handleAIPantoneSuggest = useCallback(async () => {
    if (!currentVersion?.imageUrl) {
      alert('Error: No image loaded for color analysis');
      return;
    }

    try {
      console.log('🎨 AI Pantone Suggestions: Analyzing colors...');
      alert('AI Color Analysis: Analyzing colors and suggesting professional Pantone alternatives... This may take a few seconds.');

      // Import and use the AI Pantone service
      const { AIPantoneService } = await import('../services/AIPantoneService');
      const pantoneService = new AIPantoneService();

      // Convert image to base64 for analysis
      const response = await fetch(currentVersion.imageUrl);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = reader.result as string;
          resolve(result.split(',')[1]);
        };
        reader.readAsDataURL(blob);
      });

      const result = await pantoneService.analyzeColorsAndSuggestPantone(base64, undefined, 'image/jpeg');

      if (result.success) {
        const suggestions = [
          ...result.dominantColors.map(c => `DOMINANT: ${c.pantoneCode} - ${c.name}`),
          ...result.suggestedReplacements.map(c => `SUGGESTED: ${c.pantoneCode} - ${c.name}`),
          ...result.harmonicColors.map(c => `HARMONIC: ${c.pantoneCode} - ${c.name}`)
        ].slice(0, 8).join('\n');

        alert(`Pantone Color Suggestions: Professional color recommendations:\n\n${suggestions}\n\nUse these Pantone codes for professional color matching.`);
      } else {
        alert('Analysis Failed: Could not analyze colors. Please try again.');
      }

    } catch (error) {
      console.error('❌ AI Pantone Analysis error:', error);
      alert('Error: Failed to analyze colors. Please try again.');
    }
  }, [currentVersion]);

  // AI Lighting Tool Handlers
  const handleAITimeChange = useCallback(async () => {
    console.log('🌅 handleAITimeChange called');
    if (!currentVersion?.imageUrl) {
      showNotification('Error: No image loaded', 'error');
      return;
    }

    // Reset to default values
    setLightingModal({
      visible: true,
      type: 'time',
      title: 'Change Time of Day',
      onApply: (timeValue) => {
        setLightingModal(prev => ({ ...prev, visible: false }));
        const timeOfDay = timeValue < 0.15 ? 'night' :
                         timeValue < 0.35 ? 'blue-hour' :
                         timeValue < 0.5 ? 'morning' :
                         timeValue < 0.65 ? 'noon' :
                         timeValue < 0.85 ? 'golden-hour' : 'evening';
        const stopProgress = showProgress(`Changing time to ${timeOfDay}...`);
        applyTimeChange(timeOfDay as any, stopProgress);
      }
    });
  }, [currentVersion, showNotification]);

  const handleAIAddLighting = useCallback(async () => {
    console.log('💡 handleAIAddLighting called');
    if (!currentVersion?.imageUrl) {
      showNotification('Error: No image loaded', 'error');
      return;
    }

    // Reset to default values
    
    setLightingModal({
      visible: true,
      type: 'lighting',
      title: 'Adjust Lighting',
      onApply: (params) => {
        setLightingModal(prev => ({ ...prev, visible: false }));
        
        // Convert slider values to lighting parameters
        const intensity = params.intensity < 0.3 ? 'subtle' : params.intensity > 0.7 ? 'dramatic' : 'moderate';
        const orientation = params.orientation < 0.5 ? 'west' : 'east';
        const lightingType = params.intensity < 0.2 ? 'dramatic-shadows' : 
                           params.intensity > 0.8 ? 'ambient-glow' : 'warm-lamps';
        
        console.log('🌅 Applying lighting:', { intensity, orientation, lightingType });
        applyArtificialLighting(lightingType as any);
      }
    });
  }, [currentVersion]);

  const handleAIMoodAdjust = useCallback(async () => {
    console.log('🎭 handleAIMoodAdjust called');
    if (!currentVersion?.imageUrl) {
      showNotification('Error: No image loaded', 'error');
      return;
    }

    // Reset to default value
    
    setLightingModal({
      visible: true,
      type: 'mood',
      title: 'Adjust Brightness',
      onApply: (brightness) => {
        setLightingModal(prev => ({ ...prev, visible: false }));
        
        // Convert slider value to mood adjustment
        const moodType = brightness < 0.2 ? 'darker' : 
                        brightness < 0.4 ? 'sombre' : 
                        brightness > 0.8 ? 'cheerful' : 
                        brightness > 0.6 ? 'brighter' : 'peaceful';
        
        console.log('🎭 Applying mood:', { brightness, moodType });
        applyMoodAdjustment(moodType as any);
      }
    });
  }, [currentVersion]);

  const handleAISaturation = useCallback(async () => {
    console.log('🌈 handleAISaturation called');
    if (!currentVersion?.imageUrl) {
      showNotification('Error: No image loaded', 'error');
      return;
    }

    // Reset to default value
    
    setLightingModal({
      visible: true,
      type: 'saturation',
      title: 'Adjust Saturation',
      onApply: (saturation) => {
        setLightingModal(prev => ({ ...prev, visible: false }));
        
        // Convert slider value to saturation level
        const saturationLevel = saturation < 0.2 ? 'desaturated' : 
                               saturation < 0.4 ? 'natural' : 
                               saturation < 0.6 ? 'enhanced' : 
                               saturation < 0.8 ? 'vibrant' : 'hyper-saturated';
        
        console.log('🌈 Applying saturation:', { saturation, saturationLevel });
        applySaturationAdjustment(saturationLevel as any);
      }
    });
  }, [currentVersion]);

  // AI Image Upscaler Handler
  const handleAIUpscale = useCallback(async (scale: '2x' | '4x' | '8x') => {
    console.log(`🔍 Starting ${scale} upscale...`);
    
    if (!currentVersion?.imageUrl) {
      showNotification('Error: No image loaded', 'error');
      return;
    }

    setUpscalerModal(prev => ({ ...prev, isProcessing: true }));

    try {
      // Import the upscaler service
      const { aiImageUpscalerService } = await import('../services/AIImageUpscalerService');
      
      if (!aiImageUpscalerService.isReady()) {
        throw new Error('AI Upscaler service not configured. Please add EXPO_PUBLIC_REPLICATE_API_KEY to .env');
      }

      // Get product ID from route params or current context
      const productId = productContext?.productId || 'unknown';

      // Upscale and save to Supabase
      const result = await aiImageUpscalerService.upscaleAndSave(
        currentVersion.imageUrl,
        productId,
        { scale },
        'lifestyle_image'
      );

      if (!result.success) {
        throw new Error(result.error || 'Upscaling failed');
      }

      console.log('✅ Upscale complete!', result);
      
      // Create a new version with the upscaled image
      const newVersion: ImageVersion = {
        id: `upscaled-${Date.now()}`,
        versionNumber: versions.length + 1,
        imageUrl: result.upscaledUrl || '',
        thumbnailUrl: result.upscaledUrl || '',
        annotations: [],
        comments: [],
        status: 'pending',
        createdAt: new Date().toISOString(),
        author: 'AI Upscaler',
        changes: `Upscaled to ${scale} (${result.originalDimensions?.width}×${result.originalDimensions?.height} → ${result.upscaledDimensions?.width}×${result.upscaledDimensions?.height})`,
        fileSize: 0,
        dimensions: result.upscaledDimensions || { width: 0, height: 0 },
      };
      
      // Add new version and switch to it
      const updatedVersions = [...versions, newVersion];
      setVersions(updatedVersions);
      setCurrentVersionId(newVersion.id);
      
      // Close modal and show notification
      setUpscalerModal(prev => ({
        ...prev,
        visible: false,
        isProcessing: false,
        upscaledImage: result.upscaledUrl,
        result,
        showComparison: false,
      }));

      showNotification(`✅ Image upscaled to ${scale} - New version created!`, 'success');

    } catch (error: any) {
      console.error('❌ Upscale error:', error);
      setUpscalerModal(prev => ({ ...prev, isProcessing: false }));
      showNotification(`Error: ${error.message}`, 'error');
    }
  }, [currentVersion, productContext]);

  // Selection Tool Handlers
  const handleSelectionDelete = useCallback(() => {
    console.log('🗑️ Selection Delete tool activated');
    alert('Selection Delete Tool: Use the brush to select elements you want to delete. Draw over the elements you want to remove.');
    // Tool is now active, user can start selecting
  }, []);

  const handleSelectionAdd = useCallback(() => {
    console.log('➕ Selection Add tool activated');
    alert('Selection Add Tool: Use the brush to select an area where you want to add new elements. Draw over the area where you want to add something.');
    // Tool is now active, user can start selecting
  }, []);

  // Handle selection area completion (called from canvas when user finishes drawing selection)
  const handleSelectionComplete = useCallback((selectionData: { boundingBox: { x: number; y: number; width: number; height: number }, pencilPath: { x: number; y: number }[] }, toolType: 'selection-delete' | 'selection-add' | 'selection-modify') => {
    const centerX = selectionData.boundingBox.x + selectionData.boundingBox.width / 2;
    const centerY = selectionData.boundingBox.y + selectionData.boundingBox.height / 2;
    
    let selectionType: 'delete' | 'add' | 'modify' = 'delete';
    if (toolType === 'selection-add') selectionType = 'add';
    if (toolType === 'selection-modify') selectionType = 'modify';
    
    setSelectionDialog({
      visible: true,
      position: { x: centerX, y: centerY },
      selectionType,
      selectionData: selectionData,
    });
  }, []);

  // Handle delete operation
  const handleDeleteSelection = useCallback(async (description?: string) => {
    console.log('🗑️ Delete operation triggered');
    console.log('🔧 Current version exists:', !!currentVersion?.imageUrl);
    console.log('🔧 Selection data exists:', !!selectionDialog.selectionData);
    console.log('🔧 AI selection service exists:', !!aiSelectionService);
    
    if (!currentVersion?.imageUrl || !selectionDialog.selectionData || !aiSelectionService) {
      const missingItems = [];
      if (!currentVersion?.imageUrl) missingItems.push('image URL');
      if (!selectionDialog.selectionData) missingItems.push('selection data');
      if (!aiSelectionService) missingItems.push('AI selection service');
      
      alert(`Error: Missing required data for deletion: ${missingItems.join(', ')}`);
      return;
    }

    try {
      console.log('🗑️ Processing delete operation...');
      console.log('📝 Delete description:', description || 'No description provided');
      
      // Convert image to base64
      const response = await fetch(currentVersion.imageUrl);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(blob);
      });

      const result = await aiSelectionService.deleteElementsInArea(
        base64,
        selectionDialog.selectionData.boundingBox,
        'image/jpeg',
        description,
        selectionDialog.selectionData.pencilPath
      );

      console.log('📥 Delete result received:', {
        success: result.success,
        hasImageUrl: !!result.imageUrl,
        error: result.error
      });

      if (result.success && result.imageUrl) {
        // Create new version with deleted elements
        const newVersion: ImageVersion = {
          id: `delete-${Date.now()}`,
          versionNumber: versions.length + 1,
          imageUrl: result.imageUrl,
          thumbnailUrl: result.imageUrl,
          annotations: currentVersion.annotations,
          comments: [...currentVersion.comments, {
            id: `comment-${Date.now()}`,
            type: 'general',
            content: `Deleted selection: ${description || 'Elements removed from area'}`,
            author: currentUserName,
            createdAt: new Date().toISOString(),
            replies: [],
            attachments: [],
          }],
          status: 'pending',
          createdAt: new Date().toISOString(),
          author: currentUserName,
          changes: 'Elements deleted from selected area',
          fileSize: 0,
          dimensions: currentVersion.dimensions
        };

        setVersions(prev => [newVersion, ...prev]);
        setCurrentVersionId(newVersion.id);
        
        // Save to product media if we have product context
        saveVersionToProductMedia(newVersion, 'Elements deleted from selected area');
        
        alert('Success! Selected elements have been deleted!');
      } else {
        alert('Failed: ' + (result.error || 'Could not delete selected elements'));
      }
    } catch (error) {
      console.error('❌ Delete selection error:', error);
      alert('Error: Failed to delete selected elements');
    }
  }, [currentVersion, selectionDialog.selectionData, aiSelectionService, versions]);

  // Handle add operation
  const handleAddSelection = useCallback(async (description: string) => {
    console.log('🔧 handleAddSelection called with description:', description);
    console.log('🔧 currentVersion exists:', !!currentVersion?.imageUrl);
    console.log('🔧 selectionDialog.selectionData exists:', !!selectionDialog.selectionData);
    console.log('🔧 aiSelectionService exists:', !!aiSelectionService);
    
    if (!currentVersion?.imageUrl || !selectionDialog.selectionData || !aiSelectionService) {
      alert('Error: Missing required data for addition');
      return;
    }

    try {
      console.log('➕ Processing add operation...', description);
      
      // Convert image to base64
      const response = await fetch(currentVersion.imageUrl);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(blob);
      });

      const result = await aiSelectionService.addElementsToArea(
        base64,
        selectionDialog.selectionData.boundingBox,
        description,
        'image/jpeg',
        selectionDialog.selectionData.pencilPath
      );

      if (result.success && result.imageUrl) {
        // Create new version with added elements
        const newVersion: ImageVersion = {
          id: `add-${Date.now()}`,
          versionNumber: versions.length + 1,
          imageUrl: result.imageUrl,
          thumbnailUrl: result.imageUrl,
          annotations: currentVersion.annotations,
          comments: [...currentVersion.comments, {
            id: `comment-${Date.now()}`,
            type: 'general',
            content: `Added to selection: ${description}`,
            author: currentUserName,
            createdAt: new Date().toISOString(),
            replies: [],
            attachments: [],
          }],
          status: 'pending',
          createdAt: new Date().toISOString(),
          author: currentUserName,
          changes: `Added: ${description}`,
          fileSize: 0,
          dimensions: currentVersion.dimensions
        };

        setVersions(prev => [newVersion, ...prev]);
        setCurrentVersionId(newVersion.id);
        
        // Save to product media if we have product context
        saveVersionToProductMedia(newVersion, `Added: ${description}`);
        
        alert('Success! New elements have been added to the selected area!');
      } else {
        alert('Failed: ' + (result.error || 'Could not add elements to selected area'));
      }
    } catch (error) {
      console.error('❌ Add selection error:', error);
      alert('Error: Failed to add elements to selected area');
    }
  }, [currentVersion, selectionDialog.selectionData, aiSelectionService, versions]);

  // Handle modify operation with reference images
  const handleModifySelection = useCallback(async (description: string, referenceImages: Array<{ url: string; type: 'upload' | 'link' }>) => {
    if (!currentVersion?.imageUrl || !selectionDialog.selectionData || !aiSelectionService) {
      alert('Error: Missing required data for modification');
      return;
    }

    try {
      // Convert main image to base64
      const response = await fetch(currentVersion.imageUrl);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(blob);
      });
      
      // Convert reference images to base64
      const referenceBase64Array: string[] = [];
      for (const ref of referenceImages) {
        const refResponse = await fetch(ref.url);
        const refBlob = await refResponse.blob();
        const refBase64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
          reader.readAsDataURL(refBlob);
        });
        referenceBase64Array.push(refBase64);
      }

      // Use modifyAreaWithReferences with reference images
      const result = await aiSelectionService.modifyAreaWithReferences(
        base64,
        selectionDialog.selectionData.boundingBox,
        description,
        referenceBase64Array,
        'image/jpeg',
        selectionDialog.selectionData.pencilPath
      );

      if (result.success && result.imageUrl) {
        const newImageUrl = result.imageUrl;
        
        const newVersion: ImageVersion = {
          id: `version-${Date.now()}`,
          versionNumber: versions.length + 1,
          imageUrl: newImageUrl,
          thumbnailUrl: newImageUrl,
          annotations: currentVersion.annotations,
          comments: [...currentVersion.comments, {
            id: `comment-${Date.now()}`,
            type: 'general',
            content: `Modified selection: ${description}`,
            author: currentUserName,
            createdAt: new Date().toISOString(),
            replies: [],
            attachments: referenceImages.map((ref, idx) => ({
              id: `attachment-${Date.now()}-${idx}`,
              fileName: `Reference_${idx + 1}.jpg`,
              fileSize: 0,
              fileType: 'image/jpeg',
              url: ref.url,
              thumbnailUrl: ref.url,
              uploadedAt: new Date().toISOString(),
            })),
          }],
          status: 'pending',
          createdAt: new Date().toISOString(),
          author: currentUserName,
          changes: `Modified: ${description}`,
          fileSize: 0,
          dimensions: currentVersion.dimensions,
        };

        setVersions(prev => [...prev, newVersion]);
        setCurrentVersionId(newVersion.id);
        
        saveVersionToProductMedia(newVersion, `Modified: ${description}`);
        
        alert(`Success! Selection modified using ${referenceImages.length} reference image(s)!`);
      } else {
        alert('Failed: ' + (result.error || 'Could not modify selected area'));
      }
    } catch (error) {
      console.error('❌ Modify selection error:', error);
      alert('Error: Failed to modify selected area');
    }
  }, [currentVersion, selectionDialog.selectionData, aiSelectionService, versions, currentUserName]);

  // AI Lighting Application Functions
  const applyTimeChange = useCallback(async (timeOfDay: 'morning' | 'noon' | 'evening' | 'night' | 'golden-hour' | 'blue-hour', stopProgress?: () => void) => {
    try {
      console.log('🌅 Applying time change to', timeOfDay);

      const lightingService = new AILightingService(process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY);

      // Convert current image to base64
      const response = await fetch(currentVersion!.imageUrl);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(blob);
      });

      const result = await lightingService.changeTimeOfDay(base64, timeOfDay);
      
      console.log('🌅 Time change result:', {
        success: result.success,
        hasImageUrl: !!result.imageUrl,
        error: result.error
      });

      if (result.success && result.imageUrl) {
        // Create new version with time-adjusted image
        const newVersion: ImageVersion = {
          id: `time-${timeOfDay}-${Date.now()}`,
          versionNumber: versions.length + 1,
          imageUrl: result.imageUrl,
          thumbnailUrl: result.imageUrl,
          annotations: [],
          comments: [],
          status: 'pending',
          createdAt: new Date().toISOString(),
          author: 'AI Lighting',
          changes: `Time changed to ${timeOfDay}`,
          fileSize: 0,
          dimensions: { width: 1024, height: 1024 }
        };

        setVersions(prev => [newVersion, ...prev]);
        setCurrentVersionId(newVersion.id);
        
        // Save to product media if we have product context
        saveVersionToProductMedia(newVersion, `Time changed to ${timeOfDay}`);
        
        stopProgress?.();
        setProcessingState(prev => ({ ...prev, progress: 100 }));
        setTimeout(() => {
          stopProgress?.();
          showNotification(`Success! Image lighting changed to ${timeOfDay}!`, 'success');
        }, 500);
      } else {
        stopProgress?.();
        showNotification('Failed: ' + (result.error || 'Could not change time of day'), 'error');
      }
    } catch (error) {
      console.error('❌ Time change error:', error);
      stopProgress?.();
      showNotification('Error: Failed to change time of day', 'error');
    }
  }, [currentVersion, versions, showNotification]);

  const applyArtificialLighting = useCallback(async (lightingType: 'warm-lamps' | 'cool-spotlights' | 'ambient-glow' | 'dramatic-shadows' | 'soft-diffused', stopProgress?: () => void) => {
    try {
      console.log('💡 Adding artificial lighting:', lightingType);
      console.log(`💡 Processing: Adding ${lightingType}... Please wait.`);

      const lightingService = new AILightingService(process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY);

      const response = await fetch(currentVersion!.imageUrl);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(blob);
      });

      const result = await lightingService.addArtificialLighting(base64, lightingType, 'moderate');
      
      console.log('💡 Artificial lighting result:', {
        success: result.success,
        hasImageUrl: !!result.imageUrl,
        error: result.error
      });

      if (result.success && result.imageUrl) {
        const newVersion: ImageVersion = {
          id: `lighting-${lightingType}-${Date.now()}`,
          versionNumber: versions.length + 1,
          imageUrl: result.imageUrl,
          thumbnailUrl: result.imageUrl,
          annotations: [],
          comments: [],
          status: 'pending',
          createdAt: new Date().toISOString(),
          author: 'AI Lighting',
          changes: `Added ${lightingType}`,
          fileSize: 0,
          dimensions: { width: 1024, height: 1024 }
        };

        setVersions(prev => [newVersion, ...prev]);
        setCurrentVersionId(newVersion.id);
        
        // Save to product media if we have product context
        saveVersionToProductMedia(newVersion, `Added ${lightingType}`);
        
        alert(`Success! ${lightingType} lighting added!`);
      } else {
        alert('Failed: ' + (result.error || 'Could not add lighting'));
      }
    } catch (error) {
      console.error('❌ Artificial lighting error:', error);
      alert('Error: Failed to add lighting');
    }
  }, [currentVersion, versions]);

  const applyMoodAdjustment = useCallback(async (mood: 'brighter' | 'darker' | 'sombre' | 'cheerful' | 'dramatic' | 'peaceful', stopProgress?: () => void) => {
    try {
      console.log('🎭 Adjusting mood to:', mood);
      console.log(`🎭 Processing: Making image ${mood}... Please wait.`);

      const lightingService = new AILightingService(process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY);

      const response = await fetch(currentVersion!.imageUrl);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(blob);
      });

      const result = await lightingService.adjustMood(base64, mood);
      
      console.log('🎭 Mood adjustment result:', {
        success: result.success,
        hasImageUrl: !!result.imageUrl,
        error: result.error
      });

      if (result.success && result.imageUrl) {
        const newVersion: ImageVersion = {
          id: `mood-${mood}-${Date.now()}`,
          versionNumber: versions.length + 1,
          imageUrl: result.imageUrl,
          thumbnailUrl: result.imageUrl,
          annotations: [],
          comments: [],
          status: 'pending',
          createdAt: new Date().toISOString(),
          author: 'AI Mood',
          changes: `Mood adjusted to ${mood}`,
          fileSize: 0,
          dimensions: { width: 1024, height: 1024 }
        };

        setVersions(prev => [newVersion, ...prev]);
        setCurrentVersionId(newVersion.id);
        
        // Save to product media if we have product context
        saveVersionToProductMedia(newVersion, `Mood adjusted to ${mood}`);
        
        alert(`Success! Image mood changed to ${mood}!`);
      } else {
        alert('Failed: ' + (result.error || 'Could not adjust mood'));
      }
    } catch (error) {
      console.error('❌ Mood adjustment error:', error);
      alert('Error: Failed to adjust mood');
    }
  }, [currentVersion, versions]);

  const applySaturationAdjustment = useCallback(async (level: 'desaturated' | 'natural' | 'enhanced' | 'vibrant' | 'hyper-saturated', stopProgress?: () => void) => {
    try {
      console.log('🌈 Adjusting saturation to:', level);
      console.log(`🌈 Processing: Adjusting saturation to ${level}... Please wait.`);

      const lightingService = new AILightingService(process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY);

      const response = await fetch(currentVersion!.imageUrl);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(blob);
      });

      const result = await lightingService.adjustSaturation(base64, level);
      
      console.log('🌈 Saturation adjustment result:', {
        success: result.success,
        hasImageUrl: !!result.imageUrl,
        error: result.error
      });

      if (result.success && result.imageUrl) {
        const newVersion: ImageVersion = {
          id: `saturation-${level}-${Date.now()}`,
          versionNumber: versions.length + 1,
          imageUrl: result.imageUrl,
          thumbnailUrl: result.imageUrl,
          annotations: [],
          comments: [],
          status: 'pending',
          createdAt: new Date().toISOString(),
          author: 'AI Saturation',
          changes: `Saturation: ${level}`,
          fileSize: 0,
          dimensions: { width: 1024, height: 1024 }
        };

        setVersions(prev => [newVersion, ...prev]);
        setCurrentVersionId(newVersion.id);
        
        // Save to product media if we have product context
        saveVersionToProductMedia(newVersion, `Saturation: ${level}`);
        
        alert(`Success! Saturation adjusted to ${level}!`);
      } else {
        alert('Failed: ' + (result.error || 'Could not adjust saturation'));
      }
    } catch (error) {
      console.error('❌ Saturation adjustment error:', error);
      alert('Error: Failed to adjust saturation');
    }
  }, [currentVersion, versions]);

  const handleAIConfigSave = useCallback((config: any) => {
    const service = createAIService(config);
    setAiService(service);
  }, []);

  // Crop Tool Handlers
  const handleCropPreset = useCallback((preset: string) => {
    setCropAspectRatio(preset);
    if (!imageDimensions) return;

    let newSelection;
    const { width: imgWidth, height: imgHeight } = imageDimensions;

    switch (preset) {
      case '1:1':
        const squareSize = Math.min(imgWidth, imgHeight) * 0.8;
        newSelection = {
          x: (imgWidth - squareSize) / 2,
          y: (imgHeight - squareSize) / 2,
          width: squareSize,
          height: squareSize,
        };
        break;
      case '4:3':
        const width43 = imgWidth * 0.8;
        const height43 = width43 * (3 / 4);
        newSelection = {
          x: (imgWidth - width43) / 2,
          y: (imgHeight - height43) / 2,
          width: width43,
          height: height43,
        };
        break;
      case '16:9':
        const width169 = imgWidth * 0.8;
        const height169 = width169 * (9 / 16);
        newSelection = {
          x: (imgWidth - width169) / 2,
          y: (imgHeight - height169) / 2,
          width: width169,
          height: height169,
        };
        break;
      case 'free':
      default:
        newSelection = {
          x: imgWidth * 0.1,
          y: imgHeight * 0.1,
          width: imgWidth * 0.8,
          height: imgHeight * 0.8,
        };
        break;
    }

    setCropSelection(newSelection);
  }, [imageDimensions]);

  const handleApplyCrop = useCallback(async () => {
    if (!cropSelection || !currentVersion?.imageUrl) {
      alert('Error: No crop selection or image available');
      return;
    }

    try {
      showNotification('Cropping image...', 'info');

      // Create a canvas to crop the image
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();

      img.onload = () => {
        canvas.width = cropSelection.width;
        canvas.height = cropSelection.height;

        ctx?.drawImage(
          img,
          cropSelection.x,
          cropSelection.y,
          cropSelection.width,
          cropSelection.height,
          0,
          0,
          cropSelection.width,
          cropSelection.height
        );

        // Convert to blob and create new version
        canvas.toBlob((blob) => {
          if (blob) {
            const croppedUrl = URL.createObjectURL(blob);
            const newVersion: ImageVersion = {
              id: Date.now().toString(),
              versionNumber: versions.length + 1,
              imageUrl: croppedUrl,
              thumbnailUrl: croppedUrl,
              annotations: [],
              comments: [],
              status: 'pending',
              createdAt: new Date().toISOString(),
              author: 'User',
              changes: `Cropped to ${Math.round(cropSelection.width)}×${Math.round(cropSelection.height)}`,
              fileSize: blob.size,
              dimensions: { 
                width: Math.round(cropSelection.width), 
                height: Math.round(cropSelection.height) 
              },
            };

            setVersions(prev => [...prev, newVersion]);
            setCurrentVersionId(newVersion.id);
            setCropSelection(null);
            setCurrentTool('select');
            
            // Auto-save to product context
            if (productContext) {
              saveVersionToProductMedia(newVersion, 'Image cropped');
            }

            showNotification('Image cropped successfully!', 'success');
          }
        }, 'image/jpeg', 0.9);
      };

      img.crossOrigin = 'anonymous';
      img.src = currentVersion.imageUrl;

    } catch (error) {
      console.error('Error cropping image:', error);
      showNotification('Failed to crop image', 'error');
    }
  }, [cropSelection, currentVersion, versions, productContext, showNotification]);

  const handleChatGPTImageGenerated = useCallback((imageUrl: string, prompt: string) => {
    // Create a new version with the generated image
    const newVersion: ImageVersion = {
      id: Date.now().toString(),
      versionNumber: versions.length + 1,
      changes: `Generated: ${prompt.substring(0, 30)}...`,
      imageUrl: imageUrl,
      thumbnailUrl: imageUrl,
      annotations: [],
      comments: [],
      status: 'pending',
      createdAt: new Date().toISOString(),
      author: 'AI Generated',
      fileSize: 0, // Unknown for generated images
      dimensions: { width: 1024, height: 1024 }, // Default DALL-E size
    };
    
    setVersions(prev => [newVersion, ...prev]);
    setCurrentVersionId(newVersion.id);
    setChatGPTGeneratorVisible(false);
    
    // Save to product media if we have product context
    saveVersionToProductMedia(newVersion, `ChatGPT: ${prompt}`);
    
    alert('Success! Generated image has been loaded and is ready for review!');
  }, [productContext]);

  // Save version to product media when modifications are made
  const saveVersionToProductMedia = useCallback(async (version: ImageVersion, changeDescription: string) => {
    if (!productContext) return;
    
    try {
      console.log('💾 Saving modified version to product media...', {
        productId: productContext.productId,
        originalMediaId: productContext.originalMediaId,
        changeDescription
      });

      // Convert image URL to blob for upload
      const response = await fetch(version.imageUrl);
      const blob = await response.blob();
      
      // Create file name for the new version
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `${productContext.productName}_modified_${timestamp}.jpg`;
      
      // Upload to Supabase Storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('images')
        .upload(`products/${productContext.productId}/lifestyle_image/${fileName}`, blob, {
          contentType: 'image/jpeg',
        });

      if (uploadError) {
        console.error('❌ Upload error:', uploadError);
        throw uploadError;
      }

      // Get public URL
      const { data: urlData } = supabase.storage
        .from('images')
        .getPublicUrl(uploadData.path);

      // Get original media to copy content_type and increment version
      const { data: originalMedia } = await supabase
        .from('product_media')
        .select('content_type, silo_angle, version_number')
        .eq('id', productContext.originalMediaId)
        .single();
      
      const newVersionNumber = (originalMedia?.version_number || 1) + 1;
      
      // Insert new media record as a new version
      const { data: newMediaRecord, error: mediaError } = await supabase
        .from('product_media')
        .insert([{
          product_id: productContext.productId,
          media_type: productContext.mediaType,
          file_url: urlData.publicUrl,
          file_name: fileName,
          is_main: false,
          alt_text: `Modified version: ${changeDescription}`,
          content_type: originalMedia?.content_type || 'lifestyle_image',
          silo_angle: originalMedia?.silo_angle,
          version_number: newVersionNumber,
          parent_media_id: productContext.originalMediaId,
          validation_status: 'pending',
          metadata: {
            modification_type: 'canvas_edit',
            change_description: changeDescription,
            created_from: 'canvas'
          }
        }])
        .select()
        .single();

      if (mediaError) {
        console.error('❌ Database error:', mediaError);
        throw mediaError;
      }
      
      // Update current media ID to the new version
      if (newMediaRecord) {
        setCurrentMediaId(newMediaRecord.id);
        console.log(`✅ Now viewing V${newVersionNumber}, media ID: ${newMediaRecord.id}`);
      }

      console.log('✅ Version saved to product media successfully');
      
      console.log('✅ Modified version saved to product media');
      
    } catch (error) {
      console.error('❌ Error saving version to product media:', error);
    }
  }, [productContext]);

  // Handle AI tool selection (called after AI handlers are defined)
  const handleAIToolSelection = useCallback((tool: ToolType) => {
    console.log('🎯 handleAIToolSelection called with:', tool);
    switch (tool) {
      case 'ai-detect':
        handleAIDetect();
        break;
      case 'ai-suggest':
        handleAISuggest();
        break;
      case 'ai-colors':
        handleAIColors();
        break;
      case 'ai-search':
        handleAISearch();
        break;
      case 'ai-object-select':
        handleAIObjectSelect();
        break;
      case 'ai-pantone-suggest':
        handleAIPantoneSuggest();
        break;
      case 'ai-time-change':
        handleAITimeChange();
        break;
      case 'ai-add-lighting':
        handleAIAddLighting();
        break;
      case 'ai-mood-adjust':
        handleAIMoodAdjust();
        break;
      case 'ai-saturation':
        handleAISaturation();
        break;
      case 'selection-delete':
        handleSelectionDelete();
        break;
      case 'selection-add':
        handleSelectionAdd();
        break;
    }
  }, [handleAIDetect, handleAISuggest, handleAIColors, handleAISearch, handleAIObjectSelect, handleAIPantoneSuggest, handleAITimeChange, handleAIAddLighting, handleAIMoodAdjust, handleAISaturation, handleSelectionDelete, handleSelectionAdd]);

  const handleImageUpload = useCallback(async () => {
    try {
      // Request permissions
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (permissionResult.granted === false) {
        alert('Permission Required: Permission to access camera roll is required!');
        return;
      }

      // Launch image picker
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 1,
        allowsMultipleSelection: false,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        
        // Create new version with uploaded image
        const newVersion: ImageVersion = {
          id: `v${versions.length + 1}`,
          versionNumber: versions.length + 1,
          imageUrl: asset.uri,
          thumbnailUrl: asset.uri,
          annotations: [],
          comments: [],
          status: 'pending',
          createdAt: new Date().toISOString(),
          author: currentUserName,
          changes: 'New image uploaded',
          fileSize: asset.fileSize || 0,
          dimensions: { 
            width: asset.width || 800, 
            height: asset.height || 600 
          },
        };

        setVersions(prev => [...prev, newVersion]);
        setCurrentVersionId(newVersion.id);
        
        // Save to product media if we have product context
        saveVersionToProductMedia(newVersion, 'Uploaded new version');
        
        showNotification(`Upload Successful: New version ${newVersion.versionNumber} has been created with your uploaded image.`, 'success');
      }
    } catch (error) {
      console.error('Error uploading image:', error);
      showNotification('Upload Error: Failed to upload image. Please try again.', 'error');
    }
  }, [versions, showNotification]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return theme.colors.warning;
      case 'approved': return theme.colors.success;
      case 'rejected': return theme.colors.error;
      default: return theme.colors.primary;
    }
  };

  const getCommentTypeColor = (type: string) => {
    switch (type) {
      case 'suggestion': return theme.colors.primary;
      case 'issue': return theme.colors.error;
      case 'annotation': return theme.colors.warning;
      default: return theme.colors.success;
    }
  };

  const getCommentBackgroundColor = (status?: string) => {
    switch (status) {
      case 'viewed': return theme.colors.primary + '15';
      case 'done': return theme.colors.success + '15';
      default: return theme.colors.glass;
    }
  };

  const getCommentBorderColor = (status?: string) => {
    switch (status) {
      case 'viewed': return theme.colors.primary + '40';
      case 'done': return theme.colors.success + '40';
      default: return 'transparent';
    }
  };

  const renderToolButton = (tool: ToolType, icon: string) => (
    <TouchableOpacity
      key={tool}
      style={[
        styles.toolButton,
        currentTool === tool && styles.toolButtonActive
      ]}
      onPress={() => {
        console.log('🔧 Tool button clicked:', tool);
        handleToolChange(tool);
        // Handle AI tools immediately
        if (['ai-detect', 'ai-suggest', 'ai-colors', 'ai-search', 'ai-object-select', 'ai-pantone-suggest', 'ai-time-change', 'ai-add-lighting', 'ai-mood-adjust', 'ai-saturation', 'selection-delete', 'selection-add'].includes(tool)) {
          console.log('🤖 Calling AI tool handler for:', tool);
          setTimeout(() => handleAIToolSelection(tool), 100);
        }
      }}
    >
      <Ionicons 
        name={icon as any} 
        size={20} 
        color={currentTool === tool ? theme.colors.text : theme.colors.textSecondary} 
      />
    </TouchableOpacity>
  );

  const renderColorButton = (color: string) => (
    <TouchableOpacity
      key={color}
      style={[
        styles.colorButton,
        { backgroundColor: color },
        toolSettings.color === color && styles.colorButtonActive
      ]}
      onPress={() => handleColorChange(color)}
    />
  );

  const renderVersionThumbnail = (version: ImageVersion) => (
    <TouchableOpacity
      key={version.id}
      style={[
        styles.versionThumbnail,
        currentVersionId === version.id && styles.versionThumbnailActive
      ]}
      onPress={() => handleVersionChange(version.id)}
    >
      <View style={styles.versionImageContainer}>
        <View style={[styles.versionImage, { backgroundColor: theme.colors.surfaceLight }]}>
          <Text style={styles.versionPlaceholder}>V{version.versionNumber}</Text>
        </View>
        <View style={[styles.versionStatus, { backgroundColor: getStatusColor(version.status) }]}>
          <Text style={styles.versionStatusText}>
            {version.status.charAt(0).toUpperCase()}
          </Text>
        </View>
      </View>
      <Text style={styles.versionLabel}>Version {version.versionNumber}</Text>
      <Text style={styles.versionAuthor}>{version.author}</Text>
      <Text style={styles.versionDate}>
        {new Date(version.createdAt).toLocaleDateString()}
      </Text>
    </TouchableOpacity>
  );

  const renderCompactVersion = (version: ImageVersion) => (
    <TouchableOpacity
      key={version.id}
      style={[
        styles.compactVersion,
        currentVersionId === version.id && styles.compactVersionActive
      ]}
      onPress={() => handleVersionChange(version.id)}
    >
      <View style={styles.compactVersionContent}>
        <Text style={styles.compactVersionNumber}>V{version.versionNumber}</Text>
        <View style={[styles.compactVersionStatus, { backgroundColor: getStatusColor(version.status) }]} />
      </View>
      <Text style={styles.compactVersionLabel}>
        {new Date(version.createdAt).toLocaleDateString()}
      </Text>
    </TouchableOpacity>
  );

  const renderCompactVersionVertical = (version: ImageVersion) => (
    <TouchableOpacity
      key={version.id}
      style={[
        styles.compactVersionVertical,
        currentVersionId === version.id && styles.compactVersionVerticalActive
      ]}
      onPress={() => handleVersionChange(version.id)}
    >
      <View style={styles.compactVersionVerticalContent}>
        <Text style={styles.compactVersionVerticalNumber}>V{version.versionNumber}</Text>
        <View style={[styles.compactVersionVerticalStatus, { backgroundColor: getStatusColor(version.status) }]} />
      </View>
      <Text style={styles.compactVersionVerticalDate}>
        {new Date(version.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
      </Text>
      <Text style={styles.compactVersionVerticalAuthor}>{version.author}</Text>
    </TouchableOpacity>
  );

  const renderCompactToolButton = (tool: string, icon: string) => (
    <TouchableOpacity
      key={tool}
      style={[
        styles.compactToolButton,
        currentTool === tool && styles.compactToolButtonActive
      ]}
      onPress={() => handleToolChange(tool as any)}
    >
      <Ionicons name={icon as any} size={18} color={theme.colors.text} />
    </TouchableOpacity>
  );

  const renderCompactColorButton = (color: string, index: number) => (
    <TouchableOpacity
      key={color}
      style={[
        styles.compactColorButton,
        { backgroundColor: color },
        toolSettings.color === color && styles.compactColorButtonActive
      ]}
      onPress={() => handleColorChange(color)}
    />
  );

  const renderTopVersion = (version: ImageVersion) => (
    <TouchableOpacity
      key={version.id}
      style={[
        styles.topVersion,
        currentVersionId === version.id && styles.topVersionActive
      ]}
      onPress={() => handleVersionChange(version.id)}
    >
      <View style={styles.topVersionImageContainer}>
        <View style={[styles.topVersionImage, { backgroundColor: theme.colors.surfaceLight }]}>
          <Text style={styles.topVersionPlaceholder}>V{version.versionNumber}</Text>
        </View>
        <View style={[styles.topVersionStatus, { backgroundColor: getStatusColor(version.status) }]} />
      </View>
      <Text style={styles.topVersionLabel}>V{version.versionNumber}</Text>
    </TouchableOpacity>
  );

  const renderCanvasVersion = (version: ImageVersion) => (
    <TouchableOpacity
      key={version.id}
      style={[
        styles.canvasVersion,
        currentVersionId === version.id && styles.canvasVersionActive
      ]}
      onPress={() => handleVersionChange(version.id)}
    >
      <View style={styles.canvasVersionImageContainer}>
        <View style={[styles.canvasVersionImage, { backgroundColor: theme.colors.surfaceLight }]}>
          <Text style={styles.canvasVersionPlaceholder}>V{version.versionNumber}</Text>
        </View>
        <View style={[styles.canvasVersionStatus, { backgroundColor: getStatusColor(version.status) }]} />
      </View>
      <Text style={styles.canvasVersionLabel}>V{version.versionNumber}</Text>
    </TouchableOpacity>
  );

  if (!currentVersion) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>No version found</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (Platform.OS === 'web') {
    return (
      <div style={{
        height: '100vh',
        overflowY: 'auto',
        backgroundColor: '#0f0f23',
      }}>
        <div style={{ minHeight: '150vh', paddingBottom: '200px' }}>
          <LinearGradient
            colors={['#0f0f23', '#1a1a2e']}
            style={styles.background}
          >
          {/* Header */}
          <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity 
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
            </TouchableOpacity>
            <View>
              <Text style={styles.headerTitle}>{projectName}</Text>
              <Text style={styles.headerSubtitle}>Version {currentVersion.versionNumber}</Text>
            </View>
          </View>
          
          <View style={styles.headerRight}>
            {/* Export Buttons */}
            <TouchableOpacity 
              style={styles.compactExportButton}
              onPress={handleExportPDF}
            >
              <Ionicons name="document-outline" size={16} color={theme.colors.primary} />
              <Text style={styles.compactButtonText}>PDF</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.compactExportButton}
              onPress={handleExportPNG}
            >
              <Ionicons name="image-outline" size={16} color={theme.colors.primary} />
              <Text style={styles.compactButtonText}>PNG</Text>
            </TouchableOpacity>

            {/* Share Button */}
            <TouchableOpacity 
              style={styles.compactShareButton}
              onPress={handleShare}
            >
              <Ionicons name="share-outline" size={16} color={theme.colors.warning} />
              <Text style={styles.compactButtonText}>Share</Text>
            </TouchableOpacity>

            {/* Validation Buttons (PM Direct Approval) */}
            <TouchableOpacity 
              style={[styles.compactApproveButton, { backgroundColor: theme.colors.success + '20', borderColor: theme.colors.success }]}
              onPress={async () => {
                if (!currentMediaId) {
                  alert('No media ID found');
                  return;
                }
                
                const { error } = await supabase
                  .from('product_media')
                  .update({
                    validation_status: 'pm_validated',
                    pm_validated_at: new Date().toISOString(),
                  })
                  .eq('id', currentMediaId);

                if (!error) {
                  alert('✅ PM Approved! Image validated.');
                  
                  // Update workflow - check if ALL required images are now validated
                  if (productContext?.productId) {
                    const { data: product } = await supabase
                      .from('products')
                      .select('project_id, batch, silo_images_needed, lifestyle_images_needed')
                      .eq('id', productContext.productId)
                      .single();
                    
                    if (product?.project_id) {
                      // Count validated images
                      const { data: validatedMedia } = await supabase
                        .from('product_media')
                        .select('content_type')
                        .eq('product_id', productContext.productId)
                        .eq('validation_status', 'pm_validated');
                      
                      const siloValidated = validatedMedia?.filter(m => m.content_type === 'silo_image').length || 0;
                      const lifestyleValidated = validatedMedia?.filter(m => m.content_type === 'lifestyle_image').length || 0;
                      const siloNeeded = product.silo_images_needed || 0;
                      const lifestyleNeeded = product.lifestyle_images_needed || 1;
                      
                      // Check if all required content is now validated
                      if (siloValidated >= siloNeeded && lifestyleValidated >= lifestyleNeeded) {
                        // Mark PM validation step as complete
                        await supabase
                          .from('project_batch_planning')
                          .update({
                            status: 'completed',
                            completed_at: new Date().toISOString(),
                            actual_end_date: new Date().toISOString().split('T')[0],
                          })
                          .eq('project_id', product.project_id)
                          .eq('batch', product.batch)
                          .eq('stage_name', 'PM Final Validation');
                        
                        // Skip intermediate steps (QC, Creator review) that weren't done
                        await supabase
                          .from('project_batch_planning')
                          .update({
                            status: 'skipped',
                            completed_at: new Date().toISOString(),
                          })
                          .eq('project_id', product.project_id)
                          .eq('batch', product.batch)
                          .in('stage_name', ['Internal QC Review', 'AI Content Creation', 'Artistic Supervisor Review'])
                          .eq('status', 'pending');
                        
                        alert(`🎉 Product Complete! All ${siloNeeded} SILO + ${lifestyleNeeded} LIFESTYLE validated.`);
                      } else {
                        alert(`✅ Image validated! Progress: ${siloValidated}/${siloNeeded} SILO, ${lifestyleValidated}/${lifestyleNeeded} LIFESTYLE`);
                      }
                    }
                  }
                  
                  // Check if product is now complete
                  if (productContext?.productId) {
                    const { data: media } = await supabase
                      .from('product_media')
                      .select('content_type')
                      .eq('product_id', productContext.productId)
                      .eq('validation_status', 'pm_validated');
                    
                    const { data: product } = await supabase
                      .from('products')
                      .select('silo_images_needed, lifestyle_images_needed')
                      .eq('id', productContext.productId)
                      .single();
                    
                    if (media && product) {
                      const siloValidated = media.filter((m: any) => m.content_type === 'silo_image').length;
                      const lifestyleValidated = media.filter((m: any) => m.content_type === 'lifestyle_image').length;
                      
                      if (siloValidated >= (product.silo_images_needed || 0) && 
                          lifestyleValidated >= (product.lifestyle_images_needed || 0)) {
                        await supabase
                          .from('products')
                          .update({ content_completion_status: 'complete' })
                          .eq('id', productContext.productId);
                        
                        alert('🎉 Product Complete! All required content validated.');
                      }
                    }
                  }
                } else {
                  alert('❌ Error: ' + error.message);
                }
              }}
            >
              <Ionicons name="checkmark-done" size={16} color={theme.colors.success} />
              <Text style={[styles.compactButtonText, { color: theme.colors.success }]}>PM ✓</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.compactRejectButton}
              onPress={async () => {
                if (!currentMediaId) {
                  alert('No media ID found');
                  return;
                }
                
                const reason = prompt('Rejection reason:');
                if (!reason) return;
                
                const { error } = await supabase
                  .from('product_media')
                  .update({
                    validation_status: 'rejected',
                    rejection_reason: reason,
                  })
                  .eq('id', currentMediaId);

                if (!error) {
                  alert('❌ Image rejected');
                } else {
                  alert('❌ Error: ' + error.message);
                }
              }}
            >
              <Ionicons name="close" size={16} color={theme.colors.error} />
              <Text style={styles.compactButtonText}>Reject</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.sidebarToggle}
              onPress={() => setLeftSidebarVisible(!leftSidebarVisible)}
            >
              <Ionicons name="menu" size={24} color={theme.colors.text} />
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.sidebarToggle}
              onPress={() => setRightSidebarVisible(!rightSidebarVisible)}
            >
              <Ionicons name="chatbubbles" size={24} color={theme.colors.text} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.mainContent}>
          {/* Left Sidebar - Toolbar */}
          {leftSidebarVisible && (
            <View style={styles.leftSidebar}>
              <GlassCard style={styles.sidebarCard}>
                <Text style={styles.sidebarTitle}>Tools</Text>
                <ScrollView 
                  showsVerticalScrollIndicator={true}
                  style={styles.toolsScrollView}
                  contentContainerStyle={styles.toolsScrollContent}
                >
                  {/* Upload & Generate - Most Important */}
                  <View style={styles.toolGroup}>
                    <Text style={styles.toolGroupLabel}>Create</Text>
                    <View style={styles.toolButtons}>
                      <TouchableOpacity
                        style={[styles.toolButton, styles.uploadButton]}
                        onPress={handleImageUpload}
                      >
                        <Ionicons name="cloud-upload-outline" size={20} color={theme.colors.text} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.toolButton, styles.generateButton]}
                        onPress={() => setChatGPTGeneratorVisible(true)}
                      >
                        <Ionicons name="sparkles-outline" size={20} color={theme.colors.text} />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Selection Tool */}
                  <View style={styles.toolGroup}>
                    <Text style={styles.toolGroupLabel}>Select</Text>
                    <View style={styles.toolButtons}>
                      {renderToolButton('select', 'hand-left-outline')}
                    </View>
                  </View>

                  {/* Image Editing Tools */}
                  <View style={styles.toolGroup}>
                    <Text style={styles.toolGroupLabel}>Edit Image</Text>
                    <View style={styles.toolButtons}>
                      {renderToolButton('crop', 'crop-outline')}
                    </View>
                    {/* Crop Controls */}
                    {currentTool === 'crop' && (
                      <View style={styles.toolControls}>
                        <View style={styles.controlGroup}>
                          <Text style={styles.controlLabel}>Crop Presets</Text>
                          <View style={styles.cropPresets}>
                            <TouchableOpacity
                              style={styles.cropPresetButton}
                              onPress={() => handleCropPreset('1:1')}
                            >
                              <Text style={styles.cropPresetText}>1:1</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.cropPresetButton}
                              onPress={() => handleCropPreset('4:3')}
                            >
                              <Text style={styles.cropPresetText}>4:3</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.cropPresetButton}
                              onPress={() => handleCropPreset('16:9')}
                            >
                              <Text style={styles.cropPresetText}>16:9</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.cropPresetButton}
                              onPress={() => handleCropPreset('free')}
                            >
                              <Text style={styles.cropPresetText}>Free</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                        <TouchableOpacity
                          style={styles.applyCropButton}
                          onPress={handleApplyCrop}
                        >
                          <Ionicons name="checkmark-outline" size={16} color={theme.colors.background} />
                          <Text style={styles.applyCropText}>Apply Crop</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  {/* Annotation Tools */}
                  <View style={styles.toolGroup}>
                    <Text style={styles.toolGroupLabel}>Annotate</Text>
                    <View style={styles.toolButtons}>
                      {renderToolButton('marker', 'location-outline')}
                      {renderToolButton('text', 'text-outline')}
                      {renderToolButton('emoji', 'happy-outline')}
                    </View>
                  </View>
                  
                  {/* Drawing Tools Group */}
                  <View style={styles.toolGroup}>
                    <Text style={styles.toolGroupLabel}>Drawing</Text>
                    <View style={styles.toolButtons}>
                      {renderToolButton('pen', 'pencil-outline')}
                      {renderToolButton('eraser', 'remove-outline')}
                      {renderToolButton('pattern', 'apps-outline')}
                    </View>
                    {/* Drawing Controls */}
                    {(['pen', 'eraser', 'pattern'].includes(currentTool)) && (
                      <View style={styles.toolControls}>
                        <View style={styles.controlGroup}>
                          <Text style={styles.controlLabel}>Size</Text>
                          <View style={styles.sizeButtons}>
                            {[2, 4, 8, 12, 16].map(size => (
                              <TouchableOpacity
                                key={size}
                                style={[
                                  styles.sizeButton,
                                  toolSettings.size === size && styles.sizeButtonActive
                                ]}
                                onPress={() => handleSizeChange(size)}
                              >
                                <View style={[styles.sizeDot, { width: size, height: size, backgroundColor: toolSettings.color }]} />
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                        <View style={styles.controlGroup}>
                          <Text style={styles.controlLabel}>Colors</Text>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                            <View style={styles.colorButtons}>
                              {/* Basic Colors */}
                              {theme.tools.colors.map(renderColorButton)}
                              
                              {/* RGB Custom Color Picker */}
                              <TouchableOpacity
                                style={[styles.colorButton, styles.rgbPickerButton]}
                                onPress={() => setShowRGBPicker(true)}
                              >
                                <Text style={styles.rgbText}>RGB</Text>
                              </TouchableOpacity>
                              
                              {/* Pantone Reference */}
                              <TouchableOpacity
                                style={[styles.colorButton, styles.pantoneButton]}
                                onPress={() => setShowPantone(true)}
                              >
                                <Text style={styles.pantoneText}>PMS</Text>
                              </TouchableOpacity>
                            </View>
                          </ScrollView>
                        </View>
                        <View style={styles.controlGroup}>
                          <Text style={styles.controlLabel}>Opacity</Text>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                            <View style={styles.opacityButtons}>
                              {[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0].map(opacity => (
                                <TouchableOpacity
                                  key={opacity}
                                  style={[
                                    styles.opacityButton,
                                    toolSettings.opacity === opacity && styles.opacityButtonActive
                                  ]}
                                  onPress={() => handleOpacityChange(opacity)}
                                >
                                  <View style={[
                                    styles.opacityDot, 
                                    { 
                                      backgroundColor: toolSettings.color,
                                      opacity: opacity
                                    }
                                  ]} />
                                  <Text style={styles.opacityText}>{Math.round(opacity * 100)}%</Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                          </ScrollView>
                        </View>
                        
                        {/* Pattern Selection for Pattern Tool */}
                        {currentTool === 'pattern' && (
                          <View style={styles.controlGroup}>
                            <Text style={styles.controlLabel}>Pattern</Text>
                            <View style={styles.patternButtons}>
                              {[
                                { name: 'circle', icon: 'ellipse-outline' },
                                { name: 'square', icon: 'square-outline' },
                                { name: 'cross', icon: 'add-outline' },
                                { name: 'diamond', icon: 'diamond-outline' }
                              ].map(pattern => (
                                <TouchableOpacity
                                  key={pattern.name}
                                  style={[
                                    styles.patternButton,
                                    // Add active state logic here
                                  ]}
                                  onPress={() => {/* Add pattern selection logic */}}
                                >
                                  <Ionicons 
                                    name={pattern.icon as any} 
                                    size={16} 
                                    color={theme.colors.textSecondary} 
                                  />
                                </TouchableOpacity>
                              ))}
                            </View>
                          </View>
                        )}
                      </View>
                    )}
                  </View>
                  
                  {/* AI Tools Group - Moved under Drawing */}
                  <View style={styles.toolGroup}>
                    <Text style={styles.toolGroupLabel}>AI Assistant</Text>
                    <View style={styles.toolButtons}>
                      {renderToolButton('ai-detect', 'scan-outline')}
                      {renderToolButton('ai-suggest', 'bulb-outline')}
                      {renderToolButton('ai-colors', 'color-palette-outline')}
                      {renderToolButton('ai-search', 'search-circle-outline')}
                      {renderToolButton('ai-object-select', 'hand-left-outline')}
                      {renderToolButton('ai-pantone-suggest', 'color-filter-outline')}
                    </View>
                    
                    {/* AI Lighting Tools Group */}
                    <Text style={styles.toolGroupLabel}>AI Lighting & Atmosphere</Text>
                    <View style={styles.toolButtons}>
                      {renderToolButton('ai-time-change', 'time-outline')}
                      {renderToolButton('ai-add-lighting', 'flashlight-outline')}
                      {renderToolButton('ai-mood-adjust', 'contrast-outline')}
                      {renderToolButton('ai-saturation', 'color-wand-outline')}
                    </View>
                    
                    {/* AI Enhancement Tools Group */}
                    <Text style={styles.toolGroupLabel}>AI Enhancement</Text>
                    <View style={styles.toolButtons}>
                      {renderToolButton('ai-upscale', 'expand-outline')}
                    </View>
                    
                    {/* Reference Tools Group */}
                    <Text style={styles.toolGroupLabel}>Reference</Text>
                    <View style={styles.toolButtons}>
                      {renderToolButton('input-reference', 'images-outline')}
                    </View>
                    
                    {/* AI Selection Tools Group */}
                    <Text style={styles.toolGroupLabel}>AI Selection Tools</Text>
                    <View style={styles.toolButtons}>
                      {renderToolButton('selection-delete', 'trash-outline')}
                      {renderToolButton('selection-add', 'add-circle-outline')}
                      {renderToolButton('selection-modify', 'create-outline')}
                    </View>
                    {/* AI Controls */}
                    {(['ai-detect', 'ai-suggest', 'ai-colors', 'ai-search', 'ai-object-select', 'ai-pantone-suggest', 'ai-time-change', 'ai-add-lighting', 'ai-mood-adjust', 'ai-saturation', 'ai-upscale', 'selection-delete', 'selection-add', 'selection-modify'].includes(currentTool)) && (
                      <View style={styles.toolControls}>
                        <View style={styles.controlGroup}>
                          <Text style={styles.controlLabel}>AI Settings</Text>
                          <TouchableOpacity 
                            style={styles.aiSettingsButton}
                            onPress={() => setAiConfigModal(true)}
                          >
                            <Ionicons name="settings-outline" size={16} color={theme.colors.primary} />
                            <Text style={styles.aiSettingsText}>Configure AI</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </View>

                  {/* Shapes Group */}
                  <View style={styles.toolGroup}>
                    <Text style={styles.toolGroupLabel}>Shapes</Text>
                    <View style={styles.toolButtons}>
                      {renderToolButton('rectangle', 'square-outline')}
                      {renderToolButton('circle', 'ellipse-outline')}
                      {renderToolButton('line', 'remove-outline')}
                      {renderToolButton('arrow', 'arrow-forward-outline')}
                    </View>
                    {/* Shape Controls */}
                    {(['rectangle', 'circle', 'line', 'arrow'].includes(currentTool)) && (
                      <View style={styles.toolControls}>
                        <View style={styles.controlGroup}>
                          <Text style={styles.controlLabel}>Colors</Text>
                          <View style={styles.colorButtons}>
                            {theme.tools.colors.slice(0, 6).map(renderColorButton)}
                          </View>
                        </View>
                      </View>
                    )}
                  </View>

                  {/* Scroll Indicator */}
                  <View style={styles.scrollIndicator}>
                    <Ionicons name="chevron-down" size={16} color={theme.colors.textMuted} />
                    <Text style={styles.scrollIndicatorText}>More tools below</Text>
                  </View>

                  {/* Measurement Tools Group */}
                  <View style={styles.toolGroup}>
                    <Text style={styles.toolGroupLabel}>Measurement</Text>
                    <View style={styles.toolButtons}>
                      {renderToolButton('ruler', 'resize-outline')}
                      {renderToolButton('distance', 'git-compare-outline')}
                      {renderToolButton('pixel-inspector', 'search-outline')}
                      {renderToolButton('callout', 'chatbox-outline')}
                    </View>
                    {/* Measurement Controls */}
                    {(['ruler', 'distance', 'callout'].includes(currentTool)) && (
                      <View style={styles.toolControls}>
                        <View style={styles.controlGroup}>
                          <Text style={styles.controlLabel}>Colors</Text>
                          <View style={styles.colorButtons}>
                            {theme.tools.colors.slice(0, 6).map(renderColorButton)}
                          </View>
                        </View>
                      </View>
                    )}
                  </View>

                </ScrollView>
              </GlassCard>
            </View>
          )}

          {/* Center - Canvas */}
          <View style={[
            styles.centerContent,
            !leftSidebarVisible && !rightSidebarVisible && styles.centerContentFullWidth,
            !leftSidebarVisible && rightSidebarVisible && styles.centerContentExpandLeft,
            leftSidebarVisible && !rightSidebarVisible && styles.centerContentExpandRight,
          ]}>
            {/* Versions Bar - Compact */}
            <View style={styles.canvasVersionsBarAligned}>
              <GlassCard style={styles.canvasVersionsCard}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.canvasVersionsScroll}>
                  <View style={styles.canvasVersionsContainer}>
                    {versions.map(renderCanvasVersion)}
                  </View>
                </ScrollView>
              </GlassCard>
            </View>
            
            {/* Canvas */}
            <View style={styles.canvasContainer}>
              {/* Pixel Dimensions Display */}
              <View style={styles.dimensionsDisplay}>
                <View style={styles.dimensionsInfo}>
                  <Ionicons name="resize-outline" size={16} color={theme.colors.textSecondary} />
                  <Text style={styles.dimensionsText}>
                    {imageDimensions ? 
                      `${Math.round(imageDimensions.width)} × ${Math.round(imageDimensions.height)} px` : 
                      currentVersion.dimensions ? 
                        `${currentVersion.dimensions.width} × ${currentVersion.dimensions.height} px` :
                        'Loading dimensions...'
                    }
                  </Text>
                  {currentVersion.fileSize && (
                    <>
                      <Text style={styles.dimensionsSeparator}>•</Text>
                      <Text style={styles.dimensionsText}>
                        {(currentVersion.fileSize / 1024 / 1024).toFixed(2)} MB
                      </Text>
                    </>
                  )}
                </View>
                {currentTool === 'crop' && cropSelection && (
                  <View style={styles.cropDimensions}>
                    <Ionicons name="crop-outline" size={16} color={theme.colors.primary} />
                    <Text style={[styles.dimensionsText, { color: theme.colors.primary }]}>
                      Crop: {Math.round(cropSelection.width)} × {Math.round(cropSelection.height)} px
                    </Text>
                  </View>
                )}
              </View>

              <CanvasViewer
                imageUrl={currentVersion.imageUrl}
                annotations={allAnnotations}
                comments={currentVersion.comments}
                canvasState={canvasState}
                onCanvasStateChange={handleCanvasStateChange}
                onAnnotationAdd={handleAnnotationAdd}
                onAnnotationUpdate={handleAnnotationUpdate}
                onAnnotationDelete={handleAnnotationDelete}
                onCommentAdd={handleCommentAdd}
                onSelectionComplete={handleSelectionComplete}
                authorName={currentUserName}
                cropSelection={cropSelection}
                onCropChange={setCropSelection}
              />
            </View>

            
          </View>

          {/* Right Sidebar - Comments */}
          {rightSidebarVisible && (
            <View style={styles.rightSidebar}>
              <GlassCard style={styles.sidebarCard}>
                <Text style={styles.sidebarTitle}>Comments ({currentVersion.comments.length})</Text>
                <ScrollView showsVerticalScrollIndicator={true} style={styles.commentsScrollView}>
                  {currentVersion.comments.length === 0 ? (
                    <View style={styles.commentsContainer}>
                      <Text style={styles.emptyComments}>No comments yet</Text>
                      <Text style={styles.emptyCommentsSubtitle}>
                        Click on annotations or add general comments
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.commentsList}>
                      {currentVersion.comments.map((comment) => (
                        <View key={comment.id} style={[
                          styles.commentItem,
                          {
                            backgroundColor: getCommentBackgroundColor(comment.status),
                            borderColor: getCommentBorderColor(comment.status),
                            borderWidth: comment.status ? 1 : 0,
                          }
                        ]}>
                          <View style={styles.commentHeader}>
                            <View style={[styles.commentTypeBadge, { backgroundColor: getCommentTypeColor(comment.type) }]}>
                              <Text style={styles.commentTypeText}>{comment.type.toUpperCase()}</Text>
                            </View>
                            <Text style={styles.commentAuthor}>{comment.author}</Text>
                            <Text style={styles.commentDate}>
                              {new Date(comment.createdAt).toLocaleDateString()}
                            </Text>
                          </View>
                          <Text style={styles.commentContent}>{comment.content}</Text>

                          {/* Status and Reaction Buttons */}
                          <View style={styles.commentActions}>
                            <View style={styles.statusButtons}>
                              <TouchableOpacity
                                style={[
                                  styles.statusButton,
                                  comment.status === 'viewed' && styles.statusButtonActive,
                                  { backgroundColor: comment.status === 'viewed' ? theme.colors.primary : theme.colors.glass }
                                ]}
                                onPress={() => handleCommentStatusChange(comment.id, 'viewed')}
                              >
                                <Ionicons 
                                  name="eye" 
                                  size={14} 
                                  color={comment.status === 'viewed' ? theme.colors.text : theme.colors.textSecondary} 
                                />
                                <Text style={[
                                  styles.statusButtonText,
                                  { color: comment.status === 'viewed' ? theme.colors.text : theme.colors.textSecondary }
                                ]}>
                                  Viewed
                                </Text>
                              </TouchableOpacity>
                              
                              <TouchableOpacity
                                style={[
                                  styles.statusButton,
                                  comment.status === 'done' && styles.statusButtonActive,
                                  { backgroundColor: comment.status === 'done' ? theme.colors.success : theme.colors.glass }
                                ]}
                                onPress={() => handleCommentStatusChange(comment.id, 'done')}
                              >
                                <Ionicons 
                                  name="checkmark" 
                                  size={14} 
                                  color={comment.status === 'done' ? theme.colors.text : theme.colors.textSecondary} 
                                />
                                <Text style={[
                                  styles.statusButtonText,
                                  { color: comment.status === 'done' ? theme.colors.text : theme.colors.textSecondary }
                                ]}>
                                  Done
                                </Text>
                              </TouchableOpacity>
                            </View>

                            <TouchableOpacity
                              style={styles.reactionButton}
                              onPress={(event) => handleReactionPickerOpen(comment.id, event)}
                            >
                              <Ionicons name="happy-outline" size={16} color={theme.colors.textSecondary} />
                            </TouchableOpacity>
                          </View>

                          {/* Show Reactions */}
                          {comment.reactions && comment.reactions.length > 0 && (
                            <View style={styles.reactionsContainer}>
                              {comment.reactions.map((reaction) => (
                                <View key={reaction.id} style={styles.reactionItem}>
                                  <Text style={styles.reactionEmoji}>{reaction.emoji}</Text>
                                  <Text style={styles.reactionAuthor}>{reaction.author}</Text>
                                </View>
                              ))}
                            </View>
                          )}
                          
                          {/* Show attachments */}
                          {comment.attachments && comment.attachments.length > 0 && (
                            <View style={styles.attachmentsList}>
                              {comment.attachments.map((attachment) => (
                                <View key={attachment.id} style={styles.attachmentPreview}>
                                  <TouchableOpacity 
                                    style={styles.attachmentThumbnailLarge}
                                    onPress={() => {
                                      // Expand preview functionality
                                      if (attachment.fileType.startsWith('image/')) {
                                        setImageModal({
                                          visible: true,
                                          imageUrl: attachment.url,
                                          fileName: attachment.fileName,
                                        });
                                      }
                                    }}
                                  >
                                    {attachment.fileType.startsWith('image/') ? (
                                      <View style={styles.imageThumbnailLarge}>
                                        {Platform.OS === 'web' ? (
                                          <img
                                            src={attachment.url}
                                            alt={attachment.fileName}
                                            draggable={false}
                                            style={{
                                              width: '100%',
                                              height: '100%',
                                              objectFit: 'cover',
                                              borderRadius: '8px',
                                            }}
                                            onError={(e) => {
                                              (e.target as HTMLImageElement).style.display = 'none';
                                              const parent = (e.target as HTMLImageElement).parentElement;
                                              if (parent) {
                                                parent.innerHTML = '<div style="display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; font-size: 24px;">🖼️</div>';
                                              }
                                            }}
                                          />
                                        ) : (
                                          <Text style={styles.thumbnailTextLarge}>🖼️</Text>
                                        )}
                                      </View>
                                    ) : attachment.fileType.includes('pdf') ? (
                                      <View style={styles.pdfThumbnailLarge}>
                                        <Text style={styles.thumbnailTextLarge}>📄</Text>
                                        <Text style={styles.fileTypeLabelLarge}>PDF</Text>
                                      </View>
                                    ) : attachment.fileType.startsWith('video/') ? (
                                      <View style={styles.videoThumbnailLarge}>
                                        <Text style={styles.thumbnailTextLarge}>🎥</Text>
                                        <Text style={styles.fileTypeLabelLarge}>VIDEO</Text>
                                      </View>
                                    ) : attachment.fileType.startsWith('audio/') ? (
                                      <View style={styles.audioThumbnailLarge}>
                                        <Text style={styles.thumbnailTextLarge}>🎵</Text>
                                        <Text style={styles.fileTypeLabelLarge}>AUDIO</Text>
                                      </View>
                                    ) : (
                                      <View style={styles.fileThumbnailLarge}>
                                        <Ionicons name="document" size={24} color={theme.colors.textSecondary} />
                                        <Text style={styles.fileTypeLabelLarge}>
                                          {attachment.fileName.split('.').pop()?.toUpperCase() || 'FILE'}
                                        </Text>
                                      </View>
                                    )}
                                  </TouchableOpacity>
                                  <TouchableOpacity 
                                    style={styles.attachmentActionSmall}
                                    onPress={() => {
                                      // Download functionality
                                      if (Platform.OS === 'web') {
                                        const link = document.createElement('a');
                                        link.href = attachment.url;
                                        link.download = attachment.fileName;
                                        link.click();
                                      }
                                    }}
                                  >
                                    <Ionicons name="download-outline" size={12} color={theme.colors.primary} />
                                  </TouchableOpacity>
                                </View>
                              ))}
                            </View>
                          )}
                          
                          {/* Show replies */}
                          {comment.replies && comment.replies.length > 0 && (
                            <View style={styles.repliesList}>
                              {comment.replies.map((reply) => (
                                <View key={reply.id} style={styles.replyItem}>
                                  <View style={styles.replyHeader}>
                                    <Text style={styles.replyAuthor}>{reply.author}</Text>
                                    <Text style={styles.replyDate}>
                                      {new Date(reply.createdAt).toLocaleDateString()}
                                    </Text>
                                  </View>
                                  <Text style={styles.replyContent}>{reply.content}</Text>
                                </View>
                              ))}
                            </View>
                          )}

                          {/* Reply input or button */}
                          {replyState.isReplying && replyState.commentId === comment.id ? (
                            <View style={styles.replyInput}>
                              <TextInput
                                style={styles.replyTextInput}
                                placeholder="Write a reply..."
                                placeholderTextColor={theme.colors.textMuted}
                                value={replyState.replyText}
                                onChangeText={(text) => setReplyState(prev => ({ ...prev, replyText: text }))}
                                multiline
                                numberOfLines={2}
                              />
                              <View style={styles.replyActions}>
                                <TouchableOpacity 
                                  style={styles.replyCancel}
                                  onPress={handleReplyCancel}
                                >
                                  <Text style={styles.replyCancelText}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity 
                                  style={styles.replySubmit}
                                  onPress={() => handleReplySubmit(comment.id)}
                                >
                                  <Text style={styles.replySubmitText}>Reply</Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          ) : (
                            <TouchableOpacity 
                              style={styles.replyButton}
                              onPress={() => handleReplyStart(comment.id)}
                            >
                              <Ionicons name="chatbubble-outline" size={16} color={theme.colors.primary} />
                              <Text style={styles.replyButtonText}>Reply ({comment.replies?.length || 0})</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      ))}
                    </View>
                  )}
                </ScrollView>
                
                <TouchableOpacity 
                  style={styles.addCommentButton}
                  onPress={() => setShowCommentDialog(true)}
                >
                  <LinearGradient
                    colors={theme.colors.gradients.primary}
                    style={styles.addCommentGradient}
                  >
                    <Ionicons name="add" size={20} color={theme.colors.text} />
                    <Text style={styles.addCommentText}>Add Comment</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </GlassCard>
            </View>
          )}
        </View>
          </LinearGradient>
        </div>
        
        {/* Reaction Emoji Picker */}
        <EmojiPicker
          visible={reactionState.showEmojiPicker}
          position={reactionState.position}
          onClose={handleReactionPickerClose}
          onEmojiSelect={(emoji) => reactionState.commentId && handleReactionAdd(reactionState.commentId, emoji)}
        />

        {/* Image Modal */}
        <ImageModal
          visible={imageModal.visible}
          imageUrl={imageModal.imageUrl}
          fileName={imageModal.fileName}
          onClose={() => setImageModal({ visible: false, imageUrl: '', fileName: '' })}
        />

        {/* RGB Color Picker */}
        {showRGBPicker && (
          <RGBColorPicker
            visible={showRGBPicker}
            initialColor={rgbColor}
            onColorChange={handleRGBColorChange}
            onClose={() => setShowRGBPicker(false)}
          />
        )}

        {/* Pantone Reference */}
        {showPantone && (
          <PantoneReference
            visible={showPantone}
            onColorSelect={handlePantoneSelect}
            onClose={() => setShowPantone(false)}
          />
        )}

        {/* AI Image Upscaler Modal */}
        <Modal
          transparent
          visible={upscalerModal.visible}
          animationType="fade"
          onRequestClose={() => setUpscalerModal(prev => ({ ...prev, visible: false }))}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.upscalerModalContainer}>
              <LinearGradient
                colors={['rgba(255, 255, 255, 0.98)', 'rgba(255, 255, 255, 0.95)']}
                style={styles.upscalerModal}
              >
                {/* Header */}
                <View style={styles.upscalerModalHeader}>
                  <View style={styles.upscalerHeaderLeft}>
                    <Ionicons name="expand-outline" size={24} color={theme.colors.primary} />
                    <Text style={styles.upscalerModalTitle}>AI Image Upscaler</Text>
                  </View>
                  <TouchableOpacity 
                    onPress={() => setUpscalerModal(prev => ({ ...prev, visible: false }))}
                    style={styles.upscalerModalClose}
                  >
                    <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                {/* Content */}
                <ScrollView style={styles.upscalerModalContent} showsVerticalScrollIndicator={false}>
                  {/* Scale Selection */}
                  {!upscalerModal.showComparison && (
                    <View style={styles.upscalerScaleSection}>
                      <Text style={styles.upscalerSectionTitle}>Select Upscale Level</Text>
                      <Text style={styles.upscalerSectionSubtitle}>
                        Enhance image quality using AI-powered upscaling
                      </Text>

                      <View style={styles.upscalerScaleButtons}>
                        {(['2x', '4x', '8x'] as const).map((scale) => (
                          <TouchableOpacity
                            key={scale}
                            style={[
                              styles.upscalerScaleButton,
                              upscalerModal.selectedScale === scale && styles.upscalerScaleButtonActive
                            ]}
                            onPress={() => setUpscalerModal(prev => ({ ...prev, selectedScale: scale }))}
                            disabled={upscalerModal.isProcessing}
                          >
                            <LinearGradient
                              colors={upscalerModal.selectedScale === scale 
                                ? [theme.colors.primary, theme.colors.primaryLight]
                                : ['#F3F4F6', '#E5E7EB']}
                              style={styles.upscalerScaleButtonGradient}
                            >
                              <Text style={[
                                styles.upscalerScaleText,
                                upscalerModal.selectedScale === scale && styles.upscalerScaleTextActive
                              ]}>
                                {scale}
                              </Text>
                              <Text style={[
                                styles.upscalerScaleDescription,
                                upscalerModal.selectedScale === scale && styles.upscalerScaleDescriptionActive
                              ]}>
                                {scale === '2x' && 'HD Quality'}
                                {scale === '4x' && '4K Quality'}
                                {scale === '8x' && '8K Quality'}
                              </Text>
                            </LinearGradient>
                          </TouchableOpacity>
                        ))}
                      </View>

                      {/* Image Preview */}
                      {upscalerModal.originalImage && (
                        <View style={styles.upscalerPreview}>
                          <img 
                            src={upscalerModal.originalImage}
                            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            alt="Original"
                          />
                        </View>
                      )}

                      {/* Upscale Button */}
                      <TouchableOpacity
                        style={[
                          styles.upscalerButton,
                          upscalerModal.isProcessing && styles.upscalerButtonDisabled
                        ]}
                        onPress={() => handleAIUpscale(upscalerModal.selectedScale)}
                        disabled={upscalerModal.isProcessing}
                      >
                        <LinearGradient
                          colors={upscalerModal.isProcessing 
                            ? ['#9CA3AF', '#6B7280']
                            : [theme.colors.primary, theme.colors.primaryLight]}
                          style={styles.upscalerButtonGradient}
                        >
                          {upscalerModal.isProcessing ? (
                            <>
                              <ActivityIndicator color="#FFFFFF" size="small" />
                              <Text style={styles.upscalerButtonText}>Processing...</Text>
                            </>
                          ) : (
                            <>
                              <Ionicons name="arrow-up-circle-outline" size={20} color="#FFFFFF" />
                              <Text style={styles.upscalerButtonText}>
                                Upscale to {upscalerModal.selectedScale}
                              </Text>
                            </>
                          )}
                        </LinearGradient>
                      </TouchableOpacity>

                      {/* Info */}
                      <View style={styles.upscalerInfo}>
                        <Ionicons name="information-circle-outline" size={16} color={theme.colors.textSecondary} />
                        <Text style={styles.upscalerInfoText}>
                          Processing takes 2-5 seconds. Enhanced image will be auto-saved.
                        </Text>
                      </View>
                    </View>
                  )}

                  {/* Before/After Comparison */}
                  {upscalerModal.showComparison && upscalerModal.upscaledImage && (
                    <View style={styles.upscalerComparisonSection}>
                      <Text style={styles.upscalerSectionTitle}>Before / After Comparison</Text>
                      
                      {/* Comparison Slider */}
                      <View style={styles.upscalerComparisonContainer}>
                        <View style={styles.upscalerComparisonImages}>
                          {/* Before (Original) */}
                          <img 
                            src={upscalerModal.originalImage}
                            style={{
                              position: 'absolute',
                              width: '100%',
                              height: '100%',
                              objectFit: 'contain',
                              clipPath: `inset(0 ${100 - upscalerModal.comparisonSliderPosition}% 0 0)`
                            }}
                            alt="Original"
                          />
                          {/* After (Upscaled) */}
                          <img 
                            src={upscalerModal.upscaledImage}
                            style={{
                              position: 'absolute',
                              width: '100%',
                              height: '100%',
                              objectFit: 'contain',
                              zIndex: 1,
                              clipPath: `inset(0 0 0 ${upscalerModal.comparisonSliderPosition}%)`
                            }}
                            alt="Upscaled"
                          />
                          
                          {/* Slider Handle */}
                          <View 
                            style={[
                              styles.upscalerSliderHandle,
                              { left: `${upscalerModal.comparisonSliderPosition}%` }
                            ]}
                          >
                            <View style={styles.upscalerSliderLine} />
                            <View style={styles.upscalerSliderCircle}>
                              <Ionicons name="swap-horizontal" size={20} color="#FFFFFF" />
                            </View>
                          </View>
                        </View>

                        {/* Slider Control */}
                        <View style={styles.upscalerSliderControl}>
                          <Text style={styles.upscalerSliderLabel}>Original</Text>
                          <div
                            style={{
                              position: 'relative',
                              flex: 1,
                              height: 40,
                              backgroundColor: '#E5E7EB',
                              borderRadius: 20,
                              cursor: 'pointer',
                              margin: '0 16px',
                            }}
                            onClick={(e: any) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              const x = e.clientX - rect.left;
                              const newPosition = Math.max(0, Math.min(100, (x / rect.width) * 100));
                              setUpscalerModal(prev => ({
                                ...prev,
                                comparisonSliderPosition: newPosition,
                              }));
                            }}
                          >
                            <View style={[styles.upscalerSliderFill, { width: `${upscalerModal.comparisonSliderPosition}%` }]} />
                            <View style={[styles.upscalerSliderThumb, { left: `${upscalerModal.comparisonSliderPosition}%` }]}>
                              <View style={styles.upscalerSliderThumbInner} />
                            </View>
                          </div>
                          <Text style={styles.upscalerSliderLabel}>Upscaled</Text>
                        </View>
                      </View>

                      {/* Result Info */}
                      {upscalerModal.result && (
                        <View style={styles.upscalerResultInfo}>
                          <View style={styles.upscalerResultRow}>
                            <Ionicons name="resize-outline" size={16} color={theme.colors.textSecondary} />
                            <Text style={styles.upscalerResultText}>
                              {upscalerModal.result.originalDimensions.width} × {upscalerModal.result.originalDimensions.height} 
                              {' → '}
                              {upscalerModal.result.upscaledDimensions.width} × {upscalerModal.result.upscaledDimensions.height} px
                            </Text>
                          </View>
                          <View style={styles.upscalerResultRow}>
                            <Ionicons name="time-outline" size={16} color={theme.colors.textSecondary} />
                            <Text style={styles.upscalerResultText}>
                              {(upscalerModal.result.processingTime / 1000).toFixed(1)}s processing time
                            </Text>
                          </View>
                          <View style={styles.upscalerResultRow}>
                            <Ionicons name="checkmark-circle-outline" size={16} color={theme.colors.success} />
                            <Text style={[styles.upscalerResultText, { color: theme.colors.success }]}>
                              Saved to Supabase
                            </Text>
                          </View>
                        </View>
                      )}

                      {/* Actions */}
                      <View style={styles.upscalerActions}>
                        <TouchableOpacity
                          style={styles.upscalerSecondaryButton}
                          onPress={() => setUpscalerModal(prev => ({
                            ...prev,
                            showComparison: false,
                            upscaledImage: null,
                            result: null,
                          }))}
                        >
                          <Ionicons name="arrow-back-outline" size={20} color={theme.colors.primary} />
                          <Text style={styles.upscalerSecondaryButtonText}>Upscale Again</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.upscalerPrimaryButton}
                          onPress={() => setUpscalerModal(prev => ({ ...prev, visible: false }))}
                        >
                          <LinearGradient
                            colors={[theme.colors.success, '#10B981']}
                            style={styles.upscalerButtonGradient}
                          >
                            <Ionicons name="checkmark-outline" size={20} color="#FFFFFF" />
                            <Text style={styles.upscalerButtonText}>Done</Text>
                          </LinearGradient>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </ScrollView>
              </LinearGradient>
            </View>
          </View>
        </Modal>

        {/* Input Reference Viewer - Draggable & Resizable */}
        {inputReferenceViewer.visible && inputReferenceViewer.images.length > 0 && (
          <div
            style={{
              position: 'fixed',
              top: `${inputReferenceViewer.position.y}px`,
              left: `${inputReferenceViewer.position.x}px`,
              width: `${inputReferenceViewer.size.width}px`,
              height: `${inputReferenceViewer.size.height}px`,
              backgroundColor: 'rgba(26, 26, 46, 0.98)',
              borderRadius: '12px',
              padding: '12px',
              boxShadow: '0 20px 60px rgba(0,0,0,0.8)',
              zIndex: 1000,
              display: 'flex',
              flexDirection: 'column',
              resize: 'both',
              overflow: 'hidden',
              border: '1px solid rgba(255,255,255,0.1)',
            }}
            onMouseDown={(e: any) => {
              if (e.target.tagName === 'IMG' || e.target.closest('.controls')) return;
              
              const startX = e.clientX - inputReferenceViewer.position.x;
              const startY = e.clientY - inputReferenceViewer.position.y;
              
              const handleMouseMove = (moveE: MouseEvent) => {
                setInputReferenceViewer(prev => ({
                  ...prev,
                  position: {
                    x: moveE.clientX - startX,
                    y: moveE.clientY - startY,
                  }
                }));
              };
              
              const handleMouseUp = () => {
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
              };
              
              document.addEventListener('mousemove', handleMouseMove);
              document.addEventListener('mouseup', handleMouseUp);
            }}
          >
            {/* Header with controls */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>
                📷 Input References ({inputReferenceViewer.currentImageIndex + 1}/{inputReferenceViewer.images.length})
              </Text>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <TouchableOpacity onPress={() => setInputReferenceViewer(prev => ({ ...prev, zoom: Math.max(0.5, prev.zoom - 0.5) }))}>
                  <Ionicons name="remove-circle-outline" size={18} color="#FFFFFF" />
                </TouchableOpacity>
                <Text style={{ color: '#FFFFFF', fontSize: 11, minWidth: 40, textAlign: 'center' }}>
                  {Math.round(inputReferenceViewer.zoom * 100)}%
                </Text>
                <TouchableOpacity onPress={() => setInputReferenceViewer(prev => ({ ...prev, zoom: Math.min(5, prev.zoom + 0.5) }))}>
                  <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setInputReferenceViewer(prev => ({ ...prev, zoom: 1 }))}>
                  <Ionicons name="contract-outline" size={18} color="#FFFFFF" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setInputReferenceViewer(prev => ({ ...prev, visible: false, zoom: 1 }))}>
                  <Ionicons name="close-circle" size={22} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </View>
            
            {/* Image viewer with pan */}
            <div 
              style={{ 
                overflow: 'auto', 
                flex: 1,
                cursor: inputReferenceViewer.zoom > 1 ? 'grab' : 'default',
                backgroundColor: 'rgba(0,0,0,0.3)',
                borderRadius: '8px',
              }}
              onMouseDown={(e: any) => {
                if (inputReferenceViewer.zoom <= 1) return;
                e.stopPropagation();
                
                const container = e.currentTarget;
                const startScrollLeft = container.scrollLeft;
                const startScrollTop = container.scrollTop;
                const startX = e.clientX;
                const startY = e.clientY;
                
                container.style.cursor = 'grabbing';
                
                const handleMouseMove = (moveE: MouseEvent) => {
                  const dx = moveE.clientX - startX;
                  const dy = moveE.clientY - startY;
                  container.scrollLeft = startScrollLeft - dx;
                  container.scrollTop = startScrollTop - dy;
                };
                
                const handleMouseUp = () => {
                  container.style.cursor = 'grab';
                  document.removeEventListener('mousemove', handleMouseMove);
                  document.removeEventListener('mouseup', handleMouseUp);
                };
                
                document.addEventListener('mousemove', handleMouseMove);
                document.addEventListener('mouseup', handleMouseUp);
              }}
            >
              <img
                src={inputReferenceViewer.images[inputReferenceViewer.currentImageIndex]?.file_url}
                style={{
                  width: `${inputReferenceViewer.zoom * 100}%`,
                  height: 'auto',
                  borderRadius: '8px',
                  display: 'block',
                  pointerEvents: 'none',
                }}
                alt="Input reference"
              />
            </div>
            
            {/* Navigation arrows if multiple images */}
            {inputReferenceViewer.images.length > 1 && (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, gap: 8 }}>
                <TouchableOpacity 
                  style={{ flex: 1, padding: 6, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 6, alignItems: 'center' }}
                  onPress={() => setInputReferenceViewer(prev => ({ 
                    ...prev, 
                    currentImageIndex: Math.max(0, prev.currentImageIndex - 1),
                    zoom: 1,
                  }))}
                  disabled={inputReferenceViewer.currentImageIndex === 0}
                >
                  <Ionicons name="arrow-back" size={16} color={inputReferenceViewer.currentImageIndex === 0 ? '#666' : '#FFFFFF'} />
                </TouchableOpacity>
                <TouchableOpacity 
                  style={{ flex: 1, padding: 6, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 6, alignItems: 'center' }}
                  onPress={() => setInputReferenceViewer(prev => ({ 
                    ...prev, 
                    currentImageIndex: Math.min(prev.images.length - 1, prev.currentImageIndex + 1),
                    zoom: 1,
                  }))}
                  disabled={inputReferenceViewer.currentImageIndex === inputReferenceViewer.images.length - 1}
                >
                  <Ionicons name="arrow-forward" size={16} color={inputReferenceViewer.currentImageIndex === inputReferenceViewer.images.length - 1 ? '#666' : '#FFFFFF'} />
                </TouchableOpacity>
              </View>
            )}
            
            <Text style={{ fontSize: 9, color: 'rgba(255,255,255,0.5)', textAlign: 'center', marginTop: 6 }}>
              Drag header to move • Resize corner • +/- zoom • Drag image to pan
            </Text>
          </div>
        )}

        {/* Comment Dialog */}
        <CommentDialog
          visible={showCommentDialog}
          position={{ x: 0, y: 0 }}
          onClose={() => setShowCommentDialog(false)}
          onSave={(comment) => {
            handleCommentAdd(comment);
            setShowCommentDialog(false);
          }}
          authorName={currentUserName}
        />

        {/* AI Analysis Panel */}
        <AIAnalysisPanel
          visible={aiAnalysisPanel.visible}
          analysisType={aiAnalysisPanel.analysisType}
          imageUrl={currentVersion.imageUrl}
          onClose={() => setAiAnalysisPanel({ visible: false, analysisType: 'detect' })}
          onAnnotationAdd={handleAnnotationAdd}
          aiService={aiService}
          onConfigureAI={() => setAiConfigModal(true)}
        />

        {/* AI Configuration Modal */}
        <AIConfigModal
          visible={aiConfigModal}
          onClose={() => setAiConfigModal(false)}
          onSave={handleAIConfigSave}
        />

        {/* Lightning Tools Beautiful Modal */}
        <Modal
          transparent
          visible={lightingModal.visible}
          animationType="fade"
          onRequestClose={() => setLightingModal(prev => ({ ...prev, visible: false }))}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.lightingModalContainer}>
              <LinearGradient
                colors={['rgba(255, 255, 255, 0.95)', 'rgba(255, 255, 255, 0.85)']}
                style={styles.lightingModal}
              >
                {/* Header */}
                <View style={styles.lightingModalHeader}>
                  <Text style={styles.lightingModalTitle}>{lightingModal.title}</Text>
                  <TouchableOpacity 
                    onPress={() => setLightingModal(prev => ({ ...prev, visible: false }))}
                    style={styles.lightingModalClose}
                  >
                    <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                  {/* Dynamic Content Based on Type */}
                  <View style={styles.lightingModalContent}>
                    {lightingModal.type === 'time' && (
                      <View style={styles.timeButtonContainer}>
                        <View style={styles.timeButtonGrid}>
                          {[
                            { label: '🌙 Night', value: 'night' },
                            { label: '🌌 Blue Hour', value: 'blue-hour' },
                            { label: '🌅 Morning', value: 'morning' },
                            { label: '☀️ Noon', value: 'noon' },
                            { label: '🌇 Golden Hour', value: 'golden-hour' },
                            { label: '🌆 Evening', value: 'evening' }
                          ].map((option) => (
                            <TouchableOpacity
                              key={option.value}
                              style={styles.timeButton}
                              onPress={() => {
                                setLightingModal(prev => ({ ...prev, visible: false }));
                                const stopProgress = showProgress(`Changing time to ${option.value}...`);
                                applyTimeChange(option.value as any, stopProgress);
                              }}
                              activeOpacity={0.8}
                            >
                              <LinearGradient
                                colors={[theme.colors.primary, theme.colors.primaryLight]}
                                style={styles.timeButtonGradient}
                              >
                                <Text style={styles.timeButtonText}>{option.label}</Text>
                              </LinearGradient>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    )}

                  {lightingModal.type === 'lighting' && (
                    <View style={styles.lightingButtonContainer}>
                      <Text style={styles.lightingGroupLabel}>💡 Light Intensity</Text>
                      <View style={styles.lightingButtonRow}>
                        {[
                          { label: '🌑 Dim', intensity: 0.2, type: 'dramatic-shadows' },
                          { label: '🔅 Low', intensity: 0.4, type: 'soft-diffused' },
                          { label: '💡 Medium', intensity: 0.6, type: 'warm-lamps' },
                          { label: '☀️ Bright', intensity: 0.8, type: 'ambient-glow' }
                        ].map((option) => (
                          <TouchableOpacity
                            key={option.label}
                            style={styles.lightingButton}
                            onPress={() => {
                              setLightingModal(prev => ({ ...prev, visible: false }));
                              const stopProgress = showProgress(`Adding ${option.type}...`);
                              applyArtificialLighting(option.type as any, stopProgress);
                            }}
                            activeOpacity={0.8}
                          >
                            <LinearGradient
                              colors={[theme.colors.primary, theme.colors.primaryLight]}
                              style={styles.lightingButtonGradient}
                            >
                              <Text style={styles.lightingButtonText}>{option.label}</Text>
                            </LinearGradient>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}

                  {lightingModal.type === 'mood' && (
                    <View style={styles.lightingButtonContainer}>
                      <Text style={styles.lightingGroupLabel}>🎭 Mood & Brightness</Text>
                      <View style={styles.lightingButtonRow}>
                        {[
                          { label: '🌑 Darker', mood: 'darker' },
                          { label: '😔 Sombre', mood: 'sombre' },
                          { label: '😌 Peaceful', mood: 'peaceful' },
                          { label: '😊 Brighter', mood: 'brighter' },
                          { label: '😄 Cheerful', mood: 'cheerful' }
                        ].map((option) => (
                          <TouchableOpacity
                            key={option.label}
                            style={styles.lightingButton}
                            onPress={() => {
                              setLightingModal(prev => ({ ...prev, visible: false }));
                              const stopProgress = showProgress(`Adjusting mood to ${option.mood}...`);
                              applyMoodAdjustment(option.mood as any, stopProgress);
                            }}
                            activeOpacity={0.8}
                          >
                            <LinearGradient
                              colors={[theme.colors.primary, theme.colors.primaryLight]}
                              style={styles.lightingButtonGradient}
                            >
                              <Text style={styles.lightingButtonText}>{option.label}</Text>
                            </LinearGradient>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}

                  {lightingModal.type === 'saturation' && (
                    <View style={styles.lightingButtonContainer}>
                      <Text style={styles.lightingGroupLabel}>🌈 Color Saturation</Text>
                      <View style={styles.lightingButtonRow}>
                        {[
                          { label: '🌫️ Muted', level: 'desaturated' },
                          { label: '🎨 Natural', level: 'natural' },
                          { label: '✨ Enhanced', level: 'enhanced' },
                          { label: '🎯 Vibrant', level: 'vibrant' },
                          { label: '🌈 Hyper', level: 'hyper-saturated' }
                        ].map((option) => (
                          <TouchableOpacity
                            key={option.label}
                            style={styles.lightingButton}
                            onPress={() => {
                              setLightingModal(prev => ({ ...prev, visible: false }));
                              const stopProgress = showProgress(`Adjusting saturation to ${option.level}...`);
                              applySaturationAdjustment(option.level as any, stopProgress);
                            }}
                            activeOpacity={0.8}
                          >
                            <LinearGradient
                              colors={[theme.colors.primary, theme.colors.primaryLight]}
                              style={styles.lightingButtonGradient}
                            >
                              <Text style={styles.lightingButtonText}>{option.label}</Text>
                            </LinearGradient>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}
                </View>

                {/* Cancel Button Only */}
                <View style={styles.lightingModalActions}>
                  <TouchableOpacity 
                    style={styles.lightingModalCancel}
                    onPress={() => setLightingModal(prev => ({ ...prev, visible: false }))}
                  >
                    <Text style={styles.lightingModalCancelText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </LinearGradient>
            </View>
          </View>
        </Modal>

        <ChatGPTVisualGenerator
          visible={chatGPTGeneratorVisible}
          onClose={() => setChatGPTGeneratorVisible(false)}
          onImageGenerated={handleChatGPTImageGenerated}
          apiKey={process.env.EXPO_PUBLIC_GOOGLE_CLOUD_API_KEY}
        />

        {/* Progress Modal */}
        {processingState.visible && (
          <Modal
            transparent
            visible={processingState.visible}
            animationType="fade"
          >
            <View style={styles.modalOverlay}>
              <View style={styles.progressModalContainer}>
                <LinearGradient
                  colors={['rgba(255, 255, 255, 0.95)', 'rgba(255, 255, 255, 0.85)']}
                  style={styles.progressModal}
                >
                  <Text style={styles.progressTitle}>{processingState.title}</Text>
                  
                  {/* Progress Bar */}
                  <View style={styles.progressBarContainer}>
                    <View style={styles.progressBarTrack}>
                      <LinearGradient
                        colors={[theme.colors.primary, theme.colors.primaryLight]}
                        style={[styles.progressBarFill, { width: `${processingState.progress}%` }]}
                      />
                    </View>
                    <Text style={styles.progressText}>{Math.round(processingState.progress)}%</Text>
                  </View>
                  
                  {/* Loading Animation */}
                  <View style={styles.loadingDots}>
                    <View style={[styles.dot, styles.dot1]} />
                    <View style={[styles.dot, styles.dot2]} />
                    <View style={[styles.dot, styles.dot3]} />
                  </View>
                </LinearGradient>
              </View>
            </View>
          </Modal>
        )}

        {/* Notification Toast */}
        {notification.visible && (
          <View style={styles.notificationContainer}>
            <LinearGradient
              colors={
                notification.type === 'success' ? ['#10b981', '#059669'] :
                notification.type === 'error' ? ['#ef4444', '#dc2626'] :
                ['#3b82f6', '#2563eb']
              }
              style={styles.notification}
            >
              <Ionicons
                name={
                  notification.type === 'success' ? 'checkmark-circle' :
                  notification.type === 'error' ? 'close-circle' :
                  'information-circle'
                }
                size={24}
                color="white"
              />
              <Text style={styles.notificationText}>{notification.message}</Text>
            </LinearGradient>
          </View>
        )}

        {/* Selection Dialog */}
            <SelectionDialog
              visible={selectionDialog.visible}
              position={selectionDialog.position}
              selectionType={selectionDialog.selectionType}
              selectionData={selectionDialog.selectionData}
              onClose={() => setSelectionDialog({ visible: false, position: { x: 0, y: 0 }, selectionType: 'delete' })}
              onDelete={handleDeleteSelection}
              onAdd={handleAddSelection}
              onModify={handleModifySelection}
            />
      </div>
    );
  }

  // Mobile fallback
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      <LinearGradient colors={['#0f0f23', '#1a1a2e']} style={styles.background}>
        <Text style={{ color: 'white', padding: 20 }}>Mobile version - use web for full features</Text>
      </LinearGradient>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    // Force native browser scrolling on web
    ...(Platform.OS === 'web' ? { overflow: 'auto' as any, height: '100vh' as any } : {}),
  },
  scrollContent: {
    minHeight: '100%',
    // Ensure there is always scrollable space at the bottom on web
    paddingBottom: Platform.OS === 'web' ? 800 : 200,
  },
  background: {
    minHeight: '100%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    marginRight: theme.spacing.md,
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.glass,
  },
  headerTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
  },
  headerSubtitle: {
    ...theme.typography.bodySmall,
    color: theme.colors.textSecondary,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sidebarToggle: {
    marginLeft: theme.spacing.sm,
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.glass,
  },
  compactExportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.primary + '20',
    borderWidth: 1,
    borderColor: theme.colors.primary + '40',
    marginRight: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  compactShareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.warning + '20',
    borderWidth: 1,
    borderColor: theme.colors.warning + '40',
    marginRight: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  compactApproveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.success + '20',
    borderWidth: 1,
    borderColor: theme.colors.success + '40',
    marginRight: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  compactRejectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.error + '20',
    borderWidth: 1,
    borderColor: theme.colors.error + '40',
    marginRight: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  compactButtonText: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 12,
  },
  versionBar: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  versionBarCard: {
    padding: theme.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
  versionBarTitle: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginRight: theme.spacing.md,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
  },
  versionScroll: {
    flex: 1,
  },
  compactVersions: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  compactVersion: {
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.glass,
    borderWidth: 2,
    borderColor: 'transparent',
    minWidth: 60,
  },
  compactVersionActive: {
    backgroundColor: theme.colors.primary + '20',
    borderColor: theme.colors.primary,
  },
  compactVersionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  compactVersionNumber: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 14,
  },
  compactVersionStatus: {
    width: 8,
    height: 8,
    borderRadius: theme.borderRadius.full,
  },
  compactVersionLabel: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    fontSize: 10,
    marginTop: 2,
  },
  // Compact Vertical Versions (for left sidebar)
  compactVersionVertical: {
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xs,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: 'transparent',
    marginBottom: theme.spacing.xs,
  },
  compactVersionVerticalActive: {
    backgroundColor: theme.colors.primary + '20',
    borderColor: theme.colors.primary,
  },
  compactVersionVerticalContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    marginBottom: 2,
  },
  compactVersionVerticalNumber: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 12,
  },
  compactVersionVerticalStatus: {
    width: 6,
    height: 6,
    borderRadius: theme.borderRadius.full,
  },
  compactVersionVerticalDate: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    fontSize: 9,
    textAlign: 'center',
  },
  compactVersionVerticalAuthor: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontSize: 8,
    textAlign: 'center',
    marginTop: 1,
  },
  // Compact Toolbar
  compactToolbar: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  compactToolbarCard: {
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  compactToolButton: {
    width: 36,
    height: 36,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactToolButtonActive: {
    backgroundColor: theme.colors.primary + '20',
    borderColor: theme.colors.primary,
  },
  toolSeparator: {
    width: 1,
    height: 24,
    backgroundColor: theme.colors.glassBorder,
    marginHorizontal: theme.spacing.xs,
  },
  compactControlGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  compactSizeButton: {
    width: 28,
    height: 28,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactSizeButtonActive: {
    backgroundColor: theme.colors.primary + '20',
    borderColor: theme.colors.primary,
  },
  compactSizeDot: {
    borderRadius: theme.borderRadius.full,
  },
  compactColorButton: {
    width: 24,
    height: 24,
    borderRadius: theme.borderRadius.sm,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  compactColorButtonActive: {
    borderColor: theme.colors.text,
  },
  compactOpacityButton: {
    width: 24,
    height: 24,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactOpacityButtonActive: {
    backgroundColor: theme.colors.primary + '20',
    borderColor: theme.colors.primary,
  },
  compactOpacityDot: {
    width: 12,
    height: 12,
    borderRadius: theme.borderRadius.full,
  },
  // Top Versions Bar - Minimal
  topVersionsBar: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  topVersionsCard: {
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
  },
  topVersionsTitle: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    marginRight: theme.spacing.sm,
    fontSize: 10,
    fontWeight: '500',
    minWidth: 50,
  },
  topVersionsScroll: {
    flex: 1,
  },
  allVersionsContainer: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
  },
  topVersion: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: 'transparent',
    minWidth: 60,
  },
  topVersionActive: {
    backgroundColor: theme.colors.primary + '15',
    borderColor: theme.colors.primary,
  },
  topVersionImageContainer: {
    position: 'relative',
    marginRight: theme.spacing.xs,
  },
  topVersionImage: {
    width: 24,
    height: 24,
    borderRadius: theme.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topVersionPlaceholder: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontWeight: '600',
    fontSize: 10,
  },
  topVersionStatus: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 8,
    height: 8,
    borderRadius: theme.borderRadius.full,
  },
  topVersionStatusText: {
    display: 'none', // Hide text, just show color dot
  },
  topVersionLabel: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 11,
  },
  topVersionAuthor: {
    display: 'none', // Hide to save space
  },
  topVersionDate: {
    display: 'none', // Hide to save space
  },
  // Canvas Versions Bar - Compact height
  canvasVersionsBarAligned: {
    paddingHorizontal: 0, // No horizontal padding to use full width
    paddingVertical: theme.spacing.xs, // Much smaller padding
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
    width: '100%', // Full canvas width
  },
  canvasVersionsCard: {
    paddingVertical: theme.spacing.xs, // Smaller vertical padding
    paddingHorizontal: theme.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start', // Align to left instead of center
    width: '100%',
    flex: 1, // Take full available width
  },
  canvasVersionsTitle: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    marginRight: theme.spacing.sm,
    fontSize: 11,
    fontWeight: '500',
    minWidth: 60,
  },
  canvasVersionsScroll: {
    flex: 1,
  },
  canvasVersionsContainer: {
    flexDirection: 'row',
    gap: 4,
    alignItems: 'center',
  },
  canvasVersion: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: 'transparent',
    minWidth: 70,
    height: 36,
  },
  canvasVersionActive: {
    backgroundColor: theme.colors.primary + '15',
    borderColor: theme.colors.primary,
  },
  canvasVersionImageContainer: {
    position: 'relative',
    marginRight: theme.spacing.xs,
  },
  canvasVersionImage: {
    width: 24,
    height: 24,
    borderRadius: theme.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvasVersionPlaceholder: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontWeight: '600',
    fontSize: 10,
  },
  canvasVersionStatus: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 8,
    height: 8,
    borderRadius: theme.borderRadius.full,
  },
  canvasVersionLabel: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 11,
  },
  mainContent: {
    flexDirection: 'row',
    minHeight: 800,
    flex: 1, // Allow it to expand
  },
  leftSidebar: {
    width: Platform.OS === 'web' ? 280 : 250,
    padding: theme.spacing.md,
    maxHeight: Platform.OS === 'web' ? '100vh' as any : '100%', // Limit height to viewport
    overflow: 'hidden', // Let ScrollView handle overflow
  },
  rightSidebar: {
    width: Platform.OS === 'web' ? 350 : 300,
    padding: theme.spacing.md,
  },
  sidebarCard: {
    flex: 1,
    padding: theme.spacing.lg,
    maxHeight: '100%', // Ensure scrollable content
  },
  toolsScrollView: {
    flex: 1,
    maxHeight: 600, // Limit height to ensure scrolling
  },
  toolsScrollContent: {
    paddingBottom: theme.spacing.xl, // Extra padding at bottom
  },
  scrollIndicator: {
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    marginVertical: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.glassBorder,
  },
  scrollIndicatorText: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    fontSize: 10,
    marginTop: theme.spacing.xs,
    textAlign: 'center',
  },
  sidebarTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
    marginBottom: theme.spacing.lg,
  },
  centerContent: {
    flex: 1,
    padding: 0, // Remove padding so version bar can be full width
  },
  centerContentFullWidth: {
    // When both sidebars are collapsed, take full width
    marginLeft: 0,
    marginRight: 0,
    width: '100%',
  },
  centerContentExpandLeft: {
    // When left sidebar is collapsed, expand to the left
    marginLeft: 0,
  },
  centerContentExpandRight: {
    // When right sidebar is collapsed, expand to the right
    marginRight: 0,
  },
  toolbar: {
    marginBottom: theme.spacing.md,
  },
  toolbarCard: {
    padding: theme.spacing.md,
  },
  toolGroup: {
    marginBottom: theme.spacing.lg,
  },
  toolRow: {
    flexDirection: 'row',
    marginBottom: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  toolGroupCompact: {
    flex: 1,
    minWidth: 0,
  },
  toolGroupTight: {
    marginBottom: theme.spacing.sm, // Tight spacing
  },
  toolColumn: {
    marginBottom: theme.spacing.lg,
  },
  toolGroupLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  toolButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  toolControls: {
    marginTop: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.glassBorder,
  },
  controlGroup: {
    marginBottom: theme.spacing.sm,
  },
  controlLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xs,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sizeButtons: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  sizeButton: {
    width: 24,
    height: 24,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  sizeButtonActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary + '20',
  },
  sizeDot: {
    borderRadius: theme.borderRadius.full,
  },
  opacityButtons: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  opacityButton: {
    alignItems: 'center',
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.glass,
    borderWidth: 2,
    borderColor: 'transparent',
    minWidth: 40,
  },
  opacityButtonActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary + '20',
  },
  opacityDot: {
    width: 12,
    height: 12,
    borderRadius: theme.borderRadius.full,
    marginBottom: 2,
  },
  opacityText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontSize: 9,
    fontWeight: '600',
  },
  toolButton: {
    width: 48,
    height: 48,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  toolButtonActive: {
    backgroundColor: theme.colors.primary,
  },
  uploadButton: {
    backgroundColor: theme.colors.success,
  },
  generateButton: {
    backgroundColor: theme.colors.primary,
  },
  colorButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  colorButton: {
    width: 30,
    height: 30,
    borderRadius: theme.borderRadius.full,
    marginRight: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorButtonActive: {
    borderColor: theme.colors.text,
  },
  rgbPickerButton: {
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rgbText: {
    color: theme.colors.background,
    fontSize: 8,
    fontWeight: '600',
  },
  pantoneButton: {
    backgroundColor: theme.colors.primaryDark,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pantoneText: {
    color: theme.colors.background,
    fontSize: 7,
    fontWeight: '600',
  },
  patternButtons: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  patternButton: {
    width: 32,
    height: 32,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  patternButtonActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary + '20',
  },
  canvasContainer: {
    flex: 1,
    borderRadius: theme.borderRadius.lg,
    // Do not clip to allow scroll gestures to bubble
    overflow: 'visible',
    backgroundColor: theme.colors.background, // Match page background
    margin: theme.spacing.md, // Add margin back for canvas only
    minWidth: 0, // Allow it to shrink and expand properly
  },
  actionButtons: {
    flexDirection: 'row',
    marginTop: theme.spacing.md,
    gap: theme.spacing.md,
  },
  approveButton: {
    flex: 1,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
  },
  rejectButton: {
    flex: 1,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
  },
  actionButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
  },
  actionButtonText: {
    ...theme.typography.button,
    color: theme.colors.text,
    marginLeft: theme.spacing.sm,
  },
  versionThumbnail: {
    marginBottom: theme.spacing.lg,
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  versionThumbnailActive: {
    backgroundColor: theme.colors.glass,
    borderColor: theme.colors.primary,
  },
  versionImageContainer: {
    position: 'relative',
    marginBottom: theme.spacing.sm,
  },
  versionImage: {
    width: '100%',
    height: 80,
    borderRadius: theme.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  versionPlaceholder: {
    ...theme.typography.h3,
    color: theme.colors.textSecondary,
  },
  versionStatus: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 20,
    height: 20,
    borderRadius: theme.borderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  versionStatusText: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 10,
  },
  versionLabel: {
    ...theme.typography.bodySmall,
    color: theme.colors.text,
    fontWeight: '600',
  },
  versionAuthor: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  versionDate: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
  },
  commentsContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.xl,
  },
  emptyComments: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    marginBottom: theme.spacing.sm,
  },
  emptyCommentsSubtitle: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    textAlign: 'center',
  },
  addCommentButton: {
    marginTop: theme.spacing.lg,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
  },
  addCommentGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
  },
  addCommentText: {
    ...theme.typography.button,
    color: theme.colors.text,
    marginLeft: theme.spacing.sm,
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    ...theme.typography.h2,
    color: theme.colors.error,
  },
  commentsScrollView: {
    flex: 1,
    maxHeight: 400,
  },
  commentsList: {
    paddingVertical: theme.spacing.sm,
  },
  commentItem: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
    gap: theme.spacing.sm,
  },
  commentTypeBadge: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.sm,
  },
  commentTypeText: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.text,
  },
  commentAuthor: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
  },
  commentDate: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    marginLeft: 'auto',
  },
  commentContent: {
    ...theme.typography.body,
    color: theme.colors.text,
    marginBottom: theme.spacing.sm,
  },
  attachmentsList: {
    marginTop: theme.spacing.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  attachmentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.sm,
    padding: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  attachmentThumbnail: {
    width: 48,
    height: 48,
    borderRadius: theme.borderRadius.sm,
    marginRight: theme.spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  imageThumbnail: {
    backgroundColor: theme.colors.success + '20',
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pdfThumbnail: {
    backgroundColor: theme.colors.error + '20',
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoThumbnail: {
    backgroundColor: theme.colors.primary + '20',
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioThumbnail: {
    backgroundColor: theme.colors.warning + '20',
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileThumbnail: {
    backgroundColor: theme.colors.glass,
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailText: {
    fontSize: 18,
    marginBottom: 2,
  },
  fileTypeLabel: {
    fontSize: 8,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
  // Large attachment preview styles
  attachmentPreview: {
    position: 'relative',
    marginBottom: theme.spacing.xs,
  },
  attachmentThumbnailLarge: {
    width: 80,
    height: 80,
    borderRadius: theme.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: theme.colors.glass,
  },
  imageThumbnailLarge: {
    backgroundColor: theme.colors.success + '20',
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pdfThumbnailLarge: {
    backgroundColor: theme.colors.error + '20',
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoThumbnailLarge: {
    backgroundColor: theme.colors.primary + '20',
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioThumbnailLarge: {
    backgroundColor: theme.colors.warning + '20',
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileThumbnailLarge: {
    backgroundColor: theme.colors.glass,
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailTextLarge: {
    fontSize: 24,
    marginBottom: 4,
  },
  fileTypeLabelLarge: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
  attachmentActionSmall: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: theme.colors.background + 'CC',
    borderRadius: 12,
    padding: 4,
  },
  attachmentInfo: {
    flex: 1,
  },
  attachmentName: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
  },
  attachmentSize: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    fontSize: 10,
  },
  attachmentAction: {
    padding: theme.spacing.xs,
  },
  replyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  replyButtonText: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  repliesList: {
    marginLeft: theme.spacing.lg,
    marginTop: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
    borderLeftWidth: 2,
    borderLeftColor: theme.colors.glassBorder,
    paddingLeft: theme.spacing.md,
  },
  replyItem: {
    backgroundColor: theme.colors.surface + '80',
    borderRadius: theme.borderRadius.sm,
    padding: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  replyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.xs,
  },
  replyAuthor: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 11,
  },
  replyDate: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    fontSize: 10,
  },
  replyContent: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontSize: 12,
  },
  replyInput: {
    marginTop: theme.spacing.sm,
  },
  replyTextInput: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.sm,
    padding: theme.spacing.sm,
    color: theme.colors.text,
    fontSize: 12,
    minHeight: 60,
    textAlignVertical: 'top',
    marginBottom: theme.spacing.sm,
  },
  replyActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: theme.spacing.sm,
  },
  replyCancel: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.glass,
  },
  replyCancelText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  replySubmit: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.primary,
  },
  replySubmitText: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
  },
  commentActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
  },
  statusButtons: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  statusButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.sm,
    gap: theme.spacing.xs,
  },
  statusButtonActive: {
    // Active styles handled inline
  },
  statusButtonText: {
    ...theme.typography.caption,
    fontSize: 11,
    fontWeight: '600',
  },
  reactionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.glass,
    gap: theme.spacing.xs,
  },
  reactionButtonText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  reactionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
    marginTop: theme.spacing.sm,
  },
  reactionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    gap: theme.spacing.xs,
  },
  reactionEmoji: {
    fontSize: 14,
  },
  reactionAuthor: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontSize: 10,
  },
  aiSettingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.primary + '20',
    borderWidth: 1,
    borderColor: theme.colors.primary + '40',
    gap: theme.spacing.xs,
  },
  aiSettingsText: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontWeight: '600',
    fontSize: 11,
  },
  
  // Beautiful Lightning Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  // Custom Slider Styles
  customSliderContainer: {
    flex: 1,
    height: 40,
    justifyContent: 'center',
    marginHorizontal: theme.spacing.md,
  },
  sliderTrackTouchable: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
  },
  lightingModalContainer: {
    width: '90%',
    maxWidth: 400,
    maxHeight: '80%',
  },
  lightingModal: {
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.xl,
    ...theme.shadows.lg,
  },
  lightingModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.1)',
  },
  lightingModalTitle: {
    ...theme.typography.h2,
    color: theme.colors.text,
    fontWeight: '700',
  },
  lightingModalClose: {
    padding: theme.spacing.xs,
    borderRadius: theme.borderRadius.md,
  },
  lightingModalContent: {
    marginBottom: theme.spacing.xl,
  },
  lightingModalOptions: {
    gap: theme.spacing.md,
  },
  lightingSliderContainer: {
    gap: theme.spacing.xl,
  },
  sliderGroup: {
    gap: theme.spacing.md,
  },
  sliderLabel: {
    ...theme.typography.h3,
    color: theme.colors.text,
    fontWeight: '600',
    textAlign: 'center',
  },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  customSlider: {
    flex: 1,
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  sliderTrack: {
    width: '100%',
    height: 6,
    backgroundColor: theme.colors.glassBorder,
    borderRadius: 3,
    position: 'relative',
  },
  sliderFill: {
    height: '100%',
    backgroundColor: theme.colors.primary,
    borderRadius: 3,
  },
  sliderThumb: {
    position: 'absolute',
    top: -7,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: theme.colors.primary,
    marginLeft: -10,
    ...theme.shadows.sm,
  },
  sliderValue: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 12,
  },
  sliderMinMax: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontWeight: '500',
    minWidth: 60,
    textAlign: 'center',
  },
  lightingModalActions: {
    gap: theme.spacing.md,
  },
  lightingModalApply: {
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    ...theme.shadows.sm,
  },
  lightingModalApplyGradient: {
    padding: theme.spacing.lg,
    alignItems: 'center',
  },
  lightingModalApplyText: {
    ...theme.typography.button,
    color: theme.colors.text,
    fontWeight: '700',
    fontSize: 16,
  },
  lightingModalOption: {
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    ...theme.shadows.sm,
  },
  lightingModalOptionGradient: {
    padding: theme.spacing.lg,
    alignItems: 'center',
  },
  lightingModalOptionText: {
    ...theme.typography.button,
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 16,
  },
  lightingModalCancel: {
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.2)',
    alignItems: 'center',
  },
  lightingModalCancelText: {
    ...theme.typography.button,
    color: theme.colors.textSecondary,
    fontWeight: '500',
  },
  
  // Progress Modal Styles
  progressModalContainer: {
    width: '80%',
    maxWidth: 350,
  },
  progressModal: {
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.xl,
    alignItems: 'center',
    ...theme.shadows.lg,
  },
  progressTitle: {
    ...theme.typography.h2,
    color: theme.colors.text,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: theme.spacing.lg,
  },
  progressBarContainer: {
    width: '100%',
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
  },
  progressBarTrack: {
    width: '100%',
    height: 8,
    backgroundColor: theme.colors.glassBorder,
    borderRadius: 4,
    marginBottom: theme.spacing.sm,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
    minWidth: 2,
  },
  progressText: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 14,
  },
  loadingDots: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.primary,
  },
  dot1: {
    opacity: 0.4,
  },
  dot2: {
    opacity: 0.7,
  },
  dot3: {
    opacity: 1,
  },
  
  // Notification Styles
  notificationContainer: {
    position: 'absolute',
    top: 60,
    left: theme.spacing.md,
    right: theme.spacing.md,
    zIndex: 9999,
  },
  notification: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    gap: theme.spacing.sm,
    ...theme.shadows.md,
  },
  notificationText: {
    ...theme.typography.body,
    color: 'white',
    fontWeight: '500',
    flex: 1,
  },
  notificationSuccess: {
    // Additional success styles if needed
  },
  notificationError: {
    // Additional error styles if needed
  },
  notificationInfo: {
    // Additional info styles if needed
  },
  
  // Button-based Modal Styles
  timeButtonContainer: {
    marginBottom: theme.spacing.md,
  },
  timeButtonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    justifyContent: 'center',
  },
  timeButton: {
    flexBasis: '30%',
    minWidth: 90,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
    ...theme.shadows.sm,
  },
  timeButtonGradient: {
    padding: theme.spacing.sm,
    alignItems: 'center',
    minHeight: 40,
    justifyContent: 'center',
  },
  timeButtonText: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 12,
    textAlign: 'center',
  },
  
  lightingButtonContainer: {
    marginBottom: theme.spacing.md,
  },
  lightingGroupLabel: {
    ...theme.typography.h3,
    color: theme.colors.text,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: theme.spacing.md,
  },
  lightingButtonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
    justifyContent: 'center',
  },
  lightingButton: {
    flexBasis: '18%',
    minWidth: 70,
    borderRadius: theme.borderRadius.sm,
    overflow: 'hidden',
    ...theme.shadows.sm,
  },
  lightingButtonGradient: {
    padding: theme.spacing.xs,
    alignItems: 'center',
    minHeight: 36,
    justifyContent: 'center',
  },
  lightingButtonText: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '500',
    fontSize: 11,
    textAlign: 'center',
  },

  // =====================================================
  // CROP TOOL STYLES
  // =====================================================
  
  cropPresets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
    marginBottom: theme.spacing.sm,
  },
  cropPresetButton: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
  },
  cropPresetText: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    fontSize: 12,
  },
  applyCropButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  applyCropText: {
    ...theme.typography.caption,
    color: theme.colors.background,
    fontWeight: '600',
  },

  // =====================================================
  // DIMENSIONS DISPLAY STYLES
  // =====================================================
  
  dimensionsDisplay: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
  },
  dimensionsInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  dimensionsText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontWeight: '600',
    fontSize: 12,
  },
  dimensionsSeparator: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    marginHorizontal: theme.spacing.xs,
  },
  cropDimensions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    backgroundColor: theme.colors.primary + '10',
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
  },

  // =====================================================
  // AI UPSCALER MODAL STYLES
  // =====================================================
  
  upscalerModalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.xl,
  },
  upscalerModal: {
    width: '100%',
    maxWidth: 800,
    maxHeight: '90%',
    borderRadius: theme.borderRadius.xl,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.3,
    shadowRadius: 40,
    elevation: 20,
    overflow: 'hidden',
  },
  upscalerModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  upscalerHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  upscalerModalTitle: {
    ...theme.typography.h2,
    color: theme.colors.text,
    fontWeight: '700',
  },
  upscalerModalClose: {
    padding: theme.spacing.sm,
  },
  upscalerModalContent: {
    flex: 1,
  },
  upscalerScaleSection: {
    padding: theme.spacing.xl,
  },
  upscalerSectionTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.sm,
  },
  upscalerSectionSubtitle: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xl,
  },
  upscalerScaleButtons: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginBottom: theme.spacing.xl,
  },
  upscalerScaleButton: {
    flex: 1,
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
  },
  upscalerScaleButtonActive: {
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  upscalerScaleButtonGradient: {
    padding: theme.spacing.lg,
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  upscalerScaleText: {
    ...theme.typography.h2,
    color: theme.colors.textSecondary,
    fontWeight: '700',
  },
  upscalerScaleTextActive: {
    color: '#FFFFFF',
  },
  upscalerScaleDescription: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    fontWeight: '500',
  },
  upscalerScaleDescriptionActive: {
    color: 'rgba(255, 255, 255, 0.9)',
  },
  upscalerPreview: {
    width: '100%',
    height: 300,
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    marginBottom: theme.spacing.xl,
  },
  upscalerPreviewImage: {
    width: '100%',
    height: '100%',
  },
  upscalerButton: {
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    marginBottom: theme.spacing.md,
  },
  upscalerButtonDisabled: {
    opacity: 0.6,
  },
  upscalerButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    padding: theme.spacing.lg,
  },
  upscalerButtonText: {
    ...theme.typography.button,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  upscalerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    padding: theme.spacing.md,
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
  },
  upscalerInfoText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    flex: 1,
  },
  upscalerComparisonSection: {
    padding: theme.spacing.xl,
  },
  upscalerComparisonContainer: {
    marginBottom: theme.spacing.xl,
  },
  upscalerComparisonImages: {
    position: 'relative',
    width: '100%',
    height: 400,
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    marginBottom: theme.spacing.md,
  },
  upscalerComparisonImage: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  upscalerComparisonImageAfter: {
    zIndex: 1,
  },
  upscalerSliderHandle: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: theme.colors.primary,
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upscalerSliderLine: {
    width: 4,
    height: '100%',
    backgroundColor: theme.colors.primary,
  },
  upscalerSliderCircle: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  upscalerSliderControl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  upscalerSliderLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  upscalerSliderTrack: {
    flex: 1,
    height: 4,
    backgroundColor: theme.colors.glass,
    borderRadius: 2,
    position: 'relative',
  },
  upscalerSliderFill: {
    height: 4,
    backgroundColor: theme.colors.primary,
    borderRadius: 2,
  },
  upscalerSliderThumb: {
    position: 'absolute',
    top: -6,
    width: 16,
    height: 16,
    marginLeft: -8,
  },
  upscalerSliderThumbInner: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: theme.colors.primary,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 3,
  },
  upscalerResultInfo: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.lg,
    marginBottom: theme.spacing.xl,
    gap: theme.spacing.md,
  },
  upscalerResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  upscalerResultText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  upscalerActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  upscalerSecondaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  upscalerSecondaryButtonText: {
    ...theme.typography.button,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  upscalerPrimaryButton: {
    flex: 1,
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
  },
});

export default ReviewScreen;
