# Visual Reviewer Components

This branch contains selected components copied from the Visual_Reviewer project.

## 📦 Copied Components

### 🎨 Canvas Module (Complete)

#### Components:
- **`src/components/CanvasViewer.tsx`** - Main canvas component with drawing, annotations, zoom/pan
- **`src/components/CommentDialog.tsx`** - Dialog for adding comments to annotations
- **`src/components/EmojiPicker.tsx`** - Emoji picker for annotations
- **`src/components/TextInputDialog.tsx`** - Text input for text annotations
- **`src/components/RGBColorPicker.tsx`** - RGB color picker tool
- **`src/components/PantoneReference.tsx`** - Pantone color reference
- **`src/components/ImageModal.tsx`** - Image preview modal

#### Screens:
- **`src/screens/ReviewScreen.tsx`** - Complete review screen with canvas integration

#### Features:
- ✅ Drawing tools (pen, marker, shapes)
- ✅ Annotations (text, emoji, overlay images)
- ✅ Selection tools (delete, add, modify)
- ✅ Zoom and pan
- ✅ Color picking (RGB, Pantone)
- ✅ Comments and reactions
- ✅ AI tools integration
- ✅ Crop tool
- ✅ Distance/ruler measurement
- ✅ Pixel inspector

---

### 📋 Product List & Product Card

#### Screens:
- **`src/screens/ProductManagementScreen.tsx`** - Main product management with categories
- **`src/screens/mobile/MobileProductManagementScreen.tsx`** - Mobile-optimized product list
- **`src/screens/ProductDetailScreen.tsx`** - Detailed product view

#### Components:
- **`src/components/ProductAttachmentForm.tsx`** - Product selection form with settings

#### Features:
- ✅ Product grid/list display
- ✅ Category grouping
- ✅ Search and filtering
- ✅ Bulk selection
- ✅ Product cards with thumbnails
- ✅ Status indicators
- ✅ Product metadata display (SKU, name, category, color)
- ✅ Mobile responsive design

---

### 📁 Bulk Import Functionality

#### Screens:
- **`src/screens/BulkImportScreen.tsx`** - CSV/Excel bulk import with field mapping
- **`src/screens/PDFImportScreen.tsx`** - PDF spec sheet import

#### Features:
- ✅ Drag & drop file upload
- ✅ CSV, TSV, Excel (.xlsx, .xls) support
- ✅ Automatic delimiter detection
- ✅ Smart field mapping suggestions
- ✅ Preview before import
- ✅ Progress tracking
- ✅ Image ZIP upload (multiple images per SKU)
- ✅ PDF parsing with Gemini AI
- ✅ Color and material extraction from PDFs
- ✅ Batch processing

---

### 🔧 Supporting Files

#### Types:
- **`src/types/navigation.ts`** - TypeScript type definitions for navigation, products, annotations

#### Constants:
- **`src/constants/theme.ts`** - Theme configuration (colors, fonts, spacing)

#### Services:
- **`src/services/AIService.ts`** - AI integration service
- **`src/services/AISelectionService.ts`** - AI selection tools
- **`src/services/AILightingService.ts`** - AI lighting adjustment
- **`src/services/SupabaseService.ts`** - Supabase database service
- **`src/services/StorageService.ts`** - File storage service

#### Contexts:
- **`src/contexts/AuthContext.tsx`** - Authentication context

#### UI Components:
- **`src/components/GlassCard.tsx`** - Glassmorphism card component
- **`src/components/ChatGPTVisualGenerator.tsx`** - ChatGPT visual generation
- **`src/components/AIAnalysisPanel.tsx`** - AI analysis panel
- **`src/components/AIConfigModal.tsx`** - AI configuration modal
- **`src/components/SelectionDialog.tsx`** - Selection dialog component

---

## 🚀 Integration Notes

### Dependencies Required:

```json
{
  "react": "^19.x",
  "react-native": "^0.81.x",
  "react-native-web": "^0.21.x",
  "@react-navigation/native": "^7.x",
  "@react-navigation/stack": "^7.x",
  "@supabase/supabase-js": "^2.x",
  "expo": "~54.x",
  "expo-image-picker": "~17.x",
  "expo-file-system": "~19.x",
  "expo-linear-gradient": "~15.x"
}
```

### Environment Variables:

```bash
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
EXPO_PUBLIC_GOOGLE_AI_API_KEY=your_gemini_key
```

---

## 📝 Usage Examples

### Canvas Module:

```tsx
import CanvasViewer from './components/CanvasViewer';
import { CanvasState, Annotation } from './types/navigation';

<CanvasViewer
  imageUrl={imageUrl}
  annotations={annotations}
  canvasState={canvasState}
  onCanvasStateChange={handleCanvasStateChange}
  onAnnotationAdd={handleAnnotationAdd}
/>
```

### Product List:

```tsx
import ProductManagementScreen from './screens/ProductManagementScreen';

<ProductManagementScreen 
  navigation={navigation}
  route={{ params: { projectId: '123' } }}
/>
```

### Bulk Import:

```tsx
import BulkImportScreen from './screens/BulkImportScreen';

<BulkImportScreen
  navigation={navigation}
  route={{ params: { projectId: '123', expectedQty: 100 } }}
/>
```

---

## 🔒 Original Project

These components are copied from **Visual_Reviewer** project.

**Do NOT modify the original Visual_Reviewer project.**

---

## 📅 Branch Info

- **Branch:** `feature/visual-reviewer-components`
- **Created:** November 8, 2025
- **Source:** Visual_Reviewer project

---

## ✅ What's Included

✅ Complete Canvas module with all drawing and annotation tools  
✅ Product list and card display components  
✅ Bulk CSV/Excel import with smart field mapping  
✅ PDF import with AI parsing  
✅ All necessary types, services, and contexts  
✅ Theme configuration  
✅ UI components (GlassCard, modals, dialogs)  

---

## 🎯 Next Steps

1. Install dependencies
2. Configure environment variables
3. Set up Supabase database
4. Test components individually
5. Integrate into main application

---

Last Updated: November 8, 2025

