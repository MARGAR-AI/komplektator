export type RootStackParamList = {
  Home: undefined;
  Review: {
    projectId: string;
    projectName: string;
    imageUrl?: string;
    productContext?: {
      productId: string;
      originalMediaId: string;
      mediaType: string;
      productName: string;
    };
  };
  AIContent: {
    bulkProducts?: Array<{
      id: string;
      sku: string;
      name: string;
      customer_description: string;
      big_category: string;
      sub_category: string;
    }>;
    mode?: 'bulk' | 'single';
    productData?: any;
    inputImages?: string[];
    existingDescription?: string;
    existingTechnicalDescription?: string;
    productSizes?: any[];
  } | undefined;
  ProductManagement: undefined;
  ProductDetail: { 
    productId?: string; 
    mode?: 'create' | 'edit';
    projectId?: string;
  };
  MarketingManagement: undefined;
  BulkAIGeneration: {
    bulkProducts: Array<{
      id: string;
      sku: string;
      name: string;
      customer_description: string;
      big_category: string;
      sub_category: string;
    }>;
  };
  BulkImport: { projectId?: string; expectedQty?: number; onComplete?: () => void } | undefined;
  PDFImport: undefined;
  ValidationViewer: { projectId: string; filterType?: 'all' | 'silo' | 'lifestyle' };
  
  // New Project Management Screens
  Login: undefined;
  PMDashboard: undefined;
  ProjectSetup: { projectId: string };
  ProjectTimeline: { projectId: string };
  AICreatorWorkspace: undefined;
  QualityCheckerWorkspace: undefined;
  ArtisticSupervisorWorkspace: undefined;
  PaymentTracking: undefined;
  Notifications: undefined;
};

export type Client = {
  id: string;
  name: string;
  logo?: string;
  color: string;
  contactEmail: string;
  projects: ReviewProject[];
  createdAt: string;
  isActive: boolean;
};

export type ReviewProject = {
  id: string;
  name: string;
  description: string;
  status: 'pending' | 'in-review' | 'approved' | 'rejected';
  versions: ImageVersion[];
  createdAt: string;
  updatedAt: string;
  assignedTo: string[];
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate?: string;
  clientId: string;
  category: 'branding' | 'web-design' | 'print' | 'photography' | 'ui-ux' | 'marketing';
  budget?: number;
  tags: string[];
};

export type ImageVersion = {
  id: string;
  versionNumber: number;
  imageUrl: string;
  thumbnailUrl: string;
  annotations: Annotation[];
  comments: Comment[];
  status: 'pending' | 'in-review' | 'approved' | 'rejected';
  createdAt: string;
  author: string;
  changes?: string;
  fileSize: number;
  dimensions: {
    width: number;
    height: number;
  };
};

export type Annotation = {
  id: string;
  type: 'pen' | 'eraser' | 'pattern' | 'rectangle' | 'circle' | 'triangle' | 'line' | 'arrow' | 'diamond' | 'star' | 'heart' | 'marker' | 'text' | 'emoji' | 'overlay-image' | 'ruler' | 'distance' | 'pixel-inspector' | 'callout';
  coordinates?: number[]; // Legacy support
  color: string;
  size: number;
  opacity: number;
  data?: any; // For text content, emoji, overlay image data, etc.
  createdAt: string;
  author?: string;
  // New properties for canvas implementation
  path?: { x: number; y: number }[];
  position?: { x: number; y: number };
  bounds?: { x: number; y: number; width: number; height: number };
  text?: string;
  markerNumber?: number;
  // Measurement tool properties
  startPoint?: { x: number; y: number };
  endPoint?: { x: number; y: number };
  distance?: number; // in pixels
  // Callout properties
  calloutText?: string;
  calloutPosition?: { x: number; y: number };
};

export type CommentReaction = {
  id: string;
  emoji: string;
  author: string;
  createdAt: string;
};

export type Comment = {
  id: string;
  type: 'general' | 'annotation' | 'suggestion' | 'issue';
  content: string;
  author: string;
  createdAt: string;
  updatedAt?: string;
  annotationId?: string;
  replies: Comment[];
  attachments: Attachment[];
  position?: {
    x: number;
    y: number;
  };
  resolved?: boolean;
  status?: 'unread' | 'viewed' | 'done';
  reactions?: CommentReaction[];
};

export type Attachment = {
  id: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  url: string;
  thumbnailUrl?: string;
  uploadedAt: string;
};

export type ToolType = 'select' | 'pen' | 'eraser' | 'pattern' | 'rectangle' | 'circle' | 'triangle' | 'line' | 'arrow' | 'diamond' | 'star' | 'heart' | 'marker' | 'text' | 'emoji' | 'overlay-image' | 'ruler' | 'distance' | 'pixel-inspector' | 'callout' | 'ai-detect' | 'ai-suggest' | 'ai-colors' | 'ai-search' | 'ai-object-select' | 'ai-pantone-suggest' | 'ai-time-change' | 'ai-add-lighting' | 'ai-mood-adjust' | 'ai-saturation' | 'ai-upscale' | 'chatgpt-visual' | 'selection-delete' | 'selection-add' | 'selection-modify' | 'crop' | 'input-reference';

export type CanvasState = {
  scale: number;
  translateX: number;
  translateY: number;
  currentTool: ToolType;
  currentColor: string;
  currentSize: number;
  currentOpacity: number;
  isDrawing: boolean;
  currentPath: number[];
};
