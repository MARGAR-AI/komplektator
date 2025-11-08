// =====================================================
// PRODUCT ATTACHMENT FORM COMPONENT
// =====================================================

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ScrollView,
  Alert,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../constants/theme';
import { supabase } from '../../supabase-config';

interface Product {
  id: string;
  sku: string;
  name: string;
  big_category: string;
  sub_category: string;
  color: string;
  sale_status: string;
}

interface TaskProduct {
  id?: string;
  task_id: string;
  product_id: string;
  role: 'primary' | 'secondary' | 'reference';
  priority: number;
  notes?: string;
}

interface ProductAttachmentFormProps {
  visible: boolean;
  taskId: string;
  taskName: string;
  onSave: (attachments: Omit<TaskProduct, 'id'>[]) => Promise<void>;
  onCancel: () => void;
}

const PRODUCT_ROLES = [
  { value: 'primary', label: 'Primary', description: 'Main product for this task', color: theme.colors.primary },
  { value: 'secondary', label: 'Secondary', description: 'Supporting product', color: theme.colors.secondary },
  { value: 'reference', label: 'Reference', description: 'Reference or inspiration', color: theme.colors.warning }
] as const;

export const ProductAttachmentForm: React.FC<ProductAttachmentFormProps> = ({
  visible,
  taskId,
  taskName,
  onSave,
  onCancel
}) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProducts, setSelectedProducts] = useState<Map<string, {
    role: 'primary' | 'secondary' | 'reference';
    priority: number;
    notes: string;
  }>>(new Map());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [categories, setCategories] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Fetch products and categories
  useEffect(() => {
    if (visible) {
      fetchProducts();
    }
  }, [visible]);

  const fetchProducts = async () => {
    try {
      setIsLoading(true);
      
      const { data, error } = await supabase
        .from('products')
        .select('id, sku, name, big_category, sub_category, color, sale_status')
        .order('name');

      if (error) throw error;

      setProducts(data || []);
      
      // Extract unique categories
      const uniqueCategories = Array.from(new Set((data || []).map(p => p.big_category)));
      setCategories(['all', ...uniqueCategories]);

    } catch (error) {
      console.error('Error fetching products:', error);
      Alert.alert('Error', 'Failed to load products');
    } finally {
      setIsLoading(false);
    }
  };

  // Filter products based on search and category
  const filteredProducts = products.filter(product => {
    const matchesSearch = !searchQuery || 
      product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.sku.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesCategory = selectedCategory === 'all' || product.big_category === selectedCategory;
    
    return matchesSearch && matchesCategory;
  });

  const toggleProductSelection = (productId: string) => {
    setSelectedProducts(prev => {
      const newMap = new Map(prev);
      if (newMap.has(productId)) {
        newMap.delete(productId);
      } else {
        newMap.set(productId, {
          role: 'primary',
          priority: newMap.size + 1,
          notes: ''
        });
      }
      return newMap;
    });
  };

  const updateProductSettings = (productId: string, updates: Partial<{
    role: 'primary' | 'secondary' | 'reference';
    priority: number;
    notes: string;
  }>) => {
    setSelectedProducts(prev => {
      const newMap = new Map(prev);
      const current = newMap.get(productId);
      if (current) {
        newMap.set(productId, { ...current, ...updates });
      }
      return newMap;
    });
  };

  const handleSave = async () => {
    if (selectedProducts.size === 0) {
      Alert.alert('Validation Error', 'Please select at least one product');
      return;
    }

    try {
      setIsSaving(true);

      const attachments: Omit<TaskProduct, 'id'>[] = Array.from(selectedProducts.entries()).map(([productId, settings]) => ({
        task_id: taskId,
        product_id: productId,
        role: settings.role,
        priority: settings.priority,
        notes: settings.notes || undefined
      }));

      await onSave(attachments);
      
      // Reset form
      setSelectedProducts(new Map());
      setSearchQuery('');
      setSelectedCategory('all');
      
      onCancel(); // Close modal

    } catch (error) {
      console.error('Error saving product attachments:', error);
      Alert.alert('Error', 'Failed to attach products to task');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onCancel}
    >
      <SafeAreaView style={styles.container}>
        <LinearGradient colors={['#0f0f23', '#1a1a2e', '#2d2d44']} style={styles.background}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={onCancel}>
              <Ionicons name="close" size={24} color={theme.colors.text} />
            </TouchableOpacity>
            
            <View style={styles.headerTitle}>
              <Text style={styles.title}>Attach Products</Text>
              <Text style={styles.subtitle}>to "{taskName}"</Text>
            </View>
            
            <TouchableOpacity
              style={[styles.saveButton, (selectedProducts.size === 0 || isSaving) && styles.saveButtonDisabled]}
              onPress={handleSave}
              disabled={selectedProducts.size === 0 || isSaving}
            >
              <Text style={styles.saveButtonText}>
                {isSaving ? 'Attaching...' : `Attach ${selectedProducts.size}`}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Filters */}
          <View style={styles.filters}>
            {/* Search */}
            <View style={styles.searchContainer}>
              <Ionicons name="search" size={16} color={theme.colors.textSecondary} />
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search products..."
                placeholderTextColor={theme.colors.textSecondary}
              />
            </View>

            {/* Category Filter */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.categoryFilters}>
                {categories.map((category) => (
                  <TouchableOpacity
                    key={category}
                    style={[
                      styles.categoryButton,
                      selectedCategory === category && styles.categoryButtonSelected
                    ]}
                    onPress={() => setSelectedCategory(category)}
                  >
                    <Text style={[
                      styles.categoryButtonText,
                      selectedCategory === category && styles.categoryButtonTextSelected
                    ]}>
                      {category === 'all' ? 'All Categories' : category}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          </View>

          {/* Product List */}
          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {isLoading ? (
              <View style={styles.loadingContainer}>
                <Text style={styles.loadingText}>Loading products...</Text>
              </View>
            ) : (
              <>
                {filteredProducts.map((product) => {
                  const isSelected = selectedProducts.has(product.id);
                  const settings = selectedProducts.get(product.id);
                  
                  return (
                    <View key={product.id} style={styles.productItem}>
                      {/* Product Header */}
                      <TouchableOpacity
                        style={[styles.productHeader, isSelected && styles.productHeaderSelected]}
                        onPress={() => toggleProductSelection(product.id)}
                      >
                        <View style={styles.productInfo}>
                          <View style={styles.productMainInfo}>
                            <Text style={[styles.productName, isSelected && styles.productNameSelected]}>
                              {product.name}
                            </Text>
                            <Text style={[styles.productSku, isSelected && styles.productSkuSelected]}>
                              SKU: {product.sku}
                            </Text>
                          </View>
                          <View style={styles.productMeta}>
                            <Text style={[styles.productCategory, isSelected && styles.productCategorySelected]}>
                              {product.big_category} • {product.sub_category}
                            </Text>
                            <View style={[styles.colorIndicator, { backgroundColor: product.color || '#ccc' }]} />
                          </View>
                        </View>
                        
                        <View style={styles.selectionIndicator}>
                          <Ionicons 
                            name={isSelected ? "checkmark-circle" : "ellipse-outline"} 
                            size={24} 
                            color={isSelected ? theme.colors.primary : theme.colors.textSecondary} 
                          />
                        </View>
                      </TouchableOpacity>

                      {/* Product Settings (when selected) */}
                      {isSelected && settings && (
                        <View style={styles.productSettings}>
                          {/* Role Selection */}
                          <View style={styles.settingGroup}>
                            <Text style={styles.settingLabel}>Role in Task</Text>
                            <View style={styles.roleButtons}>
                              {PRODUCT_ROLES.map((role) => (
                                <TouchableOpacity
                                  key={role.value}
                                  style={[
                                    styles.roleButton,
                                    { borderColor: role.color },
                                    settings.role === role.value && { backgroundColor: role.color }
                                  ]}
                                  onPress={() => updateProductSettings(product.id, { role: role.value })}
                                >
                                  <Text style={[
                                    styles.roleButtonText,
                                    settings.role === role.value && styles.roleButtonTextSelected
                                  ]}>
                                    {role.label}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                            <Text style={styles.roleDescription}>
                              {PRODUCT_ROLES.find(r => r.value === settings.role)?.description}
                            </Text>
                          </View>

                          {/* Priority */}
                          <View style={styles.settingGroup}>
                            <Text style={styles.settingLabel}>Priority</Text>
                            <View style={styles.priorityButtons}>
                              {[1, 2, 3, 4, 5].map((priority) => (
                                <TouchableOpacity
                                  key={priority}
                                  style={[
                                    styles.priorityButton,
                                    settings.priority === priority && styles.priorityButtonSelected
                                  ]}
                                  onPress={() => updateProductSettings(product.id, { priority })}
                                >
                                  <Text style={[
                                    styles.priorityButtonText,
                                    settings.priority === priority && styles.priorityButtonTextSelected
                                  ]}>
                                    {priority}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                          </View>

                          {/* Notes */}
                          <View style={styles.settingGroup}>
                            <Text style={styles.settingLabel}>Notes (Optional)</Text>
                            <TextInput
                              style={styles.notesInput}
                              value={settings.notes}
                              onChangeText={(text) => updateProductSettings(product.id, { notes: text })}
                              placeholder="Add notes about this product's role in the task..."
                              placeholderTextColor={theme.colors.textSecondary}
                              multiline
                              numberOfLines={2}
                            />
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}

                {filteredProducts.length === 0 && !isLoading && (
                  <View style={styles.emptyState}>
                    <Ionicons name="cube-outline" size={48} color={theme.colors.textMuted} />
                    <Text style={styles.emptyStateText}>No products found</Text>
                    <Text style={styles.emptyStateSubtext}>
                      {searchQuery ? 'Try a different search term' : 'No products available in this category'}
                    </Text>
                  </View>
                )}
              </>
            )}
          </ScrollView>

          {/* Selected Products Summary */}
          {selectedProducts.size > 0 && (
            <View style={styles.summary}>
              <Text style={styles.summaryTitle}>
                {selectedProducts.size} product{selectedProducts.size > 1 ? 's' : ''} selected
              </Text>
              <View style={styles.summaryItems}>
                {Array.from(selectedProducts.entries()).map(([productId, settings]) => {
                  const product = products.find(p => p.id === productId);
                  if (!product) return null;
                  
                  const roleInfo = PRODUCT_ROLES.find(r => r.value === settings.role);
                  
                  return (
                    <View key={productId} style={styles.summaryItem}>
                      <Text style={styles.summaryItemName}>{product.name}</Text>
                      <View style={[styles.summaryItemRole, { backgroundColor: roleInfo?.color }]}>
                        <Text style={styles.summaryItemRoleText}>{roleInfo?.label}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </LinearGradient>
      </SafeAreaView>
    </Modal>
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
  headerTitle: {
    flex: 1,
    marginHorizontal: theme.spacing.md,
  },
  title: {
    ...theme.typography.h6,
    color: theme.colors.text,
    fontWeight: '600',
    textAlign: 'center',
  },
  subtitle: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    marginTop: 2,
  },
  saveButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    ...theme.typography.caption,
    color: 'white',
    fontWeight: '600',
  },
  filters: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
    gap: theme.spacing.md,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.sm,
  },
  searchInput: {
    flex: 1,
    color: theme.colors.text,
    ...theme.typography.body2,
  },
  categoryFilters: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  categoryButton: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  categoryButtonSelected: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  categoryButtonText: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
  },
  categoryButtonTextSelected: {
    color: 'white',
  },
  content: {
    flex: 1,
    paddingHorizontal: theme.spacing.lg,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: theme.spacing.xl,
  },
  loadingText: {
    ...theme.typography.body1,
    color: theme.colors.textSecondary,
  },
  productItem: {
    marginBottom: theme.spacing.md,
  },
  productHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  productHeaderSelected: {
    backgroundColor: theme.colors.primary + '20',
    borderColor: theme.colors.primary,
  },
  productInfo: {
    flex: 1,
  },
  productMainInfo: {
    marginBottom: theme.spacing.xs,
  },
  productName: {
    ...theme.typography.body1,
    color: theme.colors.text,
    fontWeight: '600',
  },
  productNameSelected: {
    color: theme.colors.primary,
  },
  productSku: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  productSkuSelected: {
    color: theme.colors.primary + 'CC',
  },
  productMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  productCategory: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  productCategorySelected: {
    color: theme.colors.primary + 'CC',
  },
  colorIndicator: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  selectionIndicator: {
    marginLeft: theme.spacing.md,
  },
  productSettings: {
    backgroundColor: theme.colors.glass + '80',
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginTop: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.primary + '40',
  },
  settingGroup: {
    marginBottom: theme.spacing.md,
  },
  settingLabel: {
    ...theme.typography.body2,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.sm,
  },
  roleButtons: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  roleButton: {
    flex: 1,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderRadius: theme.borderRadius.sm,
    paddingVertical: theme.spacing.sm,
    alignItems: 'center',
  },
  roleButtonText: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
  },
  roleButtonTextSelected: {
    color: 'white',
  },
  roleDescription: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  priorityButtons: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  priorityButton: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    minWidth: 40,
    alignItems: 'center',
  },
  priorityButtonSelected: {
    backgroundColor: theme.colors.secondary,
    borderColor: theme.colors.secondary,
  },
  priorityButtonText: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
  },
  priorityButtonTextSelected: {
    color: 'white',
  },
  notesInput: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    color: theme.colors.text,
    ...theme.typography.body2,
    minHeight: 60,
    textAlignVertical: 'top',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: theme.spacing.xl,
  },
  emptyStateText: {
    ...theme.typography.body1,
    color: theme.colors.textMuted,
    marginTop: theme.spacing.sm,
  },
  emptyStateSubtext: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    marginTop: theme.spacing.xs,
  },
  summary: {
    backgroundColor: theme.colors.glass,
    borderTopWidth: 1,
    borderTopColor: theme.colors.glassBorder,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  },
  summaryTitle: {
    ...theme.typography.body1,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.sm,
  },
  summaryItems: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  summaryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.background,
    borderRadius: theme.borderRadius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    gap: theme.spacing.xs,
  },
  summaryItemName: {
    ...theme.typography.caption,
    color: theme.colors.text,
  },
  summaryItemRole: {
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 2,
    borderRadius: theme.borderRadius.xs,
  },
  summaryItemRoleText: {
    ...theme.typography.caption,
    color: 'white',
    fontSize: 10,
    fontWeight: '600',
  },
});

export default ProductAttachmentForm;
