/**
 * Category-Smart Prompting Service
 * Provides intelligent, category-aware prompt generation for AI image generation
 * Handles diverse product types: food, automotive, electronics, furniture, etc.
 */

export interface CategoryPromptConfig {
  category: string;
  environment_type: 'indoor' | 'outdoor' | 'studio' | 'commercial' | 'contextual';
  typical_settings: string[];
  incompatible_settings: string[];
  lighting_preference: 'natural' | 'studio' | 'soft' | 'bright' | 'mixed';
  background_style: 'clean' | 'contextual' | 'textured' | 'minimal';
  lifestyle_relevance: 'high' | 'medium' | 'low';
  special_instructions: string;
}

interface Product {
  name: string;
  customer_description?: string;
  big_category?: string;
  sub_category?: string;
}

interface UserPreferences {
  age?: { name: string; description: string };
  income?: { name: string; description: string };
  destination?: { name: string; description: string };
  region?: { name: string; description: string };
  scene?: { name: string; description: string };
  human?: { id: string; name: string; description: string };
  animal?: { id: string; name: string; description: string };
}

/**
 * 15 Main Product Categories with Smart Prompting Rules
 */
const CATEGORY_CONFIGS: Record<string, CategoryPromptConfig> = {
  // 1. FOOD & BEVERAGES (Fresh/Prepared)
  'Food & Beverages': {
    category: 'Food & Beverages',
    environment_type: 'contextual',
    typical_settings: [
      'kitchen counter with fresh ingredients',
      'dining table setting',
      'breakfast scene with morning light',
      'cooking preparation area',
      'rustic wooden table with natural elements',
      'food photography backdrop'
    ],
    incompatible_settings: [
      'living room furniture',
      'bedroom',
      'bathroom',
      'office desk',
      'garage',
      'automotive settings',
      'workshop'
    ],
    lighting_preference: 'natural',
    background_style: 'contextual',
    lifestyle_relevance: 'high',
    special_instructions: 'Show food in appetizing, natural context. Use complementary items (plates, utensils, napkins, herbs). Natural daylight preferred. Focus on freshness, color, and appeal. Warm, inviting aesthetic.'
  },

  // 2. PACKAGED FOODS & GROCERY
  'Packaged Foods': {
    category: 'Packaged Foods',
    environment_type: 'studio',
    typical_settings: [
      'clean white background',
      'kitchen pantry shelf',
      'minimal styled surface',
      'grocery display context',
      'product-focused composition'
    ],
    incompatible_settings: [
      'outdoor garden',
      'living room sofa',
      'bedroom',
      'bathroom',
      'furniture settings',
      'automotive',
      'garage'
    ],
    lighting_preference: 'bright',
    background_style: 'clean',
    lifestyle_relevance: 'low',
    special_instructions: 'Emphasize product packaging and labeling. Clean, commercial photography. Show packaging clearly readable. Bright, even lighting. Product is the sole focus.'
  },

  // 3. AUTOMOTIVE PARTS & ACCESSORIES
  'Automotive Parts': {
    category: 'Automotive Parts',
    environment_type: 'studio',
    typical_settings: [
      'clean white or gray background',
      'technical product display',
      'neutral automotive workshop setting',
      'clean garage workbench'
    ],
    incompatible_settings: [
      'living room',
      'kitchen',
      'bedroom',
      'dining table',
      'outdoor nature scenes',
      'home interior',
      'bathroom',
      'office'
    ],
    lighting_preference: 'studio',
    background_style: 'clean',
    lifestyle_relevance: 'low',
    special_instructions: 'Technical product photography. Show part clearly with all details, labels, and specifications visible. Use clean, neutral backgrounds (white, gray, or light solid color). Avoid any lifestyle contexts. Professional, catalog-style presentation.'
  },

  // 4. TOOLS & HARDWARE
  'Tools & Hardware': {
    category: 'Tools & Hardware',
    environment_type: 'contextual',
    typical_settings: [
      'workshop or garage environment',
      'workbench with tools',
      'DIY project context',
      'clean studio background',
      'hardware store display style'
    ],
    incompatible_settings: [
      'bedroom',
      'living room sofa',
      'kitchen dining table',
      'bathroom',
      'garden furniture',
      'office desk'
    ],
    lighting_preference: 'bright',
    background_style: 'contextual',
    lifestyle_relevance: 'medium',
    special_instructions: 'Show in practical, workshop context or clean product display. Can show hands using tools if appropriate. Emphasize functionality and quality. Clear, well-lit product details.'
  },

  // 5. ELECTRONICS & TECH
  'Electronics & Tech': {
    category: 'Electronics & Tech',
    environment_type: 'indoor',
    typical_settings: [
      'modern desk workspace',
      'minimalist tech setup',
      'home office environment',
      'clean background with tech accessories',
      'contemporary lifestyle tech scene'
    ],
    incompatible_settings: [
      'outdoor garden',
      'wet environments',
      'kitchen cooking areas',
      'bathroom',
      'garage workshop',
      'dining table with food'
    ],
    lighting_preference: 'soft',
    background_style: 'minimal',
    lifestyle_relevance: 'medium',
    special_instructions: 'Modern, clean, contemporary aesthetic. Show in tech-appropriate context. Avoid clutter. Emphasize sleek design. Soft, diffused lighting to prevent glare on screens or glossy surfaces.'
  },

  // 6. FASHION & ACCESSORIES
  'Fashion & Accessories': {
    category: 'Fashion & Accessories',
    environment_type: 'studio',
    typical_settings: [
      'clean white or neutral background',
      'fashion flat lay composition',
      'minimalist styled scene',
      'fashion editorial setting',
      'lifestyle accessories display'
    ],
    incompatible_settings: [
      'cluttered backgrounds',
      'kitchen cooking settings',
      'garage',
      'workshop',
      'messy environments',
      'automotive settings'
    ],
    lighting_preference: 'soft',
    background_style: 'clean',
    lifestyle_relevance: 'medium',
    special_instructions: 'Fashion photography style. Emphasize design, craftsmanship, and style. Clean, aspirational aesthetic. Soft, flattering lighting. Product is the hero.'
  },

  // 7. FOOTWEAR
  'Footwear': {
    category: 'Footwear',
    environment_type: 'outdoor',
    typical_settings: [
      'urban street scene',
      'beach or sandy surface',
      'outdoor patio or terrace',
      'fashion photography setting',
      'active lifestyle outdoor context',
      'concrete or textured ground'
    ],
    incompatible_settings: [
      'kitchen counter',
      'dining table with food',
      'bedroom furniture',
      'living room sofa',
      'bathroom',
      'office desk'
    ],
    lighting_preference: 'natural',
    background_style: 'contextual',
    lifestyle_relevance: 'high',
    special_instructions: 'Show in outdoor, urban, or fashion context. Natural outdoor settings appropriate for footwear. Ground/floor surfaces visible. Avoid interior furniture scenes. Natural daylight.'
  },

  // 8. FURNITURE
  'Furniture': {
    category: 'Furniture',
    environment_type: 'indoor',
    typical_settings: [
      'living room interior',
      'bedroom setting',
      'dining room',
      'home office',
      'styled interior space',
      'modern apartment or house'
    ],
    incompatible_settings: [
      'garage',
      'workshop',
      'automotive settings',
      'commercial kitchen',
      'bathroom (unless bathroom furniture)'
    ],
    lighting_preference: 'natural',
    background_style: 'contextual',
    lifestyle_relevance: 'high',
    special_instructions: 'Interior design photography. Show in appropriate room setting that matches furniture type. Natural window light preferred. Create aspirational, styled living space. Contemporary or classic aesthetic based on furniture style.'
  },

  // 9. KITCHEN & DINING
  'Kitchen & Dining': {
    category: 'Kitchen & Dining',
    environment_type: 'indoor',
    typical_settings: [
      'kitchen counter',
      'dining table',
      'breakfast nook',
      'styled kitchen scene',
      'cooking preparation area',
      'modern kitchen interior'
    ],
    incompatible_settings: [
      'bedroom',
      'bathroom',
      'garage',
      'workshop',
      'outdoor garden without dining context',
      'living room sofa',
      'office desk'
    ],
    lighting_preference: 'natural',
    background_style: 'contextual',
    lifestyle_relevance: 'high',
    special_instructions: 'Show in kitchen or dining context. Natural, warm lighting. Emphasize functionality and aesthetic appeal. Create inviting, homey atmosphere. Can include complementary kitchen items.'
  },

  // 10. OUTDOOR & GARDEN
  'Outdoor & Garden': {
    category: 'Outdoor & Garden',
    environment_type: 'outdoor',
    typical_settings: [
      'patio or terrace',
      'garden setting',
      'poolside',
      'outdoor dining area',
      'backyard scene',
      'deck or balcony'
    ],
    incompatible_settings: [
      'bedroom',
      'kitchen interior',
      'living room',
      'bathroom',
      'office',
      'garage',
      'automotive settings'
    ],
    lighting_preference: 'natural',
    background_style: 'contextual',
    lifestyle_relevance: 'high',
    special_instructions: 'Outdoor natural daylight. Show in appropriate outdoor living setting. Emphasize outdoor lifestyle and relaxation. Natural, inviting atmosphere. Green plants and outdoor elements enhance the scene.'
  },

  // 11. HEALTH & BEAUTY
  'Health & Beauty': {
    category: 'Health & Beauty',
    environment_type: 'studio',
    typical_settings: [
      'clean white background',
      'bathroom counter',
      'spa-like minimal setting',
      'beauty flat lay',
      'elegant product display'
    ],
    incompatible_settings: [
      'kitchen cooking area',
      'garage',
      'workshop',
      'outdoor garden',
      'dining table with food',
      'automotive settings'
    ],
    lighting_preference: 'soft',
    background_style: 'clean',
    lifestyle_relevance: 'medium',
    special_instructions: 'Clean, spa-like, luxurious aesthetic. Soft, diffused lighting. Emphasize purity, elegance, and quality. White or neutral backgrounds. Product packaging should be clearly visible and appealing.'
  },

  // 12. SPORTS & FITNESS
  'Sports & Fitness': {
    category: 'Sports & Fitness',
    environment_type: 'contextual',
    typical_settings: [
      'gym or fitness environment',
      'outdoor athletic setting',
      'sports field or court',
      'active lifestyle scene',
      'workout or training context',
      'athletic studio'
    ],
    incompatible_settings: [
      'bedroom',
      'kitchen dining',
      'bathroom',
      'office desk',
      'formal indoor settings',
      'garage workshop',
      'living room sofa'
    ],
    lighting_preference: 'natural',
    background_style: 'contextual',
    lifestyle_relevance: 'high',
    special_instructions: 'Active, energetic, motivational context. Show in sports or fitness appropriate setting. Natural, dynamic lighting. Emphasize performance and functionality. Can show product in use or active context.'
  },

  // 13. OFFICE & STATIONERY
  'Office & Stationery': {
    category: 'Office & Stationery',
    environment_type: 'indoor',
    typical_settings: [
      'clean desk workspace',
      'home office',
      'minimalist work setup',
      'flat lay with office items',
      'professional workspace',
      'organized desk scene'
    ],
    incompatible_settings: [
      'kitchen cooking area',
      'bathroom',
      'garage',
      'workshop',
      'outdoor garden',
      'bedroom casual setting',
      'dining table'
    ],
    lighting_preference: 'bright',
    background_style: 'minimal',
    lifestyle_relevance: 'medium',
    special_instructions: 'Professional, organized, clean aesthetic. Modern workspace environment. Natural or soft artificial light. Emphasize productivity and organization. Minimal, uncluttered composition.'
  },

  // 14. PET SUPPLIES
  'Pet Supplies': {
    category: 'Pet Supplies',
    environment_type: 'contextual',
    typical_settings: [
      'home interior with pet context',
      'pet-friendly outdoor space',
      'clean background with pet items',
      'playful pet environment',
      'pet lifestyle scene',
      'backyard or park setting'
    ],
    incompatible_settings: [
      'kitchen cooking area with food',
      'formal dining table',
      'bathroom',
      'garage',
      'workshop',
      'automotive settings'
    ],
    lighting_preference: 'natural',
    background_style: 'contextual',
    lifestyle_relevance: 'high',
    special_instructions: 'Can include pets if appropriate and safe. Show in pet-friendly, playful context. Warm, inviting aesthetic. Emphasize comfort and fun for pets. Natural, friendly atmosphere.'
  },

  // 15. TOYS & BABY PRODUCTS
  'Toys & Baby Products': {
    category: 'Toys & Baby Products',
    environment_type: 'indoor',
    typical_settings: [
      'nursery or playroom',
      'clean colorful background',
      'child-safe indoor environment',
      'playful lifestyle scene',
      'soft styled setting',
      'cozy home interior'
    ],
    incompatible_settings: [
      'garage',
      'workshop',
      'automotive settings',
      'outdoor unprotected areas',
      'kitchen cooking zones',
      'adult formal spaces',
      'bathroom'
    ],
    lighting_preference: 'soft',
    background_style: 'clean',
    lifestyle_relevance: 'high',
    special_instructions: 'Safe, clean, child-friendly aesthetic. Soft pastel or bright cheerful colors. Child-appropriate settings. Warm, gentle lighting. Emphasize safety, fun, and quality. Create inviting, nurturing atmosphere.'
  },

  // 16. OUTDOOR BUILDING MATERIALS (Construction, Exterior, Terrace)
  'Outdoor Building Materials': {
    category: 'Outdoor Building Materials',
    environment_type: 'outdoor',
    typical_settings: [
      'roofing materials shown on actual roof installation',
      'exterior wall/facade application',
      'terrace or patio construction in progress or completed',
      'outdoor pathway or driveway with gravel/decorative stones',
      'fence or outdoor structure installation',
      'garden landscaping with materials in use',
      'exterior renovation or construction project'
    ],
    incompatible_settings: [
      'indoor living spaces',
      'dining table',
      'bedroom',
      'kitchen interior',
      'office',
      'bathroom',
      'fashion context'
    ],
    lighting_preference: 'natural',
    background_style: 'contextual',
    lifestyle_relevance: 'high',
    special_instructions: 'CRITICAL: Show OUTDOOR/EXTERIOR materials IN USE! Examples: roofing tiles shown on an actual roof section; gravel/decorative stones shown as completed pathway, driveway, or garden ground cover; exterior wall materials shown on house facade; terrace/patio materials shown as finished outdoor living space; fence materials shown as installed fence/gate; geotextile shown in landscaping application. Show BEAUTIFUL, COMPLETED INSTALLATIONS or professional work in progress. Include outdoor architectural context, natural daylight, residential or commercial exterior settings. Emphasize durability, weather resistance, and aesthetic appeal in outdoor environment.'
  },

  // 17. INDOOR BUILDING MATERIALS (Interior, Flooring, Kitchen)
  'Indoor Building Materials': {
    category: 'Indoor Building Materials',
    environment_type: 'indoor',
    typical_settings: [
      'flooring shown as installed floor in modern interior',
      'countertop shown in beautiful kitchen installation',
      'interior wall covering/paneling in living space',
      'ceiling materials shown in finished room',
      'insulation shown during interior renovation',
      'interior finish materials in residential setting',
      'home improvement/renovation interior scene'
    ],
    incompatible_settings: [
      'outdoor garden',
      'exterior walls',
      'roof',
      'terrace/patio',
      'driveway',
      'automotive',
      'fashion context',
      'food preparation'
    ],
    lighting_preference: 'mixed',
    background_style: 'contextual',
    lifestyle_relevance: 'high',
    special_instructions: 'CRITICAL: Show INDOOR materials IN USE! Examples: wood planks/tiles shown as beautiful installed flooring in modern interior; countertop materials shown as elegant kitchen installation; insulation shown being installed in walls/ceiling; interior paneling shown in finished living space; paint/coating shown on interior walls. Show BEAUTIFUL, ASPIRATIONAL INTERIORS with the material properly installed. Include interior design context, modern home aesthetic, good interior lighting (natural + artificial). Focus on comfort, style, and quality finish. Make it inspiring - show how the material creates beautiful living spaces.'
  }
};

/**
 * Default fallback for unrecognized categories
 */
const DEFAULT_CONFIG: CategoryPromptConfig = {
  category: 'General Products',
  environment_type: 'studio',
  typical_settings: [
    'clean neutral background',
    'minimal styled scene',
    'simple product display'
  ],
  incompatible_settings: [],
  lighting_preference: 'bright',
  background_style: 'clean',
  lifestyle_relevance: 'low',
  special_instructions: 'Clean, professional product photography. Neutral background. Clear product visibility. Bright, even lighting.'
};

export class CategoryPromptingService {
  /**
   * Detect category configuration from product data
   * Uses keyword matching on product name, big_category, and sub_category
   */
  detectCategoryFromProduct(
    productName: string,
    bigCategory?: string,
    subCategory?: string
  ): CategoryPromptConfig {
    const name = productName.toLowerCase();
    const bigCat = (bigCategory || '').toLowerCase();
    const subCat = (subCategory || '').toLowerCase();

    // === FOOD & GROCERY ===
    if (
      /food|snack|beverage|drink|coffee|tea|sauce|spice|candy|chocolate|cereal|pasta|rice|bread|meat|fish|vegetable|fruit|organic|gourmet/.test(name) ||
      bigCat.includes('food') ||
      bigCat.includes('grocery') ||
      bigCat.includes('beverage') ||
      bigCat.includes('drink')
    ) {
      // Check if it's packaged vs fresh
      if (/package|packaged|box|can|bottle|jar|sealed|wrapper/.test(name + ' ' + subCat)) {
        return CATEGORY_CONFIGS['Packaged Foods'];
      }
      return CATEGORY_CONFIGS['Food & Beverages'];
    }

    // === AUTOMOTIVE ===
    if (
      /auto|car|vehicle|engine|tire|brake|filter|oil|spark|motor|battery|transmission|alternator|radiator|exhaust/.test(name) ||
      bigCat.includes('automotive') ||
      bigCat.includes('vehicle') ||
      bigCat.includes('car parts')
    ) {
      return CATEGORY_CONFIGS['Automotive Parts'];
    }

    // === TOOLS & HARDWARE ===
    if (
      /tool|wrench|hammer|drill|saw|screwdriver|hardware|bolt|nail|screw|plier|measuring|level|ladder|power tool/.test(name) ||
      bigCat.includes('tool') ||
      bigCat.includes('hardware') ||
      subCat.includes('tool')
    ) {
      return CATEGORY_CONFIGS['Tools & Hardware'];
    }

    // === ELECTRONICS ===
    if (
      /phone|laptop|tablet|headphone|speaker|camera|electronic|tech|charger|cable|monitor|keyboard|mouse|smartwatch|earbuds/.test(name) ||
      bigCat.includes('electronic') ||
      bigCat.includes('tech') ||
      bigCat.includes('computer') ||
      bigCat.includes('audio')
    ) {
      return CATEGORY_CONFIGS['Electronics & Tech'];
    }

    // === FOOTWEAR (Check before general fashion) ===
    if (
      /shoe|sandal|boot|sneaker|heel|slipper|footwear|flip.?flop|loafer|moccasin/.test(name) ||
      bigCat.includes('footwear') ||
      bigCat.includes('shoe') ||
      subCat.includes('footwear')
    ) {
      return CATEGORY_CONFIGS['Footwear'];
    }

    // === FASHION & ACCESSORIES ===
    if (
      /watch|jewelry|bag|wallet|belt|scarf|hat|clothing|dress|shirt|pants|jacket|accessories|handbag|purse|necklace|bracelet/.test(name) ||
      bigCat.includes('fashion') ||
      bigCat.includes('accessories') ||
      bigCat.includes('apparel') ||
      bigCat.includes('clothing')
    ) {
      return CATEGORY_CONFIGS['Fashion & Accessories'];
    }

    // === FURNITURE ===
    if (
      /furniture|chair|table|sofa|couch|desk|cabinet|shelf|bed|dresser|wardrobe|nightstand|bookcase|armchair/.test(name) ||
      bigCat.includes('furniture')
    ) {
      return CATEGORY_CONFIGS['Furniture'];
    }

    // === KITCHEN & DINING ===
    if (
      /mug|cup|plate|bowl|fork|spoon|kitchen|cook|pan|pot|utensil|knife|glass|cutlery|cookware|tableware|dinnerware/.test(name) ||
      bigCat.includes('kitchen') ||
      bigCat.includes('dining') ||
      subCat.includes('kitchen') ||
      subCat.includes('dining')
    ) {
      return CATEGORY_CONFIGS['Kitchen & Dining'];
    }

    // === OUTDOOR & GARDEN ===
    if (
      /umbrella|parasol|garden|patio|outdoor|bbq|grill|lawn|plant|pot|gazebo|hammock|fire.?pit|planter|hose/.test(name) ||
      bigCat.includes('outdoor') ||
      bigCat.includes('garden') ||
      bigCat.includes('patio')
    ) {
      return CATEGORY_CONFIGS['Outdoor & Garden'];
    }

    // === HEALTH & BEAUTY ===
    if (
      /cream|lotion|soap|shampoo|cosmetic|makeup|skincare|beauty|perfume|serum|cleanser|moisturizer|facial|nail polish/.test(name) ||
      bigCat.includes('beauty') ||
      bigCat.includes('health') ||
      bigCat.includes('cosmetic') ||
      bigCat.includes('skincare')
    ) {
      return CATEGORY_CONFIGS['Health & Beauty'];
    }

    // === SPORTS & FITNESS ===
    if (
      /sport|fitness|gym|workout|exercise|yoga|dumbbell|weight|ball|athletic|running|cycling|swimming|training/.test(name) ||
      bigCat.includes('sport') ||
      bigCat.includes('fitness') ||
      bigCat.includes('athletic')
    ) {
      return CATEGORY_CONFIGS['Sports & Fitness'];
    }

    // === OFFICE & STATIONERY ===
    if (
      /pen|pencil|notebook|paper|folder|binder|stapler|office|desk|stationery|organizer|planner|marker|highlighter/.test(name) ||
      bigCat.includes('office') ||
      bigCat.includes('stationery')
    ) {
      return CATEGORY_CONFIGS['Office & Stationery'];
    }

    // === PET SUPPLIES ===
    if (
      /pet|dog|cat|animal|toy|leash|collar|bowl|bed|treat|aquarium|bird|hamster/.test(name) ||
      bigCat.includes('pet')
    ) {
      return CATEGORY_CONFIGS['Pet Supplies'];
    }

    // === TOYS & BABY ===
    if (
      /toy|baby|child|infant|doll|game|puzzle|nursery|stroller|crib|diaper|bottle|pacifier/.test(name) ||
      bigCat.includes('toy') ||
      bigCat.includes('baby') ||
      bigCat.includes('child')
    ) {
      return CATEGORY_CONFIGS['Toys & Baby Products'];
    }

    // === BUILDING MATERIALS - OUTDOOR (Check first - more specific) ===
    if (
      /tuile|roofing|toiture|roof|plaque.*tuile|gravat|gravel|concassé|calcaire|pierre.*décorative|decorative.*stone|sable|sand|geotextile|feutre.*paillage|membrane|terrace|patio|poteau|fence|clôture|départ.*mural|exterior|extérieur/.test(name) ||
      subCat.includes('toiture') ||
      subCat.includes('roof') ||
      subCat.includes('pierre') ||
      subCat.includes('decorative stone') ||
      subCat.includes('gravel') ||
      subCat.includes('paillage') ||
      subCat.includes('geotextile') ||
      subCat.includes('clôture') ||
      subCat.includes('fence') ||
      subCat.includes('terrace') ||
      subCat.includes('patio') ||
      subCat.includes('poteau') ||
      (bigCat.includes('terrasse') || bigCat.includes('jardin'))
    ) {
      return CATEGORY_CONFIGS['Outdoor Building Materials'];
    }
    
    // === BUILDING MATERIALS - INDOOR ===
    if (
      /insulation|isolant|laine de verre|laine de coton|panneau.*isolant|rouleau.*isolant|carrelage|tile|planche|bois|wood|lumber|plank|plan de travail|countertop|worktop|stratifié|laminate|parquet|flooring|mirror|miroir/.test(name) ||
      bigCat.includes('matériaux') ||
      bigCat.includes('menuiserie') ||
      bigCat.includes('material') ||
      bigCat.includes('construction') ||
      bigCat.includes('cuisine') ||
      bigCat.includes('salle de bain') ||
      bigCat.includes('sol et carrelage') ||
      subCat.includes('isolant') ||
      subCat.includes('insulation') ||
      subCat.includes('carrelage') ||
      subCat.includes('tile') ||
      subCat.includes('planche') ||
      subCat.includes('bois') ||
      subCat.includes('wood') ||
      subCat.includes('plan de travail') ||
      subCat.includes('countertop') ||
      subCat.includes('flooring') ||
      subCat.includes('mirror') ||
      subCat.includes('miroir')
    ) {
      return CATEGORY_CONFIGS['Indoor Building Materials'];
    }

    // === DEFAULT FALLBACK ===
    console.log(`⚠️ No specific category match for "${productName}", using default`);
    return DEFAULT_CONFIG;
  }

  /**
   * Build lifestyle prompt based on category configuration and lifestyle relevance
   */
  buildLifestylePrompt(
    product: Product,
    categoryConfig: CategoryPromptConfig,
    userPreferences: UserPreferences,
    customPrompt?: string
  ): string {
    const { lifestyle_relevance, typical_settings, incompatible_settings, special_instructions } = categoryConfig;

    // === LOW LIFESTYLE RELEVANCE ===
    // Products like automotive parts, packaged foods, hardware
    // Skip lifestyle context entirely, focus on clean product photography
    if (lifestyle_relevance === 'low') {
      const prompt = `Professional e-commerce product photography.

PRODUCT: ${product.name}
${product.customer_description ? `DESCRIPTION: ${product.customer_description}` : ''}
CATEGORY: ${categoryConfig.category}

PHOTOGRAPHY STYLE: ${special_instructions}

BACKGROUND: ${categoryConfig.background_style === 'clean' ? 'Clean, solid neutral background (pure white, light gray, or subtle gradient)' : 'Minimal contextual background that doesn\'t distract from product'}

LIGHTING: Professional ${categoryConfig.lighting_preference} lighting setup. Even illumination, no harsh shadows.

COMPOSITION: Product is centered and fills 60-80% of frame. All product details, labels, and features clearly visible.

${incompatible_settings.length > 0 ? `ABSOLUTELY AVOID: ${incompatible_settings.join(', ')}. These settings are completely inappropriate for this product type.\n` : ''}
${customPrompt ? `\nADDITIONAL REQUIREMENTS: ${customPrompt}\n` : ''}
High-quality, professional catalog photography. 4K resolution. Sharp focus. Clear product representation.`;

      return prompt;
    }

    // === MEDIUM LIFESTYLE RELEVANCE ===
    // Products like electronics, office supplies, beauty products
    // Light lifestyle context, product remains primary focus
    if (lifestyle_relevance === 'medium') {
      const primarySetting = typical_settings[0];
      const secondarySetting = typical_settings[1] || typical_settings[0];

      const prompt = `Professional lifestyle product photography.

PRODUCT: ${product.name}
${product.customer_description ? `DESCRIPTION: ${product.customer_description}` : ''}
CATEGORY: ${categoryConfig.category}

SETTING: ${primarySetting} OR ${secondarySetting}
STYLE: ${special_instructions}

COMPOSITION: Product is the clear hero (60-70% prominence). Setting provides context but doesn't distract. Clean, uncluttered composition.

ENVIRONMENT: ${categoryConfig.environment_type}
LIGHTING: ${categoryConfig.lighting_preference} lighting creates natural, appealing atmosphere

${incompatible_settings.length > 0 ? `AVOID: ${incompatible_settings.slice(0, 3).join(', ')}\n` : ''}
${customPrompt ? `\nADDITIONAL REQUIREMENTS: ${customPrompt}\n` : ''}
Modern, clean aesthetic. Professional photography. 4K quality. Product clearly visible and appealing.`;

      return prompt;
    }

    // === HIGH LIFESTYLE RELEVANCE ===
    // Products like furniture, fashion, fresh food, home goods
    // Full rich lifestyle context with demographic targeting
    const settingOptions = typical_settings.slice(0, 3).join(' OR ');
    const humanPresence = userPreferences.human?.id !== 'no-humans' 
      ? `Include ${userPreferences.human?.description?.toLowerCase() || 'people in scene'}.` 
      : 'No people in scene - focus on product and environment.';
    const animalPresence = userPreferences.animal?.id !== 'no-animals'
      ? `Include ${userPreferences.animal?.description?.toLowerCase() || 'animals'}.`
      : '';

    const prompt = `🎯 CRITICAL: You must EXACTLY RECREATE the product shown in the reference image(s) with ZERO modifications.

MANDATORY RULES - PRODUCT MUST BE IDENTICAL:
1. Keep ALL text, labels, and printed information EXACTLY as shown - character by character
2. Keep ALL logos, branding, and graphic elements EXACTLY as they appear
3. Keep ALL colors, materials, and textures PRECISELY the same
4. Keep ALL product dimensions, proportions, and shapes IDENTICAL
5. Keep ALL design details, patterns, and visual elements UNCHANGED
6. If there are multiple reference images, use ALL of them to understand the complete product from different angles

WHAT YOU CAN CHANGE - SCENE/ENVIRONMENT ONLY:
Professional lifestyle product photography.

PRODUCT: ${product.name}
${product.customer_description ? `DESCRIPTION: ${product.customer_description}` : ''}
CATEGORY: ${categoryConfig.category}

TARGET AUDIENCE & DEMOGRAPHIC:
- Age Group: ${userPreferences.age?.name || 'General audience'}
- Income Level: ${userPreferences.income?.name || 'Mid-range'}
- Lifestyle: ${userPreferences.destination?.name || 'Contemporary lifestyle'}
- Cultural Context: ${userPreferences.region?.name || 'Modern international'}

SCENE COMPOSITION:
- Environment: ${categoryConfig.environment_type.toUpperCase()} (REQUIRED by product category)
- Use one of these settings: ${settingOptions}
- ${humanPresence}
- ${animalPresence}
${userPreferences.scene && userPreferences.scene.id !== categoryConfig.environment_type ? 
  `⚠️ NOTE: User selected "${userPreferences.scene.name}" but product category REQUIRES ${categoryConfig.environment_type} environment. Follow category requirement.\n` : ''}

PHOTOGRAPHY STYLE: ${special_instructions}

LIGHTING: ${categoryConfig.lighting_preference} lighting that creates atmosphere and showcases product naturally

The scene should reflect the target demographic's lifestyle, economic level, and cultural aesthetic. Create an authentic, aspirational lifestyle photograph where the product feels naturally placed and contextually appropriate.

${incompatible_settings.length > 0 ? `MANDATORY AVOID: ${incompatible_settings.join(', ')}. These settings would be completely wrong for this product.\n` : ''}
${customPrompt ? `\nADDITIONAL REQUIREMENTS: ${customPrompt}\n` : ''}
Professional photography, 4K quality, excellent composition, natural aesthetic, commercially appealing.

⚠️ REMEMBER: The product itself must be PIXEL-PERFECT reproduction with EXACT text/logos preserved. Only the background/scene/lighting changes.`;

    return prompt;
  }

  /**
   * Get all available categories (for UI dropdowns, etc.)
   */
  getAllCategories(): string[] {
    return Object.keys(CATEGORY_CONFIGS);
  }

  /**
   * Get category config by name
   */
  getCategoryConfig(categoryName: string): CategoryPromptConfig | undefined {
    return CATEGORY_CONFIGS[categoryName];
  }
}

// Export singleton instance
export const categoryPromptingService = new CategoryPromptingService();



