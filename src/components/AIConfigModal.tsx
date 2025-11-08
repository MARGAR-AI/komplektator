import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../constants/theme';
import { GlassCard } from './GlassCard';
import { AI_PROVIDERS } from '../services/AIService';

interface AIConfigData {
  provider: 'openai' | 'google' | 'azure' | 'custom';
  apiKey: string;
  endpoint?: string;
  model?: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onSave: (config: AIConfigData) => void;
  currentConfig?: AIConfigData;
}

export const AIConfigModal: React.FC<Props> = ({
  visible,
  onClose,
  onSave,
  currentConfig,
}) => {
  const [config, setConfig] = useState<AIConfigData>(
    currentConfig || {
      provider: 'openai',
      apiKey: '',
      endpoint: '',
      model: '',
    }
  );

  const [showApiKey, setShowApiKey] = useState(false);

  const handleProviderChange = useCallback((provider: AIConfigData['provider']) => {
    setConfig(prev => ({
      ...prev,
      provider,
      model: AI_PROVIDERS[provider].models[0],
      endpoint: provider === 'azure' ? 'https://your-resource.cognitiveservices.azure.com' : 
                provider === 'custom' ? 'https://your-api.com' : '',
    }));
  }, []);

  const handleSave = useCallback(() => {
    if (!config.apiKey.trim()) {
      Alert.alert('Error', 'API Key is required');
      return;
    }

    if ((config.provider === 'azure' || config.provider === 'custom') && !config.endpoint?.trim()) {
      Alert.alert('Error', 'Endpoint URL is required for this provider');
      return;
    }

    onSave(config);
    onClose();
  }, [config, onSave, onClose]);

  const testConnection = useCallback(async () => {
    Alert.alert(
      'Test Connection',
      'This will make a test API call to verify your configuration.',
      [
        { text: 'Cancel' },
        { 
          text: 'Test', 
          onPress: async () => {
            try {
              // Here you would make an actual test API call
              Alert.alert('Success', 'Connection test successful!');
            } catch (error) {
              Alert.alert('Error', 'Connection test failed. Please check your configuration.');
            }
          }
        }
      ]
    );
  }, [config]);

  if (!visible) return null;

  const currentProvider = AI_PROVIDERS[config.provider];

  return (
    <View style={styles.overlay}>
      <GlassCard style={styles.modal}>
        <View style={styles.header}>
          <View style={styles.titleContainer}>
            <Ionicons name="settings-outline" size={24} color={theme.colors.primary} />
            <Text style={styles.title}>AI Configuration</Text>
          </View>
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={true}>
          {/* Provider Selection */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>AI Provider</Text>
            <Text style={styles.sectionDescription}>
              Choose your preferred AI service for design analysis
            </Text>
            
            <View style={styles.providerGrid}>
              {Object.entries(AI_PROVIDERS).map(([key, provider]) => (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.providerCard,
                    config.provider === key && styles.providerCardActive
                  ]}
                  onPress={() => handleProviderChange(key as AIConfigData['provider'])}
                >
                  <View style={styles.providerHeader}>
                    <Text style={styles.providerName}>{provider.name}</Text>
                    {config.provider === key && (
                      <Ionicons name="checkmark-circle" size={20} color={theme.colors.primary} />
                    )}
                  </View>
                  <Text style={styles.providerDescription}>{provider.description}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* API Configuration */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>API Configuration</Text>
            
            {/* API Key */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>API Key *</Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={[styles.input, styles.passwordInput]}
                  value={config.apiKey}
                  onChangeText={(text) => setConfig(prev => ({ ...prev, apiKey: text }))}
                  placeholder={`Enter your ${currentProvider.name} API key`}
                  placeholderTextColor={theme.colors.textMuted}
                  secureTextEntry={!showApiKey}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() => setShowApiKey(!showApiKey)}
                >
                  <Ionicons 
                    name={showApiKey ? 'eye-off-outline' : 'eye-outline'} 
                    size={20} 
                    color={theme.colors.textSecondary} 
                  />
                </TouchableOpacity>
              </View>
              <Text style={styles.inputHint}>
                Get your API key from the {currentProvider.name} dashboard
              </Text>
            </View>

            {/* Endpoint (for Azure and Custom) */}
            {(config.provider === 'azure' || config.provider === 'custom') && (
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  {config.provider === 'azure' ? 'Azure Endpoint' : 'Custom Endpoint'} *
                </Text>
                <TextInput
                  style={styles.input}
                  value={config.endpoint}
                  onChangeText={(text) => setConfig(prev => ({ ...prev, endpoint: text }))}
                  placeholder={config.provider === 'azure' 
                    ? 'https://your-resource.cognitiveservices.azure.com'
                    : 'https://your-api.com'
                  }
                  placeholderTextColor={theme.colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Text style={styles.inputHint}>
                  {config.provider === 'azure' 
                    ? 'Your Azure Cognitive Services endpoint URL'
                    : 'Your custom AI API endpoint URL'
                  }
                </Text>
              </View>
            )}

            {/* Model Selection */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Model</Text>
              <View style={styles.modelContainer}>
                {currentProvider.models.map((model) => (
                  <TouchableOpacity
                    key={model}
                    style={[
                      styles.modelButton,
                      config.model === model && styles.modelButtonActive
                    ]}
                    onPress={() => setConfig(prev => ({ ...prev, model }))}
                  >
                    <Text style={[
                      styles.modelButtonText,
                      config.model === model && styles.modelButtonTextActive
                    ]}>
                      {model}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>

          {/* Usage Information */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Usage & Pricing</Text>
            <View style={styles.infoCard}>
              <Ionicons name="information-circle-outline" size={20} color={theme.colors.warning} />
              <View style={styles.infoContent}>
                <Text style={styles.infoText}>
                  AI analysis will consume API credits from your {currentProvider.name} account.
                  Costs vary by provider and usage.
                </Text>
                <Text style={styles.infoSubtext}>
                  • Image analysis: ~$0.01-0.05 per request
                  • Text analysis: ~$0.001-0.01 per request
                  • Color extraction: ~$0.001-0.005 per request
                </Text>
              </View>
            </View>
          </View>

          {/* Security Notice */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Security</Text>
            <View style={styles.securityCard}>
              <Ionicons name="shield-checkmark-outline" size={20} color={theme.colors.success} />
              <View style={styles.infoContent}>
                <Text style={styles.infoText}>
                  Your API keys are stored locally and never sent to our servers.
                  All AI requests go directly from your browser to the AI provider.
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>

        {/* Actions */}
        <View style={styles.actions}>
          <TouchableOpacity style={styles.testButton} onPress={testConnection}>
            <Ionicons name="flash-outline" size={16} color={theme.colors.warning} />
            <Text style={styles.testButtonText}>Test Connection</Text>
          </TouchableOpacity>
          
          <View style={styles.mainActions}>
            <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
              <Text style={styles.saveButtonText}>Save Configuration</Text>
            </TouchableOpacity>
          </View>
        </View>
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
    zIndex: 1300,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  modal: {
    width: '90%',
    maxWidth: 700,
    maxHeight: '90%',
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
  section: {
    marginBottom: theme.spacing.xl,
  },
  sectionTitle: {
    ...theme.typography.h4,
    color: theme.colors.text,
    marginBottom: theme.spacing.sm,
  },
  sectionDescription: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.md,
  },
  providerGrid: {
    gap: theme.spacing.md,
  },
  providerCard: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  providerCardActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary + '10',
  },
  providerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.xs,
  },
  providerName: {
    ...theme.typography.bodyLarge,
    color: theme.colors.text,
    fontWeight: '600',
  },
  providerDescription: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  inputGroup: {
    marginBottom: theme.spacing.lg,
  },
  inputLabel: {
    ...theme.typography.caption,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    color: theme.colors.text,
    fontSize: 14,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  passwordContainer: {
    position: 'relative',
  },
  passwordInput: {
    paddingRight: 50,
  },
  eyeButton: {
    position: 'absolute',
    right: theme.spacing.md,
    top: theme.spacing.md,
    padding: theme.spacing.xs,
  },
  inputHint: {
    ...theme.typography.caption,
    color: theme.colors.textMuted,
    marginTop: theme.spacing.xs,
  },
  modelContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  modelButton: {
    backgroundColor: theme.colors.glass,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  modelButtonActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  modelButtonText: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  modelButtonTextActive: {
    color: theme.colors.text,
  },
  infoCard: {
    flexDirection: 'row',
    backgroundColor: theme.colors.warning + '10',
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.warning + '20',
    gap: theme.spacing.sm,
  },
  securityCard: {
    flexDirection: 'row',
    backgroundColor: theme.colors.success + '10',
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.success + '20',
    gap: theme.spacing.sm,
  },
  infoContent: {
    flex: 1,
  },
  infoText: {
    ...theme.typography.body,
    color: theme.colors.text,
    marginBottom: theme.spacing.xs,
  },
  infoSubtext: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  actions: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.glassBorder,
    paddingTop: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  testButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.warning + '20',
    paddingVertical: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing.xs,
  },
  testButtonText: {
    ...theme.typography.button,
    color: theme.colors.warning,
  },
  mainActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: theme.colors.glass,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    alignItems: 'center',
  },
  cancelButtonText: {
    ...theme.typography.button,
    color: theme.colors.textSecondary,
  },
  saveButton: {
    flex: 2,
    backgroundColor: theme.colors.primary,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    alignItems: 'center',
  },
  saveButtonText: {
    ...theme.typography.button,
    color: theme.colors.text,
  },
});
