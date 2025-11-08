import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassCard } from './GlassCard';
import { theme } from '../constants/theme';

interface TextInputDialogProps {
  visible: boolean;
  position: { x: number; y: number };
  initialText: string;
  onSave: (text: string) => void;
  onCancel: () => void;
}

export const TextInputDialog: React.FC<TextInputDialogProps> = ({
  visible,
  position,
  initialText,
  onSave,
  onCancel,
}) => {
  const [text, setText] = useState(initialText);

  useEffect(() => {
    setText(initialText);
  }, [initialText, visible]);

  const handleSave = () => {
    onSave(text);
  };

  const handleCancel = () => {
    setText('');
    onCancel();
  };

  if (!visible) return null;

  const dialogLeft = Platform.OS === 'web' 
    ? Math.min(Math.max(20, position.x), window.innerWidth - 320)
    : Math.min(position.x, 250);
  const dialogTop = Platform.OS === 'web'
    ? Math.min(Math.max(20, position.y), window.innerHeight - 200)
    : Math.min(position.y, 300);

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
            <Text style={styles.title}>Add Text</Text>
            <TouchableOpacity onPress={handleCancel} style={styles.closeButton}>
              <Ionicons name="close" size={20} color={theme.colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.inputSection}>
            <TextInput
              style={styles.textInput}
              placeholder="Enter your text..."
              placeholderTextColor={theme.colors.textMuted}
              value={text}
              onChangeText={setText}
              multiline
              numberOfLines={3}
              autoFocus
            />
          </View>

          <View style={styles.fontSizeSection}>
            <Text style={styles.sectionLabel}>Font Size</Text>
            <View style={styles.sizeButtons}>
              {[12, 16, 20, 24, 32].map(size => (
                <TouchableOpacity
                  key={size}
                  style={styles.sizeButton}
                  onPress={() => {
                    // This would update the font size - for now just visual feedback
                  }}
                >
                  <Text style={[styles.sizeButtonText, { fontSize: Math.min(size, 16) }]}>
                    {size}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.actions}>
            <TouchableOpacity onPress={handleCancel} style={styles.cancelButton}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            
            <TouchableOpacity onPress={handleSave} style={styles.saveButton}>
              <Text style={styles.saveButtonText}>Add Text</Text>
            </TouchableOpacity>
          </View>
        </GlassCard>
      </View>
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
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    zIndex: 1000,
    ...(Platform.OS === 'web' && {
      position: 'fixed' as any,
      width: '100vw',
      height: '100vh',
    }),
  },
  dialog: {
    position: 'absolute',
    width: 300,
    zIndex: 1001,
  },
  card: {
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    ...(Platform.OS === 'web' && {
      boxShadow: '0 10px 25px rgba(0, 0, 0, 0.5)' as any,
    }),
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
  },
  title: {
    ...theme.typography.h3,
    color: theme.colors.text,
  },
  closeButton: {
    padding: theme.spacing.sm,
  },
  inputSection: {
    marginBottom: theme.spacing.lg,
  },
  textInput: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    color: theme.colors.text,
    fontSize: 16,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  fontSizeSection: {
    marginBottom: theme.spacing.lg,
  },
  sectionLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sizeButtons: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  sizeButton: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  sizeButtonText: {
    color: theme.colors.text,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  cancelButton: {
    flex: 1,
    padding: theme.spacing.md,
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
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
  },
  saveButtonText: {
    color: theme.colors.text,
    fontWeight: '600',
  },
});
