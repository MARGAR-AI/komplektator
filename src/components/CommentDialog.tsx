import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Platform, Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { GlassCard } from './GlassCard';
import { GoogleImageSearch } from './GoogleImageSearch';
import { theme } from '../constants/theme';
import { Comment, Attachment } from '../types/navigation';

interface CommentDialogProps {
  visible: boolean;
  position: { x: number; y: number };
  annotationId?: string;
  onClose: () => void;
  onSave: (comment: Omit<Comment, 'id' | 'createdAt'>) => void;
  authorName?: string;
}

export const CommentDialog: React.FC<CommentDialogProps> = ({
  visible,
  position,
  annotationId,
  onClose,
  onSave,
  authorName = 'User',
}) => {
  console.log('🎨 CommentDialog rendered with authorName:', authorName);
  
  const [content, setContent] = useState('');
  const [type, setType] = useState<'general' | 'annotation' | 'suggestion' | 'issue'>('general');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [showImageSearch, setShowImageSearch] = useState(false);

  const handleAttachFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: true,
      });

      if (!result.canceled && result.assets) {
        const newAttachments: Attachment[] = result.assets.map(asset => ({
          id: Date.now().toString() + Math.random(),
          fileName: asset.name,
          fileSize: asset.size || 0,
          fileType: asset.mimeType || 'application/octet-stream',
          url: asset.uri,
          uploadedAt: new Date().toISOString(),
        }));
        
        setAttachments(prev => [...prev, ...newAttachments]);
      }
    } catch (error) {
      console.error('Error picking document:', error);
      Alert.alert('Error', 'Failed to attach file. Please try again.');
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments(prev => prev.filter(att => att.id !== id));
  };

  const handleImageSelect = (imageUrl: string, title: string) => {
    const newAttachment: Attachment = {
      id: Date.now().toString() + Math.random(),
      fileName: title || 'Google Image',
      fileSize: 0, // Unknown size for web images
      fileType: 'image/jpeg',
      url: imageUrl,
      uploadedAt: new Date().toISOString(),
    };
    
    setAttachments(prev => [...prev, newAttachment]);
  };

  const handleOpenImageSearch = () => {
    setShowImageSearch(true);
  };

  const handleCloseImageSearch = () => {
    setShowImageSearch(false);
  };

  const handleSave = () => {
    if (!content.trim()) {
      Alert.alert('Error', 'Please enter a comment.');
      return;
    }

    const comment: Omit<Comment, 'id' | 'createdAt'> = {
      type,
      content: content.trim(),
      author: authorName,
      annotationId,
      replies: [],
      attachments,
      position: annotationId ? undefined : position,
    };

    onSave(comment);
    
    // Reset form
    setContent('');
    setType('general');
    setAttachments([]);
    onClose();
  };

  const getTypeColor = (commentType: string) => {
    switch (commentType) {
      case 'suggestion': return theme.colors.primary;
      case 'issue': return theme.colors.error;
      case 'annotation': return theme.colors.warning;
      default: return theme.colors.success;
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  if (!visible) return null;

  const dialogLeft = Platform.OS === 'web' 
    ? Math.min(Math.max(20, position.x - 180), window.innerWidth - 380) // Center dialog on click point
    : Math.min(position.x, 300);
  const dialogTop = Platform.OS === 'web'
    ? Math.min(Math.max(80, position.y - 50), window.innerHeight - 520) // Avoid header overlap
    : Math.min(position.y, 400);

  return (
    <View style={[styles.overlay, Platform.OS === 'web' && { position: 'fixed' as any }]}>
      <View 
        style={[
          styles.dialog,
          {
            left: dialogLeft,
            top: dialogTop,
          }
        ]}
      >
        <GlassCard style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Add Comment</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={20} color={theme.colors.text} />
            </TouchableOpacity>
          </View>

          {/* Comment Type Selector */}
          <View style={styles.typeSelector}>
            <Text style={styles.sectionLabel}>Type</Text>
            <View style={styles.typeButtons}>
              {(['general', 'suggestion', 'issue', 'annotation'] as const).map((commentType) => (
                <TouchableOpacity
                  key={commentType}
                  style={[
                    styles.typeButton,
                    { backgroundColor: type === commentType ? getTypeColor(commentType) : theme.colors.glass }
                  ]}
                  onPress={() => setType(commentType)}
                >
                  <Text style={[
                    styles.typeButtonText,
                    { color: type === commentType ? theme.colors.text : theme.colors.textSecondary }
                  ]}>
                    {commentType.charAt(0).toUpperCase() + commentType.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Comment Content */}
          <View style={styles.contentSection}>
            <Text style={styles.sectionLabel}>Comment</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Enter your comment..."
              placeholderTextColor={theme.colors.textMuted}
              value={content}
              onChangeText={setContent}
              multiline
              numberOfLines={4}
            />
          </View>

          {/* Attachments */}
          <View style={styles.attachmentSection}>
            <View style={styles.attachmentHeader}>
              <Text style={styles.sectionLabel}>Attachments</Text>
              <View style={styles.attachmentButtons}>
                <TouchableOpacity onPress={handleAttachFile} style={styles.attachButton}>
                  <Ionicons name="attach" size={16} color={theme.colors.primary} />
                  <Text style={styles.attachButtonText}>File</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleOpenImageSearch} style={styles.attachButton}>
                  <Ionicons name="search" size={16} color={theme.colors.success} />
                  <Text style={[styles.attachButtonText, { color: theme.colors.success }]}>Images</Text>
                </TouchableOpacity>
              </View>
            </View>
            
            {attachments.map((attachment) => (
              <View key={attachment.id} style={styles.attachmentItem}>
                <View style={styles.attachmentThumbnail}>
                  {attachment.fileType.startsWith('image/') ? (
                    <View style={styles.imageThumbnail}>
                      {Platform.OS === 'web' ? (
                        <img
                          src={attachment.url}
                          alt={attachment.fileName}
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            borderRadius: '4px',
                          }}
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                            const parent = (e.target as HTMLImageElement).parentElement;
                            if (parent) {
                              parent.innerHTML = '<div style="display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; font-size: 14px;">🖼️</div>';
                            }
                          }}
                        />
                      ) : (
                        <Text style={styles.thumbnailText}>🖼️</Text>
                      )}
                    </View>
                  ) : attachment.fileType.includes('pdf') ? (
                    <View style={styles.pdfThumbnail}>
                      <Text style={styles.thumbnailText}>📄</Text>
                    </View>
                  ) : attachment.fileType.startsWith('video/') ? (
                    <View style={styles.videoThumbnail}>
                      <Text style={styles.thumbnailText}>🎥</Text>
                    </View>
                  ) : (
                    <View style={styles.fileThumbnail}>
                      <Ionicons name="document" size={16} color={theme.colors.textSecondary} />
                    </View>
                  )}
                </View>
                <View style={styles.attachmentInfo}>
                  <View style={styles.attachmentDetails}>
                    <Text style={styles.attachmentName}>{attachment.fileName}</Text>
                    <Text style={styles.attachmentSize}>{formatFileSize(attachment.fileSize)}</Text>
                  </View>
                </View>
                <TouchableOpacity 
                  onPress={() => handleRemoveAttachment(attachment.id)}
                  style={styles.removeAttachment}
                >
                  <Ionicons name="close-circle" size={20} color={theme.colors.error} />
                </TouchableOpacity>
              </View>
            ))}
          </View>

          {/* Action Buttons */}
          <View style={styles.actions}>
            <TouchableOpacity onPress={onClose} style={styles.cancelButton}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            
            <TouchableOpacity onPress={handleSave} style={styles.saveButton}>
              <LinearGradient
                colors={theme.colors.gradients.primary}
                style={styles.saveButtonGradient}
              >
                <Text style={styles.saveButtonText}>Save Comment</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </GlassCard>
      </View>

      {/* Google Image Search Modal */}
      <GoogleImageSearch
        visible={showImageSearch}
        onClose={handleCloseImageSearch}
        onImageSelect={handleImageSelect}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    zIndex: 1000,
    ...(Platform.OS === 'web' && {
      position: 'fixed' as any,
      width: '100vw',
      height: '100vh',
    }),
  },
  dialog: {
    position: 'absolute',
    width: 360,
    maxHeight: 350, // Even smaller height
    zIndex: 1001,
  },
  card: {
    padding: theme.spacing.md, // Smaller padding
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    maxHeight: 330, // Even smaller height
    display: 'flex',
    flexDirection: 'column',
    ...(Platform.OS === 'web' && {
      overflowY: 'auto' as any,
      boxShadow: '0 10px 25px rgba(0, 0, 0, 0.5)' as any,
    }),
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.md, // Reduced margin
  },
  title: {
    ...theme.typography.h3,
    color: theme.colors.text,
  },
  closeButton: {
    padding: theme.spacing.sm,
  },
  typeSelector: {
    marginBottom: theme.spacing.md, // Reduced margin
  },
  sectionLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  typeButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  typeButton: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.sm,
  },
  typeButtonText: {
    ...theme.typography.caption,
    fontWeight: '600',
  },
  contentSection: {
    marginBottom: theme.spacing.md, // Reduced margin
  },
  textInput: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    color: theme.colors.text,
    fontSize: 14,
    minHeight: 60, // Reduced height
    maxHeight: 80, // Limit max height
    textAlignVertical: 'top',
  },
  attachmentSection: {
    marginBottom: theme.spacing.md, // Reduced margin
  },
  attachmentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  attachmentButtons: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  attachButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  attachButtonText: {
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  attachmentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.sm,
    marginBottom: theme.spacing.xs,
  },
  attachmentThumbnail: {
    width: 32,
    height: 32,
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
  fileThumbnail: {
    backgroundColor: theme.colors.glass,
    width: '100%',
    height: '100%',
    borderRadius: theme.borderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailText: {
    fontSize: 14,
  },
  attachmentInfo: {
    flex: 1,
  },
  attachmentDetails: {
    flex: 1,
  },
  attachmentName: {
    color: theme.colors.text,
    fontSize: 12,
    fontWeight: '500',
  },
  attachmentSize: {
    color: theme.colors.textMuted,
    fontSize: 10,
  },
  removeAttachment: {
    padding: theme.spacing.xs,
  },
  actions: {
    flexDirection: 'row',
    gap: theme.spacing.sm, // Smaller gap
    marginTop: theme.spacing.sm, // Smaller top margin
  },
  cancelButton: {
    flex: 1,
    padding: theme.spacing.sm, // Smaller padding
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.glass,
    alignItems: 'center',
  },
  cancelButtonText: {
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  saveButton: {
    flex: 1,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
  },
  saveButtonGradient: {
    padding: theme.spacing.sm, // Smaller padding
    alignItems: 'center',
  },
  saveButtonText: {
    color: theme.colors.text,
    fontWeight: '600',
  },
});
