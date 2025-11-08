import React, { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, Modal, ScrollView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassCard } from './GlassCard';
import { theme } from '../constants/theme';

interface PantoneColor {
  code: string;
  name: string;
  hex: string;
  rgb: { r: number; g: number; b: number };
}

interface PantoneReferenceProps {
  visible: boolean;
  onColorSelect: (pantoneCode: string, hexColor: string) => void;
  onClose: () => void;
}

export const PantoneReference: React.FC<PantoneReferenceProps> = ({
  visible,
  onColorSelect,
  onClose,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  // Popular Pantone colors with their hex equivalents
  const pantoneColors: PantoneColor[] = [
    { code: 'PMS 186', name: 'Red', hex: '#CE2029', rgb: { r: 206, g: 32, b: 41 } },
    { code: 'PMS 286', name: 'Blue', hex: '#0033A0', rgb: { r: 0, g: 51, b: 160 } },
    { code: 'PMS 355', name: 'Green', hex: '#009639', rgb: { r: 0, g: 150, b: 57 } },
    { code: 'PMS 109', name: 'Yellow', hex: '#FFD100', rgb: { r: 255, g: 209, b: 0 } },
    { code: 'PMS 2685', name: 'Purple', hex: '#663399', rgb: { r: 102, g: 51, b: 153 } },
    { code: 'PMS 021', name: 'Orange', hex: '#FF6900', rgb: { r: 255, g: 105, b: 0 } },
    { code: 'PMS 213', name: 'Pink', hex: '#FF69B4', rgb: { r: 255, g: 105, b: 180 } },
    { code: 'PMS 432', name: 'Gray', hex: '#7D7F7D', rgb: { r: 125, g: 127, b: 125 } },
    { code: 'PMS Black', name: 'Black', hex: '#000000', rgb: { r: 0, g: 0, b: 0 } },
    { code: 'PMS Cool Gray 1', name: 'Light Gray', hex: '#F0F0F0', rgb: { r: 240, g: 240, b: 240 } },
    { code: 'PMS 300', name: 'Cyan', hex: '#005CE6', rgb: { r: 0, g: 92, b: 230 } },
    { code: 'PMS 485', name: 'Bright Red', hex: '#DA020E', rgb: { r: 218, g: 2, b: 14 } },
    { code: 'PMS 347', name: 'Forest Green', hex: '#009E60', rgb: { r: 0, g: 158, b: 96 } },
    { code: 'PMS 2925', name: 'Sky Blue', hex: '#009CDE', rgb: { r: 0, g: 156, b: 222 } },
    { code: 'PMS 7455', name: 'Teal', hex: '#00A0B0', rgb: { r: 0, g: 160, b: 176 } },
    { code: 'PMS 144', name: 'Gold', hex: '#FFCC33', rgb: { r: 255, g: 204, b: 51 } },
    { code: 'PMS 5415', name: 'Navy', hex: '#003366', rgb: { r: 0, g: 51, b: 102 } },
    { code: 'PMS 7421', name: 'Mint', hex: '#66CCCC', rgb: { r: 102, g: 204, b: 204 } },
    { code: 'PMS 18-3838', name: 'Ultra Violet', hex: '#5F4B8B', rgb: { r: 95, g: 75, b: 139 } },
    { code: 'PMS 15-0343', name: 'Greenery', hex: '#88B04B', rgb: { r: 136, g: 176, b: 75 } },
    { code: 'PMS 13-1520', name: 'Living Coral', hex: '#FF6F61', rgb: { r: 255, g: 111, b: 97 } },
    { code: 'PMS 19-4052', name: 'Classic Blue', hex: '#0F4C75', rgb: { r: 15, g: 76, b: 117 } },
    { code: 'PMS 17-5104', name: 'Illuminating', hex: '#F5DF4D', rgb: { r: 245, g: 223, b: 77 } },
    { code: 'PMS 13-0647', name: 'Ultimate Gray', hex: '#939597', rgb: { r: 147, g: 149, b: 151 } },
  ];

  const filteredColors = pantoneColors.filter(color =>
    color.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    color.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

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
            <Text style={styles.title}>Pantone Color Reference</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color={theme.colors.text} />
            </TouchableOpacity>
          </View>

          {/* Search */}
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={20} color={theme.colors.textSecondary} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search Pantone colors..."
              placeholderTextColor={theme.colors.textMuted}
              value={searchTerm}
              onChangeText={setSearchTerm}
            />
          </View>

          {/* Color List */}
          <ScrollView style={styles.colorList} showsVerticalScrollIndicator={false}>
            {filteredColors.map((color) => (
              <TouchableOpacity
                key={color.code}
                style={styles.colorItem}
                onPress={() => onColorSelect(color.code, color.hex)}
              >
                <View style={[styles.colorSwatch, { backgroundColor: color.hex }]} />
                <View style={styles.colorInfo}>
                  <Text style={styles.colorCode}>{color.code}</Text>
                  <Text style={styles.colorName}>{color.name}</Text>
                  <Text style={styles.colorHex}>{color.hex}</Text>
                  <Text style={styles.colorRgb}>
                    RGB({color.rgb.r}, {color.rgb.g}, {color.rgb.b})
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Info */}
          <View style={styles.infoContainer}>
            <Text style={styles.infoText}>
              💡 Tip: These are approximate hex equivalents of Pantone colors for digital use.
            </Text>
          </View>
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
    width: Platform.OS === 'web' ? 500 : '95%',
    maxHeight: '90%',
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
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    marginBottom: theme.spacing.lg,
  },
  searchInput: {
    ...theme.typography.body,
    color: theme.colors.text,
    flex: 1,
    marginLeft: theme.spacing.sm,
  },
  colorList: {
    flex: 1,
    marginBottom: theme.spacing.md,
  },
  colorItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: theme.spacing.md,
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    marginBottom: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  colorSwatch: {
    width: 50,
    height: 50,
    borderRadius: theme.borderRadius.md,
    marginRight: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  colorInfo: {
    flex: 1,
  },
  colorCode: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: 2,
  },
  colorName: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: 2,
  },
  colorHex: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    fontFamily: 'monospace',
    marginBottom: 2,
  },
  colorRgb: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    fontFamily: 'monospace',
    fontSize: 10,
  },
  infoContainer: {
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  infoText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    fontSize: 11,
  },
};
