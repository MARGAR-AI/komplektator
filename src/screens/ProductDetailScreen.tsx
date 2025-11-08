import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Image,
  Platform,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { StackNavigationProp } from '@react-navigation/stack';
import { RouteProp } from '@react-navigation/native';
import { useFocusEffect } from '@react-navigation/native';
import { RootStackParamList } from '../types/navigation';
import { GlassCard } from '../components/GlassCard';
import { theme } from '../constants/theme';
import { supabase } from '../../supabase-config';
import * as ImagePicker from 'expo-image-picker';
import { categoryPromptingService } from '../services/CategoryPromptingService';

type Props = {
  navigation: StackNavigationProp<RootStackParamList, 'ProductDetail'>;
  route: RouteProp<RootStackParamList, 'ProductDetail'>;
};

interface ProductDetail {
  id?: string;
  sku: string;
  name: string;
  customer_description: string;
  technical_description: string;
  big_category: string;
  sub_category: string;
  color: string;
  material_composition: string;
  composal_list: string[];
  sale_status: string;
  website_links: string[];
  technical_document_url: string;
  created_at?: string;
  updated_at?: string;
}

interface ProductMedia {
  id: string;
  product_id?: string;
  media_type: string;
  file_url: string;
  file_name: string;
  file_size?: number;
  mime_type?: string;
  is_main: boolean;
  alt_text?: string;
  tags?: string[];
  sort_order?: number;
  metadata?: any;
  created_at?: string;
  uploaded_by?: string;
  // Validation fields
  content_type?: string;
  silo_angle?: string;
  validation_status?: string;
  validated_by_pm?: string;
  pm_validated_at?: string;
  rejection_reason?: string;
  version_number?: number;
  parent_media_id?: string;
}

interface ProductSize {
  id: string;
  product_id?: string;
  size_name: string;
  size_category: string;
  dimensions?: any;
  weight?: number;
  is_available: boolean;
  stock_quantity: number;
  created_at?: string;
}

// Size Dialog Component
interface SizeDialogProps {
  visible: boolean;
  size: ProductSize | null;
  onSave: (sizeData: Partial<ProductSize>) => void;
  onCancel: () => void;
}

const SizeDialog: React.FC<SizeDialogProps> = ({ visible, size, onSave, onCancel }) => {
  const [formData, setFormData] = useState({
    size_name: '',
    size_category: '',
    weight: '',
    stock_quantity: '',
    is_available: true,
  });

  useEffect(() => {
    if (size) {
      setFormData({
        size_name: size.size_name,
        size_category: size.size_category || '',
        weight: size.weight ? size.weight.toString() : '',
        stock_quantity: size.stock_quantity.toString(),
        is_available: size.is_available,
      });
    } else {
      setFormData({
        size_name: '',
        size_category: '',
        weight: '',
        stock_quantity: '0',
        is_available: true,
      });
    }
  }, [size, visible]);

  const handleSave = () => {
    if (!formData.size_name.trim()) {
      Alert.alert('Validation Error', 'Size name is required');
      return;
    }

    const sizeData: Partial<ProductSize> = {
      size_name: formData.size_name.trim(),
      size_category: formData.size_category.trim(),
      weight: formData.weight ? parseFloat(formData.weight) : 0,
      stock_quantity: parseInt(formData.stock_quantity) || 0,
      is_available: formData.is_available,
    };

    onSave(sizeData);
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={sizeDialogStyles.overlay}>
        <View style={sizeDialogStyles.dialog}>
          <GlassCard style={sizeDialogStyles.content}>
            <Text style={sizeDialogStyles.title}>
              {size ? 'Edit Size' : 'Add New Size'}
            </Text>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={sizeDialogStyles.inputGroup}>
                <Text style={sizeDialogStyles.label}>Size Name *</Text>
                <TextInput
                  style={sizeDialogStyles.input}
                  value={formData.size_name || ''}
                  onChangeText={(text) => setFormData(prev => ({ ...prev, size_name: text }))}
                  placeholder="e.g., S, M, L, XL, 32, 34"
                  placeholderTextColor={theme.colors.textSecondary}
                />
              </View>

              <View style={sizeDialogStyles.inputGroup}>
                <Text style={sizeDialogStyles.label}>Category</Text>
                <TextInput
                  style={sizeDialogStyles.input}
                  value={formData.size_category || ''}
                  onChangeText={(text) => setFormData(prev => ({ ...prev, size_category: text }))}
                  placeholder="e.g., clothing, shoes, accessories"
                  placeholderTextColor={theme.colors.textSecondary}
                />
              </View>

              <View style={sizeDialogStyles.row}>
                <View style={[sizeDialogStyles.inputGroup, { flex: 1, marginRight: theme.spacing.sm }]}>
                  <Text style={sizeDialogStyles.label}>Weight (g)</Text>
                  <TextInput
                    style={sizeDialogStyles.input}
                    value={formData.weight || ''}
                    onChangeText={(text) => setFormData(prev => ({ ...prev, weight: text }))}
                    placeholder="0"
                    placeholderTextColor={theme.colors.textSecondary}
                    keyboardType="numeric"
                  />
                </View>

                <View style={[sizeDialogStyles.inputGroup, { flex: 1, marginLeft: theme.spacing.sm }]}>
                  <Text style={sizeDialogStyles.label}>Stock Quantity</Text>
                  <TextInput
                    style={sizeDialogStyles.input}
                    value={formData.stock_quantity}
                    onChangeText={(text) => setFormData(prev => ({ ...prev, stock_quantity: text }))}
                    placeholder="0"
                    placeholderTextColor={theme.colors.textSecondary}
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <View style={sizeDialogStyles.inputGroup}>
                <Text style={sizeDialogStyles.label}>Availability</Text>
                <View style={sizeDialogStyles.availabilityRow}>
                  <TouchableOpacity
                    style={[
                      sizeDialogStyles.availabilityButton,
                      formData.is_available && sizeDialogStyles.availabilityButtonActive
                    ]}
                    onPress={() => setFormData(prev => ({ ...prev, is_available: true }))}
                  >
                    <Text style={[
                      sizeDialogStyles.availabilityButtonText,
                      formData.is_available && sizeDialogStyles.availabilityButtonTextActive
                    ]}>Available</Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity
                    style={[
                      sizeDialogStyles.availabilityButton,
                      !formData.is_available && sizeDialogStyles.availabilityButtonActive
                    ]}
                    onPress={() => setFormData(prev => ({ ...prev, is_available: false }))}
                  >
                    <Text style={[
                      sizeDialogStyles.availabilityButtonText,
                      !formData.is_available && sizeDialogStyles.availabilityButtonTextActive
                    ]}>Out of Stock</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>

            <View style={sizeDialogStyles.buttonRow}>
              <TouchableOpacity style={sizeDialogStyles.cancelButton} onPress={onCancel}>
                <Text style={sizeDialogStyles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity style={sizeDialogStyles.saveButton} onPress={handleSave}>
                <Text style={sizeDialogStyles.saveButtonText}>
                  {size ? 'Update' : 'Add'} Size
                </Text>
              </TouchableOpacity>
            </View>
          </GlassCard>
        </View>
      </View>
    </Modal>
  );
};

const ProductDetailScreen: React.FC<Props> = ({ navigation, route }) => {
  const { productId, mode, projectId: routeProjectId } = route.params;
  const isCreateMode = mode === 'create';
  
  console.log('📋 ProductDetailScreen params:', { productId, mode, projectId: routeProjectId });

  const [product, setProduct] = useState<ProductDetail>({
    sku: '',
    name: '',
    customer_description: '',
    technical_description: '',
    big_category: '',
    sub_category: '',
    color: '',
    material_composition: '',
    composal_list: [],
    sale_status: 'for_sale',
    website_links: [],
    technical_document_url: '',
  });

  const [productMedia, setProductMedia] = useState<ProductMedia[]>([]);
  const [productSizes, setProductSizes] = useState<ProductSize[]>([]);
  const [isLoading, setIsLoading] = useState(!isCreateMode);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('details');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showSizeDialog, setShowSizeDialog] = useState(false);
  const [editingSize, setEditingSize] = useState<ProductSize | null>(null);
  
  // Expandable media sections state
  const [expandedMediaSections, setExpandedMediaSections] = useState<{
    inputPhotos: boolean;
    productImages: boolean;
    lifestyleImages: boolean;
  }>({
    inputPhotos: true, // Start with input photos expanded
    productImages: false,
    lifestyleImages: true, // Start with lifestyle images expanded
  });
  
  // Media validation filter
  const [mediaValidationFilter, setMediaValidationFilter] = useState<'all' | 'validated' | 'intermediate' | 'rejected'>('all');

  // Image viewer state
  const [imageViewer, setImageViewer] = useState<{
    visible: boolean;
    currentIndex: number;
    images: ProductMedia[];
  }>({
    visible: false,
    currentIndex: 0,
    images: [],
  });

  // Track unsaved changes
  useEffect(() => {
    if (isCreateMode && (product.sku || product.name)) {
      setHasUnsavedChanges(true);
    }
  }, [product.sku, product.name, isCreateMode]);

  // Toggle expanded media sections
  const toggleMediaSection = (section: keyof typeof expandedMediaSections) => {
    setExpandedMediaSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  // Open image in canvas for editing
  const openImageInCanvas = (media: ProductMedia) => {
    console.log('🎨 Opening image in canvas:', media.file_name);
    
    // Navigate to Review screen with the selected image
    navigation.navigate('Review', {
      projectId: `product-${productId}-${media.id}`,
      projectName: `${product.name || 'Product'} - ${media.file_name}`,
      imageUrl: media.file_url,
      // Pass product context for saving versions back
      productContext: {
        productId: productId || '',
        originalMediaId: media.id,
        mediaType: media.media_type,
        productName: product.name
      }
    });
  };

  // Open image in full-size viewer
  const openImageViewer = (media: ProductMedia, mediaType: string) => {
    const imagesOfType = productMedia.filter(m => m.media_type === mediaType);
    const currentIndex = imagesOfType.findIndex(m => m.id === media.id);
    
    setImageViewer({
      visible: true,
      currentIndex: Math.max(0, currentIndex),
      images: imagesOfType,
    });
  };

  // Navigate to previous image in viewer
  const previousImage = () => {
    setImageViewer(prev => ({
      ...prev,
      currentIndex: prev.currentIndex > 0 ? prev.currentIndex - 1 : prev.images.length - 1,
    }));
  };

  // Navigate to next image in viewer
  const nextImage = () => {
    setImageViewer(prev => ({
      ...prev,
      currentIndex: prev.currentIndex < prev.images.length - 1 ? prev.currentIndex + 1 : 0,
    }));
  };

  // Close image viewer
  const closeImageViewer = () => {
    setImageViewer({
      visible: false,
      currentIndex: 0,
      images: [],
    });
  };

  // Fetch product data
  const fetchProductData = useCallback(async () => {
    if (isCreateMode || !productId) return;

    try {
      setIsLoading(true);

      // Fetch product details
      const { data: productData, error: productError } = await supabase
        .from('products')
        .select('*')
        .eq('id', productId)
        .single();

      if (productError) throw productError;
      
      // Ensure arrays are not null
      const safeProductData = {
        ...productData,
        composal_list: productData.composal_list || [],
        website_links: productData.website_links || [],
      };
      setProduct(safeProductData);

      // Fetch product media
      const { data: mediaData, error: mediaError } = await supabase
        .from('product_media')
        .select('*')
        .eq('product_id', productId)
        .order('sort_order');

      if (mediaError) throw mediaError;
      setProductMedia(mediaData || []);
      console.log('📸 Loaded product media:', (mediaData || []).length, 'items');
      console.log('🎨 Lifestyle images:', (mediaData || []).filter(m => m.media_type === 'lifestyle_image').length);

      // Fetch product sizes
      const { data: sizesData, error: sizesError } = await supabase
        .from('product_sizes')
        .select('*')
        .eq('product_id', productId)
        .order('size_name');

      if (sizesError) throw sizesError;
      setProductSizes(sizesData || []);

    } catch (error) {
      console.error('Error fetching product:', error);
      Alert.alert('Error', 'Failed to load product details');
    } finally {
      setIsLoading(false);
    }
  }, [productId, isCreateMode]);

  useEffect(() => {
    fetchProductData();
  }, [fetchProductData]);

  // Refresh data when screen comes into focus (e.g., returning from bulk generation)
  useFocusEffect(
    useCallback(() => {
      if (productId) {
        console.log('🔄 Screen focused, refreshing product data...');
        fetchProductData();
      }
    }, [productId, fetchProductData])
  );

  // Save product
  const handleSave = useCallback(async (): Promise<string | null> => {
    if (!product.sku || !product.name) {
      Alert.alert('Validation Error', 'SKU and Name are required fields');
      return null;
    }

    try {
      setIsSaving(true);

      if (isCreateMode || !product.id) {
        // Create new product
        console.log('💾 Creating new product...');
        console.log('📂 Project ID for new product:', routeProjectId || 'none');
        
        const { data, error } = await supabase
          .from('products')
          .insert([{
            sku: product.sku,
            name: product.name,
            customer_description: product.customer_description || null,
            technical_description: product.technical_description || null,
            big_category: product.big_category || null,
            sub_category: product.sub_category || null,
            color: product.color || null,
            material_composition: product.material_composition || null,
            composal_list: product.composal_list.length > 0 ? product.composal_list : null,
            sale_status: product.sale_status || 'for_sale',
            website_links: product.website_links.length > 0 ? product.website_links : null,
            technical_document_url: product.technical_document_url || null,
            project_id: routeProjectId || null, // ✅ Assign to project if coming from ProductManagementScreen
          }])
          .select()
          .single();

        if (error) {
          console.error('Supabase error:', error);
          // Check for duplicate SKU error
          if (error.code === '23505' || error.message?.includes('duplicate') || error.message?.includes('unique')) {
            Alert.alert(
              'Duplicate SKU', 
              `⚠️ A product with SKU "${product.sku}" already exists.\n\nPlease use a different SKU.`,
              [{ text: 'OK', style: 'default' }]
            );
            return null;
          }
          throw error;
        }

        console.log('✅ Product created with ID:', data.id);
        
        // Update the local product with the created product data
        setProduct(prev => ({ ...prev, id: data.id }));
        
        // Clear unsaved changes flag
        setHasUnsavedChanges(false);

        // Don't show alert if called from image upload (silent save)
        if (!isSaving) {
          Alert.alert('Success', 'Product created successfully!', [
            { text: 'Continue Editing', style: 'default' },
            { text: 'Back to List', onPress: () => navigation.goBack() }
          ]);
        }
        
        return data.id;
      } else {
        // Update existing product
        const updateData = {
          sku: product.sku,
          name: product.name,
          customer_description: product.customer_description || null,
          technical_description: product.technical_description || null,
          big_category: product.big_category || null,
          sub_category: product.sub_category || null,
          color: product.color || null,
          material_composition: product.material_composition || null,
          composal_list: product.composal_list.length > 0 ? product.composal_list : null,
          sale_status: product.sale_status || 'for_sale',
          website_links: product.website_links.length > 0 ? product.website_links : null,
          technical_document_url: product.technical_document_url || null,
          updated_at: new Date().toISOString(),
        };
        
        console.log('🔄 Updating product with data:', updateData);
        
        // Use product.id (from state) instead of productId (from route params)
        // because after auto-save, product.id is set but productId might still be undefined
        const idToUpdate = product.id || productId;
        
        if (!idToUpdate) {
          throw new Error('Cannot update product: no ID available');
        }
        
        console.log('🆔 Updating product ID:', idToUpdate);
        
        const { error } = await supabase
          .from('products')
          .update(updateData)
          .eq('id', idToUpdate);

        if (error) {
          console.error('Supabase error:', error);
          throw error;
        }

        console.log('✅ Product updated successfully in database');
        
        // Don't show alert if called from image upload (silent save)
        if (!isSaving) {
          Alert.alert(
            'Product Updated', 
            `✅ Product "${product.name}" updated successfully!\n💾 All changes saved to database`,
            [{ text: 'Great!', style: 'default' }]
          );
        }
        
        return idToUpdate;
      }

    } catch (error) {
      console.error('Error saving product:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      Alert.alert('Error', `Failed to save product: ${errorMessage}`);
      return null;
    } finally {
      setIsSaving(false);
    }
  }, [product, isCreateMode, productId, navigation, isSaving]);

  // Handle back navigation with unsaved changes warning
  const handleBackPress = useCallback(() => {
    if (hasUnsavedChanges && !product.id) {
      Alert.alert(
        'Unsaved Changes',
        '⚠️ You have unsaved changes. Do you want to save before leaving?',
        [
          { 
            text: 'Discard', 
            style: 'destructive',
            onPress: () => navigation.goBack()
          },
          { 
            text: 'Save & Exit', 
            onPress: async () => {
              const savedId = await handleSave();
              if (savedId) {
                navigation.goBack();
              }
            }
          },
          { text: 'Cancel', style: 'cancel' }
        ]
      );
    } else {
      navigation.goBack();
    }
  }, [hasUnsavedChanges, product.id, navigation, handleSave]);

  // Add image
  const handleAddImage = useCallback(async (mediaType: string) => {
    // If product doesn't have an ID yet, save it first
    let currentProductId = product.id;
    if (!currentProductId) {
      console.log('⚠️ Product not saved yet, saving first...');
      const savedProductId = await handleSave();
      if (!savedProductId) {
        Alert.alert('Error', 'Please fill in required fields (SKU and Name) before uploading images');
        return;
      }
      console.log('✅ Product saved with ID:', savedProductId);
      currentProductId = savedProductId;
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        console.log(`🔄 Starting image upload process for ${result.assets.length} images...`);
        console.log(`📂 Product ID for upload: ${currentProductId}`);
        
        for (let i = 0; i < result.assets.length; i++) {
          const asset = result.assets[i];
          
          try {
            // Generate unique filename - FIXED: Don't use URI for filename
            let fileExtension = 'jpg'; // Default
            
            if (asset.uri.startsWith('data:')) {
              // Extract extension from MIME type for data URIs
              const mimeType = asset.uri.split(';')[0].split(':')[1];
              if (mimeType === 'image/jpeg') fileExtension = 'jpg';
              else if (mimeType === 'image/png') fileExtension = 'png';
              else if (mimeType === 'image/webp') fileExtension = 'webp';
              else if (mimeType === 'image/gif') fileExtension = 'gif';
            } else if (asset.uri.includes('.')) {
              // Only extract extension if there's a dot in the URI (actual file path)
              const uriParts = asset.uri.split('.');
              const lastPart = uriParts[uriParts.length - 1].toLowerCase();
              // Check if it's a valid extension (not a UUID or blob URL)
              if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(lastPart.split('?')[0])) {
                fileExtension = lastPart.split('?')[0];
              }
            }
            
            // Use timestamp + index for filename (never use URI)
            const fileName = `${Date.now()}_${i}.${fileExtension}`;
            const filePath = `products/${currentProductId}/${mediaType}/${fileName}`;
            
            console.log(`📤 Uploading ${fileName} to ${filePath}...`);
            console.log('📋 Asset URI type:', asset.uri.startsWith('data:') ? 'Data URI' : 'File URI');
            
            // Convert image URI to blob for upload
            let blob: Blob;
            
            if (asset.uri.startsWith('data:')) {
              // Handle data URI (base64) - convert manually
              console.log('🔄 Converting data URI to blob...');
              const base64Data = asset.uri.split(',')[1];
              const mimeType = asset.uri.split(';')[0].split(':')[1];
              
              // Convert base64 to binary
              const binaryString = atob(base64Data);
              const bytes = new Uint8Array(binaryString.length);
              for (let j = 0; j < binaryString.length; j++) {
                bytes[j] = binaryString.charCodeAt(j);
              }
              
              blob = new Blob([bytes], { type: mimeType });
              console.log('✅ Blob created:', blob.size, 'bytes, type:', blob.type);
            } else {
              // Handle file URI (mobile) or HTTP URI
              console.log('🔄 Fetching file URI...');
              const response = await fetch(asset.uri);
              blob = await response.blob();
              console.log('✅ Blob fetched:', blob.size, 'bytes, type:', blob.type);
            }
            
            // Upload to Supabase Storage
            console.log('🚀 Uploading to Supabase Storage:', filePath);
            const { data: uploadData, error: uploadError } = await supabase.storage
              .from('images')
              .upload(filePath, blob, {
                contentType: blob.type || `image/${fileExtension}`,
                upsert: false
              });

            if (uploadError) {
              console.error('❌ Upload error:', uploadError);
              throw uploadError;
            }

            console.log('✅ Upload successful:', uploadData.path);

            // Get public URL
            const { data: urlData } = supabase.storage
              .from('images')
              .getPublicUrl(filePath);

            console.log('🔗 Public URL:', urlData.publicUrl);

            // Save media record to database
            console.log(`💾 Saving media record to database for product ${currentProductId}...`);
            const { error: mediaError } = await supabase
              .from('product_media')
              .insert([{
                product_id: currentProductId,
                media_type: mediaType,
                file_url: urlData.publicUrl,
                file_name: fileName,
                file_size: blob.size,
                mime_type: `image/${fileExtension}`,
                is_main: productMedia.filter(m => m.media_type === mediaType).length === 0, // First image is main
                alt_text: `${product.name} - ${mediaType}`,
                tags: [mediaType, product.big_category || 'product'].filter(Boolean),
                sort_order: productMedia.filter(m => m.media_type === mediaType).length,
                metadata: {
                  width: asset.width,
                  height: asset.height,
                  originalUri: asset.uri
                }
              }]);

            if (mediaError) {
              console.error('❌ Database error:', mediaError);
              throw mediaError;
            }

            console.log('✅ Media record saved to database');
            
            // === AUTO-DETECT CATEGORY for first input photo ===
            if (mediaType === 'input_photo' && i === 0 && (!product.big_category || !product.sub_category)) {
              console.log('🔍 First input photo uploaded - running category detection...');
              console.log(`📋 Product name: "${product.name}", Current category: "${product.big_category || 'none'}"`);
              try {
                const categoryConfig = categoryPromptingService.detectCategoryFromProduct(
                  product.name,
                  product.big_category,
                  product.sub_category
                );
                
                console.log(`📂 Auto-detected category: ${categoryConfig.category}`);
                console.log(`📊 Lifestyle relevance: ${categoryConfig.lifestyle_relevance}`);
                console.log(`🎨 Environment type: ${categoryConfig.environment_type}`);
                
                // Update product with detected category
                if (!product.big_category) {
                  console.log(`🔄 Updating product ${currentProductId} with category...`);
                  const { error: updateError } = await supabase
                    .from('products')
                    .update({ 
                      big_category: categoryConfig.category,
                      updated_at: new Date().toISOString()
                    })
                    .eq('id', currentProductId);
                  
                  if (updateError) {
                    console.error('❌ Category update error:', updateError);
                  } else {
                    setProduct(prev => ({ ...prev, big_category: categoryConfig.category }));
                    console.log('✅ Product category updated automatically to:', categoryConfig.category);
                  }
                } else {
                  console.log('ℹ️ Product already has category, skipping auto-detection');
                }
              } catch (catError) {
                console.error('⚠️ Category detection failed (non-critical):', catError);
              }
            }
              
            // Show individual success message for each image
            Alert.alert(
              'Upload Success', 
              `✅ ${fileName} uploaded and saved to database!\n📁 Type: ${mediaType}\n📏 Size: ${(blob.size / 1024).toFixed(1)} KB`,
              [{ text: 'OK', style: 'default' }]
            );

            // Add to local state for immediate UI update
            const newMedia: ProductMedia = {
              id: `temp_${Date.now()}_${i}`,
              product_id: currentProductId,
              media_type: mediaType as any,
              file_url: urlData.publicUrl,
              file_name: fileName,
              file_size: blob.size,
              mime_type: `image/${fileExtension}`,
              is_main: productMedia.filter(m => m.media_type === mediaType).length === 0,
              alt_text: `${product.name} - ${mediaType}`,
              tags: [mediaType],
              sort_order: productMedia.filter(m => m.media_type === mediaType).length,
              metadata: {},
              created_at: new Date().toISOString(),
              uploaded_by: 'current_user'
            };

            setProductMedia(prev => [...prev, newMedia]);

          } catch (uploadError) {
            console.error(`❌ Error uploading ${asset.uri}:`, uploadError);
            Alert.alert('Upload Error', `Failed to upload image ${i + 1}: ${uploadError instanceof Error ? uploadError.message : 'Unknown error'}`);
          }
        }

        // Final summary message
        const totalSize = result.assets.reduce((sum, asset, index) => {
          const mediaItem = productMedia[productMedia.length - result.assets.length + index];
          return sum + (mediaItem?.file_size || 0);
        }, 0);
        
        Alert.alert(
          'Upload Complete', 
          `🎉 Successfully uploaded ${result.assets.length} image(s)!\n💾 All media records saved to database\n📊 Total size: ${(totalSize / 1024).toFixed(1)} KB`,
          [{ text: 'Great!', style: 'default' }]
        );
        
        // Refresh media data if product exists
        if (product.id) {
          const { data: refreshedMedia } = await supabase
            .from('product_media')
            .select('*')
            .eq('product_id', product.id)
            .order('sort_order');
          
          if (refreshedMedia) {
            setProductMedia(refreshedMedia);
          }
        }
      }
    } catch (error) {
      console.error('Error in image upload process:', error);
      Alert.alert('Error', 'Failed to process images');
    }
  }, [product, productMedia, isCreateMode]);

  // Navigate to AI generation
  const handleAIGeneration = useCallback(() => {
    if (!product.id && !isCreateMode) {
      Alert.alert('Error', 'Please save the product first');
      return;
    }

    // Pre-fill AI generation page with product data
    navigation.navigate('AIContent', {
      productData: product,
      inputImages: productMedia.filter(m => m.media_type === 'input_photo').map(m => m.file_url),
    });
  }, [product, productMedia, navigation, isCreateMode]);

  // Add website link
  const addWebsiteLink = useCallback(() => {
    setProduct(prev => ({
      ...prev,
      website_links: [...prev.website_links, '']
    }));
  }, []);

  // Update website link
  const updateWebsiteLink = useCallback((index: number, value: string) => {
    setProduct(prev => ({
      ...prev,
      website_links: prev.website_links.map((link, i) => i === index ? value : link)
    }));
  }, []);

  // Remove website link
  const removeWebsiteLink = useCallback((index: number) => {
    setProduct(prev => ({
      ...prev,
      website_links: prev.website_links.filter((_, i) => i !== index)
    }));
  }, []);

  // Add composal
  const addComposal = useCallback(() => {
    setProduct(prev => ({
      ...prev,
      composal_list: [...prev.composal_list, '']
    }));
  }, []);

  // Update composal
  const updateComposal = useCallback((index: number, value: string) => {
    setProduct(prev => ({
      ...prev,
      composal_list: prev.composal_list.map((comp, i) => i === index ? value : comp)
    }));
  }, []);

  // Remove composal
  const removeComposal = useCallback((index: number) => {
    setProduct(prev => ({
      ...prev,
      composal_list: prev.composal_list.filter((_, i) => i !== index)
    }));
  }, []);

  // Size management functions
  const handleAddSize = useCallback(() => {
    setEditingSize(null);
    setShowSizeDialog(true);
  }, []);

  const handleEditSize = useCallback((size: ProductSize) => {
    setEditingSize(size);
    setShowSizeDialog(true);
  }, []);

  const handleSaveSize = useCallback(async (sizeData: Partial<ProductSize>) => {
    if (!product.id && !isCreateMode) {
      Alert.alert('Error', 'Please save the product first');
      return;
    }

    try {
      if (editingSize) {
        // Update existing size
        const updatedSizes = productSizes.map(size => 
          size.id === editingSize.id ? { ...size, ...sizeData } : size
        );
        setProductSizes(updatedSizes);
        Alert.alert('Success', 'Size updated successfully');
      } else {
        // Add new size
        const newSize: ProductSize = {
          id: `temp_${Date.now()}`, // Temporary ID for UI
          product_id: product.id || 'temp',
          size_name: sizeData.size_name || '',
          size_category: sizeData.size_category || '',
          dimensions: sizeData.dimensions || {},
          weight: sizeData.weight || 0,
          is_available: sizeData.is_available ?? true,
          stock_quantity: sizeData.stock_quantity || 0,
          created_at: new Date().toISOString(),
        };
        setProductSizes(prev => [...prev, newSize]);
        Alert.alert('Success', 'Size added successfully');
      }
      
      setShowSizeDialog(false);
      setEditingSize(null);
    } catch (error) {
      console.error('Error saving size:', error);
      Alert.alert('Error', 'Failed to save size');
    }
  }, [editingSize, productSizes, product.id, isCreateMode]);

  const handleDeleteSize = useCallback((sizeId: string) => {
    Alert.alert(
      'Delete Size',
      'Are you sure you want to delete this size?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setProductSizes(prev => prev.filter(size => size.id !== sizeId));
            Alert.alert('Success', 'Size deleted successfully');
          }
        }
      ]
    );
  }, []);

  // Delete image
  const handleDeleteImage = useCallback(async (media: ProductMedia) => {
    Alert.alert(
      'Delete Image',
      'Are you sure you want to delete this image? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              console.log('🗑️ Deleting image:', media.file_name);

              // Extract file path from URL for storage deletion
              const url = new URL(media.file_url);
              const pathSegments = url.pathname.split('/');
              const filePath = pathSegments.slice(-4).join('/'); // Get products/id/type/filename

              console.log('📁 File path:', filePath);

              // Delete from Supabase Storage
              const { error: storageError } = await supabase.storage
                .from('images')
                .remove([filePath]);

              if (storageError) {
                console.error('❌ Storage deletion error:', storageError);
                // Continue with database deletion even if storage fails
              } else {
                console.log('✅ File deleted from storage');
              }

              // Delete from database
              if (!media.id.startsWith('temp_')) {
                const { error: dbError } = await supabase
                  .from('product_media')
                  .delete()
                  .eq('id', media.id);

                if (dbError) {
                  console.error('❌ Database deletion error:', dbError);
                  throw dbError;
                }

                console.log('💾 Media record deleted from database');
              }

              // Remove from local state
              setProductMedia(prev => prev.filter(m => m.id !== media.id));

              Alert.alert('Success', 'Image deleted successfully');

            } catch (error) {
              console.error('Error deleting image:', error);
              Alert.alert('Error', 'Failed to delete image');
            }
          }
        }
      ]
    );
  }, []);

  // Set main image
  const handleSetMainImage = useCallback(async (media: ProductMedia) => {
    try {
      if (!media.id.startsWith('temp_')) {
        // Update database - unset all main images for this media type
        await supabase
          .from('product_media')
          .update({ is_main: false })
          .eq('product_id', product.id)
          .eq('media_type', media.media_type);

        // Set this image as main
        const { error } = await supabase
          .from('product_media')
          .update({ is_main: true })
          .eq('id', media.id);

        if (error) throw error;
      }

      // Update local state
      setProductMedia(prev => prev.map(m => ({
        ...m,
        is_main: m.media_type === media.media_type ? m.id === media.id : m.is_main
      })));

      Alert.alert('Success', 'Main image updated');

    } catch (error) {
      console.error('Error setting main image:', error);
      Alert.alert('Error', 'Failed to set main image');
    }
  }, [product.id]);

  // Helper: Group media by base image (all versions together)
  const groupMediaByVersions = (mediaList: ProductMedia[]) => {
    const groups: { [key: string]: ProductMedia[] } = {};
    
    mediaList.forEach(media => {
      // Find the root parent (traverse up the parent chain)
      let rootId = media.parent_media_id || media.id;
      
      // Also check if this media is itself a parent
      const hasChildren = mediaList.some(m => m.parent_media_id === media.id);
      if (hasChildren && !media.parent_media_id) {
        rootId = media.id; // This is the original
      }
      
      if (!groups[rootId]) {
        groups[rootId] = [];
      }
      groups[rootId].push(media);
    });
    
    // Convert to array and sort versions within each group
    const versionGroups = Object.values(groups).map(versions => {
      // Sort by version_number descending (latest first)
      const sorted = versions.sort((a, b) => (b.version_number || 1) - (a.version_number || 1));
      return {
        latestVersion: sorted[0], // Highest version number
        previousVersions: sorted.slice(1),
        allVersions: sorted,
      };
    });
    
    // Sort groups by validation status: validated → to review → rejected
    return versionGroups.sort((a, b) => {
      const getStatusPriority = (status?: string) => {
        if (status === 'pm_validated') return 1; // Validated first
        if (status === 'rejected') return 3; // Rejected last
        return 2; // Pending/intermediate in middle
      };
      
      return getStatusPriority(a.latestVersion.validation_status) - getStatusPriority(b.latestVersion.validation_status);
    });
  };

  // Render a media version group (latest + previous versions)
  const renderMediaVersionGroup = (versionGroup: { latestVersion: ProductMedia, previousVersions: ProductMedia[], allVersions: ProductMedia[] }, index: number) => {
    const latest = versionGroup.latestVersion;
    const isRejected = latest.validation_status === 'rejected';
    const isPMValidated = latest.validation_status === 'pm_validated';
    const isPending = !latest.validation_status || latest.validation_status === 'pending' || latest.validation_status === 'intermediate';
    
    return (
      <View key={latest.id} style={styles.versionGroupContainer}>
        {/* Latest Version - Large Thumbnail */}
        <TouchableOpacity
          style={[
            styles.mainVersionContainer,
            isRejected && styles.rejectedBorder,
            isPMValidated && styles.validatedBorder,
            isPending && styles.pendingBorder,
          ]}
          onPress={() => openImageViewer(latest, latest.media_type)}
        >
          <Image source={{ uri: latest.file_url }} style={styles.mainVersionImage} />
          
          {/* Version Badge */}
          <View style={styles.versionBadge}>
            <Text style={styles.versionBadgeText}>v{latest.version_number || 1}</Text>
          </View>
          
          {/* Status Badges - Top Right */}
          {isPMValidated && (
            <View style={styles.validationBadge}>
              <Ionicons name="checkmark-circle" size={14} color="#FFFFFF" />
              <Text style={styles.statusBadgeText}>PM ✓</Text>
            </View>
          )}
          
          {isRejected && (
            <View style={styles.rejectedBadge}>
              <Ionicons name="close-circle" size={14} color="#FFFFFF" />
              <Text style={styles.statusBadgeText}>Rejected</Text>
            </View>
          )}
          
          {isPending && (
            <View style={styles.toReviewBadge}>
              <Ionicons name="time" size={14} color="#FFFFFF" />
              <Text style={styles.statusBadgeText}>To Review</Text>
            </View>
          )}
          
          {/* Rejection Reason - Bottom Bar */}
          {isRejected && latest.rejection_reason && (
            <View style={styles.rejectionReasonBar}>
              <Text style={styles.rejectionReasonText} numberOfLines={1}>
                {latest.rejection_reason}
              </Text>
            </View>
          )}
          
          {/* Angle Badge for SILO */}
          {latest.silo_angle && (
            <View style={styles.angleBadge}>
              <Text style={styles.angleBadgeText}>{latest.silo_angle}</Text>
            </View>
          )}
          
          {/* Delete Button */}
          <TouchableOpacity
            style={styles.deleteVersionButton}
            onPress={(e) => {
              e.stopPropagation();
              handleDeleteImage(latest);
            }}
          >
            <Ionicons name="trash-outline" size={16} color="#DC3545" />
          </TouchableOpacity>
        </TouchableOpacity>
        
        {/* Previous Versions - Small Thumbnails */}
        {versionGroup.previousVersions.length > 0 && (
          <View style={styles.previousVersionsRow}>
            {versionGroup.previousVersions.map((oldVersion, idx) => (
              <TouchableOpacity
                key={oldVersion.id}
                style={styles.smallVersionThumbnail}
                onPress={() => openImageViewer(oldVersion, oldVersion.media_type)}
              >
                <Image source={{ uri: oldVersion.file_url }} style={styles.smallVersionImage} />
                <View style={styles.smallVersionBadge}>
                  <Text style={styles.smallVersionText}>v{oldVersion.version_number || 1}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
        
        <Text style={styles.mediaFileName} numberOfLines={2}>{latest.file_name}</Text>
        
        {/* Open in Canvas Button */}
        <TouchableOpacity
          style={styles.openCanvasButton}
          onPress={() => openImageInCanvas(latest)}
        >
          <Ionicons name="brush-outline" size={12} color={theme.colors.secondary} />
          <Text style={styles.openCanvasText}>Canvas</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderTabButton = (tabId: string, title: string, icon: string) => (
    <TouchableOpacity
      style={[styles.tabButton, activeTab === tabId && styles.tabButtonActive]}
      onPress={() => setActiveTab(tabId)}
    >
      <Ionicons 
        name={icon as any} 
        size={20} 
        color={activeTab === tabId ? theme.colors.primary : theme.colors.textSecondary} 
      />
      <Text style={[
        styles.tabButtonText,
        activeTab === tabId && styles.tabButtonTextActive
      ]}>
        {title}
      </Text>
    </TouchableOpacity>
  );

  const renderDetailsTab = () => (
    <ScrollView style={styles.tabContent} showsVerticalScrollIndicator={false}>
      {/* Basic Information */}
      <GlassCard style={styles.section}>
        <Text style={styles.sectionTitle}>📝 Basic Information</Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>SKU *</Text>
          <TextInput
            style={styles.textInput}
            value={product.sku || ''}
            onChangeText={(text) => setProduct(prev => ({ ...prev, sku: text }))}
            placeholder="Enter product SKU"
            placeholderTextColor={theme.colors.textSecondary}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Product Name *</Text>
          <TextInput
            style={styles.textInput}
            value={product.name || ''}
            onChangeText={(text) => setProduct(prev => ({ ...prev, name: text }))}
            placeholder="Enter product name"
            placeholderTextColor={theme.colors.textSecondary}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Customer Description</Text>
          <TextInput
            style={[styles.textInput, styles.textArea]}
            value={product.customer_description || ''}
            onChangeText={(text) => setProduct(prev => ({ ...prev, customer_description: text }))}
            placeholder="Description for customers"
            placeholderTextColor={theme.colors.textSecondary}
            multiline
            numberOfLines={3}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Technical Description</Text>
          <TextInput
            style={[styles.textInput, styles.textArea]}
            value={product.technical_description || ''}
            onChangeText={(text) => setProduct(prev => ({ ...prev, technical_description: text }))}
            placeholder="Technical specifications"
            placeholderTextColor={theme.colors.textSecondary}
            multiline
            numberOfLines={3}
          />
        </View>
      </GlassCard>

      {/* Categories and Properties */}
      <GlassCard style={styles.section}>
        <Text style={styles.sectionTitle}>🏷️ Categories & Properties</Text>
        
        <View style={styles.inputRow}>
          <View style={[styles.inputGroup, { flex: 1, marginRight: theme.spacing.sm }]}>
            <Text style={styles.inputLabel}>Big Category</Text>
            <TextInput
              style={styles.textInput}
              value={product.big_category || ''}
              onChangeText={(text) => setProduct(prev => ({ ...prev, big_category: text }))}
              placeholder="Main category"
              placeholderTextColor={theme.colors.textSecondary}
            />
          </View>

          <View style={[styles.inputGroup, { flex: 1, marginLeft: theme.spacing.sm }]}>
            <Text style={styles.inputLabel}>Sub Category</Text>
            <TextInput
              style={styles.textInput}
              value={product.sub_category || ''}
              onChangeText={(text) => setProduct(prev => ({ ...prev, sub_category: text }))}
              placeholder="Sub category"
              placeholderTextColor={theme.colors.textSecondary}
            />
          </View>
        </View>

        <View style={styles.inputRow}>
          <View style={[styles.inputGroup, { flex: 1, marginRight: theme.spacing.sm }]}>
            <Text style={styles.inputLabel}>Color</Text>
            <TextInput
              style={styles.textInput}
              value={product.color || ''}
              onChangeText={(text) => setProduct(prev => ({ ...prev, color: text }))}
              placeholder="Primary color"
              placeholderTextColor={theme.colors.textSecondary}
            />
          </View>

          <View style={[styles.inputGroup, { flex: 1, marginLeft: theme.spacing.sm }]}>
            <Text style={styles.inputLabel}>Sale Status</Text>
            <View style={styles.statusButtons}>
              {['for_sale', 'not_for_sale', 'discontinued', 'coming_soon'].map(status => (
                <TouchableOpacity
                  key={status}
                  style={[
                    styles.statusButton,
                    product.sale_status === status && styles.statusButtonActive
                  ]}
                  onPress={() => setProduct(prev => ({ ...prev, sale_status: status }))}
                >
                  <Text style={[
                    styles.statusButtonText,
                    product.sale_status === status && styles.statusButtonTextActive
                  ]}>
                    {status.replace('_', ' ').toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Material Composition</Text>
          <TextInput
            style={styles.textInput}
            value={product.material_composition || ''}
            onChangeText={(text) => setProduct(prev => ({ ...prev, material_composition: text }))}
            placeholder="e.g., 100% Cotton, 50% Polyester 50% Cotton"
            placeholderTextColor={theme.colors.textSecondary}
          />
        </View>

        <View style={styles.inputGroup}>
          <View style={styles.listHeader}>
            <Text style={styles.inputLabel}>Material Components</Text>
            <TouchableOpacity style={styles.addButton} onPress={addComposal}>
              <Ionicons name="add" size={20} color={theme.colors.primary} />
            </TouchableOpacity>
          </View>
          {(product.composal_list || []).map((composal, index) => (
            <View key={index} style={styles.listItem}>
              <TextInput
                style={[styles.textInput, { flex: 1 }]}
                value={composal}
                onChangeText={(text) => updateComposal(index, text)}
                placeholder="Material component"
                placeholderTextColor={theme.colors.textSecondary}
              />
              <TouchableOpacity
                style={styles.removeButton}
                onPress={() => removeComposal(index)}
              >
                <Ionicons name="close" size={16} color={theme.colors.error} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      </GlassCard>

      {/* Website Links */}
      <GlassCard style={styles.section}>
        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>🔗 Website Links</Text>
          <TouchableOpacity style={styles.addButton} onPress={addWebsiteLink}>
            <Ionicons name="add" size={20} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>
        
        {product.website_links.map((link, index) => (
          <View key={index} style={styles.listItem}>
            <TextInput
              style={[styles.textInput, { flex: 1 }]}
              value={link}
              onChangeText={(text) => updateWebsiteLink(index, text)}
              placeholder="https://example.com/product"
              placeholderTextColor={theme.colors.textSecondary}
              keyboardType="url"
            />
            <TouchableOpacity
              style={styles.removeButton}
              onPress={() => removeWebsiteLink(index)}
            >
              <Ionicons name="close" size={16} color={theme.colors.error} />
            </TouchableOpacity>
          </View>
        ))}
      </GlassCard>

      {/* Technical Document */}
      <GlassCard style={styles.section}>
        <Text style={styles.sectionTitle}>📄 Technical Document</Text>
        <View style={styles.inputGroup}>
          <TextInput
            style={styles.textInput}
            value={product.technical_document_url || ''}
            onChangeText={(text) => setProduct(prev => ({ ...prev, technical_document_url: text }))}
            placeholder="URL to technical document"
            placeholderTextColor={theme.colors.textSecondary}
            keyboardType="url"
          />
        </View>
      </GlassCard>
    </ScrollView>
  );

  const renderMediaTab = () => (
    <ScrollView style={styles.tabContent} showsVerticalScrollIndicator={false}>
      {/* Input Photos */}
      <GlassCard style={styles.section}>
        <TouchableOpacity 
          style={styles.expandableMediaHeader}
          onPress={() => toggleMediaSection('inputPhotos')}
        >
          <View style={styles.mediaHeaderLeft}>
            <Text style={styles.sectionTitle}>📷 Input Photos</Text>
            <View style={styles.mediaCount}>
              <Text style={styles.mediaCountText}>
                {productMedia.filter(m => m.media_type === 'input_photo').length}
              </Text>
            </View>
          </View>
          <View style={styles.mediaHeaderRight}>
            <TouchableOpacity
              style={styles.addMediaButton}
              onPress={(e) => {
                e.stopPropagation();
                handleAddImage('input_photo');
              }}
            >
              <Ionicons name="camera-outline" size={16} color={theme.colors.primary} />
              <Text style={styles.addMediaText}>Add</Text>
            </TouchableOpacity>
            <Ionicons 
              name={expandedMediaSections.inputPhotos ? "chevron-up" : "chevron-down"} 
              size={20} 
              color={theme.colors.textSecondary} 
            />
          </View>
        </TouchableOpacity>
        
        {expandedMediaSections.inputPhotos && (
          <View style={styles.mediaGrid}>
            {productMedia.filter(m => m.media_type === 'input_photo').map(media => (
              <View key={media.id} style={styles.mediaItem}>
                <TouchableOpacity
                  style={styles.mediaImageContainer}
                  onPress={() => openImageViewer(media, 'input_photo')}
                >
                  <Image source={{ uri: media.file_url }} style={styles.mediaImage} />
                  <View style={styles.imageOverlay}>
                    <Ionicons name="expand-outline" size={16} color="white" />
                  </View>
                  <TouchableOpacity
                    style={styles.deleteMediaButton}
                    onPress={(e) => {
                      e.stopPropagation();
                      handleDeleteImage(media);
                    }}
                  >
                    <Ionicons name="close-circle" size={20} color={theme.colors.error} />
                  </TouchableOpacity>
                </TouchableOpacity>
                <Text style={styles.mediaName} numberOfLines={1}>{media.file_name}</Text>
                
                {/* Open in Canvas Button */}
                <TouchableOpacity
                  style={styles.openCanvasButton}
                  onPress={() => openImageInCanvas(media)}
                >
                  <Ionicons name="brush-outline" size={12} color={theme.colors.secondary} />
                  <Text style={styles.openCanvasText}>Canvas</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </GlassCard>

      {/* Validation Filter Tabs */}
      <View style={styles.filterTabs}>
        {[
          { id: 'all', label: 'All', icon: 'apps' },
          { id: 'validated', label: 'Validated', icon: 'checkmark-circle' },
          { id: 'intermediate', label: 'Intermediate', icon: 'time' },
          { id: 'rejected', label: 'Rejected', icon: 'close-circle' },
        ].map(filter => (
          <TouchableOpacity
            key={filter.id}
            style={[
              styles.filterTab,
              mediaValidationFilter === filter.id && styles.filterTabActive
            ]}
            onPress={() => setMediaValidationFilter(filter.id as any)}
          >
            <Ionicons 
              name={filter.icon as any} 
              size={14} 
              color={mediaValidationFilter === filter.id ? theme.colors.primary : theme.colors.textSecondary} 
            />
            <Text style={[
              styles.filterTabText,
              mediaValidationFilter === filter.id && styles.filterTabTextActive
            ]}>
              {filter.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* 📦 SILO Images */}
      <GlassCard style={styles.section}>
        <View style={styles.mediaHeader}>
          <Text style={styles.sectionTitle}>📦 SILO Images</Text>
          <View style={styles.mediaCount}>
            <Text style={styles.mediaCountText}>
              {productMedia.filter(m => m.content_type === 'silo_image').length}
            </Text>
          </View>
        </View>
        
        <View style={styles.mediaGrid}>
          {groupMediaByVersions(
            productMedia.filter(m => {
              // Exclude input photos completely
              if (m.media_type === 'input_photo') return false;
              // Only show SILO images
              if (m.content_type !== 'silo_image') return false;
              if (mediaValidationFilter === 'all') return true;
              if (mediaValidationFilter === 'validated') return m.validation_status === 'pm_validated';
              if (mediaValidationFilter === 'intermediate') return m.validation_status === 'intermediate' || m.validation_status === 'pending' || !m.validation_status;
              if (mediaValidationFilter === 'rejected') return m.validation_status === 'rejected';
              return true;
            })
          ).map((group, idx) => renderMediaVersionGroup(group, idx))}
        </View>
      </GlassCard>

      {/* 🎨 LIFESTYLE Images */}
      <GlassCard style={styles.section}>
        <View style={styles.mediaHeader}>
          <Text style={styles.sectionTitle}>🎨 LIFESTYLE Images</Text>
          <View style={styles.mediaCount}>
            <Text style={styles.mediaCountText}>
              {productMedia.filter(m => m.content_type === 'lifestyle_image').length}
            </Text>
          </View>
        </View>
        
        <View style={styles.mediaGrid}>
          {groupMediaByVersions(
            productMedia.filter(m => {
              // Exclude input photos completely
              if (m.media_type === 'input_photo') return false;
              // Only show LIFESTYLE images
              if (m.content_type !== 'lifestyle_image') return false;
              if (mediaValidationFilter === 'all') return true;
              if (mediaValidationFilter === 'validated') return m.validation_status === 'pm_validated';
              if (mediaValidationFilter === 'intermediate') return m.validation_status === 'intermediate' || m.validation_status === 'pending' || !m.validation_status;
              if (mediaValidationFilter === 'rejected') return m.validation_status === 'rejected';
              return true;
            })
          ).map((group, idx) => renderMediaVersionGroup(group, idx))}
        </View>
      </GlassCard>

      {/* Videos */}
      <GlassCard style={styles.section}>
        <View style={styles.mediaHeader}>
          <Text style={styles.sectionTitle}>🎥 Product Videos</Text>
          <TouchableOpacity
            style={styles.addMediaButton}
            onPress={() => handleAddImage('video')}
          >
            <Ionicons name="videocam-outline" size={16} color={theme.colors.primary} />
            <Text style={styles.addMediaText}>Add Video</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.mediaGrid}>
          {productMedia.filter(m => m.media_type === 'video').map(media => (
            <View key={media.id} style={styles.mediaItem}>
              <View style={styles.videoPlaceholder}>
                <Ionicons name="play-circle" size={32} color={theme.colors.textSecondary} />
              </View>
              <Text style={styles.mediaName}>{media.file_name}</Text>
            </View>
          ))}
        </View>
      </GlassCard>
    </ScrollView>
  );

  const renderSizesTab = () => (
    <ScrollView style={styles.tabContent} showsVerticalScrollIndicator={false}>
      <GlassCard style={styles.section}>
        <View style={styles.mediaHeader}>
          <Text style={styles.sectionTitle}>📏 Product Sizes</Text>
          <TouchableOpacity style={styles.addMediaButton} onPress={handleAddSize}>
            <Ionicons name="add" size={16} color={theme.colors.primary} />
            <Text style={styles.addMediaText}>Add Size</Text>
          </TouchableOpacity>
        </View>
        
        {productSizes.map(size => (
          <TouchableOpacity 
            key={size.id} 
            style={styles.sizeItem}
            onPress={() => handleEditSize(size)}
          >
            <View style={styles.sizeInfo}>
              <Text style={styles.sizeName}>{size.size_name}</Text>
              <Text style={styles.sizeCategory}>{size.size_category}</Text>
              {size.weight && <Text style={styles.sizeWeight}>{size.weight}g</Text>}
            </View>
            <View style={styles.sizeStatus}>
              <Text style={[
                styles.sizeAvailability,
                { color: size.is_available ? theme.colors.success : theme.colors.error }
              ]}>
                {size.is_available ? 'Available' : 'Out of Stock'}
              </Text>
              <Text style={styles.sizeStock}>Stock: {size.stock_quantity}</Text>
              <TouchableOpacity
                style={styles.deleteSizeButton}
                onPress={() => handleDeleteSize(size.id)}
              >
                <Ionicons name="trash-outline" size={16} color={theme.colors.error} />
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        ))}
      </GlassCard>
    </ScrollView>
  );

  return (
    <div style={{ height: '100vh', backgroundColor: '#0f0f23', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ flex: 1, overflow: 'auto', padding: '0' }}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity 
              style={styles.backButton}
              onPress={handleBackPress}
            >
              <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
            </TouchableOpacity>
            <View>
              <Text style={styles.headerTitle}>
                {isCreateMode ? 'Create Product' : product.name || 'Product Details'}
              </Text>
              {!isCreateMode && <Text style={styles.headerSubtitle}>{product.sku}</Text>}
            </View>
          </View>
          
          <View style={styles.headerRight}>
            <TouchableOpacity
              style={styles.aiButton}
              onPress={handleAIGeneration}
            >
              <Ionicons name="sparkles-outline" size={20} color={theme.colors.primary} />
              <Text style={styles.aiButtonText}>AI Generate</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.saveButton}
              onPress={handleSave}
              disabled={isSaving}
            >
              <Ionicons 
                name={isSaving ? "sync-outline" : "save-outline"} 
                size={20} 
                color={theme.colors.text} 
              />
              <Text style={styles.saveButtonText}>
                {isSaving ? 'Saving...' : 'Save'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Tab Navigation */}
        <View style={styles.tabBar}>
          {renderTabButton('details', 'Details', 'document-text-outline')}
          {renderTabButton('media', 'Media', 'images-outline')}
          {renderTabButton('sizes', 'Sizes', 'resize-outline')}
        </View>

        {/* Tab Content */}
        {activeTab === 'details' && renderDetailsTab()}
        {activeTab === 'media' && renderMediaTab()}
        {activeTab === 'sizes' && renderSizesTab()}

        {/* Size Dialog */}
        <SizeDialog
          visible={showSizeDialog}
          size={editingSize}
          onSave={handleSaveSize}
          onCancel={() => {
            setShowSizeDialog(false);
            setEditingSize(null);
          }}
        />

        {/* Image Viewer Modal */}
        <Modal
          visible={imageViewer.visible}
          transparent={true}
          animationType="fade"
          onRequestClose={closeImageViewer}
        >
          <View style={styles.imageViewerContainer}>
            <View style={styles.imageViewerHeader}>
              <View style={styles.imageViewerInfo}>
                <Text style={styles.imageViewerTitle}>
                  {imageViewer.images[imageViewer.currentIndex]?.file_name || 'Image'}
                </Text>
                <Text style={styles.imageViewerCounter}>
                  {imageViewer.currentIndex + 1} of {imageViewer.images.length}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.imageViewerCloseButton}
                onPress={closeImageViewer}
              >
                <Ionicons name="close" size={24} color="white" />
              </TouchableOpacity>
            </View>

            <View style={styles.imageViewerContent}>
              {imageViewer.images.length > 1 && (
                <TouchableOpacity
                  style={[styles.imageViewerNavButton, styles.imageViewerPrevButton]}
                  onPress={previousImage}
                >
                  <Ionicons name="chevron-back" size={32} color="white" />
                </TouchableOpacity>
              )}

              <Image
                source={{ uri: imageViewer.images[imageViewer.currentIndex]?.file_url }}
                style={styles.imageViewerImage}
                resizeMode="contain"
              />

              {imageViewer.images.length > 1 && (
                <TouchableOpacity
                  style={[styles.imageViewerNavButton, styles.imageViewerNextButton]}
                  onPress={nextImage}
                >
                  <Ionicons name="chevron-forward" size={32} color="white" />
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.imageViewerFooter}>
              <TouchableOpacity
                style={styles.imageViewerActionButton}
                onPress={() => {
                  const currentImage = imageViewer.images[imageViewer.currentIndex];
                  if (currentImage) {
                    closeImageViewer();
                    openImageInCanvas(currentImage);
                  }
                }}
              >
                <Ionicons name="brush-outline" size={20} color={theme.colors.secondary} />
                <Text style={styles.imageViewerActionText}>Open in Canvas</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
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
    gap: theme.spacing.md,
    flex: 1,
  },
  backButton: {
    padding: theme.spacing.sm,
  },
  headerTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
    fontWeight: '600',
  },
  headerSubtitle: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  aiButton: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  aiButtonText: {
    ...theme.typography.bodySmall,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  saveButtonText: {
    ...theme.typography.bodySmall,
    color: theme.colors.text,
    fontWeight: '600',
  },

  // Tab Navigation
  tabBar: {
    flexDirection: 'row',
    backgroundColor: theme.colors.glass,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  tabButtonActive: {
    borderBottomWidth: 2,
    borderBottomColor: theme.colors.primary,
  },
  tabButtonText: {
    ...theme.typography.bodySmall,
    color: theme.colors.textSecondary,
  },
  tabButtonTextActive: {
    color: theme.colors.primary,
    fontWeight: '600',
  },
  tabContent: {
    flex: 1,
    padding: theme.spacing.lg,
  },

  // Form Elements
  section: {
    marginBottom: theme.spacing.lg,
    padding: theme.spacing.lg,
  },
  sectionTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.md,
  },
  inputGroup: {
    marginBottom: theme.spacing.md,
  },
  inputLabel: {
    ...theme.typography.bodySmall,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.xs,
  },
  textInput: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    ...theme.typography.body,
    color: theme.colors.text,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  
  // Status Buttons
  statusButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  statusButton: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
  },
  statusButtonActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary + '20',
  },
  statusButtonText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontSize: 10,
  },
  statusButtonTextActive: {
    color: theme.colors.primary,
    fontWeight: '600',
  },

  // Lists
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
  },
  addButton: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: theme.borderRadius.sm,
    padding: theme.spacing.xs,
  },
  removeButton: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.error,
    borderRadius: theme.borderRadius.sm,
    padding: theme.spacing.xs,
  },

  // Media
  mediaHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  expandableMediaHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
  },
  mediaHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  mediaHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  mediaCount: {
    backgroundColor: theme.colors.primary + '20',
    borderRadius: 12,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 2,
    minWidth: 20,
    alignItems: 'center',
  },
  mediaCountText: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontWeight: 'bold',
    fontSize: 10,
  },
  addMediaButton: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  addMediaText: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  mediaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.md,
  },
  mediaItem: {
    width: 100,
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  mediaImageContainer: {
    position: 'relative',
    marginBottom: theme.spacing.xs,
    cursor: 'pointer', // Web cursor
  },
  mediaImage: {
    width: 80,
    height: 80,
    borderRadius: theme.borderRadius.sm,
  },
  imageOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: theme.borderRadius.sm,
    justifyContent: 'center',
    alignItems: 'center',
    opacity: 1, // Always visible for now, can add hover later
  },
  deleteMediaButton: {
    position: 'absolute',
    top: -5,
    right: -5,
    backgroundColor: theme.colors.background,
    borderRadius: 12,
    padding: 2,
  },
  setMainButton: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.warning,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 2,
    marginTop: theme.spacing.xs,
  },
  setMainButtonText: {
    ...theme.typography.caption,
    color: theme.colors.warning,
    fontSize: 9,
    fontWeight: '600',
  },
  mediaName: {
    ...theme.typography.caption,
    color: theme.colors.text,
    textAlign: 'center',
    marginBottom: theme.spacing.xs,
  },
  openCanvasButton: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.secondary + '40',
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    alignSelf: 'center',
  },
  openCanvasText: {
    ...theme.typography.caption,
    color: theme.colors.secondary,
    fontSize: 9,
    fontWeight: '600',
  },
  mainBadge: {
    position: 'absolute',
    top: -5,
    right: 5,
    backgroundColor: theme.colors.warning,
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  mainBadgeText: {
    ...theme.typography.caption,
    color: theme.colors.background,
    fontSize: 8,
    fontWeight: 'bold',
  },
  videoPlaceholder: {
    width: 80,
    height: 80,
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.xs,
  },

  // Sizes
  sizeItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.sm,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  sizeInfo: {
    flex: 1,
  },
  sizeName: {
    ...theme.typography.bodySmall,
    color: theme.colors.text,
    fontWeight: '600',
  },
  sizeCategory: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  sizeWeight: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  sizeStatus: {
    alignItems: 'flex-end',
  },
  sizeAvailability: {
    ...theme.typography.caption,
    fontWeight: '600',
  },
  sizeStock: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  deleteSizeButton: {
    marginLeft: theme.spacing.sm,
    padding: theme.spacing.xs,
  },

  // Image Viewer Modal
  imageViewerContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
  },
  imageViewerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    paddingTop: 50, // Account for status bar
  },
  imageViewerInfo: {
    flex: 1,
  },
  imageViewerTitle: {
    ...theme.typography.h3,
    color: 'white',
    marginBottom: 4,
  },
  imageViewerCounter: {
    ...theme.typography.caption,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  imageViewerCloseButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageViewerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  imageViewerImage: {
    width: '90%',
    height: '80%',
  },
  imageViewerNavButton: {
    position: 'absolute',
    top: '50%',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 25,
    width: 50,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  imageViewerPrevButton: {
    left: 20,
  },
  imageViewerNextButton: {
    right: 20,
  },
  imageViewerFooter: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.lg,
    paddingBottom: 30, // Account for home indicator
  },
  imageViewerActionButton: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.secondary,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  imageViewerActionText: {
    ...theme.typography.body,
    color: theme.colors.secondary,
    fontWeight: '600',
  },
  // Validation filter tabs
  filterTabs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
    paddingHorizontal: 8,
  },
  filterTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  filterTabActive: {
    backgroundColor: theme.colors.primary + '20',
    borderColor: theme.colors.primary,
  },
  filterTabText: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    fontWeight: '500',
  },
  filterTabTextActive: {
    color: theme.colors.primary,
    fontWeight: '600',
  },
  // Version group styles
  versionGroupContainer: {
    marginBottom: 12,
  },
  mainVersionContainer: {
    width: 120,
    height: 120,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  rejectedBorder: {
    borderColor: '#DC3545',
  },
  validatedBorder: {
    borderColor: '#28A745',
  },
  pendingBorder: {
    borderColor: '#FFA500',
  },
  mainVersionImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  versionBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  versionBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  validationBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(40,167,69,0.95)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
    gap: 3,
  },
  rejectedBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(220,53,69,0.95)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
    gap: 3,
  },
  toReviewBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(255,165,0,0.95)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
    gap: 3,
  },
  statusBadgeText: {
    fontSize: 9,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  rejectionReasonBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(220,53,69,0.9)',
    padding: 4,
  },
  rejectionReasonText: {
    fontSize: 8,
    color: '#FFFFFF',
  },
  angleBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: 'rgba(66,102,241,0.9)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  angleBadgeText: {
    fontSize: 9,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  deleteVersionButton: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 12,
    padding: 4,
  },
  previousVersionsRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 6,
  },
  smallVersionThumbnail: {
    width: 36,
    height: 36,
    borderRadius: 4,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  smallVersionImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  smallVersionBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.8)',
    paddingHorizontal: 3,
    paddingVertical: 1,
  },
  smallVersionText: {
    fontSize: 7,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  mediaFileName: {
    fontSize: 10,
    color: theme.colors.textSecondary,
    marginTop: 4,
    maxWidth: 120,
  },
});

// Size Dialog Styles
const sizeDialogStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.lg,
  },
  dialog: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
  },
  content: {
    padding: theme.spacing.lg,
  },
  title: {
    ...theme.typography.h3,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.lg,
    textAlign: 'center',
  },
  inputGroup: {
    marginBottom: theme.spacing.md,
  },
  label: {
    ...theme.typography.bodySmall,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.xs,
  },
  input: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    ...theme.typography.body,
    color: theme.colors.text,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  availabilityRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  availabilityButton: {
    flex: 1,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.sm,
    paddingVertical: theme.spacing.sm,
    alignItems: 'center',
  },
  availabilityButtonActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary + '20',
  },
  availabilityButtonText: {
    ...theme.typography.bodySmall,
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  availabilityButtonTextActive: {
    color: theme.colors.primary,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginTop: theme.spacing.lg,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.sm,
    paddingVertical: theme.spacing.md,
    alignItems: 'center',
  },
  cancelButtonText: {
    ...theme.typography.bodySmall,
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  saveButton: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.sm,
    paddingVertical: theme.spacing.md,
    alignItems: 'center',
  },
  saveButtonText: {
    ...theme.typography.bodySmall,
    color: theme.colors.text,
    fontWeight: '600',
  },
});

export default ProductDetailScreen;
