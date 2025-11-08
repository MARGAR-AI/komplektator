import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { StackNavigationProp } from '@react-navigation/stack';
import { RootStackParamList } from '../types/navigation';
import { GlassCard } from '../components/GlassCard';
import { theme } from '../constants/theme';
import { supabase } from '../../supabase-config';

type Props = {
  navigation: StackNavigationProp<RootStackParamList, 'PDFImport'>;
};

interface ParsedPDFData {
  fileName: string;
  sku: string;
  style?: string;
  season?: string;
  designer?: string;
  developer?: string;
  page?: string;
  lastNr?: string;
  outsole?: string;
  protoSize?: string;
  protoStage?: string;
  colors: Array<{
    name: string;
    code: string;
  }>;
  materials: Array<{
    code: string;
    description: string;
  }>;
  rawText: string;
  numPages?: number;
}

interface ImportResult {
  success: number;
  failed: number;
  errors: Array<{ file: string; message: string }>;
}

const PDFImportScreen: React.FC<Props> = ({ navigation }) => {
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [parsedData, setParsedData] = useState<ParsedPDFData[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [step, setStep] = useState<'upload' | 'review' | 'import' | 'complete'>('upload');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Parse PDF file using server
  const parsePDFFile = async (file: File): Promise<ParsedPDFData> => {
    console.log('📄 Parsing PDF:', file.name);
    
    const formData = new FormData();
    formData.append('pdf', file);
    
    console.log('🔗 Calling server at http://localhost:3002/api/parse-pdf');
    
    const response = await fetch('http://localhost:3002/api/parse-pdf', {
      method: 'POST',
      body: formData,
    });
    
    console.log('📡 Server response status:', response.status);
    
    if (!response.ok) {
      const error = await response.json();
      console.error('❌ Server error:', error);
      throw new Error(error.error || 'Failed to parse PDF');
    }
    
    const data = await response.json();
    console.log('✅ PDF parsed successfully:', data.sku, data.colors.length, 'colors');
    console.log('📋 Full PDF data:', JSON.stringify(data, null, 2));
    return data;
  };

  // Handle file upload
  const handleFileUpload = async (files: FileList) => {
    console.log('📁 handleFileUpload called with', files.length, 'files');
    
    const pdfFiles = Array.from(files).filter(f => f.type === 'application/pdf');
    console.log('📄 Found', pdfFiles.length, 'PDF files');
    
    if (pdfFiles.length === 0) {
      Alert.alert('Error', 'Please upload PDF files only');
      return;
    }
    
    setUploadedFiles(pdfFiles);
    setIsProcessing(true);
    
    try {
      console.log('🚀 Starting PDF parsing...');
      const parsed: ParsedPDFData[] = [];
      
      for (let i = 0; i < pdfFiles.length; i++) {
        console.log(`📄 Parsing file ${i + 1}/${pdfFiles.length}:`, pdfFiles[i].name);
        const data = await parsePDFFile(pdfFiles[i]);
        parsed.push(data);
        setImportProgress(Math.round(((i + 1) / pdfFiles.length) * 100));
      }
      
      console.log('✅ All PDFs parsed successfully');
      setParsedData(parsed);
      setStep('review');
      Alert.alert(
        '✅ PDFs Parsed',
        `Successfully parsed ${parsed.length} PDF file(s)\n\n` +
        `Colors found: ${parsed.reduce((sum, p) => sum + p.colors.length, 0)}\n` +
        `Materials found: ${parsed.reduce((sum, p) => sum + p.materials.length, 0)}`,
        [{ text: 'Review' }]
      );
    } catch (error) {
      console.error('❌ PDF parsing failed:', error);
      Alert.alert('Error', 'Failed to parse PDFs: ' + (error instanceof Error ? error.message : 'Unknown error'));
    } finally {
      setIsProcessing(false);
      setImportProgress(0);
    }
  };

  // Import to Supabase
  const handleImport = async () => {
    if (parsedData.length === 0) return;
    
    setIsImporting(true);
    setStep('import');
    
    const result: ImportResult = {
      success: 0,
      failed: 0,
      errors: [],
    };
    
    try {
      for (let i = 0; i < parsedData.length; i++) {
        const data = parsedData[i];
        setImportProgress(Math.round(((i + 1) / parsedData.length) * 100));
        
        try {
          // Create product for each color variant (or single product if no colors)
          const colorsToProcess = data.colors && data.colors.length > 0 ? data.colors : [{ code: '', name: 'Default' }];
          
          for (const color of colorsToProcess) {
            const productSku = color.code ? `${data.sku}_${color.code}` : data.sku;
            
            // Check if product exists
            const { data: existing } = await supabase
              .from('products')
              .select('id')
              .eq('sku', productSku)
              .single();
            
            if (existing) {
              result.errors.push({ file: data.fileName, message: `SKU ${productSku} already exists` });
              result.failed++;
              continue;
            }
            
            // Build technical description from all available data
            const technicalDescParts = [
              data.technicalSpecs || '', // Full specs from Gemini
              data.dimensions ? `Dimensions: ${data.dimensions}` : '',
              data.weight ? `Weight: ${data.weight}` : '',
              data.materials && data.materials.length > 0 
                ? `Materials: ${data.materials.map(m => `${m.code}: ${m.description}`).join(', ')}` 
                : '',
              data.protoSize ? `Proto Size: ${data.protoSize}` : '',
              data.lastNumber ? `Last: ${data.lastNumber}` : '',
              data.outsole ? `Outsole: ${data.outsole}` : '',
              data.features && data.features.length > 0 
                ? `Features: ${data.features.join('; ')}` 
                : '',
              data.additionalNotes || ''
            ].filter(Boolean);
            
            const technicalDesc = technicalDescParts.join(' | ');
            
            console.log('📝 Creating product:', {
              sku: productSku,
              name: data.productName,
              hasDescription: !!data.description,
              hasTechnicalDesc: !!technicalDesc,
              aiAnalyzed: data.aiAnalyzed
            });
            
            const { data: newProduct, error: productError } = await supabase
              .from('products')
              .insert({
                sku: productSku,
                name: data.productName || data.sku,
                customer_description: data.description || `${data.season || ''} ${color.name !== 'Default' ? `- ${color.name}` : ''}`.trim(),
                technical_description: technicalDesc,
                big_category: 'FOOTWEAR',
                sub_category: data.season || '',
                color: color.name !== 'Default' ? color.name : (data.colors.length > 0 ? data.colors.map(c => c.name).join(', ') : ''),
                material_composition: data.materials && data.materials.length > 0 
                  ? data.materials.map(m => m.description).join(', ') 
                  : '',
                sale_status: 'for_sale',
              })
              .select()
              .single();
            
            if (productError) {
              console.error('❌ Product insert error:', productError);
              throw new Error(`Failed to insert product: ${productError.message}`);
            }
            
            const productId = newProduct.id;
            console.log('✅ Product created with ID:', productId);
            
            // Insert size data if available
            console.log('📊 Size data from PDF:', { protoSize: data.protoSize, dimensions: data.dimensions, weight: data.weight });
            if (data.protoSize) {
              console.log('📏 Creating size entry:', data.protoSize);
              const { error: sizeError } = await supabase
                .from('product_sizes')
                .insert({
                  product_id: productId,
                  size_name: data.protoSize,
                  size_category: 'Standard',
                  is_available: true,
                  stock_quantity: 0,
                  weight: data.weight ? parseInt(data.weight.replace(/[^\d]/g, '')) : null,
                });
              
              if (sizeError) {
                console.error('⚠️ Size insert error:', sizeError);
              } else {
                console.log('✅ Size created');
              }
            }
            
            // Upload PDF file to Supabase Storage
            console.log('📎 Uploading PDF attachment...');
            try {
              const pdfFile = uploadedFiles.find(f => f.name === data.fileName);
              if (pdfFile) {
                const timestamp = Date.now();
                const fileName = `pdf_${productId}_${timestamp}.pdf`;
                const pdfPath = `input_photo/${fileName}`;
                
                console.log('📤 Uploading PDF to:', pdfPath);
                const { error: pdfUploadError } = await supabase.storage
                  .from('images')
                  .upload(pdfPath, pdfFile, {
                    contentType: 'application/pdf',
                    cacheControl: '3600',
                    upsert: false
                  });
                
                if (pdfUploadError) {
                  console.error('❌ PDF upload error:', pdfUploadError);
                } else {
                  // Save PDF as media attachment (use input_photo type since document is not in the enum)
                  const { error: mediaError } = await supabase.from('product_media').insert({
                    product_id: productId,
                    media_type: 'input_photo',
                    file_url: pdfPath, // Store the path, not the full URL
                    file_name: fileName,
                    is_main: false,
                    alt_text: `PDF: ${data.fileName}`,
                    sort_order: 998,
                    tags: ['pdf', 'spec-sheet']
                  });
                  if (mediaError) {
                    console.error('❌ PDF media insert error:', mediaError);
                  } else {
                    console.log('✅ PDF uploaded and saved:', pdfPath);
                  }
                }
              } else {
                console.warn('⚠️  PDF file not found in uploaded files');
              }
            } catch (error) {
              console.error('❌ PDF upload exception:', error);
            }
            
            // Upload extracted images from PDF (if any)
            console.log('🖼️  Processing images from PDF, count:', data.images?.length || 0);
            if (data.images && data.images.length > 0) {
              for (let imgIndex = 0; imgIndex < data.images.length; imgIndex++) {
                try {
                  const imgData = data.images[imgIndex];
                  console.log(`📷 Uploading image ${imgIndex + 1}/${data.images.length}...`);
                  
                  // Convert base64 to blob
                  const base64Data = imgData.data.split(',')[1] || imgData.data;
                  const byteCharacters = atob(base64Data);
                  const byteNumbers = new Array(byteCharacters.length);
                  for (let i = 0; i < byteCharacters.length; i++) {
                    byteNumbers[i] = byteCharacters.charCodeAt(i);
                  }
                  const byteArray = new Uint8Array(byteNumbers);
                  const blob = new Blob([byteArray], { type: 'image/jpeg' });
                  
                  const timestamp = Date.now() + imgIndex;
                  const fileName = `input_${productId}_${imgIndex + 1}_${timestamp}.jpg`;
                  const imgPath = `input_photo/${fileName}`;
                  
                  const { error: imgUploadError } = await supabase.storage
                    .from('images')
                    .upload(imgPath, blob, {
                      contentType: 'image/jpeg',
                      cacheControl: '3600',
                      upsert: false
                    });
                  
                  if (imgUploadError) {
                    console.error('❌ Image upload error:', imgUploadError);
                  } else {
                    const { data: urlData } = supabase.storage
                      .from('images')
                      .getPublicUrl(imgPath);
                    
                    const { error: mediaError } = await supabase.from('product_media').insert({
                      product_id: productId,
                      media_type: 'input_photo',
                      file_url: urlData.publicUrl,
                      file_name: fileName,
                      is_main: imgIndex === 0,
                      alt_text: data.productName,
                      sort_order: imgIndex
                    });
                    if (mediaError) {
                      console.error('❌ Image media insert error:', mediaError);
                    } else {
                      console.log('✅ Image uploaded and saved:', imgPath);
                    }
                  }
                } catch (error) {
                  console.error('❌ Image upload exception:', error);
                }
              }
            } else {
              console.warn('⚠️  No images extracted from PDF');
            }
            
            result.success++;
          }
        } catch (error) {
          result.errors.push({
            file: data.fileName,
            message: error instanceof Error ? error.message : 'Unknown error'
          });
          result.failed++;
        }
      }
      
      setImportResult(result);
      setStep('complete');
      
      if (result.success > 0) {
        Alert.alert(
          '✅ Import Complete',
          `Successfully imported ${result.success} product(s)\n` +
          `Failed: ${result.failed}`,
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
      }
    } catch (error) {
      Alert.alert('Error', 'Import failed: ' + (error instanceof Error ? error.message : 'Unknown error'));
    } finally {
      setIsImporting(false);
      setImportProgress(0);
    }
  };

  // Render Upload Step
  const renderUploadStep = () => (
    <View style={styles.stepContainer}>
      <GlassCard style={styles.uploadCard}>
        <Text style={styles.title}>📄 PDF Spec Sheet Import</Text>
        <Text style={styles.description}>
          Upload product specification PDFs (like Calvin Klein spec sheets). The system will automatically extract:
        </Text>
        
        <View style={styles.featureList}>
          <View style={styles.featureItem}>
            <Ionicons name="checkmark-circle" size={20} color={theme.colors.success} />
            <Text style={styles.featureText}>SKU from filename</Text>
          </View>
          <View style={styles.featureItem}>
            <Ionicons name="checkmark-circle" size={20} color={theme.colors.success} />
            <Text style={styles.featureText}>Color variants (creates separate products)</Text>
          </View>
          <View style={styles.featureItem}>
            <Ionicons name="checkmark-circle" size={20} color={theme.colors.success} />
            <Text style={styles.featureText}>Material specifications</Text>
          </View>
          <View style={styles.featureItem}>
            <Ionicons name="checkmark-circle" size={20} color={theme.colors.success} />
            <Text style={styles.featureText}>Designer, season, and technical details</Text>
          </View>
          <View style={styles.featureItem}>
            <Ionicons name="information-circle" size={20} color={theme.colors.info} />
            <Text style={styles.featureText}>Add images later using Bulk Import image folder</Text>
          </View>
        </View>
        
        <input
          ref={fileInputRef as any}
          type="file"
          accept="application/pdf"
          multiple
          style={{ display: 'none' }}
          onChange={(e: any) => {
            const files = e.target.files;
            if (files && files.length > 0) {
              handleFileUpload(files);
            }
          }}
        />
        
        <TouchableOpacity 
          style={styles.uploadButton}
          onPress={() => fileInputRef.current?.click()}
          disabled={isProcessing}
        >
          <Ionicons name="cloud-upload-outline" size={24} color={theme.colors.background} />
          <Text style={styles.uploadButtonText}>
            {isProcessing ? `Processing... ${importProgress}%` : 'Select PDF Files'}
          </Text>
        </TouchableOpacity>
        
        {uploadedFiles.length > 0 && (
          <View style={styles.filesList}>
            <Text style={styles.filesListTitle}>📁 {uploadedFiles.length} file(s) selected</Text>
            {uploadedFiles.slice(0, 5).map((file, idx) => (
              <Text key={idx} style={styles.fileName}>• {file.name}</Text>
            ))}
            {uploadedFiles.length > 5 && (
              <Text style={styles.fileName}>... and {uploadedFiles.length - 5} more</Text>
            )}
          </View>
        )}
        
        {isProcessing && (
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${importProgress}%` }]} />
          </View>
        )}
      </GlassCard>
    </View>
  );

  // Render Review Step
  const renderReviewStep = () => (
    <View style={styles.stepContainer}>
      <GlassCard style={styles.reviewCard}>
        <Text style={styles.title}>📋 Review Parsed Data</Text>
        <Text style={styles.description}>
          {parsedData.length} PDF(s) parsed successfully. Review the extracted data below:
        </Text>
        
        <ScrollView style={styles.reviewList}>
          {parsedData.map((data, idx) => (
            <GlassCard key={idx} style={styles.productPreview}>
              <Text style={styles.productSku}>📄 {data.fileName}</Text>
              <Text style={styles.productInfo}>SKU: {data.sku}</Text>
              {data.style && <Text style={styles.productInfo}>Style: {data.style}</Text>}
              {data.season && <Text style={styles.productInfo}>Season: {data.season}</Text>}
              {data.designer && <Text style={styles.productInfo}>Designer: {data.designer}</Text>}
              
              {data.colors.length > 0 && (
                <View style={styles.colorsSection}>
                  <Text style={styles.sectionLabel}>🎨 Colors ({data.colors.length}):</Text>
                  {data.colors.map((color, cIdx) => (
                    <Text key={cIdx} style={styles.colorItem}>
                      • {color.code}: {color.name}
                    </Text>
                  ))}
                </View>
              )}
              
              {data.materials.length > 0 && (
                <View style={styles.materialsSection}>
                  <Text style={styles.sectionLabel}>🧵 Materials ({data.materials.length}):</Text>
                  {data.materials.map((mat, mIdx) => (
                    <Text key={mIdx} style={styles.materialItem}>
                      • {mat.code}: {mat.description}
                    </Text>
                  ))}
                </View>
              )}
            </GlassCard>
          ))}
        </ScrollView>
        
        <View style={styles.reviewActions}>
          <TouchableOpacity 
            style={[styles.actionButton, styles.backButton]}
            onPress={() => {
              setStep('upload');
              setParsedData([]);
              setUploadedFiles([]);
            }}
          >
            <Text style={styles.backButtonText}>Back</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={handleImport}
          >
            <Ionicons name="cloud-upload" size={20} color={theme.colors.background} />
            <Text style={styles.actionButtonText}>Import to Supabase</Text>
          </TouchableOpacity>
        </View>
      </GlassCard>
    </View>
  );

  // Render Import Step
  const renderImportStep = () => (
    <View style={styles.stepContainer}>
      <GlassCard style={styles.importCard}>
        <Text style={styles.title}>⏳ Importing...</Text>
        <Text style={styles.description}>
          Creating products and uploading images to Supabase...
        </Text>
        
        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${importProgress}%` }]} />
          </View>
          <Text style={styles.progressText}>{importProgress}%</Text>
        </View>
      </GlassCard>
    </View>
  );

  // Render Complete Step
  const renderCompleteStep = () => (
    <View style={styles.stepContainer}>
      <GlassCard style={styles.completeCard}>
        <Text style={styles.title}>✅ Import Complete</Text>
        
        {importResult && (
          <View style={styles.resultsContainer}>
            <View style={styles.resultRow}>
              <Ionicons name="checkmark-circle" size={24} color={theme.colors.success} />
              <Text style={styles.resultText}>{importResult.success} products imported</Text>
            </View>
            
            {importResult.failed > 0 && (
              <View style={styles.resultRow}>
                <Ionicons name="alert-circle" size={24} color={theme.colors.error} />
                <Text style={styles.resultText}>{importResult.failed} failed</Text>
              </View>
            )}
            
            {importResult.errors.length > 0 && (
              <View style={styles.errorsSection}>
                <Text style={styles.errorsTitle}>Errors:</Text>
                {importResult.errors.map((err, idx) => (
                  <Text key={idx} style={styles.errorText}>
                    • {err.file}: {err.message}
                  </Text>
                ))}
              </View>
            )}
          </View>
        )}
        
        <View style={styles.completeActions}>
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => {
              setStep('upload');
              setParsedData([]);
              setUploadedFiles([]);
              setImportResult(null);
            }}
          >
            <Ionicons name="add" size={20} color={theme.colors.background} />
            <Text style={styles.actionButtonText}>Import More</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.doneButton]}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.actionButtonText}>Done</Text>
          </TouchableOpacity>
        </View>
      </GlassCard>
    </View>
  );

  return (
    <div style={{ height: '100vh', backgroundColor: '#0f0f23', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ flex: 1, overflow: 'auto', padding: '0' }}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>PDF Import</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Step Indicator */}
        <View style={styles.stepIndicator}>
          <View style={[styles.stepDot, step === 'upload' && styles.stepDotActive]}>
            <Text style={styles.stepDotText}>1</Text>
          </View>
          <View style={styles.stepLine} />
          <View style={[styles.stepDot, step === 'review' && styles.stepDotActive]}>
            <Text style={styles.stepDotText}>2</Text>
          </View>
          <View style={styles.stepLine} />
          <View style={[styles.stepDot, (step === 'import' || step === 'complete') && styles.stepDotActive]}>
            <Text style={styles.stepDotText}>3</Text>
          </View>
        </View>

        {/* Content */}
        {step === 'upload' && renderUploadStep()}
        {step === 'review' && renderReviewStep()}
        {step === 'import' && renderImportStep()}
        {step === 'complete' && renderCompleteStep()}
      </div>
    </div>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  gradient: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.glassBorder,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...theme.typography.h2,
    color: theme.colors.text,
  },
  stepIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.lg,
  },
  stepDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.colors.glass,
    borderWidth: 2,
    borderColor: theme.colors.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  stepDotText: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
  },
  stepLine: {
    width: 60,
    height: 2,
    backgroundColor: theme.colors.glassBorder,
  },
  stepContainer: {
    padding: theme.spacing.lg,
  },
  uploadCard: {
    padding: theme.spacing.xl,
  },
  reviewCard: {
    padding: theme.spacing.xl,
    maxHeight: '80vh',
  },
  importCard: {
    padding: theme.spacing.xl,
  },
  completeCard: {
    padding: theme.spacing.xl,
  },
  title: {
    ...theme.typography.h2,
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
  },
  description: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.lg,
    lineHeight: 24,
  },
  featureList: {
    marginBottom: theme.spacing.xl,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
  },
  featureText: {
    ...theme.typography.body,
    color: theme.colors.text,
  },
  uploadButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.lg,
    paddingVertical: theme.spacing.lg,
    paddingHorizontal: theme.spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
  uploadButtonText: {
    ...theme.typography.body,
    color: theme.colors.background,
    fontWeight: '600',
  },
  filesList: {
    marginTop: theme.spacing.lg,
    padding: theme.spacing.md,
    backgroundColor: theme.colors.glass,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  filesListTitle: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.sm,
  },
  fileName: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginBottom: 4,
  },
  progressBar: {
    height: 8,
    backgroundColor: theme.colors.glass,
    borderRadius: 4,
    marginTop: theme.spacing.lg,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: theme.colors.primary,
    borderRadius: 4,
  },
  progressContainer: {
    marginTop: theme.spacing.xl,
  },
  progressText: {
    ...theme.typography.h3,
    color: theme.colors.text,
    textAlign: 'center',
    marginTop: theme.spacing.md,
  },
  reviewList: {
    maxHeight: 500,
    marginBottom: theme.spacing.lg,
  },
  productPreview: {
    padding: theme.spacing.lg,
    marginBottom: theme.spacing.md,
  },
  productSku: {
    ...theme.typography.h3,
    color: theme.colors.primary,
    marginBottom: theme.spacing.sm,
  },
  productInfo: {
    ...theme.typography.body,
    color: theme.colors.text,
    marginBottom: 4,
  },
  colorsSection: {
    marginTop: theme.spacing.md,
  },
  sectionLabel: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
    marginBottom: theme.spacing.xs,
  },
  colorItem: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginLeft: theme.spacing.sm,
    marginBottom: 2,
  },
  imagesSection: {
    marginTop: theme.spacing.md,
  },
  imageGrid: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  thumbnail: {
    width: 80,
    height: 80,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.glass,
  },
  materialsSection: {
    marginTop: theme.spacing.md,
  },
  materialItem: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginLeft: theme.spacing.sm,
    marginBottom: 2,
  },
  reviewActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginTop: theme.spacing.lg,
  },
  actionButton: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.lg,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
  actionButtonText: {
    ...theme.typography.body,
    color: theme.colors.background,
    fontWeight: '600',
  },
  backButton: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  backButtonText: {
    ...theme.typography.body,
    color: theme.colors.text,
    fontWeight: '600',
  },
  doneButton: {
    backgroundColor: theme.colors.success,
  },
  resultsContainer: {
    marginTop: theme.spacing.lg,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  resultText: {
    ...theme.typography.h3,
    color: theme.colors.text,
  },
  errorsSection: {
    marginTop: theme.spacing.lg,
    padding: theme.spacing.md,
    backgroundColor: theme.colors.error + '20',
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.error + '40',
  },
  errorsTitle: {
    ...theme.typography.body,
    color: theme.colors.error,
    fontWeight: '600',
    marginBottom: theme.spacing.sm,
  },
  errorText: {
    ...theme.typography.caption,
    color: theme.colors.error,
    marginBottom: 4,
  },
  completeActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginTop: theme.spacing.xl,
  },
});

export default PDFImportScreen;

