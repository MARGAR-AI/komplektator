import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Platform,
  FlatList,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { StackNavigationProp } from '@react-navigation/stack';
import { RootStackParamList } from '../types/navigation';
import { GlassCard } from '../components/GlassCard';
import { ExportFilterModal } from '../components/ExportFilterModal';
import { theme } from '../constants/theme';
import { supabase } from '../../supabase-config';

type Props = {
  navigation: StackNavigationProp<RootStackParamList, 'ProductManagement'>;
  route: {
    params?: {
      projectId?: string;
      projectName?: string;
    };
  };
};

interface Product {
  id: string;
  sku: string;
  name: string;
  customer_description: string;
  big_category: string;
  sub_category: string;
  color: string;
  sale_status: string;
  marketing_status?: string;
  has_input_photos: boolean;
  has_product_images: boolean;
  has_lifestyle_images: boolean;
  campaigns_count: number;
  created_at: string;
  // Enhanced media information
  input_photos_count: number;
  product_images_count: number;
  lifestyle_images_count: number;
  thumbnail_url?: string; // Main input photo thumbnail
  // Batch and content requirements
  batch?: string;
  silo_images_needed?: number;
  lifestyle_images_needed?: number;
  silo_angles?: string[];
}

interface CategoryStats {
  category: string;
  totalProducts: number;
  forSale: number;
  needContent: number;
  hasInputPhotos: number;
  hasProductImages: number;
  hasLifestyleImages: number;
  inCampaigns: number;
  products: Product[];
}

interface GlobalStats {
  totalProducts: number;
  totalForSale: number;
  totalNeedContent: number;
  totalInCampaigns: number;
  categories: number;
}

const ProductManagementScreen: React.FC<Props> = ({ navigation, route }) => {
  const projectId = route.params?.projectId;
  const projectName = route.params?.projectName;
  
  const [categories, setCategories] = useState<CategoryStats[]>([]);
  const [globalStats, setGlobalStats] = useState<GlobalStats>({
    totalProducts: 0,
    totalForSale: 0,
    totalNeedContent: 0,
    totalInCampaigns: 0,
    categories: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [selectedProducts, setSelectedProducts] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [csvData, setCsvData] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  
  // Export filter states
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [exportImageTypes, setExportImageTypes] = useState<('silo' | 'lifestyle')[]>(['silo', 'lifestyle']);
  const [exportValidationStatus, setExportValidationStatus] = useState<('validated' | 'intermediate' | 'pending')[]>(['validated', 'intermediate', 'pending']);
  const [exportExcludedProducts, setExportExcludedProducts] = useState<Set<string>>(new Set());
  const [exportExcludedCategories, setExportExcludedCategories] = useState<Set<string>>(new Set());
  const [exportExcludedBatches, setExportExcludedBatches] = useState<Set<string>>(new Set());
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [projectBatches, setProjectBatches] = useState<any[]>([]);

  // Load project batches
  useEffect(() => {
    const loadBatches = async () => {
      if (!projectId) return;
      
      const { data } = await supabase
        .from('projects')
        .select('metadata')
        .eq('id', projectId)
        .single();
      
      if (data?.metadata?.batches) {
        setProjectBatches(data.metadata.batches);
      }
    };
    
    loadBatches();
  }, [projectId]);

  // Handle batch change for a product
  const handleBatchChange = async (productId: string, newBatch: string) => {
    try {
      // Find batch config
      const batchConfig = projectBatches.find(b => b.name === newBatch);
      
      if (!batchConfig) {
        Alert.alert('Error', 'Batch configuration not found');
        return;
      }
      
      // Update product with new batch and its content requirements
      const { error } = await supabase
        .from('products')
        .update({
          batch: newBatch,
          silo_images_needed: batchConfig.silo_count ?? 0,
          lifestyle_images_needed: batchConfig.lifestyle_count ?? 1,
          silo_angles: batchConfig.silo_angles || [],
        })
        .eq('id', productId);
      
      if (error) throw error;
      
      Alert.alert('Success', `✅ Moved to ${newBatch} and updated image requirements!`);
      fetchProducts(); // Reload to see changes
    } catch (error: any) {
      Alert.alert('Error', error.message);
    }
  };

  // Fetch products and organize by category
  const fetchProducts = useCallback(async () => {
    try {
      setIsLoading(true);
      console.log('🔄 Fetching products from Supabase...');
      if (projectId) {
        console.log(`   Filtering by project: ${projectId} (${projectName})`);
      }

      // Fetch products with marketing status
      let query = supabase
        .from('products')
        .select(`
          id,
          sku,
          name,
          customer_description,
          big_category,
          sub_category,
          color,
          sale_status,
          created_at,
          project_id,
          batch,
          silo_images_needed,
          lifestyle_images_needed,
          silo_angles
        `);

      // Filter by project if projectId is provided
      if (projectId) {
        query = query.eq('project_id', projectId);
      }

      const { data: products, error } = await query;

      if (error) {
        console.error('❌ Error fetching products:', error);
        throw error;
      }

      console.log('✅ Products fetched:', products?.length || 0);

      // Fetch media data for all products
      const { data: mediaData, error: mediaError } = await supabase
        .from('product_media')
        .select('product_id, media_type, file_url, is_main')
        .in('product_id', (products || []).map(p => p.id));

      if (mediaError) {
        console.error('❌ Error fetching media data:', mediaError);
      }

      console.log('📸 Media data fetched:', mediaData?.length || 0);

      // Process products and group by category
      const processedProducts: Product[] = (products || []).map(product => {
        const productMedia = (mediaData || []).filter(m => m.product_id === product.id);
        
        const inputPhotos = productMedia.filter(m => m.media_type === 'input_photo');
        const productImages = productMedia.filter(m => m.media_type === 'product_image');
        const lifestyleImages = productMedia.filter(m => m.media_type === 'lifestyle_image');
        
        // Get main input photo for thumbnail
        const mainInputPhoto = inputPhotos.find(m => m.is_main) || inputPhotos[0];
        
        // Check if product has all required content
        const siloRequired = product.silo_images_needed || 0;
        const lifestyleRequired = product.lifestyle_images_needed || 1;
        const siloComplete = productImages.length >= siloRequired;
        const lifestyleComplete = lifestyleImages.length >= lifestyleRequired;
        const isComplete = siloComplete && lifestyleComplete;
        
        return {
          id: product.id,
          sku: product.sku,
          name: product.name,
          customer_description: product.customer_description || '',
          big_category: product.big_category || 'Uncategorized',
          sub_category: product.sub_category || '',
          color: product.color || '',
          sale_status: product.sale_status || 'for_sale',
          marketing_status: isComplete ? 'complete' : 'needs_content',
          has_input_photos: inputPhotos.length > 0,
          has_product_images: productImages.length > 0,
          has_lifestyle_images: lifestyleImages.length > 0,
          campaigns_count: 0, // Will be calculated separately
          created_at: product.created_at,
          // Enhanced media information
          input_photos_count: inputPhotos.length,
          product_images_count: productImages.length,
          lifestyle_images_count: lifestyleImages.length,
          thumbnail_url: mainInputPhoto?.file_url,
          // Batch and content requirements
          batch: product.batch || 'Default',
          silo_images_needed: product.silo_images_needed || 0,
          lifestyle_images_needed: product.lifestyle_images_needed || 1,
          silo_angles: product.silo_angles || [],
        };
      });

      // Group by category
      const categoryMap = new Map<string, CategoryStats>();
      
      processedProducts.forEach(product => {
        const category = product.big_category;
        
        if (!categoryMap.has(category)) {
          categoryMap.set(category, {
            category,
            totalProducts: 0,
            forSale: 0,
            needContent: 0,
            hasInputPhotos: 0,
            hasProductImages: 0,
            hasLifestyleImages: 0,
            inCampaigns: 0,
            products: [],
          });
        }

        const categoryStats = categoryMap.get(category)!;
        categoryStats.totalProducts++;
        categoryStats.products.push(product);

        if (product.sale_status === 'for_sale') categoryStats.forSale++;
        if (product.marketing_status === 'needs_content') categoryStats.needContent++;
        if (product.has_input_photos) categoryStats.hasInputPhotos++;
        if (product.has_product_images) categoryStats.hasProductImages++;
        if (product.has_lifestyle_images) categoryStats.hasLifestyleImages++;
        if (product.campaigns_count > 0) categoryStats.inCampaigns++;
      });

      const categoriesArray = Array.from(categoryMap.values()).sort((a, b) => 
        b.totalProducts - a.totalProducts
      );

      setCategories(categoriesArray);

      // Calculate global stats
      const stats: GlobalStats = {
        totalProducts: processedProducts.length,
        totalForSale: processedProducts.filter(p => p.sale_status === 'for_sale').length,
        totalNeedContent: processedProducts.filter(p => p.marketing_status === 'needs_content').length,
        totalInCampaigns: processedProducts.filter(p => p.campaigns_count > 0).length,
        categories: categoriesArray.length,
      };

      setGlobalStats(stats);

    } catch (error) {
      console.error('Error fetching products:', error);
      Alert.alert('Error', 'Failed to fetch products');
    } finally {
      setIsLoading(false);
    }
  }, [projectId, projectName]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  // Toggle category expansion
  const toggleCategory = (category: string) => {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(category)) {
      newExpanded.delete(category);
    } else {
      newExpanded.add(category);
    }
    setExpandedCategories(newExpanded);
  };

  // Toggle product selection
  const toggleProductSelection = (productId: string) => {
    const newSelected = new Set(selectedProducts);
    if (newSelected.has(productId)) {
      newSelected.delete(productId);
    } else {
      newSelected.add(productId);
    }
    setSelectedProducts(newSelected);
  };

  // Select all products in category
  const selectAllInCategory = (category: CategoryStats) => {
    const newSelected = new Set(selectedProducts);
    const allSelected = category.products.every(p => newSelected.has(p.id));
    
    if (allSelected) {
      // Deselect all products in this category
      category.products.forEach(p => newSelected.delete(p.id));
    } else {
      // Select ALL products in this category
      category.products.forEach(p => newSelected.add(p.id));
    }
    setSelectedProducts(newSelected);
  };

  // Select ALL products across all categories
  const selectAllProducts = () => {
    const allProducts = categories.flatMap(cat => cat.products);
    const newSelected = new Set(selectedProducts);
    const allSelected = allProducts.every(p => newSelected.has(p.id));
    
    if (allSelected) {
      // Deselect all
      newSelected.clear();
    } else {
      // Select all
      allProducts.forEach(p => newSelected.add(p.id));
    }
    setSelectedProducts(newSelected);
  };

  // Select only products that need content in category
  const selectNeedContentInCategory = (category: CategoryStats) => {
    const newSelected = new Set(selectedProducts);
    const needContentProducts = category.products.filter(p => p.marketing_status === 'needs_content');
    const allNeedContentSelected = needContentProducts.every(p => newSelected.has(p.id));
    
    if (allNeedContentSelected) {
      // Deselect all products that need content in this category
      needContentProducts.forEach(p => newSelected.delete(p.id));
    } else {
      // Select all products that need content in this category
      needContentProducts.forEach(p => newSelected.add(p.id));
    }
    setSelectedProducts(newSelected);
  };

  // Rename category
  const handleRenameCategory = async (oldName: string, newName: string) => {
    if (!newName.trim() || newName === oldName) {
      setEditingCategory(null);
      return;
    }

    try {
      // Get all products in this category
      const productsInCategory = categories.find(c => c.category === oldName)?.products || [];
      const productIds = productsInCategory.map(p => p.id);

      if (productIds.length === 0) {
        Alert.alert('Error', 'No products found in this category');
        return;
      }

      // Update all products in this category
      const { error } = await supabase
        .from('products')
        .update({ big_category: newName.trim() })
        .in('id', productIds);

      if (error) throw error;

      Alert.alert('✅ Success', `Category renamed from "${oldName}" to "${newName}"`);
      setEditingCategory(null);
      setNewCategoryName('');
      fetchProducts();
    } catch (error) {
      Alert.alert('❌ Error', 'Failed to rename category: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  };

  // Bulk AI Generation
  const handleBulkAIGeneration = () => {
    if (selectedProducts.size === 0) {
      return;
    }

    const selectedProductsList = categories
      .flatMap(cat => cat.products)
      .filter(product => selectedProducts.has(product.id));

    // Navigate to dedicated bulk AI generation page
    navigation.navigate('BulkAIGeneration', {
      bulkProducts: selectedProductsList
    });
  };

  // CSV Import
  const handleCSVImport = useCallback(async () => {
    if (!csvData.trim()) {
      Alert.alert('Error', 'Please paste CSV data');
      return;
    }

    try {
      setIsImporting(true);
      console.log('🔄 Starting CSV import...');
      
      // Parse CSV data
      const lines = csvData.trim().split('\n');
      if (lines.length < 2) {
        Alert.alert('Error', 'CSV must have at least a header row and one data row');
        return;
      }

      const headers = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/['"]/g, ''));
      console.log('📋 CSV Headers:', headers);
      
      // Required headers
      const requiredHeaders = ['sku', 'name'];
      const missingHeaders = requiredHeaders.filter(h => !headers.includes(h));
      
      if (missingHeaders.length > 0) {
        Alert.alert('Error', `Missing required columns: ${missingHeaders.join(', ')}\n\nFound headers: ${headers.join(', ')}`);
        return;
      }

      const products = [];
      let validRows = 0;
      let skippedRows = 0;

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) {
          skippedRows++;
          continue;
        }

        const values = line.split(',').map(v => v.trim().replace(/['"]/g, ''));
        
        if (values.length < headers.length) {
          console.warn(`⚠️ Row ${i + 1} has ${values.length} values but ${headers.length} headers expected`);
          skippedRows++;
          continue;
        }

        const product: any = {};
        let hasRequiredFields = true;

        headers.forEach((header, index) => {
          const value = values[index] || '';
          
          switch (header) {
            case 'sku':
              product.sku = value;
              if (!value) hasRequiredFields = false;
              break;
            case 'name':
              product.name = value;
              if (!value) hasRequiredFields = false;
              break;
            case 'description':
            case 'customer_description':
              product.customer_description = value || null;
              break;
            case 'category':
            case 'big_category':
              product.big_category = value || null;
              break;
            case 'subcategory':
            case 'sub_category':
              product.sub_category = value || null;
              break;
            case 'color':
              product.color = value || null;
              break;
            case 'status':
            case 'sale_status':
              const validStatuses = ['for_sale', 'not_for_sale', 'discontinued', 'coming_soon', 'out_of_stock'];
              product.sale_status = validStatuses.includes(value.toLowerCase()) ? value.toLowerCase() : 'for_sale';
              break;
            case 'technical_description':
              product.technical_description = value || null;
              break;
            case 'material_composition':
              product.material_composition = value || null;
              break;
            default:
              // Ignore unknown columns
              break;
          }
        });

        if (hasRequiredFields) {
          products.push(product);
          validRows++;
        } else {
          console.warn(`⚠️ Row ${i + 1} missing required fields:`, product);
          skippedRows++;
        }
      }

      console.log(`📊 Processed ${validRows} valid rows, skipped ${skippedRows} rows`);

      if (products.length === 0) {
        Alert.alert('Error', `No valid products found in CSV data.\n\nProcessed ${lines.length - 1} rows, but none had required SKU and Name fields.`);
        return;
      }

      console.log('💾 Inserting products into Supabase:', products.slice(0, 3)); // Log first 3 for debugging

      // Check for existing SKUs first
      const skus = products.map(p => p.sku);
      const { data: existingProducts } = await supabase
        .from('products')
        .select('sku')
        .in('sku', skus);

      const existingSKUs = new Set(existingProducts?.map(p => p.sku) || []);
      const newProducts = products.filter(p => !existingSKUs.has(p.sku));
      const duplicateProducts = products.filter(p => existingSKUs.has(p.sku));

      console.log(`📊 Found ${duplicateProducts.length} duplicate SKUs, ${newProducts.length} new products`);

      if (duplicateProducts.length > 0) {
        console.log('⚠️ Duplicate SKUs:', duplicateProducts.map(p => p.sku));
      }

      if (newProducts.length === 0) {
        Alert.alert(
          'No New Products', 
          `All ${products.length} products already exist in the database.\n\nDuplicate SKUs: ${duplicateProducts.map(p => p.sku).join(', ')}`
        );
        return;
      }

      // Get batch configuration if project exists
      let projectBatches: any[] = [];
      if (projectId) {
        const { data: projectData } = await supabase
          .from('projects')
          .select('metadata')
          .eq('id', projectId)
          .single();
        
        projectBatches = projectData?.metadata?.batches || [];
      }
      
      // Insert only new products - ADD PROJECT_ID AND BATCH INFO!
      const productsWithProject = newProducts.map((p, index) => {
        // Auto-assign batch based on index
        let assignedBatch = 'Default';
        let batchConfig: any = null;
        
        if (projectBatches.length > 0) {
          let cumulativeQty = 0;
          for (const batch of projectBatches) {
            cumulativeQty += batch.qty || 0;
            if (index < cumulativeQty) {
              assignedBatch = batch.name;
              batchConfig = batch;
              break;
            }
          }
          
          // Fallback to last batch if no match
          if (!batchConfig) {
            batchConfig = projectBatches[projectBatches.length - 1];
            assignedBatch = batchConfig.name;
          }
        }
        
        const result: any = {
          ...p,
          project_id: projectId || null,
        };
        
        // Explicitly set batch fields
        if (batchConfig) {
          result.batch = assignedBatch;
          result.silo_images_needed = Number(batchConfig.silo_count) || 0;
          result.lifestyle_images_needed = Number(batchConfig.lifestyle_count) || 1;
          result.silo_angles = Array.isArray(batchConfig.silo_angles) ? batchConfig.silo_angles : [];
        }
        
        return result;
      });
      
      const { data, error } = await supabase
        .from('products')
        .insert(productsWithProject)
        .select();

      if (error) {
        console.error('❌ CSV Import error:', error);
        console.error('Error details:', JSON.stringify(error, null, 2));
        throw error;
      }

      console.log('✅ Successfully imported products:', data?.length || 0);

      // Update project item count if this is a project view
      if (projectId && data?.length) {
        try {
          const { count } = await supabase
            .from('products')
            .select('*', { count: 'exact', head: true })
            .eq('project_id', projectId);

          await supabase
            .from('projects')
            .update({
              items_count: count || data.length,
              items_uploaded: true,
              items_uploaded_at: new Date().toISOString(),
            })
            .eq('id', projectId);

          console.log(`✅ Updated project ${projectId} with ${count} items`);
        } catch (error) {
          console.error('Error updating project:', error);
        }
      }

      let message = `✅ Successfully imported ${data?.length || 0} new products!\n\n`;
      message += `Valid rows: ${validRows}\n`;
      message += `Skipped rows: ${skippedRows}\n`;
      if (duplicateProducts.length > 0) {
        message += `Duplicate SKUs skipped: ${duplicateProducts.length}\n`;
        message += `(${duplicateProducts.slice(0, 3).map(p => p.sku).join(', ')}${duplicateProducts.length > 3 ? '...' : ''})`;
      }

      Alert.alert(
        'Import Successful', 
        message,
        [{ text: 'OK', onPress: () => {
          setShowImportDialog(false);
          setCsvData('');
          fetchProducts(); // Refresh the list
        }}]
      );

    } catch (error) {
      console.error('💥 Error importing CSV:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      Alert.alert(
        'Import Failed', 
        `Failed to import CSV: ${errorMessage}\n\nPlease check the console for details.`
      );
    } finally {
      setIsImporting(false);
    }
  }, [csvData, fetchProducts, projectId]);

  // Export generated content (all or selected products)
  const handleExportWithFilters = useCallback(async () => {
    try {
      setIsExporting(true);
      setShowExportDialog(false);
      console.log('🔄 Starting filtered ZIP export...');
      console.log('📊 Export filters:', {
        imageTypes: exportImageTypes,
        validationStatus: exportValidationStatus,
        excludedCategories: Array.from(exportExcludedCategories),
        excludedBatches: Array.from(exportExcludedBatches),
        excludedProducts: Array.from(exportExcludedProducts),
      });

      // Get visible products (filtered by current view and exclusions)
      console.log('📋 Total categories:', categories.length);
      const visibleProducts = categories
        .filter(cat => !exportExcludedCategories.has(cat.category))
        .flatMap(cat => cat.products)
        .filter(p => !exportExcludedProducts.has(p.id))
        .filter(p => !exportExcludedBatches.has(p.batch || ''));

      console.log('📦 Visible products after filtering:', visibleProducts.length);

      if (visibleProducts.length === 0) {
        console.warn('⚠️ No products match filters');
        Alert.alert('No Products', 'No products match the current filters.');
        setIsExporting(false);
        return;
      }

      console.log(`📦 Exporting ${visibleProducts.length} products`);

      // Build query for images
      const productIds = visibleProducts.map(p => p.id);
      console.log('🔍 Querying images for product IDs:', productIds);
      
      let query = supabase
        .from('product_media')
        .select(`
          product_id,
          file_url,
          file_name,
          content_type,
          silo_angle,
          validation_status,
          media_type,
          products (
            sku,
            name,
            batch,
            big_category
          )
        `)
        .in('product_id', productIds)
        .neq('media_type', 'input_photo'); // Exclude input photos

      console.log('🔍 Executing Supabase query...');
      const { data: allImages, error } = await query;

      if (error) {
        console.error('❌ Error fetching images:', error);
        Alert.alert('Database Error', `Failed to fetch images: ${error.message}`);
        setIsExporting(false);
        return;
      }

      console.log('📸 Query result:', { imageCount: allImages?.length || 0 });

      if (!allImages || allImages.length === 0) {
        console.warn('⚠️ No images found for selected products');
        Alert.alert('No Images', 'No images found for the selected products.');
        setIsExporting(false);
        return;
      }

      console.log(`📸 Found ${allImages.length} total images`);

      // Filter by image type
      console.log('🔍 Filtering by image types:', exportImageTypes);
      let filteredImages = allImages.filter(img => {
        const match = (exportImageTypes.includes('silo') && img.content_type === 'silo_image') ||
                      (exportImageTypes.includes('lifestyle') && img.content_type === 'lifestyle_image');
        if (!match) {
          console.log(`⏭️ Skipping image (type mismatch): ${img.file_name}, content_type: ${img.content_type}`);
        }
        return match;
      });

      console.log(`📸 After image type filter: ${filteredImages.length} images`);

      // Filter by validation status
      console.log('🔍 Filtering by validation status:', exportValidationStatus);
      filteredImages = filteredImages.filter(img => {
        const status = img.validation_status || 'pending';
        const match = (exportValidationStatus.includes('validated') && status === 'pm_validated') ||
                      (exportValidationStatus.includes('intermediate') && status === 'intermediate') ||
                      (exportValidationStatus.includes('pending') && (status === 'pending' || status === null));
        if (!match) {
          console.log(`⏭️ Skipping image (status mismatch): ${img.file_name}, status: ${status}`);
        }
        return match;
      });

      console.log(`✅ After validation status filter: ${filteredImages.length} images`);

      if (filteredImages.length === 0) {
        console.warn('⚠️ No images match the selected filters');
        Alert.alert('No Images', 'No images match the selected filters.');
        setIsExporting(false);
        return;
      }

      console.log(`✅ ${filteredImages.length} images after filtering`);

      // Use JSZip to create ZIP file
      console.log('📦 Importing JSZip...');
      const JSZip = (await import('jszip')).default;
      console.log('✅ JSZip imported successfully');
      
      console.log('📦 Creating ZIP instance...');
      const zip = new JSZip();
      console.log('✅ ZIP instance created');

      // Download and add images to ZIP
      let successCount = 0;
      let failCount = 0;

      console.log(`🔄 Starting to download ${filteredImages.length} images...`);
      for (let i = 0; i < filteredImages.length; i++) {
        const img = filteredImages[i];
        try {
          console.log(`📥 [${i+1}/${filteredImages.length}] Processing: ${img.file_name}`);
          
          const sku = img.products?.sku || 'Unknown';
          const type = img.content_type === 'silo_image' ? 'SILO' : 'LIFESTYLE';
          const angle = img.silo_angle ? `_${img.silo_angle}` : '';
          
          // Create folder structure: SKU/Type/filename
          const folderPath = `${sku}/${type}`;
          const fileName = img.file_name;

          console.log(`🌐 Fetching: ${img.file_url}`);
          // Fetch image
          const response = await fetch(img.file_url);
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
          }
          const blob = await response.blob();
          console.log(`✅ Downloaded: ${blob.size} bytes`);
          
          // Add to ZIP
          zip.file(`${folderPath}/${fileName}`, blob);
          successCount++;
          console.log(`✅ Added to ZIP: ${folderPath}/${fileName}`);
        } catch (err) {
          console.error(`❌ Failed to add ${img.file_name}:`, err);
          failCount++;
        }
      }

      console.log(`📦 ZIP creation: ${successCount} success, ${failCount} failed`);

      // Generate ZIP file
      console.log('📦 Generating ZIP file...');
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      console.log(`✅ ZIP generated: ${zipBlob.size} bytes`);
      
      // Trigger download
      console.log('💾 Triggering download...');
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      const fileName = `product_images_export_${new Date().toISOString().split('T')[0]}.zip`;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      console.log(`✅ Download triggered: ${fileName}`);

      Alert.alert(
        'Export Complete',
        `✅ Successfully exported ${successCount} images from ${visibleProducts.length} products to ZIP file.${failCount > 0 ? `\n\n⚠️ ${failCount} images failed to download.` : ''}`
      );

    } catch (error: any) {
      console.error('❌ Export error:', error);
      console.error('Error stack:', error.stack);
      Alert.alert('Export Failed', error.message || 'An error occurred during export.');
    } finally {
      console.log('🏁 Export process finished, resetting state');
      setIsExporting(false);
    }
  }, [categories, exportImageTypes, exportValidationStatus, exportExcludedProducts, exportExcludedCategories, exportExcludedBatches]);

  const handleExportContent = useCallback(async () => {
    // Open export dialog instead of directly exporting
    setShowExportDialog(true);
  }, []);

  const handleOldExport = useCallback(async () => {
    try {
      setIsExporting(true);
      console.log('🔄 Starting content export...');

      // Determine which products to export
      const selectedProductIds = Array.from(selectedProducts);
      const exportAllProducts = selectedProductIds.length === 0;

      console.log('📦 Export mode:', exportAllProducts ? 'All products' : `${selectedProductIds.length} selected products`);

      // Build query for ALL lifestyle images
      let query = supabase
        .from('product_media')
        .select(`
          product_id,
          file_url,
          media_type,
          file_name,
          created_at,
          products (
            sku,
            name,
            big_category,
            sub_category
          )
        `)
        .eq('media_type', 'lifestyle_image')
        .order('created_at', { ascending: false }); // Most recent first

      // Filter by selected products if any are selected
      if (!exportAllProducts) {
        query = query.in('product_id', selectedProductIds);
      }

      const { data: allLifestyleImages, error: productsError } = await query;

      if (productsError) {
        console.error('❌ Error fetching export data:', productsError);
        throw productsError;
      }

      if (!allLifestyleImages || allLifestyleImages.length === 0) {
        const message = exportAllProducts 
          ? 'No generated lifestyle images found to export.' 
          : 'No generated lifestyle images found for selected products.';
        Alert.alert('No Content', message);
        return;
      }

      console.log('📸 Found lifestyle images:', allLifestyleImages.length);

      // Group images by product for better organization
      const imagesByProduct = allLifestyleImages.reduce((acc, item) => {
        const sku = item.products?.sku || 'Unknown SKU';
        if (!acc[sku]) {
          acc[sku] = {
            product_info: {
              sku: item.products?.sku,
              name: item.products?.name,
              category: item.products?.big_category,
              sub_category: item.products?.sub_category
            },
            images: []
          };
        }
        acc[sku].images.push({
          file_name: item.file_name,
          image_url: item.file_url,
          created_at: item.created_at,
          media_type: item.media_type
        });
        return acc;
      }, {} as Record<string, any>);

      // Create export data structure
      const exportData = {
        export_date: new Date().toISOString(),
        export_type: exportAllProducts ? 'all_products' : 'selected_products',
        total_images: allLifestyleImages.length,
        total_products: Object.keys(imagesByProduct).length,
        selected_products_count: exportAllProducts ? 'all' : selectedProductIds.length,
        products: imagesByProduct,
        // Flat list for backward compatibility
        all_images: allLifestyleImages.map(item => ({
          sku: item.products?.sku,
          product_name: item.products?.name,
          category: item.products?.big_category,
          sub_category: item.products?.sub_category,
          file_name: item.file_name,
          image_url: item.file_url,
          created_at: item.created_at,
          media_type: item.media_type
        }))
      };

      // Create simple public links list (easy to copy/paste) - organized by product
      const publicLinksList = Object.entries(imagesByProduct).map(([sku, productData]) => {
        const product = productData.product_info;
        const imageLinks = productData.images.map((img: any, index: number) => 
          `  ${index + 1}. ${img.file_name}: ${img.image_url}`
        ).join('\n');
        return `${product.sku} - ${product.name}:\n${imageLinks}`;
      }).join('\n\n');

      const linksBlob = new Blob([publicLinksList], { type: 'text/plain' });
      const linksUrl = URL.createObjectURL(linksBlob);
      
      const linksLink = document.createElement('a');
      linksLink.href = linksUrl;
      linksLink.download = `lifestyle_images_links_${new Date().toISOString().split('T')[0]}.txt`;
      document.body.appendChild(linksLink);
      linksLink.click();
      document.body.removeChild(linksLink);
      URL.revokeObjectURL(linksUrl);

      // Create downloadable JSON file (detailed metadata)
      const jsonString = JSON.stringify(exportData, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = url;
      link.download = `lifestyle_images_export_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      // Create CSV version for spreadsheets - includes ALL lifestyle images
      const csvHeader = 'SKU,Product Name,Category,Sub Category,File Name,Public Image URL,Created Date\n';
      const csvRows = exportData.all_images.map(img => 
        `"${img.sku}","${img.product_name}","${img.category}","${img.sub_category}","${img.file_name}","${img.image_url}","${img.created_at}"`
      ).join('\n');
      
      const csvBlob = new Blob([csvHeader + csvRows], { type: 'text/csv' });
      const csvUrl = URL.createObjectURL(csvBlob);
      
      const csvLink = document.createElement('a');
      csvLink.href = csvUrl;
      csvLink.download = `lifestyle_images_export_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(csvLink);
      csvLink.click();
      document.body.removeChild(csvLink);
      URL.revokeObjectURL(csvUrl);

      const exportScope = exportAllProducts ? 'all products' : `${selectedProductIds.length} selected products`;
      const productCount = Object.keys(imagesByProduct).length;
      Alert.alert(
        'Export Successful',
        `Successfully exported ALL ${allLifestyleImages.length} lifestyle images from ${productCount} products (${exportScope})!\n\nDownloaded files:\n• Simple links list (.txt) - organized by product\n• Detailed metadata (.json) - grouped by product + flat list\n• Spreadsheet format (.csv) - all images with timestamps`
      );

    } catch (error) {
      console.error('💥 Error exporting content:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      Alert.alert('Export Failed', `Failed to export content: ${errorMessage}`);
    } finally {
      setIsExporting(false);
    }
  }, [selectedProducts]);

  // Filter categories based on search
  const filteredCategories = categories.filter(category =>
    category.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
    category.products.some(product =>
      product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.sku.toLowerCase().includes(searchQuery.toLowerCase())
    )
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <LinearGradient colors={['#0f0f23', '#1a1a2e']} style={styles.background}>
          <View style={styles.loadingContainer}>
            <Text style={styles.loadingText}>Loading products...</Text>
          </View>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  return (
    <div style={{ height: '100vh', background: 'linear-gradient(180deg, #0f0f23 0%, #1a1a2e 50%, #2d2d44 100%)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ flex: 1, overflow: 'auto', padding: '0' }}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>
              {projectName ? `${projectName} - Products` : 'Product Management'}
            </Text>
            {projectId && (
              <Text style={styles.headerSubtitle}>Project: {projectId}</Text>
            )}
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity 
              style={styles.importButton}
              onPress={() => setShowImportDialog(true)}
            >
              <Ionicons name="document-text-outline" size={20} color={theme.colors.secondary} />
              <Text style={styles.importButtonText}>CSV</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.exportButton}
              onPress={handleExportContent}
              disabled={isExporting}
            >
              <Ionicons 
                name="download-outline" 
                size={20} 
                color={isExporting ? theme.colors.textSecondary : theme.colors.success} 
              />
              <Text style={[
                styles.exportButtonText,
                { color: isExporting ? theme.colors.textSecondary : theme.colors.success }
              ]}>
                {isExporting ? 'Exporting...' : 'Export'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.addButton}
              onPress={() => navigation.navigate('ProductDetail', { 
                mode: 'create',
                projectId: projectId // ✅ Pass projectId so new product is assigned to current project
              })}
            >
              <Ionicons name="add" size={20} color={theme.colors.primary} />
              <Text style={styles.addButtonText}>Add</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Global Stats */}
        <View style={styles.globalStats}>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{globalStats.totalProducts}</Text>
            <Text style={styles.statLabel}>Total Products</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: theme.colors.warning }]}>{globalStats.totalNeedContent}</Text>
            <Text style={styles.statLabel}>Need Content</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: theme.colors.success }]}>{globalStats.totalForSale}</Text>
            <Text style={styles.statLabel}>For Sale</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={[styles.statNumber, { color: theme.colors.info }]}>{globalStats.totalInCampaigns}</Text>
            <Text style={styles.statLabel}>In Campaigns</Text>
          </View>
        </View>

        {/* Search */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color={theme.colors.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search categories or products..."
            placeholderTextColor={theme.colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        {/* Select All Button */}
        <View style={styles.selectAllGlobalContainer}>
          <TouchableOpacity
            style={styles.selectAllGlobalButton}
            onPress={selectAllProducts}
          >
            <Ionicons 
              name={
                categories.flatMap(cat => cat.products).every(p => selectedProducts.has(p.id)) && 
                categories.flatMap(cat => cat.products).length > 0
                  ? "checkbox" 
                  : "square-outline"
              } 
              size={20} 
              color={theme.colors.primary} 
            />
            <Text style={styles.selectAllGlobalButtonText}>
              {categories.flatMap(cat => cat.products).every(p => selectedProducts.has(p.id)) && 
               categories.flatMap(cat => cat.products).length > 0
                ? `Deselect All (${globalStats.totalProducts})`
                : `Select All Products (${globalStats.totalProducts})`
              }
            </Text>
          </TouchableOpacity>
        </View>

        {/* Bulk Actions */}
        {selectedProducts.size > 0 && (
          <View style={styles.bulkActions}>
            <Text style={styles.bulkActionsText}>{selectedProducts.size} products selected</Text>
            <TouchableOpacity 
              style={styles.bulkActionButton}
              onPress={handleBulkAIGeneration}
            >
              <Ionicons name="sparkles" size={16} color={theme.colors.background} />
              <Text style={styles.bulkActionButtonText}>Bulk Generate ({selectedProducts.size})</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.bulkActionButton, styles.deleteButton]}
              onPress={() => {
                if (selectedProducts.size === 0) return;
                
                const handleDelete = async () => {
                  try {
                    const productIds = Array.from(selectedProducts);
                    
                    // Delete associated media first
                    await supabase
                      .from('product_media')
                      .delete()
                      .in('product_id', productIds);
                    
                    // Delete products
                    const { error } = await supabase
                      .from('products')
                      .delete()
                      .in('id', productIds);
                    
                    if (error) throw error;
                    
                    alert(`✅ ${productIds.length} product(s) deleted successfully`);
                    setSelectedProducts(new Set());
                    fetchProducts();
                  } catch (error) {
                    alert('❌ Failed to delete: ' + (error instanceof Error ? error.message : 'Unknown error'));
                  }
                };
                
                if (window.confirm(`Delete ${selectedProducts.size} product(s)? This will also delete all associated media. This action cannot be undone.`)) {
                  handleDelete();
                }
              }}
            >
              <Ionicons name="trash" size={16} color={theme.colors.background} />
              <Text style={styles.bulkActionButtonText}>Delete</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.bulkActionButton, styles.clearButton]}
              onPress={() => setSelectedProducts(new Set())}
            >
              <Text style={[styles.bulkActionButtonText, { color: theme.colors.text }]}>Clear</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Categories */}
        <View style={styles.categoriesContainer}>
          {filteredCategories.map((category) => (
            <GlassCard key={category.category} style={styles.categoryCard}>
              <TouchableOpacity
                style={styles.categoryHeader}
                onPress={() => toggleCategory(category.category)}
              >
                <View style={styles.categoryHeaderLeft}>
                  <Ionicons 
                    name={expandedCategories.has(category.category) ? "chevron-down" : "chevron-forward"} 
                    size={20} 
                    color={theme.colors.text} 
                  />
                  {editingCategory === category.category ? (
                    <View style={styles.editCategoryContainer}>
                      <TextInput
                        style={styles.editCategoryInput}
                        value={newCategoryName}
                        onChangeText={setNewCategoryName}
                        autoFocus
                        placeholder="Category name..."
                        placeholderTextColor={theme.colors.textSecondary}
                        onSubmitEditing={() => handleRenameCategory(category.category, newCategoryName)}
                      />
                      <TouchableOpacity
                        style={styles.editCategorySaveButton}
                        onPress={() => handleRenameCategory(category.category, newCategoryName)}
                      >
                        <Ionicons name="checkmark" size={18} color={theme.colors.success} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.editCategoryCancelButton}
                        onPress={() => {
                          setEditingCategory(null);
                          setNewCategoryName('');
                        }}
                      >
                        <Ionicons name="close" size={18} color={theme.colors.error} />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <>
                      <Text style={styles.categoryName}>{category.category}</Text>
                      <TouchableOpacity
                        style={styles.editCategoryButton}
                        onPress={(e) => {
                          e.stopPropagation();
                          setEditingCategory(category.category);
                          setNewCategoryName(category.category);
                        }}
                      >
                        <Ionicons name="pencil" size={14} color={theme.colors.textSecondary} />
                      </TouchableOpacity>
                    </>
                  )}
                  <View style={styles.categoryBadge}>
                    <Text style={styles.categoryBadgeText}>{category.totalProducts}</Text>
                  </View>
                </View>
                
                <View style={styles.categoryStats}>
                  <View style={styles.categoryStatItem}>
                    <Text style={[styles.categoryStatNumber, { color: theme.colors.success }]}>
                      {category.forSale}
                    </Text>
                    <Text style={styles.categoryStatLabel}>For Sale</Text>
                  </View>
                  <View style={styles.categoryStatItem}>
                    <Text style={[styles.categoryStatNumber, { color: theme.colors.warning }]}>
                      {category.needContent}
                    </Text>
                    <Text style={styles.categoryStatLabel}>Need Content</Text>
                  </View>
                  <View style={styles.categoryStatItem}>
                    <Text style={[styles.categoryStatNumber, { color: theme.colors.info }]}>
                      {category.hasInputPhotos}
                    </Text>
                    <Text style={styles.categoryStatLabel}>Input Photos</Text>
                  </View>
                </View>
              </TouchableOpacity>

              {expandedCategories.has(category.category) && (
                <View style={styles.categoryContent}>
                  <View style={styles.categoryActions}>
                    <TouchableOpacity
                      style={styles.selectAllButton}
                      onPress={() => selectAllInCategory(category)}
                    >
                      <Ionicons 
                        name={category.products.every(p => selectedProducts.has(p.id)) ? "checkbox" : "square-outline"} 
                        size={16} 
                        color={theme.colors.primary} 
                      />
                      <Text style={styles.selectAllButtonText}>
                        Select All ({category.totalProducts})
                      </Text>
                    </TouchableOpacity>
                    
                    <TouchableOpacity
                      style={styles.selectNeedContentButton}
                      onPress={() => selectNeedContentInCategory(category)}
                    >
                      <Ionicons 
                        name={
                          category.products
                            .filter(p => p.marketing_status === 'needs_content')
                            .every(p => selectedProducts.has(p.id)) ? "checkbox" : "square-outline"
                        } 
                        size={16} 
                        color={theme.colors.warning} 
                      />
                      <Text style={styles.selectNeedContentButtonText}>
                        Need Content ({category.needContent})
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {category.products.map((product) => (
                    <View key={product.id} style={styles.productItemContainer}>
                      <TouchableOpacity
                        style={[
                          styles.productItem,
                          selectedProducts.has(product.id) && styles.productItemSelected
                        ]}
                        onPress={() => navigation.navigate('ProductDetail', { productId: product.id })}
                      >
                        {/* Left: Checkbox + Thumbnail */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <TouchableOpacity 
                            style={styles.productCheckbox}
                            onPress={(e) => {
                              e.stopPropagation();
                              toggleProductSelection(product.id);
                            }}
                          >
                            <Ionicons 
                              name={selectedProducts.has(product.id) ? "checkbox" : "square-outline"} 
                              size={20} 
                              color={theme.colors.primary} 
                            />
                          </TouchableOpacity>

                          <View style={styles.productThumbnailContainer}>
                            {product.thumbnail_url ? (
                              <Image 
                                source={{ uri: product.thumbnail_url }} 
                                style={styles.productThumbnail}
                                resizeMode="cover"
                              />
                            ) : (
                              <View style={styles.productThumbnailPlaceholder}>
                                <Ionicons name="image-outline" size={24} color={theme.colors.textSecondary} />
                              </View>
                            )}
                          </View>
                        </View>
                      
                        {/* Center: Info */}
                        <View style={{ flex: 1, gap: 6 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <Text style={styles.productSku}>{product.sku}</Text>
                            <Text style={styles.productName}>{product.name}</Text>
                            
                            {/* Batch dropdown inline */}
                            {projectBatches.length > 0 && (
                              <select
                                value={product.batch || ''}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  handleBatchChange(product.id, e.target.value);
                                }}
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  border: '1px solid #4A5568',
                                  backgroundColor: '#2D3748',
                                  color: '#FFA500',
                                  fontSize: '10px',
                                  cursor: 'pointer',
                                }}
                              >
                                <option value="">Batch?</option>
                                {projectBatches.map((batch) => (
                                  <option key={batch.name} value={batch.name}>
                                    {batch.name}
                                  </option>
                                ))}
                              </select>
                            )}
                            
                            <View style={[
                              styles.statusBadge,
                              { backgroundColor: product.marketing_status === 'needs_content' ? theme.colors.warning + '20' : theme.colors.success + '20' }
                            ]}>
                              <Text style={[
                                styles.statusBadgeText,
                                { color: product.marketing_status === 'needs_content' ? theme.colors.warning : theme.colors.success }
                              ]}>
                                {product.marketing_status === 'needs_content' ? 'Need Content' : 'Complete'}
                              </Text>
                            </View>
                          </View>
                          
                          <Text style={styles.productMetaText}>{product.sub_category} • {product.color}</Text>
                        </View>
                          
                        {/* Right: Progress */}
                        <View style={{ alignItems: 'flex-end', gap: 4 }}>
                          {((product.silo_images_needed || 0) + (product.lifestyle_images_needed || 0) > 0) && (
                            <View style={styles.contentRequirementsBox}>
                              <View style={styles.contentReqRow}>
                                <Text style={styles.contentReqLabel}>📦 SILO:</Text>
                                <Text style={[
                                  styles.contentReqValue,
                                  (product.product_images_count || 0) >= (product.silo_images_needed || 0) && styles.contentReqComplete
                                ]}>
                                  {product.product_images_count || 0}/{product.silo_images_needed || 0}
                                </Text>
                              </View>
                              <View style={styles.contentReqRow}>
                                <Text style={styles.contentReqLabel}>🎨 LIFESTYLE:</Text>
                                <Text style={[
                                  styles.contentReqValue,
                                  (product.lifestyle_images_count || 0) >= (product.lifestyle_images_needed || 0) && styles.contentReqComplete
                                ]}>
                                  {product.lifestyle_images_count || 0}/{product.lifestyle_images_needed || 0}
                                </Text>
                              </View>
                              <Text style={styles.contentReqTotal}>
                                Total: {(product.product_images_count || 0) + (product.lifestyle_images_count || 0)}/
                                {(product.silo_images_needed || 0) + (product.lifestyle_images_needed || 0)}
                              </Text>
                            </View>
                          )}
                          
                          {/* Generate button for products needing content */}
                          {product.marketing_status === 'needs_content' && (
                            <TouchableOpacity
                              style={styles.productGenerateButton}
                              onPress={async (e) => {
                                e.stopPropagation();
                                
                                // Fetch input photos for this product
                                console.log(`📸 Fetching input photos for product ${product.id}...`);
                                const { data: inputPhotos, error } = await supabase
                                  .from('product_media')
                                  .select('file_url, file_name')
                                  .eq('product_id', product.id)
                                  .eq('media_type', 'input_photo');
                                
                                if (error) {
                                  console.error('Error fetching input photos:', error);
                                }
                                
                                const inputImages = inputPhotos?.map(photo => photo.file_url) || [];
                                console.log(`✅ Found ${inputImages.length} input photos`);
                                
                                navigation.navigate('AIContent', {
                                  bulkProducts: [{
                                    ...product,
                                    inputImages // ✅ Add input photos
                                  }],
                                  mode: 'single'
                                });
                              }}
                            >
                              <Ionicons name="sparkles" size={14} color={theme.colors.background} />
                              <Text style={styles.productGenerateButtonText}>Generate</Text>
                            </TouchableOpacity>
                          )}
                          
                          <Ionicons 
                            name="chevron-forward" 
                            size={20} 
                            color={theme.colors.textSecondary} 
                          />
                        </View>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </GlassCard>
          ))}
        </View>

        {/* CSV Import Dialog - FIXED SCROLLABILITY */}
        {showImportDialog && (
          <View style={styles.importDialogOverlay}>
            <View style={styles.importDialog}>
              <GlassCard style={styles.importDialogCard}>
                <View style={styles.importDialogHeader}>
                  <Text style={styles.importDialogTitle}>Import Products from CSV</Text>
                  <TouchableOpacity 
                    style={styles.closeDialogButton}
                    onPress={() => {
                      setShowImportDialog(false);
                      setCsvData('');
                    }}
                  >
                    <Ionicons name="close" size={24} color={theme.colors.text} />
                  </TouchableOpacity>
                </View>

                <ScrollView 
                  style={styles.importDialogScrollContent} 
                  showsVerticalScrollIndicator={true}
                  contentContainerStyle={styles.importDialogScrollContainer}
                >
                  <Text style={styles.importDialogDescription}>
                    Paste your CSV data below or upload a file.{'\n'}
                    {'\n'}
                    <Text style={{ fontWeight: 'bold' }}>Required columns:</Text> sku, name{'\n'}
                    <Text style={{ fontWeight: 'bold' }}>Optional columns:</Text> description, category, subcategory, color, status{'\n'}
                    {'\n'}
                    <Text style={{ fontWeight: 'bold' }}>Example format:</Text>{'\n'}
                    sku,name,description,category,subcategory,color,status{'\n'}
                    SKU001,T-Shirt,Cotton t-shirt,Clothing,Shirts,White,for_sale{'\n'}
                    SKU002,Jeans,Denim jeans,Clothing,Pants,Blue,for_sale
                  </Text>

                  {/* File Upload Button */}
                  <TouchableOpacity 
                    style={styles.fileUploadButton}
                    onPress={() => {
                      const input = document.createElement('input');
                      input.type = 'file';
                      input.accept = '.csv,.txt';
                      input.onchange = (e: any) => {
                        const file = e.target.files[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (e: any) => {
                            setCsvData(e.target.result);
                          };
                          reader.readAsText(file);
                        }
                      };
                      input.click();
                    }}
                  >
                    <Ionicons name="document-attach-outline" size={20} color={theme.colors.primary} />
                    <Text style={styles.fileUploadButtonText}>📁 Choose CSV File</Text>
                  </TouchableOpacity>

                  <Text style={styles.orDivider}>OR</Text>

                  <TextInput
                    style={styles.csvTextInput}
                    value={csvData}
                    onChangeText={(text) => {
                      console.log('📝 CSV text changed, length:', text.length);
                      setCsvData(text);
                    }}
                    placeholder="Paste CSV data here...&#10;Example:&#10;sku,name,category&#10;SKU001,T-Shirt,Clothing&#10;SKU002,Jeans,Clothing"
                    placeholderTextColor={theme.colors.textSecondary}
                    multiline
                    numberOfLines={12}
                    textAlignVertical="top"
                  />
                  
                  {/* Debug info */}
                  {csvData.length > 0 && (
                    <Text style={styles.debugText}>
                      📊 Data length: {csvData.length} characters
                    </Text>
                  )}

                  {/* Advanced Import Links */}
                  <TouchableOpacity 
                    style={styles.advancedImportLink}
                    onPress={() => {
                      setShowImportDialog(false);
                      navigation.navigate('BulkImport', {
                        projectId: projectId,
                        onComplete: () => {
                          console.log('🔄 Import complete, refreshing product list...');
                          fetchProducts();
                        }
                      });
                    }}
                  >
                    <Ionicons name="layers-outline" size={16} color={theme.colors.secondary} />
                    <Text style={styles.advancedImportLinkText}>
                      Advanced CSV/Excel Import →
                    </Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity 
                    style={styles.advancedImportLink}
                    onPress={() => {
                      setShowImportDialog(false);
                      navigation.navigate('PDFImport');
                    }}
                  >
                    <Ionicons name="document-text-outline" size={16} color={theme.colors.info} />
                    <Text style={[styles.advancedImportLinkText, { color: theme.colors.info }]}>
                      Import PDF Spec Sheets (CK, Nike, etc.) →
                    </Text>
                  </TouchableOpacity>
                </ScrollView>

                {/* Fixed Footer Buttons */}
                <View style={styles.importDialogFooter}>
                  <TouchableOpacity 
                    style={styles.importCancelButton}
                    onPress={() => {
                      setShowImportDialog(false);
                      setCsvData('');
                    }}
                  >
                    <Text style={styles.importCancelButtonText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={[styles.importConfirmButton, (isImporting || !csvData.trim()) && styles.importButtonDisabled]}
                    onPress={() => {
                      console.log('🔥 Import button pressed!');
                      console.log('📋 CSV Data length:', csvData.length);
                      console.log('📋 CSV Data preview:', csvData.substring(0, 100));
                      handleCSVImport();
                    }}
                    disabled={isImporting || !csvData.trim()}
                  >
                    <Ionicons 
                      name={isImporting ? "sync-outline" : "cloud-upload-outline"} 
                      size={20} 
                      color={theme.colors.background} 
                    />
                    <Text style={styles.importConfirmButtonText}>
                      {isImporting ? 'Importing...' : 'Import Products'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </GlassCard>
            </View>
          </View>
        )}

        {/* Export Filter Modal */}
        <ExportFilterModal
          visible={showExportDialog}
          onClose={() => setShowExportDialog(false)}
          onExport={handleExportWithFilters}
          imageTypes={exportImageTypes}
          onImageTypesChange={setExportImageTypes}
          validationStatus={exportValidationStatus}
          onValidationStatusChange={setExportValidationStatus}
          allCategories={categories.map(c => c.category)}
          allBatches={Array.from(new Set(categories.flatMap(c => c.products.map(p => p.batch).filter(Boolean))))}
          allProducts={categories.flatMap(c => c.products).map(p => ({ id: p.id, sku: p.sku, name: p.name }))}
          excludedCategories={exportExcludedCategories}
          excludedBatches={exportExcludedBatches}
          excludedProducts={exportExcludedProducts}
          onExcludedCategoriesChange={setExportExcludedCategories}
          onExcludedBatchesChange={setExportExcludedBatches}
          onExcludedProductsChange={setExportExcludedProducts}
          totalProducts={categories.flatMap(c => c.products).length}
          totalImages={categories.flatMap(c => c.products).reduce((sum, p) => sum + p.product_images_count + p.lifestyle_images_count, 0)}
          isExporting={isExporting}
        />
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    ...theme.typography.bodyLarge,
    color: theme.colors.text,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  },
  backButton: {
    marginRight: theme.spacing.md,
  },
  headerTitle: {
    ...theme.typography.h1,
    color: theme.colors.text,
  },
  headerSubtitle: {
    fontSize: 12,
    color: theme.colors.textMuted,
    marginTop: 4,
  },
  headerActions: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  importButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing.xs,
  },
  importButtonText: {
    ...theme.typography.bodySmall,
    color: theme.colors.secondary,
    fontWeight: '600',
  },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing.xs,
    borderWidth: 1,
    borderColor: theme.colors.success + '40',
  },
  exportButtonText: {
    ...theme.typography.bodySmall,
    color: theme.colors.success,
    fontWeight: '600',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing.xs,
  },
  addButtonText: {
    ...theme.typography.bodySmall,
    color: theme.colors.background,
    fontWeight: '600',
  },
  globalStats: {
    flexDirection: 'row',
    paddingHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.md,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    ...theme.typography.h2,
    color: theme.colors.text,
    fontWeight: 'bold',
  },
  statLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: theme.spacing.xs,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    marginHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...theme.typography.body,
    color: theme.colors.text,
  },
  bulkActions: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary + '20',
    marginHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing.sm,
  },
  bulkActionsText: {
    ...theme.typography.bodySmall,
    color: theme.colors.primary,
    fontWeight: '600',
    flex: 1,
  },
  bulkActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.sm,
    gap: theme.spacing.xs,
  },
  bulkActionButtonText: {
    ...theme.typography.caption,
    color: theme.colors.background,
    fontWeight: '600',
  },
  clearButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: theme.colors.text,
  },
  deleteButton: {
    backgroundColor: theme.colors.error,
  },
  categoriesContainer: {
    flex: 1,
    paddingHorizontal: theme.spacing.lg,
  },
  categoryCard: {
    marginBottom: theme.spacing.md,
    overflow: 'hidden',
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: theme.spacing.md,
  },
  categoryHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    flex: 1,
  },
  categoryName: {
    ...theme.typography.h3,
    color: theme.colors.text,
    fontWeight: '600',
  },
  editCategoryButton: {
    padding: theme.spacing.xs,
    marginLeft: theme.spacing.sm,
    opacity: 0.6,
  },
  editCategoryContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    flex: 1,
  },
  editCategoryInput: {
    ...theme.typography.h3,
    color: theme.colors.text,
    fontWeight: '600',
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    minWidth: 200,
  },
  editCategorySaveButton: {
    padding: theme.spacing.xs,
  },
  editCategoryCancelButton: {
    padding: theme.spacing.xs,
  },
  categoryBadge: {
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 2,
    minWidth: 24,
    alignItems: 'center',
  },
  categoryBadgeText: {
    ...theme.typography.caption,
    color: theme.colors.background,
    fontWeight: 'bold',
    fontSize: 10,
  },
  categoryStats: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  categoryStatItem: {
    alignItems: 'center',
  },
  categoryStatNumber: {
    ...theme.typography.body,
    fontWeight: 'bold',
  },
  categoryStatLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontSize: 9,
  },
  categoryContent: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.glassBorder,
    paddingTop: theme.spacing.md,
  },
  categoryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  selectAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: theme.spacing.xs,
  },
  selectAllButtonText: {
    ...theme.typography.bodySmall,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  selectAllGlobalContainer: {
    marginHorizontal: theme.spacing.md,
    marginTop: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  selectAllGlobalButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: theme.spacing.sm,
    backgroundColor: theme.colors.primary + '10',
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.primary + '30',
    gap: theme.spacing.sm,
  },
  selectAllGlobalButtonText: {
    ...theme.typography.body,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  selectNeedContentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: theme.spacing.xs,
    marginLeft: theme.spacing.sm,
  },
  selectNeedContentButtonText: {
    ...theme.typography.bodySmall,
    color: theme.colors.warning,
    fontWeight: '600',
  },
  generateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.sm,
    gap: theme.spacing.xs,
  },
  generateButtonText: {
    ...theme.typography.caption,
    color: theme.colors.background,
    fontWeight: '600',
  },
  productGenerateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.borderRadius.sm,
    gap: 4,
    marginLeft: 8,
  },
  productGenerateButtonText: {
    fontSize: 11,
    color: theme.colors.background,
    fontWeight: '600',
  },
  productItemContainer: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  productItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.sm,
    backgroundColor: 'transparent',
  },
  productItemSelected: {
    backgroundColor: theme.colors.primary + '10',
  },
  productCheckbox: {
    marginRight: theme.spacing.xs,
  },
  productInfo: {
    flex: 1,
  },
  productHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.xs,
  },
  productSku: {
    ...theme.typography.bodySmall,
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  statusBadge: {
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 2,
    borderRadius: theme.borderRadius.sm,
  },
  statusBadgeText: {
    ...theme.typography.caption,
    fontWeight: '600',
    fontSize: 9,
  },
  productName: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.xs,
  },
  batchSelectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 4,
  },
  batchLabel: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    fontWeight: '500',
  },
  productMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  productMetaText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  productIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  campaignBadge: {
    backgroundColor: theme.colors.info,
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    minWidth: 16,
    alignItems: 'center',
  },
  campaignBadgeText: {
    ...theme.typography.caption,
    color: theme.colors.background,
    fontWeight: 'bold',
    fontSize: 8,
  },
  productChevron: {
    marginLeft: theme.spacing.sm,
  },
  // Product Thumbnail Styles
  productThumbnailContainer: {
    width: 40,
    height: 40,
    borderRadius: theme.borderRadius.sm,
    overflow: 'hidden',
    marginRight: theme.spacing.sm,
  },
  productThumbnail: {
    width: '100%',
    height: '100%',
  },
  productThumbnailPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: theme.colors.glass,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  // Enhanced Media Counts Styles
  productMediaCounts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  mediaCountItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  mediaCountText: {
    ...theme.typography.caption,
    fontSize: 9,
    fontWeight: '600',
  },
  // Import Dialog Styles
  importDialogOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  importDialog: {
    width: '90%',
    maxWidth: 600,
    maxHeight: '85%',
    backgroundColor: 'transparent',
  },
  importDialogCard: {
    flex: 1,
    padding: 0,
    overflow: 'hidden',
  },
  importDialogHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.xl,
    paddingTop: theme.spacing.xl,
    paddingBottom: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  closeDialogButton: {
    padding: theme.spacing.xs,
  },
  importDialogScrollContent: {
    flex: 1,
  },
  importDialogScrollContainer: {
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.lg,
  },
  importDialogTitle: {
    ...theme.typography.h2,
    color: theme.colors.text,
    fontWeight: '600',
  },
  importDialogDescription: {
    ...theme.typography.bodySmall,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.lg,
    lineHeight: 20,
  },
  orDivider: {
    ...theme.typography.bodySmall,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    marginVertical: theme.spacing.md,
    fontWeight: '600',
  },
  csvTextInput: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    ...theme.typography.bodySmall,
    color: theme.colors.text,
    minHeight: 150,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  advancedImportLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    marginTop: theme.spacing.lg,
    backgroundColor: theme.colors.secondary + '10',
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.secondary + '40',
    gap: theme.spacing.xs,
  },
  advancedImportLinkText: {
    ...theme.typography.bodySmall,
    color: theme.colors.secondary,
    fontWeight: '600',
  },
  importDialogFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.lg,
    borderTopWidth: 1,
    borderTopColor: theme.colors.glassBorder,
  },
  importCancelButton: {
    flex: 1,
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  importCancelButtonText: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
  },
  importConfirmButton: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
  },
  importConfirmButtonText: {
    ...theme.typography.body,
    color: theme.colors.background,
    fontWeight: '600',
  },
  importButtonDisabled: {
    opacity: 0.5,
  },
  debugText: {
    ...theme.typography.caption,
    color: theme.colors.info,
    marginTop: theme.spacing.xs,
    fontWeight: '600',
    textAlign: 'center',
  },
  fileUploadButton: {
    backgroundColor: theme.colors.primary + '20',
    borderWidth: 2,
    borderColor: theme.colors.primary,
    borderStyle: 'dashed',
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.lg,
    alignItems: 'center',
    marginVertical: theme.spacing.sm,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
  fileUploadButtonText: {
    ...theme.typography.body,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  
  // Content Requirements Box Styles
  contentRequirementsBox: {
    marginTop: 8,
    padding: 8,
    backgroundColor: 'rgba(59, 130, 246, 0.08)',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.2)',
  },
  contentReqRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  contentReqLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  contentReqValue: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.warning,
  },
  contentReqComplete: {
    color: theme.colors.success,
  },
  contentReqTotalRow: {
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  contentReqTotal: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.primary,
    textAlign: 'center',
  },
  contentProgress: {
    marginTop: 8,
  },
  contentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  contentLabel: {
    fontSize: 10,
    color: theme.colors.textSecondary,
  },
  contentValue: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.warning,
  },
  contentValueComplete: {
    color: theme.colors.success,
  },
  contentTotalRow: {
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  contentTotalLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.text,
  },
  contentTotalValue: {
    fontSize: 12,
    fontWeight: '700',
  },
});

export default ProductManagementScreen;