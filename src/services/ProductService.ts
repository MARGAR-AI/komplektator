import { supabase } from '../../supabase-config';

export interface Product {
  id: string;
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
  created_at: string;
  updated_at: string;
  created_by: string;
  updated_by: string;
}

export interface ProductSummary extends Product {
  input_photos_count: number;
  product_images_count: number;
  lifestyle_images_count: number;
  videos_count: number;
  sales_points_count: number;
  fabric_suppliers_count: number;
  content_contracts_count: number;
  campaigns_count: number;
  needs_content_count: number;
  pending_ai_generations: number;
  completed_ai_generations: number;
}

export interface ProductMedia {
  id: string;
  product_id: string;
  media_type: 'input_photo' | 'product_image' | 'lifestyle_image' | 'video' | 'technical_document';
  file_url: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  is_main: boolean;
  alt_text: string;
  tags: string[];
  sort_order: number;
  metadata: any;
  created_at: string;
  uploaded_by: string;
}

export interface ProductSize {
  id: string;
  product_id: string;
  size_name: string;
  size_category: string;
  dimensions: any;
  weight: number;
  is_available: boolean;
  stock_quantity: number;
  created_at: string;
}

export interface MarketingCampaign {
  id: string;
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  budget: number;
  status: string;
  created_at: string;
  created_by: string;
}

export interface ProductMarketing {
  id: string;
  product_id: string;
  campaign_id: string;
  target_audience: any;
  marketing_status: string;
  priority: number;
  assigned_to: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface AIGeneration {
  id: string;
  product_id: string;
  generation_batch_id: string;
  ai_provider: string;
  generation_type: string;
  input_images: string[];
  output_images: string[];
  generation_config: any;
  status: string;
  error_message: string;
  cost: number;
  processing_time_seconds: number;
  created_at: string;
  completed_at: string;
  created_by: string;
}

class ProductService {
  // =====================================================
  // PRODUCT OPERATIONS
  // =====================================================

  async getAllProducts(): Promise<ProductSummary[]> {
    const { data, error } = await supabase
      .from('product_summary')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  async getProductById(id: string): Promise<Product | null> {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw error;
    }
    return data;
  }

  async getProductBySku(sku: string): Promise<Product | null> {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('sku', sku)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw error;
    }
    return data;
  }

  async createProduct(productData: Omit<Product, 'id' | 'created_at' | 'updated_at' | 'created_by' | 'updated_by'>): Promise<Product> {
    const user = await supabase.auth.getUser();
    if (!user.data.user) throw new Error('User not authenticated');

    const { data, error } = await supabase
      .from('products')
      .insert([{
        ...productData,
        created_by: user.data.user.id,
        updated_by: user.data.user.id,
      }])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async updateProduct(id: string, productData: Partial<Product>): Promise<Product> {
    const user = await supabase.auth.getUser();
    if (!user.data.user) throw new Error('User not authenticated');

    const { data, error } = await supabase
      .from('products')
      .update({
        ...productData,
        updated_by: user.data.user.id,
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async deleteProduct(id: string): Promise<void> {
    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  async importProductsFromCSV(csvData: string): Promise<Product[]> {
    // TODO: Implement CSV parsing and bulk insert
    // This would parse CSV data and create multiple products
    throw new Error('CSV import not yet implemented');
  }

  // =====================================================
  // PRODUCT MEDIA OPERATIONS
  // =====================================================

  async getProductMedia(productId: string, mediaType?: string): Promise<ProductMedia[]> {
    let query = supabase
      .from('product_media')
      .select('*')
      .eq('product_id', productId)
      .order('sort_order');

    if (mediaType) {
      query = query.eq('media_type', mediaType);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async addProductMedia(mediaData: Omit<ProductMedia, 'id' | 'created_at' | 'uploaded_by'>): Promise<ProductMedia> {
    const user = await supabase.auth.getUser();
    if (!user.data.user) throw new Error('User not authenticated');

    const { data, error } = await supabase
      .from('product_media')
      .insert([{
        ...mediaData,
        uploaded_by: user.data.user.id,
      }])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async updateProductMedia(id: string, mediaData: Partial<ProductMedia>): Promise<ProductMedia> {
    const { data, error } = await supabase
      .from('product_media')
      .update(mediaData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async deleteProductMedia(id: string): Promise<void> {
    const { error } = await supabase
      .from('product_media')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  async setMainProductImage(productId: string, mediaId: string): Promise<void> {
    // First, unset all main images for this product
    await supabase
      .from('product_media')
      .update({ is_main: false })
      .eq('product_id', productId)
      .eq('media_type', 'product_image');

    // Then set the specified image as main
    const { error } = await supabase
      .from('product_media')
      .update({ is_main: true })
      .eq('id', mediaId);

    if (error) throw error;
  }

  // =====================================================
  // PRODUCT SIZES OPERATIONS
  // =====================================================

  async getProductSizes(productId: string): Promise<ProductSize[]> {
    const { data, error } = await supabase
      .from('product_sizes')
      .select('*')
      .eq('product_id', productId)
      .order('size_name');

    if (error) throw error;
    return data || [];
  }

  async addProductSize(sizeData: Omit<ProductSize, 'id' | 'created_at'>): Promise<ProductSize> {
    const { data, error } = await supabase
      .from('product_sizes')
      .insert([sizeData])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async updateProductSize(id: string, sizeData: Partial<ProductSize>): Promise<ProductSize> {
    const { data, error } = await supabase
      .from('product_sizes')
      .update(sizeData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async deleteProductSize(id: string): Promise<void> {
    const { error } = await supabase
      .from('product_sizes')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }

  // =====================================================
  // AI GENERATION OPERATIONS
  // =====================================================

  async createAIGenerationJob(jobData: Omit<AIGeneration, 'id' | 'created_at' | 'completed_at' | 'created_by'>): Promise<AIGeneration> {
    const user = await supabase.auth.getUser();
    if (!user.data.user) throw new Error('User not authenticated');

    const { data, error } = await supabase
      .from('product_ai_generations')
      .insert([{
        ...jobData,
        created_by: user.data.user.id,
      }])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async updateAIGenerationJob(id: string, jobData: Partial<AIGeneration>): Promise<AIGeneration> {
    const { data, error } = await supabase
      .from('product_ai_generations')
      .update(jobData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getProductAIGenerations(productId: string): Promise<AIGeneration[]> {
    const { data, error } = await supabase
      .from('product_ai_generations')
      .select('*')
      .eq('product_id', productId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  async bulkCreateAIGenerationJobs(products: ProductSummary[], generationConfig: any): Promise<AIGeneration[]> {
    const user = await supabase.auth.getUser();
    if (!user.data.user) throw new Error('User not authenticated');

    const batchId = `batch_${Date.now()}`;
    
    const jobs = products.map(product => ({
      product_id: product.id,
      generation_batch_id: batchId,
      ai_provider: generationConfig.provider || 'gemini',
      generation_type: generationConfig.type || 'lifestyle',
      input_images: [], // Will be populated from product media
      output_images: [],
      generation_config: generationConfig,
      status: 'pending' as const,
      cost: 0,
      processing_time_seconds: 0,
      created_by: user.data.user.id,
    }));

    const { data, error } = await supabase
      .from('product_ai_generations')
      .insert(jobs)
      .select();

    if (error) throw error;
    return data || [];
  }

  // =====================================================
  // SEARCH AND FILTERING
  // =====================================================

  async searchProducts(query: string, filters?: {
    category?: string;
    status?: string;
    tags?: string[];
  }): Promise<ProductSummary[]> {
    let supabaseQuery = supabase
      .from('product_summary')
      .select('*');

    // Text search
    if (query) {
      supabaseQuery = supabaseQuery.or(`name.ilike.%${query}%,sku.ilike.%${query}%,customer_description.ilike.%${query}%`);
    }

    // Filters
    if (filters?.category) {
      supabaseQuery = supabaseQuery.eq('big_category', filters.category);
    }

    if (filters?.status) {
      supabaseQuery = supabaseQuery.eq('sale_status', filters.status);
    }

    supabaseQuery = supabaseQuery.order('created_at', { ascending: false });

    const { data, error } = await supabaseQuery;
    if (error) throw error;
    return data || [];
  }

  // =====================================================
  // DASHBOARD STATISTICS
  // =====================================================

  async getDashboardStats(): Promise<{
    totalProducts: number;
    forSaleProducts: number;
    needsContentProducts: number;
    pendingAIJobs: number;
    completedAIJobs: number;
    totalCampaigns: number;
    categoriesBreakdown: { [category: string]: number };
    statusBreakdown: { [status: string]: number };
  }> {
    // Get product counts
    const { data: products, error: productsError } = await supabase
      .from('product_summary')
      .select('big_category, sale_status, needs_content_count, pending_ai_generations, completed_ai_generations');

    if (productsError) throw productsError;

    // Get campaign count
    const { count: campaignCount, error: campaignError } = await supabase
      .from('marketing_campaigns')
      .select('*', { count: 'exact', head: true });

    if (campaignError) throw campaignError;

    // Calculate stats
    const stats = {
      totalProducts: products?.length || 0,
      forSaleProducts: products?.filter(p => p.sale_status === 'for_sale').length || 0,
      needsContentProducts: products?.filter(p => p.needs_content_count > 0).length || 0,
      pendingAIJobs: products?.reduce((sum, p) => sum + (p.pending_ai_generations || 0), 0) || 0,
      completedAIJobs: products?.reduce((sum, p) => sum + (p.completed_ai_generations || 0), 0) || 0,
      totalCampaigns: campaignCount || 0,
      categoriesBreakdown: {} as { [category: string]: number },
      statusBreakdown: {} as { [status: string]: number },
    };

    // Calculate breakdowns
    products?.forEach(product => {
      // Categories
      if (product.big_category) {
        stats.categoriesBreakdown[product.big_category] = (stats.categoriesBreakdown[product.big_category] || 0) + 1;
      }
      // Status
      if (product.sale_status) {
        stats.statusBreakdown[product.sale_status] = (stats.statusBreakdown[product.sale_status] || 0) + 1;
      }
    });

    return stats;
  }

  // =====================================================
  // FILE UPLOAD HELPERS
  // =====================================================

  async uploadProductImage(productId: string, file: File | Blob, fileName: string, mediaType: string = 'product_image'): Promise<string> {
    // Upload to Supabase Storage
    const filePath = `products/${productId}/${mediaType}/${fileName}`;
    
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('images')
      .upload(filePath, file);

    if (uploadError) throw uploadError;

    // Get public URL
    const { data: urlData } = supabase.storage
      .from('images')
      .getPublicUrl(filePath);

    // Save media record
    await this.addProductMedia({
      product_id: productId,
      media_type: mediaType as any,
      file_url: urlData.publicUrl,
      file_name: fileName,
      file_size: file instanceof File ? file.size : 0,
      mime_type: file instanceof File ? file.type : 'image/jpeg',
      is_main: false,
      alt_text: '',
      tags: [],
      sort_order: 0,
      metadata: {},
    });

    return urlData.publicUrl;
  }
}

export const productService = new ProductService();
