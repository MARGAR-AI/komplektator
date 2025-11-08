import { Platform } from 'react-native';

// Modern theme inspired by the reference design with glassmorphism and gradients
export const theme = {
  colors: {
    // Dark theme base
    background: '#0f0f23',
    surface: '#1a1a2e',
    surfaceLight: '#2d2d44',
    
    // Primary colors (blue gradient)
    primary: '#4f46e5',
    primaryLight: '#6366f1',
    primaryDark: '#3730a3',
    
    // Secondary colors (purple gradient)
    secondary: '#7c3aed',
    secondaryLight: '#8b5cf6',
    secondaryDark: '#6d28d9',
    
    // Status colors
    success: '#10b981',
    successLight: '#34d399',
    warning: '#f59e0b',
    warningLight: '#fbbf24',
    error: '#ef4444',
    errorLight: '#f87171',
    info: '#06b6d4',
    infoLight: '#22d3ee',
    
    // Neutral colors
    text: '#ffffff',
    textSecondary: '#a1a1aa',
    textMuted: '#6b7280',
    
    // Glass morphism colors
    glass: 'rgba(255, 255, 255, 0.1)',
    glassHover: 'rgba(255, 255, 255, 0.15)',
    glassBorder: 'rgba(255, 255, 255, 0.2)',
    
    // Gradient colors
    gradients: {
      primary: ['#4f46e5', '#7c3aed'],
      success: ['#10b981', '#059669'],
      warning: ['#f59e0b', '#d97706'],
      error: ['#ef4444', '#dc2626'],
      neutral: ['#374151', '#1f2937'],
      rainbow: ['#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4', '#ffeaa7', '#dda0dd'],
    },
  },
  
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
  },
  
  borderRadius: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    full: 999,
  },
  
  shadows: {
    sm: {
      ...(Platform.OS === 'web' 
        ? { boxShadow: '0 2px 4px rgba(0, 0, 0, 0.25)' }
        : {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 3.84,
            elevation: 5,
          }
      ),
    },
    md: {
      ...(Platform.OS === 'web' 
        ? { boxShadow: '0 4px 6px rgba(0, 0, 0, 0.3)' }
        : {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 4.65,
            elevation: 8,
          }
      ),
    },
    lg: {
      ...(Platform.OS === 'web' 
        ? { boxShadow: '0 6px 8px rgba(0, 0, 0, 0.37)' }
        : {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.37,
            shadowRadius: 7.49,
            elevation: 12,
          }
      ),
    },
    glow: {
      ...(Platform.OS === 'web' 
        ? { boxShadow: '0 0 20px rgba(79, 70, 229, 0.5)' }
        : {
            shadowColor: '#4f46e5',
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.5,
            shadowRadius: 10,
            elevation: 15,
          }
      ),
    },
  },
  
  typography: {
    h1: {
      fontSize: 32,
      fontWeight: '700' as const,
      lineHeight: 40,
    },
    h2: {
      fontSize: 24,
      fontWeight: '600' as const,
      lineHeight: 32,
    },
    h3: {
      fontSize: 20,
      fontWeight: '600' as const,
      lineHeight: 28,
    },
    body: {
      fontSize: 16,
      fontWeight: '400' as const,
      lineHeight: 24,
    },
    bodySmall: {
      fontSize: 14,
      fontWeight: '400' as const,
      lineHeight: 20,
    },
    caption: {
      fontSize: 12,
      fontWeight: '400' as const,
      lineHeight: 16,
    },
    button: {
      fontSize: 16,
      fontWeight: '500' as const,
      lineHeight: 24,
    },
  },
  
  animations: {
    fast: 150,
    normal: 300,
    slow: 500,
  },
  
  // Canvas specific settings
  canvas: {
    minZoom: 0.1,
    maxZoom: 5,
    zoomStep: 0.1,
    defaultZoom: 1,
    panSensitivity: 1,
    drawingSensitivity: 1,
  },
  
  // Tool settings
  tools: {
    sizes: {
      min: 1,
      max: 50,
      default: 3,
    },
    opacity: {
      min: 0.1,
      max: 1,
      default: 1,
    },
    colors: [
      '#ef4444', // red
      '#f59e0b', // amber
      '#10b981', // emerald
      '#3b82f6', // blue
      '#8b5cf6', // violet
      '#ec4899', // pink
      '#ffffff', // white
      '#000000', // black
      '#6b7280', // gray
    ],
  },
} as const;

export type Theme = typeof theme;
