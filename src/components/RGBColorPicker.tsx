import React, { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, Modal, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassCard } from './GlassCard';
import { theme } from '../constants/theme';

interface RGBColorPickerProps {
  visible: boolean;
  initialColor: { r: number; g: number; b: number };
  onColorChange: (color: { r: number; g: number; b: number }) => void;
  onClose: () => void;
}

export const RGBColorPicker: React.FC<RGBColorPickerProps> = ({
  visible,
  initialColor,
  onColorChange,
  onClose,
}) => {
  const [color, setColor] = useState(initialColor);

  const handleColorChange = (component: 'r' | 'g' | 'b', value: string) => {
    const numValue = Math.max(0, Math.min(255, parseInt(value) || 0));
    const newColor = { ...color, [component]: numValue };
    setColor(newColor);
    onColorChange(newColor);
  };

  const getHexColor = () => {
    return `#${color.r.toString(16).padStart(2, '0')}${color.g.toString(16).padStart(2, '0')}${color.b.toString(16).padStart(2, '0')}`;
  };

  const presetColors = [
    { name: 'Red', r: 255, g: 0, b: 0 },
    { name: 'Green', r: 0, g: 255, b: 0 },
    { name: 'Blue', r: 0, g: 0, b: 255 },
    { name: 'Yellow', r: 255, g: 255, b: 0 },
    { name: 'Magenta', r: 255, g: 0, b: 255 },
    { name: 'Cyan', r: 0, g: 255, b: 255 },
    { name: 'Orange', r: 255, g: 165, b: 0 },
    { name: 'Purple', r: 128, g: 0, b: 128 },
    { name: 'Pink', r: 255, g: 192, b: 203 },
    { name: 'Brown', r: 165, g: 42, b: 42 },
    { name: 'Gray', r: 128, g: 128, b: 128 },
    { name: 'Black', r: 0, g: 0, b: 0 },
  ];

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <GlassCard style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.title}>RGB Color Picker</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color={theme.colors.text} />
            </TouchableOpacity>
          </View>

          {/* Color Preview */}
          <View style={styles.colorPreview}>
            <View style={[styles.colorSwatch, { backgroundColor: getHexColor() }]} />
            <Text style={styles.hexText}>{getHexColor().toUpperCase()}</Text>
          </View>

          {/* RGB Inputs */}
          <View style={styles.rgbInputs}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>R</Text>
              <TextInput
                style={styles.input}
                value={color.r.toString()}
                onChangeText={(value) => handleColorChange('r', value)}
                keyboardType="numeric"
                maxLength={3}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>G</Text>
              <TextInput
                style={styles.input}
                value={color.g.toString()}
                onChangeText={(value) => handleColorChange('g', value)}
                keyboardType="numeric"
                maxLength={3}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>B</Text>
              <TextInput
                style={styles.input}
                value={color.b.toString()}
                onChangeText={(value) => handleColorChange('b', value)}
                keyboardType="numeric"
                maxLength={3}
              />
            </View>
          </View>

          {/* Preset Colors */}
          <Text style={styles.sectionTitle}>Quick Colors</Text>
          <View style={styles.presetColors}>
            {presetColors.map((preset) => (
              <TouchableOpacity
                key={preset.name}
                style={[
                  styles.presetColor,
                  { backgroundColor: `rgb(${preset.r}, ${preset.g}, ${preset.b})` }
                ]}
                onPress={() => {
                  setColor(preset);
                  onColorChange(preset);
                }}
              />
            ))}
          </View>

          {/* Apply Button */}
          <TouchableOpacity style={styles.applyButton} onPress={onClose}>
            <Text style={styles.applyText}>Apply Color</Text>
          </TouchableOpacity>
        </GlassCard>
      </View>
    </Modal>
  );
};

const styles = {
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.lg,
  },
  container: {
    width: Platform.OS === 'web' ? 400 : '90%',
    maxHeight: '80%',
    padding: theme.spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
  },
  title: {
    ...theme.typography.h2,
    color: theme.colors.text,
  },
  closeButton: {
    padding: theme.spacing.xs,
  },
  colorPreview: {
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
  },
  colorSwatch: {
    width: 80,
    height: 80,
    borderRadius: theme.borderRadius.lg,
    marginBottom: theme.spacing.sm,
    borderWidth: 2,
    borderColor: theme.colors.glassBorder,
  },
  hexText: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontFamily: 'monospace',
  },
  rgbInputs: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  inputGroup: {
    flex: 1,
    alignItems: 'center',
  },
  inputLabel: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xs,
    fontWeight: '600',
  },
  input: {
    ...theme.typography.body,
    color: theme.colors.text,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.sm,
    textAlign: 'center',
    width: '100%',
  },
  sectionTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
  },
  presetColors: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.lg,
  },
  presetColor: {
    width: 40,
    height: 40,
    borderRadius: theme.borderRadius.md,
    borderWidth: 2,
    borderColor: theme.colors.glassBorder,
  },
  applyButton: {
    backgroundColor: theme.colors.primary,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    alignItems: 'center',
  },
  applyText: {
    ...theme.typography.body,
    color: theme.colors.background,
    fontWeight: '600',
  },
};
