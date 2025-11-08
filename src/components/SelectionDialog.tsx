import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  ScrollView,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { GlassCard } from './GlassCard';
import { theme } from '../constants/theme';
import { supabase } from '../../supabase-config';

interface SelectionDialogProps {
  visible: boolean;
  position: { x: number; y: number };
  selectionType: 'delete' | 'add' | 'modify';
  selectionData?: { boundingBox: { x: number; y: number; width: number; height: number }, pencilPath: { x: number; y: number }[] };
  onClose: () => void;
  onDelete: (description?: string) => void;
  onAdd: (description: string) => void;
  onModify?: (description: string, referenceImages: Array<{ url: string; type: 'upload' | 'link' }>) => void;
}

export const SelectionDialog: React.FC<SelectionDialogProps> = ({
  visible,
  position,
  selectionType,
  selectionData,
  onClose,
  onDelete,
  onAdd,
  onModify,
}) => {
  const [addDescription, setAddDescription] = useState('');
  const [deleteDescription, setDeleteDescription] = useState('');
  const [modifyDescription, setModifyDescription] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [dialogPosition, setDialogPosition] = useState({ x: 0, y: 0 });
  const [referenceImages, setReferenceImages] = useState<Array<{ url: string; type: 'upload' | 'link' | 'product'; preview?: string }>>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [showProductSelector, setShowProductSelector] = useState(false);
  const [productImages, setProductImages] = useState<any[]>([]);

  // Load product images when dialog opens
  useEffect(() => {
    const loadProductImages = async () => {
      if (visible && selectionType === 'modify') {
        const { data } = await supabase
          .from('product_media')
          .select('file_url, file_name')
          .eq('media_type', 'input_photo')
          .limit(50);
        
        setProductImages(data || []);
      }
    };
    
    loadProductImages();
  }, [visible, selectionType]);

  // Calculate optimal dialog position to stay within viewport
  useEffect(() => {
    if (visible) {
      const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
      const dialogWidth = 320;
      const dialogHeight = selectionType === 'modify' ? 500 : selectionType === 'add' ? 350 : 320; // Estimated heights
      
      let x = position.x - dialogWidth / 2; // Center horizontally on click point
      let y = position.y - 50; // Slightly above click point
      
      // Ensure dialog stays within horizontal bounds
      if (x < 20) x = 20;
      if (x + dialogWidth > screenWidth - 20) x = screenWidth - dialogWidth - 20;
      
      // Ensure dialog stays within vertical bounds
      if (y < 50) y = 50;
      if (y + dialogHeight > screenHeight - 50) {
        // If dialog would go below screen, position it above the click point
        y = Math.max(50, position.y - dialogHeight - 20);
      }
      
      setDialogPosition({ x, y });
    }
  }, [visible, position, selectionType]);

  const handleDelete = useCallback(async () => {
    console.log('🗑️ Delete button pressed in SelectionDialog');
    console.log('📝 Delete description:', deleteDescription);
    console.log('🔧 onDelete function exists:', typeof onDelete);
    
    setIsProcessing(true);
    try {
      console.log('🚀 Calling onDelete function...');
      await onDelete(deleteDescription.trim() || undefined);
      console.log('✅ Delete operation completed successfully');
      setDeleteDescription('');
      onClose();
    } catch (error) {
      console.error('❌ Delete operation failed:', error);
      Alert.alert('Error', 'Failed to delete selected elements');
    } finally {
      setIsProcessing(false);
    }
  }, [onDelete, onClose, deleteDescription]);

  const handleAdd = useCallback(async () => {
    if (!addDescription.trim()) {
      Alert.alert('Error', 'Please describe what you want to add');
      return;
    }

    setIsProcessing(true);
    try {
      await onAdd(addDescription.trim());
      setAddDescription('');
      onClose();
    } catch (error) {
      Alert.alert('Error', 'Failed to add elements to selected area');
    } finally {
      setIsProcessing(false);
    }
  }, [addDescription, onAdd, onClose]);

  const handleCancel = useCallback(() => {
    setAddDescription('');
    setDeleteDescription('');
    onClose();
  }, [onClose]);

  if (!visible) return null;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      <ScrollView 
        style={styles.overlay}
        contentContainerStyle={styles.scrollContainer}
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        <View 
          style={[
            styles.dialogContainer,
            {
              left: dialogPosition.x,
              top: dialogPosition.y,
            }
          ]}
        >
          <GlassCard 
            style={styles.dialog}
            gradient={['rgba(255, 255, 255, 0.25)', 'rgba(255, 255, 255, 0.15)']}
            borderWidth={2}
          >
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.titleContainer}>
                <Ionicons 
                  name={selectionType === 'delete' ? 'trash-outline' : selectionType === 'modify' ? 'create-outline' : 'add-circle-outline'} 
                  size={24} 
                  color={selectionType === 'delete' ? theme.colors.error : selectionType === 'modify' ? theme.colors.primary : theme.colors.success} 
                />
                <Text style={styles.title}>
                  {selectionType === 'delete' ? 'Delete Elements' : selectionType === 'modify' ? 'Modify Selection' : 'Add Elements'}
                </Text>
              </View>
              <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                <Ionicons name="close" size={20} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Content */}
            <ScrollView 
              style={styles.content}
              contentContainerStyle={styles.contentContainer}
              showsVerticalScrollIndicator={true}
              bounces={false}
            >
              {selectionType === 'modify' ? (
                <View style={styles.modifyContent}>
                  <Text style={styles.description}>
                    Modify the selected area using reference images:
                  </Text>
                  {selectionData && (
                    <Text style={styles.areaInfo}>
                      Selected area: {Math.round(selectionData.boundingBox.width)} × {Math.round(selectionData.boundingBox.height)} px
                    </Text>
                  )}
                  
                  <TextInput
                    style={styles.textInput}
                    placeholder="Describe the modification (e.g., 'Change color to match reference', 'Replace with similar style')"
                    placeholderTextColor={theme.colors.textMuted}
                    value={modifyDescription}
                    onChangeText={setModifyDescription}
                    multiline
                    numberOfLines={2}
                    maxLength={200}
                  />
                  
                  {/* Reference Images Section */}
                  <Text style={styles.referenceLabel}>Reference Images (max 3):</Text>
                  
                  {/* Uploaded/Linked Images */}
                  <View style={styles.referenceImagesGrid}>
                    {referenceImages.map((img, idx) => (
                      <View key={idx} style={styles.referenceImageItem}>
                        <img src={img.url} style={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 4 }} alt={`Ref ${idx + 1}`} />
                        <TouchableOpacity 
                          style={styles.removeReferenceButton}
                          onPress={() => setReferenceImages(prev => prev.filter((_, i) => i !== idx))}
                        >
                          <Ionicons name="close-circle" size={18} color="#DC3545" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                  
                  {/* Upload/Link/Product Selector Buttons */}
                  {referenceImages.length < 3 && (
                    <View style={styles.referenceActions}>
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        id="modify-reference-upload"
                        onChange={(e: any) => {
                          const file = e.target.files?.[0];
                          if (file && referenceImages.length < 3) {
                            const url = URL.createObjectURL(file);
                            setReferenceImages(prev => [...prev, { url, type: 'upload' }]);
                          }
                        }}
                      />
                      <TouchableOpacity 
                        style={styles.uploadButton}
                        onPress={() => document.getElementById('modify-reference-upload')?.click()}
                      >
                        <Ionicons name="cloud-upload-outline" size={16} color={theme.colors.primary} />
                        <Text style={styles.uploadButtonText}>Upload Image</Text>
                      </TouchableOpacity>
                      
                      <TouchableOpacity 
                        style={styles.uploadButton}
                        onPress={() => setShowProductSelector(!showProductSelector)}
                      >
                        <Ionicons name="albums-outline" size={16} color={theme.colors.success} />
                        <Text style={[styles.uploadButtonText, { color: theme.colors.success }]}>
                          From Products ({productImages.length})
                        </Text>
                      </TouchableOpacity>
                      
                      <View style={styles.urlInputContainer}>
                        <TextInput
                          style={styles.urlInput}
                          placeholder="Or paste image URL"
                          placeholderTextColor={theme.colors.textMuted}
                          value={imageUrlInput}
                          onChangeText={setImageUrlInput}
                        />
                        <TouchableOpacity 
                          style={styles.addUrlButton}
                          onPress={() => {
                            if (imageUrlInput.trim() && referenceImages.length < 3) {
                              setReferenceImages(prev => [...prev, { url: imageUrlInput.trim(), type: 'link' }]);
                              setImageUrlInput('');
                            }
                          }}
                        >
                          <Ionicons name="add" size={20} color={theme.colors.success} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                  
                  {/* Product Image Selector */}
                  {showProductSelector && (
                    <ScrollView style={styles.productSelectorScroll} horizontal>
                      <View style={styles.productSelectorGrid}>
                        {productImages.map((img, idx) => (
                          <TouchableOpacity
                            key={idx}
                            onPress={() => {
                              if (referenceImages.length < 3) {
                                setReferenceImages(prev => [...prev, { url: img.file_url, type: 'product' }]);
                                setShowProductSelector(false);
                              }
                            }}
                          >
                            <img
                              src={img.file_url}
                              style={{
                                width: 60,
                                height: 60,
                                objectFit: 'cover',
                                borderRadius: 4,
                                cursor: 'pointer',
                                border: '2px solid rgba(255,255,255,0.2)',
                              }}
                              alt={img.file_name}
                            />
                          </TouchableOpacity>
                        ))}
                      </View>
                    </ScrollView>
                  )}
                  
                  <View style={styles.modifyActions}>
                    <TouchableOpacity onPress={handleCancel} style={styles.cancelButton}>
                      <Text style={styles.cancelButtonText}>Cancel</Text>
                    </TouchableOpacity>
                    
                    <TouchableOpacity 
                      onPress={async () => {
                        if (!modifyDescription.trim()) {
                          Alert.alert('Error', 'Please describe the modification');
                          return;
                        }
                        if (referenceImages.length === 0) {
                          Alert.alert('Error', 'Please add at least 1 reference image');
                          return;
                        }
                        
                        setIsProcessing(true);
                        try {
                          await onModify?.(modifyDescription.trim(), referenceImages);
                          setModifyDescription('');
                          setReferenceImages([]);
                          setImageUrlInput('');
                          onClose();
                        } catch (error) {
                          Alert.alert('Error', 'Failed to modify selection');
                        } finally {
                          setIsProcessing(false);
                        }
                      }}
                      style={styles.modifyButton}
                      disabled={isProcessing || !modifyDescription.trim() || referenceImages.length === 0}
                    >
                      <LinearGradient
                        colors={[theme.colors.primary, theme.colors.primaryLight]}
                        style={styles.modifyButtonGradient}
                      >
                        {isProcessing ? (
                          <ActivityIndicator size="small" color={theme.colors.text} />
                        ) : (
                          <>
                            <Ionicons name="create-outline" size={18} color={theme.colors.text} />
                            <Text style={styles.modifyButtonText}>Modify ({referenceImages.length})</Text>
                          </>
                        )}
                      </LinearGradient>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : selectionType === 'delete' ? (
                <View style={styles.deleteContent}>
                  <Text style={styles.description}>
                    Describe what to delete from the selected area:
                  </Text>
                  {selectionData && (
                    <Text style={styles.areaInfo}>
                      Selected area: {Math.round(selectionData.boundingBox.width)} × {Math.round(selectionData.boundingBox.height)} px ({selectionData.pencilPath.length} precise points)
                    </Text>
                  )}
                  
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g., 'Remove the chair', 'Delete all furniture', 'Clear background objects'... (optional)"
                    placeholderTextColor={theme.colors.textMuted}
                    value={deleteDescription}
                    onChangeText={setDeleteDescription}
                    multiline
                    numberOfLines={3}
                    maxLength={200}
                  />
                  
                  <View style={styles.deleteActions}>
                    <TouchableOpacity onPress={handleCancel} style={styles.cancelButton}>
                      <Text style={styles.cancelButtonText}>Cancel</Text>
                    </TouchableOpacity>
                    
                    <TouchableOpacity onPress={handleDelete} style={styles.deleteButton} disabled={isProcessing}>
                      <LinearGradient
                        colors={[theme.colors.error, '#ff4757']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.deleteButtonGradient}
                      >
                        {isProcessing ? (
                          <ActivityIndicator size="small" color={theme.colors.text} />
                        ) : (
                          <>
                            <Ionicons name="trash-outline" size={18} color={theme.colors.text} />
                            <Text style={styles.deleteButtonText}>Delete</Text>
                          </>
                        )}
                      </LinearGradient>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={styles.addContent}>
                  <Text style={styles.description}>
                    Describe what you want to add to the selected area:
                  </Text>
                  {selectionData && (
                    <Text style={styles.areaInfo}>
                      Target area: {Math.round(selectionData.boundingBox.width)} × {Math.round(selectionData.boundingBox.height)} px ({selectionData.pencilPath.length} precise points)
                    </Text>
                  )}
                  
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g., 'Add a modern chair', 'Place a lamp here', 'Insert decorative plant'..."
                    placeholderTextColor={theme.colors.textMuted}
                    value={addDescription}
                    onChangeText={setAddDescription}
                    multiline
                    numberOfLines={3}
                    maxLength={200}
                  />
                  
                  <View style={styles.addActions}>
                    <TouchableOpacity onPress={handleCancel} style={styles.cancelButton}>
                      <Text style={styles.cancelButtonText}>Cancel</Text>
                    </TouchableOpacity>
                    
                    <TouchableOpacity 
                      onPress={handleAdd} 
                      style={[styles.addButton, !addDescription.trim() && styles.addButtonDisabled]} 
                      disabled={isProcessing || !addDescription.trim()}
                    >
                      <LinearGradient
                        colors={addDescription.trim() ? [theme.colors.success, '#2ed573'] : [theme.colors.textMuted, theme.colors.textMuted]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.addButtonGradient}
                      >
                        {isProcessing ? (
                          <ActivityIndicator size="small" color={theme.colors.text} />
                        ) : (
                          <>
                            <Ionicons name="add-circle-outline" size={18} color={theme.colors.text} />
                            <Text style={styles.addButtonText}>Add Elements</Text>
                          </>
                        )}
                      </LinearGradient>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </ScrollView>
          </GlassCard>
        </View>
      </ScrollView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
  },
  scrollContainer: {
    flexGrow: 1,
    minHeight: '100%',
  },
  dialogContainer: {
    position: 'absolute',
    width: 320,
    zIndex: 1000,
  },
  dialog: {
    padding: 0,
    maxWidth: 320,
    minHeight: 200,
    maxHeight: 400, // Limit maximum height
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: theme.spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  title: {
    ...theme.typography.h3,
    color: theme.colors.text,
  },
  closeButton: {
    padding: theme.spacing.xs,
  },
  content: {
    maxHeight: 300, // Limit content height to allow scrolling
  },
  contentContainer: {
    padding: theme.spacing.lg,
    paddingBottom: theme.spacing.xl, // Extra padding at bottom
  },
  description: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.md,
    lineHeight: 20,
  },
  areaInfo: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    marginBottom: theme.spacing.lg,
    fontStyle: 'italic',
  },
  deleteContent: {
    alignItems: 'stretch',
  },
  addContent: {
    alignItems: 'stretch',
  },
  textInput: {
    ...theme.typography.body,
    color: theme.colors.text,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.lg,
    minHeight: 70,
    maxHeight: 120, // Limit text input height
    textAlignVertical: 'top',
  },
  deleteActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    justifyContent: 'flex-end',
  },
  addActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    justifyContent: 'flex-end',
  },
  cancelButton: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  cancelButtonText: {
    ...theme.typography.button,
    color: theme.colors.textSecondary,
  },
  deleteButton: {
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
  },
  deleteButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  },
  deleteButtonText: {
    ...theme.typography.button,
    color: theme.colors.text,
    fontWeight: '600',
  },
  addButton: {
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
  },
  addButtonDisabled: {
    opacity: 0.5,
  },
  addButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  },
  addButtonText: {
    ...theme.typography.button,
    color: theme.colors.text,
    fontWeight: '600',
  },
  // Modify styles
  modifyContent: {
    gap: 12,
  },
  referenceLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.text,
    marginTop: 8,
  },
  referenceImagesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  referenceImageItem: {
    position: 'relative',
    width: 60,
    height: 60,
  },
  removeReferenceButton: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 12,
  },
  referenceActions: {
    gap: 8,
  },
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 10,
    backgroundColor: theme.colors.glass,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    justifyContent: 'center',
  },
  uploadButtonText: {
    fontSize: 12,
    color: theme.colors.primary,
    fontWeight: '500',
  },
  urlInputContainer: {
    flexDirection: 'row',
    gap: 6,
  },
  urlInput: {
    flex: 1,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: theme.colors.text,
    fontSize: 12,
  },
  addUrlButton: {
    backgroundColor: theme.colors.success + '20',
    borderRadius: 8,
    padding: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modifyActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  modifyButton: {
    flex: 1,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
  },
  modifyButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  },
  modifyButtonText: {
    ...theme.typography.button,
    color: theme.colors.text,
    fontWeight: '600',
  },
  productSelectorScroll: {
    maxHeight: 80,
    marginTop: 8,
  },
  productSelectorGrid: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 4,
  },
});
