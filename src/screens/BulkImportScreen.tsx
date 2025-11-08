import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Platform,
  ActivityIndicator,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { StackNavigationProp } from '@react-navigation/stack';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../types/navigation';
import { GlassCard } from '../components/GlassCard';
import { theme } from '../constants/theme';
import { supabase } from '../../supabase-config';

type Props = {
  navigation: StackNavigationProp<RootStackParamList, 'BulkImport'>;
  route: RouteProp<RootStackParamList, 'BulkImport'>;
};

interface ParsedProduct {
  sku: string;
  name: string;
  customer_description?: string;
  technical_description?: string;
  big_category?: string;
  sub_category?: string;
  color?: string;
  material_composition?: string;
  dimensions?: string;
  website_url?: string;
  comments?: string;
  sale_status?: string;
  price?: number;
  input_photo_urls?: string[];
  [key: string]: any;
}

interface ImportResult {
  success: number;
  failed: number;
  skipped: number;
  errors: Array<{ row: number; error: string; data: any }>;
}

interface FieldMapping {
  csvField: string;
  productField: string;
}

const BulkImportScreen: React.FC<Props> = ({ navigation, route }) => {
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [parsedData, setParsedData] = useState<ParsedProduct[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [fieldMappings, setFieldMappings] = useState<FieldMapping[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [step, setStep] = useState<'upload' | 'map' | 'preview' | 'import' | 'complete'>('upload');
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [mappingSuggestions, setMappingSuggestions] = useState<{field: string; confidence: number; reason: string}[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageZipInputRef = useRef<HTMLInputElement>(null);
  const [uploadedImages, setUploadedImages] = useState<{[sku: string]: File[]}>({});

  // Analyze column data to suggest field mappings
  const analyzeMappingSuggestions = (columnName: string, sampleData: string[]): {field: string; confidence: number; reason: string} | null => {
    const normalized = columnName.toLowerCase().replace(/[\s_*()\-]/g, '');
    const dataStr = sampleData.join(' ').toLowerCase();
    
    // Analyze patterns in the data
    const hasNumbers = /\d/.test(dataStr);
    const hasURL = /https?:\/\//.test(dataStr);
    const hasDimensions = /\d+\s*x\s*\d+|cm|mm|m\b/.test(dataStr);
    const hasColorWords = /white|black|red|blue|green|yellow|brown|grey|gray|bois|naturel|color/i.test(dataStr);
    const avgLength = dataStr.length / Math.max(sampleData.length, 1);
    
    // Check if data looks like numeric codes (SKU/EAN)
    const looksLikeNumericCodes = sampleData.every(s => /^\d+$/.test(s.trim()) && s.trim().length >= 8);
    
    // PRIORITY 1: Website URL Detection (very high confidence) - check data first
    if (hasURL) {
      return { field: 'website_url', confidence: 98, reason: 'URLs detected in data' };
    }
    if (normalized.includes('lien') || normalized.includes('site') || normalized.includes('url') || normalized.includes('internet')) {
      return { field: 'website_url', confidence: 85, reason: 'Column name suggests website URL' };
    }
    
    // PRIORITY 2: SKU/EAN Detection - DATA CONTENT FIRST, then column name
    if (looksLikeNumericCodes) {
      return { field: 'sku', confidence: 95, reason: 'All values are 8+ digit numeric codes' };
    }
    if ((normalized.includes('sku') || normalized.includes('ean') || normalized.includes('réf')) && hasNumbers && avgLength < 30) {
      return { field: 'sku', confidence: 90, reason: 'Column name + numeric codes detected' };
    }
    
    // PRIORITY 3: Product Name Detection - only if data looks like product names (NOT numeric, medium length)
    if ((normalized.includes('nom') || normalized.includes('name')) && 
        !looksLikeNumericCodes && avgLength > 15 && avgLength < 100) {
      return { field: 'name', confidence: 90, reason: 'Column name + typical product name length' };
    }
    // Less confident if just "produit/product" without "nom/name"
    if ((normalized.includes('produit') || normalized.includes('product')) && 
        !looksLikeNumericCodes && !hasURL && avgLength > 15 && avgLength < 100) {
      return { field: 'name', confidence: 70, reason: 'Column suggests product info, data looks like names' };
    }
    
    // Main Category Detection - broad categories only
    if ((normalized.includes('catégorie') || normalized.includes('category')) && 
        !normalized.includes('sous') && !normalized.includes('type')) {
      return { field: 'big_category', confidence: 85, reason: 'Column name suggests main category' };
    }
    
    // Sub-category / Type de produit Detection - specific product types
    if (normalized.includes('sous') || normalized.includes('sub') ||
        normalized.includes('typedeproduit') || normalized.includes('type de produit') ||
        normalized.includes('producttype') || normalized.includes('typeproduct')) {
      return { field: 'sub_category', confidence: 85, reason: 'Column name suggests sub-category or product type' };
    }
    
    // Dimensions Detection
    if (hasDimensions || normalized.includes('dimension') || normalized.includes('size') || normalized.includes('taille')) {
      return { field: 'dimensions', confidence: 80, reason: 'Measurements detected in data' };
    }
    
    // Color Detection
    if (hasColorWords || normalized.includes('couleur') || normalized.includes('color') || normalized.includes('texture')) {
      return { field: 'color', confidence: 75, reason: 'Color/texture terms detected' };
    }
    
    // Description Detection (by length)
    if (avgLength > 50 && (normalized.includes('description') || avgLength > 100)) {
      return { field: 'customer_description', confidence: 70, reason: 'Long text content suggests description' };
    }
    
    // Comments Detection
    if (normalized.includes('comment') || normalized.includes('note') || normalized.includes('remarque')) {
      return { field: 'comments', confidence: 80, reason: 'Column name suggests notes/comments' };
    }
    
    // Photo URLs - if column mentions photos but data has URLs
    if ((normalized.includes('photo') || normalized.includes('image')) && hasURL) {
      return { field: 'input_photo_urls', confidence: 85, reason: 'Photo column with URL data' };
    }
    
    return null;
  };

  // Apply suggested mappings
  const applySuggestedMappings = () => {
    const newMappings: FieldMapping[] = headers.map(header => {
      const sampleData = parsedData.slice(0, 5).map(p => String(p[header] || '')).filter(Boolean);
      const suggestion = analyzeMappingSuggestions(header, sampleData);
      
      return {
        csvField: header,
        productField: suggestion?.field || ''
      };
    });
    
    setFieldMappings(newMappings);
    reParseDataWithMappings(newMappings);
    
    const mappedCount = newMappings.filter(m => m.productField).length;
    
    Alert.alert(
      '✨ Smart Mappings Applied!',
      `Successfully mapped ${mappedCount} out of ${headers.length} columns.\n\nScroll down to review all mappings.`,
      [{ text: 'OK', style: 'default' }]
    );
  };

  // Extract SKU from Castorama URL - simplified
  const extractImagesFromWebsite = async (url: string): Promise<string[]> => {
    try {
      const sku = url.match(/\/(\d+)_CAFR/)?.[1];
      if (!sku) return [];
      
      return [
        `https://media.castorama.fr/is/image/Castorama/${sku}`,
        `https://media.castorama.fr/is/image/Castorama/${sku}_01`,
        `https://media.castorama.fr/is/image/Castorama/${sku}_02`,
        `https://media.castorama.fr/is/image/Castorama/${sku}_03`,
      ];
    } catch (error) {
      return [];
    }
  };

  // Product field options for mapping
  const productFields = [
    { value: 'sku', label: 'SKU / EAN / Reference *', required: true },
    { value: 'name', label: 'Product Name *', required: true },
    { value: 'customer_description', label: 'Customer Description', required: false },
    { value: 'technical_description', label: 'Technical Description', required: false },
    { value: 'big_category', label: 'Category', required: false },
    { value: 'sub_category', label: 'Sub Category', required: false },
    { value: 'color', label: 'Color / Texture', required: false },
    { value: 'material_composition', label: 'Material Composition', required: false },
    { value: 'dimensions', label: 'Dimensions', required: false },
    { value: 'website_url', label: 'Website URL (will auto-extract images)', required: false },
    { value: 'comments', label: 'Comments / Notes', required: false },
    { value: 'sale_status', label: 'Sale Status', required: false },
    { value: 'price', label: 'Price', required: false },
    { value: 'input_photo_urls', label: 'Direct Photo URLs (comma-separated)', required: false },
  ];

  // Handle file drop
  const handleDrop = useCallback((e: any) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      handleFileSelection(files[0]);
    }
  }, []);

  // Handle drag over
  const handleDragOver = useCallback((e: any) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  // Handle drag leave
  const handleDragLeave = useCallback((e: any) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  // Auto-detect delimiter
  const detectDelimiter = (content: string): string => {
    const lines = content.split('\n').filter(l => l.trim());
    if (lines.length === 0) return ',';
    
    const firstLine = lines[0];
    const secondLine = lines.length > 1 ? lines[1] : '';
    
    // Count occurrences of common delimiters in first 2 lines
    const countDelimiter = (text: string, delimiter: string) => {
      return (text.match(new RegExp(delimiter === '\t' ? '\t' : '\\' + delimiter, 'g')) || []).length;
    };
    
    const tabCount1 = countDelimiter(firstLine, '\t');
    const commaCount1 = countDelimiter(firstLine, ',');
    const semicolonCount1 = countDelimiter(firstLine, ';');
    const pipeCount1 = countDelimiter(firstLine, '|');
    
    const tabCount2 = secondLine ? countDelimiter(secondLine, '\t') : 0;
    const commaCount2 = secondLine ? countDelimiter(secondLine, ',') : 0;
    const semicolonCount2 = secondLine ? countDelimiter(secondLine, ';') : 0;
    const pipeCount2 = secondLine ? countDelimiter(secondLine, '|') : 0;
    
    // Delimiter should appear consistently
    const tabConsistent = tabCount1 > 0 && (!secondLine || tabCount1 === tabCount2);
    const commaConsistent = commaCount1 > 0 && (!secondLine || commaCount1 === commaCount2);
    const semicolonConsistent = semicolonCount1 > 0 && (!secondLine || semicolonCount1 === semicolonCount2);
    const pipeConsistent = pipeCount1 > 0 && (!secondLine || pipeCount1 === pipeCount2);
    
    // Prioritize tabs (most common for data exports)
    if (tabConsistent && tabCount1 > 0) {
      return '\t';
    } else if (semicolonConsistent && semicolonCount1 > 0) {
      return ';';
    } else if (pipeConsistent && pipeCount1 > 0) {
      return '|';
    } else if (commaConsistent && commaCount1 > 0) {
      return ',';
    }
    
    // Fallback: use the most frequent
    const counts = [
      { delimiter: '\t', count: tabCount1 },
      { delimiter: ',', count: commaCount1 },
      { delimiter: ';', count: semicolonCount1 },
      { delimiter: '|', count: pipeCount1 }
    ];
    
    counts.sort((a, b) => b.count - a.count);
    return counts[0].count > 0 ? counts[0].delimiter : ',';
  };

  // Parse CSV/TSV content with auto-detection
  const parseCSV = (content: string): { headers: string[]; rows: string[][] } => {
    const lines = content.trim().split('\n');
    const delimiter = detectDelimiter(content);
    
    const delimiterName = delimiter === '\t' ? 'TAB' : delimiter === ',' ? 'COMMA' : delimiter === ';' ? 'SEMICOLON' : 'PIPE';
    
    // Helper function to properly parse CSV line respecting quotes
    const parseCSVLine = (line: string, delimiter: string): string[] => {
      const result: string[] = [];
      let current = '';
      let inQuotes = false;
      
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        const nextChar = line[i + 1];
        
        if (char === '"') {
          if (inQuotes && nextChar === '"') {
            // Escaped quote ("")
            current += '"';
            i++; // Skip next quote
          } else {
            // Toggle quote state
            inQuotes = !inQuotes;
          }
        } else if (char === delimiter && !inQuotes) {
          // End of field
          result.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      
      // Push last field
      result.push(current.trim());
      
      return result;
    };
    
    const headers = parseCSVLine(lines[0], delimiter);
    
    const rows: string[][] = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      // Parse CSV line properly respecting quotes
      const values = parseCSVLine(line, delimiter);
      
      if (values.length > 0 && values.some(v => v.length > 0)) {
        // Pad values to match header length
        while (values.length < headers.length) {
          values.push('');
        }
        rows.push(values);
      }
    }
    
    return { headers, rows };
  };

  // Parse Excel content (basic implementation - requires a library for full support)
  const parseExcel = async (file: File): Promise<{ headers: string[]; rows: string[][] }> => {
    // For now, return empty data - would need xlsx library
    Alert.alert('Info', 'Excel parsing requires additional setup. Please use CSV format or install xlsx library.');
    return { headers: [], rows: [] };
  };

  // Handle file selection
  const handleFileSelection = async (file: File) => {
    if (!file) return;

    try {
      setIsProcessing(true);
      setUploadedFile(file);

      const fileExtension = file.name.split('.').pop()?.toLowerCase();
      
      let headers: string[] = [];
      let rows: string[][] = [];

      let delimiterName = 'COMMA';
      
      if (fileExtension === 'csv' || fileExtension === 'txt' || fileExtension === 'tsv') {
        const content = await file.text();
        const parsed = parseCSV(content);
        headers = parsed.headers;
        rows = parsed.rows;
        delimiterName = (parsed as any).delimiterName || 'COMMA';
      } else if (fileExtension === 'xlsx' || fileExtension === 'xls') {
        const parsed = await parseExcel(file);
        headers = parsed.headers;
        rows = parsed.rows;
      } else {
        Alert.alert('Error', 'Unsupported file format. Please use CSV or Excel files.');
        setIsProcessing(false);
        return;
      }

      if (headers.length === 0) {
        Alert.alert('Error', 'No headers found in file');
        setIsProcessing(false);
        return;
      }

      setHeaders(headers);

      // Auto-map fields based on header names (supports English and French)
      // ORDER MATTERS: Check specific fields before generic ones
      const autoMappings: FieldMapping[] = headers.map(header => {
        const normalizedHeader = header.toLowerCase().replace(/[\s_-]/g, '').replace(/[*()]/g, '');
        
        let productField = '';
        
        // ⭐ EXACT MATCHES FIRST - for standard database column names
        if (normalizedHeader === 'sku') {
          productField = 'sku';
        }
        else if (normalizedHeader === 'name') {
          productField = 'name';
        }
        else if (normalizedHeader === 'bigcategory') {
          productField = 'big_category';
        }
        else if (normalizedHeader === 'subcategory') {
          productField = 'sub_category';
        }
        else if (normalizedHeader === 'customerdescription') {
          productField = 'customer_description';
        }
        else if (normalizedHeader === 'technicaldescription') {
          productField = 'technical_description';
        }
        else if (normalizedHeader === 'color' || normalizedHeader === 'colour') {
          productField = 'color';
        }
        else if (normalizedHeader === 'materialcomposition' || normalizedHeader === 'material') {
          productField = 'material_composition';
        }
        else if (normalizedHeader === 'dimensions') {
          productField = 'dimensions';
        }
        else if (normalizedHeader === 'websiteurl') {
          productField = 'website_url';
        }
        else if (normalizedHeader === 'comments') {
          productField = 'comments';
        }
        else if (normalizedHeader === 'salestatus') {
          productField = 'sale_status';
        }
        else if (normalizedHeader === 'price') {
          productField = 'price';
        }
        // SKU / EAN / Reference (HIGH PRIORITY)
        else if (normalizedHeader.includes('sku') || normalizedHeader.includes('ean') || normalizedHeader.includes('réf') || 
            (normalizedHeader.includes('ref') && normalizedHeader.includes('produit'))) {
          productField = 'sku';
        }
        // Photos (CHECK BEFORE "produit/product")
        else if (normalizedHeader.match(/inputphotourl\d+/) || 
                 normalizedHeader.includes('photo') || 
                 normalizedHeader.includes('image')) {
          productField = 'input_photo_urls';
        }
        // Website Link (CHECK BEFORE "lien")
        else if (normalizedHeader.includes('lien') || normalizedHeader.includes('website') || 
                 normalizedHeader.includes('siteinternet') || normalizedHeader.includes('url')) {
          productField = 'website_url';
        }
        // Product Name - be more specific
        else if ((normalizedHeader.includes('nom') && normalizedHeader.includes('produit')) || 
                 normalizedHeader.includes('nomproduit') || normalizedHeader.includes('nomduproduit') || 
                 normalizedHeader.includes('productname') || 
                 (normalizedHeader.includes('name') && !normalizedHeader.includes('file') && !normalizedHeader.includes('user'))) {
          productField = 'name';
        }
        // Main Category (English/French) - broad categories only
        else if ((normalizedHeader.includes('catégorie') || normalizedHeader.includes('category')) && 
                 !normalizedHeader.includes('sous') && !normalizedHeader.includes('sub') &&
                 !normalizedHeader.includes('type')) {
          productField = 'big_category';
        }
        // Sub-category / Type de produit (English/French) - specific product types
        else if (normalizedHeader.includes('sous') || normalizedHeader.includes('sub') ||
                 normalizedHeader.includes('typedeproduit') || normalizedHeader.includes('type de produit') ||
                 normalizedHeader.includes('producttype') || normalizedHeader.includes('typeproduct')) {
          productField = 'sub_category';
        }
        // Dimensions (English/French)
        else if (normalizedHeader.includes('dimension') || normalizedHeader.includes('size') || 
                 normalizedHeader.includes('taille')) {
          productField = 'dimensions';
        }
        // Colors/Textures (English/French)
        else if (normalizedHeader.includes('couleur') || normalizedHeader.includes('color') || 
                 normalizedHeader.includes('colour') || normalizedHeader.includes('texture') || 
                 normalizedHeader.includes('référence')) {
          productField = 'color';
        }
        // Description
        else if (normalizedHeader.includes('description') && normalizedHeader.includes('customer')) {
          productField = 'customer_description';
        }
        else if (normalizedHeader.includes('description') && normalizedHeader.includes('technical')) {
          productField = 'technical_description';
        }
        else if (normalizedHeader.includes('description')) {
          productField = 'customer_description';
        }
        // Material (English/French)
        else if (normalizedHeader.includes('material') || normalizedHeader.includes('matériau') || 
                 normalizedHeader.includes('composition')) {
          productField = 'material_composition';
        }
        // Comments (English/French)
        else if (normalizedHeader.includes('comment') || normalizedHeader.includes('note') || 
                 normalizedHeader.includes('remarque')) {
          productField = 'comments';
        }
        // Accessorisation
        else if (normalizedHeader.includes('accessoire')) {
          productField = 'comments'; // Map accessories info to comments
        }
        // Status - but NOT "Type d'EAN" which contains "Local" or "Group"
        else if ((normalizedHeader.includes('status') || normalizedHeader.includes('statut')) &&
                 !normalizedHeader.includes('type') && 
                 !normalizedHeader.includes('ean')) {
          productField = 'sale_status';
        }
        // Price
        else if (normalizedHeader.includes('price') || normalizedHeader.includes('prix')) {
          productField = 'price';
        }
        // Image URLs - Look for "URL Image 1", "URL Image 2", etc.
        else if (normalizedHeader.includes('url') && normalizedHeader.includes('image')) {
          productField = 'input_photo_urls';
        }
        // PIM Hierarchy Path - extract category
        else if (normalizedHeader.includes('hierarchy') && normalizedHeader.includes('path')) {
          productField = 'hierarchy_path';
        }
        // Libellé moyen / Product title
        else if (normalizedHeader.includes('libellé') || normalizedHeader.includes('libelle')) {
          productField = 'name';
        }
        
        return { csvField: header, productField };
      });

      setFieldMappings(autoMappings);

      // Parse data with auto-mappings AND keep raw data
      const products: ParsedProduct[] = rows.map((row, index) => {
        const product: ParsedProduct = { sku: '', name: '' };
        
        // Store raw data by column name for re-parsing later
        headers.forEach((header, colIndex) => {
          const value = row[colIndex] || '';
          product[header] = value; // Store raw data
        });
        
        // Also map to product fields
        const collectedImageUrls: string[] = [];
        row.forEach((value, colIndex) => {
          const mapping = autoMappings[colIndex];
          if (mapping && mapping.productField) {
            if (mapping.productField === 'input_photo_urls') {
              // Collect all image URL columns (URL Image 1, URL Image 2, etc.)
              if (value && value.trim()) {
                collectedImageUrls.push(value.trim());
              }
            } else if (mapping.productField === 'price') {
              product[mapping.productField] = parseFloat(value) || 0;
            } else {
              product[mapping.productField] = value.trim();
            }
          }
        });
        
        // Assign collected image URLs
        if (collectedImageUrls.length > 0) {
          product.input_photo_urls = collectedImageUrls;
        }
        
        return product;
      });

      setParsedData(products);
      // Don't auto-advance to map - let user upload images first
      setIsProcessing(false);

      Alert.alert(
        '✅ File Loaded Successfully',
        `Detected ${headers.length} columns using ${delimiterName} delimiter:\n\n${headers.slice(0, 5).join('\n')}${headers.length > 5 ? `\n... and ${headers.length - 5} more` : ''}\n\nFound ${rows.length} product rows.\n\n${headers.length === 1 ? '⚠️ Only 1 column detected! Your file may use a different delimiter. Try TAB-separated or convert to proper CSV format.' : 'Auto-mapping applied. Click "✨ Suggest Smart Mappings" for AI analysis!'}`,
        [{ text: 'OK', style: 'default' }]
      );

    } catch (error) {
      Alert.alert('Error', 'Failed to parse file: ' + (error instanceof Error ? error.message : 'Unknown error'));
      setIsProcessing(false);
    }
  };

  // Trigger file input
  const triggerFileInput = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  // Convert AVIF to JPEG - create proper File object
  const convertAvifToJpeg = async (file: File): Promise<File> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      
      // Read file as data URL instead of blob URL
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0);
          
          canvas.toBlob((blob) => {
            if (blob) {
              const newFileName = file.name.replace(/\.avif$/i, '.jpg');
              const newFile = new File([blob], newFileName, { 
                type: 'image/jpeg',
                lastModified: Date.now()
              });
              resolve(newFile);
            } else {
              reject(new Error('Failed to convert AVIF to blob'));
            }
          }, 'image/jpeg', 0.95);
        };
        
        img.onerror = () => {
          reject(new Error('Failed to load AVIF image'));
        };
        
        img.src = dataUrl;
      };
      
      reader.onerror = () => {
        reject(new Error('Failed to read AVIF file'));
      };
      
      reader.readAsDataURL(file);
    });
  };

  // Helper to recursively read folder entries with path tracking
  const processEntry = (entry: any, allFiles: File[], currentPath: string = '') => {
    if (entry.isFile) {
      entry.file((file: File) => {
        if (file.type.startsWith('image/') || file.name.toLowerCase().endsWith('.avif')) {
          // Add path info to file object
          (file as any).folderPath = currentPath;
          allFiles.push(file);
        }
      });
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      const newPath = currentPath ? `${currentPath}/${entry.name}` : entry.name;
      reader.readEntries((entries: any[]) => {
        entries.forEach((e: any) => processEntry(e, allFiles, newPath));
      });
    }
  };

  // Handle image folder upload
  const handleImageFolderUpload = async (files: FileList) => {
    console.log(`📁 Processing ${files.length} files...`);
    const imagesBysku: {[sku: string]: File[]} = {};
    
    for (const file of Array.from(files)) {
      console.log(`📄 File: ${file.name}, Type: ${file.type}`);
      
      // Accept image files or .avif files (AVIF might not have correct MIME type)
      if (file.type.startsWith('image/') || file.name.toLowerCase().endsWith('.avif')) {
        // Convert AVIF to JPEG (Apple converts JPG to AVIF in ZIP!)
        let processedFile = file;
        if (file.name.toLowerCase().endsWith('.avif') || file.type === 'image/avif') {
          console.log(`🔄 Converting AVIF to JPEG: ${file.name} (type: ${file.type})`);
          try {
            processedFile = await convertAvifToJpeg(file);
            console.log(`✅ Converted to JPEG: ${processedFile.name}, Size: ${(processedFile.size / 1024).toFixed(1)}KB`);
          } catch (error) {
            console.error(`❌ Failed to convert ${file.name}:`, error);
            alert(`Failed to convert ${file.name}. Try re-saving as JPG manually.`);
            continue; // Skip this file
          }
        }
        
        // Extract SKU - PRIORITY 1: Check folder name first!
        const folderPath = (processedFile as any).folderPath || '';
        const folderName = folderPath.split('/').pop() || folderPath;
        
        let sku: string | null = null;
        
        // Try folder name first (e.g., "Coleman_ B0D6NQKDWJ" or "B0D6NQKDWJ")
        if (folderName) {
          // Try to find SKU pattern anywhere in folder name (not just start)
          // Pattern: B0D6NQKDWJ, B001AS94TY, etc. (Letter + numbers, 8-12 chars)
          const folderMatch = folderName.match(/\b([A-Z]\d{2}[A-Z0-9]{5,9})\b/i) || 
                             folderName.match(/\b(B\d{9,10})\b/i) ||
                             folderName.match(/\b([A-Z0-9]{8,12})\b/i);
          if (folderMatch) {
            sku = folderMatch[1].toUpperCase();
            console.log(`✅ Matched SKU from FOLDER: ${sku} (folder: ${folderName}, file: ${processedFile.name})`);
          }
        }
        
        // If no folder match, try filename
        if (!sku) {
          const fileName = processedFile.name.replace(/\.(jpg|jpeg|png|webp|avif)$/i, '');
          
          // ENHANCED: Extract base SKU for Castorama-style filenames
          // Patterns: 3700589113197_01c_FR_CF.jpg → 3700589113197
          //           3663602636779_22i.jpg → 3663602636779
          //           B0D6NQKDWJ_01.jpg → B0D6NQKDWJ
          //           simple.jpg → simple
          
          // Try to extract numeric SKU before first underscore or space
          const skuMatch = fileName.match(/^(\d+)/);
          if (skuMatch) {
            // Numeric SKU (Castorama EAN codes)
            sku = skuMatch[1];
            console.log(`✅ Matched NUMERIC SKU: ${sku} from filename: ${fileName}`);
          } else {
            // Fallback: extract SKU before first underscore/space
            const parts = fileName.split(/[_\s-]/);
            sku = parts[0].trim();
            console.log(`✅ Matched SKU from FILENAME: ${sku} (${processedFile.name})`);
          }
        }
        
        if (sku) {
          if (!imagesBysku[sku]) {
            imagesBysku[sku] = [];
          }
          imagesBysku[sku].push(processedFile);
        } else {
          console.log(`⚠️ No SKU found in folder or filename: ${folderPath || processedFile.name}`);
        }
      }
    }
    
    // Merge with existing images instead of replacing
    setUploadedImages(prev => {
      const merged = { ...prev };
      Object.keys(imagesBysku).forEach(sku => {
        if (merged[sku]) {
          merged[sku] = [...merged[sku], ...imagesBysku[sku]];
        } else {
          merged[sku] = imagesBysku[sku];
        }
      });
      return merged;
    });
    
    const totalImages = Object.values(imagesBysku).reduce((sum, imgs) => sum + imgs.length, 0);
    const skuCount = Object.keys(imagesBysku).length;
    
    console.log(`📊 Result: ${totalImages} images for ${skuCount} products`);
    
    if (totalImages > 0) {
      Alert.alert(
        '✅ Images Loaded',
        `${totalImages} images found for ${skuCount} products\n\nSKUs matched: ${Object.keys(imagesBysku).join(', ')}`,
        [{ text: 'OK' }]
      );
    } else {
      Alert.alert(
        '⚠️ No Images Matched',
        'No images could be matched to SKUs. Make sure filenames start with the product SKU (e.g., B0D6NQKDWJ_01.jpg)',
        [{ text: 'OK' }]
      );
    }
  };

  // Update field mapping
  const updateFieldMapping = (csvField: string, productField: string) => {
    setFieldMappings(prev => 
      prev.map(m => m.csvField === csvField ? { ...m, productField } : m)
    );

    // Re-parse data with new mappings
    reParseDataWithMappings([...fieldMappings.map(m => 
      m.csvField === csvField ? { csvField, productField } : m
    )]);
  };

  // Re-parse data with current mappings
  const reParseDataWithMappings = (mappings: FieldMapping[]) => {
    setParsedData(prev => prev.map((product, idx) => {
      const updated: ParsedProduct = { sku: '', name: '' };
      
      // Keep raw data
      mappings.forEach(mapping => {
        if (product[mapping.csvField] !== undefined) {
          updated[mapping.csvField] = product[mapping.csvField];
        }
      });
      
      // Map to product fields
      mappings.forEach(mapping => {
        if (mapping.productField && product[mapping.csvField]) {
          const value = String(product[mapping.csvField]);
          
          if (mapping.productField === 'input_photo_urls') {
            updated[mapping.productField] = value.split(',').map(url => url.trim()).filter(Boolean);
          } else if (mapping.productField === 'price') {
            updated[mapping.productField] = parseFloat(value) || 0;
          } else {
            updated[mapping.productField] = value.trim();
          }
        }
      });
      
      return updated;
    }));
  };

  // Validate mappings
  const validateMappings = (): boolean => {
    const requiredFields = productFields.filter(f => f.required);
    const mappedFields = new Set(fieldMappings.filter(m => m.productField).map(m => m.productField));
    
    const missingFields = requiredFields.filter(f => !mappedFields.has(f.value));
    
    if (missingFields.length > 0) {
      Alert.alert(
        '⚠️ Missing Required Fields',
        `Please map these REQUIRED fields before continuing:\n\n${missingFields.map(f => `• ${f.label}`).join('\n')}\n\nScroll down to see all your CSV columns and map them to the required fields.`,
        [{ text: 'OK', style: 'default' }]
      );
      return false;
    }
    
    return true;
  };

  // Preview data
  const handlePreview = () => {
    if (!validateMappings()) return;
    setStep('preview');
  };

  // Start import
  const handleStartImport = async () => {
    if (!validateMappings()) return;

    console.log('🚀 BATCH IMPORT V2.0 - STARTING');

    try {
      setStep('import');
      setIsProcessing(true);
      setImportProgress(0);

      const result: ImportResult = {
        success: 0,
        failed: 0,
        skipped: 0,
        errors: [],
      };

      // Check for existing SKUs
      const skus = parsedData.map(p => p.sku).filter(Boolean);
      const { data: existingProducts, error: checkError } = await supabase
        .from('products')
        .select('sku')
        .in('sku', skus);

      if (checkError) {
        throw new Error(`Failed to check existing products: ${checkError.message}`);
      }

      const existingSKUs = new Set(existingProducts?.map(p => p.sku) || []);

      // Get project batch configuration ONCE before the loop
      let projectBatches: any[] = [];
      
      console.log('🔍 LOADING BATCH CONFIG FROM PROJECT:', route.params?.projectId);
      
      if (route.params?.projectId) {
        const { data: projectData, error: metadataError } = await supabase
          .from('projects')
          .select('metadata, qty, params_confirmed')
          .eq('id', route.params.projectId)
          .single();
        
        console.log('📦 Project data:', projectData);
        console.log('📦 Metadata error:', metadataError);
        
        if (!metadataError && projectData) {
          projectBatches = projectData.metadata?.batches || [];
          console.log('✅ Loaded batches:', projectBatches);
          console.log('✅ Batch 0 silo_count:', projectBatches[0]?.silo_count);
        }
      }

      console.log('📊 FINAL projectBatches array length:', projectBatches.length);

      // Import products
      for (let i = 0; i < parsedData.length; i++) {
        const product = parsedData[i];
        setImportProgress(Math.round(((i + 1) / parsedData.length) * 100));

        // Validate required fields
        if (!product.sku || !product.name) {
          result.errors.push({
            row: i + 1,
            error: 'Missing required fields (SKU or Name)',
            data: product,
          });
          result.failed++;
          continue;
        }

        // Check for duplicates
        if (existingSKUs.has(product.sku)) {
          result.errors.push({
            row: i + 1,
            error: `Product with SKU "${product.sku}" already exists`,
            data: product,
          });
          result.skipped++;
          continue;
        }

        try {
          // Auto-assign batch based on index and batch quantities
          let assignedBatch = 'Default';
          let batchConfig: any = null;
          
          if (projectBatches.length > 0) {
            let cumulativeQty = 0;
            for (const batch of projectBatches) {
              cumulativeQty += batch.qty || 0;
              if (i < cumulativeQty) {
                assignedBatch = batch.name;
                batchConfig = batch;
                break;
              }
            }
            
            // If no batch matched (index too high), use last batch
            if (!batchConfig && projectBatches.length > 0) {
              batchConfig = projectBatches[projectBatches.length - 1];
              assignedBatch = batchConfig.name;
            }
          }
          
          // Validate and normalize sale_status
          let validatedSaleStatus = 'for_sale'; // Default
          if (product.sale_status) {
            const statusLower = product.sale_status.toLowerCase();
            if (statusLower.includes('discontin') || statusLower.includes('arrêt') || statusLower.includes('archive')) {
              validatedSaleStatus = 'discontinued';
            } else if (statusLower.includes('coming') || statusLower.includes('bientôt') || statusLower.includes('à venir')) {
              validatedSaleStatus = 'coming_soon';
            } else if (statusLower.includes('sale') || statusLower.includes('vente') || statusLower.includes('actif') || statusLower.includes('disponible')) {
              validatedSaleStatus = 'for_sale';
            }
            // For any other value (Local, Group, Plan de travail, etc.), default to 'for_sale'
          }
          
          // Validate and truncate SKU if too long (max 100 characters)
          let validatedSKU = product.sku;
          if (validatedSKU && validatedSKU.length > 100) {
            console.warn(`⚠️ SKU too long (${validatedSKU.length} chars), truncating to 100: ${validatedSKU.substring(0, 50)}...`);
            validatedSKU = validatedSKU.substring(0, 100);
          }
          
          // Extract category from PIM Hierarchy Path
          // Example: "New PIM Hierarchy|(12)Cuisine|(PG_1212)Plans de travail et crédences|(PIM_11915)Plans de travail de cuisine"
          let extractedCategory = product.big_category;
          let extractedSubCategory = product.sub_category;
          
          if (product.hierarchy_path) {
            const hierarchyParts = product.hierarchy_path.split('|').filter(Boolean);
            if (hierarchyParts.length >= 2) {
              // Extract main category (2nd part)
              const mainCat = hierarchyParts[1].replace(/^\(\d+\)/, '').trim();
              if (mainCat && !extractedCategory) {
                extractedCategory = mainCat;
              }
              // Extract sub-category (last part)
              if (hierarchyParts.length >= 3) {
                const subCat = hierarchyParts[hierarchyParts.length - 1].replace(/^\(PIM_\d+\)/, '').trim();
                if (subCat && !extractedSubCategory) {
                  extractedSubCategory = subCat;
                }
              }
            }
          }
          
          console.log(`📂 Product: ${product.name}, Category: ${extractedCategory || 'none'}, Sub: ${extractedSubCategory || 'none'}`);
          
          // Prepare product data with batch assignment
          const productData: any = {
            sku: validatedSKU,
            name: product.name,
            customer_description: product.customer_description || null,
            technical_description: product.technical_description || null,
            big_category: extractedCategory || null,
            sub_category: extractedSubCategory || null,
            color: product.color || null,
            material_composition: product.material_composition || null,
            sale_status: validatedSaleStatus,
            project_id: route.params?.projectId || null,
          };
          
          // Add batch fields explicitly after other fields
          if (batchConfig) {
            productData.batch = assignedBatch;
            productData.silo_images_needed = batchConfig.silo_count ?? 0;
            productData.lifestyle_images_needed = batchConfig.lifestyle_count ?? 1;
            productData.silo_angles = batchConfig.silo_angles || [];
          } else {
            productData.batch = 'Default';
            productData.silo_images_needed = 0;
            productData.lifestyle_images_needed = 1;
            productData.silo_angles = [];
          }
          
          // Add dimensions to description if exists
          if (product.dimensions && product.dimensions.trim()) {
            productData.technical_description = productData.technical_description 
              ? `${productData.technical_description}\n\nDimensions: ${product.dimensions.trim()}`
              : `Dimensions: ${product.dimensions.trim()}`;
          }

          // Insert product
          const { data: newProduct, error: productError } = await supabase
            .from('products')
            .insert([productData])
            .select()
            .single();

          if (productError) {
            throw new Error(`Failed to insert product: ${productError.message || JSON.stringify(productError)}`);
          }

          // Upload images from uploaded folder (matched by SKU)
          console.log(`🔍 Checking images for SKU: ${product.sku}`);
          console.log(`   Product ID: ${newProduct?.id}`);
          console.log(`   Images available: ${uploadedImages[product.sku]?.length || 0}`);
          console.log(`   All SKUs in uploadedImages:`, Object.keys(uploadedImages));
          
          let firstImageBase64: string | null = null; // For category detection
          
          if (newProduct?.id && product.sku && uploadedImages[product.sku]) {
            const productImages = uploadedImages[product.sku];
            console.log(`✅ Uploading ${productImages.length} images for SKU ${product.sku}...`);
            
            for (let i = 0; i < productImages.length; i++) {
              const imageFile = productImages[i];
              
              try {
                // EXACT SAME AS MANUAL UPLOAD - Generate unique filename
                const fileName = `${Date.now()}_${i}.jpg`;
                const filePath = `products/${newProduct.id}/input_photo/${fileName}`;
                
                console.log(`📤 Uploading ${fileName}...`);
                
                // Upload to Supabase Storage - EXACT SAME AS MANUAL UPLOAD
                const { data: uploadData, error: uploadError } = await supabase.storage
                  .from('images')
                  .upload(filePath, imageFile, {
                    contentType: imageFile.type || 'image/jpeg',
                    upsert: false
                  });

                if (uploadError) {
                  console.error('❌ Upload error:', uploadError);
                  throw uploadError;
                }

                console.log('✅ Upload successful:', uploadData.path);

                // Get public URL - EXACT SAME AS MANUAL UPLOAD
                const { data: urlData } = supabase.storage
                  .from('images')
                  .getPublicUrl(filePath);

                console.log('🔗 Public URL:', urlData.publicUrl);

                // Save media record to database - EXACT SAME AS MANUAL UPLOAD
                const { error: mediaError } = await supabase
                  .from('product_media')
                  .insert([{
                    product_id: newProduct.id,
                    media_type: 'input_photo',
                    file_url: urlData.publicUrl,
                    file_name: fileName,
                    file_size: imageFile.size,
                    mime_type: 'image/jpeg',
                    is_main: i === 0,
                    alt_text: `${product.name} - input_photo`,
                    tags: ['input_photo', product.big_category || 'product'].filter(Boolean),
                    sort_order: i,
                    metadata: {}
                  }]);

                if (mediaError) {
                  console.error('❌ Database error:', mediaError);
                  throw mediaError;
                }

                console.log('💾 Media record saved to database');
                
                // Store first image for category detection
                if (i === 0 && !firstImageBase64) {
                  try {
                    const reader = new FileReader();
                    await new Promise<void>((resolve, reject) => {
                      reader.onloadend = () => {
                        firstImageBase64 = reader.result as string;
                        resolve();
                      };
                      reader.onerror = reject;
                      reader.readAsDataURL(imageFile);
                    });
                  } catch (readError) {
                    console.warn('⚠️ Could not read image for category detection:', readError);
                  }
                }
                
              } catch (uploadError) {
                console.error(`❌ Error uploading ${imageFile.name}:`, uploadError);
              }
            }
            
            // 🤖 AUTO-DETECT CATEGORY - only detect what's missing
            if (newProduct?.id && firstImageBase64 && !extractedCategory) {
              try {
                console.log(`🤖 Auto-detecting broad category for ${product.name}...`);
                console.log(`   Sub-category from CSV: ${extractedSubCategory || 'none'}`);
                const { categoryAnalysisService } = await import('../services/CategoryAnalysisService');
                
                const categoryResult = await categoryAnalysisService.analyzeProductCategory(
                  firstImageBase64,
                  product.name,
                  product.customer_description || product.technical_description
                );
                
                // Only update big_category if missing, keep sub_category from CSV if present
                const updateData: any = {};
                if (!extractedCategory && categoryResult.big_category) {
                  updateData.big_category = categoryResult.big_category;
                }
                if (!extractedSubCategory && categoryResult.sub_category) {
                  updateData.sub_category = categoryResult.sub_category;
                }
                
                if (Object.keys(updateData).length > 0) {
                  await categoryAnalysisService.updateProductCategory(newProduct.id, updateData);
                  console.log(`✅ Auto-detected: ${updateData.big_category || '(kept CSV)'} → ${updateData.sub_category || extractedSubCategory || '(kept CSV)'}`);
                }
              } catch (categoryError) {
                console.warn('⚠️ Could not auto-detect category:', categoryError);
                // Don't fail the import if category detection fails
              }
            } else if (extractedCategory && extractedSubCategory) {
              console.log(`📋 Using both categories from CSV: ${extractedCategory} → ${extractedSubCategory}`);
            } else if (extractedSubCategory) {
              console.log(`📋 Using sub-category from CSV: ${extractedSubCategory} (big category will be auto-detected)`);
            }
          }

          result.success++;
        } catch (error) {
          result.errors.push({
            row: i + 1,
            error: error instanceof Error ? error.message : 'Unknown error',
            data: product,
          });
          result.failed++;
        }
      }

      setImportResult(result);
      setStep('complete');
      setIsProcessing(false);

      // Update project items_count if this import was for a project
      if (route.params?.projectId && result.success > 0) {
        try {
          // Get current count from products table
          const { count } = await supabase
            .from('products')
            .select('*', { count: 'exact', head: true })
            .eq('project_id', route.params.projectId);

          // Update project with actual item count
          const { data: updateData, error: updateError } = await supabase
            .from('projects')
            .update({
              items_count: count || result.success,
              items_uploaded: true,
              items_uploaded_by: (await supabase.auth.getUser()).data.user?.id,
              items_uploaded_at: new Date().toISOString(),
            })
            .eq('id', route.params.projectId);

          if (updateError) {
            console.error('❌ Failed to update project:', updateError);
            throw updateError;
          }

          console.log(`✅ Updated project ${route.params.projectId} with ${count} items`);
          
          // Call onComplete callback if provided
          if (route.params.onComplete) {
            // Call callback which handles navigation
            route.params.onComplete();
          } else {
            // If no callback, navigate back after showing success
            setTimeout(() => {
              navigation.goBack();
            }, 2000);
          }
        } catch (error) {
          console.error('Error updating project:', error);
        }
      }

    } catch (error) {
      Alert.alert('Import Failed', 'An error occurred during import: ' + (error instanceof Error ? error.message : 'Unknown error'));
      setIsProcessing(false);
    }
  };

  // Render upload step
  const renderUploadStep = () => (
    <View style={styles.stepContent}>
      <GlassCard style={styles.card}>
      <Text style={styles.cardTitle}>📁 Upload Product Data</Text>
      <Text style={styles.cardDescription}>
        Upload a CSV, TSV (tab-delimited), or Excel file containing your product data. The system will auto-detect the delimiter. File should include columns for SKU, Name, and other product details.
      </Text>

      {/* Drag and Drop Zone */}
      <div
        style={{
          ...styles.dropZone,
          ...(isDragOver ? styles.dropZoneActive : {}),
        } as any}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        <Ionicons 
          name="cloud-upload-outline" 
          size={64} 
          color={isDragOver ? theme.colors.primary : theme.colors.textSecondary} 
        />
        <Text style={styles.dropZoneText}>
          {isDragOver ? 'Drop file here' : 'Drag and drop file here'}
        </Text>
        <Text style={styles.dropZoneSubtext}>or</Text>
        <TouchableOpacity style={styles.browseButton} onPress={triggerFileInput}>
          <Ionicons name="folder-outline" size={20} color={theme.colors.primary} />
          <Text style={styles.browseButtonText}>Browse Files</Text>
        </TouchableOpacity>
        <Text style={styles.dropZoneHint}>
          Supported formats: CSV, TSV (tab-delimited), Excel (.xlsx, .xls)
        </Text>
      </div>

      {/* Hidden file input */}
      <input
        ref={fileInputRef as any}
        type="file"
        accept=".csv,.tsv,.txt,.xlsx,.xls"
        style={{ display: 'none' }}
        onChange={(e: any) => {
          const file = e.target.files?.[0];
          if (file) handleFileSelection(file);
        }}
      />

      {uploadedFile && (
        <View style={styles.fileInfo}>
          <Ionicons name="document" size={20} color={theme.colors.success} />
          <Text style={styles.fileName}>{uploadedFile.name}</Text>
          <Text style={styles.fileSize}>
            {(uploadedFile.size / 1024).toFixed(1)} KB • {parsedData.length} products
          </Text>
        </View>
      )}

      {/* Image Upload Section */}
      <View style={styles.imageUploadSection}>
        <Text style={styles.sectionTitle}>📸 Product Images (Optional)</Text>
        <Text style={styles.sectionDescription}>
          📁 ORGANIZE BY FOLDERS: Name folders with SKU (e.g., "B0D6NQKDWJ/", "B0D7QHX9V7/"), put images inside, then DRAG ALL FOLDERS HERE! Images will auto-match to products.
        </Text>
        
        <input
          ref={imageZipInputRef as any}
          type="file"
          accept="image/*,.avif"
          multiple
          style={{ display: 'none' }}
          onChange={(e: any) => {
            const files = e.target.files;
            if (files && files.length > 0) {
              handleImageFolderUpload(files);
            }
          }}
        />
        
        <div
          style={{
            ...styles.imageDropZone,
            border: '2px dashed ' + theme.colors.primary + '40',
            borderRadius: theme.borderRadius.md,
            padding: theme.spacing.lg,
            textAlign: 'center',
            cursor: 'pointer',
            backgroundColor: theme.colors.glass,
          } as any}
          onClick={() => imageZipInputRef.current?.click()}
          onDrop={(e: any) => {
            e.preventDefault();
            const items = e.dataTransfer.items;
            const allFiles: File[] = [];
            
            // Process all dropped items (can include multiple folders)
            for (let i = 0; i < items.length; i++) {
              const item = items[i].webkitGetAsEntry();
              if (item) {
                processEntry(item, allFiles);
              }
            }
            
            // Wait a bit for async folder reading then process
            setTimeout(() => {
              if (allFiles.length > 0) {
                const fileList = {
                  item: (index: number) => allFiles[index],
                  ...allFiles,
                  length: allFiles.length,
                } as any as FileList;
                handleImageFolderUpload(fileList);
              }
            }, 1000);
          }}
          onDragOver={(e: any) => e.preventDefault()}
        >
          <Ionicons name="images-outline" size={48} color={theme.colors.primary} />
          <Text style={styles.imageDropText}>
            Drag multiple folders here or click to select
          </Text>
        </div>
        
        <TouchableOpacity 
          style={styles.uploadImagesButton}
          onPress={() => imageZipInputRef.current?.click()}
        >
          <Ionicons name="images-outline" size={20} color={theme.colors.primary} />
          <Text style={styles.uploadImagesButtonText}>
            {Object.keys(uploadedImages).length > 0 
              ? `✅ ${Object.values(uploadedImages).reduce((sum, imgs) => sum + imgs.length, 0)} images • Click to add more`
              : '📁 Upload Images (Multiple Selection)'
            }
          </Text>
        </TouchableOpacity>
        
        {/* Show Continue button if CSV is loaded */}
        {parsedData.length > 0 && (
          <TouchableOpacity
            style={styles.continueButton}
            onPress={() => setStep('map')}
          >
            <Text style={styles.continueButtonText}>
              Continue to Mapping →
            </Text>
            <Text style={styles.continueButtonSubtext}>
              {uploadedImages && Object.keys(uploadedImages).length > 0 
                ? `✅ ${Object.keys(uploadedImages).length} products have images` 
                : '⚠️ No images uploaded (you can add them later)'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Sample CSV Template */}
      <View style={styles.templateSection}>
        <Text style={styles.templateTitle}>Need a template?</Text>
        <TouchableOpacity
          style={styles.templateButton}
          onPress={() => {
            // Generate and download sample CSV
            const sampleCSV = `SKU / EAN,Nom du produit,Catégorie,Sous catégorie,Dimensions,Lien site internet,Couleur,Commentaires
3419936088360,Patère en hêtre brut hexagonal,RANGEMENT,PATERES,l 9 x H 9 cm P 5 cm,https://www.castorama.fr/patere-en-hetre-brut-hexagonal-a-fixer-1-tete-bar-plus/3419936088360_CAFR.prd,BOIS BRUT NATUREL,Product avec texture naturelle
3419936088353,Patère en hêtre brut triangulaire,RANGEMENT,PATERES,l 9 x H 6 cm P 5 cm,https://www.castorama.fr/patere-en-hetre-brut-triangulaire-a-fixer-1-tete-bar-plus/3419936088353_CAFR.prd,BOIS BRUT NATUREL,Forme triangulaire
SKU003,Example Product,Category,Sub Category,10x20x30 cm,https://example.com/product,Blue,Sample comments`;
            
            const blob = new Blob([sampleCSV], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'product_import_template.csv';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
          }}
        >
          <Ionicons name="download-outline" size={16} color={theme.colors.secondary} />
          <Text style={styles.templateButtonText}>Download CSV Template</Text>
        </TouchableOpacity>
      </View>
      </GlassCard>
    </View>
  );

  // Render mapping step
  const renderMappingStep = () => {
    const requiredFields = productFields.filter(f => f.required);
    const mappedFields = new Set(fieldMappings.filter(m => m.productField).map(m => m.productField));
    const missingRequiredFields = requiredFields.filter(f => !mappedFields.has(f.value));
    
    return (
    <View style={styles.stepContent}>
      <GlassCard style={styles.card}>
        <Text style={styles.cardTitle}>🔗 Map Fields</Text>
        <Text style={styles.cardDescription}>
          Map the columns from your file to product fields. Fields marked with * are required.
        </Text>

        {/* Required Fields Status */}
        {missingRequiredFields.length > 0 && (
          <View style={styles.warningBox}>
            <Ionicons name="warning" size={20} color={theme.colors.warning} />
            <View style={styles.warningContent}>
              <Text style={styles.warningTitle}>Missing Required Fields:</Text>
              <Text style={styles.warningText}>
                {missingRequiredFields.map(f => f.label).join(', ')}
              </Text>
            </View>
          </View>
        )}

        <Text style={styles.mappingCount}>
          Mapping {headers.length} columns from your CSV file
        </Text>

        {/* Smart Mapping Suggestion Button */}
        <TouchableOpacity style={styles.suggestButton} onPress={applySuggestedMappings}>
          <Ionicons name="bulb" size={20} color={theme.colors.secondary} />
          <View style={styles.suggestButtonContent}>
            <Text style={styles.suggestButtonText}>✨ Suggest Smart Mappings</Text>
            <Text style={styles.suggestButtonSubtext}>
              AI-powered analysis of your data
            </Text>
          </View>
          <Ionicons name="arrow-forward" size={16} color={theme.colors.secondary} />
        </TouchableOpacity>

        <div style={{ maxHeight: '400px', overflow: 'auto', marginBottom: theme.spacing.lg }}>
        {headers.map((header, index) => {
          const mapping = fieldMappings.find(m => m.csvField === header);
          
          // Get suggestion for this column
          const sampleData = parsedData.slice(0, 5).map(p => String(p[header] || '')).filter(Boolean);
          const suggestion = analyzeMappingSuggestions(header, sampleData);
          const isAutoMapped = mapping?.productField === suggestion?.field;
          
          return (
            <View key={index} style={styles.mappingRow}>
              <View style={styles.mappingLeft}>
                <Text style={styles.mappingLabel}>{header}</Text>
                {isAutoMapped && suggestion && (
                  <View style={styles.confidenceBadge}>
                    <Ionicons name="checkmark-circle" size={12} color={theme.colors.success} />
                    <Text style={styles.confidenceText}>{suggestion.confidence}% match</Text>
                  </View>
                )}
              </View>
              <Ionicons name="arrow-forward" size={20} color={theme.colors.textSecondary} />
              <View style={styles.mappingRight}>
                <View style={styles.pickerContainer}>
                  <select
                    style={{
                      backgroundColor: theme.colors.glass,
                      borderWidth: 1,
                      borderColor: theme.colors.glassBorder,
                      borderRadius: theme.borderRadius.sm,
                      padding: theme.spacing.sm,
                      color: theme.colors.text,
                      fontSize: 14,
                      flex: 1,
                      outline: 'none',
                    } as any}
                    value={mapping?.productField || ''}
                    onChange={(e) => updateFieldMapping(header, e.target.value)}
                  >
                    <option value="">-- Skip this field --</option>
                    {productFields.map(field => (
                      <option key={field.value} value={field.value}>
                        {field.label}
                      </option>
                    ))}
                  </select>
                </View>
              </View>
            </View>
          );
        })}
        </div>

        <View style={styles.actionButtons}>
          <TouchableOpacity style={styles.backButton} onPress={() => setStep('upload')}>
            <Ionicons name="arrow-back" size={20} color={theme.colors.text} />
            <Text style={styles.backButtonText}>Back</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.nextButton} onPress={handlePreview}>
            <Text style={styles.nextButtonText}>Preview Data</Text>
            <Ionicons name="arrow-forward" size={20} color={theme.colors.background} />
          </TouchableOpacity>
        </View>
      </GlassCard>
    </View>
    );
  };

  // Render preview step
  const renderPreviewStep = () => (
    <View style={styles.stepContent}>
      <GlassCard style={styles.card}>
        <Text style={styles.cardTitle}>👀 Preview Import</Text>
        <Text style={styles.cardDescription}>
          Review the first few products before importing. Total products: {parsedData.length}
        </Text>

        <View style={styles.previewListContainer}>
          {parsedData.slice(0, 5).map((product, index) => (
            <View key={index} style={styles.previewItem}>
              <Text style={styles.previewIndex}>#{index + 1}</Text>
              <View style={styles.previewDetails}>
                <Text style={styles.previewSku}>{product.sku}</Text>
                <Text style={styles.previewName}>{product.name}</Text>
                <Text style={styles.previewMeta} numberOfLines={2}>
                  {[product.big_category, product.sub_category, product.color].filter(Boolean).join(' • ')}
                </Text>
              </View>
            </View>
          ))}
          {parsedData.length > 5 && (
            <Text style={styles.previewMore}>
              ... and {parsedData.length - 5} more products
            </Text>
          )}
        </View>

        <View style={styles.actionButtons}>
          <TouchableOpacity style={styles.backButton} onPress={() => setStep('map')}>
            <Ionicons name="arrow-back" size={20} color={theme.colors.text} />
            <Text style={styles.backButtonText}>Back</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.importButton} onPress={handleStartImport}>
            <Ionicons name="cloud-upload" size={20} color={theme.colors.background} />
            <Text style={styles.importButtonText}>Start Import</Text>
          </TouchableOpacity>
        </View>
      </GlassCard>
    </View>
  );

  // Render import progress step
  const renderImportStep = () => (
    <View style={styles.stepContent}>
      <GlassCard style={styles.card}>
        <Text style={styles.cardTitle}>⏳ Importing Products...</Text>
        <Text style={styles.cardDescription}>
          Please wait while we import your products. This may take a few moments.
        </Text>

        <View style={styles.progressContainer}>
          <View style={styles.progressBarBackground}>
            <View style={[styles.progressBarFill, { width: `${importProgress}%` }]} />
          </View>
          <Text style={styles.progressText}>{importProgress}%</Text>
        </View>

        <ActivityIndicator size="large" color={theme.colors.primary} style={styles.loader} />
      </GlassCard>
    </View>
  );

  // Render complete step
  const renderCompleteStep = () => (
    <View style={styles.stepContent}>
      <GlassCard style={styles.card}>
        <Text style={styles.cardTitle}>
          {importResult && importResult.success > 0 ? '✅ Import Complete!' : '⚠️ Import Completed with Issues'}
        </Text>
        
        {importResult && (
          <>
            <View style={styles.resultStats}>
              <View style={styles.resultStatItem}>
                <Ionicons name="checkmark-circle" size={32} color={theme.colors.success} />
                <Text style={styles.resultStatNumber}>{importResult.success}</Text>
                <Text style={styles.resultStatLabel}>Imported</Text>
              </View>
              <View style={styles.resultStatItem}>
                <Ionicons name="close-circle" size={32} color={theme.colors.error} />
                <Text style={styles.resultStatNumber}>{importResult.failed}</Text>
                <Text style={styles.resultStatLabel}>Failed</Text>
              </View>
              <View style={styles.resultStatItem}>
                <Ionicons name="remove-circle" size={32} color={theme.colors.warning} />
                <Text style={styles.resultStatNumber}>{importResult.skipped}</Text>
                <Text style={styles.resultStatLabel}>Skipped</Text>
              </View>
            </View>

            {importResult.errors.length > 0 && (
              <View style={styles.errorSection}>
                <Text style={styles.errorTitle}>Errors and Warnings:</Text>
                <View style={styles.errorListContainer}>
                  {importResult.errors.map((error, index) => (
                    <View key={index} style={styles.errorItem}>
                      <Text style={styles.errorRow}>Row {error.row}</Text>
                      <Text style={styles.errorMessage}>{error.error}</Text>
                      <Text style={styles.errorData} numberOfLines={1}>
                        {error.data.sku} - {error.data.name}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.actionButtons}>
              <TouchableOpacity style={styles.backButton} onPress={() => {
                setStep('upload');
                setParsedData([]);
                setHeaders([]);
                setFieldMappings([]);
                setUploadedFile(null);
                setImportResult(null);
              }}>
                <Ionicons name="cloud-upload-outline" size={20} color={theme.colors.text} />
                <Text style={styles.backButtonText}>Import More</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.doneButton} onPress={() => navigation.goBack()}>
                <Text style={styles.doneButtonText}>Done</Text>
                <Ionicons name="checkmark" size={20} color={theme.colors.background} />
              </TouchableOpacity>
            </View>
          </>
        )}
      </GlassCard>
    </View>
  );

  // Render step indicator
  const renderStepIndicator = () => {
    const steps = [
      { id: 'upload', label: 'Upload', icon: 'cloud-upload-outline' },
      { id: 'map', label: 'Map Fields', icon: 'link-outline' },
      { id: 'preview', label: 'Preview', icon: 'eye-outline' },
      { id: 'import', label: 'Import', icon: 'sync-outline' },
    ];

    const currentStepIndex = steps.findIndex(s => s.id === step);

    return (
      <View style={styles.stepIndicator}>
        {steps.map((s, index) => (
          <React.Fragment key={s.id}>
            <View style={[
              styles.stepItem,
              index <= currentStepIndex && styles.stepItemActive,
              step === s.id && styles.stepItemCurrent,
            ]}>
              <View style={[
                styles.stepCircle,
                index <= currentStepIndex && styles.stepCircleActive,
              ]}>
                <Ionicons 
                  name={s.icon as any} 
                  size={20} 
                  color={index <= currentStepIndex ? theme.colors.background : theme.colors.textSecondary} 
                />
              </View>
              <Text style={[
                styles.stepLabel,
                index <= currentStepIndex && styles.stepLabelActive,
              ]}>
                {s.label}
              </Text>
            </View>
            {index < steps.length - 1 && (
              <View style={[
                styles.stepConnector,
                index < currentStepIndex && styles.stepConnectorActive,
              ]} />
            )}
          </React.Fragment>
        ))}
      </View>
    );
  };

  return (
    <div style={{ height: '100vh', backgroundColor: '#0f0f23', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ flex: 1, overflow: 'auto', padding: '0' }}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backHeaderButton}>
            <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Advanced Bulk Import</Text>
          <View style={styles.headerSpacer} />
        </View>

        {/* Step Indicator */}
        {step !== 'complete' && renderStepIndicator()}

        {/* Content */}
        {step === 'upload' && renderUploadStep()}
        {step === 'map' && renderMappingStep()}
        {step === 'preview' && renderPreviewStep()}
        {step === 'import' && renderImportStep()}
        {step === 'complete' && renderCompleteStep()}

        {/* Processing Overlay */}
        {isProcessing && step !== 'import' && (
          <View style={styles.processingOverlay}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
            <Text style={styles.processingText}>Processing file...</Text>
          </View>
        )}
      </div>
    </div>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  background: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  backHeaderButton: {
    padding: theme.spacing.sm,
  },
  headerTitle: {
    ...theme.typography.h2,
    color: theme.colors.text,
    fontWeight: '600',
  },
  headerSpacer: {
    width: 40,
  },
  stepIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.lg,
    justifyContent: 'space-between',
  },
  stepItem: {
    alignItems: 'center',
    flex: 1,
  },
  stepCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.glass,
    borderWidth: 2,
    borderColor: theme.colors.glassBorder,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.xs,
  },
  stepCircleActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  stepItemActive: {},
  stepItemCurrent: {},
  stepLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontSize: 10,
  },
  stepLabelActive: {
    color: theme.colors.text,
    fontWeight: '600',
  },
  stepConnector: {
    height: 2,
    flex: 1,
    backgroundColor: theme.colors.glassBorder,
    marginHorizontal: theme.spacing.xs,
    marginBottom: 20,
  },
  stepConnectorActive: {
    backgroundColor: theme.colors.primary,
  },
  stepContent: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.xl,
  },
  card: {
    padding: theme.spacing.xl,
    marginBottom: theme.spacing.lg,
  },
  cardTitle: {
    ...theme.typography.h2,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.sm,
  },
  cardDescription: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.lg,
    lineHeight: 22,
  },
  dropZone: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.xl * 2,
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    marginBottom: theme.spacing.lg,
  },
  dropZoneActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary + '20',
  },
  dropZoneText: {
    ...theme.typography.h3,
    color: theme.colors.text,
    marginTop: theme.spacing.md,
  },
  dropZoneSubtext: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginVertical: theme.spacing.md,
  },
  browseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary + '20',
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  browseButtonText: {
    ...theme.typography.body,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  continueButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.lg,
    paddingVertical: theme.spacing.lg,
    paddingHorizontal: theme.spacing.xl,
    alignItems: 'center',
    marginTop: theme.spacing.xl,
  },
  continueButtonText: {
    ...theme.typography.body,
    color: theme.colors.background,
    fontWeight: 'bold',
    fontSize: 16,
  },
  continueButtonSubtext: {
    ...theme.typography.caption,
    color: theme.colors.background,
    marginTop: 4,
    opacity: 0.9,
  },
  imageDropZone: {
    marginVertical: theme.spacing.md,
  },
  imageDropText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginTop: theme.spacing.sm,
  },
  dropZoneHint: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: theme.spacing.md,
  },
  fileInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.success + '20',
    borderWidth: 1,
    borderColor: theme.colors.success + '40',
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.lg,
  },
  fileName: {
    ...theme.typography.body,
    color: theme.colors.text,
    flex: 1,
  },
  fileSize: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  imageUploadSection: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.primary + '40',
    marginBottom: theme.spacing.lg,
  },
  sectionTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.xs,
  },
  sectionDescription: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.md,
    lineHeight: 18,
  },
  uploadImagesButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary + '20',
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    gap: theme.spacing.sm,
    justifyContent: 'center',
  },
  uploadImagesButtonText: {
    ...theme.typography.body,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  templateSection: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  templateTitle: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.sm,
  },
  templateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.xs,
  },
  templateButtonText: {
    ...theme.typography.bodySmall,
    color: theme.colors.secondary,
    fontWeight: '600',
  },
  warningBox: {
    flexDirection: 'row',
    backgroundColor: theme.colors.warning + '20',
    borderWidth: 1,
    borderColor: theme.colors.warning + '40',
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  warningContent: {
    flex: 1,
  },
  warningTitle: {
    ...theme.typography.bodySmall,
    color: theme.colors.warning,
    fontWeight: '600',
    marginBottom: 4,
  },
  warningText: {
    ...theme.typography.bodySmall,
    color: theme.colors.text,
  },
  mappingCount: {
    ...theme.typography.bodySmall,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.md,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  suggestButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.secondary + '15',
    borderWidth: 2,
    borderColor: theme.colors.secondary + '40',
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  suggestButtonContent: {
    flex: 1,
  },
  suggestButtonText: {
    ...theme.typography.body,
    color: theme.colors.secondary,
    fontWeight: '600',
  },
  suggestButtonSubtext: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  mappingListContainer: {
    marginBottom: theme.spacing.lg,
  },
  mappingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
    gap: theme.spacing.md,
  },
  mappingLeft: {
    flex: 1,
  },
  mappingLabel: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: 4,
  },
  confidenceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.success + '20',
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 2,
    borderRadius: theme.borderRadius.sm,
    alignSelf: 'flex-start',
  },
  confidenceText: {
    ...theme.typography.caption,
    color: theme.colors.success,
    fontSize: 10,
    fontWeight: '600',
  },
  mappingRight: {
    flex: 1,
  },
  pickerContainer: {
    flex: 1,
  },
  previewListContainer: {
    marginBottom: theme.spacing.lg,
  },
  previewItem: {
    flexDirection: 'row',
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    gap: theme.spacing.md,
  },
  previewIndex: {
    ...theme.typography.h3,
    color: theme.colors.primary,
    fontWeight: 'bold',
  },
  previewDetails: {
    flex: 1,
  },
  previewSku: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: 2,
  },
  previewName: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: 4,
  },
  previewMeta: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  previewMore: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    marginTop: theme.spacing.md,
    fontStyle: 'italic',
  },
  actionButtons: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  backButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.md,
    paddingVertical: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  backButtonText: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
  },
  nextButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.md,
    paddingVertical: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  nextButtonText: {
    ...theme.typography.body,
    color: theme.colors.background,
    fontWeight: '600',
  },
  importButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.success,
    borderRadius: theme.borderRadius.md,
    paddingVertical: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  importButtonText: {
    ...theme.typography.body,
    color: theme.colors.background,
    fontWeight: '600',
  },
  doneButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.md,
    paddingVertical: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  doneButtonText: {
    ...theme.typography.body,
    color: theme.colors.background,
    fontWeight: '600',
  },
  progressContainer: {
    alignItems: 'center',
    marginBottom: theme.spacing.xl,
  },
  progressBarBackground: {
    width: '100%',
    height: 20,
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
    marginBottom: theme.spacing.sm,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: theme.colors.primary,
  },
  progressText: {
    ...theme.typography.h2,
    color: theme.colors.text,
    fontWeight: 'bold',
  },
  loader: {
    marginTop: theme.spacing.lg,
  },
  resultStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: theme.spacing.xl,
    paddingVertical: theme.spacing.lg,
  },
  resultStatItem: {
    alignItems: 'center',
  },
  resultStatNumber: {
    ...theme.typography.h1,
    color: theme.colors.text,
    fontWeight: 'bold',
    marginVertical: theme.spacing.xs,
  },
  resultStatLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  errorSection: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.lg,
  },
  errorTitle: {
    ...theme.typography.body,
    color: theme.colors.error,
    fontWeight: '600',
    marginBottom: theme.spacing.sm,
  },
  errorListContainer: {
    marginTop: theme.spacing.md,
  },
  errorItem: {
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  errorRow: {
    ...theme.typography.caption,
    color: theme.colors.warning,
    fontWeight: '600',
    marginBottom: 2,
  },
  errorMessage: {
    ...theme.typography.bodySmall,
    color: theme.colors.error,
    marginBottom: 2,
  },
  errorData: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  processingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  processingText: {
    ...theme.typography.body,
    color: theme.colors.text,
    marginTop: theme.spacing.md,
    fontSize: 18,
  },
});

export default BulkImportScreen;


