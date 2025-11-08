import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Image,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../constants/theme';
import { GlassCard } from './GlassCard';

interface ChatGPTVisualGeneratorProps {
  visible: boolean;
  onClose: () => void;
  onImageGenerated: (imageUrl: string, prompt: string) => void;
  apiKey?: string;
}

interface GeneratedImage {
  url: string;
  prompt: string;
  timestamp: string;
}

export const ChatGPTVisualGenerator: React.FC<ChatGPTVisualGeneratorProps> = ({
  visible,
  onClose,
  onImageGenerated,
  apiKey,
}) => {
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [selectedStyle, setSelectedStyle] = useState<string>('realistic');
  const [selectedSize, setSelectedSize] = useState<string>('1024x1024');

  const styles = [
    { id: 'realistic', name: 'Realistic', icon: 'camera-outline' },
    { id: 'artistic', name: 'Artistic', icon: 'brush-outline' },
    { id: 'cartoon', name: 'Cartoon', icon: 'happy-outline' },
    { id: 'sketch', name: 'Sketch', icon: 'pencil-outline' },
    { id: 'digital-art', name: 'Digital Art', icon: 'color-palette-outline' },
    { id: 'watercolor', name: 'Watercolor', icon: 'water-outline' },
  ];

  const sizes = [
    { id: '1024x1024', name: '1:1 Square', width: 1024, height: 1024 },
    { id: '1792x1024', name: '16:9 Landscape', width: 1792, height: 1024 },
    { id: '1024x1792', name: '9:16 Portrait', width: 1024, height: 1792 },
  ];

  const promptSuggestions = [
    "A modern website interface with clean design",
    "Mobile app mockup with gradient background",
    "Dashboard UI with charts and graphs",
    "E-commerce product page layout",
    "Social media app interface",
    "Landing page hero section",
    "Login screen with glass morphism",
    "Dark theme admin panel",
  ];

  const enhancePrompt = useCallback((basePrompt: string): string => {
    const styleEnhancements = {
      realistic: "photorealistic, high quality, professional",
      artistic: "artistic, creative, expressive, beautiful composition",
      cartoon: "cartoon style, colorful, playful, animated",
      sketch: "hand-drawn sketch, pencil art, line art",
      'digital-art': "digital art, vibrant colors, modern design",
      watercolor: "watercolor painting, soft colors, artistic brush strokes",
    };

    const enhancement = styleEnhancements[selectedStyle as keyof typeof styleEnhancements];
    return `${basePrompt}, ${enhancement}, UI/UX design, high resolution, professional quality`;
  }, [selectedStyle]);

  const generateImage = useCallback(async () => {
    if (!prompt.trim()) {
      Alert.alert('Error', 'Please enter a prompt for image generation');
      return;
    }

    if (!apiKey) {
      console.log('DEBUG: API key is missing:', apiKey);
      Alert.alert('Error', 'OpenAI API key is required. Please configure it in settings.');
      return;
    }

    console.log('DEBUG: Starting image generation with API key:', apiKey ? 'Present' : 'Missing');

    setIsGenerating(true);

    try {
      const enhancedPrompt = enhancePrompt(prompt);
      const selectedSizeObj = sizes.find(s => s.id === selectedSize);

      const response = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'dall-e-3',
          prompt: enhancedPrompt,
          n: 1,
          size: selectedSize,
          quality: 'hd',
          style: selectedStyle === 'realistic' ? 'natural' : 'vivid',
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error?.message || `API Error: ${response.statusText}`);
      }

      const data = await response.json();
      const imageUrl = data.data[0].url;

      const newImage: GeneratedImage = {
        url: imageUrl,
        prompt: enhancedPrompt,
        timestamp: new Date().toISOString(),
      };

      setGeneratedImages(prev => [newImage, ...prev]);
      
      // Auto-select the generated image
      onImageGenerated(imageUrl, enhancedPrompt);
      
      Alert.alert(
        'Success!', 
        'Image generated successfully! It has been automatically loaded into the canvas.',
        [
          { text: 'Generate Another', style: 'default' },
          { text: 'Close', onPress: onClose, style: 'cancel' },
        ]
      );

    } catch (error: any) {
      console.error('Image generation error:', error);
      
      let errorMessage = error.message || 'Failed to generate image. Please check your API key and try again.';
      let errorTitle = 'Generation Failed';
      
      if (error.message?.includes('Billing hard limit')) {
        errorTitle = 'Billing Limit Reached';
        errorMessage = `Your OpenAI account has reached its spending limit.
        
To fix this:
1. Go to https://platform.openai.com/account/billing
2. Add a payment method
3. Increase your spending limit
4. DALL-E 3 costs ~$0.04-0.12 per image

Would you like to try the regular upload feature instead?`;
      } else if (error.message?.includes('insufficient_quota')) {
        errorTitle = 'Quota Exceeded';
        errorMessage = 'Your OpenAI API quota has been exceeded. Please check your billing settings or try again later.';
      }
      
      Alert.alert(errorTitle, errorMessage);
    } finally {
      setIsGenerating(false);
    }
  }, [prompt, selectedStyle, selectedSize, apiKey, enhancePrompt, onImageGenerated, onClose]);

  const useGeneratedImage = useCallback((image: GeneratedImage) => {
    onImageGenerated(image.url, image.prompt);
    onClose();
  }, [onImageGenerated, onClose]);

  const useSuggestion = useCallback((suggestion: string) => {
    setPrompt(suggestion);
  }, []);

  if (!visible) return null;

  return (
    <View style={styles_component.overlay}>
      <GlassCard style={styles_component.modal}>
        <View style={styles_component.header}>
          <View style={styles_component.headerLeft}>
            <Ionicons name="sparkles-outline" size={24} color={theme.colors.primary} />
            <Text style={styles_component.title}>ChatGPT Visual Generator</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles_component.closeButton}>
            <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles_component.content} showsVerticalScrollIndicator={false}>
          {/* Prompt Input */}
          <View style={styles_component.section}>
            <Text style={styles_component.sectionTitle}>Describe Your Visual</Text>
            <TextInput
              style={styles_component.promptInput}
              value={prompt}
              onChangeText={setPrompt}
              placeholder="Describe the image you want to generate..."
              placeholderTextColor={theme.colors.textMuted}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          {/* Prompt Suggestions */}
          <View style={styles_component.section}>
            <Text style={styles_component.sectionTitle}>Quick Ideas</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles_component.suggestionsContainer}>
                {promptSuggestions.map((suggestion, index) => (
                  <TouchableOpacity
                    key={index}
                    style={styles_component.suggestionChip}
                    onPress={() => useSuggestion(suggestion)}
                  >
                    <Text style={styles_component.suggestionText}>{suggestion}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          </View>

          {/* Style Selection */}
          <View style={styles_component.section}>
            <Text style={styles_component.sectionTitle}>Art Style</Text>
            <View style={styles_component.stylesGrid}>
              {styles.map((style) => (
                <TouchableOpacity
                  key={style.id}
                  style={[
                    styles_component.styleButton,
                    selectedStyle === style.id && styles_component.styleButtonActive
                  ]}
                  onPress={() => setSelectedStyle(style.id)}
                >
                  <Ionicons 
                    name={style.icon as any} 
                    size={20} 
                    color={selectedStyle === style.id ? theme.colors.primary : theme.colors.textSecondary} 
                  />
                  <Text style={[
                    styles_component.styleButtonText,
                    selectedStyle === style.id && styles_component.styleButtonTextActive
                  ]}>
                    {style.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Size Selection */}
          <View style={styles_component.section}>
            <Text style={styles_component.sectionTitle}>Image Size</Text>
            <View style={styles_component.sizesContainer}>
              {sizes.map((size) => (
                <TouchableOpacity
                  key={size.id}
                  style={[
                    styles_component.sizeButton,
                    selectedSize === size.id && styles_component.sizeButtonActive
                  ]}
                  onPress={() => setSelectedSize(size.id)}
                >
                  <Text style={[
                    styles_component.sizeButtonText,
                    selectedSize === size.id && styles_component.sizeButtonTextActive
                  ]}>
                    {size.name}
                  </Text>
                  <Text style={styles_component.sizeButtonSubtext}>
                    {size.width}×{size.height}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Generate Button */}
          <TouchableOpacity
            style={[
              styles_component.generateButton,
              (isGenerating || !prompt.trim()) && styles_component.generateButtonDisabled
            ]}
            onPress={generateImage}
            disabled={isGenerating || !prompt.trim()}
          >
            {isGenerating ? (
              <ActivityIndicator color={theme.colors.text} size="small" />
            ) : (
              <Ionicons name="sparkles" size={20} color={theme.colors.text} />
            )}
            <Text style={styles_component.generateButtonText}>
              {isGenerating ? 'Generating...' : 'Generate Visual'}
            </Text>
          </TouchableOpacity>

          {/* Generated Images */}
          {generatedImages.length > 0 && (
            <View style={styles_component.section}>
              <Text style={styles_component.sectionTitle}>Generated Images</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles_component.imagesContainer}>
                  {generatedImages.map((image, index) => (
                    <TouchableOpacity
                      key={index}
                      style={styles_component.imageCard}
                      onPress={() => useGeneratedImage(image)}
                    >
                      <Image source={{ uri: image.url }} style={styles_component.generatedImage} />
                      <View style={styles_component.imageOverlay}>
                        <Ionicons name="download-outline" size={20} color={theme.colors.text} />
                        <Text style={styles_component.imageOverlayText}>Use This</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}
        </ScrollView>
      </GlassCard>
    </View>
  );
};

const styles_component = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  modal: {
    width: '90%',
    maxWidth: 600,
    maxHeight: '90%',
    margin: theme.spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  title: {
    ...theme.typography.h3,
    color: theme.colors.text,
  },
  closeButton: {
    padding: theme.spacing.sm,
  },
  content: {
    flex: 1,
    padding: theme.spacing.lg,
  },
  section: {
    marginBottom: theme.spacing.xl,
  },
  sectionTitle: {
    ...theme.typography.subtitle1,
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
  },
  promptInput: {
    ...theme.typography.body1,
    color: theme.colors.text,
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    minHeight: 100,
  },
  suggestionsContainer: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  suggestionChip: {
    backgroundColor: theme.colors.glass,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  suggestionText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  stylesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  styleButton: {
    flex: 1,
    minWidth: '30%',
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  styleButtonActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary + '20',
  },
  styleButtonText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  styleButtonTextActive: {
    color: theme.colors.primary,
  },
  sizesContainer: {
    gap: theme.spacing.sm,
  },
  sizeButton: {
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  sizeButtonActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary + '20',
  },
  sizeButtonText: {
    ...theme.typography.body2,
    color: theme.colors.text,
  },
  sizeButtonTextActive: {
    color: theme.colors.primary,
  },
  sizeButtonSubtext: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
  },
  generateButton: {
    backgroundColor: theme.colors.primary,
    padding: theme.spacing.lg,
    borderRadius: theme.borderRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
  generateButtonDisabled: {
    backgroundColor: theme.colors.textMuted,
  },
  generateButtonText: {
    ...theme.typography.button,
    color: theme.colors.text,
  },
  imagesContainer: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  imageCard: {
    width: 150,
    height: 150,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
    position: 'relative',
  },
  generatedImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  imageOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    padding: theme.spacing.sm,
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  imageOverlayText: {
    ...theme.typography.caption,
    color: theme.colors.text,
  },
});
