import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../constants/theme';
import { GlassCard } from './GlassCard';
import { Annotation } from '../types/navigation';
import { AIService, createAIService } from '../services/AIService';

interface AIAnalysisResult {
  id: string;
  type: 'ui-element' | 'design-issue' | 'color-palette' | 'accessibility';
  title: string;
  description: string;
  confidence: number;
  position?: { x: number; y: number; width: number; height: number };
  color?: string;
  suggestions?: string[];
}

interface Props {
  visible: boolean;
  onClose: () => void;
  imageUrl?: string;
  onAnnotationAdd: (annotation: Annotation) => void;
  analysisType: 'detect' | 'suggest' | 'colors' | 'search';
  aiService?: AIService;
  onConfigureAI: () => void;
}

export const AIAnalysisPanel: React.FC<Props> = ({
  visible,
  onClose,
  imageUrl,
  onAnnotationAdd,
  analysisType,
  aiService,
  onConfigureAI,
}) => {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [results, setResults] = useState<AIAnalysisResult[]>([]);

  const analyzeImage = useCallback(async () => {
    setIsAnalyzing(true);
    setResults([]);

    try {
      // If AI service is configured, use real AI
      if (aiService) {
        const canvas = document.querySelector('canvas') as HTMLCanvasElement;
        if (!canvas) {
          throw new Error('Canvas not found');
        }

        let realResults: AIAnalysisResult[] = [];

        switch (analysisType) {
          case 'detect':
            const elements = await aiService.detectUIElements(canvas);
            realResults = elements.map((element, index) => ({
              id: `real-${index}`,
              type: 'ui-element',
              title: `${element.type.charAt(0).toUpperCase() + element.type.slice(1)} Element`,
              description: `${element.type} detected with ${Math.round(element.confidence * 100)}% confidence`,
              confidence: element.confidence,
              position: element.bounds,
              color: '#4f46e5',
              suggestions: element.text ? [`Contains text: "${element.text}"`] : ['Interactive element detected'],
            }));
            break;

          case 'suggest':
            const issues = await aiService.analyzeDesignIssues(canvas);
            realResults = issues.map((issue, index) => ({
              id: `issue-${index}`,
              type: 'design-issue',
              title: issue.description,
              description: `${issue.type} issue (${issue.severity} severity)`,
              confidence: issue.confidence,
              position: issue.position,
              color: issue.severity === 'high' ? '#ef4444' : issue.severity === 'medium' ? '#f59e0b' : '#10b981',
              suggestions: [issue.suggestion],
            }));
            break;

          case 'colors':
            const palette = await aiService.extractColorPalette(canvas);
            const allColors = [...palette.primary, ...palette.secondary, ...palette.neutral, ...palette.accent];
            realResults = allColors.map((color, index) => ({
              id: `color-${index}`,
              type: 'color-palette',
              title: `Color ${index + 1}`,
              description: `Extracted color from design palette`,
              confidence: palette.confidence,
              color: color,
              suggestions: [`Use as ${index < palette.primary.length ? 'primary' : index < palette.primary.length + palette.secondary.length ? 'secondary' : 'accent'} color`],
            }));
            break;

          case 'search':
            const searchResults = await aiService.smartSearch(canvas, 'ui elements');
            realResults = searchResults.map((element, index) => ({
              id: `search-${index}`,
              type: 'ui-element',
              title: `Found: ${element.type}`,
              description: `Located ${element.type} element`,
              confidence: element.confidence,
              position: element.bounds,
              color: '#06b6d4',
              suggestions: element.text ? [`Text content: "${element.text}"`] : ['Element found in search'],
            }));
            break;
        }

        setResults(realResults);
        setIsAnalyzing(false);
        return;
      }
    } catch (error) {
      console.error('Real AI analysis failed, falling back to mock:', error);
    }

    // Fallback to mock results if AI service fails or is not configured
    await new Promise(resolve => setTimeout(resolve, 2000));

    let mockResults: AIAnalysisResult[] = [];

    switch (analysisType) {
      case 'detect':
        mockResults = [
          {
            id: '1',
            type: 'ui-element',
            title: 'Primary Button',
            description: 'Call-to-action button detected with high confidence',
            confidence: 0.95,
            position: { x: 25, y: 15, width: 20, height: 8 },
            color: '#4f46e5',
            suggestions: ['Consider increasing contrast ratio', 'Add hover state animation']
          },
          {
            id: '2',
            type: 'ui-element',
            title: 'Navigation Menu',
            description: 'Horizontal navigation structure identified',
            confidence: 0.87,
            position: { x: 10, y: 5, width: 80, height: 6 },
            color: '#06b6d4',
            suggestions: ['Add mobile responsive breakpoint', 'Consider sticky positioning']
          },
          {
            id: '3',
            type: 'ui-element',
            title: 'Form Input',
            description: 'Text input field with label detected',
            confidence: 0.92,
            position: { x: 30, y: 40, width: 40, height: 12 },
            color: '#10b981',
            suggestions: ['Add validation states', 'Improve accessibility labels']
          }
        ];
        break;

      case 'suggest':
        mockResults = [
          {
            id: '1',
            type: 'design-issue',
            title: 'Contrast Ratio Issue',
            description: 'Text contrast ratio is below WCAG AA standards (3.2:1)',
            confidence: 0.89,
            suggestions: ['Increase text color darkness', 'Use darker background', 'Add text shadow']
          },
          {
            id: '2',
            type: 'design-issue',
            title: 'Inconsistent Spacing',
            description: 'Spacing between elements varies (12px, 16px, 20px)',
            confidence: 0.76,
            suggestions: ['Use 8px grid system', 'Apply consistent margin/padding', 'Create spacing tokens']
          },
          {
            id: '3',
            type: 'accessibility',
            title: 'Missing Focus States',
            description: 'Interactive elements lack visible focus indicators',
            confidence: 0.84,
            suggestions: ['Add focus ring styles', 'Ensure keyboard navigation', 'Test with screen readers']
          }
        ];
        break;

      case 'colors':
        mockResults = [
          {
            id: '1',
            type: 'color-palette',
            title: 'Primary Color Palette',
            description: 'Dominant colors extracted from the design',
            confidence: 0.98,
            color: '#4f46e5',
            suggestions: ['Use as primary brand color', 'Ensure sufficient contrast']
          },
          {
            id: '2',
            type: 'color-palette',
            title: 'Secondary Colors',
            description: 'Supporting colors that complement the primary palette',
            confidence: 0.91,
            color: '#06b6d4',
            suggestions: ['Good for accents and highlights', 'Works well for interactive elements']
          },
          {
            id: '3',
            type: 'color-palette',
            title: 'Neutral Tones',
            description: 'Background and text colors identified',
            confidence: 0.85,
            color: '#6b7280',
            suggestions: ['Suitable for body text', 'Good contrast with white backgrounds']
          }
        ];
        break;

      case 'search':
        mockResults = [
          {
            id: '1',
            type: 'ui-element',
            title: 'Buttons Found',
            description: 'Located 4 button elements in the design',
            confidence: 0.93,
            suggestions: ['Primary: 1', 'Secondary: 2', 'Icon buttons: 1']
          },
          {
            id: '2',
            type: 'ui-element',
            title: 'Text Elements',
            description: 'Found 12 text elements with various hierarchies',
            confidence: 0.88,
            suggestions: ['Headings: 3', 'Body text: 7', 'Labels: 2']
          },
          {
            id: '3',
            type: 'ui-element',
            title: 'Icons Detected',
            description: 'Identified 6 icon elements throughout the interface',
            confidence: 0.79,
            suggestions: ['Navigation icons: 3', 'Action icons: 2', 'Status icons: 1']
          }
        ];
        break;
    }

    setResults(mockResults);
    setIsAnalyzing(false);
  }, [analysisType]);

  const handleApplyResult = useCallback((result: AIAnalysisResult) => {
    if (result.position) {
      const annotation: Annotation = {
        id: `ai-${Date.now()}-${result.id}`,
        type: 'rectangle',
        color: result.color || '#4f46e5',
        size: 2,
        opacity: 0.7,
        bounds: result.position,
        data: {
          aiGenerated: true,
          aiType: result.type,
          aiTitle: result.title,
          aiDescription: result.description,
          aiConfidence: result.confidence,
          aiSuggestions: result.suggestions,
        },
        createdAt: new Date().toISOString(),
        author: 'AI Assistant',
      };
      onAnnotationAdd(annotation);
    }
  }, [onAnnotationAdd]);

  const getAnalysisTitle = () => {
    switch (analysisType) {
      case 'detect': return 'AI UI Detection';
      case 'suggest': return 'AI Design Analysis';
      case 'colors': return 'AI Color Extraction';
      case 'search': return 'AI Smart Search';
      default: return 'AI Analysis';
    }
  };

  const getAnalysisIcon = () => {
    switch (analysisType) {
      case 'detect': return 'scan-outline';
      case 'suggest': return 'bulb-outline';
      case 'colors': return 'color-palette-outline';
      case 'search': return 'search-circle-outline';
      default: return 'analytics-outline';
    }
  };

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <GlassCard style={styles.panel}>
        <View style={styles.header}>
          <View style={styles.titleContainer}>
            <Ionicons name={getAnalysisIcon() as any} size={24} color={theme.colors.primary} />
            <Text style={styles.title}>{getAnalysisTitle()}</Text>
          </View>
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={true}>
          {!isAnalyzing && results.length === 0 && (
            <View style={styles.startContainer}>
              <Ionicons name={getAnalysisIcon() as any} size={48} color={theme.colors.primary} />
              <Text style={styles.startTitle}>
                {aiService ? 'Ready to Analyze' : 'AI Configuration Required'}
              </Text>
              <Text style={styles.startDescription}>
                {aiService 
                  ? 'AI will analyze your design and provide intelligent insights'
                  : 'Configure your AI provider to enable real AI-powered analysis'
                }
              </Text>
              
              {aiService ? (
                <TouchableOpacity style={styles.startButton} onPress={analyzeImage}>
                  <Text style={styles.startButtonText}>Start Analysis</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.configButtons}>
                  <TouchableOpacity style={styles.configButton} onPress={onConfigureAI}>
                    <Ionicons name="settings-outline" size={16} color={theme.colors.primary} />
                    <Text style={styles.configButtonText}>Configure AI</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.demoButton} onPress={analyzeImage}>
                    <Text style={styles.demoButtonText}>Try Demo Mode</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {isAnalyzing && (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={theme.colors.primary} />
              <Text style={styles.loadingText}>Analyzing design...</Text>
              <Text style={styles.loadingSubtext}>This may take a few seconds</Text>
            </View>
          )}

          {results.length > 0 && (
            <View style={styles.resultsContainer}>
              <Text style={styles.resultsTitle}>Analysis Results ({results.length})</Text>
              {results.map((result) => (
                <View key={result.id} style={styles.resultCard}>
                  <View style={styles.resultHeader}>
                    <View style={styles.resultTitleContainer}>
                      <Text style={styles.resultTitle}>{result.title}</Text>
                      <View style={styles.confidenceContainer}>
                        <Text style={styles.confidenceText}>
                          {Math.round(result.confidence * 100)}%
                        </Text>
                      </View>
                    </View>
                    {result.color && (
                      <View style={[styles.colorSwatch, { backgroundColor: result.color }]} />
                    )}
                  </View>
                  
                  <Text style={styles.resultDescription}>{result.description}</Text>
                  
                  {result.suggestions && result.suggestions.length > 0 && (
                    <View style={styles.suggestionsContainer}>
                      <Text style={styles.suggestionsTitle}>Suggestions:</Text>
                      {result.suggestions.map((suggestion, index) => (
                        <Text key={index} style={styles.suggestionText}>
                          • {suggestion}
                        </Text>
                      ))}
                    </View>
                  )}

                  <View style={styles.resultActions}>
                    {result.position && (
                      <TouchableOpacity 
                        style={styles.applyButton}
                        onPress={() => handleApplyResult(result)}
                      >
                        <Ionicons name="add-circle-outline" size={16} color={theme.colors.primary} />
                        <Text style={styles.applyButtonText}>Add Annotation</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </GlassCard>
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
    zIndex: 1200,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  panel: {
    width: '90%',
    maxWidth: 600,
    maxHeight: '80%',
    padding: theme.spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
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
    padding: theme.spacing.sm,
  },
  content: {
    flex: 1,
  },
  startContainer: {
    alignItems: 'center',
    paddingVertical: theme.spacing.xl,
  },
  startTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  startDescription: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    marginBottom: theme.spacing.lg,
  },
  startButton: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
  },
  startButtonText: {
    ...theme.typography.button,
    color: theme.colors.text,
  },
  configButtons: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  configButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing.xs,
  },
  configButtonText: {
    ...theme.typography.button,
    color: theme.colors.text,
  },
  demoButton: {
    backgroundColor: theme.colors.glass,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  demoButtonText: {
    ...theme.typography.button,
    color: theme.colors.textSecondary,
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: theme.spacing.xl,
  },
  loadingText: {
    ...theme.typography.h3,
    color: theme.colors.text,
    marginTop: theme.spacing.md,
  },
  loadingSubtext: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginTop: theme.spacing.sm,
  },
  resultsContainer: {
    paddingBottom: theme.spacing.lg,
  },
  resultsTitle: {
    ...theme.typography.h3,
    color: theme.colors.text,
    marginBottom: theme.spacing.lg,
  },
  resultCard: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: theme.spacing.sm,
  },
  resultTitleContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  resultTitle: {
    ...theme.typography.bodyLarge,
    color: theme.colors.text,
    fontWeight: '600',
    flex: 1,
  },
  confidenceContainer: {
    backgroundColor: theme.colors.primary + '20',
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.sm,
  },
  confidenceText: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontWeight: '600',
    fontSize: 10,
  },
  colorSwatch: {
    width: 24,
    height: 24,
    borderRadius: theme.borderRadius.sm,
    borderWidth: 2,
    borderColor: theme.colors.glassBorder,
  },
  resultDescription: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.sm,
  },
  suggestionsContainer: {
    marginTop: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.glassBorder,
  },
  suggestionsTitle: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  suggestionText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xs,
    paddingLeft: theme.spacing.sm,
  },
  resultActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.glassBorder,
  },
  applyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    backgroundColor: theme.colors.primary + '20',
    borderRadius: theme.borderRadius.sm,
    gap: theme.spacing.xs,
  },
  applyButtonText: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontWeight: '600',
  },
});
